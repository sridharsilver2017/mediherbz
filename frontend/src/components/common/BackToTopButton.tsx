import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowUp } from 'lucide-react';

export const BackToTopButton: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const location = useLocation();
  const isProductPage = location.pathname.startsWith('/product/');

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 300) {
        setVisible(true);
      } else {
        setVisible(false);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  };

  if (!visible) return null;

  return (
    <button
      onClick={scrollToTop}
      aria-label="Scroll to top"
      className={`fixed right-4 sm:right-6 z-30 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#18833B] hover:bg-[#12632F] text-white shadow-xl hover:shadow-2xl flex items-center justify-center transition-all duration-300 transform hover:-translate-y-1 border-2 border-white/80 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#A6C928] ${
        isProductPage ? 'bottom-36 sm:bottom-20' : 'bottom-20 sm:bottom-20'
      }`}
    >
      <ArrowUp className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
    </button>
  );
};

