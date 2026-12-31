import React from 'react';
import { Leaf, Award, ShieldCheck, HeartHandshake, Sparkles } from 'lucide-react';
import { TranslatedText } from '../i18n/dynamicTranslate';

export const AboutPage: React.FC = () => {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-16">
      <div className="text-center space-y-4 max-w-2xl mx-auto">
        <span className="text-xs font-bold text-[#18833B] uppercase tracking-wider">
          <TranslatedText text="Our Heritage & Philosophy" />
        </span>
        <h1 className="text-4xl sm:text-5xl font-black text-[#26352A] font-serif">
          <TranslatedText text="Rooted in Ayurvedic Wisdom, Crafted for Modern Living." />
        </h1>
        <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
          <TranslatedText text="Mediherbz was born out of a singular dedication: to make genuine, unadulterated botanical healing accessible without compromise." />{' '}
          <em><TranslatedText text="For Young & Vibrant Look" /></em>.
        </p>
      </div>

      <div className="relative aspect-21/9 rounded-3xl overflow-hidden shadow-xl">
        <img
          src="https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1400&q=80"
          alt="Ayurvedic Botanical Sanctuary"
          className="w-full h-full object-cover"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
        <div className="space-y-4">
          <h2 className="text-2xl font-bold font-serif text-[#26352A]">
            <TranslatedText text="Who we are" />
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
            <TranslatedText text="MEDIHERBZ HERBAL products & aroma oils are made from unique combination of pure 100% natural plant ingredients for beauty care & are specially formulated with pure 100% natural and essential aromatic oils to heal and beautify, offering gentle and effective alternative for body and mind care." />
          </p>
          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
            <TranslatedText text="Our wide range of herbal products available across India in all retail shops and cosmetics outlets." />
          </p>
        </div>

        <div className="bg-[#FAF9F2] p-8 rounded-3xl border border-stone-200/80 space-y-5">
          <h3 className="font-bold text-base text-[#18833B]">
            <TranslatedText text="Our Five Purity Commitments:" />
          </h3>
          <ul className="space-y-3 text-xs sm:text-sm text-stone-700">
            <li className="flex items-center gap-3">
              <Leaf className="w-5 h-5 text-[#18833B] shrink-0" />
              <span><TranslatedText text="100% Wild-Harvested & Ethically Foraged Herbs" /></span>
            </li>
            <li className="flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-[#18833B] shrink-0" />
              <span><TranslatedText text="0% Mineral Oils, Parabens, Silicones, or Dyes" /></span>
            </li>
            <li className="flex items-center gap-3">
              <Award className="w-5 h-5 text-[#18833B] shrink-0" />
              <span><TranslatedText text="Standardized High-Potency Botanical Extracts" /></span>
            </li>
            <li className="flex items-center gap-3">
              <Sparkles className="w-5 h-5 text-[#18833B] shrink-0" />
              <span><TranslatedText text="Cruelty-Free & Environmentally Responsible" /></span>
            </li>
            <li className="flex items-center gap-3">
              <HeartHandshake className="w-5 h-5 text-[#18833B] shrink-0" />
              <span><TranslatedText text="Direct Fair Trade Support for Tribal Harvesters" /></span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};

