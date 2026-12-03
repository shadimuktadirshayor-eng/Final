import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, fetchAuthenticatedBlob } from '../../lib/api';
import { useLang } from '../../context/LangContext';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../StatusBadge';
import { IdCardGenerator } from '../IdCardGenerator';
import { DISTRICTS_BD } from '../../i18n/translations';

interface Props {
  memberType: 'STAFF' | 'REPORTER';
  memberId: number;
  departments: Array<{ id: number; nameEn: string; nameBn: string }>;
  onClose: () => void;
  onUpdated: () => Promise<void> | void;
}

export const MemberDrawerModal: React.FC<Props> = ({
  memberType,
  memberId,
  departments,
  onClose,
  onUpdated,
}) => {
  const { lang } = useLang();
  const { organization } = useAuth();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [assignedDesignation, setAssignedDesignation] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [district, setDistrict] = useState('');
  const [upazila, setUpazila] = useState('');
  const [validityEnd, setValidityEnd] = useState('');
  const [privateNotes, setPrivateNotes] = useState('');
  const [annualQuota, setAnnualQuota] = useState(14);
  const [sickQuota, setSickQuota] = useState(10);
  const [casualQuota, setCasualQuota] = useState(10);

  const [rejectReason, setRejectReason] = useState('');
  const [statusTarget, setStatusTarget] = useState('ACTIVE');
  const [suspEndDate, setSuspEndDate] = useState('');
  const [suspReasonEn, setSuspReasonEn] = useState('');
  const [suspReasonBn, setSuspReasonBn] = useState('');
  const [showPublicly, setShowPublicly] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<any>(`/api/admin/members/${memberType}/${memberId}`);
      setDetail(res);
      const m = res.member;
      setAssignedDesignation(m.assignedDesignation || m.requestedDesignation || '');
      setDepartmentId(m.departmentId ? String(m.departmentId) : '');
      setDistrict(m.district || '');
      setUpazila(m.upazila || '');
      setValidityEnd(
        m.validityEnd
          ? new Date(m.validityEnd).toISOString().slice(0, 10)
          : new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10)
      );
      setPrivateNotes(m.privateAdminNotes || '');
      setAnnualQuota(m.leaveBalanceAnnual ?? 14);
      setSickQuota(m.leaveBalanceSick ?? 10);
      setCasualQuota(m.leaveBalanceCasual ?? 10);
      setStatusTarget(m.status || 'ACTIVE');
    } catch (err: any) {
      setError(err?.message || 'Failed to load member details.');
    } finally {
      setLoading(false);
    }
  }, [memberType, memberId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleOpenPrivateDoc = async (url: string, name: string) => {
    try {
      const blob = await fetchAuthenticatedBlob(url);
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = name || 'document';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
    } catch (err: any) {
      setError(err?.message || 'Unable to download protected document.');
    }
  };

  const handleApprove = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/members/${memberType}/${memberId}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          assignedDesignation,
          departmentId: departmentId ? Number(departmentId) : null,
          district,
          upazila,
          validityEnd: new Date(`${validityEnd}T23:59:59Z`).toISOString(),
          privateAdminNotes: privateNotes,
        }),
      });
      setNotice(lang === 'bn' ? 'আবেদন অনুমোদিত ও আইডি ইস্যু করা হয়েছে।' : 'Approved and official ID issued.');
      await Promise.all([loadDetail(), onUpdated()]);
    } catch (err: any) {
      setError(err?.message || 'Approval failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) {
      setError(lang === 'bn' ? 'বাতিলের কারণ উল্লেখ করুন।' : 'Rejection reason required.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/members/${memberType}/${memberId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: rejectReason, privateAdminNotes: privateNotes }),
      });
      setNotice(lang === 'bn' ? 'আবেদন বাতিল করা হয়েছে।' : 'Application rejected.');
      await Promise.all([loadDetail(), onUpdated()]);
    } catch (err: any) {
      setError(err?.message || 'Rejection failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/members/${memberType}/${memberId}/status`, {
        method: 'POST',
        body: JSON.stringify({
          status: statusTarget,
          suspensionEndDate:
            statusTarget === 'TEMPORARILY_SUSPENDED' && suspEndDate
              ? new Date(`${suspEndDate}T23:59:59Z`).toISOString()
              : null,
          reasonEn: suspReasonEn,
          reasonBn: suspReasonBn || suspReasonEn,
          showSuspensionPublicly: showPublicly,
          privateAdminNotes: privateNotes,
        }),
      });
      setNotice(lang === 'bn' ? 'সদস্যের স্ট্যাটাস আপডেট করা হয়েছে।' : 'Status updated.');
      await Promise.all([loadDetail(), onUpdated()]);
    } catch (err: any) {
      setError(err?.message || 'Status update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEditSave = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/members/${memberType}/${memberId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          assignedDesignation,
          departmentId: departmentId ? Number(departmentId) : null,
          district,
          upazila,
          validityEnd: validityEnd ? new Date(`${validityEnd}T23:59:59Z`).toISOString() : undefined,
          leaveBalanceAnnual: Number(annualQuota),
          leaveBalanceSick: Number(sickQuota),
          leaveBalanceCasual: Number(casualQuota),
          privateAdminNotes: privateNotes,
        }),
      });
      setNotice(lang === 'bn' ? 'প্রোফাইল ও ছুটির ব্যালেন্স সংরক্ষিত হয়েছে।' : 'Profile & leave balances saved.');
      await Promise.all([loadDetail(), onUpdated()]);
    } catch (err: any) {
      setError(err?.message || 'Profile update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateQr = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/members/${memberType}/${memberId}/regenerate-qr`, { method: 'POST' });
      setNotice(lang === 'bn' ? 'নতুন কিউআর কোড তৈরি ও পূর্বেরটি বাতিল করা হয়েছে।' : 'Fresh QR issued & old revoked.');
      await Promise.all([loadDetail(), onUpdated()]);
    } catch (err: any) {
      setError(err?.message || 'QR regeneration failed.');
    } finally {
      setBusy(false);
    }
  };

  const m = detail?.member;

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-4xl bg-white h-full overflow-y-auto shadow-2xl border-l border-[#E2E8F0] p-6 space-y-6">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
          <div>
            <span className="text-xs font-bold uppercase text-[#0F766E]">{memberType} RECORD</span>
            <h2 className="text-xl font-bold text-[#0F172A]">{m?.fullName || 'Loading...'}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md border border-[#CBD5E1] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading ? (
          <div className="py-16 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-[#0F766E] mx-auto" />
          </div>
        ) : !m ? (
          <p className="text-sm text-[#991B1B]">{error || 'Record not found.'}</p>
        ) : (
          <div className="space-y-6">
            {error && (
              <div className="p-3 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {notice && (
              <div className="p-3 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{notice}</span>
              </div>
            )}

            {/* Top Info */}
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-[#64748B]">Official ID / App No</div>
                <div className="font-mono-num font-bold text-sm text-[#0F172A]">
                  {m.memberIdCode || m.applicationNumber}
                </div>
              </div>
              <div className="flex items-center sm:justify-end">
                <StatusBadge status={m.status} large />
              </div>
              <div><strong>Email:</strong> {m.email}</div>
              <div><strong>Mobile:</strong> {m.mobile}</div>
              <div><strong>Private NID:</strong> <span className="font-mono-num">{m.nidNumber || 'Not provided'}</span></div>
              <div><strong>Joining Date:</strong> {m.joiningDate || '—'}</div>
              <div className="sm:col-span-2"><strong>Experience:</strong> {m.previousExperience}</div>
              <div className="sm:col-span-2 flex flex-wrap gap-2 pt-1">
                {(m.supportingDocs || []).map((doc: any, i: number) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleOpenPrivateDoc(doc.url, doc.name)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-[#CBD5E1] rounded text-xs font-medium hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#0F766E]" />
                    <span>{doc.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Edit & Approve Controls */}
            <div className="border border-[#E2E8F0] rounded-lg p-5 space-y-4">
              <h3 className="text-sm font-bold text-[#0F172A]">
                {lang === 'bn' ? 'পদবি, বিভাগ, ছুটির কোটা ও অনুমোদন' : 'Assignment, Leave Quotas & Approval'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Department</label>
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[#CBD5E1] rounded bg-white"
                  >
                    <option value="">None</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Assigned Designation</label>
                  <input
                    value={assignedDesignation}
                    onChange={(e) => setAssignedDesignation(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[#CBD5E1] rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">ID Validity End</label>
                  <input
                    type="date"
                    value={validityEnd}
                    onChange={(e) => setValidityEnd(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[#CBD5E1] rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">District</label>
                  <select
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[#CBD5E1] rounded bg-white"
                  >
                    {DISTRICTS_BD.map((dist) => (
                      <option key={dist} value={dist}>{dist}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Upazila / Area</label>
                  <input
                    value={upazila}
                    onChange={(e) => setUpazila(e.target.value)}
                    className="w-full px-2.5 py-2 border border-[#CBD5E1] rounded"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block font-semibold mb-1">Annual</label>
                    <input type="number" value={annualQuota} onChange={(e) => setAnnualQuota(Number(e.target.value))} className="w-full px-2 py-2 border border-[#CBD5E1] rounded" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Sick</label>
                    <input type="number" value={sickQuota} onChange={(e) => setSickQuota(Number(e.target.value))} className="w-full px-2 py-2 border border-[#CBD5E1] rounded" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Casual</label>
                    <input type="number" value={casualQuota} onChange={(e) => setCasualQuota(Number(e.target.value))} className="w-full px-2 py-2 border border-[#CBD5E1] rounded" />
                  </div>
                </div>
              </div>

              <textarea
                rows={2}
                value={privateNotes}
                onChange={(e) => setPrivateNotes(e.target.value)}
                placeholder="Private admin notes (never visible on public QR)"
                className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded"
              />

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleApprove}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#059669] rounded-md hover:opacity-90 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'অনুমোদন ও আইডি ইস্যু' : 'Approve & Issue ID'}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleEditSave}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-md hover:opacity-90 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'পরিবর্তন সংরক্ষণ' : 'Save Edits'}</span>
                </button>
                {detail.activeToken && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRegenerateQr}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F172A] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'নতুন কিউআর জারি' : 'Regenerate QR'}</span>
                  </button>
                )}
              </div>

              {m.status === 'PENDING_APPROVAL' && (
                <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap gap-2">
                  <input
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Rejection reason..."
                    className="flex-1 min-w-[200px] px-3 py-2 text-xs border border-[#CBD5E1] rounded"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleReject}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#B91C1C] rounded-md cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'আবেদন বাতিল' : 'Reject'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Suspension & Status Transition */}
            <form onSubmit={handleStatusChange} className="border border-[#E2E8F0] rounded-lg p-5 space-y-3 text-xs">
              <div className="flex items-center gap-2 font-bold text-sm text-[#0F172A]">
                <Ban className="w-4 h-4 text-[#B45309]" />
                <span>{lang === 'bn' ? 'স্ট্যাটাস ও স্থগিতাদেশ ব্যবস্থাপনা' : 'Status & Suspension Transition'}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={statusTarget}
                  onChange={(e) => setStatusTarget(e.target.value)}
                  className="px-3 py-2 border border-[#CBD5E1] rounded bg-white"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="TEMPORARILY_SUSPENDED">TEMPORARILY_SUSPENDED</option>
                  <option value="SUSPENDED">SUSPENDED (Permanent)</option>
                  <option value="EXPIRED">EXPIRED</option>
                </select>
                {statusTarget === 'TEMPORARILY_SUSPENDED' && (
                  <input
                    type="date"
                    required
                    value={suspEndDate}
                    onChange={(e) => setSuspEndDate(e.target.value)}
                    className="px-3 py-2 border border-[#CBD5E1] rounded"
                  />
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  value={suspReasonEn}
                  onChange={(e) => setSuspReasonEn(e.target.value)}
                  placeholder="Reason (English)"
                  className="px-3 py-2 border border-[#CBD5E1] rounded"
                />
                <input
                  value={suspReasonBn}
                  onChange={(e) => setSuspReasonBn(e.target.value)}
                  placeholder="কারণ (বাংলায়)"
                  className="px-3 py-2 border border-[#CBD5E1] rounded"
                />
              </div>
              <label className="flex items-center gap-2 text-[#334155]">
                <input
                  type="checkbox"
                  checked={showPublicly}
                  onChange={(e) => setShowPublicly(e.target.checked)}
                />
                <span>Show reason publicly on QR verification page</span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#B45309] rounded-md cursor-pointer"
              >
                {lang === 'bn' ? 'স্ট্যাটাস কার্যকর করুন' : 'Apply Status Change'}
              </button>
            </form>

            {/* CR-80 ID Card Preview */}
            <div className="border border-[#E2E8F0] rounded-lg p-5 space-y-3">
              {detail.activeToken && (
                <Link
                  to={`/verify/${detail.activeToken}`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
                >
                  <span>Open Live QR Verification Page</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              )}
              <IdCardGenerator
                memberType={memberType}
                member={m}
                organization={organization}
                qrToken={detail.activeToken || null}
                locked={m.status !== 'ACTIVE'}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
