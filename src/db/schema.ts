import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').unique(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'),
    fullName: text('full_name').notNull(),
    role: text('role').notNull().default('STAFF'),
    // SUPER_ADMIN | ADMIN | HR_MANAGER | STAFF_MANAGER | STAFF | REPORTER
    permissions: jsonb('permissions').$type<string[]>().default([]),
    isActive: boolean('is_active').notNull().default(true),
    sessionVersion: integer('session_version').notNull().default(1),
    resetTokenHash: text('reset_token_hash'),
    resetTokenExpiresAt: timestamp('reset_token_expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('users_role_idx').on(table.role)]
);

export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  code: text('code').notNull().unique(),
  nameEn: text('name_en').notNull(),
  nameBn: text('name_bn').notNull(),
  descriptionEn: text('description_en'),
  descriptionBn: text('description_bn'),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const designations = pgTable('designations', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  nameEn: text('name_en').notNull(),
  nameBn: text('name_bn').notNull(),
  category: text('category').notNull().default('BOTH'), // STAFF | REPORTER | BOTH
  departmentId: integer('department_id').references(() => departments.id, {
    onDelete: 'set null',
  }),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const staffProfiles = pgTable(
  'staff_profiles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    applicationNumber: text('application_number').notNull().unique(),
    staffIdCode: text('staff_id_code').unique(),
    fullName: text('full_name').notNull(),
    fullNameBn: text('full_name_bn'),
    email: text('email').notNull(),
    mobile: text('mobile').notNull(),
    address: text('address').notNull(),
    district: text('district').notNull(),
    upazila: text('upazila').notNull(),
    departmentId: integer('department_id').references(() => departments.id, {
      onDelete: 'set null',
    }),
    departmentName: text('department_name'),
    requestedDesignation: text('requested_designation').notNull(),
    assignedDesignation: text('assigned_designation'),
    employmentType: text('employment_type').notNull().default('FULL_TIME'),
    joiningDate: text('joining_date'),
    previousExperience: text('previous_experience').notNull(),
    profilePhotoUrl: text('profile_photo_url'),
    supportingDocs: jsonb('supporting_docs')
      .$type<Array<{ name: string; url: string; mimeType?: string; size?: number }>>()
      .default([]),
    nidNumber: text('nid_number'),
    status: text('status').notNull().default('PENDING_APPROVAL'),
    suspensionStartDate: timestamp('suspension_start_date'),
    suspensionEndDate: timestamp('suspension_end_date'),
    suspensionReasonEn: text('suspension_reason_en'),
    suspensionReasonBn: text('suspension_reason_bn'),
    showSuspensionPublicly: boolean('show_suspension_publicly').notNull().default(false),
    privateAdminNotes: text('private_admin_notes'),
    validityStart: timestamp('validity_start'),
    validityEnd: timestamp('validity_end'),
    leaveBalanceAnnual: integer('leave_balance_annual').notNull().default(15),
    leaveBalanceSick: integer('leave_balance_sick').notNull().default(10),
    leaveBalanceCasual: integer('leave_balance_casual').notNull().default(10),
    approvedAt: timestamp('approved_at'),
    approvedBy: integer('approved_by').references(() => users.id),
    rejectionReason: text('rejection_reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('staff_status_idx').on(table.status),
    index('staff_dept_idx').on(table.departmentId),
    index('staff_email_idx').on(table.email),
    index('staff_mobile_idx').on(table.mobile),
  ]
);

export const reporterProfiles = pgTable(
  'reporter_profiles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    applicationNumber: text('application_number').notNull().unique(),
    reporterIdCode: text('reporter_id_code').unique(),
    fullName: text('full_name').notNull(),
    fullNameBn: text('full_name_bn'),
    email: text('email').notNull(),
    mobile: text('mobile').notNull(),
    address: text('address').notNull(),
    district: text('district').notNull(),
    upazila: text('upazila').notNull(),
    departmentId: integer('department_id').references(() => departments.id, {
      onDelete: 'set null',
    }),
    departmentName: text('department_name'),
    requestedDesignation: text('requested_designation').notNull(),
    assignedDesignation: text('assigned_designation'),
    joiningDate: text('joining_date'),
    previousExperience: text('previous_experience').notNull(),
    profilePhotoUrl: text('profile_photo_url'),
    supportingDocs: jsonb('supporting_docs')
      .$type<Array<{ name: string; url: string; mimeType?: string; size?: number }>>()
      .default([]),
    nidNumber: text('nid_number'),
    status: text('status').notNull().default('PENDING_APPROVAL'),
    suspensionStartDate: timestamp('suspension_start_date'),
    suspensionEndDate: timestamp('suspension_end_date'),
    suspensionReasonEn: text('suspension_reason_en'),
    suspensionReasonBn: text('suspension_reason_bn'),
    showSuspensionPublicly: boolean('show_suspension_publicly').notNull().default(false),
    privateAdminNotes: text('private_admin_notes'),
    validityStart: timestamp('validity_start'),
    validityEnd: timestamp('validity_end'),
    leaveBalanceAnnual: integer('leave_balance_annual').notNull().default(15),
    leaveBalanceSick: integer('leave_balance_sick').notNull().default(10),
    leaveBalanceCasual: integer('leave_balance_casual').notNull().default(10),
    approvedAt: timestamp('approved_at'),
    approvedBy: integer('approved_by').references(() => users.id),
    rejectionReason: text('rejection_reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('reporter_status_idx').on(table.status),
    index('reporter_district_idx').on(table.district),
    index('reporter_email_idx').on(table.email),
    index('reporter_mobile_idx').on(table.mobile),
    index('reporter_nid_idx').on(table.nidNumber),
  ]
);

export const applications = pgTable('applications', {
  id: serial('id').primaryKey(),
  applicationNumber: text('application_number').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  applicantType: text('applicant_type').notNull(), // STAFF | REPORTER
  staffProfileId: integer('staff_profile_id').references(() => staffProfiles.id, {
    onDelete: 'cascade',
  }),
  reporterProfileId: integer('reporter_profile_id').references(
    () => reporterProfiles.id,
    { onDelete: 'cascade' }
  ),
  status: text('status').notNull().default('PENDING_APPROVAL'),
  decisionReason: text('decision_reason'),
  reviewedBy: integer('reviewed_by').references(() => users.id),
  reviewedAt: timestamp('reviewed_at'),
  submittedAt: timestamp('submitted_at').defaultNow().notNull(),
});

export const reporterStatusHistory = pgTable(
  'reporter_status_history',
  {
    id: serial('id').primaryKey(),
    memberType: text('member_type').notNull().default('REPORTER'),
    reporterId: integer('reporter_id').references(() => reporterProfiles.id, {
      onDelete: 'cascade',
    }),
    staffId: integer('staff_id').references(() => staffProfiles.id, {
      onDelete: 'cascade',
    }),
    previousStatus: text('previous_status'),
    newStatus: text('new_status').notNull(),
    reasonEn: text('reason_en'),
    reasonBn: text('reason_bn'),
    privateNotes: text('private_notes'),
    showPublicly: boolean('show_publicly').notNull().default(false),
    startDate: timestamp('start_date'),
    endDate: timestamp('end_date'),
    changedBy: integer('changed_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('status_history_reporter_idx').on(table.reporterId)]
);

export const suspensionHistory = pgTable('suspension_history', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  memberType: text('member_type').notNull(), // STAFF | REPORTER
  reporterId: integer('reporter_id').references(() => reporterProfiles.id, {
    onDelete: 'cascade',
  }),
  staffId: integer('staff_id').references(() => staffProfiles.id, {
    onDelete: 'cascade',
  }),
  suspensionType: text('suspension_type').notNull(), // TEMPORARY | PERMANENT
  startDate: timestamp('start_date').notNull(),
  endDate: timestamp('end_date'),
  reasonEn: text('reason_en'),
  reasonBn: text('reason_bn'),
  privateNotes: text('private_notes'),
  showPublicly: boolean('show_publicly').notNull().default(false),
  isAutoRestored: boolean('is_auto_restored').notNull().default(false),
  restoredAt: timestamp('restored_at'),
  actorUserId: integer('actor_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const qrVerificationTokens = pgTable(
  'qr_verification_tokens',
  {
    id: serial('id').primaryKey(),
    memberType: text('member_type').notNull().default('REPORTER'),
    reporterId: integer('reporter_id').references(() => reporterProfiles.id, {
      onDelete: 'cascade',
    }),
    staffId: integer('staff_id').references(() => staffProfiles.id, {
      onDelete: 'cascade',
    }),
    token: text('token').notNull().unique(),
    isActive: boolean('is_active').notNull().default(true),
    revokedAt: timestamp('revoked_at'),
    revokedBy: integer('revoked_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('qr_tokens_reporter_idx').on(table.reporterId),
    index('qr_tokens_active_idx').on(table.isActive),
  ]
);

export const idCards = pgTable('id_cards', {
  id: serial('id').primaryKey(),
  idCardNumber: text('id_card_number').notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  memberType: text('member_type').notNull(),
  reporterId: integer('reporter_id').references(() => reporterProfiles.id, {
    onDelete: 'cascade',
  }),
  staffId: integer('staff_id').references(() => staffProfiles.id, {
    onDelete: 'cascade',
  }),
  qrTokenId: integer('qr_token_id').references(() => qrVerificationTokens.id, {
    onDelete: 'set null',
  }),
  templateTheme: text('template_theme').notNull().default('EXECUTIVE_SLATE'),
  issuedAt: timestamp('issued_at').defaultNow().notNull(),
  validityEnd: timestamp('validity_end'),
  status: text('status').notNull().default('ACTIVE'),
  issuedBy: integer('issued_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    memberType: text('member_type').notNull().default('STAFF'),
    workDate: text('work_date').notNull(), // YYYY-MM-DD (Asia/Dhaka)
    checkInAt: timestamp('check_in_at'),
    checkOutAt: timestamp('check_out_at'),
    status: text('status').notNull().default('PRESENT'), // PRESENT | LATE | HALF_DAY | ON_LEAVE | ABSENT
    isLate: boolean('is_late').notNull().default(false),
    lateMinutes: integer('late_minutes').notNull().default(0),
    workHoursMinutes: integer('work_hours_minutes').notNull().default(0),
    notes: text('notes'),
    correctedBy: integer('corrected_by').references(() => users.id),
    correctionReason: text('correction_reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('attendance_user_date_idx').on(table.userId, table.workDate),
    index('attendance_work_date_idx').on(table.workDate),
  ]
);

export const attendanceAuditLogs = pgTable('attendance_audit_logs', {
  id: serial('id').primaryKey(),
  attendanceId: integer('attendance_id')
    .references(() => attendanceRecords.id, { onDelete: 'cascade' })
    .notNull(),
  targetUserId: integer('target_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  actorUserId: integer('actor_user_id').references(() => users.id),
  actorName: text('actor_name').notNull(),
  previousCheckIn: timestamp('previous_check_in'),
  previousCheckOut: timestamp('previous_check_out'),
  previousStatus: text('previous_status'),
  newCheckIn: timestamp('new_check_in'),
  newCheckOut: timestamp('new_check_out'),
  newStatus: text('new_status').notNull(),
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const leaveApplications = pgTable(
  'leave_applications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    memberType: text('member_type').notNull().default('STAFF'),
    leaveType: text('leave_type').notNull(), // ANNUAL | SICK | CASUAL | EMERGENCY | UNPAID
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    totalDays: integer('total_days').notNull(),
    reason: text('reason').notNull(),
    supportingDocUrl: text('supporting_doc_url'),
    supportingDocName: text('supporting_doc_name'),
    status: text('status').notNull().default('PENDING'), // PENDING | APPROVED | REJECTED | CANCELLED
    adminComment: text('admin_comment'),
    reviewedBy: integer('reviewed_by').references(() => users.id),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('leave_user_idx').on(table.userId),
    index('leave_status_idx').on(table.status),
  ]
);

export const mediaFiles = pgTable(
  'media_files',
  {
    id: serial('id').primaryKey(),
    publicId: text('public_id').notNull().unique(),
    uploadedBy: integer('uploaded_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    dataBase64: text('data_base64').notNull(),
    visibility: text('visibility').notNull().default('PUBLIC'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('media_uploaded_by_idx').on(table.uploadedBy)]
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(),
    titleEn: text('title_en').notNull(),
    titleBn: text('title_bn').notNull(),
    messageEn: text('message_en').notNull(),
    messageBn: text('message_bn').notNull(),
    link: text('link'),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('notifications_user_idx').on(table.userId),
    index('notifications_unread_idx').on(table.userId, table.isRead),
  ]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    actorName: text('actor_name').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    details: jsonb('details').$type<Record<string, unknown>>().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('audit_logs_entity_idx').on(table.entityType, table.entityId),
    index('audit_logs_created_at_idx').on(table.createdAt),
  ]
);

export const organizationSettings = pgTable('organization_settings', {
  id: serial('id').primaryKey(),
  orgNameEn: text('org_name_en').notNull(),
  orgNameBn: text('org_name_bn').notNull(),
  taglineEn: text('tagline_en').notNull(),
  taglineBn: text('tagline_bn').notNull(),
  logoUrl: text('logo_url'),
  signatureImageUrl: text('signature_image_url'),
  primaryColor: text('primary_color').notNull().default('#0F172A'),
  accentColor: text('accent_color').notNull().default('#0F766E'),
  secondaryColor: text('secondary_color').notNull().default('#F8FAFC'),
  idCardTheme: text('id_card_theme').notNull().default('EXECUTIVE_SLATE'),
  idCardHeaderTitleEn: text('id_card_header_title_en')
    .notNull()
    .default('OFFICIAL STAFF & REPORTER ID'),
  idCardHeaderTitleBn: text('id_card_header_title_bn')
    .notNull()
    .default('অফিসিয়াল স্টাফ ও রিপোর্টার পরিচয়পত্র'),
  officialEmail: text('official_email').notNull(),
  officialPhone: text('official_phone').notNull(),
  officeAddressEn: text('office_address_en').notNull(),
  officeAddressBn: text('office_address_bn').notNull(),
  websiteUrl: text('website_url'),
  socialLinks: jsonb('social_links')
    .$type<{ facebook?: string; youtube?: string; x?: string; linkedin?: string }>()
    .default({}),
  aboutEn: text('about_en').notNull(),
  aboutBn: text('about_bn').notNull(),
  privacyEn: text('privacy_en').notNull(),
  privacyBn: text('privacy_bn').notNull(),
  termsEn: text('terms_en').notNull(),
  termsBn: text('terms_bn').notNull(),
  authorizedSignatoryName: text('authorized_signatory_name').notNull(),
  authorizedSignatoryTitle: text('authorized_signatory_title').notNull(),
  workStartTime: text('work_start_time').notNull().default('09:30'),
  lateThresholdMinutes: integer('late_threshold_minutes').notNull().default(15),
  defaultAnnualLeave: integer('default_annual_leave').notNull().default(15),
  defaultSickLeave: integer('default_sick_leave').notNull().default(10),
  defaultCasualLeave: integer('default_casual_leave').notNull().default(10),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const contactMessages = pgTable('contact_messages', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  staffProfile: one(staffProfiles, {
    fields: [users.id],
    references: [staffProfiles.userId],
  }),
  reporterProfile: one(reporterProfiles, {
    fields: [users.id],
    references: [reporterProfiles.userId],
  }),
  notifications: many(notifications),
}));
