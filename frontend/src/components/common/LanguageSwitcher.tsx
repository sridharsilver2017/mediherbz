import React from 'react';
import { Globe } from 'lucide-react';
import { INDIAN_LANGUAGES, LangCode } from '../../i18n/translations';
import { useTranslation } from '../../store/languageStore';

interface LanguageSwitcherProps {
  variant?: 'topbar' | 'header' | 'mobile';
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ variant = 'header' }) => {
  const { lang: selectedLang, setLang } = useTranslation();

  const handleLanguageChange = (nextLang: string) => {
    setLang(nextLang as LangCode);
  };

  if (variant === 'mobile') {
    return (
      <div className="px-3 py-3 border-t border-stone-100 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-400">
          <Globe className="w-3.5 h-3.5 text-[#18833B]" />
          <span>Language / భాష</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {INDIAN_LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => handleLanguageChange(l.code)}
              className={`px-2.5 py-2 rounded-lg text-xs font-semibold text-left transition-colors cursor-pointer border ${
                selectedLang === l.code
                  ? 'bg-[#18833B] text-white border-[#18833B]'
                  : 'bg-[#FAF9F2] text-stone-700 border-stone-200 hover:border-[#18833B]'
              }`}
            >
              {l.native}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1 bg-[#FAF9F2] hover:bg-emerald-50 border border-stone-200 rounded-xl px-2.5 h-10 transition-colors shrink-0">
      <Globe className="w-3.5 h-3.5 text-[#18833B] shrink-0" />
      <select
        aria-label="Select website language"
        value={selectedLang}
        onChange={(e) => handleLanguageChange(e.target.value)}
        className="bg-transparent text-[#26352A] text-xs font-semibold focus:outline-hidden cursor-pointer pr-0.5"
      >
        {INDIAN_LANGUAGES.map((l) => (
          <option key={l.code} value={l.code} className="text-stone-900 bg-white">
            {l.native}
          </option>
        ))}
      </select>
    </div>
  );
};
