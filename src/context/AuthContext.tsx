import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, setInMemoryToken } from '../lib/api';

export type UserRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'HR_MANAGER'
  | 'STAFF_MANAGER'
  | 'STAFF'
  | 'REPORTER';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  role: UserRole;
  permissions: string[];
}

export interface MemberProfile {
  id: number;
  userId: number;
  applicationNumber: string;
  staffIdCode?: string | null;
  reporterIdCode?: string | null;
  fullName: string;
  fullNameBn: string | null;
  email: string;
  mobile: string;
  address: string;
  district: string;
  upazila: string;
  departmentId: number | null;
  departmentName: string | null;
  requestedDesignation: string;
  assignedDesignation: string | null;
  employmentType?: string | null;
  joiningDate?: string | null;
  previousExperience: string;
  profilePhotoUrl: string | null;
  supportingDocs: Array<{ name: string; url: string; mimeType?: string }>;
  nidNumber: string | null;
  status:
    | 'PENDING_APPROVAL'
    | 'ACTIVE'
    | 'TEMPORARILY_SUSPENDED'
    | 'SUSPENDED'
    | 'EXPIRED'
    | 'REJECTED';
  suspensionStartDate: string | null;
  suspensionEndDate: string | null;
  suspensionReasonEn: string | null;
  suspensionReasonBn: string | null;
  showSuspensionPublicly: boolean;
  validityStart: string | null;
  validityEnd: string | null;
  leaveBalanceAnnual: number;
  leaveBalanceSick: number;
  leaveBalanceCasual: number;
  approvedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface OrganizationBrand {
  id?: number;
  orgNameEn: string;
  orgNameBn: string;
  taglineEn: string;
  taglineBn: string;
  logoUrl?: string | null;
  signatureImageUrl?: string | null;
  primaryColor?: string;
  accentColor?: string;
  secondaryColor?: string;
  idCardTheme?: string;
  idCardHeaderTitleEn?: string;
  idCardHeaderTitleBn?: string;
  officialEmail: string;
  officialPhone: string;
  officeAddressEn: string;
  officeAddressBn: string;
  websiteUrl?: string | null;
  socialLinks?: {
    facebook?: string;
    youtube?: string;
    x?: string;
    linkedin?: string;
  };
  authorizedSignatoryName?: string;
  authorizedSignatoryTitle?: string;
  workStartTime?: string;
  lateThresholdMinutes?: number;
  defaultAnnualLeave?: number;
  defaultSickLeave?: number;
  defaultCasualLeave?: number;
}

interface AuthContextValue {
  loading: boolean;
  authenticated: boolean;
  needsAdminSetup: boolean;
  user: AuthUser | null;
  memberType: 'STAFF' | 'REPORTER' | null;
  memberProfile: MemberProfile | null;
  organization: OrganizationBrand | null;
  unreadNotifications: number;
  refreshAuth: () => Promise<void>;
  refreshOrganization: () => Promise<void>;
  setSessionFromAuthResponse: (data: {
    user: AuthUser;
    memberType?: 'STAFF' | 'REPORTER' | null;
    memberProfile?: MemberProfile | null;
    token?: string;
  }) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  loading: true,
  authenticated: false,
  needsAdminSetup: false,
  user: null,
  memberType: null,
  memberProfile: null,
  organization: null,
  unreadNotifications: 0,
  refreshAuth: async () => {},
  refreshOrganization: async () => {},
  setSessionFromAuthResponse: () => {},
  logout: async () => {},
});

function applyOrganizationTheme(org: OrganizationBrand | null) {
  if (typeof document === 'undefined' || !org) return;
  const root = document.documentElement;
  if (org.primaryColor) root.style.setProperty('--org-primary', org.primaryColor);
  if (org.accentColor) root.style.setProperty('--org-accent', org.accentColor);
  if (org.secondaryColor) root.style.setProperty('--org-secondary', org.secondaryColor);
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [memberType, setMemberType] = useState<'STAFF' | 'REPORTER' | null>(null);
  const [memberProfile, setMemberProfile] = useState<MemberProfile | null>(null);
  const [organization, setOrganization] = useState<OrganizationBrand | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const refreshOrganization = useCallback(async () => {
    try {
      const data = await apiFetch<{ organization: OrganizationBrand | null }>('/api/public/site-data');
      if (data.organization) {
        setOrganization(data.organization);
        applyOrganizationTheme(data.organization);
      }
    } catch {
      // ignore transient error
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const data = await apiFetch<{
        authenticated: boolean;
        needsAdminSetup: boolean;
        user: AuthUser | null;
        memberType?: 'STAFF' | 'REPORTER' | null;
        memberProfile?: MemberProfile | null;
        unreadNotifications?: number;
      }>('/api/auth/me');
      setNeedsAdminSetup(Boolean(data.needsAdminSetup));
      if (data.authenticated && data.user) {
        setAuthenticated(true);
        setUser(data.user);
        setMemberType(data.memberType || null);
        setMemberProfile(data.memberProfile || null);
        setUnreadNotifications(data.unreadNotifications || 0);
      } else {
        setAuthenticated(false);
        setUser(null);
        setMemberType(null);
        setMemberProfile(null);
        setUnreadNotifications(0);
      }
    } catch {
      setAuthenticated(false);
      setUser(null);
      setMemberType(null);
      setMemberProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
    refreshOrganization();
  }, [refreshAuth, refreshOrganization]);

  const setSessionFromAuthResponse = (data: {
    user: AuthUser;
    memberType?: 'STAFF' | 'REPORTER' | null;
    memberProfile?: MemberProfile | null;
    token?: string;
  }) => {
    if (data.token) setInMemoryToken(data.token);
    setAuthenticated(true);
    setNeedsAdminSetup(false);
    setUser(data.user);
    setMemberType(data.memberType || null);
    setMemberProfile(data.memberProfile || null);
    setLoading(false);
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setInMemoryToken(null);
    setAuthenticated(false);
    setUser(null);
    setMemberType(null);
    setMemberProfile(null);
    setUnreadNotifications(0);
  };

  return (
    <AuthContext.Provider
      value={{
        loading,
        authenticated,
        needsAdminSetup,
        user,
        memberType,
        memberProfile,
        organization,
        unreadNotifications,
        refreshAuth,
        refreshOrganization,
        setSessionFromAuthResponse,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  return useContext(AuthContext);
}
