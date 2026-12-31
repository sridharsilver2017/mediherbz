import React, { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';

export const INDIAN_LANGUAGES = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'ml', label: 'Malayalam', native: 'മലയാളം' },
  { code: 'mr', label: 'Marathi', native: 'मराठी' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা' },
] as const;

declare global {
  interface Window {
    googleTranslateElementInit?: () => void;
    google?: {
      translate?: {
        TranslateElement: new (
          options: { pageLanguage: string; includedLanguages: string; autoDisplay: boolean },
          elementId: string
        ) => void;
      };
    };
  }
}

function getInitialLanguage(): string {
  try {
    const match = document.cookie.match(/(?:^|;\s*)googtrans=([^;]+)/);
    if (match && match[1]) {
      const parts = decodeURIComponent(match[1]).split('/');
      const lang = parts[parts.length - 1];
      if (INDIAN_LANGUAGES.some((l) => l.code === lang)) {
        return lang;
      }
    }
    const saved = localStorage.getItem('mediherbz_lang');
    if (saved && INDIAN_LANGUAGES.some((l) => l.code === saved)) {
      return saved;
    }
  } catch {}
  return 'en';
}

function setGoogTransCookie(lang: string) {
  const value = lang === 'en' ? '/en/en' : `/en/${lang}`;
  document.cookie = `googtrans=${value}; path=/; max-age=31536000`;
  const host = window.location.hostname;
  if (host && host !== 'localhost') {
    document.cookie = `googtrans=${value}; domain=.${host}; path=/; max-age=31536000`;
  }
  try {
    localStorage.setItem('mediherbz_lang', lang);
  } catch {}
}

let scriptInjected = false;

interface LanguageSwitcherProps {
  variant?: 'topbar' | 'header' | 'mobile';
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ variant = 'topbar' }) => {
  const [selectedLang, setSelectedLang] = useState<string>(() => getInitialLanguage());

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (!document.getElementById('google_translate_element')) {
      const div = document.createElement('div');
      div.id = 'google_translate_element';
      div.style.display = 'none';
      document.body.appendChild(div);
    }

    if (!scriptInjected && !document.getElementById('google-translate-script')) {
      scriptInjected = true;
      window.googleTranslateElementInit = () => {
        if (window.google?.translate?.TranslateElement) {
          new window.google.translate.TranslateElement(
            {
              pageLanguage: 'en',
              includedLanguages: 'en,te,hi,ta,kn,ml,mr,bn',
              autoDisplay: false,
            },
            'google_translate_element'
          );
        }
      };

      const script = document.createElement('script');
      script.id = 'google-translate-script';
      script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

  const handleLanguageChange = (lang: string) => {
    setSelectedLang(lang);
    setGoogTransCookie(lang);

    const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
    if (combo) {
      combo.value = lang;
      combo.dispatchEvent(new Event('change'));
    } else {
      window.location.reload();
    }
  };

  if (variant === 'header') {
    return (
      <div className="inline-flex items-center gap-1 bg-[#FAF9F2] hover:bg-emerald-50 border border-stone-200 rounded-xl px-2.5 h-10 transition-colors shrink-0">
        <Globe className="w-3.5 h-3.5 text-[#18833B] shrink-0" />
        <select
          aria-label="Select website language"
          value={selectedLang}
          onChange={(e) => handleLanguageChange(e.target.value)}
          className="notranslate bg-transparent text-[#26352A] text-xs font-semibold focus:outline-hidden cursor-pointer pr-0.5"
        >
          {INDIAN_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code} className="text-stone-900 bg-white">
              {lang.native}
            </option>
          ))}
        </select>
      </div>
    );
  }

  if (variant === 'mobile') {
    return (
      <div className="px-3 py-3 border-t border-stone-100 space-y-2">
        <label
          htmlFor="mobile-lang-select"
          className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-400"
        >
          <Globe className="w-3.5 h-3.5 text-[#18833B]" />
          <span>Language / భాష</span>
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {INDIAN_LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => handleLanguageChange(lang.code)}
              className={`notranslate px-2.5 py-2 rounded-lg text-xs font-semibold text-left transition-colors cursor-pointer border ${
                selectedLang === lang.code
                  ? 'bg-[#18833B] text-white border-[#18833B]'
                  : 'bg-[#FAF9F2] text-stone-700 border-stone-200 hover:border-[#18833B]'
              }`}
            >
              {lang.native}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1 bg-white/10 hover:bg-white/15 rounded-md px-2 py-0.5 transition-colors">
      <Globe className="w-3 h-3 text-[#A6C928] shrink-0" />
      <select
        aria-label="Select website language"
        value={selectedLang}
        onChange={(e) => handleLanguageChange(e.target.value)}
        className="notranslate bg-transparent text-white text-[11px] font-semibold focus:outline-hidden cursor-pointer pr-1"
      >
        {INDIAN_LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code} className="text-stone-900 bg-white">
            {lang.native}
          </option>
        ))}
      </select>
    </div>
  );
};
