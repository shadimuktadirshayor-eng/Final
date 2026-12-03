import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CalendarCheck,
  CalendarPlus,
  Download,
  Eye,
  LayoutDashboard,
  Loader2,
  Search,
  Settings,
  Shield,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { apiFetch, downloadAuthenticatedFile } from '../lib/api';
import { StatusBadge } from '../components/StatusBadge';
import { MemberDrawerModal } from '../components/admin/MemberDrawerModal';
import {
  AttendancePanel,
  DepartmentsPanel,
  LeavePanel,
  SettingsPanel,
  UsersAndAuditPanel,
} from '../components/admin/AdminOperationsPanels';
import { ROLE_LABELS } from '../i18n/translations';

export const AdminDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { lang } = useLang();
  const [tab, setTab] = useState<
    'overview' | 'directory' | 'attendance' | 'leave' | 'departments' | 'users' | 'settings'
  >('overview');

  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);

  const [typeFilter, setTypeFilter] = useState<'ALL' | 'STAFF' | 'REPORTER'>('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [inspectedMember, setInspectedMember] = useState<{
    type: 'STAFF' | 'REPORTER';
    id: number;
  } | null>(null);

  const hasPerm = (perm: string) =>
    user?.role === 'SUPER_ADMIN' || Boolean(user?.permissions?.includes(perm));

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        type: typeFilter,
        status: statusFilter,
        departmentId: deptFilter,
        q: searchQuery,
      });
      const [ov, mem, depts] = await Promise.all([
        apiFetch<any>('/api/admin/overview'),
        apiFetch<{ members: any[] }>(`/api/admin/members?${params.toString()}`),
        apiFetch<{ departments: any[] }>('/api/admin/departments'),
      ]);
      setOverview(ov);
      setMembers(mem.members || []);
      setDepartments(depts.departments || []);
    } finally {
      setLoading(false);
    }
  }, [typeFilter, statusFilter, deptFilter, searchQuery]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stats = overview?.stats || {};

  const navTabs = [
    { id: 'overview', label: lang === 'bn' ? 'সারসংক্ষেপ' : 'Overview', icon: LayoutDashboard, show: true },
    { id: 'directory', label: lang === 'bn' ? 'স্টাফ ও রিপোর্টার' : 'Staff & Reporters', icon: Users, show: true },
    { id: 'attendance', label: lang === 'bn' ? 'উপস্থিতি ডেস্ক' : 'Attendance', icon: CalendarCheck, show: hasPerm('manage_attendance') },
    { id: 'leave', label: lang === 'bn' ? 'ছুটি অনুমোদন' : 'Leave Desk', icon: CalendarPlus, show: hasPerm('manage_leave') },
    { id: 'departments', label: lang === 'bn' ? 'বিভাগ ও পদবি' : 'Departments', icon: Building2, show: hasPerm('manage_departments') },
    { id: 'users', label: lang === 'bn' ? 'ব্যবহারকারী ও অডিট' : 'Users & Audit', icon: Shield, show: ['SUPER_ADMIN', 'ADMIN'].includes(user?.role || '') && hasPerm('manage_users') },
    { id: 'settings', label: lang === 'bn' ? 'ব্র্যান্ডিং ও সেটিংস' : 'Org Settings', icon: Settings, show: ['SUPER_ADMIN', 'ADMIN'].includes(user?.role || '') && hasPerm('manage_settings') },
  ] as const;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
            {lang === 'bn' ? 'প্রশাসনিক ও এইচআর ওয়ার্কস্পেস' : 'Administrative & HR Control Center'}
          </span>
          <h1 className="text-2xl font-bold text-[#0F172A] mt-0.5">{user?.fullName}</h1>
        </div>
        <div className="text-xs font-semibold px-3 py-1.5 rounded-md bg-[#F1F5F9] text-[#0F172A]">
          {user?.role ? (lang === 'bn' ? ROLE_LABELS[user.role]?.bn : ROLE_LABELS[user.role]?.en) || user.role : ''}
        </div>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3">
        {navTabs
          .filter((tItem) => tItem.show)
          .map((tItem) => {
            const Icon = tItem.icon;
            const active = tab === tItem.id;
            return (
              <button
                key={tItem.id}
                type="button"
                onClick={() => setTab(tItem.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-md cursor-pointer ${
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

      {loading && !overview ? (
        <div className="py-16 text-center">
          <Loader2 className="w-7 h-7 animate-spin text-[#0F766E] mx-auto" />
        </div>
      ) : null}

      {/* TAB: OVERVIEW */}
      {tab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
              <div className="text-xs text-[#64748B]">{lang === 'bn' ? 'মোট নিবন্ধিত' : 'Total Members'}</div>
              <div className="font-mono-num text-2xl font-bold text-[#0F172A] mt-1">{stats.totalEmployees || 0}</div>
              <div className="text-xs text-[#64748B] mt-1">Staff {stats.totalStaff || 0} · Rep {stats.totalReporters || 0}</div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
              <div className="text-xs text-[#64748B]">{lang === 'bn' ? 'সক্রিয় সদস্য' : 'Active Verified'}</div>
              <div className="font-mono-num text-2xl font-bold text-[#059669] mt-1">{stats.activeEmployees || 0}</div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
              <div className="text-xs text-[#64748B]">{lang === 'bn' ? 'অপেক্ষমাণ আবেদন' : 'Pending Approvals'}</div>
              <div className="font-mono-num text-2xl font-bold text-[#B45309] mt-1">{stats.pendingApplications || 0}</div>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
              <div className="text-xs text-[#64748B]">{lang === 'bn' ? 'আজ উপস্থিত / ছুটি' : 'Present / Leave Today'}</div>
              <div className="font-mono-num text-2xl font-bold text-[#0F766E] mt-1">
                {stats.presentToday || 0} / {stats.pendingLeaveRequests || 0}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#0F172A]">Department Breakdown</h2>
              <div className="space-y-2 text-xs">
                {(overview.departmentBreakdown || []).map((d: any) => (
                  <div key={d.id} className="flex items-center justify-between p-2.5 bg-[#F8FAFC] rounded border border-[#E2E8F0]">
                    <span><strong>{d.code}</strong> · {d.nameEn}</span>
                    <span className="font-mono-num font-semibold">{d.active} active / {d.total} total</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#0F172A]">District Coverage</h2>
              <div className="space-y-2 text-xs max-h-64 overflow-y-auto">
                {(overview.districtBreakdown || []).map((d: any) => (
                  <div key={d.district} className="flex items-center justify-between p-2.5 bg-[#F8FAFC] rounded border border-[#E2E8F0]">
                    <span className="font-semibold">{d.district}</span>
                    <span className="font-mono-num">{d.active} active / {d.total} total</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: DIRECTORY */}
      {tab === 'directory' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as any)} className="px-3 py-2 border border-[#CBD5E1] rounded bg-white">
                <option value="ALL">All Staff & Reporters</option>
                <option value="STAFF">Staff Only</option>
                <option value="REPORTER">Reporters Only</option>
              </select>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 border border-[#CBD5E1] rounded bg-white">
                <option value="ALL">All Statuses</option>
                <option value="PENDING_APPROVAL">Pending Approval</option>
                <option value="ACTIVE">Active</option>
                <option value="TEMPORARILY_SUSPENDED">Temporarily Suspended</option>
                <option value="SUSPENDED">Permanently Suspended</option>
                <option value="EXPIRED">Expired</option>
                <option value="REJECTED">Rejected</option>
              </select>
              <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="px-3 py-2 border border-[#CBD5E1] rounded bg-white">
                <option value="ALL">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.nameEn}</option>
                ))}
              </select>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, ID, email..."
                  className="pl-8 pr-3 py-2 border border-[#CBD5E1] rounded w-52"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                downloadAuthenticatedFile(`/api/admin/members/export?type=${typeFilter}`, `srms-${typeFilter.toLowerCase()}.csv`)
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#0F172A] text-white rounded-md cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <tr>
                  <th className="py-2.5 px-3">ID / App No</th>
                  <th className="py-2.5 px-3">Name</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Department & Title</th>
                  <th className="py-2.5 px-3">Area</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {members.map((m) => (
                  <tr key={`${m.memberType}-${m.id}`} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-3 font-mono-num font-semibold">
                      {m.memberIdCode || m.applicationNumber}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-[#0F172A]">{m.fullName}</div>
                      <div className="text-[#64748B]">{m.email}</div>
                    </td>
                    <td className="py-2.5 px-3 font-semibold">{m.memberType}</td>
                    <td className="py-2.5 px-3">
                      <div>{m.assignedDesignation || m.requestedDesignation}</div>
                      <div className="text-[#64748B]">{m.departmentNameEn || '—'}</div>
                    </td>
                    <td className="py-2.5 px-3">{m.district}</td>
                    <td className="py-2.5 px-3"><StatusBadge status={m.status} /></td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => setInspectedMember({ type: m.memberType, id: m.id })}
                        className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold text-white bg-[#0F766E] rounded hover:opacity-90 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'attendance' && <AttendancePanel members={members} />}
      {tab === 'leave' && <LeavePanel />}
      {tab === 'departments' && <DepartmentsPanel onChanged={loadData} />}
      {tab === 'users' && <UsersAndAuditPanel />}
      {tab === 'settings' && <SettingsPanel />}

      {inspectedMember && (
        <MemberDrawerModal
          memberType={inspectedMember.type}
          memberId={inspectedMember.id}
          departments={departments}
          onClose={() => setInspectedMember(null)}
          onUpdated={loadData}
        />
      )}
    </div>
  );
};
