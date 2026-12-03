import React from 'react';
import { AlertTriangle, Ban, CheckCircle2, Clock, FileWarning, XCircle } from 'lucide-react';
import { useLang } from '../context/LangContext';
import { ATTENDANCE_STATUS_LABELS, LEAVE_STATUS_LABELS, STATUS_LABELS } from '../i18n/translations';

const TONE_CLASSES: Record<string, string> = {
  emerald: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  amber: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  crimson: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  stone: 'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]',
};

export const StatusBadge: React.FC<{ status: string; large?: boolean }> = ({ status, large = false }) => {
  const { lang } = useLang();
  const meta = STATUS_LABELS[status] || { bn: status, en: status, tone: 'stone' as const };
  const Icon =
    status === 'ACTIVE'
      ? CheckCircle2
      : status === 'TEMPORARILY_SUSPENDED'
      ? AlertTriangle
      : status === 'SUSPENDED'
      ? Ban
      : status === 'REJECTED'
      ? XCircle
      : status === 'EXPIRED'
      ? FileWarning
      : Clock;

  return (
    <span
      className={`inline-flex items-center gap-1.5 border font-medium whitespace-nowrap ${
        large ? 'px-3.5 py-1.5 text-sm rounded-md' : 'px-2.5 py-0.5 text-xs rounded-md'
      } ${TONE_CLASSES[meta.tone]}`}
    >
      <Icon className={large ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
      <span>{lang === 'bn' ? meta.bn : meta.en}</span>
    </span>
  );
};

export const AttendanceStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const { lang } = useLang();
  const meta = ATTENDANCE_STATUS_LABELS[status] || { bn: status, en: status, tone: 'stone' as const };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 text-xs font-medium border rounded-md whitespace-nowrap ${TONE_CLASSES[meta.tone]}`}>
      {lang === 'bn' ? meta.bn : meta.en}
    </span>
  );
};

export const LeaveStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const { lang } = useLang();
  const meta = LEAVE_STATUS_LABELS[status] || { bn: status, en: status, tone: 'stone' as const };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 text-xs font-medium border rounded-md whitespace-nowrap ${TONE_CLASSES[meta.tone]}`}>
      {lang === 'bn' ? meta.bn : meta.en}
    </span>
  );
};
