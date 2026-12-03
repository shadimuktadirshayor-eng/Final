import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  History,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Upload,
  User,
} from 'lucide-react';
import { MemberProfile, OrganizationBrand, useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { apiFetch } from '../lib/api';
import { compressImageIfNeeded } from '../lib/imageCompress';
import { LEAVE_TYPE_LABELS } from '../i18n/translations';
import { AttendanceStatusBadge, LeaveStatusBadge, StatusBadge } from '../components/StatusBadge';
import { IdCardGenerator } from '../components/IdCardGenerator';

interface AttendanceRecordItem {
  id: number;
  workDate: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  status: string;
  isLate: boolean;
  lateMinutes: number;
  workHoursMinutes: number;
  notes: string | null;
  correctionReason: string | null;
}

interface LeaveAppItem {
  id: number;
  leaveType: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: string;
  adminComment: string | null;
  createdAt: string;
}

interface MemberDashboardPayload {
  memberType: 'STAFF' | 'REPORTER';
  profile: MemberProfile;
  qrToken: string | null;
  idCardUnlocked: boolean;
  statusHistory: any[];
  notifications: any[];
  organization: OrganizationBrand | null;
  attendanceToday: AttendanceRecordItem | null;
  recentAttendance: AttendanceRecordItem[];
  attendanceSummary: {
    month: string;
    presentDays: number;
    lateDays: number;
    absentDays: number;
    halfDays: number;
    leaveDays: number;
    totalWorkMinutes: number;
  };
  leaveApplications: LeaveAppItem[];
  leaveBalances: { annual: number; sick: number; casual: number };
}

export const MemberDashboardPage: React.FC = () => {
  const { lang } = useLang();
  const { refreshAuth } = useAuth();
  const [tab, setTab] = useState<'overview' | 'attendance' | 'leave' | 'idcard' | 'profile'>('overview');
  const [data, setData] = useState<MemberDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [monthRecords, setMonthRecords] = useState<AttendanceRecordItem[]>([]);
  const [attBusy, setAttBusy] = useState(false);

  const [leaveType, setLeaveType] = useState('ANNUAL');
  const [leaveStart, setLeaveStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveEnd, setLeaveEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveDocUrl, setLeaveDocUrl] = useState('');
  const [leaveDocName, setLeaveDocName] = useState('');
  const [leaveBusy, setLeaveBusy] = useState(false);

  const [editFullNameBn, setEditFullNameBn] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<MemberDashboardPayload>('/api/member/dashboard');
      setData(res);
      setMonthRecords(res.recentAttendance || []);
      setEditFullNameBn(res.profile.fullNameBn || '');
      setEditMobile(res.profile.mobile || '');
      setEditAddress(res.profile.address || '');
    } catch (err: any) {
      setError(err?.message || 'Failed to load workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const loadMonthAttendance = async (month: string) => {
    setSelectedMonth(month);
    try {
      const res = await apiFetch<{ records: AttendanceRecordItem[] }>(
        `/api/member/attendance?month=${encodeURIComponent(month)}`
      );
      setMonthRecords(res.records || []);
    } catch {
      // ignore
    }
  };

  const handleCheckIn = async () => {
    setAttBusy(true);
    setError(null);
    try {
      await apiFetch('/api/member/attendance/check-in', { method: 'POST', body: JSON.stringify({}) });
      setBannerMsg(lang === 'bn' ? 'আজকের চেক-ইন সফলভাবে সম্পন্ন হয়েছে।' : 'Check-in recorded.');
      await loadDashboard();
    } catch (err: any) {
      setError(lang === 'bn' ? err?.errorBn || err?.message : err?.message);
    } finally {
      setAttBusy(false);
    }
  };

  const handleCheckOut = async () => {
    setAttBusy(true);
    setError(null);
    try {
      await apiFetch('/api/member/attendance/check-out', { method: 'POST', body: JSON.stringify({}) });
      setBannerMsg(lang === 'bn' ? 'আজকের চেক-আউট সফলভাবে সম্পন্ন হয়েছে।' : 'Check-out recorded.');
      await loadDashboard();
    } catch (err: any) {
      setError(lang === 'bn' ? err?.errorBn || err?.message : err?.message);
    } finally {
      setAttBusy(false);
    }
  };

  const handleLeaveDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await compressImageIfNeeded(file, 1200, 0.82);
      const fd = new FormData();
      fd.append('visibility', 'PRIVATE_DOC');
      fd.append('file', processed);
      const res = await apiFetch<{ url: string; name: string }>('/api/media/upload', { method: 'POST', body: fd });
      setLeaveDocUrl(res.url);
      setLeaveDocName(res.name);
    } catch (err: any) {
      setError(err?.message || 'Document upload failed.');
    }
  };

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeaveBusy(true);
    setError(null);
    try {
      await apiFetch('/api/member/leave', {
        method: 'POST',
        body: JSON.stringify({
          leaveType,
          startDate: leaveStart,
          endDate: leaveEnd,
          reason: leaveReason,
          supportingDocUrl: leaveDocUrl || null,
          supportingDocName: leaveDocName || null,
        }),
      });
      setBannerMsg(lang === 'bn' ? 'ছুটির আবেদন জমা দেওয়া হয়েছে।' : 'Leave application submitted.');
      setLeaveReason('');
      setLeaveDocUrl('');
      setLeaveDocName('');
      await loadDashboard();
    } catch (err: any) {
      setError(lang === 'bn' ? err?.errorBn || err?.message : err?.message);
    } finally {
      setLeaveBusy(false);
    }
  };

  const handleCancelLeave = async (id: number) => {
    try {
      await apiFetch(`/api/member/leave/${id}/cancel`, { method: 'POST' });
      await loadDashboard();
    } catch (err: any) {
      setError(err?.message || 'Failed to cancel leave.');
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileBusy(true);
    setError(null);
    try {
      await apiFetch('/api/member/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullNameBn: editFullNameBn, mobile: editMobile, address: editAddress }),
      });
      setBannerMsg(lang === 'bn' ? 'প্রোফাইল তথ্য হালনাগাদ হয়েছে।' : 'Profile updated.');
      await Promise.all([loadDashboard(), refreshAuth()]);
    } catch (err: any) {
      setError(err?.message || 'Failed to update profile.');
    } finally {
      setProfileBusy(false);
    }
  };

  const markNotificationsRead = async () => {
    await apiFetch('/api/notifications/read', { method: 'POST', body: JSON.stringify({}) });
    await Promise.all([loadDashboard(), refreshAuth()]);
  };

  if (loading && !data) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center">
        <Loader2 className="w-7 h-7 animate-spin text-[#0F766E] mx-auto" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-14">
        <div className="bg-white border border-[#FECACA] rounded-xl p-8 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-[#B91C1C] mx-auto" />
          <p className="text-sm text-[#991B1B]">{error || 'Workspace profile unavailable.'}</p>
          <Link to="/register/staff" className="inline-block text-sm font-semibold text-[#0F766E] underline">
            {lang === 'bn' ? 'আবেদন ফর্ম পূরণ করুন' : 'Complete Member Registration'}
          </Link>
        </div>
      </div>
    );
  }

  const { profile, memberType, qrToken, idCardUnlocked, attendanceToday } = data;
  const isActive = profile.status === 'ACTIVE';
  const officialCode =
    memberType === 'STAFF'
      ? profile.staffIdCode || profile.applicationNumber
      : profile.reporterIdCode || profile.applicationNumber;

  const tabs = [
    { id: 'overview', label: lang === 'bn' ? 'সারসংক্ষেপ' : 'Overview', icon: User },
    { id: 'attendance', label: lang === 'bn' ? 'উপস্থিতি' : 'Attendance', icon: CalendarCheck },
    { id: 'leave', label: lang === 'bn' ? 'ছুটির আবেদন' : 'Leave', icon: CalendarPlus },
    { id: 'idcard', label: lang === 'bn' ? 'আইডি ও কিউআর' : 'ID Card & QR', icon: CreditCard },
    { id: 'profile', label: lang === 'bn' ? 'প্রোফাইল' : 'Profile', icon: History },
  ] as const;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#F1F5F9] text-[#0F172A]">
              {memberType === 'STAFF'
                ? lang === 'bn'
                  ? 'স্টাফ পোর্টাল'
                  : 'Staff Workspace'
                : lang === 'bn'
                ? 'রিপোর্টার পোর্টাল'
                : 'Reporter Workspace'}
            </span>
            <span className="font-mono-num text-xs font-semibold text-[#475569]">{officialCode}</span>
          </div>
          <h1 className="text-2xl font-bold text-[#0F172A]">{profile.fullNameBn || profile.fullName}</h1>
          <p className="text-xs sm:text-sm text-[#64748B]">
            {profile.assignedDesignation || profile.requestedDesignation} ·{' '}
            {profile.departmentName || 'General'} · {profile.district}, {profile.upazila}
          </p>
        </div>
        <StatusBadge status={profile.status} large />
      </div>

      {!isActive && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg p-4 flex items-start gap-3 text-sm text-[#92400E]">
          <Lock className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <strong>
              {lang === 'bn'
                ? 'আপনার অ্যাকাউন্ট এখনো অনুমোদিত/সক্রিয় নয়।'
                : 'Account features restricted until Active status.'}
            </strong>
            <p className="text-xs mt-0.5">
              {profile.rejectionReason
                ? profile.rejectionReason
                : lang === 'bn'
                ? 'এইচআর/অ্যাডমিন অনুমোদন দিলে উপস্থিতি, ছুটি এবং অফিসিয়াল আইডি কার্ড ডাউনলোড সক্রিয় হবে।'
                : 'Attendance check-in, leave applications, and ID card download unlock once HR/Admin sets your account Active.'}
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {bannerMsg && (
        <div className="p-3.5 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-sm text-[#065F46] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{bannerMsg}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3">
        {tabs.map((tItem) => {
          const Icon = tItem.icon;
          const active = tab === tItem.id;
          return (
            <button
              key={tItem.id}
              type="button"
              onClick={() => setTab(tItem.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-white border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tItem.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
                <div className="text-xs text-[#64748B]">{lang === 'bn' ? 'বার্ষিক ছুটি' : 'Annual Leave'}</div>
                <div className="font-mono-num text-2xl font-bold text-[#0F172A] mt-1">
                  {data.leaveBalances.annual}
                </div>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
                <div className="text-xs text-[#64748B]">{lang === 'bn' ? 'অসুস্থতা ছুটি' : 'Sick Leave'}</div>
                <div className="font-mono-num text-2xl font-bold text-[#0F172A] mt-1">
                  {data.leaveBalances.sick}
                </div>
              </div>
              <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
                <div className="text-xs text-[#64748B]">{lang === 'bn' ? 'নৈমিত্তিক ছুটি' : 'Casual Leave'}</div>
                <div className="font-mono-num text-2xl font-bold text-[#0F172A] mt-1">
                  {data.leaveBalances.casual}
                </div>
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#0F172A]">
                {lang === 'bn' ? 'স্ট্যাটাস পরিবর্তনের ইতিহাস' : 'Status History'}
              </h2>
              {data.statusHistory.length === 0 ? (
                <p className="text-xs text-[#64748B]">{lang === 'bn' ? 'কোনো রেকর্ড নেই।' : 'No entries yet.'}</p>
              ) : (
                <div className="space-y-2.5">
                  {data.statusHistory.map((h: any) => (
                    <div key={h.id} className="border-l-2 border-[#0F766E] pl-3 py-1 text-xs space-y-0.5">
                      <div className="font-semibold text-[#0F172A]">
                        {h.previousStatus ? `${h.previousStatus} → ` : ''}
                        {h.newStatus}
                      </div>
                      <div className="text-[#475569]">{lang === 'bn' ? h.reasonBn || h.reasonEn : h.reasonEn || h.reasonBn}</div>
                      <div className="text-[#94A3B8] font-mono-num">{new Date(h.createdAt).toLocaleString()}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm text-[#0F172A]">
                <Bell className="w-4 h-4 text-[#0F766E]" />
                <span>{lang === 'bn' ? 'বিজ্ঞপ্তি' : 'Notifications'}</span>
              </div>
              <button
                type="button"
                onClick={markNotificationsRead}
                className="text-xs font-medium text-[#0F766E] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সব পঠিত চিহ্নিত করুন' : 'Mark all read'}
              </button>
            </div>
            <div className="space-y-2.5 max-h-96 overflow-y-auto">
              {data.notifications.length === 0 ? (
                <p className="text-xs text-[#64748B]">{lang === 'bn' ? 'নতুন কোনো বিজ্ঞপ্তি নেই।' : 'No notifications.'}</p>
              ) : (
                data.notifications.map((n: any) => (
                  <div
                    key={n.id}
                    className={`p-3 rounded-lg border text-xs space-y-1 ${
                      n.isRead ? 'bg-[#F8FAFC] border-[#E2E8F0]' : 'bg-[#ECFDF5]/60 border-[#A7F3D0]'
                    }`}
                  >
                    <div className="font-semibold text-[#0F172A]">
                      {lang === 'bn' ? n.titleBn : n.titleEn}
                    </div>
                    <div className="text-[#475569]">{lang === 'bn' ? n.messageBn : n.messageEn}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ATTENDANCE */}
      {tab === 'attendance' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#0F172A]">
                {lang === 'bn' ? 'আজকের উপস্থিতি' : "Today's Attendance"}
              </h2>
              <p className="text-xs text-[#64748B]">
                {attendanceToday?.checkInAt
                  ? `${lang === 'bn' ? 'চেক-ইন:' : 'Checked in:'} ${new Date(attendanceToday.checkInAt).toLocaleTimeString()}`
                  : lang === 'bn'
                  ? 'আজ এখনো চেক-ইন করা হয়নি।'
                  : 'Not checked in yet today.'}
                {attendanceToday?.checkOutAt &&
                  ` · ${lang === 'bn' ? 'চেক-আউট:' : 'Checked out:'} ${new Date(
                    attendanceToday.checkOutAt
                  ).toLocaleTimeString()}`}
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={!isActive || attBusy || Boolean(attendanceToday?.checkInAt)}
                onClick={handleCheckIn}
                style={{ backgroundColor: 'var(--org-accent, #0F766E)' }}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white rounded-md disabled:opacity-40 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{lang === 'bn' ? 'চেক-ইন করুন' : 'Check In'}</span>
              </button>
              <button
                type="button"
                disabled={!isActive || attBusy || !attendanceToday?.checkInAt || Boolean(attendanceToday?.checkOutAt)}
                onClick={handleCheckOut}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F172A] rounded-md disabled:opacity-40 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{lang === 'bn' ? 'চেক-আউট করুন' : 'Check Out'}</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-[#0F172A]">
                {lang === 'bn' ? 'মাসিক উপস্থিতি তালিকা' : 'Monthly Attendance Log'}
              </h3>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => loadMonthAttendance(e.target.value)}
                className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-md"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="py-2.5 px-3">{lang === 'bn' ? 'তারিখ' : 'Date'}</th>
                    <th className="py-2.5 px-3">{lang === 'bn' ? 'অবস্থা' : 'Status'}</th>
                    <th className="py-2.5 px-3">{lang === 'bn' ? 'চেক-ইন' : 'Check In'}</th>
                    <th className="py-2.5 px-3">{lang === 'bn' ? 'চেক-আউট' : 'Check Out'}</th>
                    <th className="py-2.5 px-3">{lang === 'bn' ? 'কর্মঘণ্টা' : 'Work Mins'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {monthRecords.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-[#64748B]">
                        {lang === 'bn' ? 'এই মাসে কোনো উপস্থিতি রেকর্ড নেই।' : 'No attendance records found.'}
                      </td>
                    </tr>
                  ) : (
                    monthRecords.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 px-3 font-mono-num font-semibold">{r.workDate}</td>
                        <td className="py-2.5 px-3">
                          <AttendanceStatusBadge status={r.status} />
                        </td>
                        <td className="py-2.5 px-3 font-mono-num">
                          {r.checkInAt ? new Date(r.checkInAt).toLocaleTimeString() : '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num">
                          {r.checkOutAt ? new Date(r.checkOutAt).toLocaleTimeString() : '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num">
                          {r.workHoursMinutes || 0} min
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LEAVE */}
      {tab === 'leave' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0F172A]">
              {lang === 'bn' ? 'নতুন ছুটির আবেদন' : 'Apply for Leave'}
            </h2>
            <form onSubmit={handleLeaveSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {lang === 'bn' ? 'ছুটির ধরন' : 'Leave Type'}
                </label>
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white"
                >
                  {Object.entries(LEAVE_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {lang === 'bn' ? v.bn : v.en}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {lang === 'bn' ? 'শুরুর তারিখ' : 'Start Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={leaveStart}
                    onChange={(e) => setLeaveStart(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    {lang === 'bn' ? 'শেষের তারিখ' : 'End Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={leaveEnd}
                    onChange={(e) => setLeaveEnd(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {lang === 'bn' ? 'ছুটির কারণ' : 'Reason'}
                </label>
                <textarea
                  required
                  rows={3}
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
                />
              </div>
              <div>
                <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium bg-[#F8FAFC] border border-[#CBD5E1] rounded-md cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {leaveDocName
                      ? leaveDocName
                      : lang === 'bn'
                      ? 'সহায়ক নথি সংযুক্ত করুন (ঐচ্ছিক)'
                      : 'Attach Supporting Doc (Optional)'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="hidden"
                    onChange={handleLeaveDocUpload}
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={!isActive || leaveBusy}
                style={{ backgroundColor: 'var(--org-accent, #0F766E)' }}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white rounded-md disabled:opacity-40 cursor-pointer"
              >
                {leaveBusy
                  ? lang === 'bn'
                    ? 'জমা হচ্ছে...'
                    : 'Submitting...'
                  : lang === 'bn'
                  ? 'আবেদন জমা দিন'
                  : 'Submit Leave Application'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0F172A]">
              {lang === 'bn' ? 'আমার ছুটির আবেদনসমূহ' : 'My Leave Applications'}
            </h2>
            <div className="space-y-3">
              {data.leaveApplications.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  {lang === 'bn' ? 'কোনো ছুটির আবেদন পাওয়া যায়নি।' : 'No leave applications submitted.'}
                </p>
              ) : (
                data.leaveApplications.map((lv) => (
                  <div key={lv.id} className="p-4 border border-[#E2E8F0] rounded-lg space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#0F172A]">
                        {lang === 'bn'
                          ? LEAVE_TYPE_LABELS[lv.leaveType]?.bn || lv.leaveType
                          : LEAVE_TYPE_LABELS[lv.leaveType]?.en || lv.leaveType}{' '}
                        ({lv.totalDays} {lang === 'bn' ? 'দিন' : 'day(s)'})
                      </span>
                      <LeaveStatusBadge status={lv.status} />
                    </div>
                    <div className="font-mono-num text-[#475569]">
                      {lv.startDate} → {lv.endDate}
                    </div>
                    <p className="text-[#334155]">{lv.reason}</p>
                    {lv.adminComment && (
                      <p className="text-[#0F766E] bg-[#F8FAFC] p-2 rounded">
                        Admin: {lv.adminComment}
                      </p>
                    )}
                    {lv.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => handleCancelLeave(lv.id)}
                        className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                      >
                        {lang === 'bn' ? 'আবেদন প্রত্যাহার করুন' : 'Cancel Request'}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ID CARD & QR */}
      {tab === 'idcard' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
          {qrToken && idCardUnlocked && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46]">
              <span>
                {lang === 'bn' ? 'পাবলিক যাচাইকরণ লিংক সক্রিয় রয়েছে।' : 'Live public verification link is active.'}
              </span>
              <Link
                to={`/verify/${qrToken}`}
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                <span>{lang === 'bn' ? 'লাইভ ভেরিফিকেশন পেজ দেখুন' : 'Open Live Verification Page'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
          <IdCardGenerator
            memberType={memberType}
            member={profile}
            organization={data.organization}
            qrToken={qrToken}
            locked={!idCardUnlocked}
          />
        </div>
      )}

      {/* TAB 5: PROFILE */}
      {tab === 'profile' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 max-w-2xl space-y-4">
          <h2 className="text-base font-bold text-[#0F172A]">
            {lang === 'bn' ? 'ব্যক্তিগত প্রোফাইল হালনাগাদ' : 'Update Contact Profile'}
          </h2>
          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {lang === 'bn' ? 'পূর্ণ নাম (বাংলা)' : 'Full Name (Bangla)'}
              </label>
              <input
                value={editFullNameBn}
                onChange={(e) => setEditFullNameBn(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {lang === 'bn' ? 'মোবাইল নম্বর' : 'Mobile Number'}
              </label>
              <input
                required
                value={editMobile}
                onChange={(e) => setEditMobile(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {lang === 'bn' ? 'ঠিকানা' : 'Address'}
              </label>
              <input
                required
                value={editAddress}
                onChange={(e) => setEditAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
              />
            </div>
            <button
              type="submit"
              disabled={profileBusy}
              style={{ backgroundColor: 'var(--org-primary, #0F172A)' }}
              className="px-5 py-2.5 text-sm font-semibold text-white rounded-md hover:opacity-90 cursor-pointer"
            >
              {profileBusy
                ? lang === 'bn'
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'Saving...'
                : lang === 'bn'
                ? 'তথ্য সংরক্ষণ করুন'
                : 'Save Changes'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
