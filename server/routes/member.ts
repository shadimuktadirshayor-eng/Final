import { Router } from 'express';
import { and, asc, desc, eq, like, sql } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  attendanceRecords,
  departments,
  designations,
  leaveApplications,
  notifications,
  organizationSettings,
  qrVerificationTokens,
  reporterProfiles,
  reporterStatusHistory,
  staffProfiles,
  suspensionHistory,
  users,
} from '../../src/db/schema.ts';
import {
  AuthenticatedRequest,
  isSafeUrl,
  parsePositiveInt,
  requireAuth,
  requireRoles,
} from '../lib/security.ts';
import {
  calculateInclusiveDays,
  computeLateStatus,
  createNotification,
  getWorkDateString,
  MemberType,
  reconcileMemberStatus,
  recordAuditLog,
} from '../lib/memberService.ts';

const router = Router();

async function getAuthenticatedMember(userId: number, role: string) {
  const memberType: MemberType = role === 'STAFF' ? 'STAFF' : 'REPORTER';
  if (memberType === 'STAFF') {
    const rows = await db.select().from(staffProfiles).where(eq(staffProfiles.userId, userId)).limit(1);
    const profile = rows[0] ? await reconcileMemberStatus('STAFF', rows[0]) : null;
    return { memberType, profile };
  }
  const rows = await db.select().from(reporterProfiles).where(eq(reporterProfiles.userId, userId)).limit(1);
  const profile = rows[0] ? await reconcileMemberStatus('REPORTER', rows[0]) : null;
  return { memberType, profile };
}

router.get('/api/member/dashboard', requireAuth, requireRoles('STAFF', 'REPORTER'), async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const { memberType, profile } = await getAuthenticatedMember(authUser.id, authUser.role);
    if (!profile) {
      res.status(404).json({
        error: 'Employee / Reporter application profile not found.',
        needsRegistration: true,
      });
      return;
    }

    const today = getWorkDateString();
    const currentMonth = today.slice(0, 7);

    const [
      history,
      suspensions,
      notifs,
      orgRows,
      tokenRows,
      todayAttRows,
      monthAttRows,
      leaveRows,
      deptRows,
      desigRows,
    ] = await Promise.all([
      db
        .select()
        .from(reporterStatusHistory)
        .where(
          memberType === 'STAFF'
            ? eq(reporterStatusHistory.staffId, profile.id)
            : eq(reporterStatusHistory.reporterId, profile.id)
        )
        .orderBy(desc(reporterStatusHistory.createdAt)),
      db.select().from(suspensionHistory).where(eq(suspensionHistory.userId, authUser.id)).orderBy(desc(suspensionHistory.createdAt)),
      db.select().from(notifications).where(eq(notifications.userId, authUser.id)).orderBy(desc(notifications.createdAt)).limit(30),
      db.select().from(organizationSettings).limit(1),
      db
        .select()
        .from(qrVerificationTokens)
        .where(
          and(
            memberType === 'STAFF'
              ? eq(qrVerificationTokens.staffId, profile.id)
              : eq(qrVerificationTokens.reporterId, profile.id),
            eq(qrVerificationTokens.isActive, true)
          )
        )
        .limit(1),
      db
        .select()
        .from(attendanceRecords)
        .where(and(eq(attendanceRecords.userId, authUser.id), eq(attendanceRecords.workDate, today)))
        .limit(1),
      db
        .select()
        .from(attendanceRecords)
        .where(and(eq(attendanceRecords.userId, authUser.id), like(attendanceRecords.workDate, `${currentMonth}%`)))
        .orderBy(desc(attendanceRecords.workDate)),
      db.select().from(leaveApplications).where(eq(leaveApplications.userId, authUser.id)).orderBy(desc(leaveApplications.createdAt)),
      db.select().from(departments).where(eq(departments.isActive, true)).orderBy(asc(departments.sortOrder)),
      db.select().from(designations).where(eq(designations.isActive, true)).orderBy(asc(designations.sortOrder)),
    ]);

    const idCardUnlocked = profile.status === 'ACTIVE';
    const qrToken = idCardUnlocked ? tokenRows[0]?.token || null : null;

    res.json({
      memberType,
      profile,
      qrToken,
      idCardUnlocked,
      statusHistory: history,
      suspensionHistory: suspensions,
      notifications: notifs,
      organization: orgRows[0] || null,
      attendanceToday: todayAttRows[0] || null,
      recentAttendance: monthAttRows,
      attendanceSummary: {
        month: currentMonth,
        presentDays: monthAttRows.filter((r) => r.status === 'PRESENT').length,
        lateDays: monthAttRows.filter((r) => r.status === 'LATE' || r.isLate).length,
        absentDays: monthAttRows.filter((r) => r.status === 'ABSENT').length,
        halfDays: monthAttRows.filter((r) => r.status === 'HALF_DAY').length,
        leaveDays: monthAttRows.filter((r) => r.status === 'ON_LEAVE').length,
        totalWorkMinutes: monthAttRows.reduce((acc, r) => acc + (r.workHoursMinutes || 0), 0),
      },
      leaveApplications: leaveRows,
      leaveBalances: {
        annual: profile.leaveBalanceAnnual,
        sick: profile.leaveBalanceSick,
        casual: profile.leaveBalanceCasual,
      },
      departments: deptRows,
      designations: desigRows,
    });
  } catch (err) {
    console.error('Member dashboard error:', err);
    res.status(500).json({ error: 'Failed to load workspace dashboard.' });
  }
});

router.patch('/api/member/profile', requireAuth, requireRoles('STAFF', 'REPORTER'), async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const { memberType, profile } = await getAuthenticatedMember(authUser.id, authUser.role);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

    const b = req.body || {};
    if (b.profilePhotoUrl && !isSafeUrl(b.profilePhotoUrl)) {
      res.status(400).json({ error: 'Invalid photo URL.' });
      return;
    }

    const table = memberType === 'STAFF' ? staffProfiles : reporterProfiles;
    const updated = await db
      .update(table)
      .set({
        fullNameBn: b.fullNameBn !== undefined ? String(b.fullNameBn || '').trim() || null : profile.fullNameBn,
        mobile: b.mobile ? String(b.mobile).trim() : profile.mobile,
        address: b.address ? String(b.address).trim() : profile.address,
        profilePhotoUrl:
          b.profilePhotoUrl !== undefined
            ? String(b.profilePhotoUrl || '').trim() || null
            : profile.profilePhotoUrl,
        updatedAt: new Date(),
      })
      .where(eq(table.id, profile.id))
      .returning();

    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: 'UPDATE_OWN_PROFILE',
      entityType: memberType,
      entityId: profile.id,
    });

    res.json({ profile: updated[0] });
  } catch (err) {
    console.error('Update own profile error:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

router.post('/api/member/attendance/check-in', requireAuth, requireRoles('STAFF', 'REPORTER'), async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const { memberType, profile } = await getAuthenticatedMember(authUser.id, authUser.role);
    if (!profile || profile.status !== 'ACTIVE') {
      res.status(403).json({
        error: 'Attendance check-in is available only for Active approved accounts.',
        errorBn: 'শুধুমাত্র অনুমোদিত ও সক্রিয় কর্মী ও রিপোর্টাররা উপস্থিতি (চেক-ইন) দিতে পারবেন।',
      });
      return;
    }

    const today = getWorkDateString();
    const existing = await db
      .select()
      .from(attendanceRecords)
      .where(and(eq(attendanceRecords.userId, authUser.id), eq(attendanceRecords.workDate, today)))
      .limit(1);

    if (existing[0] && existing[0].checkInAt) {
      res.status(409).json({
        error: 'You have already checked in today.',
        errorBn: 'আপনি ইতিমধ্যে আজকের চেক-ইন সম্পন্ন করেছেন।',
      });
      return;
    }

    const orgRows = await db.select().from(organizationSettings).limit(1);
    const org = orgRows[0];
    const now = new Date();
    const lateInfo = computeLateStatus(now, org?.workStartTime || '09:30', org?.lateThresholdMinutes ?? 15);
    const notes = req.body?.notes ? String(req.body.notes).trim().slice(0, 300) : null;

    let record;
    if (existing[0]) {
      const updated = await db
        .update(attendanceRecords)
        .set({
          checkInAt: now,
          status: lateInfo.status,
          isLate: lateInfo.isLate,
          lateMinutes: lateInfo.lateMinutes,
          notes,
          updatedAt: now,
        })
        .where(eq(attendanceRecords.id, existing[0].id))
        .returning();
      record = updated[0];
    } else {
      const inserted = await db
        .insert(attendanceRecords)
        .values({
          userId: authUser.id,
          memberType,
          workDate: today,
          checkInAt: now,
          status: lateInfo.status,
          isLate: lateInfo.isLate,
          lateMinutes: lateInfo.lateMinutes,
          notes,
        })
        .returning();
      record = inserted[0];
    }

    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: 'ATTENDANCE_CHECK_IN',
      entityType: 'ATTENDANCE',
      entityId: record.id,
      details: { workDate: today, status: record.status, lateMinutes: record.lateMinutes },
    });

    res.status(201).json({ record });
  } catch (err) {
    console.error('Check-in error:', err);
    res.status(500).json({ error: 'Failed to record check-in.' });
  }
});

router.post('/api/member/attendance/check-out', requireAuth, requireRoles('STAFF', 'REPORTER'), async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const { profile } = await getAuthenticatedMember(authUser.id, authUser.role);
    if (!profile || profile.status !== 'ACTIVE') {
      res.status(403).json({
        error: 'Attendance check-out is available only for Active approved accounts.',
        errorBn: 'শুধুমাত্র অনুমোদিত ও সক্রিয় কর্মী ও রিপোর্টাররা চেক-আউট করতে পারবেন।',
      });
      return;
    }

    const today = getWorkDateString();
    const existingRows = await db
      .select()
      .from(attendanceRecords)
      .where(and(eq(attendanceRecords.userId, authUser.id), eq(attendanceRecords.workDate, today)))
      .limit(1);
    const record = existingRows[0];

    if (!record || !record.checkInAt) {
      res.status(400).json({
        error: 'You must check in before checking out.',
        errorBn: 'চেক-আউট করার আগে আজকের চেক-ইন সম্পন্ন করুন।',
      });
      return;
    }
    if (record.checkOutAt) {
      res.status(409).json({
        error: 'You have already checked out today.',
        errorBn: 'আপনি ইতিমধ্যে আজকের চেক-আউট সম্পন্ন করেছেন।',
      });
      return;
    }

    const now = new Date();
    const diffMins = Math.max(0, Math.round((now.getTime() - new Date(record.checkInAt).getTime()) / 60000));
    const notes = req.body?.notes ? String(req.body.notes).trim().slice(0, 300) : record.notes;

    const updated = await db
      .update(attendanceRecords)
      .set({ checkOutAt: now, workHoursMinutes: diffMins, notes, updatedAt: now })
      .where(eq(attendanceRecords.id, record.id))
      .returning();

    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: 'ATTENDANCE_CHECK_OUT',
      entityType: 'ATTENDANCE',
      entityId: record.id,
      details: { workDate: today, workHoursMinutes: diffMins },
    });

    res.json({ record: updated[0] });
  } catch (err) {
    console.error('Check-out error:', err);
    res.status(500).json({ error: 'Failed to record check-out.' });
  }
});

router.get('/api/member/attendance', requireAuth, requireRoles('STAFF', 'REPORTER'), async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const month = String(req.query.month || '').trim() || getWorkDateString().slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) {
      res.status(400).json({ error: 'Invalid month format. Expected YYYY-MM.' });
      return;
    }

    const records = await db
      .select()
      .from(attendanceRecords)
      .where(and(eq(attendanceRecords.userId, authUser.id), like(attendanceRecords.workDate, `${month}%`)))
      .orderBy(desc(attendanceRecords.workDate));

    res.json({
      month,
      records,
      summary: {
        presentDays: records.filter((r) => r.status === 'PRESENT').length,
        lateDays: records.filter((r) => r.status === 'LATE' || r.isLate).length,
        absentDays: records.filter((r) => r.status === 'ABSENT').length,
        halfDays: records.filter((r) => r.status === 'HALF_DAY').length,
        leaveDays: records.filter((r) => r.status === 'ON_LEAVE').length,
        totalWorkMinutes: records.reduce((acc, r) => acc + (r.workHoursMinutes || 0), 0),
      },
    });
  } catch (err) {
    console.error('Monthly attendance error:', err);
    res.status(500).json({ error: 'Failed to load attendance report.' });
  }
});

router.get('/api/member/leave', requireAuth, requireRoles('STAFF', 'REPORTER'), async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const { profile } = await getAuthenticatedMember(authUser.id, authUser.role);
    const apps = await db
      .select()
      .from(leaveApplications)
      .where(eq(leaveApplications.userId, authUser.id))
      .orderBy(desc(leaveApplications.createdAt));

    res.json({
      leaveApplications: apps,
      balances: profile
        ? { annual: profile.leaveBalanceAnnual, sick: profile.leaveBalanceSick, casual: profile.leaveBalanceCasual }
        : { annual: 0, sick: 0, casual: 0 },
    });
  } catch (err) {
    console.error('Member leave list error:', err);
    res.status(500).json({ error: 'Failed to load leave applications.' });
  }
});

router.post('/api/member/leave', requireAuth, requireRoles('STAFF', 'REPORTER'), async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const { memberType, profile } = await getAuthenticatedMember(authUser.id, authUser.role);
    if (!profile || profile.status !== 'ACTIVE') {
      res.status(403).json({
        error: 'Leave applications are available only for Active approved members.',
        errorBn: 'শুধুমাত্র অনুমোদিত ও সক্রিয় কর্মী ও রিপোর্টাররা ছুটির আবেদন করতে পারবেন।',
      });
      return;
    }

    const b = req.body || {};
    const leaveType = String(b.leaveType || '').toUpperCase();
    const startDate = String(b.startDate || '').trim();
    const endDate = String(b.endDate || '').trim();
    const reason = String(b.reason || '').trim();
    const supportingDocUrl = b.supportingDocUrl ? String(b.supportingDocUrl).trim() : null;
    const supportingDocName = b.supportingDocName ? String(b.supportingDocName).trim().slice(0, 120) : null;

    if (!['ANNUAL', 'SICK', 'CASUAL', 'EMERGENCY', 'UNPAID'].includes(leaveType)) {
      res.status(400).json({ error: 'Invalid leave type selected.' });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      res.status(400).json({ error: 'Valid start and end dates (YYYY-MM-DD) required.' });
      return;
    }
    const totalDays = calculateInclusiveDays(startDate, endDate);
    if (totalDays <= 0 || totalDays > 90) {
      res.status(400).json({
        error: 'End date must be on or after start date (max 90 days per request).',
        errorBn: 'শেষের তারিখ শুরুর তারিখের আগে হতে পারবে না (সর্বোচ্চ ৯০ দিন)।',
      });
      return;
    }
    if (!reason || reason.length < 5) {
      res.status(400).json({
        error: 'Please provide a clear reason for your leave application.',
        errorBn: 'অনুগ্রহ করে ছুটির সুস্পষ্ট কারণ লিখুন।',
      });
      return;
    }
    if (supportingDocUrl && !isSafeUrl(supportingDocUrl)) {
      res.status(400).json({ error: 'Invalid supporting document URL.' });
      return;
    }

    if (leaveType === 'ANNUAL' && totalDays > profile.leaveBalanceAnnual) {
      res.status(400).json({
        error: `Insufficient Annual Leave balance (${profile.leaveBalanceAnnual} days remaining).`,
        errorBn: `পর্যাপ্ত বার্ষিক ছুটির ব্যালেন্স নেই (${profile.leaveBalanceAnnual} দিন অবশিষ্ট)।`,
      });
      return;
    }
    if (leaveType === 'SICK' && totalDays > profile.leaveBalanceSick) {
      res.status(400).json({
        error: `Insufficient Sick Leave balance (${profile.leaveBalanceSick} days remaining).`,
        errorBn: `পর্যাপ্ত অসুস্থতাজনিত ছুটির ব্যালেন্স নেই (${profile.leaveBalanceSick} দিন অবশিষ্ট)।`,
      });
      return;
    }
    if (leaveType === 'CASUAL' && totalDays > profile.leaveBalanceCasual) {
      res.status(400).json({
        error: `Insufficient Casual Leave balance (${profile.leaveBalanceCasual} days remaining).`,
        errorBn: `পর্যাপ্ত নৈমিত্তিক ছুটির ব্যালেন্স নেই (${profile.leaveBalanceCasual} দিন অবশিষ্ট)।`,
      });
      return;
    }

    const inserted = await db
      .insert(leaveApplications)
      .values({
        userId: authUser.id,
        memberType,
        leaveType,
        startDate,
        endDate,
        totalDays,
        reason,
        supportingDocUrl,
        supportingDocName,
        status: 'PENDING',
      })
      .returning();

    const managers = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`${users.role} IN ('SUPER_ADMIN', 'ADMIN', 'HR_MANAGER', 'STAFF_MANAGER')`);
    for (const mgr of managers) {
      await createNotification({
        userId: mgr.id,
        type: 'LEAVE_SUBMITTED',
        titleEn: `New Leave Application: ${profile.fullName}`,
        titleBn: `নতুন ছুটির আবেদন: ${profile.fullName}`,
        messageEn: `${leaveType} leave for ${totalDays} day(s) (${startDate} to ${endDate}).`,
        messageBn: `${startDate} থেকে ${endDate} পর্যন্ত ${totalDays} দিনের ${leaveType} ছুটির আবেদন।`,
        link: '/admin',
      });
    }

    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: 'SUBMIT_LEAVE_APPLICATION',
      entityType: 'LEAVE',
      entityId: inserted[0].id,
      details: { leaveType, startDate, endDate, totalDays },
    });

    res.status(201).json({ leaveApplication: inserted[0] });
  } catch (err) {
    console.error('Submit leave error:', err);
    res.status(500).json({ error: 'Failed to submit leave application.' });
  }
});

router.post('/api/member/leave/:id/cancel', requireAuth, requireRoles('STAFF', 'REPORTER'), async (req: AuthenticatedRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid leave application ID.' });
      return;
    }
    const authUser = req.authUser!;
    const rows = await db
      .select()
      .from(leaveApplications)
      .where(and(eq(leaveApplications.id, id), eq(leaveApplications.userId, authUser.id)))
      .limit(1);
    const existing = rows[0];
    if (!existing) {
      res.status(404).json({ error: 'Leave application not found.' });
      return;
    }
    if (existing.status !== 'PENDING') {
      res.status(400).json({ error: 'Only pending leave requests can be cancelled.' });
      return;
    }
    const updated = await db
      .update(leaveApplications)
      .set({ status: 'CANCELLED', updatedAt: new Date() })
      .where(eq(leaveApplications.id, id))
      .returning();
    res.json({ leaveApplication: updated[0] });
  } catch (err) {
    console.error('Cancel leave error:', err);
    res.status(500).json({ error: 'Failed to cancel leave application.' });
  }
});

router.post('/api/notifications/read', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const notifId = req.body?.id ? parsePositiveInt(req.body.id) : null;
    if (notifId) {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(and(eq(notifications.id, notifId), eq(notifications.userId, authUser.id)));
    } else {
      await db.update(notifications).set({ isRead: true }).where(eq(notifications.userId, authUser.id));
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Read notification error:', err);
    res.status(500).json({ error: 'Failed to mark notifications read.' });
  }
});

export default router;
