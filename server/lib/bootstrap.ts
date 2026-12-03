import { eq, sql } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  applications,
  departments,
  designations,
  idCards,
  organizationSettings,
  qrVerificationTokens,
  reporterProfiles,
  users,
} from '../../src/db/schema.ts';
import { hashPassword, ROLE_DEFAULT_PERMISSIONS } from './security.ts';

let seededOnce = false;

export async function ensureSeededDatabase(): Promise<void> {
  if (seededOnce) return;

  // 1. Seed or migrate Organization Settings (strictly zero legacy newspaper branding)
  const existingOrg = await db.select().from(organizationSettings).limit(1);
  if (existingOrg.length === 0) {
    await db.insert(organizationSettings).values({
      orgNameEn: 'Organization Operations Network',
      orgNameBn: 'কেন্দ্রীয় সংস্থা ও প্রশাসন',
      taglineEn: 'Internal Staff, Field Reporter & HR Management System',
      taglineBn: 'অভ্যন্তরীণ স্টাফ, রিপোর্টার এবং মানবসম্পদ ব্যবস্থাপনা পোর্টাল',
      logoUrl: null,
      signatureImageUrl: null,
      primaryColor: '#0F172A',
      accentColor: '#0F766E',
      secondaryColor: '#F8FAFC',
      idCardTheme: 'EXECUTIVE_SLATE',
      idCardHeaderTitleEn: 'OFFICIAL STAFF & REPORTER ID',
      idCardHeaderTitleBn: 'অফিসিয়াল স্টাফ ও রিপোর্টার পরিচয়পত্র',
      officialEmail: 'hr@srms-portal.org',
      officialPhone: '+880 2-55014890',
      officeAddressEn: 'Level 6, Corporate Operations Center, Motijheel, Dhaka-1000',
      officeAddressBn: 'লেভেল ৬, কর্পোরেট অপারেশনস সেন্টার, মতিঝিল, ঢাকা-১০০০',
      websiteUrl: 'https://srms-portal.org',
      socialLinks: {},
      aboutEn:
        'This Staff & Reporter Management System (SRMS) serves as our unified internal HR, personnel onboarding, attendance, leave governance, and live QR identity verification platform.',
      aboutBn:
        'স্টাফ ও রিপোর্টার ম্যানেজমেন্ট সিস্টেম (SRMS) আমাদের প্রতিষ্ঠানের কর্মী ও মাঠ পর্যায়ের প্রতিনিধিদের নিবন্ধন, উপস্থিতি, ছুটি এবং লাইভ কিউআর পরিচয়পত্র যাচাইকরণের সমন্বিত অভ্যন্তরীণ প্ল্যাটফর্ম।',
      privacyEn:
        'Personal identity numbers (NID), residential addresses, and supporting documents uploaded by employees and field reporters are strictly encrypted in transit and restricted to authorized HR administrators. Public QR verification exposes only official status and work jurisdiction.',
      privacyBn:
        'কর্মী ও প্রতিনিধিদের জাতীয় পরিচয়পত্র (NID), ব্যক্তিগত ঠিকানা এবং নথিপত্র কঠোরভাবে সংরক্ষিত থাকে এবং শুধুমাত্র অনুমোদিত প্রশাসকদের জন্য উন্মুক্ত। লাইভ কিউআর যাচাইকরণে কোনো ব্যক্তিগত গোপন তথ্য প্রদর্শিত হয় না।',
      termsEn:
        'Official identification cards and QR verification credentials issued through SRMS remain the property of the organization and become void immediately upon suspension, resignation, or expiration.',
      termsBn:
        'এই পোর্টালের মাধ্যমে প্রদত্ত অফিসিয়াল পরিচয়পত্র ও কিউআর কোড প্রতিষ্ঠানের সম্পত্তি এবং স্থগিতাদেশ বা মেয়াদোত্তীর্ণ হওয়ার সাথে সাথে তা বাতিল বলে গণ্য হবে।',
      authorizedSignatoryName: 'Mahmudul Hasan',
      authorizedSignatoryTitle: 'Director of Human Resources & Operations',
      workStartTime: '09:30',
      lateThresholdMinutes: 15,
      defaultAnnualLeave: 15,
      defaultSickLeave: 10,
      defaultCasualLeave: 10,
    });
  } else {
    const org = existingOrg[0];
    const hasOldBrand =
      /desh\s*darpan|deshdarpan|দেশ\s*দর্পণ|editorial\s*board|newsroom|সংবাদদাতা/i.test(
        `${org.orgNameEn} ${org.orgNameBn} ${org.officialEmail} ${org.taglineEn} ${org.aboutEn} ${org.privacyBn} ${org.termsBn} ${JSON.stringify(org.socialLinks || {})}`
      );
    if (hasOldBrand) {
      await db
        .update(organizationSettings)
        .set({
          orgNameEn: 'Organization Operations Network',
          orgNameBn: 'কেন্দ্রীয় সংস্থা ও প্রশাসন',
          taglineEn: 'Internal Staff, Field Reporter & HR Management System',
          taglineBn: 'অভ্যন্তরীণ স্টাফ, রিপোর্টার এবং মানবসম্পদ ব্যবস্থাপনা পোর্টাল',
          officialEmail: 'hr@srms-portal.org',
          officeAddressEn: 'Level 6, Corporate Operations Center, Motijheel, Dhaka-1000',
          officeAddressBn: 'লেভেল ৬, কর্পোরেট অপারেশনস সেন্টার, মতিঝিল, ঢাকা-১০০০',
          websiteUrl: 'https://srms-portal.org',
          socialLinks: {},
          aboutEn:
            'This Staff & Reporter Management System (SRMS) serves as our unified internal HR, personnel onboarding, attendance, leave governance, and live QR identity verification platform.',
          aboutBn:
            'স্টাফ ও রিপোর্টার ম্যানেজমেন্ট সিস্টেম (SRMS) আমাদের প্রতিষ্ঠানের কর্মী ও মাঠ পর্যায়ের প্রতিনিধিদের নিবন্ধন, উপস্থিতি, ছুটি এবং লাইভ কিউআর পরিচয়পত্র যাচাইকরণের সমন্বিত অভ্যন্তরীণ প্ল্যাটফর্ম।',
          privacyEn:
            'Personal identity numbers (NID), residential addresses, and supporting documents uploaded by employees and field reporters are strictly encrypted in transit and restricted to authorized HR administrators.',
          privacyBn:
            'নিবন্ধিত কর্মী ও রিপোর্টারদের জাতীয় পরিচয়পত্র, ব্যক্তিগত নথি এবং যোগাযোগের তথ্য কঠোরভাবে গোপন রাখা হয়। পাবলিক যাচাইকরণ পাতায় কেবল অনুমোদিত পদবি, বিভাগ ও লাইভ স্ট্যাটাস প্রদর্শিত হয়।',
          termsEn:
            'Official identification cards and QR verification credentials issued through SRMS remain the property of the organization.',
          termsBn:
            'এই পোর্টালের মাধ্যমে প্রদত্ত অফিসিয়াল পরিচয়পত্র ও কিউআর কোড প্রতিষ্ঠানের সম্পত্তি এবং স্থগিতাদেশ বা মেয়াদোত্তীর্ণ হওয়ার সাথে সাথে তা বাতিল বলে গণ্য হবে।',
          authorizedSignatoryTitle: 'Director of Human Resources & Operations',
          updatedAt: new Date(),
        })
        .where(eq(organizationSettings.id, org.id));
    }
  }

  // 2. Seed Core Departments
  const existingDepts = await db.select().from(departments).limit(1);
  let defaultFieldDeptId: number | null = null;
  if (existingDepts.length === 0) {
    const insertedDepts = await db
      .insert(departments)
      .values([
        {
          slug: 'human-resources',
          code: 'HR',
          nameEn: 'Human Resources & Administration',
          nameBn: 'মানবসম্পদ ও প্রশাসন',
          descriptionEn: 'Employee onboarding, attendance governance, and leave policy.',
          descriptionBn: 'কর্মী নিয়োগ, উপস্থিতি ও ছুটি ব্যবস্থাপনা।',
          sortOrder: 1,
        },
        {
          slug: 'field-reporting',
          code: 'FLD',
          nameEn: 'Field Reporting & Regional Bureaus',
          nameBn: 'মাঠ পর্যায়ের রিপোর্টিং ও আঞ্চলিক ব্যুরো',
          descriptionEn: 'District & Upazila correspondents and regional coordinators.',
          descriptionBn: 'জেলা ও উপজেলা পর্যায়ের প্রতিনিধি ও আঞ্চলিক সমন্বয়ক।',
          sortOrder: 2,
        },
        {
          slug: 'operations-logistics',
          code: 'OPS',
          nameEn: 'Operations & Logistics',
          nameBn: 'অপারেশনস ও লজিস্টিকস',
          descriptionEn: 'Central office operations, fleet, and compliance coordination.',
          descriptionBn: 'কেন্দ্রীয় দাপ্তরিক কার্যক্রম ও অপারেশনস সমন্বয়।',
          sortOrder: 3,
        },
        {
          slug: 'finance-accounts',
          code: 'FIN',
          nameEn: 'Finance & Accounts',
          nameBn: 'অর্থ ও হিসাব বিভাগ',
          descriptionEn: 'Payroll administration, stipends, and budget control.',
          descriptionBn: 'বেতন-ভাতা ও আর্থিক হিসাবরক্ষণ।',
          sortOrder: 4,
        },
        {
          slug: 'it-systems',
          code: 'IT',
          nameEn: 'Information Technology & Digital Systems',
          nameBn: 'তথ্যপ্রযুক্তি ও ডিজিটাল সিস্টেম',
          descriptionEn: 'Internal software systems, ID verification, and infrastructure.',
          descriptionBn: 'অভ্যন্তরীণ সফটওয়্যার ও ডিজিটাল অবকাঠামো।',
          sortOrder: 5,
        },
      ])
      .returning();
    defaultFieldDeptId =
      insertedDepts.find((d) => d.code === 'FLD')?.id || insertedDepts[0]?.id || null;
  } else {
    const fld = await db
      .select()
      .from(departments)
      .where(eq(departments.code, 'FLD'))
      .limit(1);
    defaultFieldDeptId = fld[0]?.id || existingDepts[0].id;
  }

  // 3. Seed Designations
  const existingDesigs = await db.select().from(designations).limit(1);
  if (existingDesigs.length === 0) {
    await db.insert(designations).values([
      {
        slug: 'hr-executive',
        nameEn: 'HR Executive',
        nameBn: 'এইচআর এক্সিকিউটিভ',
        category: 'STAFF',
        sortOrder: 1,
      },
      {
        slug: 'operations-coordinator',
        nameEn: 'Operations Coordinator',
        nameBn: 'অপারেশনস কো-অর্ডিনেটর',
        category: 'STAFF',
        sortOrder: 2,
      },
      {
        slug: 'accounts-officer',
        nameEn: 'Accounts Officer',
        nameBn: 'হিসাব কর্মকর্তা',
        category: 'STAFF',
        sortOrder: 3,
      },
      {
        slug: 'it-support-specialist',
        nameEn: 'IT Support Specialist',
        nameBn: 'আইটি সাপোর্ট স্পেশালিস্ট',
        category: 'STAFF',
        sortOrder: 4,
      },
      {
        slug: 'office-executive',
        nameEn: 'Office Executive',
        nameBn: 'অফিস এক্সিকিউটিভ',
        category: 'STAFF',
        sortOrder: 5,
      },
      {
        slug: 'district-correspondent',
        nameEn: 'District Correspondent',
        nameBn: 'জেলা প্রতিনিধি',
        category: 'REPORTER',
        departmentId: defaultFieldDeptId,
        sortOrder: 6,
      },
      {
        slug: 'upazila-correspondent',
        nameEn: 'Upazila Correspondent',
        nameBn: 'উপজেলা প্রতিনিধি',
        category: 'REPORTER',
        departmentId: defaultFieldDeptId,
        sortOrder: 7,
      },
      {
        slug: 'senior-field-reporter',
        nameEn: 'Senior Field Reporter',
        nameBn: 'সিনিয়র ফিল্ড রিপোর্টার',
        category: 'REPORTER',
        departmentId: defaultFieldDeptId,
        sortOrder: 8,
      },
      {
        slug: 'staff-reporter',
        nameEn: 'Staff Reporter',
        nameBn: 'স্টাফ রিপোর্টার',
        category: 'REPORTER',
        departmentId: defaultFieldDeptId,
        sortOrder: 9,
      },
      {
        slug: 'photo-correspondent',
        nameEn: 'Photo Correspondent',
        nameBn: 'ফটো প্রতিনিধি',
        category: 'REPORTER',
        departmentId: defaultFieldDeptId,
        sortOrder: 10,
      },
    ]);
  }

  // 4. Safely migrate any legacy user roles/emails & reporter ID codes
  await db
    .update(users)
    .set({
      role: 'HR_MANAGER',
      permissions: ROLE_DEFAULT_PERMISSIONS.HR_MANAGER,
      updatedAt: new Date(),
    })
    .where(eq(users.role, 'EDITOR'));

  await db.execute(sql`
    UPDATE users
    SET email = REPLACE(email, '@deshdarpan.org', '@srms-portal.org'),
        full_name = CASE WHEN full_name ILIKE '%Desh Darpan%' THEN 'Portal HR Desk' ELSE full_name END,
        updated_at = NOW()
    WHERE email ILIKE '%@deshdarpan.org'
  `);

  await db.execute(sql`
    UPDATE reporter_profiles
    SET email = REPLACE(email, '@deshdarpan.org', '@srms-portal.org'),
        reporter_id_code = REPLACE(reporter_id_code, 'DD-RP-', 'SRMS-RP-'),
        department_id = COALESCE(department_id, ${defaultFieldDeptId}),
        department_name = COALESCE(department_name, 'Field Reporting & Regional Bureaus'),
        updated_at = NOW()
    WHERE email ILIKE '%@deshdarpan.org'
       OR reporter_id_code LIKE 'DD-RP-%'
       OR department_id IS NULL
  `);

  // Ensure existing reporter profiles have matching applications & idCards entries
  const allReps = await db.select().from(reporterProfiles);
  for (const r of allReps) {
    const existingApp = await db
      .select({ id: applications.id })
      .from(applications)
      .where(eq(applications.applicationNumber, r.applicationNumber))
      .limit(1);
    if (existingApp.length === 0) {
      await db.insert(applications).values({
        applicationNumber: r.applicationNumber,
        userId: r.userId,
        applicantType: 'REPORTER',
        reporterProfileId: r.id,
        status: r.status,
        submittedAt: r.createdAt,
      });
    }
    if (r.reporterIdCode) {
      const existingCard = await db
        .select({ id: idCards.id })
        .from(idCards)
        .where(eq(idCards.idCardNumber, r.reporterIdCode))
        .limit(1);
      if (existingCard.length === 0) {
        const tok = await db
          .select()
          .from(qrVerificationTokens)
          .where(eq(qrVerificationTokens.reporterId, r.id))
          .limit(1);
        await db.insert(idCards).values({
          idCardNumber: r.reporterIdCode,
          userId: r.userId,
          memberType: 'REPORTER',
          reporterId: r.id,
          qrTokenId: tok[0]?.id || null,
          status: r.status === 'ACTIVE' ? 'ACTIVE' : 'REVOKED',
          validityEnd: r.validityEnd,
        });
      }
    }
  }

  // 5. Optional environment-configured Super Admin creation
  const envAdminEmail = process.env.INITIAL_SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const envAdminPassword = process.env.INITIAL_SUPER_ADMIN_PASSWORD?.trim();
  const envAdminName = process.env.INITIAL_SUPER_ADMIN_NAME?.trim() || 'Super Administrator';
  if (envAdminEmail && envAdminPassword && envAdminPassword.length >= 8) {
    const existingSuper = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'SUPER_ADMIN'))
      .limit(1);
    if (existingSuper.length === 0) {
      await db.insert(users).values({
        email: envAdminEmail,
        passwordHash: hashPassword(envAdminPassword),
        fullName: envAdminName,
        role: 'SUPER_ADMIN',
        permissions: ROLE_DEFAULT_PERMISSIONS.SUPER_ADMIN,
        isActive: true,
      });
    }
  }

  seededOnce = true;
}
