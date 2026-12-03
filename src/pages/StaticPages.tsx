import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { useLang } from '../context/LangContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { pickText } from '../i18n/translations';

interface OrgFullPublic {
  orgNameEn: string;
  orgNameBn: string;
  taglineEn: string;
  taglineBn: string;
  officialEmail: string;
  officialPhone: string;
  officeAddressEn: string;
  officeAddressBn: string;
  aboutEn?: string;
  aboutBn?: string;
  privacyEn?: string;
  privacyBn?: string;
  termsEn?: string;
  termsBn?: string;
}

function usePublicOrg(): OrgFullPublic | null {
  const { organization } = useAuth();
  const [org, setOrg] = useState<OrgFullPublic | null>((organization as OrgFullPublic) || null);

  useEffect(() => {
    apiFetch<{ organization: OrgFullPublic | null }>('/api/public/site-data')
      .then((res) => {
        if (res.organization) setOrg(res.organization);
      })
      .catch(() => {});
  }, []);

  return org;
}

export const AboutPage: React.FC = () => {
  const { lang } = useLang();
  const org = usePublicOrg();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 space-y-4">
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
          <Building2 className="w-4 h-4" />
          <span>{lang === 'bn' ? 'পোর্টাল পরিচিতি' : 'About the System'}</span>
        </div>
        <h1 className="text-3xl font-bold text-[#0F172A]">
          {pickText(lang, org?.orgNameBn, org?.orgNameEn) ||
            'Staff & Reporter Management System (SRMS)'}
        </h1>
        <p className="text-base text-[#475569] leading-relaxed whitespace-pre-line">
          {pickText(lang, org?.aboutBn, org?.aboutEn) ||
            (lang === 'bn'
              ? 'এটি একটি অভ্যন্তরীণ কর্মী, রিপোর্টার এবং মানবসম্পদ ব্যবস্থাপনা প্ল্যাটফর্ম।'
              : 'Internal staff, reporter accreditation, attendance, leave, and live QR ID verification management platform.')}
        </p>

        <div className="pt-4 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm text-[#334155]">
          <div className="bg-[#F8FAFC] p-4 rounded-lg border border-[#E2E8F0]">
            <div className="font-semibold text-[#0F172A]">
              {lang === 'bn' ? 'ডিজিটাল উপস্থিতি ও ছুটি' : 'Attendance & Leave'}
            </div>
            <p className="text-xs text-[#64748B] mt-1">
              {lang === 'bn'
                ? 'দৈনিক চেক-ইন, চেক-আউট, বিলম্ব হিসাব এবং এইচআর ছুটি অনুমোদন।'
                : 'Daily check-in/out tracking, late computation, and HR leave approvals.'}
            </p>
          </div>
          <div className="bg-[#F8FAFC] p-4 rounded-lg border border-[#E2E8F0]">
            <div className="font-semibold text-[#0F172A]">
              {lang === 'bn' ? '৮৬×৫৪ মিমি আইডি কার্ড' : '86×54mm CR-80 ID Cards'}
            </div>
            <p className="text-xs text-[#64748B] mt-1">
              {lang === 'bn'
                ? 'অফিসিয়াল ব্র্যান্ডিং ও অনুমোদিত স্বাক্ষরসহ প্রিন্ট-রেডি পিডিএফ আইডি কার্ড।'
                : 'Print-ready CR-80 PDF identity cards with custom branding and signatory.'}
            </p>
          </div>
          <div className="bg-[#F8FAFC] p-4 rounded-lg border border-[#E2E8F0]">
            <div className="font-semibold text-[#0F172A]">
              {lang === 'bn' ? 'লাইভ কিউআর যাচাইকরণ' : 'Live QR Verification'}
            </div>
            <p className="text-xs text-[#64748B] mt-1">
              {lang === 'bn'
                ? 'প্রত্যেক সক্রিয় কর্মী ও রিপোর্টারের তাৎক্ষণিক যাচাইযোগ্য কিউআর টোকেন।'
                : 'Instant public status verification tied directly to the central registry.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ContactPage: React.FC = () => {
  const { lang } = useLang();
  const org = usePublicOrg();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/api/public/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, subject, message }),
      });
      setSent(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err: any) {
      setError(err?.message || 'Failed to send message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
          <h1 className="text-2xl font-bold text-[#0F172A]">
            {lang === 'bn' ? 'এইচআর ও প্রশাসন যোগাযোগ' : 'Contact HR & Administration'}
          </h1>
          <div className="space-y-3 text-sm text-[#475569]">
            <p className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 mt-1 text-[#0F766E] shrink-0" />
              <span>{pickText(lang, org?.officeAddressBn, org?.officeAddressEn)}</span>
            </p>
            <p className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-[#0F766E] shrink-0" />
              <span>{org?.officialEmail || 'hr@srms-portal.org'}</span>
            </p>
            <p className="flex items-center gap-2.5">
              <Phone className="w-4 h-4 text-[#0F766E] shrink-0" />
              <span>{org?.officialPhone || '+880 2-55014890'}</span>
            </p>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8">
        <h2 className="text-lg font-bold text-[#0F172A] mb-4">
          {lang === 'bn' ? 'বার্তা পাঠান' : 'Send an Inquiry'}
        </h2>
        {sent && (
          <div className="mb-4 p-3 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-sm text-[#065F46] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {lang === 'bn'
                ? 'আপনার বার্তা সফলভাবে প্রশাসনিক ডেস্কে পাঠানো হয়েছে।'
                : 'Your message has been delivered to the administrative desk.'}
            </span>
          </div>
        )}
        {error && (
          <div className="mb-4 p-3 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B]">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={lang === 'bn' ? 'আপনার নাম' : 'Your Name'}
              className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={lang === 'bn' ? 'ইমেইল ঠিকানা' : 'Email Address'}
              className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md"
            />
          </div>
          <input
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={lang === 'bn' ? 'বিষয়' : 'Subject'}
            className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md"
          />
          <textarea
            required
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={lang === 'bn' ? 'বিস্তারিত বার্তা লিখুন...' : 'Write your message...'}
            className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md"
          />
          <button
            type="submit"
            disabled={submitting}
            style={{ backgroundColor: 'var(--org-accent, #0F766E)' }}
            className="px-5 py-2.5 text-sm font-semibold text-white rounded-md hover:opacity-90 cursor-pointer disabled:opacity-60"
          >
            {submitting
              ? lang === 'bn'
                ? 'পাঠানো হচ্ছে...'
                : 'Sending...'
              : lang === 'bn'
              ? 'বার্তা পাঠান'
              : 'Send Message'}
          </button>
        </form>
      </div>
    </div>
  );
};

export const LegalPage: React.FC<{ type: 'privacy' | 'terms' }> = ({ type }) => {
  const { lang } = useLang();
  const org = usePublicOrg();

  const title =
    type === 'privacy'
      ? lang === 'bn'
        ? 'গোপনীয়তা ও তথ্য সুরক্ষা নীতি'
        : 'Privacy & Data Protection Policy'
      : lang === 'bn'
      ? 'পোর্টাল ব্যবহারের শর্তাবলী'
      : 'Portal Terms of Use';

  const body =
    type === 'privacy'
      ? pickText(lang, org?.privacyBn, org?.privacyEn)
      : pickText(lang, org?.termsBn, org?.termsEn);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 space-y-4">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F766E]">
          <ShieldCheck className="w-4 h-4" />
          <span>{pickText(lang, org?.orgNameBn, org?.orgNameEn) || 'SRMS Platform'}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">{title}</h1>
        <p className="text-sm sm:text-base text-[#475569] leading-relaxed whitespace-pre-line">
          {body ||
            (lang === 'bn'
              ? 'ব্যক্তিগত নথিপত্র এবং কর্মীদের তথ্য সম্পূর্ণ গোপনীয়তার সাথে সংরক্ষিত থাকে।'
              : 'Private employee documents and identity records are protected with strict role-based access control.')}
        </p>
      </div>
    </div>
  );
};
