import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { ShieldCheck, ArrowRight, Lock, CheckCircle2, Smartphone, QrCode, Copy, Check, Upload, X, Trash2, MapPin, Sparkles, Truck, User, AlertCircle } from 'lucide-react';
import { useCartStore } from '../store/cartStore';
import { useUserStore } from '../store/userStore';
import { api } from '../api/client';
import { Order } from '../types';

const checkoutSchema = z.object({
  firstName: z.string().min(2, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Valid email address required'),
  phone: z.string().min(10, 'Valid 10-digit mobile number required'),
  address: z.string().min(5, 'Street address is required'),
  city: z.string().min(2, 'City is required'),
  state: z.string().min(2, 'State is required'),
  postcode: z.string().min(6, 'Valid 6-digit postal code required'),
  country: z.string(),
  notes: z.string().optional(),
  saveAddress: z.boolean().optional(),
});

type CheckoutFormValues = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
  notes?: string;
  saveAddress?: boolean;
};

export const CheckoutPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    items,
    subtotal,
    clearCart,
    appliedCoupon,
    getDiscountAmount,
    getShippingFee,
    getGrandTotal,
  } = useCartStore();

  const { profile, getDefaultAddress, addAddress, addOrder, savedAddresses } = useUserStore();

  const [paymentMethod] = useState<'upi'>('upi');
  const [showUpiStep, setShowUpiStep] = useState(false);
  const [upiId, setUpiId] = useState<string>('9848125423@ybl');
  const [upiName, setUpiName] = useState<string>('Mediherbz Herbal');
  const [utrNumber, setUtrNumber] = useState<string>('');
  const [proofName, setProofName] = useState<string>('');
  const [proofPreview, setProofPreview] = useState<string>('');
  const [whatsappLink, setWhatsappLink] = useState<string>('https://wa.me/919848125423');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);

  useEffect(() => {
    api.getBrandSettings().then((s) => {
      if (s?.upi_id) setUpiId(s.upi_id.trim());
      if (s?.upi_name) setUpiName(s.upi_name.trim());
      if (s?.social_links?.whatsapp) setWhatsappLink(s.social_links.whatsapp);
    }).catch(() => {});
  }, []);

  const cartSubtotal = subtotal();
  const discountAmount = getDiscountAmount();
  const shippingFee = getShippingFee();
  const grandTotal = getGrandTotal();

  // Pre-fill with browser-saved address, default address, or profile
  const defaultAddr = getDefaultAddress();
  const savedBrowserAddr = (() => {
    try {
      const raw = localStorage.getItem('mediherbz_checkout_address');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema) as any,
    defaultValues: {
      firstName: savedBrowserAddr?.firstName || defaultAddr?.first_name || profile?.first_name || '',
      lastName: savedBrowserAddr?.lastName || defaultAddr?.last_name || profile?.last_name || '',
      email: savedBrowserAddr?.email || defaultAddr?.email || profile?.email || '',
      phone: savedBrowserAddr?.phone || defaultAddr?.phone || profile?.phone || '',
      address: savedBrowserAddr?.address || defaultAddr?.address_1 || '',
      city: savedBrowserAddr?.city || defaultAddr?.city || '',
      state: savedBrowserAddr?.state || defaultAddr?.state || '',
      postcode: savedBrowserAddr?.postcode || defaultAddr?.postcode || '',
      country: 'India',
      saveAddress: true,
    },
  });

  useEffect(() => {
    const subscription = watch((values) => {
      if (values.saveAddress !== false) {
        try {
          localStorage.setItem('mediherbz_checkout_address', JSON.stringify(values));
        } catch {}
      }
    });
    return () => subscription.unsubscribe();
  }, [watch]);

  const handleClearAddress = () => {
    try {
      localStorage.removeItem('mediherbz_checkout_address');
    } catch {}
    reset({
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      address: '',
      city: '',
      state: '',
      postcode: '',
      country: 'India',
      notes: '',
      saveAddress: true,
    });
  };

  const selectSavedAddress = (addr: any) => {
    reset({
      firstName: addr.first_name,
      lastName: addr.last_name,
      email: addr.email,
      phone: addr.phone,
      address: addr.address_1,
      city: addr.city,
      state: addr.state,
      postcode: addr.postcode,
      country: addr.country || 'India',
      saveAddress: false,
    });
  };

  const upiPayUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(upiName)}&am=${grandTotal.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Mediherbz Order')}`;
  const upiQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(upiPayUrl)}`;

  const handleCopyUpi = () => {
    navigator.clipboard?.writeText(upiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  const handleProofUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setOrderError('Payment proof image must be under 5 MB.');
      return;
    }
    setProofName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProofPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const onSubmit = async (data: CheckoutFormValues) => {
    if (items.length === 0) return;

    if (!showUpiStep) {
      if (data.saveAddress !== false) {
        try {
          localStorage.setItem('mediherbz_checkout_address', JSON.stringify(data));
        } catch {}
      }
      setOrderError(null);
      setShowUpiStep(true);
      return;
    }

    const cleanUtr = utrNumber.trim();
    if (!/^[A-Za-z0-9]{12,22}$/.test(cleanUtr)) {
      setOrderError('Please enter a valid 12-digit UPI Transaction ID / UTR number (letters/numbers only, 12–22 characters).');
      return;
    }
    try {
      const usedUtrs: string[] = JSON.parse(localStorage.getItem('mediherbz_used_utrs') || '[]');
      if (usedUtrs.includes(cleanUtr.toUpperCase())) {
        setOrderError('This UPI Transaction ID / UTR has already been used. Please enter a new transaction ID.');
        return;
      }
    } catch {}
    if (!proofPreview) {
      setOrderError('Please upload your UPI payment screenshot / proof.');
      return;
    }

    setProcessing(true);
    setOrderError(null);

    try {
      const paymentId = `upi_${cleanUtr}`;
      const customerWithProof = {
        ...data,
        notes: [data.notes, `UPI UTR: ${cleanUtr}`, `Payment Proof: ${proofName}`].filter(Boolean).join(' | '),
      };

      // Submit order to live WooCommerce API
      const orderPayload = {
        customer: customerWithProof,
        items: items.map((it) => ({
          product: { id: it.product.id, name: it.product.name, price: it.variation?.price ?? it.product.price },
          quantity: it.quantity,
          variation: it.variation,
        })),
        payment_method: paymentMethod,
        payment_id: paymentId,
        coupon: appliedCoupon?.code,
        discount_total: discountAmount,
        shipping_total: shippingFee,
        total: grandTotal,
      };

      const result = await api.createOrder(orderPayload);

      // 3. Save address if requested
      if (data.saveAddress) {
        addAddress({
          title: `${data.city} Address`,
          first_name: data.firstName,
          last_name: data.lastName,
          email: data.email,
          phone: data.phone,
          address_1: data.address,
          city: data.city,
          state: data.state,
          postcode: data.postcode,
          country: data.country,
          is_default: savedAddresses.length === 0,
        });
      }

      // 4. Construct confirmed order object and save to customer's account store
      const orderRecord: Order = {
        id: result.order_id || Date.now(),
        order_number: result.order_number,
        status: 'processing',
        currency: 'INR',
        total: grandTotal,
        subtotal: cartSubtotal,
        shipping_total: shippingFee,
        discount_total: discountAmount,
        tax_total: 0,
        date_created: new Date().toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' }),
        billing: {
          first_name: data.firstName,
          last_name: data.lastName,
          email: data.email,
          phone: data.phone,
          address_1: data.address,
          city: data.city,
          state: data.state,
          postcode: data.postcode,
          country: data.country,
        },
        shipping: {
          first_name: data.firstName,
          last_name: data.lastName,
          email: data.email,
          phone: data.phone,
          address_1: data.address,
          city: data.city,
          state: data.state,
          postcode: data.postcode,
          country: data.country,
        },
        items: items.map((it, idx) => ({
          id: idx + 1,
          product_id: it.product.id,
          name: it.product.name,
          quantity: it.quantity,
          subtotal: (it.variation?.price ?? it.product.price) * it.quantity,
          total: (it.variation?.price ?? it.product.price) * it.quantity,
          image: it.product.images[0]?.src,
        })),
        shipping_carrier: 'Express BlueDart Air',
        tracking_id: `BD-${Math.floor(100000000 + Math.random() * 900000000)}IN`,
        payment_method: paymentMethod,
        payment_method_title: `Direct UPI (UTR: ${utrNumber.trim()})`,
        is_paid: false,
      };

      try {
        const usedUtrs: string[] = JSON.parse(localStorage.getItem('mediherbz_used_utrs') || '[]');
        if (!usedUtrs.includes(cleanUtr.toUpperCase())) {
          usedUtrs.push(cleanUtr.toUpperCase());
          localStorage.setItem('mediherbz_used_utrs', JSON.stringify(usedUtrs.slice(-50)));
        }
      } catch {}

      addOrder(orderRecord);
      clearCart();
      setProcessing(false);
      setConfirmedOrder(orderRecord);
    } catch (err: any) {
      console.error('Order creation error', err);
      setProcessing(false);
      setOrderError(err?.message || 'Could not place order with WooCommerce. Please try again or check your details.');
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-6">
        <div className="w-20 h-20 bg-emerald-100 text-[#18833B] rounded-full flex items-center justify-center mx-auto shadow-sm">
          <CheckCircle2 className="w-10 h-10" />
        </div>
        <div className="space-y-1">
          <span className="text-xs font-bold text-[#18833B] uppercase tracking-wider">Order Successful</span>
          <h1 className="text-3xl font-black text-[#26352A] font-serif">Order Confirmed!</h1>
          <p className="text-sm text-stone-600">
            Thank you for choosing Mediherbz. Your Ayurvedic formulations are being prepared.
          </p>
          <div className="pt-2">
            <a
              href={`${whatsappLink}?text=${encodeURIComponent(
                `Hi Mediherbz, I have placed Order ${confirmedOrder.order_number} for ₹${confirmedOrder.total}. ${confirmedOrder.payment_method_title}. Sending payment screenshot.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#18833B] hover:bg-[#12632F] text-white text-xs font-bold rounded-xl shadow-xs transition-colors"
            >
              <Smartphone className="w-4 h-4" /> Send Payment Screenshot on WhatsApp
            </a>
          </div>
        </div>

        {/* Order Details Card */}
        <div className="p-6 bg-white border border-stone-200/80 rounded-3xl text-left space-y-4 shadow-sm text-xs">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <div>
              <span className="text-stone-400 block text-[11px]">Order Number</span>
              <span className="font-extrabold text-stone-900 text-sm">{confirmedOrder.order_number}</span>
            </div>
            <div className="text-right">
              <span className="text-stone-400 block text-[11px]">Total Paid/Payable</span>
              <span className="font-black text-[#18833B] text-base">₹{confirmedOrder.total}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-stone-400 block text-[11px]">Payment Method</span>
              <span className="font-bold text-stone-800">{confirmedOrder.payment_method_title}</span>
            </div>
            <div>
              <span className="text-stone-400 block text-[11px]">Estimated Delivery</span>
              <span className="font-bold text-stone-800">3 - 5 Business Days</span>
            </div>
          </div>

          <div className="pt-2 border-t border-stone-100">
            <span className="text-stone-400 block text-[11px] mb-2">Items Ordered:</span>
            <div className="space-y-2">
              {confirmedOrder.items.map((it, idx) => (
                <div key={idx} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {it.image && (
                      <img src={it.image} alt={it.name} className="w-8 h-8 rounded-lg object-cover bg-stone-50" />
                    )}
                    <span className="text-stone-800 font-medium">{it.name} <span className="text-stone-400">× {it.quantity}</span></span>
                  </div>
                  <span className="font-bold text-stone-900">₹{it.total}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Navigation Actions */}
        <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={() => navigate(`/track-order?order=${confirmedOrder.order_number}`)}
            className="px-6 py-3.5 bg-[#18833B] hover:bg-[#12632F] text-white font-bold rounded-xl text-xs transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Truck className="w-4 h-4" /> Track Order Status
          </button>
          <button
            onClick={() => navigate('/account')}
            className="px-6 py-3.5 bg-stone-800 hover:bg-black text-white font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <User className="w-4 h-4" /> View in My Account
          </button>
          <button
            onClick={() => navigate('/shop')}
            className="px-6 py-3.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold rounded-xl text-xs transition-all cursor-pointer"
          >
            Continue Shopping
          </button>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <h2 className="text-2xl font-bold text-stone-800">Your Cart is Empty</h2>
        <p className="text-sm text-stone-500">Please add herbal products to your cart before proceeding to checkout.</p>
        <Link
          to="/shop"
          className="inline-block px-6 py-2.5 bg-[#18833B] text-white rounded-xl text-sm font-semibold"
        >
          Browse Shop
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8">
        <span className="text-xs font-bold text-[#18833B] uppercase tracking-wider">Fast &amp; Secure</span>
        <h1 className="text-3xl font-black text-[#26352A] font-serif mt-0.5">Checkout &amp; Shipping</h1>
        <p className="text-xs text-stone-500 mt-1">Complete your delivery address for expedited Ayurvedic dispatch</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Shipping Form Fields */}
        <div className="lg:col-span-7 space-y-6">
          {/* Saved Address Quick Selector */}
          {savedAddresses.length > 0 && (
            <div className="bg-white p-5 rounded-2xl border border-stone-200/80 shadow-xs space-y-3">
              <span className="text-xs font-bold text-[#26352A] flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#18833B]" /> Deliver to Saved Address:
              </span>
              <div className="flex flex-wrap gap-2">
                {savedAddresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => selectSavedAddress(addr)}
                    className="text-xs text-left p-2.5 rounded-xl border border-stone-200 hover:border-[#18833B] hover:bg-[#FAF9F2] transition-all cursor-pointer"
                  >
                    <span className="font-bold text-[#26352A] block">{addr.title || addr.first_name}</span>
                    <span className="text-[11px] text-stone-500 block truncate max-w-xs">{addr.address_1}, {addr.city}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-stone-200/80 shadow-xs space-y-5">
            <div className="border-b border-stone-100 pb-3 flex items-center justify-between gap-2">
              <h2 className="font-bold text-base text-[#26352A]">
                Customer &amp; Shipping Address
              </h2>
              <button
                type="button"
                onClick={handleClearAddress}
                className="text-[11px] font-semibold text-stone-500 hover:text-red-600 flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear Address
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-stone-700 block mb-1">First Name *</label>
                <input
                  {...register('firstName')}
                  className="w-full px-3.5 py-2.5 border border-stone-200 rounded-xl text-xs focus:outline-hidden focus:border-[#18833B]"
                  placeholder="e.g. Rahul"
                />
                {errors.firstName && <p className="text-[11px] text-red-500 mt-1">{errors.firstName.message}</p>}
              </div>

              <div>
                <label className="text-xs font-semibold text-stone-700 block mb-1">Last Name *</label>
                <input
                  {...register('lastName')}
                  className="w-full px-3.5 py-2.5 border border-stone-200 rounded-xl text-xs focus:outline-hidden focus:border-[#18833B]"
                  placeholder="e.g. Sharma"
                />
                {errors.lastName && <p className="text-[11px] text-red-500 mt-1">{errors.lastName.message}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-stone-700 block mb-1">Email Address *</label>
                <input
                  type="email"
                  {...register('email')}
                  className="w-full px-3.5 py-2.5 border border-stone-200 rounded-xl text-xs focus:outline-hidden focus:border-[#18833B]"
                  placeholder="rahul@example.com"
                />
                {errors.email && <p className="text-[11px] text-red-500 mt-1">{errors.email.message}</p>}
              </div>

              <div>
                <label className="text-xs font-semibold text-stone-700 block mb-1">Mobile Phone (for delivery SMS) *</label>
                <input
                  {...register('phone')}
                  className="w-full px-3.5 py-2.5 border border-stone-200 rounded-xl text-xs focus:outline-hidden focus:border-[#18833B]"
                  placeholder="9876543210"
                />
                {errors.phone && <p className="text-[11px] text-red-500 mt-1">{errors.phone.message}</p>}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-stone-700 block mb-1">Street Address / House No. *</label>
              <input
                {...register('address')}
                className="w-full px-3.5 py-2.5 border border-stone-200 rounded-xl text-xs focus:outline-hidden focus:border-[#18833B]"
                placeholder="Flat / Building / Landmark"
              />
              {errors.address && <p className="text-[11px] text-red-500 mt-1">{errors.address.message}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-semibold text-stone-700 block mb-1">City *</label>
                <input
                  {...register('city')}
                  className="w-full px-3.5 py-2.5 border border-stone-200 rounded-xl text-xs focus:outline-hidden focus:border-[#18833B]"
                  placeholder="e.g. Mumbai"
                />
                {errors.city && <p className="text-[11px] text-red-500 mt-1">{errors.city.message}</p>}
              </div>

              <div>
                <label className="text-xs font-semibold text-stone-700 block mb-1">State *</label>
                <input
                  {...register('state')}
                  className="w-full px-3.5 py-2.5 border border-stone-200 rounded-xl text-xs focus:outline-hidden focus:border-[#18833B]"
                  placeholder="e.g. Maharashtra"
                />
                {errors.state && <p className="text-[11px] text-red-500 mt-1">{errors.state.message}</p>}
              </div>

              <div>
                <label className="text-xs font-semibold text-stone-700 block mb-1">PIN Code *</label>
                <input
                  {...register('postcode')}
                  className="w-full px-3.5 py-2.5 border border-stone-200 rounded-xl text-xs focus:outline-hidden focus:border-[#18833B]"
                  placeholder="400001"
                />
                {errors.postcode && <p className="text-[11px] text-red-500 mt-1">{errors.postcode.message}</p>}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-stone-700 block mb-1">Special Order / Delivery Notes (optional)</label>
              <textarea
                {...register('notes')}
                rows={2}
                className="w-full px-3.5 py-2 border border-stone-200 rounded-xl text-xs focus:outline-hidden focus:border-[#18833B]"
                placeholder="Leave with security or deliver after 2 PM..."
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="saveAddress"
                {...register('saveAddress')}
                className="w-4 h-4 text-[#18833B] rounded-sm border-stone-300 focus:ring-[#18833B]"
              />
              <label htmlFor="saveAddress" className="text-xs text-stone-600 cursor-pointer">
                Save this address in My Account for quick 1-click reorders
              </label>
            </div>
          </div>

          {/* Razorpay-style Direct UPI Modal Popup */}
          {showUpiStep && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
              <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden border border-stone-200 my-auto animate-fadeIn">
                {/* Modal Header (Razorpay-style) */}
                <div className="bg-gradient-to-r from-[#12632F] to-[#18833B] text-white px-6 py-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                      <Smartphone className="w-5 h-5 text-[#A6C928]" />
                    </div>
                    <div>
                      <p className="text-xs text-white/80 font-medium">{upiName}</p>
                      <h2 className="font-black text-lg leading-tight">Pay ₹{grandTotal} via Direct UPI</h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowUpiStep(false)}
                    className="p-2 rounded-xl hover:bg-white/15 text-white/80 hover:text-white transition-colors cursor-pointer"
                    aria-label="Close payment popup"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Modal Body */}
                <div className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center bg-[#FAF9F2] p-4 rounded-2xl border border-stone-200/80">
                    <div className="sm:col-span-5 flex flex-col items-center justify-center p-2">
                      <div className="p-2.5 bg-white border border-stone-200 rounded-2xl shadow-xs">
                        <img
                          src={upiQrUrl}
                          alt="UPI Payment QR Code"
                          className="w-40 h-40 object-contain"
                        />
                      </div>
                      <span className="text-[11px] text-stone-600 font-semibold mt-2 flex items-center gap-1">
                        <QrCode className="w-3.5 h-3.5 text-[#18833B]" /> Scan &amp; Pay ₹{grandTotal}
                      </span>
                    </div>

                    <div className="sm:col-span-7 space-y-3 text-xs">
                      <div>
                        <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">UPI ID</p>
                        <div className="mt-1 flex items-center gap-2">
                          <code className="px-3 py-2 bg-white border border-stone-200 rounded-lg font-mono font-bold text-stone-800 text-xs flex-1 break-all">
                            {upiId}
                          </code>
                          <button
                            type="button"
                            onClick={handleCopyUpi}
                            className="px-3 py-2 bg-white border border-stone-200 hover:bg-stone-100 text-stone-700 rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                          >
                            {copiedUpi ? <Check className="w-3.5 h-3.5 text-[#18833B]" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedUpi ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      </div>

                      <a
                        href={upiPayUrl}
                        className="w-full py-2.5 px-4 bg-[#18833B]/15 hover:bg-[#18833B]/25 text-[#12632F] font-bold rounded-xl flex items-center justify-center gap-2 transition-colors"
                      >
                        <Smartphone className="w-4 h-4" /> Open UPI App to Pay ₹{grandTotal}
                      </a>

                      <div>
                        <label className="text-[11px] font-bold text-stone-700 block mb-1">
                          Enter 12-Digit UPI Transaction ID / UTR *
                        </label>
                        <input
                          type="text"
                          value={utrNumber}
                          onChange={(e) => setUtrNumber(e.target.value)}
                          placeholder="e.g. 436512894512"
                          required
                          className="w-full px-3.5 py-2.5 bg-white border border-stone-200 rounded-xl text-xs font-mono focus:outline-hidden focus:border-[#18833B]"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-stone-700 block mb-1">
                          Upload Payment Proof (Screenshot) *
                        </label>
                        <label className="flex items-center justify-between gap-2 px-3.5 py-2.5 border border-dashed border-[#18833B]/60 bg-white hover:bg-emerald-50/40 rounded-xl text-xs cursor-pointer transition-colors">
                          <span className="flex items-center gap-2 text-stone-700 truncate">
                            <Upload className="w-4 h-4 text-[#18833B] shrink-0" />
                            <span className="truncate">{proofName || 'Choose screenshot (JPG/PNG)'}</span>
                          </span>
                          <span className="text-[11px] font-bold text-[#18833B] shrink-0">Browse</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleProofUpload}
                            className="hidden"
                          />
                        </label>
                        {proofPreview && (
                          <div className="mt-2 flex items-center gap-2.5 p-2 bg-white rounded-xl border border-stone-200">
                            <img
                              src={proofPreview}
                              alt="Payment Proof Preview"
                              className="w-11 h-11 rounded-lg object-cover border border-stone-200"
                            />
                            <div className="text-[11px] text-stone-600 truncate flex-1">
                              <p className="font-bold text-stone-800 truncate">{proofName}</p>
                              <p className="text-emerald-700 font-medium">Screenshot attached</p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {orderError && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-red-700 text-xs">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                      <p className="font-medium">{orderError}</p>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={processing}
                    className="w-full py-3.5 bg-[#18833B] hover:bg-[#12632F] text-white font-black rounded-2xl text-sm transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {processing ? (
                      <span>Confirming Order...</span>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" /> Confirm &amp; Place UPI Order (₹{grandTotal})
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-center gap-2 text-[11px] text-stone-400">
                    <Lock className="w-3.5 h-3.5 text-[#18833B]" />
                    <span>Zero Gateway Fee • Secured Direct UPI Transfer</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Order Summary & Place Order */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-stone-200/80 shadow-xs space-y-5 sticky top-28">
            <h2 className="font-bold text-base text-[#26352A] border-b border-stone-100 pb-3">
              Order Summary ({items.length} {items.length === 1 ? 'item' : 'items'})
            </h2>

            <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
              {items.map((item, idx) => {
                const itemPrice = item.variation?.price ?? item.product.price;
                return (
                  <div key={idx} className="flex items-center gap-3 text-xs">
                    <img
                      src={item.product.images[0]?.src}
                      alt={item.product.name}
                      className="w-12 h-12 object-cover rounded-lg bg-stone-50 border border-stone-100"
                    />
                    <div className="flex-1">
                      <p className="font-semibold text-stone-800 line-clamp-1">{item.product.name}</p>
                      <p className="text-stone-400">Qty: {item.quantity}</p>
                    </div>
                    <span className="font-bold text-stone-900">
                      ₹{itemPrice * item.quantity}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-stone-100 pt-3 space-y-2 text-xs">
              <div className="flex justify-between text-stone-600">
                <span>Items Subtotal</span>
                <span>₹{cartSubtotal}</span>
              </div>

              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>Coupon ({appliedCoupon?.code})</span>
                  <span>-₹{discountAmount}</span>
                </div>
              )}

              <div className="flex justify-between text-stone-600">
                <span>Shipping Delivery</span>
                <span className="text-[#18833B] font-semibold">
                  {shippingFee === 0 ? 'FREE' : `₹${shippingFee}`}
                </span>
              </div>

              <div className="flex justify-between text-base font-black text-[#26352A] pt-3 border-t border-stone-200">
                <span>Total Payable</span>
                <span className="text-[#18833B]">₹{grandTotal}</span>
              </div>
            </div>

            {orderError && (
              <div className="p-3.5 bg-red-50 border border-red-200/80 rounded-2xl text-xs text-red-700 flex items-start gap-2.5 animate-fadeIn">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-bold">Order Failed</p>
                  <p className="text-[11px] text-red-600 leading-relaxed">{orderError}</p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleSubmit((data) => onSubmit(data))}
              disabled={processing}
              className="w-full py-4 bg-[#18833B] hover:bg-[#12632F] text-white font-black rounded-2xl text-sm transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <ArrowRight className="w-4 h-4" /> Proceed to Pay via Direct UPI (₹{grandTotal})
            </button>

            <div className="flex items-center justify-center gap-2 text-[11px] text-stone-400">
              <ShieldCheck className="w-4 h-4 text-[#18833B]" />
              <span>100% Genuine Ayurvedic Herbs • Verified Checkout</span>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
