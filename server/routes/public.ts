import { Router } from 'express';
import { asc, eq, sql } from 'drizzle-orm';
import QRCode from 'qrcode';
import { db } from '../../src/db/index.ts';
import {
  contactMessages,
  departments,
  designations,
  organizationSettings,
  qrVerificationTokens,
  reporterProfiles,
  staffProfiles,
} from '../../src/db/schema.ts';
import { createRateLimiter } from '../lib/security.ts';
import { reconcileMemberStatus } from '../lib/memberService.ts';

const router = Router();
const contactLimiter = createRateLimiter(15, 60 * 1000);
const verifyLimiter = createRateLimiter(120, 60 * 1000);

router.get('/api/public/site-data', async (_req, res) => {
  try {
    const [orgRows, deptRows, desigRows, staffActiveRes, repActiveRes] =
      await Promise.all([
        db.select().from(organizationSettings).limit(1),
        db
          .select()
          .from(departments)
          .where(eq(departments.isActive, true))
          .orderBy(asc(departments.sortOrder), asc(departments.id)),
        db
          .select()
          .from(designations)
          .where(eq(designations.isActive, true))
          .orderBy(asc(designations.sortOrder), asc(designations.id)),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(staffProfiles)
          .where(eq(staffProfiles.status, 'ACTIVE')),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(reporterProfiles)
          .where(eq(reporterProfiles.status, 'ACTIVE')),
      ]);

    res.json({
      organization: orgRows[0] || null,
      departments: deptRows,
      designations: desigRows,
      portalSummary: {
        activeDepartments: deptRows.length,
        activeStaffCount: staffActiveRes[0]?.count || 0,
        activeReporterCount: repActiveRes[0]?.count || 0,
      },
    });
  } catch (err) {
    console.error('Public site-data error:', err);
    res.status(500).json({ error: 'Failed to load portal settings.' });
  }
});

router.post('/api/public/contact', contactLimiter, async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim();
    const subject = String(req.body?.subject || '').trim();
    const message = String(req.body?.message || '').trim();
    if (!name || !email || !subject || !message) {
      res.status(400).json({ error: 'All contact fields are required.' });
      return;
    }
    await db.insert(contactMessages).values({ name, email, subject, message });
    res.status(201).json({ success: true });
  } catch (err) {
    console.error('Contact form error:', err);
    res.status(500).json({ error: 'Failed to send message.' });
  }
});

router.get('/api/verify/:token', verifyLimiter, async (req, res) => {
  try {
    const token = String(req.params.token || '').trim();
    if (!token || token.length < 8) {
      res.status(404).json({ valid: false, reason: 'NOT_FOUND' });
      return;
    }

    const tokenRows = await db
      .select()
      .from(qrVerificationTokens)
      .where(eq(qrVerificationTokens.token, token))
      .limit(1);

    const tokenRecord = tokenRows[0];
    const orgRows = await db.select().from(organizationSettings).limit(1);
    const org = orgRows[0];

    if (!tokenRecord) {
      res.status(404).json({ valid: false, reason: 'NOT_FOUND', organization: org || null });
      return;
    }

    if (!tokenRecord.isActive) {
      res.json({
        valid: false,
        revoked: true,
        reason: 'REVOKED',
        organization: org
          ? { orgNameEn: org.orgNameEn, orgNameBn: org.orgNameBn, logoUrl: org.logoUrl }
          : null,
      });
      return;
    }

    let profile: any = null;
    let memberType: 'STAFF' | 'REPORTER' =
      tokenRecord.memberType === 'STAFF' ? 'STAFF' : 'REPORTER';

    if (memberType === 'STAFF' && tokenRecord.staffId) {
      const rows = await db
        .select()
        .from(staffProfiles)
        .where(eq(staffProfiles.id, tokenRecord.staffId))
        .limit(1);
      if (rows[0]) profile = await reconcileMemberStatus('STAFF', rows[0]);
    } else if (tokenRecord.reporterId) {
      memberType = 'REPORTER';
      const rows = await db
        .select()
        .from(reporterProfiles)
        .where(eq(reporterProfiles.id, tokenRecord.reporterId))
        .limit(1);
      if (rows[0]) profile = await reconcileMemberStatus('REPORTER', rows[0]);
    }

    if (!profile) {
      res.status(404).json({ valid: false, reason: 'NOT_FOUND' });
      return;
    }

    let departmentNameEn = profile.departmentName || null;
    let departmentNameBn: string | null = null;
    if (profile.departmentId) {
      const deptRows = await db
        .select()
        .from(departments)
        .where(eq(departments.id, profile.departmentId))
        .limit(1);
      if (deptRows[0]) {
        departmentNameEn = deptRows[0].nameEn;
        departmentNameBn = deptRows[0].nameBn;
      }
    }

    const officialIdCode =
      memberType === 'STAFF' ? profile.staffIdCode : profile.reporterIdCode;

    // Zero PII exposed on public QR endpoint (no email, mobile, NID, address, or private notes)
    res.json({
      valid: profile.status === 'ACTIVE',
      revoked: false,
      verifiedAt: new Date().toISOString(),
      memberType,
      member: {
        fullName: profile.fullName,
        fullNameBn: profile.fullNameBn,
        officialIdCode: officialIdCode || profile.applicationNumber,
        reporterIdCode: officialIdCode || profile.applicationNumber,
        departmentNameEn,
        departmentNameBn,
        designation: profile.assignedDesignation || profile.requestedDesignation,
        district: profile.district,
        upazila: profile.upazila,
        profilePhotoUrl: profile.profilePhotoUrl,
        status: profile.status,
        validityStart: profile.validityStart,
        validityEnd: profile.validityEnd,
        suspensionStartDate:
          profile.status === 'TEMPORARILY_SUSPENDED' ? profile.suspensionStartDate : null,
        suspensionEndDate:
          profile.status === 'TEMPORARILY_SUSPENDED' ? profile.suspensionEndDate : null,
        suspensionReasonEn: profile.showSuspensionPublicly ? profile.suspensionReasonEn : null,
        suspensionReasonBn: profile.showSuspensionPublicly ? profile.suspensionReasonBn : null,
      },
      organization: org
        ? {
            orgNameEn: org.orgNameEn,
            orgNameBn: org.orgNameBn,
            logoUrl: org.logoUrl,
            primaryColor: org.primaryColor,
            accentColor: org.accentColor,
            websiteUrl: org.websiteUrl,
            officialEmail: org.officialEmail,
            officialPhone: org.officialPhone,
          }
        : null,
    });
  } catch (err) {
    console.error('QR verify error:', err);
    res.status(500).json({ error: 'Verification service error.' });
  }
});

router.get('/api/qr/:token/image', async (req, res) => {
  try {
    const token = String(req.params.token || '').trim();
    if (!token || token.length < 8) {
      res.status(400).json({ error: 'Invalid token' });
      return;
    }
    const format = String(req.query.format || 'png').toLowerCase();
    const baseUrl =
      process.env.APP_URL || `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    const verifyUrl = `${baseUrl.replace(/\/$/, '')}/verify/${token}`;

    if (format === 'svg') {
      const svg = await QRCode.toString(verifyUrl, {
        type: 'svg',
        margin: 1,
        width: 320,
        errorCorrectionLevel: 'H',
      });
      res.setHeader('Content-Type', 'image/svg+xml');
      res.send(svg);
      return;
    }

    const pngBuffer = await QRCode.toBuffer(verifyUrl, {
      type: 'png',
      margin: 1,
      width: 400,
      errorCorrectionLevel: 'H',
    });
    res.setHeader('Content-Type', 'image/png');
    res.send(pngBuffer);
  } catch (err) {
    console.error('QR image error:', err);
    res.status(500).json({ error: 'Failed to render QR code.' });
  }
});

export default router;
