import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Building2,
  CalendarCheck,
  QrCode,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useLang } from '../context/LangContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { pickText } from '../i18n/translations';

interface DepartmentPublic {
  id: number;
  code: string;
  nameEn: string;
  nameBn: string;
  descriptionEn?: string | null;
  descriptionBn?: string | null;
}

interface SiteDataResponse {
  organization: any;
  departments: DepartmentPublic[];
  portalSummary: {
    activeDepartments: number;
    activeStaffCount: number;
    activeReporterCount: number;
  };
}

export const PortalHomePage: React.FC = () => {
  const { lang } = useLang();
  const { authenticated, user, organization } = useAuth();
  const navigate = useNavigate();
  const [siteData, setSiteData] = useState<SiteDataResponse | null>(null);
  const [lookupInput, setLookupInput] = useState('');

  useEffect(() => {
    apiFetch<SiteDataResponse>('/api/public/site-data')
      .then(setSiteData)
      .catch(() => {});
  }, []);

  const org = siteData?.organization || organization;
  const orgName =
    pickText(lang, org?.orgNameBn, org?.orgNameEn) ||
    (lang === 'bn' ? 'স্টাফ ও রিপোর্টার ম্যানেজমেন্ট সিস্টেম' : 'Staff & Reporter Management System');
  const tagline =
    pickText(lang, org?.taglineBn, org?.taglineEn) ||
    (lang === 'bn'
      ? 'অভ্যন্তরীণ কর্মী, রিপোর্টার এবং মানবসম্পদ ব্যবস্থাপনা পোর্টাল'
      : 'Internal Staff, Reporter & HR Operations Platform');

  const dashboardPath = !user
    ? '/login'
    : ['SUPER_ADMIN', 'ADMIN', 'HR_MANAGER', 'STAFF_MANAGER'].includes(user.role)
    ? '/admin'
    : user.role === 'STAFF'
    ? '/staff'
    : '/reporter';

  const handleVerifyLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = lookupInput.trim();
    if (!raw) return;
    const match = raw.match(/\/verify\/([a-zA-Z0-9_-]+)/);
    const token = match ? match[1] : raw;
    navigate(`/verify/${encodeURIComponent(token)}`);
  };

  return (
    <div className="space-y-12 py-8 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      {/* Hero Banner */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-xs">
        <div className="p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
              <ShieldCheck className="w-4 h-4" />
              <span>
                {lang === 'bn'
                  ? 'অভ্যন্তরীণ মানবসম্পদ, উপস্থিতি ও পরিচয়পত্র পোর্টাল'
                  : 'Internal Workforce, Reporter & HR Operations Registry'}
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-bold text-[#0F172A] leading-tight">
              {orgName}
            </h1>
            <p className="text-base text-[#475569] max-w-2xl leading-relaxed">{tagline}</p>

            <div className="flex flex-wrap gap-3 pt-2">
              {authenticated && user ? (
                <Link
                  to={dashboardPath}
                  style={{ backgroundColor: 'var(--org-primary, #0F172A)' }}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white rounded-md hover:opacity-90 transition-opacity"
                >
                  <span>{lang === 'bn' ? 'আমার ড্যাশবোর্ডে প্রবেশ করুন' : 'Open My Workspace'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <Link
                  to="/login"
                  style={{ backgroundColor: 'var(--org-primary, #0F172A)' }}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white rounded-md hover:opacity-90 transition-opacity"
                >
                  <span>{lang === 'bn' ? 'পোর্টাল লগইন' : 'Portal Sign In'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}

              <Link
                to="/register/staff"
                style={{ backgroundColor: 'var(--org-accent, #0F766E)' }}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white rounded-md hover:opacity-90 transition-opacity"
              >
                <UserPlus className="w-4 h-4" />
                <span>{lang === 'bn' ? 'স্টাফ নিবন্ধন' : 'Apply as Staff'}</span>
              </Link>

              <Link
                to="/register/reporter"
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#0F172A] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F8FAFC] transition-colors"
              >
                <BadgeCheck className="w-4 h-4 text-[#0F766E]" />
                <span>{lang === 'bn' ? 'রিপোর্টার নিবন্ধন' : 'Apply as Reporter'}</span>
              </Link>
            </div>
          </div>

          {/* Live QR Token Verification Box */}
          <div className="lg:col-span-5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-[#0F172A]">
              <QrCode className="w-5 h-5 text-[#0F766E]" />
              <h2 className="text-base font-bold">
                {lang === 'bn' ? 'লাইভ পরিচয়পত্র ও কিউআর যাচাইকরণ' : 'Live ID & QR Verification'}
              </h2>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              {lang === 'bn'
                ? 'কোনো কর্মী বা রিপোর্টারের পরিচয়পত্রের কিউআর টোকেন বা যাচাইকরণ লিংক এখানে দিয়ে তাৎক্ষণিক সক্রিয় অবস্থা দেখুন।'
                : 'Enter a QR verification token or full verification URL from an ID card to verify real-time authorization status.'}
            </p>
            <form onSubmit={handleVerifyLookup} className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder={lang === 'bn' ? 'টোকেন অথবা /verify/... লিংক লিখুন' : 'Paste QR token or /verify/... URL'}
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#0F766E]"
                />
              </div>
              <button
                type="submit"
                style={{ backgroundColor: 'var(--org-accent, #0F766E)' }}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white rounded-md hover:opacity-90 transition-opacity cursor-pointer"
              >
                {lang === 'bn' ? 'স্ট্যাটাস যাচাই করুন' : 'Verify Credential Status'}
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* Portal Registry Snapshot & Modules */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-2">
          <div className="flex items-center justify-between text-[#0F766E]">
            <Users className="w-5 h-5" />
            <span className="font-mono-num text-2xl font-bold text-[#0F172A]">
              {siteData?.portalSummary?.activeStaffCount ?? 0}
            </span>
          </div>
          <h3 className="text-sm font-bold text-[#0F172A]">
            {lang === 'bn' ? 'সক্রিয় অফিস স্টাফ' : 'Active Organization Staff'}
          </h3>
          <p className="text-xs text-[#64748B]">
            {lang === 'bn'
              ? 'যাচাইকৃত কর্মীদের ডিজিটাল হাজিরা, ছুটি ও আইডি রেকর্ড।'
              : 'Verified office employees with attendance, leave tracking, and ID cards.'}
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-2">
          <div className="flex items-center justify-between text-[#0F766E]">
            <BadgeCheck className="w-5 h-5" />
            <span className="font-mono-num text-2xl font-bold text-[#0F172A]">
              {siteData?.portalSummary?.activeReporterCount ?? 0}
            </span>
          </div>
          <h3 className="text-sm font-bold text-[#0F172A]">
            {lang === 'bn' ? 'অনুমোদিত ফিল্ড রিপোর্টার' : 'Verified Field Reporters'}
          </h3>
          <p className="text-xs text-[#64748B]">
            {lang === 'bn'
              ? 'জেলা ও উপজেলা পর্যায়ের অনুমোদিত প্রতিনিধি ও লাইভ কিউআর আইডি।'
              : 'District & upazila correspondents linked to live QR verification.'}
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-2">
          <div className="flex items-center justify-between text-[#0F766E]">
            <CalendarCheck className="w-5 h-5" />
            <span className="font-mono-num text-2xl font-bold text-[#0F172A]">
              {siteData?.portalSummary?.activeDepartments ?? 0}
            </span>
          </div>
          <h3 className="text-sm font-bold text-[#0F172A]">
            {lang === 'bn' ? 'সক্রিয় বিভাগ ও এইচআর ডেস্ক' : 'Active Departments & HR Desk'}
          </h3>
          <p className="text-xs text-[#64748B]">
            {lang === 'bn'
              ? 'দৈনিক চেক-ইন/আউট, ছুটি অনুমোদন এবং রোল-ভিত্তিক প্রশাসন।'
              : 'Daily attendance logging, leave approvals, and RBAC HR governance.'}
          </p>
        </div>
      </section>

      {/* Active Departments */}
      {siteData?.departments && siteData.departments.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#0F766E]" />
            <h2 className="text-lg font-bold text-[#0F172A]">
              {lang === 'bn' ? 'প্রতিষ্ঠানের বিভাগসমূহ' : 'Organization Departments'}
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {siteData.departments.map((dept) => (
              <div key={dept.id} className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-[#0F172A]">
                    {pickText(lang, dept.nameBn, dept.nameEn)}
                  </span>
                  <span className="font-mono-num text-xs font-semibold px-2 py-0.5 rounded bg-[#F1F5F9] text-[#334155]">
                    {dept.code}
                  </span>
                </div>
                {(dept.descriptionBn || dept.descriptionEn) && (
                  <p className="text-xs text-[#64748B]">
                    {pickText(lang, dept.descriptionBn, dept.descriptionEn)}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Role Workflows */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-[#0F172A] font-bold text-base">
            <Briefcase className="w-5 h-5 text-[#0F766E]" />
            <span>{lang === 'bn' ? 'নতুন আবেদনকারীদের জন্য নির্দেশনা' : 'Onboarding & Registration Workflow'}</span>
          </div>
          <ol className="text-sm text-[#475569] space-y-1.5 list-decimal pl-5">
            <li>
              {lang === 'bn'
                ? 'স্টাফ অথবা রিপোর্টার ফর্ম পূরণ করে পাসপোর্ট ছবি ও প্রয়োজনীয় নথি জমা দিন।'
                : 'Complete the Staff or Reporter application form with photo and supporting documents.'}
            </li>
            <li>
              {lang === 'bn'
                ? 'এইচআর/অ্যাডমিন অনুমোদনের সাথে সাথে অফিসিয়াল আইডি ও লাইভ কিউআর কোড জারি হবে।'
                : 'Once reviewed and approved by HR/Admin, your Official ID and live QR token are issued.'}
            </li>
            <li>
              {lang === 'bn'
                ? 'ড্যাশবোর্ড থেকে দৈনিক উপস্থিতি, ছুটির আবেদন ও ৮৬×৫৪ মিমি আইডি কার্ড পিডিএফ ব্যবহার করুন।'
                : 'Use your portal workspace for attendance check-in/out, leave applications, and CR-80 ID export.'}
            </li>
          </ol>
        </div>

        <div className="space-y-2 border-t md:border-t-0 md:border-l border-[#E2E8F0] pt-5 md:pt-0 md:pl-6">
          <div className="flex items-center gap-2 text-[#0F172A] font-bold text-base">
            <ShieldCheck className="w-5 h-5 text-[#0F766E]" />
            <span>{lang === 'bn' ? 'প্রশাসন ও নিরাপত্তা মানদণ্ড' : 'Security & Verification Standards'}</span>
          </div>
          <p className="text-sm text-[#475569] leading-relaxed">
            {lang === 'bn'
              ? 'প্রতিটি আইডি কার্ড সরাসরি কেন্দ্রীয় ডাটাবেসের সাথে যুক্ত। মেয়াদ উত্তীর্ণ বা স্থগিত হলে পাবলিক যাচাইকরণ পৃষ্ঠায় তাৎক্ষণিক সতর্কতা প্রদর্শিত হয় এবং ব্যক্তিগত নথিপত্র সর্বদা সুরক্ষিত থাকে।'
              : 'Every credential links directly to the central registry. Revoked, suspended, or expired statuses reflect instantly on QR verification while keeping personal phone, email, and NID records strictly private.'}
          </p>
        </div>
      </section>
    </div>
  );
};
