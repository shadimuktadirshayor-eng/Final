import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Building2, Languages, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { tDict } from '../i18n/translations';
import { safeHref } from '../lib/api';

interface NavbarProps {
  orgNameEn?: string;
  orgNameBn?: string;
}

export const Navbar: React.FC<NavbarProps> = ({ orgNameEn, orgNameBn }) => {
  const { lang, toggleLang } = useLang();
  const { authenticated, user, organization, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const brandName =
    lang === 'bn'
      ? orgNameBn || organization?.orgNameBn || tDict.shortBrand.bn
      : orgNameEn || organization?.orgNameEn || tDict.shortBrand.en;

  const dashboardPath = !user
    ? '/login'
    : ['SUPER_ADMIN', 'ADMIN', 'HR_MANAGER', 'STAFF_MANAGER'].includes(user.role)
    ? '/admin'
    : user.role === 'STAFF'
    ? '/staff'
    : '/reporter';

  const navItems = [
    { to: '/', label: tDict.nav.home[lang] },
    { to: '/register/staff', label: tDict.nav.staffApply[lang] },
    { to: '/register/reporter', label: tDict.nav.reporterApply[lang] },
    { to: '/about', label: tDict.nav.about[lang] },
    { to: '/contact', label: tDict.nav.contact[lang] },
  ];

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  const logoSrc = safeHref(organization?.logoUrl);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        <Link to="/" className="flex items-center gap-2.5 text-[#0F172A] whitespace-nowrap shrink-0 min-w-0">
          {logoSrc ? (
            <img src={logoSrc} alt={brandName} className="w-8 h-8 rounded object-contain border border-[#E2E8F0] bg-white" />
          ) : (
            <div className="w-8 h-8 rounded flex items-center justify-center text-white shrink-0" style={{ backgroundColor: 'var(--org-primary, #0F172A)' }}>
              <Building2 className="w-4 h-4" />
            </div>
          )}
          <span className="text-base sm:text-lg font-bold tracking-tight truncate max-w-[220px] sm:max-w-xs">{brandName}</span>
        </Link>

        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#475569]">
          {navItems.map((item) => {
            const active = item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                  active ? 'text-[#0F172A] border-[var(--org-accent,#0F766E)] font-semibold' : 'border-transparent hover:text-[#0F172A] hover:border-[#CBD5E1]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden lg:flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={toggleLang}
            aria-label="Toggle language"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F172A] border border-[#CBD5E1] rounded-md bg-white hover:bg-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'English' : 'বাংলা'}</span>
          </button>

          {authenticated && user ? (
            <div className="flex items-center gap-2 shrink-0">
              <Link
                to={dashboardPath}
                style={{ backgroundColor: 'var(--org-primary, #0F172A)' }}
                className="px-4 py-2 text-xs font-semibold text-white rounded-md hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                {tDict.nav.dashboard[lang]}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-2 text-xs font-medium text-[#64748B] hover:text-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {tDict.nav.logout[lang]}
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              style={{ backgroundColor: 'var(--org-accent, #0F766E)' }}
              className="px-4 py-2 text-xs font-semibold text-white rounded-md hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              {tDict.nav.login[lang]}
            </Link>
          )}
        </div>

        <div className="flex lg:hidden items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium border border-[#CBD5E1] rounded-md bg-white text-[#0F172A] whitespace-nowrap"
          >
            <Languages className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'EN' : 'বাং'}</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle menu"
            className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center border border-[#CBD5E1] rounded-md text-[#0F172A] bg-white"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-[#E2E8F0] bg-white px-4 py-4 space-y-2">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className="block py-2.5 px-3 text-sm font-medium text-[#0F172A] rounded-md hover:bg-[#F8FAFC]"
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-2 border-t border-[#E2E8F0] flex flex-col gap-2">
            {authenticated && user ? (
              <>
                <Link
                  to={dashboardPath}
                  onClick={() => setMobileOpen(false)}
                  style={{ backgroundColor: 'var(--org-primary, #0F172A)' }}
                  className="w-full text-center py-2.5 px-4 text-sm font-semibold text-white rounded-md"
                >
                  {tDict.nav.dashboard[lang]}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full py-2.5 px-4 text-sm font-medium text-[#B91C1C] border border-[#FECACA] rounded-md bg-[#FEF2F2]"
                >
                  {tDict.nav.logout[lang]}
                </button>
              </>
            ) : (
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                style={{ backgroundColor: 'var(--org-accent, #0F766E)' }}
                className="w-full text-center py-2.5 px-4 text-sm font-semibold text-white rounded-md"
              >
                {tDict.nav.login[lang]}
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
