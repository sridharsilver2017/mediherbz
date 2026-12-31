import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { decodeHtmlEntities } from '../api/client';

interface PolicyPageProps {
  wpSlug: string;
  fallbackTitle: string;
}

const WP_SITE_ROOT = (
  import.meta.env.VITE_WP_API_URL || 'https://dev-medinerbz.pantheonsite.io/wp-json/mediherbz/v1'
).split('/wp-json/')[0];

export const PolicyPage: React.FC<PolicyPageProps> = ({ wpSlug, fallbackTitle }) => {
  const [title, setTitle] = useState(fallbackTitle);
  const [content, setContent] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`${WP_SITE_ROOT}/wp-json/wp/v2/pages?slug=${encodeURIComponent(wpSlug)}`, {
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : []))
      .then((pages) => {
        if (!active) return;
        if (Array.isArray(pages) && pages.length > 0) {
          setTitle(decodeHtmlEntities(pages[0].title?.rendered) || fallbackTitle);
          setContent(pages[0].content?.rendered || '');
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [wpSlug, fallbackTitle]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#18833B] hover:text-[#12632F] mb-6"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Home
      </Link>

      <div className="bg-white rounded-3xl border border-stone-200/80 shadow-xs p-6 sm:p-10 space-y-6">
        <h1 className="text-3xl sm:text-4xl font-black text-[#26352A] font-serif">{title}</h1>

        {loading ? (
          <div className="space-y-3 py-6">
            <div className="h-4 bg-stone-100 rounded w-3/4 animate-pulse" />
            <div className="h-4 bg-stone-100 rounded w-full animate-pulse" />
            <div className="h-4 bg-stone-100 rounded w-5/6 animate-pulse" />
          </div>
        ) : content ? (
          <div
            className="prose prose-stone max-w-none text-sm leading-relaxed text-stone-700 [&_h1]:text-2xl [&_h2]:text-xl [&_h2]:font-bold [&_h2]:mt-6 [&_h2]:mb-2 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:mt-4 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-3"
            dangerouslySetInnerHTML={{ __html: content }}
          />
        ) : (
          <p className="text-sm text-stone-500">
            Policy content is currently being updated. For any questions, please contact us at{' '}
            <a href="mailto:mediherbz@gmail.com" className="text-[#18833B] font-semibold underline">
              mediherbz@gmail.com
            </a>
            .
          </p>
        )}
      </div>
    </div>
  );
};
