import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, BadgeCheck, CheckCircle2, FileText, Loader2, Upload, UserCheck } from 'lucide-react';
import { AuthUser, MemberProfile, useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { apiFetch } from '../lib/api';
import { compressImageIfNeeded } from '../lib/imageCompress';
import { DISTRICTS_BD, pickText, tDict } from '../i18n/translations';

interface DeptOption {
  id: number;
  code: string;
  nameEn: string;
  nameBn: string;
}

interface DesigOption {
  id: number;
  nameEn: string;
  nameBn: string;
  category: string;
}

interface UploadedFile {
  name: string;
  url: string;
  mimeType: string;
  size: number;
}

export const RegisterPage: React.FC<{ defaultType?: 'STAFF' | 'REPORTER' }> = ({
  defaultType = 'STAFF',
}) => {
  const { lang } = useLang();
  const { setSessionFromAuthResponse } = useAuth();
  const navigate = useNavigate();

  const [accountType, setAccountType] = useState<'STAFF' | 'REPORTER'>(defaultType);
  const [departments, setDepartments] = useState<DeptOption[]>([]);
  const [designations, setDesignations] = useState<DesigOption[]>([]);

  const [fullName, setFullName] = useState('');
  const [fullNameBn, setFullNameBn] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('Dhaka');
  const [upazila, setUpazila] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [requestedDesignation, setRequestedDesignation] = useState('');
  const [employmentType, setEmploymentType] = useState('FULL_TIME');
  const [joiningDate, setJoiningDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [previousExperience, setPreviousExperience] = useState('');
  const [nidNumber, setNidNumber] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');

  const [photoFile, setPhotoFile] = useState<UploadedFile | null>(null);
  const [supportingDocs, setSupportingDocs] = useState<UploadedFile[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedAppNo, setSubmittedAppNo] = useState<string | null>(null);

  useEffect(() => {
    setAccountType(defaultType);
  }, [defaultType]);

  useEffect(() => {
    apiFetch<{ departments: DeptOption[]; designations: DesigOption[] }>('/api/public/site-data')
      .then((res) => {
        setDepartments(res.departments || []);
        setDesignations(res.designations || []);
        if (!departmentId && res.departments?.length) {
          setDepartmentId(String(res.departments[0].id));
        }
      })
      .catch(() => {});
  }, []);

  const filteredDesignations = designations.filter(
    (d) => d.category === 'BOTH' || d.category === accountType
  );

  useEffect(() => {
    if (filteredDesignations.length > 0 && !filteredDesignations.some((d) => d.nameEn === requestedDesignation)) {
      setRequestedDesignation(filteredDesignations[0].nameEn);
    } else if (filteredDesignations.length === 0 && !requestedDesignation) {
      setRequestedDesignation(accountType === 'STAFF' ? 'Operations Executive' : 'Field Correspondent');
    }
  }, [accountType, designations]);

  const uploadRegistrationFile = async (file: File, kind: 'photo' | 'doc'): Promise<UploadedFile> => {
    const processed = await compressImageIfNeeded(file, kind === 'photo' ? 800 : 1200, 0.82);
    const fd = new FormData();
    fd.append('kind', kind);
    fd.append('file', processed);
    return apiFetch<UploadedFile>('/api/register/upload', {
      method: 'POST',
      body: fd,
    });
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingPhoto(true);
    try {
      const uploaded = await uploadRegistrationFile(file, 'photo');
      setPhotoFile(uploaded);
    } catch (err: any) {
      setError(err?.message || 'Photo upload failed.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleDocChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 5 - supportingDocs.length);
    if (!files.length) return;
    setError(null);
    setUploadingDoc(true);
    try {
      const uploadedList: UploadedFile[] = [];
      for (const f of files) {
        const res = await uploadRegistrationFile(f, 'doc');
        uploadedList.push(res);
      }
      setSupportingDocs((prev) => [...prev, ...uploadedList].slice(0, 5));
    } catch (err: any) {
      setError(err?.message || 'Document upload failed.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError(lang === 'bn' ? 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।' : 'Password must be at least 8 characters.');
      return;
    }
    if (password !== passwordConfirmation) {
      setError(lang === 'bn' ? 'পাসওয়ার্ড ও নিশ্চিত পাসওয়ার্ড মিলছে না।' : 'Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = accountType === 'STAFF' ? '/api/auth/register/staff' : '/api/auth/register/reporter';
      const data = await apiFetch<{
        applicationNumber: string;
        memberType: 'STAFF' | 'REPORTER';
        user: AuthUser;
        memberProfile: MemberProfile;
        token: string;
      }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          accountType,
          fullName,
          fullNameBn,
          email,
          mobile,
          address,
          district,
          upazila,
          departmentId: departmentId ? Number(departmentId) : null,
          requestedDesignation,
          employmentType,
          joiningDate,
          previousExperience,
          nidNumber,
          profilePhotoUrl: photoFile?.url || null,
          supportingDocs,
          password,
          passwordConfirmation,
        }),
      });

      setSessionFromAuthResponse(data);
      setSubmittedAppNo(data.applicationNumber);
      setTimeout(() => {
        navigate(accountType === 'STAFF' ? '/staff' : '/reporter', { replace: true });
      }, 900);
    } catch (err: any) {
      setError(lang === 'bn' ? err?.errorBn || err?.message : err?.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedAppNo) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14">
        <div className="bg-white border border-[#A7F3D0] rounded-xl p-8 text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 text-[#059669] mx-auto" />
          <h1 className="text-2xl font-bold text-[#0F172A]">{tDict.register.successTitle[lang]}</h1>
          <p className="text-sm text-[#475569]">
            {lang === 'bn' ? 'আবেদন নম্বর:' : 'Application Reference:'}{' '}
            <strong className="font-mono-num text-[#0F172A]">{submittedAppNo}</strong>
          </p>
          <p className="text-xs text-[#64748B]">
            {lang === 'bn'
              ? 'আপনার ড্যাশবোর্ডে নিয়ে যাওয়া হচ্ছে...'
              : 'Redirecting to your portal workspace...'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      {/* Mode Switcher */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
              {accountType === 'STAFF' ? tDict.register.staffTitle[lang] : tDict.register.reporterTitle[lang]}
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] mt-1">{tDict.register.subtitle[lang]}</p>
          </div>
          <div className="inline-flex rounded-lg border border-[#CBD5E1] p-1 bg-[#F8FAFC]">
            <button
              type="button"
              onClick={() => setAccountType('STAFF')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer ${
                accountType === 'STAFF' ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'স্টাফ / কর্মী' : 'Staff Employee'}</span>
            </button>
            <button
              type="button"
              onClick={() => setAccountType('REPORTER')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer ${
                accountType === 'REPORTER' ? 'bg-[#0F766E] text-white' : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <BadgeCheck className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'রিপোর্টার / প্রতিনিধি' : 'Field Reporter'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-sm text-[#991B1B]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {tDict.register.fullName[lang]} *
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {tDict.register.fullNameBn[lang]}
              </label>
              <input
                value={fullNameBn}
                onChange={(e) => setFullNameBn(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {tDict.register.email[lang]} *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {tDict.register.mobile[lang]} *
              </label>
              <input
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="+8801XXXXXXXXX"
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {tDict.register.department[lang]} *
              </label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md bg-white"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {pickText(lang, d.nameBn, d.nameEn)} ({d.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {tDict.register.designation[lang]} *
              </label>
              <select
                value={requestedDesignation}
                onChange={(e) => setRequestedDesignation(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md bg-white"
              >
                {filteredDesignations.map((d) => (
                  <option key={d.id} value={d.nameEn}>
                    {pickText(lang, d.nameBn, d.nameEn)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {tDict.register.district[lang]} *
              </label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md bg-white"
              >
                {DISTRICTS_BD.map((dist) => (
                  <option key={dist} value={dist}>
                    {dist}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {tDict.register.upazila[lang]} *
              </label>
              <input
                required
                value={upazila}
                onChange={(e) => setUpazila(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md"
              />
            </div>

            {accountType === 'STAFF' && (
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {tDict.register.employmentType[lang]}
                </label>
                <select
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md bg-white"
                >
                  <option value="FULL_TIME">{lang === 'bn' ? 'পূর্ণকালীন (Full Time)' : 'Full Time'}</option>
                  <option value="PART_TIME">{lang === 'bn' ? 'খণ্ডকালীন (Part Time)' : 'Part Time'}</option>
                  <option value="CONTRACT">{lang === 'bn' ? 'চুক্তিভিত্তিক (Contract)' : 'Contract'}</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {tDict.register.joiningDate[lang]}
              </label>
              <input
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {tDict.register.nid[lang]}
              </label>
              <input
                value={nidNumber}
                onChange={(e) => setNidNumber(e.target.value)}
                placeholder="10 or 17 digit NID"
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md font-mono-num"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              {tDict.register.address[lang]} *
            </label>
            <input
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              {tDict.register.experience[lang]} *
            </label>
            <textarea
              required
              rows={3}
              value={previousExperience}
              onChange={(e) => setPreviousExperience(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md"
            />
          </div>

          {/* Photo & Supporting Docs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="p-4 border border-dashed border-[#CBD5E1] rounded-lg bg-[#F8FAFC] space-y-2">
              <label className="block text-xs font-semibold text-[#334155]">
                {tDict.register.photo[lang]}
              </label>
              <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold bg-white border border-[#CBD5E1] rounded-md cursor-pointer hover:bg-[#F1F5F9]">
                {uploadingPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                <span>{lang === 'bn' ? 'ছবি আপলোড (JPG/PNG)' : 'Upload Photo (JPG/PNG)'}</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handlePhotoChange} />
              </label>
              {photoFile && (
                <div className="flex items-center gap-2 text-xs text-[#065F46]">
                  <img src={photoFile.url} alt="Preview" className="w-10 h-10 rounded object-cover border" />
                  <span className="truncate">{photoFile.name}</span>
                </div>
              )}
            </div>

            <div className="p-4 border border-dashed border-[#CBD5E1] rounded-lg bg-[#F8FAFC] space-y-2">
              <label className="block text-xs font-semibold text-[#334155]">
                {tDict.register.docs[lang]}
              </label>
              <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold bg-white border border-[#CBD5E1] rounded-md cursor-pointer hover:bg-[#F1F5F9]">
                {uploadingDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                <span>{lang === 'bn' ? 'নথি আপলোড (PDF/Image)' : 'Upload Docs (PDF/Image)'}</span>
                <input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={handleDocChange} />
              </label>
              {supportingDocs.length > 0 && (
                <ul className="space-y-1 text-xs text-[#334155]">
                  {supportingDocs.map((d, i) => (
                    <li key={i} className="truncate">
                      • {d.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E2E8F0]">
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {tDict.register.password[lang]} *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                {tDict.register.confirmPassword[lang]} *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={passwordConfirmation}
                onChange={(e) => setPasswordConfirmation(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#CBD5E1] rounded-md"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <Link to="/login" className="text-xs font-medium text-[#64748B] hover:text-[#0F172A]">
              {lang === 'bn' ? 'ইতিমধ্যে অ্যাকাউন্ট আছে? লগইন করুন' : 'Already registered? Sign In'}
            </Link>
            <button
              type="submit"
              disabled={submitting || uploadingPhoto || uploadingDoc}
              style={{ backgroundColor: 'var(--org-accent, #0F766E)' }}
              className="px-6 py-3 text-sm font-semibold text-white rounded-md hover:opacity-90 disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{submitting ? tDict.register.submitting[lang] : tDict.register.submitBtn[lang]}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
