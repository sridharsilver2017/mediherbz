import React, { useEffect, useState } from 'react';
import { LangCode } from './translations';
import { useLanguageStore } from '../store/languageStore';
import { Product } from '../types';

const memoryTrCache = new Map<string, string>();
const inFlightTr = new Map<string, Promise<string>>();

function getCacheKey(lang: LangCode, text: string): string {
  return `${lang}::${text}`;
}

function readPersistedTr(key: string): string | null {
  if (memoryTrCache.has(key)) return memoryTrCache.get(key)!;
  try {
    const val = localStorage.getItem(`mh_tr_${key}`);
    if (val) {
      memoryTrCache.set(key, val);
      return val;
    }
  } catch {}
  return null;
}

function writePersistedTr(key: string, translated: string): void {
  memoryTrCache.set(key, translated);
  try {
    localStorage.setItem(`mh_tr_${key}`, translated);
  } catch {}
}

export async function translateDynamicText(text: string, targetLang: LangCode): Promise<string> {
  if (!text || !text.trim() || targetLang === 'en') return text;

  const key = getCacheKey(targetLang, text);
  const cached = readPersistedTr(key);
  if (cached) return cached;

  if (inFlightTr.has(key)) {
    return inFlightTr.get(key)!;
  }

  const promise = (async () => {
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
        targetLang
      )}&dt=t&q=${encodeURIComponent(text)}`;
      const res = await fetch(url);
      if (!res.ok) return text;
      const data = await res.json();
      if (Array.isArray(data) && Array.isArray(data[0])) {
        const joined = data[0].map((seg: any) => (Array.isArray(seg) ? seg[0] || '' : '')).join('');
        if (joined && joined.trim()) {
          writePersistedTr(key, joined);
          return joined;
        }
      }
      return text;
    } catch {
      return text;
    } finally {
      inFlightTr.delete(key);
    }
  })();

  inFlightTr.set(key, promise);
  return promise;
}

export function useTranslatedText(text?: string): string {
  const lang = useLanguageStore((s) => s.lang);
  const [translated, setTranslated] = useState<string>(() => {
    if (!text || lang === 'en') return text || '';
    return readPersistedTr(getCacheKey(lang, text)) || text;
  });

  useEffect(() => {
    let active = true;
    if (!text || lang === 'en') {
      setTranslated(text || '');
      return;
    }
    const cached = readPersistedTr(getCacheKey(lang, text));
    if (cached) {
      setTranslated(cached);
      return;
    }
    setTranslated(text);
    translateDynamicText(text, lang).then((res) => {
      if (active) setTranslated(res);
    });
    return () => {
      active = false;
    };
  }, [text, lang]);

  return translated;
}

export function useTranslatedProduct(product: Product | null): Product | null {
  const lang = useLanguageStore((s) => s.lang);
  const name = useTranslatedText(product?.name);
  const shortDesc = useTranslatedText(product?.short_description);
  const catName = useTranslatedText(product?.categories?.[0]?.name);

  if (!product) return null;
  if (lang === 'en') return product;

  return {
    ...product,
    name: name || product.name,
    short_description: shortDesc || product.short_description,
    categories:
      product.categories && product.categories.length > 0
        ? [{ ...product.categories[0], name: catName || product.categories[0].name }, ...product.categories.slice(1)]
        : product.categories,
  };
}

export const TranslatedText: React.FC<{ text?: string }> = ({ text }) => {
  const translated = useTranslatedText(text);
  return React.createElement(React.Fragment, null, translated);
};
