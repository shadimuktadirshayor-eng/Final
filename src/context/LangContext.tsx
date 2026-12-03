import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Lang } from '../i18n/translations';

interface LangContextValue {
  lang: Lang;
  setLang: (next: Lang) => void;
  toggleLang: () => void;
}

const LangContext = createContext<LangContextValue>({
  lang: 'bn',
  setLang: () => {},
  toggleLang: () => {},
});

const STORAGE_KEY = 'dd_preferred_lang';

export const LangProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [lang, setLangState] = useState<Lang>(() => {
    if (typeof window !== 'undefined') {
      // Public QR verification MUST default to Bangla on every open
      if (window.location.pathname.startsWith('/verify/')) {
        return 'bn';
      }
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'bn') return saved;
    }
    return 'bn';
  });

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = (next: Lang) => {
    setLangState(next);
    if (
      typeof window !== 'undefined' &&
      !window.location.pathname.startsWith('/verify/')
    ) {
      window.localStorage.setItem(STORAGE_KEY, next);
    }
  };

  const toggleLang = () => {
    setLang(lang === 'bn' ? 'en' : 'bn');
  };

  return (
    <LangContext.Provider value={{ lang, setLang, toggleLang }}>
      {children}
    </LangContext.Provider>
  );
};

export function useLang() {
  return useContext(LangContext);
}
