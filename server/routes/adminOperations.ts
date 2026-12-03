import crypto from 'node:crypto';
import { Router } from 'express';
import { and, asc, desc, eq, like } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  attendanceAuditLogs,
  attendanceRecords,
  auditLogs,
  contactMessages,
  departments,
  designations,
  leaveApplications,
  organizationSettings,
  reporterProfiles,
  staffProfiles,
  users,
} from '../../src/db/schema.ts';
import {
  AuthenticatedRequest,
  hashPassword,
  isSafeUrl,
  parsePositiveInt,
  requirePermission,
  requireRoles,
  ROLE_DEFAULT_PERMISSIONS,
  sanitizeSlug,
} from '../lib/security.ts';
import {
  computeLateStatus,
  createNotification,
  getWorkDateString,
  recordAuditLog,
} from '../lib/memberService.ts';
import { getAllReconciledMembers } from './adminMembers.ts';

const router = Router();

router.get('/api/admin/attendance', requirePermission('manage_attendance'), async (req, res) => {
  try {
    const dateFilter = String(req.query.date || '').trim();
    const monthFilter = String(req.query.month || '').trim();
    const memberTypeFilter = String(req.query.memberType || 'ALL').toUpperCase();

    const members = await getAllReconciledMembers();
    const memberByUserId = new Map(members.map((m) => [m.userId, m]));

    let rows;
    if (dateFilter && /^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
      rows = await db
        .select()
        .from(attendanceRecords)
        .where(eq(attendanceRecords.workDate, dateFilter))
        .orderBy(desc(attendanceRecords.workDate), desc(attendanceRecords.createdAt));
    } else {
      const targetMonth = /^\d{4}-\d{2}$/.test(monthFilter)
        ? monthFilter
        : getWorkDateString().slice(0, 7);
      rows = await db
        .select()
        .from(attendanceRecords)
        .where(like(attendanceRecords.workDate, `${targetMonth}%`))
        .orderBy(desc(attendanceRecords.workDate), desc(attendanceRecords.createdAt));
    }

    const enriched = rows
      .map((r) => {
        const m = memberByUserId.get(r.userId);
        return {
          ...r,
          fullName: m?.fullName || `User #${r.userId}`,
          fullNameBn: m?.fullNameBn || null,
          memberIdCode: m?.memberIdCode || null,
          departmentNameEn: m?.departmentNameEn || null,
          designation: m?.assignedDesignation || m?.requestedDesignation || null,
        };
      })
      .filter((r) => (memberTypeFilter === 'ALL' ? true : r.memberType === memberTypeFilter));

    const audits = await db
      .select()
      .from(attendanceAuditLogs)
      .orderBy(desc(attendanceAuditLogs.createdAt))
      .limit(40);

    res.json({ records: enriched, audits });
  } catch (err) {
    console.error('Admin attendance list error:', err);
    res.status(500).json({ error: 'Failed to load attendance records.' });
  }
});

router.post('/api/admin/attendance/correct', requirePermission('manage_attendance'), async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const b = req.body || {};
    const targetUserId = parsePositiveInt(b.userId);
    const workDate = String(b.workDate || '').trim();
    const status = String(b.status || '').toUpperCase();
    const reason = String(b.reason || '').trim();

    if (!targetUserId || !/^\d{4}-\d{2}-\d{2}$/.test(workDate)) {
      res.status(400).json({ error: 'Valid userId and workDate (YYYY-MM-DD) required.' });
      return;
    }
    if (!['PRESENT', 'LATE', 'ABSENT', 'HALF_DAY', 'ON_LEAVE'].includes(status)) {
      res.status(400).json({ error: 'Invalid attendance status.' });
      return;
    }
    if (!reason) {
      res.status(400).json({ error: 'Correction reason is required for audit trail.' });
      return;
    }

    const userRows = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1);
    if (!userRows[0]) {
      res.status(404).json({ error: 'Employee user not found.' });
      return;
    }

    const checkInAt = b.checkInAt ? new Date(b.checkInAt) : null;
    const checkOutAt = b.checkOutAt ? new Date(b.checkOutAt) : null;
    if ((checkInAt && isNaN(checkInAt.getTime())) || (checkOutAt && isNaN(checkOutAt.getTime()))) {
      res.status(400).json({ error: 'Invalid check-in or check-out timestamp.' });
      return;
    }

    const orgRows = await db.select().from(organizationSettings).limit(1);
    const org = orgRows[0];
    const lateMeta =
      checkInAt && (status === 'PRESENT' || status === 'LATE')
        ? computeLateStatus(checkInAt, org?.workStartTime || '09:30', org?.lateThresholdMinutes ?? 15)
        : { isLate: status === 'LATE', lateMinutes: 0 };

    const workHoursMinutes =
      checkInAt && checkOutAt && checkOutAt > checkInAt
        ? Math.round((checkOutAt.getTime() - checkInAt.getTime()) / 60000)
        : 0;

    const existingRows = await db
      .select()
      .from(attendanceRecords)
      .where(and(eq(attendanceRecords.userId, targetUserId), eq(attendanceRecords.workDate, workDate)))
      .limit(1);

    const now = new Date();
    let record;
    if (existingRows[0]) {
      const prev = existingRows[0];
      const updated = await db
        .update(attendanceRecords)
        .set({
          status,
          checkInAt: checkInAt ?? prev.checkInAt,
          checkOutAt: checkOutAt ?? prev.checkOutAt,
          isLate: status === 'LATE' ? true : lateMeta.isLate,
          lateMinutes: lateMeta.lateMinutes,
          workHoursMinutes: workHoursMinutes || prev.workHoursMinutes,
          correctedBy: authUser.id,
          correctionReason: reason,
          updatedAt: now,
        })
        .where(eq(attendanceRecords.id, prev.id))
        .returning();
      record = updated[0];

      await db.insert(attendanceAuditLogs).values({
        attendanceId: record.id,
        targetUserId,
        actorUserId: authUser.id,
        actorName: authUser.fullName,
        previousCheckIn: prev.checkInAt,
        previousCheckOut: prev.checkOutAt,
        previousStatus: prev.status,
        newCheckIn: record.checkInAt,
        newCheckOut: record.checkOutAt,
        newStatus: record.status,
        reason,
      });
    } else {
      const inserted = await db
        .insert(attendanceRecords)
        .values({
          userId: targetUserId,
          memberType: userRows[0].role === 'REPORTER' ? 'REPORTER' : 'STAFF',
          workDate,
          checkInAt,
          checkOutAt,
          status,
          isLate: status === 'LATE' ? true : lateMeta.isLate,
          lateMinutes: lateMeta.lateMinutes,
          workHoursMinutes,
          correctedBy: authUser.id,
          correctionReason: reason,
        })
        .returning();
      record = inserted[0];

      await db.insert(attendanceAuditLogs).values({
        attendanceId: record.id,
        targetUserId,
        actorUserId: authUser.id,
        actorName: authUser.fullName,
        previousCheckIn: null,
        previousCheckOut: null,
        previousStatus: null,
        newCheckIn: record.checkInAt,
        newCheckOut: record.checkOutAt,
        newStatus: record.status,
        reason,
      });
    }

    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: 'ATTENDANCE_ADMIN_CORRECTION',
      entityType: 'ATTENDANCE',
      entityId: record.id,
      details: { targetUserId, workDate, status, reason },
    });

    res.json({ record });
  } catch (err) {
    console.error('Attendance correction error:', err);
    res.status(500).json({ error: 'Failed to correct attendance.' });
  }
});

router.get('/api/admin/attendance/export', requirePermission('manage_attendance'), async (req, res) => {
  try {
    const month = String(req.query.month || '').trim() || getWorkDateString().slice(0, 7);
    const members = await getAllReconciledMembers();
    const memberMap = new Map(members.map((m) => [m.userId, m]));
    const rows = await db
      .select()
      .from(attendanceRecords)
      .where(like(attendanceRecords.workDate, `${month}%`))
      .orderBy(desc(attendanceRecords.workDate));

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'Date', 'Employee Name', 'Official ID', 'Type', 'Status',
      'Check In', 'Check Out', 'Late Minutes', 'Work Minutes', 'Correction Reason',
    ].join(',');
    const lines = rows.map((r) => {
      const m = memberMap.get(r.userId);
      return [
        esc(r.workDate), esc(m?.fullName || `User #${r.userId}`), esc(m?.memberIdCode || ''),
        esc(r.memberType), esc(r.status),
        esc(r.checkInAt ? new Date(r.checkInAt).toISOString() : ''),
        esc(r.checkOutAt ? new Date(r.checkOutAt).toISOString() : ''),
        esc(r.lateMinutes), esc(r.workHoursMinutes), esc(r.correctionReason || ''),
      ].join(',');
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="attendance-${month}.csv"`);
    res.send('\uFEFF' + [header, ...lines].join('\n'));
  } catch (err) {
    console.error('Attendance export error:', err);
    res.status(500).json({ error: 'Attendance export failed.' });
  }
});

router.get('/api/admin/leave', requirePermission('manage_leave'), async (req, res) => {
  try {
    const statusFilter = String(req.query.status || 'ALL').toUpperCase();
    const [leaves, members] = await Promise.all([
      db.select().from(leaveApplications).orderBy(desc(leaveApplications.createdAt)),
      getAllReconciledMembers(),
    ]);
    const memberMap = new Map(members.map((m) => [m.userId, m]));

    const enriched = leaves
      .filter((l) => (statusFilter === 'ALL' ? true : l.status === statusFilter))
      .map((l) => {
        const m = memberMap.get(l.userId);
        return {
          ...l,
          fullName: m?.fullName || `User #${l.userId}`,
          fullNameBn: m?.fullNameBn || null,
          memberIdCode: m?.memberIdCode || null,
          departmentNameEn: m?.departmentNameEn || null,
          designation: m?.assignedDesignation || m?.requestedDesignation || null,
          balances: m
            ? { annual: m.leaveBalanceAnnual, sick: m.leaveBalanceSick, casual: m.leaveBalanceCasual }
            : null,
        };
      });

    res.json({ leaveApplications: enriched });
  } catch (err) {
    console.error('Admin leave list error:', err);
    res.status(500).json({ error: 'Failed to load leave applications.' });
  }
});

router.post('/api/admin/leave/:id/review', requirePermission('manage_leave'), async (req: AuthenticatedRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid leave application ID.' });
      return;
    }
    const authUser = req.authUser!;
    const decision = String(req.body?.status || '').toUpperCase();
    const adminComment = String(req.body?.adminComment || '').trim() || null;

    if (!['APPROVED', 'REJECTED'].includes(decision)) {
      res.status(400).json({ error: 'Decision must be APPROVED or REJECTED.' });
      return;
    }
    if (decision === 'REJECTED' && !adminComment) {
      res.status(400).json({ error: 'Comment is required when rejecting leave.' });
      return;
    }

    const rows = await db.select().from(leaveApplications).where(eq(leaveApplications.id, id)).limit(1);
    const existing = rows[0];
    if (!existing) {
      res.status(404).json({ error: 'Leave application not found.' });
      return;
    }
    if (existing.status !== 'PENDING') {
      res.status(400).json({ error: 'This leave application was already processed.' });
      return;
    }

    const profileTable = existing.memberType === 'STAFF' ? staffProfiles : reporterProfiles;
    const profileRows = await db.select().from(profileTable).where(eq(profileTable.userId, existing.userId)).limit(1);
    const profile = profileRows[0];

    if (decision === 'APPROVED' && profile) {
      if (existing.leaveType === 'ANNUAL') {
        await db
          .update(profileTable)
          .set({ leaveBalanceAnnual: Math.max(0, profile.leaveBalanceAnnual - existing.totalDays), updatedAt: new Date() })
          .where(eq(profileTable.id, profile.id));
      } else if (existing.leaveType === 'SICK') {
        await db
          .update(profileTable)
          .set({ leaveBalanceSick: Math.max(0, profile.leaveBalanceSick - existing.totalDays), updatedAt: new Date() })
          .where(eq(profileTable.id, profile.id));
      } else if (existing.leaveType === 'CASUAL') {
        await db
          .update(profileTable)
          .set({ leaveBalanceCasual: Math.max(0, profile.leaveBalanceCasual - existing.totalDays), updatedAt: new Date() })
          .where(eq(profileTable.id, profile.id));
      }

      const s = new Date(`${existing.startDate}T00:00:00Z`);
      const e = new Date(`${existing.endDate}T00:00:00Z`);
      for (let d = new Date(s); d <= e; d = new Date(d.getTime() + 86400000)) {
        const ds = d.toISOString().slice(0, 10);
        const attExisting = await db
          .select({ id: attendanceRecords.id })
          .from(attendanceRecords)
          .where(and(eq(attendanceRecords.userId, existing.userId), eq(attendanceRecords.workDate, ds)))
          .limit(1);
        if (attExisting.length === 0) {
          await db.insert(attendanceRecords).values({
            userId: existing.userId,
            memberType: existing.memberType,
            workDate: ds,
            status: 'ON_LEAVE',
            notes: `${existing.leaveType} Leave Approved`,
          });
        }
      }
    }

    const now = new Date();
    const updated = await db
      .update(leaveApplications)
      .set({ status: decision, adminComment, reviewedBy: authUser.id, reviewedAt: now, updatedAt: now })
      .where(eq(leaveApplications.id, id))
      .returning();

    await createNotification({
      userId: existing.userId,
      type: `LEAVE_${decision}`,
      titleEn: `Leave Request ${decision}`,
      titleBn: `ছুটির আবেদন ${decision === 'APPROVED' ? 'অনুমোদিত' : 'বাতিল'} হয়েছে`,
      messageEn: `Your ${existing.leaveType} leave request (${existing.startDate} to ${existing.endDate}) was ${decision.toLowerCase()}.${adminComment ? ` Note: ${adminComment}` : ''}`,
      messageBn: `${existing.startDate} থেকে ${existing.endDate} পর্যন্ত আপনার ছুটির আবেদনটি ${decision === 'APPROVED' ? 'অনুমোদিত' : 'বাতিল'} করা হয়েছে।`,
      link: existing.memberType === 'STAFF' ? '/staff' : '/reporter',
    });

    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: `LEAVE_${decision}`,
      entityType: 'LEAVE',
      entityId: id,
      details: { targetUserId: existing.userId, leaveType: existing.leaveType, totalDays: existing.totalDays, adminComment },
    });

    res.json({ leaveApplication: updated[0] });
  } catch (err) {
    console.error('Review leave error:', err);
    res.status(500).json({ error: 'Failed to process leave decision.' });
  }
});

router.get('/api/admin/departments', async (_req, res) => {
  try {
    const [deptRows, desigRows] = await Promise.all([
      db.select().from(departments).orderBy(asc(departments.sortOrder), asc(departments.id)),
      db.select().from(designations).orderBy(asc(designations.sortOrder), asc(designations.id)),
    ]);
    res.json({ departments: deptRows, designations: desigRows });
  } catch (err) {
    console.error('Load departments error:', err);
    res.status(500).json({ error: 'Failed to load departments & designations.' });
  }
});

router.post('/api/admin/departments', requirePermission('manage_departments'), async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const nameEn = String(req.body?.nameEn || '').trim();
    const nameBn = String(req.body?.nameBn || '').trim();
    const code = String(req.body?.code || '').trim().toUpperCase();
    if (!nameEn || !nameBn || !code) {
      res.status(400).json({ error: 'Department code, English name, and Bangla name required.' });
      return;
    }
    const inserted = await db
      .insert(departments)
      .values({
        slug: sanitizeSlug(nameEn),
        code,
        nameEn,
        nameBn,
        descriptionEn: req.body?.descriptionEn ? String(req.body.descriptionEn).trim() : null,
        descriptionBn: req.body?.descriptionBn ? String(req.body.descriptionBn).trim() : null,
        sortOrder: Number(req.body?.sortOrder || 10),
      })
      .returning();

    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: 'CREATE_DEPARTMENT',
      entityType: 'DEPARTMENT',
      entityId: inserted[0].id,
      details: { code, nameEn },
    });
    res.status(201).json({ department: inserted[0] });
  } catch (err) {
    console.error('Create department error:', err);
    res.status(500).json({ error: 'Failed to create department (code may already exist).' });
  }
});

router.delete('/api/admin/departments/:id', requirePermission('manage_departments'), async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid department ID.' });
      return;
    }
    const deleted = await db.delete(departments).where(eq(departments.id, id)).returning();
    if (!deleted[0]) {
      res.status(404).json({ error: 'Department not found.' });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Delete department error:', err);
    res.status(500).json({ error: 'Failed to delete department.' });
  }
});

router.post('/api/admin/designations', requirePermission('manage_departments'), async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const nameEn = String(req.body?.nameEn || '').trim();
    const nameBn = String(req.body?.nameBn || '').trim();
    const category = String(req.body?.category || 'BOTH').toUpperCase();
    const departmentId = req.body?.departmentId ? parsePositiveInt(req.body.departmentId) : null;
    if (!nameEn || !nameBn || !['STAFF', 'REPORTER', 'BOTH'].includes(category)) {
      res.status(400).json({ error: 'Designation names and valid category required.' });
      return;
    }
    const inserted = await db
      .insert(designations)
      .values({ slug: sanitizeSlug(nameEn), nameEn, nameBn, category, departmentId, sortOrder: Number(req.body?.sortOrder || 20) })
      .returning();

    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: 'CREATE_DESIGNATION',
      entityType: 'DESIGNATION',
      entityId: inserted[0].id,
      details: { nameEn, category },
    });
    res.status(201).json({ designation: inserted[0] });
  } catch (err) {
    console.error('Create designation error:', err);
    res.status(500).json({ error: 'Failed to create designation.' });
  }
});

router.delete('/api/admin/designations/:id', requirePermission('manage_departments'), async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid designation ID.' });
      return;
    }
    await db.delete(designations).where(eq(designations.id, id));
    res.json({ success: true });
  } catch (err) {
    console.error('Delete designation error:', err);
    res.status(500).json({ error: 'Failed to delete designation.' });
  }
});

router.get('/api/admin/users', requirePermission('manage_users'), async (_req, res) => {
  try {
    const staffUsers = await db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        permissions: users.permissions,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));
    res.json({ users: staffUsers });
  } catch (err) {
    console.error('Admin users error:', err);
    res.status(500).json({ error: 'Failed to load users.' });
  }
});

router.post('/api/admin/users', requireRoles('SUPER_ADMIN', 'ADMIN'), requirePermission('manage_users'), async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const email = String(req.body?.email || '').trim().toLowerCase();
    const fullName = String(req.body?.fullName || '').trim();
    const password = String(req.body?.password || '');
    const role = String(req.body?.role || 'HR_MANAGER').toUpperCase();
    if (!email || !fullName || password.length < 8) {
      res.status(400).json({ error: 'Valid email, full name, and 8+ character password required.' });
      return;
    }
    if (!['ADMIN', 'HR_MANAGER', 'STAFF_MANAGER'].includes(role)) {
      res.status(400).json({ error: 'Role must be ADMIN, HR_MANAGER, or STAFF_MANAGER.' });
      return;
    }
    if (role === 'ADMIN' && authUser.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Only Super Admin can create Admins.' });
      return;
    }

    const permissions = Array.isArray(req.body?.permissions)
      ? req.body.permissions
      : ROLE_DEFAULT_PERMISSIONS[role] || [];
    const dup = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (dup.length > 0) {
      res.status(409).json({ error: 'Email already exists.' });
      return;
    }

    const inserted = await db
      .insert(users)
      .values({ email, fullName, passwordHash: hashPassword(password), role, permissions, isActive: true })
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        permissions: users.permissions,
        isActive: users.isActive,
        createdAt: users.createdAt,
      });

    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: 'CREATE_ADMIN_USER',
      entityType: 'USER',
      entityId: inserted[0].id,
      details: { email, role, permissions },
    });

    res.status(201).json({ user: inserted[0] });
  } catch (err) {
    console.error('Create admin user error:', err);
    res.status(500).json({ error: 'Failed to create administrative user.' });
  }
});

router.patch('/api/admin/users/:id', requireRoles('SUPER_ADMIN', 'ADMIN'), requirePermission('manage_users'), async (req: AuthenticatedRequest, res) => {
  try {
    const targetId = parsePositiveInt(req.params.id);
    if (!targetId) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    const authUser = req.authUser!;
    const rows = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    const target = rows[0];
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (target.role === 'SUPER_ADMIN' && authUser.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Cannot modify Super Admin.' });
      return;
    }
    if (target.role === 'ADMIN' && authUser.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Only Super Admin can modify Admin accounts.' });
      return;
    }
    if (req.body?.role && !['ADMIN', 'HR_MANAGER', 'STAFF_MANAGER', 'STAFF', 'REPORTER'].includes(req.body.role)) {
      res.status(400).json({ error: 'Invalid target role.' });
      return;
    }
    if (req.body?.role === 'ADMIN' && authUser.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Only Super Admin can assign Admin role.' });
      return;
    }
    if (targetId === authUser.id && req.body?.isActive === false) {
      res.status(400).json({ error: 'You cannot deactivate your own account.' });
      return;
    }

    const nextIsActive = req.body?.isActive !== undefined ? Boolean(req.body.isActive) : target.isActive;
    const nextRole = req.body?.role && target.role !== 'SUPER_ADMIN' ? req.body.role : target.role;
    const nextPermissions = Array.isArray(req.body?.permissions)
      ? req.body.permissions
      : req.body?.role && nextRole !== target.role
      ? ROLE_DEFAULT_PERMISSIONS[nextRole] || []
      : target.permissions;

    const shouldRevoke = !nextIsActive || nextRole !== target.role || req.body?.permissions !== undefined;
    const updated = await db
      .update(users)
      .set({
        isActive: nextIsActive,
        role: nextRole,
        permissions: nextPermissions,
        sessionVersion: shouldRevoke ? target.sessionVersion + 1 : target.sessionVersion,
        updatedAt: new Date(),
      })
      .where(eq(users.id, targetId))
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        permissions: users.permissions,
        isActive: users.isActive,
        createdAt: users.createdAt,
      });

    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: 'UPDATE_USER_ACCESS',
      entityType: 'USER',
      entityId: targetId,
      details: { isActive: nextIsActive, role: nextRole },
    });

    res.json({ user: updated[0] });
  } catch (err) {
    console.error('Update user error:', err);
    res.status(500).json({ error: 'Failed to update user.' });
  }
});

router.post('/api/admin/users/:id/reset-token', requireRoles('SUPER_ADMIN', 'ADMIN'), requirePermission('manage_users'), async (req: AuthenticatedRequest, res) => {
  try {
    const targetId = parsePositiveInt(req.params.id);
    if (!targetId) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    const authUser = req.authUser!;
    const rows = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    const target = rows[0];
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (target.role === 'SUPER_ADMIN' && authUser.role !== 'SUPER_ADMIN') {
      res.status(403).json({ error: 'Only Super Admin can reset Super Admin.' });
      return;
    }

    const rawCode = crypto.randomBytes(4).toString('hex').toUpperCase();
    const tokenHash = crypto.createHash('sha256').update(rawCode).digest('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await db
      .update(users)
      .set({ resetTokenHash: tokenHash, resetTokenExpiresAt: expiresAt, updatedAt: new Date() })
      .where(eq(users.id, targetId));

    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: 'ISSUE_PASSWORD_RECOVERY_CODE',
      entityType: 'USER',
      entityId: targetId,
    });

    res.json({ email: target.email, recoveryCode: rawCode, expiresAt: expiresAt.toISOString() });
  } catch (err) {
    console.error('Issue reset token error:', err);
    res.status(500).json({ error: 'Failed to generate recovery code.' });
  }
});

router.get('/api/admin/audit-logs', requireRoles('SUPER_ADMIN', 'ADMIN'), async (_req, res) => {
  try {
    const logs = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(200);
    res.json({ logs });
  } catch (err) {
    console.error('Audit logs error:', err);
    res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

router.get('/api/admin/settings', requireRoles('SUPER_ADMIN', 'ADMIN'), requirePermission('manage_settings'), async (_req, res) => {
  try {
    const rows = await db.select().from(organizationSettings).limit(1);
    res.json({ settings: rows[0] || null });
  } catch (err) {
    console.error('Admin settings fetch error:', err);
    res.status(500).json({ error: 'Failed to fetch settings.' });
  }
});

router.patch('/api/admin/settings', requireRoles('SUPER_ADMIN', 'ADMIN'), requirePermission('manage_settings'), async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const rows = await db.select().from(organizationSettings).limit(1);
    const existing = rows[0];
    if (!existing) {
      res.status(404).json({ error: 'Organization settings not found.' });
      return;
    }
    const b = req.body || {};
    if (!isSafeUrl(b.logoUrl) || !isSafeUrl(b.signatureImageUrl) || !isSafeUrl(b.websiteUrl)) {
      res.status(400).json({ error: 'Invalid logo, signature, or website URL.' });
      return;
    }
    const hexRegex = /^#[0-9a-fA-F]{6}$/;
    const updated = await db
      .update(organizationSettings)
      .set({
        orgNameEn: b.orgNameEn ?? existing.orgNameEn,
        orgNameBn: b.orgNameBn ?? existing.orgNameBn,
        taglineEn: b.taglineEn ?? existing.taglineEn,
        taglineBn: b.taglineBn ?? existing.taglineBn,
        logoUrl: b.logoUrl !== undefined ? b.logoUrl : existing.logoUrl,
        signatureImageUrl: b.signatureImageUrl !== undefined ? b.signatureImageUrl : existing.signatureImageUrl,
        primaryColor: b.primaryColor && hexRegex.test(b.primaryColor) ? b.primaryColor : existing.primaryColor,
        accentColor: b.accentColor && hexRegex.test(b.accentColor) ? b.accentColor : existing.accentColor,
        secondaryColor: b.secondaryColor && hexRegex.test(b.secondaryColor) ? b.secondaryColor : existing.secondaryColor,
        idCardTheme: b.idCardTheme ?? existing.idCardTheme,
        idCardHeaderTitleEn: b.idCardHeaderTitleEn ?? existing.idCardHeaderTitleEn,
        idCardHeaderTitleBn: b.idCardHeaderTitleBn ?? existing.idCardHeaderTitleBn,
        officialEmail: b.officialEmail ?? existing.officialEmail,
        officialPhone: b.officialPhone ?? existing.officialPhone,
        officeAddressEn: b.officeAddressEn ?? existing.officeAddressEn,
        officeAddressBn: b.officeAddressBn ?? existing.officeAddressBn,
        websiteUrl: b.websiteUrl ?? existing.websiteUrl,
        socialLinks: b.socialLinks ?? existing.socialLinks,
        aboutEn: b.aboutEn ?? existing.aboutEn,
        aboutBn: b.aboutBn ?? existing.aboutBn,
        privacyEn: b.privacyEn ?? existing.privacyEn,
        privacyBn: b.privacyBn ?? existing.privacyBn,
        termsEn: b.termsEn ?? existing.termsEn,
        termsBn: b.termsBn ?? existing.termsBn,
        authorizedSignatoryName: b.authorizedSignatoryName ?? existing.authorizedSignatoryName,
        authorizedSignatoryTitle: b.authorizedSignatoryTitle ?? existing.authorizedSignatoryTitle,
        workStartTime: b.workStartTime ?? existing.workStartTime,
        lateThresholdMinutes: b.lateThresholdMinutes !== undefined ? Number(b.lateThresholdMinutes) : existing.lateThresholdMinutes,
        defaultAnnualLeave: b.defaultAnnualLeave !== undefined ? Number(b.defaultAnnualLeave) : existing.defaultAnnualLeave,
        defaultSickLeave: b.defaultSickLeave !== undefined ? Number(b.defaultSickLeave) : existing.defaultSickLeave,
        defaultCasualLeave: b.defaultCasualLeave !== undefined ? Number(b.defaultCasualLeave) : existing.defaultCasualLeave,
        updatedAt: new Date(),
      })
      .where(eq(organizationSettings.id, existing.id))
      .returning();

    await recordAuditLog({
      actorUserId: authUser.id,
      actorName: authUser.fullName,
      actorRole: authUser.role,
      action: 'UPDATE_ORGANIZATION_SETTINGS',
      entityType: 'SETTINGS',
      entityId: existing.id,
    });

    res.json({ settings: updated[0] });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ error: 'Failed to update settings.' });
  }
});

router.get('/api/admin/contact-messages', requireRoles('SUPER_ADMIN', 'ADMIN'), requirePermission('manage_settings'), async (_req, res) => {
  try {
    const messages = await db.select().from(contactMessages).orderBy(desc(contactMessages.createdAt)).limit(50);
    res.json({ messages });
  } catch (err) {
    console.error('Contact messages fetch error:', err);
    res.status(500).json({ error: 'Failed to load contact messages.' });
  }
});

export default router;
