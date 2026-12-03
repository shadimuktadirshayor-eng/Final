import { Router } from 'express';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  applications,
  attendanceRecords,
  auditLogs,
  departments,
  idCards,
  leaveApplications,
  notifications,
  organizationSettings,
  qrVerificationTokens,
  reporterProfiles,
  reporterStatusHistory,
  staffProfiles,
  suspensionHistory,
} from '../../src/db/schema.ts';
import {
  AuthenticatedRequest,
  parsePositiveInt,
} from '../lib/security.ts';
import {
  createNotification,
  generateNextMemberIdCode,
  getWorkDateString,
  issueFreshQrToken,
  MemberType,
  reconcileMemberStatus,
  recordAuditLog,
  revokeUserSessions,
} from '../lib/memberService.ts';

const router = Router();

function parseMemberType(raw: string): MemberType | null {
  const upper = String(raw || '').toUpperCase();
  if (upper === 'STAFF') return 'STAFF';
  if (upper === 'REPORTER') return 'REPORTER';
  return null;
}

export async function getAllReconciledMembers() {
  const [rawStaff, rawReporters, tokens, deptRows] = await Promise.all([
    db.select().from(staffProfiles).orderBy(desc(staffProfiles.createdAt)),
    db.select().from(reporterProfiles).orderBy(desc(reporterProfiles.createdAt)),
    db.select().from(qrVerificationTokens).where(eq(qrVerificationTokens.isActive, true)),
    db.select().from(departments),
  ]);

  const deptMap = new Map(deptRows.map((d) => [d.id, d]));
  const staffTokens = new Map<number, string>();
  const repTokens = new Map<number, string>();
  for (const t of tokens) {
    if (t.memberType === 'STAFF' && t.staffId) staffTokens.set(t.staffId, t.token);
    if (t.memberType === 'REPORTER' && t.reporterId) repTokens.set(t.reporterId, t.token);
  }

  const combined: any[] = [];
  for (const s of rawStaff) {
    const r = await reconcileMemberStatus('STAFF', s);
    const dept = r.departmentId ? deptMap.get(r.departmentId) : null;
    combined.push({
      ...r,
      memberType: 'STAFF' as const,
      memberIdCode: r.staffIdCode,
      departmentNameEn: dept?.nameEn || r.departmentName || null,
      departmentNameBn: dept?.nameBn || null,
      qrToken: staffTokens.get(r.id) || null,
    });
  }
  for (const rep of rawReporters) {
    const r = await reconcileMemberStatus('REPORTER', rep);
    const dept = r.departmentId ? deptMap.get(r.departmentId) : null;
    combined.push({
      ...r,
      memberType: 'REPORTER' as const,
      memberIdCode: r.reporterIdCode,
      employmentType: 'FIELD_CORRESPONDENT',
      departmentNameEn: dept?.nameEn || r.departmentName || null,
      departmentNameBn: dept?.nameBn || null,
      qrToken: repTokens.get(r.id) || null,
    });
  }

  combined.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return combined;
}

router.get('/api/admin/overview', async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const today = getWorkDateString();
    const [members, todayAtt, pendingLeaves, allDepts, notifs, recentAudit] = await Promise.all([
      getAllReconciledMembers(),
      db.select().from(attendanceRecords).where(eq(attendanceRecords.workDate, today)),
      db.select({ count: sql<number>`count(*)::int` }).from(leaveApplications).where(eq(leaveApplications.status, 'PENDING')),
      db.select().from(departments).orderBy(asc(departments.sortOrder)),
      db.select().from(notifications).where(eq(notifications.userId, authUser.id)).orderBy(desc(notifications.createdAt)).limit(20),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(12),
    ]);

    const staffList = members.filter((m) => m.memberType === 'STAFF');
    const repList = members.filter((m) => m.memberType === 'REPORTER');

    const stats = {
      totalEmployees: members.length,
      totalStaff: staffList.length,
      totalReporters: repList.length,
      activeEmployees: members.filter((m) => m.status === 'ACTIVE').length,
      activeStaff: staffList.filter((m) => m.status === 'ACTIVE').length,
      activeReporters: repList.filter((m) => m.status === 'ACTIVE').length,
      pendingApplications: members.filter((m) => m.status === 'PENDING_APPROVAL').length,
      pendingStaffApplications: staffList.filter((m) => m.status === 'PENDING_APPROVAL').length,
      pendingReporterApplications: repList.filter((m) => m.status === 'PENDING_APPROVAL').length,
      temporarilySuspended: members.filter((m) => m.status === 'TEMPORARILY_SUSPENDED').length,
      permanentlySuspended: members.filter((m) => m.status === 'SUSPENDED').length,
      expiredIds: members.filter((m) => m.status === 'EXPIRED').length,
      rejectedApplications: members.filter((m) => m.status === 'REJECTED').length,
      presentToday: todayAtt.filter((a) => ['PRESENT', 'LATE', 'HALF_DAY'].includes(a.status)).length,
      lateToday: todayAtt.filter((a) => a.status === 'LATE' || a.isLate).length,
      onLeaveToday: todayAtt.filter((a) => a.status === 'ON_LEAVE').length,
      pendingLeaveRequests: pendingLeaves[0]?.count || 0,
      totalDepartments: allDepts.filter((d) => d.isActive).length,
    };

    const districtMap = new Map<string, { district: string; total: number; active: number }>();
    for (const m of members) {
      const entry = districtMap.get(m.district) || { district: m.district, total: 0, active: 0 };
      entry.total += 1;
      if (m.status === 'ACTIVE') entry.active += 1;
      districtMap.set(m.district, entry);
    }

    const deptBreakdown = allDepts.map((d) => {
      const matched = members.filter((m) => m.departmentId === d.id);
      return {
        id: d.id,
        code: d.code,
        nameEn: d.nameEn,
        nameBn: d.nameBn,
        total: matched.length,
        active: matched.filter((m) => m.status === 'ACTIVE').length,
      };
    });

    res.json({
      stats,
      districtBreakdown: Array.from(districtMap.values()).sort((a, b) => b.total - a.total),
      departmentBreakdown: deptBreakdown,
      notifications: notifs,
      recentAudit,
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'Failed to load admin overview.' });
  }
});

router.get('/api/admin/members', async (req, res) => {
  try {
    const typeFilter = String(req.query.type || 'ALL').toUpperCase();
    const statusFilter = String(req.query.status || 'ALL').trim();
    const departmentFilter = String(req.query.departmentId || '').trim();
    const districtFilter = String(req.query.district || '').trim();
    const q = String(req.query.q || '').trim().toLowerCase();

    const all = await getAllReconciledMembers();
    const filtered = all.filter((m) => {
      if (typeFilter !== 'ALL' && m.memberType !== typeFilter) return false;
      if (statusFilter && statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (departmentFilter && departmentFilter !== 'ALL' && String(m.departmentId || '') !== departmentFilter) return false;
      if (districtFilter && districtFilter !== 'ALL' && m.district.toLowerCase() !== districtFilter.toLowerCase()) return false;
      if (q) {
        const hay = `${m.fullName} ${m.fullNameBn || ''} ${m.email} ${m.mobile} ${m.applicationNumber} ${m.memberIdCode || ''} ${m.district} ${m.upazila} ${m.departmentNameEn || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    res.json({ members: filtered });
  } catch (err) {
    console.error('Admin members list error:', err);
    res.status(500).json({ error: 'Failed to load staff & reporter directory.' });
  }
});

router.get('/api/admin/members/export', async (req, res) => {
  try {
    const typeFilter = String(req.query.type || 'ALL').toUpperCase();
    const all = await getAllReconciledMembers();
    const rows = typeFilter === 'ALL' ? all : all.filter((m) => m.memberType === typeFilter);
    const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const header = [
      'Type', 'Application No', 'Official ID', 'Full Name', 'Bangla Name', 'Department',
      'Designation', 'Email', 'Mobile', 'District', 'Upazila', 'Joining Date', 'Status', 'Validity End', 'Created At',
    ].join(',');
    const lines = rows.map((r) =>
      [
        escapeCsv(r.memberType), escapeCsv(r.applicationNumber), escapeCsv(r.memberIdCode || ''),
        escapeCsv(r.fullName), escapeCsv(r.fullNameBn || ''), escapeCsv(r.departmentNameEn || ''),
        escapeCsv(r.assignedDesignation || r.requestedDesignation), escapeCsv(r.email), escapeCsv(r.mobile),
        escapeCsv(r.district), escapeCsv(r.upazila), escapeCsv(r.joiningDate || ''), escapeCsv(r.status),
        escapeCsv(r.validityEnd ? new Date(r.validityEnd).toISOString().slice(0, 10) : ''),
        escapeCsv(new Date(r.createdAt).toISOString().slice(0, 10)),
      ].join(',')
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="srms-${typeFilter.toLowerCase()}-registry.csv"`);
    res.send('\uFEFF' + [header, ...lines].join('\n'));
  } catch (err) {
    console.error('Export members error:', err);
    res.status(500).json({ error: 'Export failed.' });
  }
});

router.get('/api/admin/members/:type/:id', async (req, res) => {
  try {
    const memberType = parseMemberType(req.params.type);
    const id = parsePositiveInt(req.params.id);
    if (!memberType || !id) {
      res.status(400).json({ error: 'Invalid member type or ID.' });
      return;
    }

    const rawRows =
      memberType === 'STAFF'
        ? await db.select().from(staffProfiles).where(eq(staffProfiles.id, id)).limit(1)
        : await db.select().from(reporterProfiles).where(eq(reporterProfiles.id, id)).limit(1);

    if (!rawRows[0]) {
      res.status(404).json({ error: 'Member record not found.' });
      return;
    }

    const member = await reconcileMemberStatus(memberType, rawRows[0]);
    const [history, suspensions, tokens, cards, attRows, leaveRows] = await Promise.all([
      db
        .select()
        .from(reporterStatusHistory)
        .where(
          memberType === 'STAFF'
            ? eq(reporterStatusHistory.staffId, id)
            : eq(reporterStatusHistory.reporterId, id)
        )
        .orderBy(desc(reporterStatusHistory.createdAt)),
      db.select().from(suspensionHistory).where(eq(suspensionHistory.userId, member.userId)).orderBy(desc(suspensionHistory.createdAt)),
      db
        .select()
        .from(qrVerificationTokens)
        .where(
          memberType === 'STAFF'
            ? eq(qrVerificationTokens.staffId, id)
            : eq(qrVerificationTokens.reporterId, id)
        )
        .orderBy(desc(qrVerificationTokens.createdAt)),
      db.select().from(idCards).where(eq(idCards.userId, member.userId)).orderBy(desc(idCards.createdAt)),
      db.select().from(attendanceRecords).where(eq(attendanceRecords.userId, member.userId)).orderBy(desc(attendanceRecords.workDate)).limit(30),
      db.select().from(leaveApplications).where(eq(leaveApplications.userId, member.userId)).orderBy(desc(leaveApplications.createdAt)).limit(20),
    ]);

    res.json({
      memberType,
      member: {
        ...member,
        memberIdCode: memberType === 'STAFF' ? (member as any).staffIdCode : (member as any).reporterIdCode,
      },
      history,
      suspensions,
      tokens,
      cards,
      activeToken: tokens.find((t) => t.isActive)?.token || null,
      attendance: attRows,
      leaveApplications: leaveRows,
    });
  } catch (err) {
    console.error('Admin member detail error:', err);
    res.status(500).json({ error: 'Failed to load member details.' });
  }
});

router.post('/api/admin/members/:type/:id/approve', async (req: AuthenticatedRequest, res) => {
  try {
    const memberType = parseMemberType(req.params.type);
    const id = parsePositiveInt(req.params.id);
    if (!memberType || !id) {
      res.status(400).json({ error: 'Invalid member type or ID.' });
      return;
    }
    const authUser = req.authUser!;
    const perm = memberType === 'STAFF' ? 'manage_staff' : 'manage_reporters';
    if (authUser.role !== 'SUPER_ADMIN' && !authUser.permissions.includes(perm)) {
      res.status(403).json({ error: 'Permission denied.' });
      return;
    }

    const table = memberType === 'STAFF' ? staffProfiles : reporterProfiles;
    const rows = await db.select().from(table).where(eq(table.id, id)).limit(1);
    const existing: any = rows[0];
    if (!existing) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }

    const now = new Date();
    const existingCode = memberType === 'STAFF' ? existing.staffIdCode : existing.reporterIdCode;
    const officialIdCode = existingCode || (await generateNextMemberIdCode(memberType));
    const assignedDesignation = String(req.body?.assignedDesignation || '').trim() || existing.assignedDesignation || existing.requestedDesignation;
    const departmentId = req.body?.departmentId ? parsePositiveInt(req.body.departmentId) : existing.departmentId;
    let departmentName = existing.departmentName;
    if (departmentId) {
      const deptRow = await db.select().from(departments).where(eq(departments.id, departmentId)).limit(1);
      if (deptRow[0]) departmentName = deptRow[0].nameEn;
    }

    const district = String(req.body?.district || '').trim() || existing.district;
    const upazila = String(req.body?.upazila || '').trim() || existing.upazila;
    const joiningDate = String(req.body?.joiningDate || '').trim() || existing.joiningDate || now.toISOString().slice(0, 10);
    const validityStart = req.body?.validityStart ? new Date(req.body.validityStart) : now;
    const validityEnd = req.body?.validityEnd ? new Date(req.body.validityEnd) : new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

    if (isNaN(validityStart.getTime()) || isNaN(validityEnd.getTime()) || validityEnd <= validityStart) {
      res.status(400).json({ error: 'Valid start and end dates are required (end after start).' });
      return;
    }

    const privateAdminNotes = req.body?.privateAdminNotes !== undefined ? String(req.body.privateAdminNotes) : existing.privateAdminNotes;
    const orgRows = await db.select().from(organizationSettings).limit(1);
    const org = orgRows[0];

    const updateFields: Record<string, unknown> = {
      status: 'ACTIVE',
      assignedDesignation,
      departmentId,
      departmentName,
      district,
      upazila,
      joiningDate,
      validityStart,
      validityEnd,
      approvedAt: now,
      approvedBy: authUser.id,
      privateAdminNotes,
      suspensionStartDate: null,
      suspensionEndDate: null,
      suspensionReasonEn: null,
      suspensionReasonBn: null,
      showSuspensionPublicly: false,
      rejectionReason: null,
      updatedAt: now,
    };
    if (memberType === 'STAFF') updateFields.staffIdCode = officialIdCode;
    else updateFields.reporterIdCode = officialIdCode;

    if (!existing.approvedAt && org) {
      updateFields.leaveBalanceAnnual = org.defaultAnnualLeave;
      updateFields.leaveBalanceSick = org.defaultSickLeave;
      updateFields.leaveBalanceCasual = org.defaultCasualLeave;
    }

    const updated = await db.update(table).set(updateFields).where(eq(table.id, id)).returning();
    await db
      .update(applications)
      .set({ status: 'ACTIVE', reviewedBy: authUser.id, reviewedAt: now })
      .where(eq(applications.applicationNumber, existing.applicationNumber));

    const existingActiveTok = await db
      .select()
      .from(qrVerificationTokens)
      .where(
        and(
          memberType === 'STAFF' ? eq(qrVerificationTokens.staffId, id) : eq(qrVerificationTokens.reporterId, id),
          eq(qrVerificationTokens.isActive, true)
        )
      );
    const qrToken =
      existingActiveTok[0]?.token ||
      (await issueFreshQrToken({
        memberType,
        profileId: id,
        userId: existing.userId,
        idCardNumber: officialIdCode,
        validityEnd,
        actorUserId: authUser.id,
      }));

    await db.insert(reporterStatusHistory).values({
      memberType,
      reporterId: memberType === 'REPORTER' ? id : null,
      staffId: memberType === 'STAFF' ? id : null,
      previousStatus: existing.status,
      newStatus: 'ACTIVE',
      reasonEn: 'Application approved and official ID issued.',
      reasonBn: 'আবেদন অনুমোদিত হয়েছে এবং অফিসিয়াল আইডি প্রদান করা হয়েছে।',
      privateNotes: privateAdminNotes || null,
      changedBy: authUser.id,
    });

    await createNotification({
      userId: existing.userId,
      type: 'APPROVAL',
      titleEn: `Account Approved (${officialIdCode})`,
      titleBn: `অ্যাকাউন্ট অনুমোদিত হয়েছে (${officialIdCode})`,
      messageEn: `Your ${memberType.toLowerCase()} registration is approved (${assignedDesignation}). Attendance, leave, and official ID download are now unlocked.`,
      messageBn: `অভিনন্দন! আপনার নিবন্ধন অনুমোদিত হয়েছে (${assignedDesignation})। এখন উপস্থিতি, ছুটি এবং অফিসিয়াল আইডি কার্ড ডাউনলোড সক্রিয় হয়েছে।`,
      link: memberType === 'STAFF' ? '/staff' : '/reporter',
    });

    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: `APPROVE_${memberType}`,
      entityType: memberType,
      entityId: id,
      details: { officialIdCode, assignedDesignation, departmentId, district },
    });

    res.json({ member: updated[0], officialIdCode, qrToken });
  } catch (err) {
    console.error('Approve member error:', err);
    res.status(500).json({ error: 'Failed to approve application.' });
  }
});

router.post('/api/admin/members/:type/:id/reject', async (req: AuthenticatedRequest, res) => {
  try {
    const memberType = parseMemberType(req.params.type);
    const id = parsePositiveInt(req.params.id);
    if (!memberType || !id) {
      res.status(400).json({ error: 'Invalid member type or ID.' });
      return;
    }
    const authUser = req.authUser!;
    const reason = String(req.body?.reason || '').trim();
    const privateAdminNotes = req.body?.privateAdminNotes !== undefined ? String(req.body.privateAdminNotes) : undefined;
    if (!reason) {
      res.status(400).json({ error: 'Rejection reason is required.' });
      return;
    }

    const table = memberType === 'STAFF' ? staffProfiles : reporterProfiles;
    const rows = await db.select().from(table).where(eq(table.id, id)).limit(1);
    const existing: any = rows[0];
    if (!existing) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    const now = new Date();
    const updated = await db
      .update(table)
      .set({
        status: 'REJECTED',
        rejectionReason: reason,
        privateAdminNotes: privateAdminNotes !== undefined ? privateAdminNotes : existing.privateAdminNotes,
        updatedAt: now,
      })
      .where(eq(table.id, id))
      .returning();

    await db
      .update(applications)
      .set({ status: 'REJECTED', decisionReason: reason, reviewedBy: authUser.id, reviewedAt: now })
      .where(eq(applications.applicationNumber, existing.applicationNumber));

    await db.insert(reporterStatusHistory).values({
      memberType,
      reporterId: memberType === 'REPORTER' ? id : null,
      staffId: memberType === 'STAFF' ? id : null,
      previousStatus: existing.status,
      newStatus: 'REJECTED',
      reasonEn: reason,
      reasonBn: reason,
      privateNotes: privateAdminNotes || null,
      changedBy: authUser.id,
    });

    await revokeUserSessions(existing.userId);
    await createNotification({
      userId: existing.userId,
      type: 'REJECTION',
      titleEn: 'Application Rejected',
      titleBn: 'আবেদন বাতিল করা হয়েছে',
      messageEn: `Your application (${existing.applicationNumber}) was not approved. Reason: ${reason}`,
      messageBn: `আপনার আবেদন (${existing.applicationNumber}) অনুমোদিত হয়নি। কারণ: ${reason}`,
      link: memberType === 'STAFF' ? '/staff' : '/reporter',
    });

    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: `REJECT_${memberType}`,
      entityType: memberType,
      entityId: id,
      details: { reason },
    });

    res.json({ member: updated[0] });
  } catch (err) {
    console.error('Reject member error:', err);
    res.status(500).json({ error: 'Failed to reject application.' });
  }
});

router.post('/api/admin/members/:type/:id/status', async (req: AuthenticatedRequest, res) => {
  try {
    const memberType = parseMemberType(req.params.type);
    const id = parsePositiveInt(req.params.id);
    if (!memberType || !id) {
      res.status(400).json({ error: 'Invalid member type or ID.' });
      return;
    }
    const authUser = req.authUser!;
    const body = req.body || {};
    const newStatus = String(body.status || '').trim();
    if (!['PENDING_APPROVAL', 'ACTIVE', 'TEMPORARILY_SUSPENDED', 'SUSPENDED', 'EXPIRED', 'REJECTED'].includes(newStatus)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }

    const table = memberType === 'STAFF' ? staffProfiles : reporterProfiles;
    const rows = await db.select().from(table).where(eq(table.id, id)).limit(1);
    const existing: any = rows[0];
    if (!existing) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    const reasonEn = String(body.reasonEn || '').trim() || null;
    const reasonBn = String(body.reasonBn || '').trim() || null;
    const privateNotes = String(body.privateAdminNotes || '').trim() || null;
    const showPublicly = Boolean(body.showSuspensionPublicly);
    const startDate = body.suspensionStartDate ? new Date(body.suspensionStartDate) : new Date();
    const endDate = body.suspensionEndDate ? new Date(body.suspensionEndDate) : null;

    if (isNaN(startDate.getTime()) || (endDate && isNaN(endDate.getTime()))) {
      res.status(400).json({ error: 'Invalid suspension date provided.' });
      return;
    }
    if (newStatus === 'TEMPORARILY_SUSPENDED') {
      if (!endDate || (!reasonEn && !reasonBn)) {
        res.status(400).json({ error: 'Temporary suspension requires an expected end date and a description.' });
        return;
      }
      if (endDate < startDate) {
        res.status(400).json({ error: 'Suspension end date cannot be earlier than start date.' });
        return;
      }
    }
    if (newStatus === 'SUSPENDED' && !reasonEn && !reasonBn) {
      res.status(400).json({ error: 'Permanent suspension requires a suspension reason.' });
      return;
    }

    const now = new Date();
    let officialCode = memberType === 'STAFF' ? existing.staffIdCode : existing.reporterIdCode;
    let validityStart = existing.validityStart;
    let validityEnd = existing.validityEnd;

    if (newStatus === 'ACTIVE') {
      if (!officialCode) officialCode = await generateNextMemberIdCode(memberType);
      if (!validityStart) validityStart = now;
      if (!validityEnd || validityEnd < now) validityEnd = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
      const activeTokens = await db
        .select()
        .from(qrVerificationTokens)
        .where(
          and(
            memberType === 'STAFF' ? eq(qrVerificationTokens.staffId, id) : eq(qrVerificationTokens.reporterId, id),
            eq(qrVerificationTokens.isActive, true)
          )
        );
      if (activeTokens.length === 0) {
        await issueFreshQrToken({
          memberType,
          profileId: id,
          userId: existing.userId,
          idCardNumber: officialCode,
          validityEnd,
          actorUserId: authUser.id,
        });
      }
    }

    const updateFields: Record<string, unknown> = {
      status: newStatus,
      validityStart,
      validityEnd,
      suspensionStartDate: newStatus === 'TEMPORARILY_SUSPENDED' ? startDate : null,
      suspensionEndDate: newStatus === 'TEMPORARILY_SUSPENDED' ? endDate : null,
      suspensionReasonEn: newStatus === 'TEMPORARILY_SUSPENDED' || newStatus === 'SUSPENDED' ? reasonEn : null,
      suspensionReasonBn: newStatus === 'TEMPORARILY_SUSPENDED' || newStatus === 'SUSPENDED' ? reasonBn : null,
      showSuspensionPublicly: newStatus === 'TEMPORARILY_SUSPENDED' || newStatus === 'SUSPENDED' ? showPublicly : false,
      privateAdminNotes: privateNotes !== null ? privateNotes : existing.privateAdminNotes,
      updatedAt: now,
    };
    if (memberType === 'STAFF') updateFields.staffIdCode = officialCode;
    else updateFields.reporterIdCode = officialCode;

    const updated = await db.update(table).set(updateFields).where(eq(table.id, id)).returning();

    if (newStatus === 'SUSPENDED' || newStatus === 'TEMPORARILY_SUSPENDED' || newStatus === 'REJECTED') {
      await revokeUserSessions(existing.userId);
    }

    if (newStatus === 'TEMPORARILY_SUSPENDED' || newStatus === 'SUSPENDED') {
      await db.insert(suspensionHistory).values({
        userId: existing.userId,
        memberType,
        reporterId: memberType === 'REPORTER' ? id : null,
        staffId: memberType === 'STAFF' ? id : null,
        suspensionType: newStatus === 'TEMPORARILY_SUSPENDED' ? 'TEMPORARY' : 'PERMANENT',
        startDate,
        endDate: newStatus === 'TEMPORARILY_SUSPENDED' ? endDate : null,
        reasonEn,
        reasonBn,
        privateNotes,
        showPublicly,
        actorUserId: authUser.id,
      });
    }

    await db.insert(reporterStatusHistory).values({
      memberType,
      reporterId: memberType === 'REPORTER' ? id : null,
      staffId: memberType === 'STAFF' ? id : null,
      previousStatus: existing.status,
      newStatus,
      reasonEn,
      reasonBn,
      privateNotes,
      showPublicly,
      startDate: newStatus === 'TEMPORARILY_SUSPENDED' ? startDate : null,
      endDate: newStatus === 'TEMPORARILY_SUSPENDED' ? endDate : null,
      changedBy: authUser.id,
    });

    await createNotification({
      userId: existing.userId,
      type: 'STATUS_CHANGE',
      titleEn: `Account Status Updated: ${newStatus.replace(/_/g, ' ')}`,
      titleBn: 'অ্যাকাউন্টের অবস্থা পরিবর্তিত হয়েছে',
      messageEn: reasonEn || `Your status was updated from ${existing.status} to ${newStatus}.`,
      messageBn: reasonBn || `আপনার অ্যাকাউন্টের বর্তমান অবস্থা: ${newStatus}।`,
      link: memberType === 'STAFF' ? '/staff' : '/reporter',
    });

    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: `CHANGE_STATUS_${newStatus}`,
      entityType: memberType,
      entityId: id,
      details: { previousStatus: existing.status, newStatus, showPublicly, endDate },
    });

    res.json({ member: updated[0] });
  } catch (err) {
    console.error('Status update error:', err);
    res.status(500).json({ error: 'Failed to update status.' });
  }
});

router.patch('/api/admin/members/:type/:id', async (req: AuthenticatedRequest, res) => {
  try {
    const memberType = parseMemberType(req.params.type);
    const id = parsePositiveInt(req.params.id);
    if (!memberType || !id) {
      res.status(400).json({ error: 'Invalid member type or ID.' });
      return;
    }
    const authUser = req.authUser!;
    const body = req.body || {};
    const table = memberType === 'STAFF' ? staffProfiles : reporterProfiles;
    const rows = await db.select().from(table).where(eq(table.id, id)).limit(1);
    const existing: any = rows[0];
    if (!existing) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    const nextValidityStart = body.validityStart ? new Date(body.validityStart) : existing.validityStart;
    const nextValidityEnd = body.validityEnd ? new Date(body.validityEnd) : existing.validityEnd;
    if ((nextValidityStart && isNaN(nextValidityStart.getTime())) || (nextValidityEnd && isNaN(nextValidityEnd.getTime()))) {
      res.status(400).json({ error: 'Invalid validity date.' });
      return;
    }

    let departmentId = existing.departmentId;
    let departmentName = existing.departmentName;
    if (body.departmentId !== undefined) {
      departmentId = body.departmentId ? parsePositiveInt(body.departmentId) : null;
      if (departmentId) {
        const dRow = await db.select().from(departments).where(eq(departments.id, departmentId)).limit(1);
        departmentName = dRow[0]?.nameEn || null;
      } else {
        departmentName = null;
      }
    }

    const updateFields: Record<string, unknown> = {
      fullName: body.fullName ? String(body.fullName).trim() : existing.fullName,
      fullNameBn: body.fullNameBn !== undefined ? String(body.fullNameBn || '').trim() || null : existing.fullNameBn,
      departmentId,
      departmentName,
      assignedDesignation:
        body.assignedDesignation !== undefined ? String(body.assignedDesignation || '').trim() || null : existing.assignedDesignation,
      district: body.district ? String(body.district).trim() : existing.district,
      upazila: body.upazila ? String(body.upazila).trim() : existing.upazila,
      mobile: body.mobile ? String(body.mobile).trim() : existing.mobile,
      address: body.address ? String(body.address).trim() : existing.address,
      joiningDate: body.joiningDate !== undefined ? String(body.joiningDate || '').trim() || null : existing.joiningDate,
      validityStart: nextValidityStart,
      validityEnd: nextValidityEnd,
      leaveBalanceAnnual: body.leaveBalanceAnnual !== undefined ? Number(body.leaveBalanceAnnual) : existing.leaveBalanceAnnual,
      leaveBalanceSick: body.leaveBalanceSick !== undefined ? Number(body.leaveBalanceSick) : existing.leaveBalanceSick,
      leaveBalanceCasual: body.leaveBalanceCasual !== undefined ? Number(body.leaveBalanceCasual) : existing.leaveBalanceCasual,
      privateAdminNotes: body.privateAdminNotes !== undefined ? String(body.privateAdminNotes) : existing.privateAdminNotes,
      updatedAt: new Date(),
    };
    if (memberType === 'STAFF' && body.employmentType) updateFields.employmentType = String(body.employmentType);

    const updated = await db.update(table).set(updateFields).where(eq(table.id, id)).returning();
    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: `EDIT_${memberType}_PROFILE`,
      entityType: memberType,
      entityId: id,
      details: { fields: Object.keys(body) },
    });

    res.json({ member: updated[0] });
  } catch (err) {
    console.error('Edit member error:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

router.post('/api/admin/members/:type/:id/regenerate-qr', async (req: AuthenticatedRequest, res) => {
  try {
    const memberType = parseMemberType(req.params.type);
    const id = parsePositiveInt(req.params.id);
    if (!memberType || !id) {
      res.status(400).json({ error: 'Invalid member type or ID.' });
      return;
    }
    const authUser = req.authUser!;
    const table = memberType === 'STAFF' ? staffProfiles : reporterProfiles;
    const rows = await db.select().from(table).where(eq(table.id, id)).limit(1);
    const existing: any = rows[0];
    if (!existing) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    const officialCode =
      (memberType === 'STAFF' ? existing.staffIdCode : existing.reporterIdCode) ||
      (await generateNextMemberIdCode(memberType));
    const token = await issueFreshQrToken({
      memberType,
      profileId: id,
      userId: existing.userId,
      idCardNumber: officialCode,
      validityEnd: existing.validityEnd,
      actorUserId: authUser.id,
    });

    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: 'REGENERATE_QR_AND_REVOKE_OLD',
      entityType: memberType,
      entityId: id,
      details: { officialCode },
    });

    res.json({ token });
  } catch (err) {
    console.error('Regenerate QR error:', err);
    res.status(500).json({ error: 'Failed to regenerate QR token.' });
  }
});

export default router;
