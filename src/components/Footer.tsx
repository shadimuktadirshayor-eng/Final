import React from 'react';
import { Link } from 'react-router-dom';
import { Building2, Mail, MapPin, Phone } from 'lucide-react';
import { useLang } from '../context/LangContext';
import { useAuth } from '../context/AuthContext';
import { pickText } from '../i18n/translations';

export interface OrgSettingsPublic {
  orgNameEn: string;
  orgNameBn: string;
  taglineEn: string;
  taglineBn: string;
  logoUrl?: string | null;
  officialEmail: string;
  officialPhone: string;
  officeAddressEn: string;
  officeAddressBn: string;
  websiteUrl?: string | null;
  authorizedSignatoryName?: string;
  authorizedSignatoryTitle?: string;
  aboutEn?: string;
  aboutBn?: string;
  privacyEn?: string;
  privacyBn?: string;
  termsEn?: string;
  termsBn?: string;
}

export const Footer: React.FC<{ org?: OrgSettingsPublic | null }> = ({ org }) => {
  const { lang } = useLang();
  const { organization } = useAuth();
  const activeOrg = org || organization;

  const orgName =
    pickText(lang, activeOrg?.orgNameBn, activeOrg?.orgNameEn) ||
    (lang === 'bn' ? 'স্টাফ ও রিপোর্টার ম্যানেজমেন্ট সিস্টেম' : 'Staff & Reporter Management System');
  const tagline =
    pickText(lang, activeOrg?.taglineBn, activeOrg?.taglineEn) ||
    (lang === 'bn'
      ? 'অভ্যন্তরীণ কর্মী, রিপোর্টার এবং মানবসম্পদ ব্যবস্থাপনা পোর্টাল'
      : 'Internal Staff, Reporter & HR Operations Platform');

  return (
    <footer className="bg-[#0F172A] text-[#CBD5E1] border-t border-[#1E293B]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-10">
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-white font-bold text-lg">
            <Building2 className="w-5 h-5 text-[#2DD4BF]" />
            <span>{orgName}</span>
          </div>
          <p className="text-sm text-[#94A3B8] leading-relaxed">{tagline}</p>
          <p className="text-xs text-[#64748B]">
            © {new Date().getFullYear()} {activeOrg?.orgNameEn || 'SRMS Platform'}.{' '}
            {lang === 'bn' ? 'সর্বস্বত্ব সংরক্ষিত।' : 'All rights reserved.'}
          </p>
        </div>

        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-white">
            {lang === 'bn' ? 'পোর্টাল লিংক' : 'Portal Links'}
          </h4>
          <ul className="space-y-2 text-sm text-[#94A3B8]">
            <li><Link to="/register/staff" className="hover:text-white transition-colors">{lang === 'bn' ? 'স্টাফ নিবন্ধন' : 'Staff Registration'}</Link></li>
            <li><Link to="/register/reporter" className="hover:text-white transition-colors">{lang === 'bn' ? 'রিপোর্টার নিবন্ধন' : 'Reporter Registration'}</Link></li>
            <li><Link to="/login" className="hover:text-white transition-colors">{lang === 'bn' ? 'সদস্য ও অ্যাডমিন লগইন' : 'Portal Sign In'}</Link></li>
            <li><Link to="/about" className="hover:text-white transition-colors">{lang === 'bn' ? 'সিস্টেম পরিচিতি' : 'About SRMS'}</Link></li>
            <li><Link to="/privacy" className="hover:text-white transition-colors">{lang === 'bn' ? 'গোপনীয়তা নীতি' : 'Privacy Policy'}</Link></li>
            <li><Link to="/terms" className="hover:text-white transition-colors">{lang === 'bn' ? 'ব্যবহারের শর্তাবলী' : 'Terms of Use'}</Link></li>
          </ul>
        </div>

        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-white">
            {lang === 'bn' ? 'মানবসম্পদ ও প্রশাসন ডেস্ক' : 'HR & Administration Desk'}
          </h4>
          <div className="space-y-2.5 text-sm text-[#94A3B8]">
            <p className="flex items-start gap-2">
              <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-[#2DD4BF]" />
              <span>{pickText(lang, activeOrg?.officeAddressBn, activeOrg?.officeAddressEn) || 'Central Operations Office, Dhaka'}</span>
            </p>
            <p className="flex items-center gap-2">
              <Mail className="w-4 h-4 shrink-0 text-[#2DD4BF]" />
              <span>{activeOrg?.officialEmail || 'hr@srms-portal.org'}</span>
            </p>
            <p className="flex items-center gap-2">
              <Phone className="w-4 h-4 shrink-0 text-[#2DD4BF]" />
              <span>{activeOrg?.officialPhone || '+880 2-55014890'}</span>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
};
