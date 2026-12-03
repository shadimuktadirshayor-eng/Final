import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LangProvider } from './context/LangContext';
import { AuthProvider, useAuth, UserRole } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { PortalHomePage } from './pages/PortalHomePage';
import { RegisterPage } from './pages/RegisterPage';
import { LoginPage } from './pages/LoginPage';
import { VerifyMemberPage } from './pages/VerifyMemberPage';
import { MemberDashboardPage } from './pages/MemberDashboardPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AboutPage, ContactPage, LegalPage } from './pages/StaticPages';

const ProtectedRoute: React.FC<{
  allowedRoles: UserRole[];
  children: React.ReactNode;
}> = ({ allowedRoles, children }) => {
  const { loading, authenticated, user } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-sm text-[#64748B]">
        Loading session...
      </div>
    );
  }

  if (!authenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    const fallback = ['SUPER_ADMIN', 'ADMIN', 'HR_MANAGER', 'STAFF_MANAGER'].includes(user.role)
      ? '/admin'
      : user.role === 'STAFF'
      ? '/staff'
      : '/reporter';
    return <Navigate to={fallback} replace />;
  }

  return <>{children}</>;
};

const MainShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { organization } = useAuth();
  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <Navbar orgNameEn={organization?.orgNameEn} orgNameBn={organization?.orgNameBn} />
      <main className="flex-1">{children}</main>
      <Footer org={organization} />
    </div>
  );
};

export default function App() {
  return (
    <LangProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <MainShell>
                  <PortalHomePage />
                </MainShell>
              }
            />
            <Route
              path="/register"
              element={
                <MainShell>
                  <RegisterPage defaultType="STAFF" />
                </MainShell>
              }
            />
            <Route
              path="/register/staff"
              element={
                <MainShell>
                  <RegisterPage defaultType="STAFF" />
                </MainShell>
              }
            />
            <Route
              path="/register/reporter"
              element={
                <MainShell>
                  <RegisterPage defaultType="REPORTER" />
                </MainShell>
              }
            />
            <Route
              path="/verify/:token"
              element={
                <MainShell>
                  <VerifyMemberPage />
                </MainShell>
              }
            />
            <Route
              path="/staff"
              element={
                <MainShell>
                  <ProtectedRoute allowedRoles={['STAFF', 'REPORTER']}>
                    <MemberDashboardPage />
                  </ProtectedRoute>
                </MainShell>
              }
            />
            <Route
              path="/reporter"
              element={
                <MainShell>
                  <ProtectedRoute allowedRoles={['REPORTER', 'STAFF']}>
                    <MemberDashboardPage />
                  </ProtectedRoute>
                </MainShell>
              }
            />
            <Route
              path="/admin"
              element={
                <MainShell>
                  <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'HR_MANAGER', 'STAFF_MANAGER']}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                </MainShell>
              }
            />
            <Route
              path="/about"
              element={
                <MainShell>
                  <AboutPage />
                </MainShell>
              }
            />
            <Route
              path="/contact"
              element={
                <MainShell>
                  <ContactPage />
                </MainShell>
              }
            />
            <Route
              path="/privacy"
              element={
                <MainShell>
                  <LegalPage type="privacy" />
                </MainShell>
              }
            />
            <Route
              path="/terms"
              element={
                <MainShell>
                  <LegalPage type="terms" />
                </MainShell>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </LangProvider>
  );
}
