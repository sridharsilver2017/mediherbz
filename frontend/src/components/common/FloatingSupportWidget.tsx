import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bot, X, Send, Sparkles, MessageCircle, ExternalLink } from 'lucide-react';
import { BrandSettings, Product } from '../../types';
import { api, getCachedProducts } from '../../api/client';
import { useTranslation } from '../../store/languageStore';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  products?: Product[];
  cta?: { label: string; to: string };
}

interface FloatingSupportWidgetProps {
  settings?: BrandSettings;
}

const QUICK_PROMPTS = [
  { label: '🌿 Hair Care', query: 'Best products for hair fall and hair growth?' },
  { label: '✨ Skin Care', query: 'What do you have for glowing skin & soap?' },
  { label: '🚚 Shipping & UPI', query: 'What are shipping charges and payment options?' },
  { label: '📦 Track Order', query: 'How can I track my order?' },
];

export const FloatingSupportWidget: React.FC<FloatingSupportWidgetProps> = ({ settings }) => {
  const { t } = useTranslation();
  const location = useLocation();
  const isProductPage = location.pathname.startsWith('/product/');
  const [chatOpen, setChatOpen] = useState(false);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [catalog, setCatalog] = useState<Product[]>(() => getCachedProducts() || []);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Namaste! 🌿 I am the Mediherbz AI Ayurvedic Advisor. Ask me about herbal products, hair/skin care, prices, shipping, or order tracking!',
    },
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);

  const configuredWa = settings?.social_links?.whatsapp;
  const rawWhatsapp =
    configuredWa && !configuredWa.includes('9876543210')
      ? configuredWa
      : 'https://wa.me/919848125423';
  const whatsappBase = rawWhatsapp.startsWith('http')
    ? rawWhatsapp
    : `https://wa.me/${rawWhatsapp.replace(/\D/g, '')}`;
  const whatsappHref = `${whatsappBase}${whatsappBase.includes('?') ? '&' : '?'}text=${encodeURIComponent(
    'Hi Mediherbz! I would like assistance with an Ayurvedic product / order.'
  )}`;

  useEffect(() => {
    if (chatOpen && catalog.length === 0) {
      api.getProducts().then((prods) => {
        if (prods && prods.length > 0) setCatalog(prods);
      }).catch(() => {});
    }
  }, [chatOpen, catalog.length]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, typing, chatOpen]);

  const generateReply = async (query: string): Promise<ChatMessage> => {
    const q = query.toLowerCase();
    let products = catalog;
    if (products.length === 0) {
      try {
        products = await api.getProducts();
        setCatalog(products);
      } catch {
        products = [];
      }
    }

    // 1. Order Tracking
    if (q.includes('track') || q.includes('where is my order') || q.includes('order status')) {
      return {
        id: String(Date.now()),
        sender: 'bot',
        text: 'You can check your live order status and courier tracking ID on our Track Order page using your Order Number and Email/Phone.',
        cta: { label: 'Track My Order →', to: '/track-order' },
      };
    }

    // 2. Shipping, Delivery, Payment, UPI, COD
    if (
      q.includes('ship') ||
      q.includes('delivery') ||
      q.includes('free') ||
      q.includes('pay') ||
      q.includes('upi') ||
      q.includes('cod')
    ) {
      return {
        id: String(Date.now()),
        sender: 'bot',
        text: '🚚 Free Pan-India shipping on orders above ₹999 (₹79 standard below ₹999). Dispatch happens within 24 hours. We support instant Direct UPI QR/App payments!',
        cta: { label: 'Browse Shop →', to: '/shop' },
      };
    }

    // 3. Contact / Human / WhatsApp
    if (q.includes('contact') || q.includes('phone') || q.includes('call') || q.includes('whatsapp') || q.includes('support')) {
      return {
        id: String(Date.now()),
        sender: 'bot',
        text: `You can reach our Ayurvedic care team at +91 984 8125 423 or ${settings?.contact_email || 'mediherbz@gmail.com'}, or tap the green WhatsApp button for instant chat.`,
        cta: { label: 'Contact Page →', to: '/contact' },
      };
    }

    // 4. Smart Product Matching across live catalog
    const keywords = q
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !['the', 'and', 'for', 'with', 'have', 'what', 'you', 'are', 'best', 'product', 'products', 'can', 'how'].includes(w));

    const scored = products
      .map((p) => {
        const hay = `${p.name} ${p.short_description} ${p.categories?.map((c) => c.name).join(' ')} ${p.herbal_fields?.ingredients?.join(' ') || ''}`.toLowerCase();
        let score = 0;
        for (const kw of keywords) {
          if (hay.includes(kw)) score += 2;
        }
        if ((q.includes('hair') || q.includes('dandruff') || q.includes('fall')) && hay.includes('hair')) score += 3;
        if ((q.includes('skin') || q.includes('glow') || q.includes('face') || q.includes('soap') || q.includes('fair')) && (hay.includes('skin') || hay.includes('soap') || hay.includes('glow') || hay.includes('kumkumadi'))) score += 3;
        if ((q.includes('body') || q.includes('bath')) && hay.includes('body')) score += 3;
        return { product: p, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((x) => x.product);

    if (scored.length > 0) {
      return {
        id: String(Date.now()),
        sender: 'bot',
        text: `Here are the top Ayurvedic formulations from our live catalog matching "${query}":`,
        products: scored,
      };
    }

    // 5. General / Catalog overview fallback
    const topPicks = products.slice(0, 3);
    return {
      id: String(Date.now()),
      sender: 'bot',
      text: 'All Mediherbz formulations are 100% pure, AYUSH-certified Ayurvedic blends. Check out our popular picks below or ask about Hair Care, Skin Care, Shipping, or Order Tracking!',
      products: topPicks.length > 0 ? topPicks : undefined,
      cta: { label: 'Explore All Products →', to: '/shop' },
    };
  };

  const handleSend = async (textToSend?: string) => {
    const query = (textToSend ?? input).trim();
    if (!query || typing) return;

    const userMsg: ChatMessage = { id: `u_${Date.now()}`, sender: 'user', text: query };
    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput('');
    setTyping(true);

    setTimeout(async () => {
      const reply = await generateReply(query);
      setMessages((prev) => [...prev, reply]);
      setTyping(false);
    }, 350);
  };

  const bottomOffset = isProductPage ? 'bottom-22 sm:bottom-6' : 'bottom-5 sm:bottom-6';

  return (
    <>
      {/* Bottom-Left Floating WhatsApp Button */}
      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with Mediherbz on WhatsApp"
        className={`fixed left-4 sm:left-6 ${bottomOffset} z-40 group flex items-center gap-2.5 bg-[#25D366] hover:bg-[#1ebe57] text-white px-3.5 sm:px-4 h-12 rounded-full shadow-xl hover:shadow-2xl transition-all duration-300 hover:-translate-y-0.5 border-2 border-white/90`}
      >
        <MessageCircle className="w-5 h-5 fill-white text-white shrink-0" />
        <span className="hidden sm:inline text-xs font-black tracking-wide">{t('support.whatsapp')}</span>
      </a>

      {/* Bottom-Right Floating AI Chatbot Trigger */}
      {!chatOpen && (
        <button
          type="button"
          onClick={() => setChatOpen(true)}
          aria-label="Open Mediherbz AI Assistant"
          className={`fixed right-4 sm:right-6 ${bottomOffset} z-40 flex items-center gap-2 bg-[#12632F] hover:bg-[#18833B] text-white px-4 h-12 rounded-full shadow-xl hover:shadow-2xl transition-all duration-300 hover:-translate-y-0.5 border-2 border-white/90 cursor-pointer`}
        >
          <Sparkles className="w-4 h-4 text-[#A6C928] shrink-0" />
          <span className="text-xs font-black tracking-wide">{t('support.aiHelp')}</span>
        </button>
      )}

      {/* AI Chatbot Drawer Window */}
      {chatOpen && (
        <div
          className="fixed right-3 sm:right-6 bottom-4 sm:bottom-6 z-50 w-[calc(100vw-24px)] sm:w-96 max-h-[80vh] bg-white rounded-2xl shadow-2xl border border-stone-200 flex flex-col overflow-hidden animate-fadeIn"
          role="dialog"
          aria-label="Mediherbz AI Ayurvedic Advisor"
        >
          {/* Chat Header */}
          <div className="bg-[#12632F] text-white px-4 py-3.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#A6C928] text-emerald-950 flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black leading-tight">{t('support.aiTitle')}</h3>
                <p className="text-[11px] text-emerald-100/90 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#A6C928] animate-pulse" />
                  {t('support.aiSubtitle')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
              aria-label="Close AI chat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages Area */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF9F2]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed shadow-2xs ${
                    msg.sender === 'user'
                      ? 'bg-[#18833B] text-white rounded-br-sm'
                      : 'bg-white text-stone-800 border border-stone-200/80 rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>

                {/* Recommended Live Products */}
                {msg.products && msg.products.length > 0 && (
                  <div className="mt-2 w-[90%] space-y-1.5">
                    {msg.products.map((p) => (
                      <Link
                        key={p.id}
                        to={`/product/${p.slug}`}
                        onClick={() => setChatOpen(false)}
                        className="flex items-center gap-2.5 p-2 bg-white rounded-xl border border-stone-200 hover:border-[#18833B] transition-colors shadow-2xs"
                      >
                        {p.images?.[0]?.src && (
                          <img
                            src={p.images[0].src}
                            alt={p.name}
                            className="w-10 h-10 rounded-lg object-cover bg-stone-100 shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-stone-900 truncate">{p.name}</p>
                          <p className="text-[11px] font-black text-[#18833B]">₹{p.price}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}

                {msg.cta && (
                  <Link
                    to={msg.cta.to}
                    onClick={() => setChatOpen(false)}
                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#18833B] hover:underline px-1"
                  >
                    {msg.cta.label}
                  </Link>
                )}
              </div>
            ))}

            {typing && (
              <div className="inline-flex items-center gap-1 bg-white border border-stone-200 px-3 py-2 rounded-2xl text-xs text-stone-400">
                <span className="w-1.5 h-1.5 rounded-full bg-stone-400 animate-bounce" />
                <span className="w-1.5 h-1.5 rounded-full bg-stone-400 animate-bounce [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-stone-400 animate-bounce [animation-delay:300ms]" />
              </div>
            )}
          </div>

          {/* Quick Prompt Chips */}
          <div className="px-3 py-2 bg-white border-t border-stone-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp.label}
                type="button"
                onClick={() => handleSend(qp.query)}
                className="px-2.5 py-1 rounded-full bg-[#FAF9F2] hover:bg-emerald-50 border border-stone-200 text-[11px] font-semibold text-stone-700 whitespace-nowrap cursor-pointer transition-colors"
              >
                {qp.label}
              </button>
            ))}
          </div>

          {/* Input Bar + WhatsApp Human Handoff */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-2.5 bg-white border-t border-stone-200 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('support.aiPlaceholder')}
              className="flex-1 px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-900 focus:outline-hidden focus:border-[#18833B]"
            />
            <button
              type="submit"
              disabled={!input.trim() || typing}
              aria-label="Send message"
              className="w-9 h-9 rounded-xl bg-[#18833B] hover:bg-[#12632F] disabled:opacity-40 text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              title="Chat with a human on WhatsApp"
              className="w-9 h-9 rounded-xl bg-[#25D366] hover:bg-[#1ebe57] text-white flex items-center justify-center shrink-0"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          </form>
        </div>
      )}
    </>
  );
};
