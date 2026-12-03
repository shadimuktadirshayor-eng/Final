import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, Ban, CheckCircle2, Lock, QrCode, ShieldAlert } from 'lucide-react';
import { useLang } from '../context/LangContext';
import { apiFetch, safeHref } from '../lib/api';
import { pickText, tDict } from '../i18n/translations';
import { StatusBadge } from '../components/StatusBadge';

interface VerificationResponse {
  valid: boolean;
  revoked?: boolean;
  reason?: string;
  verifiedAt?: string;
  memberType?: 'STAFF' | 'REPORTER';
  member?: {
    fullName: string;
    fullNameBn?: string | null;
    officialIdCode: string;
    departmentNameEn?: string | null;
    departmentNameBn?: string | null;
    designation: string;
    district: string;
    upazila: string;
    profilePhotoUrl?: string | null;
    status: string;
    validityStart?: string | null;
    validityEnd?: string | null;
    suspensionStartDate?: string | null;
    suspensionEndDate?: string | null;
    suspensionReasonEn?: string | null;
    suspensionReasonBn?: string | null;
  };
  organization?: {
    orgNameEn?: string;
    orgNameBn?: string;
    logoUrl?: string | null;
    officialEmail?: string;
    officialPhone?: string;
  } | null;
}

export const VerifyMemberPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const { lang } = useLang();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<VerificationResponse | null>(null);
  const [fetchError, setFetchError] = useState(false);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    setFetchError(false);
    apiFetch<VerificationResponse>(`/api/verify/${encodeURIComponent(token)}`)
      .then((res) => setData(res))
      .catch((err) => {
        if (err?.status === 404) {
          setData({ valid: false, reason: 'NOT_FOUND' });
        } else {
          setFetchError(true);
        }
      })
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-10 text-center space-y-3">
          <QrCode className="w-8 h-8 text-[#0F766E] mx-auto animate-pulse" />
          <p className="text-sm text-[#64748B]">
            {lang === 'bn' ? 'কেন্দ্রীয় ডাটাবেস থেকে যাচাই করা হচ্ছে...' : 'Checking central registry...'}
          </p>
        </div>
      </div>
    );
  }

  if (fetchError) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <div className="bg-white border border-[#FECACA] rounded-lg p-8 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-[#B91C1C] mx-auto" />
          <h1 className="text-lg font-bold text-[#0F172A]">
            {lang === 'bn' ? 'যাচাইকরণ সেবায় সাময়িক ত্রুটি' : 'Verification Service Unavailable'}
          </h1>
          <Link to="/" className="inline-block text-sm font-semibold text-[#0F766E] underline">
            {lang === 'bn' ? 'পোর্টালে ফিরে যান' : 'Return to Portal'}
          </Link>
        </div>
      </div>
    );
  }

  if (!data || data.reason === 'NOT_FOUND' || data.revoked) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <div className="bg-white border-2 border-[#FECACA] rounded-xl p-8 text-center space-y-4">
          <Ban className="w-12 h-12 text-[#B91C1C] mx-auto" />
          <h1 className="text-2xl font-bold text-[#0F172A]">{tDict.verify.pageTitle[lang]}</h1>
          <p className="text-sm font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-md px-4 py-3">
            {data?.revoked ? tDict.verify.revokedBanner[lang] : tDict.verify.notFoundBanner[lang]}
          </p>
          <Link to="/" className="inline-block text-sm font-semibold text-[#0F172A] underline">
            {lang === 'bn' ? 'মূল পোর্টালে ফিরে যান' : 'Back to Portal Home'}
          </Link>
        </div>
      </div>
    );
  }

  const m = data.member!;
  const isVerified = data.valid && m.status === 'ACTIVE';
  const orgName =
    pickText(lang, data.organization?.orgNameBn, data.organization?.orgNameEn) ||
    'Staff & Reporter Management System (SRMS)';
  const deptLabel =
    pickText(lang, m.departmentNameBn, m.departmentNameEn) || (lang === 'bn' ? 'সাধারণ বিভাগ' : 'Operations');
  const photoSrc = safeHref(m.profilePhotoUrl);
  const logoSrc = safeHref(data.organization?.logoUrl);

  const fmtDate = (iso?: string | null) =>
    iso
      ? new Date(iso).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : '—';

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 space-y-5">
      <div
        className={`rounded-xl border-2 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          isVerified
            ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]'
            : m.status === 'TEMPORARILY_SUSPENDED'
            ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]'
            : 'bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]'
        }`}
      >
        <div className="flex items-start gap-3">
          {isVerified ? (
            <CheckCircle2 className="w-7 h-7 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert className="w-7 h-7 shrink-0 mt-0.5" />
          )}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider opacity-85">
              {tDict.verify.liveNotice[lang]}
            </p>
            <h1 className="text-lg sm:text-xl font-bold mt-0.5">
              {isVerified ? tDict.verify.verifiedBadge[lang] : tDict.verify.notAuthorizedBanner[lang]}
            </h1>
          </div>
        </div>
        <StatusBadge status={m.status} large />
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-xs">
        <div className="bg-[#0F172A] text-white px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {logoSrc && (
              <img src={logoSrc} alt={orgName} className="w-8 h-8 rounded bg-white object-contain" />
            )}
            <div>
              <div className="text-sm font-bold">{orgName}</div>
              <div className="text-xs text-[#CBD5E1]">{tDict.verify.pageTitle[lang]}</div>
            </div>
          </div>
          <span className="font-mono-num text-xs bg-white/10 px-2.5 py-1 rounded">
            {m.officialIdCode}
          </span>
        </div>

        <div className="p-6 sm:p-8 flex flex-col sm:flex-row gap-6">
          <div className="w-32 h-40 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] overflow-hidden shrink-0 mx-auto sm:mx-0 flex items-center justify-center">
            {photoSrc ? (
              <img src={photoSrc} alt={m.fullName} className="w-full h-full object-cover" />
            ) : (
              <span className="text-3xl font-bold text-[#64748B]">{m.fullName.charAt(0)}</span>
            )}
          </div>

          <div className="flex-1 space-y-4">
            <div>
              {m.fullNameBn && <h2 className="text-2xl font-bold text-[#0F172A]">{m.fullNameBn}</h2>}
              <h3 className="text-lg font-semibold text-[#334155]">{m.fullName}</h3>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm pt-2 border-t border-[#E2E8F0]">
              <div>
                <dt className="text-xs text-[#64748B]">{tDict.verify.memberId[lang]}</dt>
                <dd className="font-mono-num font-bold text-[#0F172A]">{m.officialIdCode}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#64748B]">{tDict.verify.memberType[lang]}</dt>
                <dd className="font-semibold text-[#0F172A]">
                  {data.memberType === 'STAFF'
                    ? lang === 'bn'
                      ? 'স্টাফ / কর্মী'
                      : 'Staff Employee'
                    : lang === 'bn'
                    ? 'রিপোর্টার / প্রতিনিধি'
                    : 'Field Reporter'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#64748B]">{tDict.verify.department[lang]}</dt>
                <dd className="font-semibold text-[#0F172A]">{deptLabel}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#64748B]">{tDict.verify.designation[lang]}</dt>
                <dd className="font-semibold text-[#0F766E]">{m.designation}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#64748B]">{tDict.verify.workingArea[lang]}</dt>
                <dd className="font-medium text-[#0F172A]">
                  {m.district}, {m.upazila}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#64748B]">{tDict.verify.validity[lang]}</dt>
                <dd className="font-medium text-[#0F172A]">
                  {fmtDate(m.validityStart)} – {fmtDate(m.validityEnd)}
                </dd>
              </div>
            </dl>

            {(m.status === 'TEMPORARILY_SUSPENDED' || m.status === 'SUSPENDED') &&
              (m.suspensionStartDate || m.suspensionReasonEn || m.suspensionReasonBn) && (
                <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg p-4 space-y-1.5 text-xs text-[#92400E]">
                  {m.status === 'TEMPORARILY_SUSPENDED' && m.suspensionStartDate && (
                    <div>
                      <strong>{tDict.verify.suspensionPeriod[lang]}: </strong>
                      {fmtDate(m.suspensionStartDate)} – {fmtDate(m.suspensionEndDate)}
                    </div>
                  )}
                  {(m.suspensionReasonBn || m.suspensionReasonEn) && (
                    <div>
                      <strong>{tDict.verify.suspensionNote[lang]}: </strong>
                      {pickText(lang, m.suspensionReasonBn, m.suspensionReasonEn)}
                    </div>
                  )}
                </div>
              )}
          </div>
        </div>

        <div className="bg-[#F8FAFC] border-t border-[#E2E8F0] px-6 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            {tDict.verify.privacyFooter[lang]}
          </span>
          {data.verifiedAt && (
            <span className="font-mono-num">
              Verified: {new Date(data.verifiedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
