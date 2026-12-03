import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, KeyRound, Plus, Shield, Trash2, Upload } from 'lucide-react';
import { apiFetch, downloadAuthenticatedFile, fetchAuthenticatedBlob } from '../../lib/api';
import { useLang } from '../../context/LangContext';
import { useAuth } from '../../context/AuthContext';
import { AttendanceStatusBadge, LeaveStatusBadge } from '../StatusBadge';
import { compressImageIfNeeded } from '../../lib/imageCompress';

export const AttendancePanel: React.FC<{ members: any[] }> = ({ members }) => {
  const { lang } = useLang();
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [dateFilter, setDateFilter] = useState('');
  const [records, setRecords] = useState<any[]>([]);
  const [audits, setAudits] = useState<any[]>([]);
  const [targetUserId, setTargetUserId] = useState('');
  const [corrDate, setCorrDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [corrStatus, setCorrStatus] = useState('PRESENT');
  const [corrReason, setCorrReason] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const qs = dateFilter ? `date=${encodeURIComponent(dateFilter)}` : `month=${encodeURIComponent(month)}`;
    const res = await apiFetch<{ records: any[]; audits: any[] }>(`/api/admin/attendance?${qs}`);
    setRecords(res.records || []);
    setAudits(res.audits || []);
    if (!targetUserId && members.length > 0) setTargetUserId(String(members[0].userId));
  }, [month, dateFilter, members]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCorrect = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    await apiFetch('/api/admin/attendance/correct', {
      method: 'POST',
      body: JSON.stringify({
        userId: Number(targetUserId),
        workDate: corrDate,
        status: corrStatus,
        reason: corrReason,
      }),
    });
    setCorrReason('');
    setMsg(lang === 'bn' ? 'উপস্থিতি সংশোধন ও অডিট লগে সংরক্ষিত হয়েছে।' : 'Attendance corrected and audited.');
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#0F172A]">
            {lang === 'bn' ? 'ম্যানুয়াল উপস্থিতি সংশোধন (অডিট ট্রেইলসহ)' : 'Manual Attendance Correction'}
          </h2>
          <button
            type="button"
            onClick={() =>
              downloadAuthenticatedFile(`/api/admin/attendance/export?month=${month}`, `attendance-${month}.csv`)
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#0F172A] text-white rounded-md cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV Export ({month})</span>
          </button>
        </div>

        {msg && <div className="p-2.5 text-xs bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] rounded">{msg}</div>}

        <form onSubmit={handleCorrect} className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
          <select
            value={targetUserId}
            onChange={(e) => setTargetUserId(e.target.value)}
            className="px-3 py-2 border border-[#CBD5E1] rounded bg-white"
          >
            {members.map((m) => (
              <option key={`${m.memberType}-${m.id}`} value={m.userId}>
                {m.fullName} ({m.memberIdCode || m.applicationNumber})
              </option>
            ))}
          </select>
          <input type="date" value={corrDate} onChange={(e) => setCorrDate(e.target.value)} className="px-3 py-2 border border-[#CBD5E1] rounded" />
          <select value={corrStatus} onChange={(e) => setCorrStatus(e.target.value)} className="px-3 py-2 border border-[#CBD5E1] rounded bg-white">
            <option value="PRESENT">PRESENT</option>
            <option value="LATE">LATE</option>
            <option value="HALF_DAY">HALF_DAY</option>
            <option value="ON_LEAVE">ON_LEAVE</option>
            <option value="ABSENT">ABSENT</option>
          </select>
          <input required value={corrReason} onChange={(e) => setCorrReason(e.target.value)} placeholder="Correction reason..." className="px-3 py-2 border border-[#CBD5E1] rounded" />
          <button type="submit" style={{ backgroundColor: 'var(--org-accent, #0F766E)' }} className="px-4 py-2 font-semibold text-white rounded cursor-pointer">
            Apply Correction
          </button>
        </form>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-[#0F172A]">Attendance Records ({records.length})</h3>
          <div className="flex gap-2 text-xs">
            <input type="month" value={month} onChange={(e) => { setDateFilter(''); setMonth(e.target.value); }} className="px-2.5 py-1.5 border border-[#CBD5E1] rounded" />
            <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="px-2.5 py-1.5 border border-[#CBD5E1] rounded" />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
              <tr>
                <th className="py-2 px-3">Date</th>
                <th className="py-2 px-3">Employee</th>
                <th className="py-2 px-3">Type</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3">Check In</th>
                <th className="py-2 px-3">Check Out</th>
                <th className="py-2 px-3">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {records.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 px-3 font-mono-num">{r.workDate}</td>
                  <td className="py-2 px-3 font-semibold">{r.fullName}</td>
                  <td className="py-2 px-3">{r.memberType}</td>
                  <td className="py-2 px-3"><AttendanceStatusBadge status={r.status} /></td>
                  <td className="py-2 px-3 font-mono-num">{r.checkInAt ? new Date(r.checkInAt).toLocaleTimeString() : '—'}</td>
                  <td className="py-2 px-3 font-mono-num">{r.checkOutAt ? new Date(r.checkOutAt).toLocaleTimeString() : '—'}</td>
                  <td className="py-2 px-3 text-[#64748B]">{r.correctionReason || r.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {audits.length > 0 && (
          <div className="pt-4 border-t border-[#E2E8F0] space-y-1.5 text-xs">
            <div className="font-bold text-[#0F172A]">Recent Attendance Audit Trail</div>
            {audits.slice(0, 6).map((a) => (
              <div key={a.id} className="text-[#475569]">
                <strong>{a.actorName}</strong> changed #{a.targetUserId} ({a.previousStatus || 'NEW'} → {a.newStatus}): {a.reason}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const LeavePanel: React.FC = () => {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [leaves, setLeaves] = useState<any[]>([]);
  const [commentById, setCommentById] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    const res = await apiFetch<{ leaveApplications: any[] }>(`/api/admin/leave?status=${statusFilter}`);
    setLeaves(res.leaveApplications || []);
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDecision = async (id: number, decision: 'APPROVED' | 'REJECTED') => {
    await apiFetch(`/api/admin/leave/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ status: decision, adminComment: commentById[id] || (decision === 'APPROVED' ? 'Approved' : 'Declined') }),
    });
    await load();
  };

  const openLeaveDoc = async (url: string, name: string) => {
    const blob = await fetchAuthenticatedBlob(url);
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u;
    a.download = name || 'leave-doc';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-[#0F172A]">Leave Approval Desk</h2>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded bg-white">
          <option value="ALL">All Requests</option>
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>
      <div className="space-y-3">
        {leaves.map((lv) => (
          <div key={lv.id} className="p-4 border border-[#E2E8F0] rounded-lg space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold text-sm text-[#0F172A]">{lv.fullName}</span>{' '}
                <span className="font-mono-num text-[#64748B]">({lv.memberIdCode || lv.memberType})</span>
              </div>
              <LeaveStatusBadge status={lv.status} />
            </div>
            <div>
              <strong>{lv.leaveType}</strong> · <span className="font-mono-num">{lv.startDate} → {lv.endDate}</span> ({lv.totalDays} day(s))
            </div>
            <p className="text-[#475569]">{lv.reason}</p>
            {lv.supportingDocUrl && (
              <button type="button" onClick={() => openLeaveDoc(lv.supportingDocUrl, lv.supportingDocName)} className="text-[#0F766E] underline cursor-pointer">
                Download Attachment ({lv.supportingDocName || 'Doc'})
              </button>
            )}
            {lv.status === 'PENDING' && (
              <div className="flex flex-wrap gap-2 pt-1">
                <input
                  value={commentById[lv.id] || ''}
                  onChange={(e) => setCommentById((p) => ({ ...p, [lv.id]: e.target.value }))}
                  placeholder="Admin review comment..."
                  className="flex-1 min-w-[200px] px-3 py-1.5 border border-[#CBD5E1] rounded"
                />
                <button type="button" onClick={() => handleDecision(lv.id, 'APPROVED')} className="px-3 py-1.5 bg-[#059669] text-white font-semibold rounded cursor-pointer">
                  Approve
                </button>
                <button type="button" onClick={() => handleDecision(lv.id, 'REJECTED')} className="px-3 py-1.5 bg-[#B91C1C] text-white font-semibold rounded cursor-pointer">
                  Reject
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export const DepartmentsPanel: React.FC<{ onChanged: () => void }> = ({ onChanged }) => {
  const [depts, setDepts] = useState<any[]>([]);
  const [desigs, setDesigs] = useState<any[]>([]);
  const [code, setCode] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [desigEn, setDesigEn] = useState('');
  const [desigBn, setDesigBn] = useState('');
  const [category, setCategory] = useState('STAFF');

  const load = useCallback(async () => {
    const res = await apiFetch<{ departments: any[]; designations: any[] }>('/api/admin/departments');
    setDepts(res.departments || []);
    setDesigs(res.designations || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addDept = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/departments', { method: 'POST', body: JSON.stringify({ code, nameEn, nameBn }) });
    setCode(''); setNameEn(''); setNameBn('');
    await load();
    onChanged();
  };

  const addDesig = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/designations', { method: 'POST', body: JSON.stringify({ nameEn: desigEn, nameBn: desigBn, category }) });
    setDesigEn(''); setDesigBn('');
    await load();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
        <h2 className="text-base font-bold text-[#0F172A]">Departments</h2>
        <form onSubmit={addDept} className="grid grid-cols-3 gap-2 text-xs">
          <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code (OPS)" className="px-2.5 py-2 border border-[#CBD5E1] rounded" />
          <input required value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="English Name" className="px-2.5 py-2 border border-[#CBD5E1] rounded" />
          <input required value={nameBn} onChange={(e) => setNameBn(e.target.value)} placeholder="বাংলা নাম" className="px-2.5 py-2 border border-[#CBD5E1] rounded" />
          <button type="submit" className="col-span-3 py-2 bg-[#0F172A] text-white font-semibold rounded inline-flex items-center justify-center gap-1 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Add Department
          </button>
        </form>
        <div className="space-y-2 text-xs">
          {depts.map((d) => (
            <div key={d.id} className="flex items-center justify-between p-2.5 border border-[#E2E8F0] rounded">
              <span><strong>{d.code}</strong> · {d.nameEn} ({d.nameBn})</span>
              <button type="button" onClick={async () => { await apiFetch(`/api/admin/departments/${d.id}`, { method: 'DELETE' }); load(); }} className="text-[#B91C1C] cursor-pointer">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
        <h2 className="text-base font-bold text-[#0F172A]">Designations</h2>
        <form onSubmit={addDesig} className="grid grid-cols-3 gap-2 text-xs">
          <input required value={desigEn} onChange={(e) => setDesigEn(e.target.value)} placeholder="English Title" className="px-2.5 py-2 border border-[#CBD5E1] rounded" />
          <input required value={desigBn} onChange={(e) => setDesigBn(e.target.value)} placeholder="বাংলা পদবি" className="px-2.5 py-2 border border-[#CBD5E1] rounded" />
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-2.5 py-2 border border-[#CBD5E1] rounded bg-white">
            <option value="STAFF">STAFF</option>
            <option value="REPORTER">REPORTER</option>
            <option value="BOTH">BOTH</option>
          </select>
          <button type="submit" className="col-span-3 py-2 bg-[#0F766E] text-white font-semibold rounded inline-flex items-center justify-center gap-1 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Add Designation
          </button>
        </form>
        <div className="space-y-2 text-xs max-h-80 overflow-y-auto">
          {desigs.map((d) => (
            <div key={d.id} className="flex items-center justify-between p-2.5 border border-[#E2E8F0] rounded">
              <span><strong>{d.nameEn}</strong> ({d.category})</span>
              <button type="button" onClick={async () => { await apiFetch(`/api/admin/designations/${d.id}`, { method: 'DELETE' }); load(); }} className="text-[#B91C1C] cursor-pointer">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const UsersAndAuditPanel: React.FC = () => {
  const [users, setUsers] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('HR_MANAGER');
  const [recoveryResult, setRecoveryResult] = useState<{ email: string; recoveryCode: string } | null>(null);

  const load = useCallback(async () => {
    const [uRes, lRes] = await Promise.all([
      apiFetch<{ users: any[] }>('/api/admin/users'),
      apiFetch<{ logs: any[] }>('/api/admin/audit-logs').catch(() => ({ logs: [] })),
    ]);
    setUsers(uRes.users || []);
    setLogs(lRes.logs || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/users', { method: 'POST', body: JSON.stringify({ email, fullName, password, role }) });
    setEmail(''); setFullName(''); setPassword('');
    await load();
  };

  const issueRecovery = async (id: number) => {
    const res = await apiFetch<{ email: string; recoveryCode: string }>(`/api/admin/users/${id}/reset-token`, { method: 'POST' });
    setRecoveryResult(res);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 font-bold text-base text-[#0F172A]">
          <Shield className="w-4 h-4 text-[#0F766E]" />
          <span>RBAC Administrators & HR Managers</span>
        </div>

        {recoveryResult && (
          <div className="p-3 bg-[#FFFBEB] border border-[#FDE68A] text-xs rounded">
            One-time Recovery Code for <strong>{recoveryResult.email}</strong>:{' '}
            <code className="font-mono-num font-bold text-sm">{recoveryResult.recoveryCode}</code> (valid 30 min)
          </div>
        )}

        <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
          <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name" className="px-3 py-2 border border-[#CBD5E1] rounded" />
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="px-3 py-2 border border-[#CBD5E1] rounded" />
          <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (8+)" className="px-3 py-2 border border-[#CBD5E1] rounded" />
          <select value={role} onChange={(e) => setRole(e.target.value)} className="px-3 py-2 border border-[#CBD5E1] rounded bg-white">
            <option value="ADMIN">ADMIN</option>
            <option value="HR_MANAGER">HR_MANAGER</option>
            <option value="STAFF_MANAGER">STAFF_MANAGER</option>
          </select>
          <button type="submit" className="px-4 py-2 bg-[#0F172A] text-white font-semibold rounded cursor-pointer">Create User</button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
              <tr>
                <th className="py-2 px-3">User</th>
                <th className="py-2 px-3">Role</th>
                <th className="py-2 px-3">Active</th>
                <th className="py-2 px-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2 px-3"><strong>{u.fullName}</strong> · {u.email}</td>
                  <td className="py-2 px-3 font-mono-num">{u.role}</td>
                  <td className="py-2 px-3">{u.isActive ? 'Yes' : 'Disabled'}</td>
                  <td className="py-2 px-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => issueRecovery(u.id)} className="inline-flex items-center gap-1 text-[#0F766E] hover:underline cursor-pointer">
                      <KeyRound className="w-3.5 h-3.5" /> Reset Code
                    </button>
                    {u.role !== 'SUPER_ADMIN' && (
                      <button
                        type="button"
                        onClick={async () => { await apiFetch(`/api/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: !u.isActive }) }); load(); }}
                        className="text-[#B45309] hover:underline cursor-pointer"
                      >
                        {u.isActive ? 'Disable' : 'Enable'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {logs.length > 0 && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-3">
          <h3 className="text-sm font-bold text-[#0F172A]">Immutable Security & Administrative Audit Logs</h3>
          <div className="max-h-72 overflow-y-auto space-y-1.5 text-xs">
            {logs.map((l) => (
              <div key={l.id} className="p-2 bg-[#F8FAFC] rounded border border-[#E2E8F0] flex flex-wrap justify-between gap-2">
                <span><strong>{l.action}</strong> by {l.actorName || 'System'} ({l.actorRole || 'SYSTEM'})</span>
                <span className="font-mono-num text-[#64748B]">{new Date(l.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const SettingsPanel: React.FC = () => {
  const { refreshOrganization } = useAuth();
  const [form, setForm] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch<{ settings: any }>('/api/admin/settings'),
      apiFetch<{ messages: any[] }>('/api/admin/contact-messages').catch(() => ({ messages: [] })),
    ]).then(([sRes, mRes]) => {
      setForm(sRes.settings);
      setMessages(mRes.messages || []);
    });
  }, []);

  const uploadBrandImage = async (field: 'logoUrl' | 'signatureImageUrl', file?: File) => {
    if (!file) return;
    const processed = await compressImageIfNeeded(file, 600, 0.85);
    const fd = new FormData();
    fd.append('visibility', 'PUBLIC');
    fd.append('file', processed);
    const res = await apiFetch<{ url: string }>('/api/media/upload', { method: 'POST', body: fd });
    setForm((p: any) => ({ ...p, [field]: res.url }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    await apiFetch('/api/admin/settings', { method: 'PATCH', body: JSON.stringify(form) });
    await refreshOrganization();
    setSaved(true);
  };

  if (!form) return null;

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0F172A]">Configurable Organization Identity & ID Branding</h2>
          {saved && (
            <span className="inline-flex items-center gap-1 text-[#065F46] font-semibold">
              <CheckCircle2 className="w-4 h-4" /> Saved
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="font-semibold block mb-1">Organization Name (EN)</label><input value={form.orgNameEn || ''} onChange={(e) => setForm({ ...form, orgNameEn: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded" /></div>
          <div><label className="font-semibold block mb-1">Organization Name (BN)</label><input value={form.orgNameBn || ''} onChange={(e) => setForm({ ...form, orgNameBn: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded" /></div>
          <div><label className="font-semibold block mb-1">Official Email</label><input value={form.officialEmail || ''} onChange={(e) => setForm({ ...form, officialEmail: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded" /></div>
          <div><label className="font-semibold block mb-1">Official Phone</label><input value={form.officialPhone || ''} onChange={(e) => setForm({ ...form, officialPhone: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded" /></div>
          <div><label className="font-semibold block mb-1">Signatory Name</label><input value={form.authorizedSignatoryName || ''} onChange={(e) => setForm({ ...form, authorizedSignatoryName: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded" /></div>
          <div><label className="font-semibold block mb-1">Signatory Title</label><input value={form.authorizedSignatoryTitle || ''} onChange={(e) => setForm({ ...form, authorizedSignatoryTitle: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded" /></div>
          <div>
            <label className="font-semibold block mb-1">ID Card Theme</label>
            <select value={form.idCardTheme || 'CORPORATE_TEAL'} onChange={(e) => setForm({ ...form, idCardTheme: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded bg-white">
              <option value="CORPORATE_TEAL">Corporate Teal</option>
              <option value="CLASSIC_NAVY">Classic Navy</option>
              <option value="EXECUTIVE_CHARCOAL">Executive Charcoal</option>
              <option value="MINIMAL_SLATE">Minimal Slate</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="font-semibold block mb-1">Primary Color</label><input type="color" value={form.primaryColor || '#0F172A'} onChange={(e) => setForm({ ...form, primaryColor: e.target.value })} className="w-full h-9 border border-[#CBD5E1] rounded" /></div>
            <div><label className="font-semibold block mb-1">Accent Color</label><input type="color" value={form.accentColor || '#0F766E'} onChange={(e) => setForm({ ...form, accentColor: e.target.value })} className="w-full h-9 border border-[#CBD5E1] rounded" /></div>
          </div>
          <div><label className="font-semibold block mb-1">Work Start Time (HH:MM)</label><input value={form.workStartTime || '09:30'} onChange={(e) => setForm({ ...form, workStartTime: e.target.value })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded font-mono-num" /></div>
          <div><label className="font-semibold block mb-1">Late Grace Minutes</label><input type="number" value={form.lateThresholdMinutes ?? 15} onChange={(e) => setForm({ ...form, lateThresholdMinutes: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#CBD5E1] rounded" /></div>
        </div>
        <div className="flex flex-wrap gap-4 pt-2">
          <label className="inline-flex items-center gap-2 px-3 py-2 border border-[#CBD5E1] rounded cursor-pointer bg-[#F8FAFC]">
            <Upload className="w-3.5 h-3.5" /> <span>Upload Org Logo</span>
            <input type="file" accept="image/*" className="hidden" onChange={(e) => uploadBrandImage('logoUrl', e.target.files?.[0])} />
          </label>
          <label className="inline-flex items-center gap-2 px-3 py-2 border border-[#CBD5E1] rounded cursor-pointer bg-[#F8FAFC]">
            <Upload className="w-3.5 h-3.5" /> <span>Upload Authorized Signature</span>
            <input type="file" accept="image/*" className="hidden" onChange={(e) => uploadBrandImage('signatureImageUrl', e.target.files?.[0])} />
          </label>
        </div>
        <button type="submit" style={{ backgroundColor: 'var(--org-accent, #0F766E)' }} className="px-5 py-2.5 text-sm font-semibold text-white rounded-md cursor-pointer">
          Save Branding & HR Settings
        </button>
      </form>

      {messages.length > 0 && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-2 text-xs">
          <h3 className="text-sm font-bold text-[#0F172A]">Contact Messages</h3>
          {messages.map((m) => (
            <div key={m.id} className="p-3 border border-[#E2E8F0] rounded bg-[#F8FAFC]">
              <strong>{m.subject}</strong> — {m.name} ({m.email})
              <p className="text-[#475569] mt-1">{m.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
