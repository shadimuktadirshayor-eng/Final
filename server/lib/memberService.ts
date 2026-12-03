import crypto from 'node:crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  auditLogs,
  idCards,
  notifications,
  qrVerificationTokens,
  reporterProfiles,
  reporterStatusHistory,
  staffProfiles,
  suspensionHistory,
  users,
} from '../../src/db/schema.ts';

export type MemberType = 'STAFF' | 'REPORTER';

export async function recordAuditLog(params: {
  actorUserId?: number | null;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string | number;
  details?: Record<string, unknown>;
}) {
  await db.insert(auditLogs).values({
    actorUserId: params.actorUserId ?? null,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: params.action,
    entityType: params.entityType,
    entityId: String(params.entityId),
    details: params.details || {},
  });
}

export async function createNotification(params: {
  userId: number;
  type: string;
  titleEn: string;
  titleBn: string;
  messageEn: string;
  messageBn: string;
  link?: string;
}) {
  await db.insert(notifications).values({
    userId: params.userId,
    type: params.type,
    titleEn: params.titleEn,
    titleBn: params.titleBn,
    messageEn: params.messageEn,
    messageBn: params.messageBn,
    link: params.link || null,
  });
}

export async function revokeUserSessions(userId: number) {
  await db
    .update(users)
    .set({
      sessionVersion: sql`${users.sessionVersion} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
}

export async function generateNextApplicationNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const [staffCountRes, repCountRes] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(staffProfiles),
    db.select({ count: sql<number>`count(*)::int` }).from(reporterProfiles),
  ]);
  const seq = (staffCountRes[0]?.count || 0) + (repCountRes[0]?.count || 0) + 1;
  return `APP-${year}-${String(seq).padStart(4, '0')}`;
}

export async function generateNextMemberIdCode(type: MemberType): Promise<string> {
  const year = new Date().getFullYear();
  if (type === 'STAFF') {
    const countRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(staffProfiles)
      .where(sql`${staffProfiles.staffIdCode} IS NOT NULL`);
    const nextSeq = (countRes[0]?.count || 0) + 1;
    return `SRMS-ST-${year}-${String(nextSeq).padStart(4, '0')}`;
  }
  const countRes = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(reporterProfiles)
    .where(sql`${reporterProfiles.reporterIdCode} IS NOT NULL`);
  const nextSeq = (countRes[0]?.count || 0) + 1;
  return `SRMS-RP-${year}-${String(nextSeq).padStart(4, '0')}`;
}

export async function issueFreshQrToken(params: {
  memberType: MemberType;
  profileId: number;
  userId: number;
  idCardNumber: string;
  validityEnd?: Date | null;
  actorUserId?: number | null;
}): Promise<string> {
  const now = new Date();

  await db
    .update(qrVerificationTokens)
    .set({
      isActive: false,
      revokedAt: now,
      revokedBy: params.actorUserId ?? null,
    })
    .where(
      and(
        params.memberType === 'STAFF'
          ? eq(qrVerificationTokens.staffId, params.profileId)
          : eq(qrVerificationTokens.reporterId, params.profileId),
        eq(qrVerificationTokens.isActive, true)
      )
    );

  await db
    .update(idCards)
    .set({ status: 'REVOKED' })
    .where(
      and(
        eq(idCards.userId, params.userId),
        eq(idCards.status, 'ACTIVE')
      )
    );

  const token = crypto.randomBytes(18).toString('base64url');
  const insertedTokens = await db
    .insert(qrVerificationTokens)
    .values({
      memberType: params.memberType,
      staffId: params.memberType === 'STAFF' ? params.profileId : null,
      reporterId: params.memberType === 'REPORTER' ? params.profileId : null,
      token,
      isActive: true,
    })
    .returning();

  await db.insert(idCards).values({
    idCardNumber: params.idCardNumber,
    userId: params.userId,
    memberType: params.memberType,
    staffId: params.memberType === 'STAFF' ? params.profileId : null,
    reporterId: params.memberType === 'REPORTER' ? params.profileId : null,
    qrTokenId: insertedTokens[0].id,
    status: 'ACTIVE',
    validityEnd: params.validityEnd ?? null,
    issuedBy: params.actorUserId ?? null,
  });

  return token;
}

export async function reconcileMemberStatus<
  T extends {
    id: number;
    userId: number;
    status: string;
    suspensionEndDate: Date | null;
    validityEnd: Date | null;
  }
>(memberType: MemberType, profile: T): Promise<T> {
  const now = new Date();
  const table = memberType === 'STAFF' ? staffProfiles : reporterProfiles;

  // Auto-restore expired temporary suspension across restarts
  if (
    profile.status === 'TEMPORARILY_SUSPENDED' &&
    profile.suspensionEndDate &&
    now > new Date(profile.suspensionEndDate)
  ) {
    const nextStatus =
      profile.validityEnd && now > new Date(profile.validityEnd)
        ? 'EXPIRED'
        : 'ACTIVE';

    const updated = await db
      .update(table)
      .set({
        status: nextStatus,
        suspensionStartDate: null,
        suspensionEndDate: null,
        suspensionReasonEn: null,
        suspensionReasonBn: null,
        showSuspensionPublicly: false,
        updatedAt: now,
      })
      .where(eq(table.id, profile.id))
      .returning();

    const latestSusp = await db
      .select()
      .from(suspensionHistory)
      .where(
        and(
          eq(suspensionHistory.userId, profile.userId),
          eq(suspensionHistory.suspensionType, 'TEMPORARY'),
          eq(suspensionHistory.isAutoRestored, false)
        )
      )
      .orderBy(desc(suspensionHistory.createdAt))
      .limit(1);

    if (latestSusp[0]) {
      await db
        .update(suspensionHistory)
        .set({ isAutoRestored: true, restoredAt: now })
        .where(eq(suspensionHistory.id, latestSusp[0].id));
    }

    await db.insert(reporterStatusHistory).values({
      memberType,
      reporterId: memberType === 'REPORTER' ? profile.id : null,
      staffId: memberType === 'STAFF' ? profile.id : null,
      previousStatus: 'TEMPORARILY_SUSPENDED',
      newStatus: nextStatus,
      reasonEn: 'Temporary suspension period expired automatically.',
      reasonBn: 'সাময়িক স্থগিতাদেশের সময়সীমা শেষ হওয়ায় স্বয়ংক্রিয়ভাবে পুনর্বহাল হয়েছে।',
      showPublicly: false,
    });

    await createNotification({
      userId: profile.userId,
      type: 'STATUS_RESTORED',
      titleEn: 'Account Status Restored',
      titleBn: 'অ্যাকাউন্ট পুনরায় সক্রিয় হয়েছে',
      messageEn: `Your temporary suspension period has ended. Current status: ${nextStatus}.`,
      messageBn: `আপনার সাময়িক স্থগিতাদেশের মেয়াদ শেষ হয়েছে। বর্তমান অবস্থা: ${nextStatus}।`,
      link: memberType === 'STAFF' ? '/staff' : '/reporter',
    });

    await recordAuditLog({
      actorName: 'System Scheduler',
      actorRole: 'SYSTEM',
      action: 'AUTO_RESTORE_TEMPORARY_SUSPENSION',
      entityType: memberType,
      entityId: profile.id,
      details: { previousStatus: 'TEMPORARILY_SUSPENDED', newStatus: nextStatus },
    });

    return updated[0] as unknown as T;
  }

  // Mark ID Card as EXPIRED once validityEnd passes
  if (
    profile.status === 'ACTIVE' &&
    profile.validityEnd &&
    now > new Date(profile.validityEnd)
  ) {
    const updated = await db
      .update(table)
      .set({ status: 'EXPIRED', updatedAt: now })
      .where(eq(table.id, profile.id))
      .returning();

    await db
      .update(idCards)
      .set({ status: 'EXPIRED' })
      .where(and(eq(idCards.userId, profile.userId), eq(idCards.status, 'ACTIVE')));

    await db.insert(reporterStatusHistory).values({
      memberType,
      reporterId: memberType === 'REPORTER' ? profile.id : null,
      staffId: memberType === 'STAFF' ? profile.id : null,
      previousStatus: 'ACTIVE',
      newStatus: 'EXPIRED',
      reasonEn: 'Official ID validity period expired.',
      reasonBn: 'অফিসিয়াল আইডি কার্ডের মেয়াদ শেষ হয়েছে।',
    });

    return updated[0] as unknown as T;
  }

  return profile;
}

export function getWorkDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function computeLateStatus(
  checkInTime: Date,
  workStartTime: string = '09:30',
  graceMinutes: number = 15
): { status: 'PRESENT' | 'LATE'; isLate: boolean; lateMinutes: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(checkInTime)
    .split(':');
  const currentMins = Number(parts[0]) * 60 + Number(parts[1]);
  const [startH, startM] = workStartTime.split(':').map((n) => Number(n) || 0);
  const thresholdMins = startH * 60 + startM + graceMinutes;
  const diff = currentMins - thresholdMins;
  if (diff > 0) {
    return { status: 'LATE', isLate: true, lateMinutes: diff };
  }
  return { status: 'PRESENT', isLate: false, lateMinutes: 0 };
}

export function calculateInclusiveDays(startDate: string, endDate: string): number {
  const s = new Date(`${startDate}T00:00:00Z`);
  const e = new Date(`${endDate}T00:00:00Z`);
  if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) return 0;
  return Math.round((e.getTime() - s.getTime()) / (24 * 60 * 60 * 1000)) + 1;
}
