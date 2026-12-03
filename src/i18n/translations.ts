export type Lang = 'bn' | 'en';

export const STATUS_LABELS: Record<
  string,
  { bn: string; en: string; tone: 'emerald' | 'amber' | 'crimson' | 'stone' }
> = {
  ACTIVE: { bn: 'VERIFIED / সক্রিয়', en: 'VERIFIED / Active', tone: 'emerald' },
  TEMPORARILY_SUSPENDED: { bn: 'সাময়িকভাবে স্থগিত', en: 'Temporarily Suspended', tone: 'amber' },
  SUSPENDED: { bn: 'SUSPENDED / স্থায়ীভাবে স্থগিত', en: 'SUSPENDED / Permanently Suspended', tone: 'crimson' },
  EXPIRED: { bn: 'মেয়াদ উত্তীর্ণ', en: 'Expired', tone: 'stone' },
  PENDING_APPROVAL: { bn: 'অনুমোদনের অপেক্ষায়', en: 'Pending Approval', tone: 'amber' },
  REJECTED: { bn: 'আবেদন বাতিল', en: 'Application Rejected', tone: 'crimson' },
};

export const ATTENDANCE_STATUS_LABELS: Record<
  string,
  { bn: string; en: string; tone: 'emerald' | 'amber' | 'crimson' | 'stone' }
> = {
  PRESENT: { bn: 'উপস্থিত', en: 'Present', tone: 'emerald' },
  LATE: { bn: 'বিলম্বে উপস্থিত', en: 'Late', tone: 'amber' },
  HALF_DAY: { bn: 'অর্ধদিবস', en: 'Half Day', tone: 'amber' },
  ON_LEAVE: { bn: 'ছুটিতে', en: 'On Leave', tone: 'stone' },
  ABSENT: { bn: 'অনুপস্থিত', en: 'Absent', tone: 'crimson' },
};

export const LEAVE_STATUS_LABELS: Record<
  string,
  { bn: string; en: string; tone: 'emerald' | 'amber' | 'crimson' | 'stone' }
> = {
  PENDING: { bn: 'অনুমোদনের অপেক্ষায়', en: 'Pending', tone: 'amber' },
  APPROVED: { bn: 'অনুমোদিত', en: 'Approved', tone: 'emerald' },
  REJECTED: { bn: 'বাতিল', en: 'Rejected', tone: 'crimson' },
  CANCELLED: { bn: 'প্রত্যাহারকৃত', en: 'Cancelled', tone: 'stone' },
};

export const LEAVE_TYPE_LABELS: Record<string, { bn: string; en: string }> = {
  ANNUAL: { bn: 'বার্ষিক ছুটি', en: 'Annual Leave' },
  SICK: { bn: 'অসুস্থতাজনিত ছুটি', en: 'Sick Leave' },
  CASUAL: { bn: 'নৈমিত্তিক ছুটি', en: 'Casual Leave' },
  EMERGENCY: { bn: 'জরুরি ছুটি', en: 'Emergency Leave' },
  UNPAID: { bn: 'অবৈতনিক ছুটি', en: 'Unpaid Leave' },
};

export const DISTRICTS_BD = [
  'Dhaka', 'Chattogram', 'Rajshahi', 'Khulna', 'Sylhet', 'Barishal', 'Rangpur', 'Mymensingh',
  'Gazipur', 'Narayanganj', 'Munshiganj', 'Cumilla', 'Cox’s Bazar', 'Bogura', 'Jashore',
  'Satkhira', 'Tangail', 'Faridpur', 'Dinajpur', 'Noakhali', 'Feni', 'Brahmanbaria',
  'Kishoreganj', 'Sirajganj', 'Pabna', 'Kushtia', 'Habiganj', 'Moulvibazar', 'Sunamganj',
  'Narsingdi', 'Manikganj', 'Jamalpur', 'Sherpur', 'Netrokona', 'Patuakhali', 'Bhola',
];

export const ROLE_LABELS: Record<string, { bn: string; en: string }> = {
  SUPER_ADMIN: { bn: 'সুপার অ্যাডমিন', en: 'Super Admin' },
  ADMIN: { bn: 'অ্যাডমিন', en: 'Admin' },
  HR_MANAGER: { bn: 'এইচআর ম্যানেজার', en: 'HR Manager' },
  STAFF_MANAGER: { bn: 'স্টাফ ম্যানেজার', en: 'Staff Manager' },
  STAFF: { bn: 'স্টাফ / কর্মী', en: 'Staff' },
  REPORTER: { bn: 'রিপোর্টার / প্রতিনিধি', en: 'Reporter' },
};

export const tDict = {
  brandFallback: {
    bn: 'স্টাফ ও রিপোর্টার ম্যানেজমেন্ট সিস্টেম (SRMS)',
    en: 'Staff & Reporter Management System (SRMS)',
  },
  shortBrand: { bn: 'SRMS পোর্টাল', en: 'SRMS Portal' },
  nav: {
    home: { bn: 'পোর্টাল', en: 'Portal' },
    staffApply: { bn: 'স্টাফ নিবন্ধন', en: 'Staff Apply' },
    reporterApply: { bn: 'রিপোর্টার নিবন্ধন', en: 'Reporter Apply' },
    about: { bn: 'পরিচিতি', en: 'About' },
    contact: { bn: 'যোগাযোগ', en: 'Contact' },
    login: { bn: 'লগইন', en: 'Sign In' },
    dashboard: { bn: 'ড্যাশবোর্ড', en: 'Dashboard' },
    logout: { bn: 'লগআউট', en: 'Sign Out' },
  },
  auth: {
    loginTitle: { bn: 'অভ্যন্তরীণ পোর্টাল লগইন', en: 'SRMS Portal Sign In' },
    loginSubtitle: {
      bn: 'স্টাফ, রিপোর্টার, এইচআর এবং প্রশাসক ড্যাশবোর্ডে প্রবেশ করুন',
      en: 'Access your Staff, Reporter, HR, or Administrative Workspace',
    },
    emailLabel: { bn: 'ইমেইল ঠিকানা', en: 'Email Address' },
    passwordLabel: { bn: 'পাসওয়ার্ড', en: 'Password' },
    loginButton: { bn: 'লগইন করুন', en: 'Sign In' },
    loggingIn: { bn: 'যাচাই করা হচ্ছে...', en: 'Signing In...' },
    googleBtn: { bn: 'গুগল অ্যাকাউন্ট দিয়ে লগইন', en: 'Continue with Google' },
    noAccount: {
      bn: 'নতুন কর্মী বা প্রতিনিধি হিসেবে নিবন্ধন করতে চান?',
      en: 'Need to register as Staff or Field Reporter?',
    },
    registerStaffLink: { bn: 'স্টাফ নিবন্ধন', en: 'Register as Staff' },
    registerReporterLink: { bn: 'রিপোর্টার নিবন্ধন', en: 'Register as Reporter' },
    setupAdminTitle: { bn: 'প্রথম সুপার অ্যাডমিন অ্যাকাউন্ট সেটআপ', en: 'Initial Super Admin Setup' },
    setupAdminDesc: {
      bn: 'ডাটাবেসে এখনো কোনো সুপার অ্যাডমিন নেই। নিচের ফর্মের মাধ্যমে প্রথম প্রশাসক অ্যাকাউন্ট তৈরি করুন।',
      en: 'No Super Admin exists in the database yet. Create the initial administrator credentials to secure the platform.',
    },
    setupAdminBtn: { bn: 'সুপার অ্যাডমিন তৈরি ও লগইন করুন', en: 'Initialize Super Admin & Enter' },
  },
  register: {
    staffTitle: { bn: 'স্টাফ নিবন্ধন আবেদন', en: 'Staff Registration Application' },
    reporterTitle: { bn: 'রিপোর্টার নিবন্ধন আবেদন', en: 'Reporter Registration Application' },
    subtitle: {
      bn: 'আবেদন জমা দেওয়ার পর আপনার অ্যাকাউন্ট অনুমোদনের অপেক্ষায় থাকবে। অনুমোদনের পর উপস্থিতি, ছুটি আবেদন ও অফিসিয়াল আইডি কার্ড ডাউনলোড সক্রিয় হবে।',
      en: 'Submitted applications enter Pending Approval. Attendance, leave requests, and official ID download unlock upon HR/Admin approval.',
    },
    fullName: { bn: 'পূর্ণ নাম (ইংরেজিতে)', en: 'Full Name (English)' },
    fullNameBn: { bn: 'পূর্ণ নাম (বাংলায় - ঐচ্ছিক)', en: 'Full Name (Bangla - Optional)' },
    email: { bn: 'ইমেইল ঠিকানা', en: 'Email Address' },
    mobile: { bn: 'মোবাইল নম্বর', en: 'Mobile Number' },
    address: { bn: 'বর্তমান ঠিকানা', en: 'Present Address' },
    district: { bn: 'জেলা', en: 'District' },
    upazila: { bn: 'উপজেলা / থানা', en: 'Upazila / Area' },
    department: { bn: 'বিভাগ', en: 'Department' },
    designation: { bn: 'প্রার্থিত পদবি', en: 'Requested Designation' },
    employmentType: { bn: 'চাকরির ধরন', en: 'Employment Type' },
    joiningDate: { bn: 'যোগদানের তারিখ (সম্ভাব্য/প্রকৃত)', en: 'Joining Date' },
    experience: { bn: 'পূর্ববর্তী অভিজ্ঞতা ও দক্ষতা', en: 'Previous Experience & Qualifications' },
    nid: { bn: 'জাতীয় পরিচয়পত্র নম্বর (গোপন নথি)', en: 'National ID Number (Private)' },
    photo: { bn: 'প্রোফাইল ছবি (পাসপোর্ট/স্টুডিও)', en: 'Profile Photograph' },
    docs: { bn: 'সহায়ক নথিপত্র (সিভি/অভিজ্ঞতা সনদ/এনআইডি)', en: 'Supporting Documents (CV / NID / Certificates)' },
    password: { bn: 'পাসওয়ার্ড (সর্বনিম্ন ৮ অক্ষর)', en: 'Password (min 8 chars)' },
    confirmPassword: { bn: 'পাসওয়ার্ড নিশ্চিত করুন', en: 'Confirm Password' },
    submitBtn: { bn: 'আবেদন জমা দিন', en: 'Submit Application' },
    submitting: { bn: 'আবেদন জমা হচ্ছে...', en: 'Submitting...' },
    successTitle: { bn: 'আবেদন সফলভাবে গৃহীত হয়েছে', en: 'Application Submitted Successfully' },
  },
  verify: {
    pageTitle: { bn: 'অফিসিয়াল স্টাফ ও রিপোর্টার যাচাইকরণ', en: 'Official Identity Verification' },
    liveNotice: {
      bn: 'কেন্দ্রীয় ডাটাবেস থেকে সরাসরি সংগৃহীত লাইভ স্ট্যাটাস',
      en: 'Live status verified directly from the central organization registry',
    },
    verifiedBadge: { bn: 'অনুমোদিত ও যাচাইকৃত সক্রিয় সদস্য', en: 'Officially Verified & Active Member' },
    notAuthorizedBanner: {
      bn: 'সতর্কতা: এই ব্যক্তি বর্তমানে সক্রিয় সদস্য হিসেবে অনুমোদিত নন।',
      en: 'Notice: This individual is NOT currently authorized as an active member.',
    },
    revokedBanner: {
      bn: 'এই কিউআর কোডটি বাতিল বা প্রতিস্থাপন করা হয়েছে।',
      en: 'This QR verification token has been revoked or replaced.',
    },
    notFoundBanner: {
      bn: 'কোনো বৈধ পরিচয়পত্রের তথ্য পাওয়া যায়নি।',
      en: 'No valid verification record was found for this token.',
    },
    memberId: { bn: 'অফিসিয়াল আইডি', en: 'Official ID' },
    memberType: { bn: 'সদস্যের ধরন', en: 'Employee Type' },
    department: { bn: 'বিভাগ', en: 'Department' },
    designation: { bn: 'পদবি', en: 'Designation' },
    workingArea: { bn: 'কর্মএলাকা', en: 'Working Jurisdiction' },
    organization: { bn: 'প্রতিষ্ঠান', en: 'Organization' },
    validity: { bn: 'মেয়াদকাল', en: 'ID Validity' },
    statusLabel: { bn: 'বর্তমান অবস্থা', en: 'Current Status' },
    suspensionPeriod: { bn: 'স্থগিতাদেশের সময়কাল', en: 'Suspension Period' },
    suspensionNote: { bn: 'দাপ্তরিক বিবরণ', en: 'Official Notice' },
    privacyFooter: {
      bn: 'গোপনীয়তা নীতির আওতায় ব্যক্তিগত ফোন নম্বর, ইমেইল ও জাতীয় পরিচয়পত্রের তথ্য প্রদর্শন করা হয় না।',
      en: 'Private identity documents, personal phone numbers, and emails are withheld under data privacy policy.',
    },
  },
};

export function pickText(lang: Lang, bn?: string | null, en?: string | null): string {
  if (lang === 'bn') return (bn && bn.trim()) || (en && en.trim()) || '';
  return (en && en.trim()) || (bn && bn.trim()) || '';
}
