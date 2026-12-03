import crypto from 'node:crypto';
import { Router } from 'express';
import { and, eq, isNull, or, sql } from 'drizzle-orm';
import multer from 'multer';
import { db } from '../../src/db/index.ts';
import {
  applications,
  departments,
  mediaFiles,
  notifications,
  reporterProfiles,
  reporterStatusHistory,
  staffProfiles,
  users,
} from '../../src/db/schema.ts';
import { adminAuth } from '../../src/lib/firebase-admin.ts';
import {
  ADMIN_WORKSPACE_ROLES,
  AuthenticatedRequest,
  clearSessionCookie,
  createRateLimiter,
  extractTokenFromRequest,
  hashPassword,
  isSafeUrl,
  parsePositiveInt,
  requireAuth,
  ROLE_DEFAULT_PERMISSIONS,
  setSessionCookie,
  signSessionToken,
  verifyMagicBytes,
  verifyPassword,
  verifySessionToken,
} from '../lib/security.ts';
import {
  createNotification,
  generateNextApplicationNumber,
  MemberType,
  reconcileMemberStatus,
  recordAuditLog,
} from '../lib/memberService.ts';

const router = Router();
const authLimiter = createRateLimiter(25, 60 * 1000);
const registerUploadLimiter = createRateLimiter(20, 60 * 1000);

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_DOC_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
});

async function loadMemberProfileForUser(userId: number, role: string) {
  if (role === 'REPORTER') {
    const rows = await db
      .select()
      .from(reporterProfiles)
      .where(eq(reporterProfiles.userId, userId))
      .limit(1);
    if (rows[0]) {
      const reconciled = await reconcileMemberStatus('REPORTER', rows[0]);
      return { memberType: 'REPORTER' as const, memberProfile: reconciled };
    }
  }
  if (role === 'STAFF') {
    const rows = await db
      .select()
      .from(staffProfiles)
      .where(eq(staffProfiles.userId, userId))
      .limit(1);
    if (rows[0]) {
      const reconciled = await reconcileMemberStatus('STAFF', rows[0]);
      return { memberType: 'STAFF' as const, memberProfile: reconciled };
    }
  }
  return { memberType: null, memberProfile: null };
}

router.get('/api/auth/me', async (req: AuthenticatedRequest, res) => {
  try {
    const adminCountRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.role, 'SUPER_ADMIN'));
    const needsAdminSetup = (adminCountRes[0]?.count || 0) === 0;

    const token = extractTokenFromRequest(req);
    if (!token) {
      res.json({ authenticated: false, user: null, needsAdminSetup });
      return;
    }

    const payload = verifySessionToken(token);
    if (!payload) {
      res.json({ authenticated: false, user: null, needsAdminSetup });
      return;
    }

    const userRows = await db
      .select()
      .from(users)
      .where(eq(users.id, payload.userId))
      .limit(1);
    const user = userRows[0];
    if (!user || !user.isActive || user.sessionVersion !== payload.sv) {
      res.json({ authenticated: false, user: null, needsAdminSetup });
      return;
    }

    const { memberType, memberProfile } = await loadMemberProfileForUser(user.id, user.role);
    const unreadRows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(sql`${notifications.userId} = ${user.id} AND ${notifications.isRead} = false`);

    const effectivePerms =
      Array.isArray(user.permissions) && user.permissions.length > 0
        ? user.permissions
        : ROLE_DEFAULT_PERMISSIONS[user.role] || [];

    res.json({
      authenticated: true,
      needsAdminSetup,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        permissions: effectivePerms,
      },
      memberType,
      memberProfile,
      reporterProfile: memberType === 'REPORTER' ? memberProfile : null,
      unreadNotifications: unreadRows[0]?.count || 0,
    });
  } catch (err) {
    console.error('/api/auth/me error:', err);
    res.status(500).json({ error: 'Unable to check authentication session' });
  }
});

router.post('/api/auth/bootstrap-admin', authLimiter, async (req, res) => {
  try {
    const existingAdmins = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'SUPER_ADMIN'))
      .limit(1);
    if (existingAdmins.length > 0) {
      res.status(403).json({ error: 'Super Admin account has already been initialized.' });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const fullName = String(req.body?.fullName || '').trim();
    const password = String(req.body?.password || '');

    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email address is required.' });
      return;
    }
    if (!fullName || fullName.length < 2) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    const existingUser = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (existingUser.length > 0) {
      res.status(409).json({ error: 'This email is already registered.' });
      return;
    }

    const inserted = await db
      .insert(users)
      .values({
        email,
        passwordHash: hashPassword(password),
        fullName,
        role: 'SUPER_ADMIN',
        permissions: ROLE_DEFAULT_PERMISSIONS.SUPER_ADMIN,
        isActive: true,
      })
      .returning();

    const admin = inserted[0];
    const token = signSessionToken(admin.id, admin.sessionVersion);
    setSessionCookie(req, res, token);

    await recordAuditLog({
      actorUserId: admin.id,
      actorName: admin.fullName,
      actorRole: admin.role,
      action: 'BOOTSTRAP_SUPER_ADMIN',
      entityType: 'USER',
      entityId: admin.id,
      details: { email: admin.email },
    });

    res.status(201).json({
      user: {
        id: admin.id,
        email: admin.email,
        fullName: admin.fullName,
        role: admin.role,
        permissions: admin.permissions || [],
      },
      memberType: null,
      memberProfile: null,
      token,
    });
  } catch (err) {
    console.error('Bootstrap admin error:', err);
    res.status(500).json({ error: 'Failed to initialize Super Admin.' });
  }
});

router.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      res.status(400).json({
        error: 'Email and password are required.',
        errorBn: 'ইমেইল এবং পাসওয়ার্ড উভয়ই প্রয়োজন।',
      });
      return;
    }

    const userRows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const user = userRows[0];

    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({
        error: 'Invalid email or password.',
        errorBn: 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।',
      });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({
        error: 'This account has been deactivated by an administrator.',
        errorBn: 'প্রশাসক কর্তৃক আপনার অ্যাকাউন্ট নিষ্ক্রিয় করা হয়েছে।',
      });
      return;
    }

    const { memberType, memberProfile } = await loadMemberProfileForUser(user.id, user.role);
    const token = signSessionToken(user.id, user.sessionVersion);
    setSessionCookie(req, res, token);

    const effectivePerms =
      Array.isArray(user.permissions) && user.permissions.length > 0
        ? user.permissions
        : ROLE_DEFAULT_PERMISSIONS[user.role] || [];

    res.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        permissions: effectivePerms,
      },
      memberType,
      memberProfile,
      reporterProfile: memberType === 'REPORTER' ? memberProfile : null,
      token,
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({
      error: 'Authentication service failed. Please try again.',
      errorBn: 'লগইন প্রক্রিয়ায় ত্রুটি হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
    });
  }
});

router.post('/api/auth/firebase', authLimiter, async (req, res) => {
  try {
    const idToken = String(req.body?.idToken || '');
    if (!idToken) {
      res.status(400).json({ error: 'Firebase ID token is required.' });
      return;
    }

    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = (decoded.email || '').trim().toLowerCase();
    if (!email || decoded.email_verified === false) {
      res.status(400).json({ error: 'Google account must have a verified email address.' });
      return;
    }

    const userRows = await db
      .select()
      .from(users)
      .where(or(eq(users.uid, decoded.uid), eq(users.email, email)))
      .limit(1);

    let user = userRows[0];
    if (!user) {
      const inserted = await db
        .insert(users)
        .values({
          uid: decoded.uid,
          email,
          fullName: decoded.name || email.split('@')[0],
          role: 'STAFF',
          permissions: [],
          isActive: true,
        })
        .returning();
      user = inserted[0];
    } else if (!user.uid) {
      const updated = await db
        .update(users)
        .set({ uid: decoded.uid, updatedAt: new Date() })
        .where(eq(users.id, user.id))
        .returning();
      user = updated[0];
    }

    if (!user.isActive) {
      res.status(403).json({ error: 'Account is deactivated.' });
      return;
    }

    const { memberType, memberProfile } = await loadMemberProfileForUser(user.id, user.role);
    const token = signSessionToken(user.id, user.sessionVersion);
    setSessionCookie(req, res, token);

    const effectivePerms =
      Array.isArray(user.permissions) && user.permissions.length > 0
        ? user.permissions
        : ROLE_DEFAULT_PERMISSIONS[user.role] || [];

    res.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        permissions: effectivePerms,
      },
      memberType,
      memberProfile,
      reporterProfile: memberType === 'REPORTER' ? memberProfile : null,
      token,
    });
  } catch (err) {
    console.error('Firebase auth error:', err);
    res.status(401).json({ error: 'Invalid Google sign-in token.' });
  }
});

router.post('/api/auth/reset-password', authLimiter, async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const recoveryCode = String(req.body?.recoveryCode || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (!email || !recoveryCode || newPassword.length < 8) {
      res.status(400).json({
        error: 'Email, recovery code, and an 8+ character password are required.',
        errorBn: 'ইমেইল, রিকভারি কোড এবং কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড প্রয়োজন।',
      });
      return;
    }

    const userRows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const user = userRows[0];
    const tokenHash = crypto.createHash('sha256').update(recoveryCode).digest('hex');

    if (
      !user ||
      !user.resetTokenHash ||
      !user.resetTokenExpiresAt ||
      new Date() > new Date(user.resetTokenExpiresAt) ||
      user.resetTokenHash !== tokenHash
    ) {
      res.status(400).json({
        error: 'Invalid or expired password recovery code.',
        errorBn: 'পাসওয়ার্ড রিকভারি কোডটি সঠিক নয় বা মেয়াদ শেষ হয়েছে।',
      });
      return;
    }

    await db
      .update(users)
      .set({
        passwordHash: hashPassword(newPassword),
        resetTokenHash: null,
        resetTokenExpiresAt: null,
        sessionVersion: user.sessionVersion + 1,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    await recordAuditLog({
      actorUserId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'PASSWORD_RESET_COMPLETED',
      entityType: 'USER',
      entityId: user.id,
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Password reset failed.' });
  }
});

router.post(
  '/api/register/upload',
  registerUploadLimiter,
  upload.single('file'),
  async (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No file uploaded.' });
        return;
      }
      const kind = String(req.body?.kind || 'doc');
      const allowed = kind === 'photo' ? ALLOWED_IMAGE_MIME : ALLOWED_DOC_MIME;
      if (!allowed.has(file.mimetype) || !verifyMagicBytes(file.buffer, file.mimetype)) {
        res.status(400).json({
          error: 'Unsupported or corrupted file format. Please upload valid JPG, PNG, WebP, or PDF.',
        });
        return;
      }

      const publicId = crypto.randomUUID();
      const visibility = kind === 'photo' ? 'PUBLIC' : 'PRIVATE_DOC';
      await db.insert(mediaFiles).values({
        publicId,
        uploadedBy: null,
        fileName: file.originalname.slice(0, 120),
        mimeType: file.mimetype,
        sizeBytes: file.size,
        dataBase64: file.buffer.toString('base64'),
        visibility,
      });

      res.status(201).json({
        url: `/api/media/${publicId}`,
        name: file.originalname.slice(0, 120),
        mimeType: file.mimetype,
        size: file.size,
      });
    } catch (err) {
      console.error('Registration upload error:', err);
      res.status(500).json({ error: 'File upload failed.' });
    }
  }
);

async function handleMemberRegistration(req: any, res: any, forcedType?: MemberType) {
  try {
    const body = req.body || {};
    const applicantType: MemberType =
      forcedType ||
      (String(body.accountType || body.applicantType || '').toUpperCase() === 'STAFF'
        ? 'STAFF'
        : 'REPORTER');

    const fullName = String(body.fullName || '').trim();
    const fullNameBn = String(body.fullNameBn || '').trim() || null;
    const email = String(body.email || '').trim().toLowerCase();
    const mobile = String(body.mobile || '').trim();
    const address = String(body.address || '').trim();
    const district = String(body.district || '').trim();
    const upazila = String(body.upazila || '').trim();
    const requestedDesignation = String(body.requestedDesignation || '').trim();
    const departmentId = body.departmentId ? parsePositiveInt(body.departmentId) : null;
    const employmentType = String(body.employmentType || 'FULL_TIME').trim();
    const joiningDate = String(body.joiningDate || '').trim() || null;
    const previousExperience = String(body.previousExperience || '').trim();
    const profilePhotoUrl = String(body.profilePhotoUrl || '').trim() || null;

    if (!isSafeUrl(profilePhotoUrl)) {
      res.status(400).json({ error: 'Invalid profile photo URL.' });
      return;
    }

    const nidNumber = String(body.nidNumber || '').trim() || null;
    type SupportingDocItem = { name?: unknown; url?: unknown; mimeType?: unknown; size?: unknown };
    const rawDocs: unknown[] = Array.isArray(body.supportingDocs)
      ? body.supportingDocs.slice(0, 5)
      : [];
    const supportingDocs = rawDocs
      .filter(
        (d: unknown): d is { name: string; url: string; mimeType?: string; size?: number } =>
          Boolean(d) &&
          typeof d === 'object' &&
          typeof (d as SupportingDocItem).url === 'string' &&
          isSafeUrl((d as SupportingDocItem).url as string)
      )
      .map((d: { name: string; url: string; mimeType?: string; size?: number }) => ({
        name: String(d.name || 'Document').slice(0, 120),
        url: String(d.url).trim(),
        mimeType: d.mimeType ? String(d.mimeType).slice(0, 80) : undefined,
        size: typeof d.size === 'number' ? d.size : undefined,
      }));
    const password = String(body.password || '');
    const passwordConfirmation = String(body.passwordConfirmation || '');

    if (
      !fullName ||
      !email ||
      !mobile ||
      !address ||
      !district ||
      !upazila ||
      !requestedDesignation ||
      !previousExperience
    ) {
      res.status(400).json({
        error: 'Please complete all required registration fields.',
        errorBn: 'অনুগ্রহ করে সকল আবশ্যকীয় তথ্য পূরণ করুন।',
      });
      return;
    }
    if (!email.includes('@')) {
      res.status(400).json({
        error: 'Please enter a valid email address.',
        errorBn: 'অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা লিখুন।',
      });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({
        error: 'Password must be at least 8 characters.',
        errorBn: 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।',
      });
      return;
    }
    if (password !== passwordConfirmation) {
      res.status(400).json({
        error: 'Passwords do not match.',
        errorBn: 'পাসওয়ার্ড এবং নিশ্চিত পাসওয়ার্ড মিলছে না।',
      });
      return;
    }

    const dupUser = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (dupUser.length > 0) {
      res.status(409).json({
        error: 'An application or account with this email already exists.',
        errorBn: 'এই ইমেইল দিয়ে ইতিমধ্যেই একটি আবেদন বা অ্যাকাউন্ট রয়েছে।',
      });
      return;
    }

    const [dupStaffMobile, dupRepMobile] = await Promise.all([
      db.select({ id: staffProfiles.id }).from(staffProfiles).where(eq(staffProfiles.mobile, mobile)).limit(1),
      db.select({ id: reporterProfiles.id }).from(reporterProfiles).where(eq(reporterProfiles.mobile, mobile)).limit(1),
    ]);
    if (dupStaffMobile.length > 0 || dupRepMobile.length > 0) {
      res.status(409).json({
        error: 'An application with this mobile number already exists.',
        errorBn: 'এই মোবাইল নম্বর দিয়ে ইতিমধ্যেই একটি আবেদন জমা রয়েছে।',
      });
      return;
    }

    if (nidNumber) {
      const [dupStaffNid, dupRepNid] = await Promise.all([
        db.select({ id: staffProfiles.id }).from(staffProfiles).where(eq(staffProfiles.nidNumber, nidNumber)).limit(1),
        db.select({ id: reporterProfiles.id }).from(reporterProfiles).where(eq(reporterProfiles.nidNumber, nidNumber)).limit(1),
      ]);
      if (dupStaffNid.length > 0 || dupRepNid.length > 0) {
        res.status(409).json({
          error: 'An application with this NID number already exists.',
          errorBn: 'এই জাতীয় পরিচয়পত্র নম্বর দিয়ে ইতিমধ্যেই একটি আবেদন রয়েছে।',
        });
        return;
      }
    }

    let departmentName: string | null = null;
    if (departmentId) {
      const deptRows = await db.select().from(departments).where(eq(departments.id, departmentId)).limit(1);
      departmentName = deptRows[0]?.nameEn || null;
    }

    const createdUserRows = await db
      .insert(users)
      .values({
        email,
        passwordHash: hashPassword(password),
        fullName,
        role: applicantType,
        permissions: [],
        isActive: true,
      })
      .returning();
    const newUser = createdUserRows[0];

    const applicationNumber = await generateNextApplicationNumber();
    let profile: any;

    if (applicantType === 'STAFF') {
      const inserted = await db
        .insert(staffProfiles)
        .values({
          userId: newUser.id,
          applicationNumber,
          fullName,
          fullNameBn,
          email,
          mobile,
          address,
          district,
          upazila,
          departmentId,
          departmentName,
          requestedDesignation,
          employmentType: ['FULL_TIME', 'PART_TIME', 'CONTRACT'].includes(employmentType)
            ? employmentType
            : 'FULL_TIME',
          joiningDate,
          previousExperience,
          profilePhotoUrl,
          supportingDocs,
          nidNumber,
          status: 'PENDING_APPROVAL',
        })
        .returning();
      profile = inserted[0];
    } else {
      const inserted = await db
        .insert(reporterProfiles)
        .values({
          userId: newUser.id,
          applicationNumber,
          fullName,
          fullNameBn,
          email,
          mobile,
          address,
          district,
          upazila,
          departmentId,
          departmentName,
          requestedDesignation,
          joiningDate,
          previousExperience,
          profilePhotoUrl,
          supportingDocs,
          nidNumber,
          status: 'PENDING_APPROVAL',
        })
        .returning();
      profile = inserted[0];
    }

    await db.insert(applications).values({
      applicationNumber,
      userId: newUser.id,
      applicantType,
      staffProfileId: applicantType === 'STAFF' ? profile.id : null,
      reporterProfileId: applicantType === 'REPORTER' ? profile.id : null,
      status: 'PENDING_APPROVAL',
    });

    const mediaPublicIdsToClaim: string[] = [];
    for (const d of supportingDocs) {
      const m = d.url.match(/^\/api\/media\/([0-9a-f-]{36})$/i);
      if (m) mediaPublicIdsToClaim.push(m[1]);
    }
    if (profilePhotoUrl) {
      const m = profilePhotoUrl.match(/^\/api\/media\/([0-9a-f-]{36})$/i);
      if (m) mediaPublicIdsToClaim.push(m[1]);
    }
    for (const pid of mediaPublicIdsToClaim) {
      await db
        .update(mediaFiles)
        .set({ uploadedBy: newUser.id })
        .where(and(eq(mediaFiles.publicId, pid), isNull(mediaFiles.uploadedBy)));
    }

    await db.insert(reporterStatusHistory).values({
      memberType: applicantType,
      reporterId: applicantType === 'REPORTER' ? profile.id : null,
      staffId: applicantType === 'STAFF' ? profile.id : null,
      previousStatus: null,
      newStatus: 'PENDING_APPROVAL',
      reasonEn: `Self-registration submitted by ${applicantType.toLowerCase()} applicant.`,
      reasonBn:
        applicantType === 'STAFF'
          ? 'আবেদনকারীর মাধ্যমে নতুন স্টাফ নিবন্ধন আবেদন জমা হয়েছে।'
          : 'আবেদনকারীর মাধ্যমে নতুন রিপোর্টার নিবন্ধন আবেদন জমা হয়েছে।',
    });

    const dashPath = applicantType === 'STAFF' ? '/staff' : '/reporter';
    await createNotification({
      userId: newUser.id,
      type: 'APPLICATION_SUBMITTED',
      titleEn: `Application Received (${applicationNumber})`,
      titleBn: `আবেদন গৃহীত হয়েছে (${applicationNumber})`,
      messageEn:
        'Your application is under review. Attendance, leave applications, and official ID download unlock upon approval.',
      messageBn:
        'আপনার আবেদনটি অনুমোদনের অপেক্ষায় রয়েছে। অনুমোদনের পর উপস্থিতি, ছুটি ও অফিসিয়াল আইডি ডাউনলোড সক্রিয় হবে।',
      link: dashPath,
    });

    const managers = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`${users.role} IN ('SUPER_ADMIN', 'ADMIN', 'HR_MANAGER', 'STAFF_MANAGER')`);
    for (const mgr of managers) {
      await createNotification({
        userId: mgr.id,
        type: 'NEW_APPLICATION',
        titleEn: `New ${applicantType === 'STAFF' ? 'Staff' : 'Reporter'} Application: ${fullName}`,
        titleBn: `নতুন ${applicantType === 'STAFF' ? 'স্টাফ' : 'রিপোর্টার'} আবেদন: ${fullName}`,
        messageEn: `Application ${applicationNumber} submitted from ${district} (${requestedDesignation}).`,
        messageBn: `${district} জেলা থেকে ${applicationNumber} নম্বর আবেদন জমা পড়েছে।`,
        link: '/admin',
      });
    }

    await recordAuditLog({
      actorUserId: newUser.id,
      actorName: fullName,
      actorRole: applicantType,
      action: `${applicantType}_SELF_REGISTER`,
      entityType: applicantType,
      entityId: profile.id,
      details: { applicationNumber, district, upazila, requestedDesignation },
    });

    const token = signSessionToken(newUser.id, newUser.sessionVersion);
    setSessionCookie(req, res, token);

    res.status(201).json({
      applicationNumber,
      memberType: applicantType,
      user: {
        id: newUser.id,
        email: newUser.email,
        fullName: newUser.fullName,
        role: newUser.role,
        permissions: [],
      },
      memberProfile: profile,
      reporterProfile: applicantType === 'REPORTER' ? profile : null,
      token,
    });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({
      error: 'Registration failed. Please check your details and try again.',
      errorBn: 'নিবন্ধন সম্পন্ন করা যায়নি। অনুগ্রহ করে তথ্য যাচাই করে আবার চেষ্টা করুন।',
    });
  }
}

router.post('/api/auth/register', authLimiter, (req, res) =>
  handleMemberRegistration(req, res)
);
router.post('/api/auth/register/staff', authLimiter, (req, res) =>
  handleMemberRegistration(req, res, 'STAFF')
);
router.post('/api/auth/register/reporter', authLimiter, (req, res) =>
  handleMemberRegistration(req, res, 'REPORTER')
);

router.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ success: true });
});

router.post('/api/media/upload', requireAuth, upload.single('file'), async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    if (authUser.role === 'REPORTER' || authUser.role === 'STAFF') {
      const { memberProfile } = await loadMemberProfileForUser(authUser.id, authUser.role);
      const allowPendingDoc = req.body?.visibility === 'PRIVATE_DOC';
      if (!memberProfile || (!allowPendingDoc && memberProfile.status !== 'ACTIVE')) {
        res.status(403).json({
          error: 'Media uploads require an Active account.',
          errorBn: 'আপনার অ্যাকাউন্ট অনুমোদিত ও সক্রিয় না হওয়া পর্যন্ত আপলোড অনুমোদিত নয়।',
        });
        return;
      }
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No file selected.' });
      return;
    }
    const allowed = req.body?.visibility === 'PRIVATE_DOC' ? ALLOWED_DOC_MIME : ALLOWED_IMAGE_MIME;
    if (!allowed.has(file.mimetype) || !verifyMagicBytes(file.buffer, file.mimetype)) {
      res.status(400).json({ error: 'Invalid or corrupted file. Allowed: JPG, PNG, WebP, or PDF.' });
      return;
    }

    const visibility = req.body?.visibility === 'PRIVATE_DOC' ? 'PRIVATE_DOC' : 'PUBLIC';
    const publicId = crypto.randomUUID();

    await db.insert(mediaFiles).values({
      publicId,
      uploadedBy: authUser.id,
      fileName: file.originalname.slice(0, 120),
      mimeType: file.mimetype,
      sizeBytes: file.size,
      dataBase64: file.buffer.toString('base64'),
      visibility,
    });

    res.status(201).json({
      url: `/api/media/${publicId}`,
      name: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    });
  } catch (err) {
    console.error('Media upload error:', err);
    res.status(500).json({ error: 'Media upload failed.' });
  }
});

router.get('/api/media/:publicId', async (req: AuthenticatedRequest, res) => {
  try {
    const publicId = String(req.params.publicId || '').trim();
    if (!/^[0-9a-f-]{36}$/i.test(publicId)) {
      res.status(400).json({ error: 'Invalid media identifier' });
      return;
    }
    const rows = await db.select().from(mediaFiles).where(eq(mediaFiles.publicId, publicId)).limit(1);
    const media = rows[0];
    if (!media) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    if (media.visibility === 'PRIVATE_DOC') {
      const token = extractTokenFromRequest(req);
      const payload = token ? verifySessionToken(token) : null;
      if (!payload) {
        res.status(401).json({ error: 'Authentication required for private documents' });
        return;
      }
      const userRows = await db.select().from(users).where(eq(users.id, payload.userId)).limit(1);
      const user = userRows[0];
      if (!user || !user.isActive || user.sessionVersion !== payload.sv) {
        res.status(401).json({ error: 'Session revoked or account inactive' });
        return;
      }
      if (!(ADMIN_WORKSPACE_ROLES as readonly string[]).includes(user.role) && user.id !== media.uploadedBy) {
        res.status(403).json({ error: 'Access denied to private document' });
        return;
      }
    }

    const buffer = Buffer.from(media.dataBase64, 'base64');
    res.setHeader('Content-Type', media.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Cache-Control',
      media.visibility === 'PUBLIC' ? 'public, max-age=86400' : 'private, no-store'
    );
    res.send(buffer);
  } catch (err) {
    console.error('Serve media error:', err);
    res.status(500).json({ error: 'Failed to serve media file' });
  }
});

export default router;
