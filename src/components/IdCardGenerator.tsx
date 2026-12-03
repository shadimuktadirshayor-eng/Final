import React, { useEffect, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { Download, Lock, QrCode, ShieldCheck } from 'lucide-react';
import { useLang } from '../context/LangContext';
import { safeHref } from '../lib/api';

export interface IdCardMemberData {
  fullName: string;
  fullNameBn?: string | null;
  staffIdCode?: string | null;
  reporterIdCode?: string | null;
  memberIdCode?: string | null;
  applicationNumber?: string;
  departmentNameEn?: string | null;
  departmentName?: string | null;
  assignedDesignation?: string | null;
  requestedDesignation?: string;
  district: string;
  upazila: string;
  joiningDate?: string | null;
  profilePhotoUrl?: string | null;
  status: string;
  validityStart?: string | null;
  validityEnd?: string | null;
}

export interface IdCardOrgData {
  orgNameEn?: string;
  orgNameBn?: string;
  officialEmail?: string;
  officialPhone?: string;
  officeAddressEn?: string;
  websiteUrl?: string | null;
  logoUrl?: string | null;
  signatureImageUrl?: string | null;
  primaryColor?: string;
  accentColor?: string;
  idCardTheme?: string;
  idCardHeaderTitleEn?: string;
  idCardHeaderTitleBn?: string;
  authorizedSignatoryName?: string;
  authorizedSignatoryTitle?: string;
}

export interface IdCardProps {
  memberType?: 'STAFF' | 'REPORTER';
  member: IdCardMemberData;
  organization?: IdCardOrgData | null;
  qrToken: string | null;
  locked?: boolean;
}

function getThemePalette(org?: IdCardOrgData | null) {
  const theme = org?.idCardTheme || 'CORPORATE_TEAL';
  if (theme === 'CLASSIC_NAVY') {
    return {
      headerBg: '#1E293B',
      accentBg: org?.accentColor || '#1D4ED8',
      footerBg: '#F1F5F9',
    };
  }
  if (theme === 'EXECUTIVE_CHARCOAL') {
    return {
      headerBg: '#18181B',
      accentBg: org?.accentColor || '#B45309',
      footerBg: '#FAFAFA',
    };
  }
  if (theme === 'MINIMAL_SLATE') {
    return {
      headerBg: '#334155',
      accentBg: org?.accentColor || '#0F766E',
      footerBg: '#F8FAFC',
    };
  }
  return {
    headerBg: org?.primaryColor || '#0F172A',
    accentBg: org?.accentColor || '#0F766E',
    footerBg: '#F8FAFC',
  };
}

export const IdCardGenerator: React.FC<IdCardProps> = ({
  memberType = 'STAFF',
  member,
  organization,
  qrToken,
  locked = false,
}) => {
  const { lang } = useLang();
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const verifyUrl =
    qrToken && typeof window !== 'undefined'
      ? `${window.location.origin}/verify/${qrToken}`
      : '';

  useEffect(() => {
    let active = true;
    if (!verifyUrl || locked) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(verifyUrl, {
      width: 300,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [verifyUrl, locked]);

  const officialCode =
    member.memberIdCode ||
    member.staffIdCode ||
    member.reporterIdCode ||
    member.applicationNumber ||
    'PENDING-ISSUANCE';

  const handleDownloadPdf = async () => {
    if (locked || !frontRef.current || !backRef.current) return;
    setDownloading(true);
    setError(null);
    try {
      const frontPng = await toPng(frontRef.current, {
        pixelRatio: 4,
        cacheBust: true,
        backgroundColor: '#FFFFFF',
      });
      const backPng = await toPng(backRef.current, {
        pixelRatio: 4,
        cacheBust: true,
        backgroundColor: '#FFFFFF',
      });

      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: [86, 54],
      });
      pdf.addImage(frontPng, 'PNG', 0, 0, 86, 54);
      pdf.addPage([86, 54], 'landscape');
      pdf.addImage(backPng, 'PNG', 0, 0, 86, 54);
      pdf.save(`SRMS-ID-${officialCode}.pdf`);
    } catch (err) {
      console.error('ID PDF generation error:', err);
      setError(
        lang === 'bn'
          ? 'পিডিএফ আইডি কার্ড তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
          : 'Could not generate ID Card PDF. Please try again.'
      );
    } finally {
      setDownloading(false);
    }
  };

  const palette = getThemePalette(organization);
  const orgNameEn = organization?.orgNameEn || 'Staff & Reporter Management System (SRMS)';
  const orgNameBn = organization?.orgNameBn || 'স্টাফ ও রিপোর্টার ম্যানেজমেন্ট সিস্টেম';
  const headerBadge = memberType === 'REPORTER' ? 'REPORTER' : 'STAFF';
  const cardTitle =
    organization?.idCardHeaderTitleEn ||
    (memberType === 'REPORTER' ? 'OFFICIAL REPORTER IDENTITY' : 'OFFICIAL STAFF IDENTITY');
  const designation =
    member.assignedDesignation ||
    member.requestedDesignation ||
    (memberType === 'REPORTER' ? 'Field Correspondent' : 'Staff Member');
  const departmentLabel = member.departmentNameEn || member.departmentName || 'Operations';
  const validUntil = member.validityEnd
    ? new Date(member.validityEnd).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'Pending';

  const logoSrc = safeHref(organization?.logoUrl);
  const signatureSrc = safeHref(organization?.signatureImageUrl);
  const photoSrc = safeHref(member.profilePhotoUrl);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-[#0F172A]">
            {lang === 'bn'
              ? 'অফিসিয়াল আইডি কার্ড (৮৬ মিমি × ৫৪ মিমি)'
              : 'Official Identity Card (86mm × 54mm)'}
          </h4>
          <p className="text-xs text-[#64748B]">
            {lang === 'bn'
              ? 'আন্তর্জাতিক সিআর-৮০ প্রিন্ট মাপে সম্মুখ ও পেছনের অংশ এবং লাইভ কিউআর কোড'
              : 'ISO CR-80 print layout (front & back) with live QR verification token'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!locked && qrToken && (
            <a
              href={`/api/qr/${qrToken}/image?format=png`}
              download={`QR-${officialCode}.png`}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F8FAFC]"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'কিউআর PNG' : 'QR PNG'}</span>
            </a>
          )}
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={locked || downloading || !qrDataUrl}
            style={!locked ? { backgroundColor: palette.accentBg } : undefined}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-opacity whitespace-nowrap ${
              locked || !qrDataUrl
                ? 'bg-[#E2E8F0] text-[#64748B] cursor-not-allowed'
                : 'text-white hover:opacity-90 cursor-pointer'
            }`}
          >
            {locked ? <Lock className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
            <span>
              {locked
                ? lang === 'bn'
                  ? 'অনুমোদনের পর ডাউনলোড সক্রিয় হবে'
                  : 'Locked Until Active'
                : downloading
                ? lang === 'bn'
                  ? 'পিডিএফ তৈরি হচ্ছে...'
                  : 'Generating PDF...'
                : lang === 'bn'
                ? 'আইডি পিডিএফ ডাউনলোড (৮৬×৫৪ মিমি)'
                : 'Download ID PDF (86×54mm)'}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-md">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 overflow-x-auto pb-2">
        <div>
          <p className="text-xs font-medium text-[#64748B] mb-2">
            {lang === 'bn' ? 'সম্মুখ ভাগ (Front — 86mm × 54mm)' : 'Front Side (86mm × 54mm)'}
          </p>
          <div
            ref={frontRef}
            style={{
              width: '344px',
              height: '216px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #CBD5E1',
              borderRadius: '8px',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              fontFamily: "'Plus Jakarta Sans', 'Noto Sans Bengali', sans-serif",
              color: '#0F172A',
            }}
          >
            <div
              style={{
                backgroundColor: palette.headerBg,
                color: '#FFFFFF',
                padding: '8px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                borderBottom: `3px solid ${palette.accentBg}`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                {logoSrc && (
                  <img
                    src={logoSrc}
                    alt="Logo"
                    crossOrigin="anonymous"
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '4px',
                      backgroundColor: '#FFFFFF',
                      objectFit: 'contain',
                      flexShrink: 0,
                    }}
                  />
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '10px', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {orgNameBn}
                  </div>
                  <div style={{ fontSize: '7.5px', color: '#CBD5E1', letterSpacing: '0.04em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {orgNameEn.toUpperCase()}
                  </div>
                </div>
              </div>
              <div
                style={{
                  backgroundColor: palette.accentBg,
                  color: '#FFFFFF',
                  fontSize: '8px',
                  fontWeight: 700,
                  padding: '3px 7px',
                  borderRadius: '3px',
                  letterSpacing: '0.08em',
                  flexShrink: 0,
                }}
              >
                {headerBadge}
              </div>
            </div>

            <div style={{ padding: '9px 12px', display: 'flex', alignItems: 'center', gap: '11px', flex: 1 }}>
              <div
                style={{
                  width: '70px',
                  height: '86px',
                  borderRadius: '4px',
                  border: '1px solid #CBD5E1',
                  backgroundColor: '#F8FAFC',
                  overflow: 'hidden',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {photoSrc ? (
                  <img
                    src={photoSrc}
                    alt={member.fullName}
                    crossOrigin="anonymous"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <span style={{ fontSize: '20px', fontWeight: 700, color: '#64748B' }}>
                    {member.fullName.charAt(0)}
                  </span>
                )}
              </div>

              <div style={{ minWidth: 0, flex: 1 }}>
                {member.fullNameBn && (
                  <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#0F172A', lineHeight: 1.25 }}>
                    {member.fullNameBn}
                  </div>
                )}
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#0F172A', lineHeight: 1.2 }}>
                  {member.fullName}
                </div>
                <div style={{ fontSize: '9px', fontWeight: 700, color: palette.accentBg, marginTop: '3px' }}>
                  {designation}
                </div>
                <div style={{ fontSize: '8.5px', color: '#475569', marginTop: '2px' }}>
                  Dept: <strong>{departmentLabel}</strong>
                </div>
                <div style={{ fontSize: '8px', color: '#475569', marginTop: '2px' }}>
                  Area: {member.district} · {member.upazila}
                </div>
                <div
                  style={{
                    fontSize: '9px',
                    fontWeight: 700,
                    fontFamily: "'JetBrains Mono', monospace",
                    color: '#0F172A',
                    marginTop: '4px',
                  }}
                >
                  ID: {officialCode}
                </div>
              </div>
            </div>

            <div
              style={{
                backgroundColor: palette.footerBg,
                borderTop: '1px solid #E2E8F0',
                padding: '5px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '7.5px',
                color: '#475569',
              }}
            >
              <span style={{ fontWeight: 600 }}>{cardTitle}</span>
              <span style={{ fontWeight: 700 }}>VALID: {validUntil}</span>
            </div>
          </div>
        </div>

        <div>
          <p className="text-xs font-medium text-[#64748B] mb-2">
            {lang === 'bn' ? 'পেছনের ভাগ (Back — 86mm × 54mm)' : 'Back Side (86mm × 54mm)'}
          </p>
          <div
            ref={backRef}
            style={{
              width: '344px',
              height: '216px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #CBD5E1',
              borderRadius: '8px',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              fontFamily: "'Plus Jakarta Sans', 'Noto Sans Bengali', sans-serif",
              color: '#0F172A',
            }}
          >
            <div style={{ padding: '12px', display: 'flex', gap: '12px', alignItems: 'center', flex: 1 }}>
              <div
                style={{
                  width: '90px',
                  height: '90px',
                  border: '1px solid #CBD5E1',
                  borderRadius: '4px',
                  padding: '4px',
                  backgroundColor: '#FFFFFF',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {locked || !qrDataUrl ? (
                  <div style={{ textAlign: 'center', fontSize: '8px', color: '#64748B', padding: '4px' }}>
                    QR LOCKED
                  </div>
                ) : (
                  <img src={qrDataUrl} alt="Verification QR" style={{ width: '100%', height: '100%' }} />
                )}
              </div>

              <div style={{ flex: 1, fontSize: '8px', lineHeight: 1.45, color: '#334155' }}>
                <div style={{ fontWeight: 700, fontSize: '9px', color: palette.accentBg, marginBottom: '3px' }}>
                  লাইভ যাচাইকরণ নির্দেশনা / Verification
                </div>
                <div>পরিচয়পত্রের সক্রিয় অবস্থা জানতে উপরের কিউআর কোডটি স্ক্যান করুন।</div>
                <div style={{ marginTop: '2px', color: '#64748B' }}>
                  Scan this QR code to confirm live employment & accreditation status from the central SRMS registry.
                </div>
                <div style={{ marginTop: '4px', fontWeight: 600 }}>
                  ID: {officialCode} · Valid Until: {validUntil}
                </div>
              </div>
            </div>

            <div
              style={{
                borderTop: '1px solid #E2E8F0',
                padding: '7px 12px',
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
                backgroundColor: palette.footerBg,
                fontSize: '7.5px',
              }}
            >
              <div style={{ color: '#475569', maxWidth: '185px', lineHeight: 1.35 }}>
                <div style={{ fontWeight: 700, color: '#0F172A' }}>{orgNameEn}</div>
                <div>{organization?.officialEmail || 'hr@srms-portal.org'}</div>
                <div>{organization?.officialPhone || '+880 2-55014890'}</div>
              </div>

              <div style={{ textAlign: 'right' }}>
                {signatureSrc && (
                  <img
                    src={signatureSrc}
                    alt="Authorized Signature"
                    crossOrigin="anonymous"
                    style={{ height: '20px', maxWidth: '90px', objectFit: 'contain', marginLeft: 'auto', marginBottom: '2px' }}
                  />
                )}
                <div style={{ borderTop: '1px solid #0F172A', paddingTop: '2px', fontWeight: 700, color: '#0F172A' }}>
                  {organization?.authorizedSignatoryName || 'Director of Operations & HR'}
                </div>
                <div style={{ color: '#64748B' }}>
                  {organization?.authorizedSignatoryTitle || 'Authorized Signatory'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {locked && (
        <div className="flex items-start gap-2.5 p-3 rounded-md border border-[#FDE68A] bg-[#FFFBEB] text-xs text-[#92400E]">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {lang === 'bn'
              ? 'আইডি কার্ডের নমুনা প্রদর্শিত হচ্ছে। প্রশাসকের অনুমোদনের পর আপনার অফিসিয়াল আইডি নম্বর ও লাইভ কিউআর কোডসহ পিডিএফ ডাউনলোড সক্রিয় হবে।'
              : 'Preview shown. Official ID issuance, live QR verification token, and high-resolution PDF download unlock once approved.'}
          </span>
        </div>
      )}
    </div>
  );
};
