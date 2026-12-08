import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Lock,
  Minus,
  Plus,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  CartItem,
  FLAT_SHIPPING_FEE,
  formatCurrency,
  FREE_SHIPPING_THRESHOLD,
  PaymentMethod,
  UserProfile,
} from '../types/commerce';
import { ProductVisual } from './ProductVisual';
import { signInWithGoogle } from '../lib/firebase';
import { placeOrderBatch, upsertCustomerProfile } from '../lib/storefrontService';

interface BagCheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  onUpdateQty: (productId: string, variant: string, delta: number) => void;
  onRemoveItem: (productId: string, variant: string) => void;
  onClearCart: () => void;
  user: User | null;
  profile: UserProfile | null;
  persistedProductIds: Set<string>;
  onOrderSuccess: (trackingCode: string) => void;
}

export const BagCheckoutDrawer: React.FC<BagCheckoutDrawerProps> = ({
  open,
  onClose,
  cart,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  user,
  profile,
  persistedProductIds,
  onOrderSuccess,
}) => {
  const [step, setStep] = useState<'bag' | 'checkout' | 'confirmed'>('bag');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('United States');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('card');

  // Card gateway UI fields (never stored in Firestore; tokenized to masked last-4 summary)
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [bankRef, setBankRef] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedTrackingCode, setConfirmedTrackingCode] = useState('');
  const [confirmedTotal, setConfirmedTotal] = useState(0);

  useEffect(() => {
    if (profile) {
      setCustomerName((prev) => prev || profile.displayName || '');
      setCustomerPhone((prev) => prev || profile.phone || '');
      setShippingAddress((prev) => prev || profile.shippingAddress || '');
      setCity((prev) => prev || profile.city || '');
      setCountry((prev) => prev || profile.country || 'United States');
    } else if (user) {
      setCustomerName((prev) => prev || user.displayName || '');
    }
  }, [profile, user]);

  useEffect(() => {
    if (!open && step === 'confirmed') {
      setStep('bag');
    }
  }, [open, step]);

  if (!open) return null;

  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const shippingFee = subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_FEE;
  const totalAmount = subtotal + shippingFee;
  const freeShippingRemaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);

  const formatCardInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  const formatExpiryInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return digits;
  };

  const detectCardBrand = (digits: string) => {
    if (digits.startsWith('4')) return 'Visa';
    if (digits.startsWith('5') || digits.startsWith('2')) return 'Mastercard';
    if (digits.startsWith('3')) return 'Amex';
    return 'Card';
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in with Google.');
    } finally {
      setSigningIn(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!user) {
      setErrorMsg('Please sign in with Google first to secure and track your order.');
      return;
    }
    if (cart.length === 0) {
      setErrorMsg('Your cart is empty.');
      return;
    }
    if (
      customerName.trim().length < 2 ||
      customerPhone.trim().length < 4 ||
      shippingAddress.trim().length < 4 ||
      city.trim().length < 2 ||
      country.trim().length < 2
    ) {
      setErrorMsg('Please complete all delivery address and contact fields.');
      return;
    }

    let paymentSummary = '';
    if (paymentMethod === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 12 || cardExpiry.length < 5 || cardCvc.trim().length < 3) {
        setErrorMsg('Please enter valid card details to authorize payment.');
        return;
      }
      const brand = detectCardBrand(digits);
      paymentSummary = `${brand} ending in ${digits.slice(-4)}`;
    } else if (paymentMethod === 'bank_transfer') {
      if (bankRef.trim().length < 3) {
        setErrorMsg('Please provide your bank transfer reference code.');
        return;
      }
      paymentSummary = `Bank Transfer Ref: ${bankRef.trim().slice(0, 40)}`;
    } else {
      paymentSummary = 'Cash on Delivery (Verified Phone)';
    }

    setSubmitting(true);
    try {
      await upsertCustomerProfile(user, {
        displayName: customerName.trim(),
        phone: customerPhone.trim(),
        shippingAddress: shippingAddress.trim(),
        city: city.trim(),
        country: country.trim(),
      });

      const result = await placeOrderBatch({
        user,
        customerName,
        customerPhone,
        shippingAddress,
        city,
        country,
        paymentMethod,
        paymentSummary,
        cart,
        persistedProductIds,
      });

      setConfirmedTotal(totalAmount);
      setConfirmedTrackingCode(result.trackingCode);
      onClearCart();
      setStep('confirmed');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Checkout could not be completed. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
      <div
        className="w-full max-w-lg bg-white h-full flex flex-col border-l border-[#E5E2DC]"
        role="dialog"
        aria-modal="true"
        aria-label="Shopping Cart and Checkout"
      >
        {/* Drawer Header */}
        <div className="px-6 py-5 border-b border-[#E5E2DC] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#141413]">
              {step === 'bag'
                ? 'Your Shopping Cart'
                : step === 'checkout'
                ? 'Secure Checkout'
                : 'Order Confirmed'}
            </h2>
            {step === 'bag' && cart.length > 0 && (
              <p className="text-xs text-[#78716C] mt-0.5 tabular-nums">
                {freeShippingRemaining === 0
                  ? 'Complimentary express shipping unlocked'
                  : `Add ${formatCurrency(freeShippingRemaining)} more for complimentary shipping`}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping bag"
            className="w-10 h-10 flex items-center justify-center border border-[#E5E2DC] text-[#141413] hover:bg-[#FAF9F7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {step === 'confirmed' ? (
            <div className="py-8 space-y-6">
              <div className="flex items-start gap-4 p-5 bg-[#F3EFE8] border border-[#E5E2DC]">
                <CheckCircle2 className="w-6 h-6 text-[#16A34A] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#141413]">
                    Thank you for shopping with COMFORT EMPIRE
                  </p>
                  <p className="text-xs text-[#57534E]">
                    Your order has been registered in real time and assigned a live tracking code.
                  </p>
                </div>
              </div>

              <div className="border border-[#E5E2DC] p-5 space-y-3">
                <div className="flex justify-between text-xs text-[#78716C]">
                  <span>Real-Time Tracking Code</span>
                  <span>Amount Total</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="font-mono text-lg font-semibold text-[#141413]">
                    {confirmedTrackingCode}
                  </span>
                  <span className="text-lg font-semibold text-[#141413] tabular-nums">
                    {formatCurrency(confirmedTotal)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOrderSuccess(confirmedTrackingCode);
                }}
                className="w-full py-3.5 px-5 bg-[#141413] text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-[#292524] transition-colors"
              >
                <span>Track Order Live</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : step === 'bag' ? (
            cart.length === 0 ? (
              <div className="py-16 text-center space-y-4">
                <p className="font-display text-xl text-[#141413]">Your cart is empty</p>
                <p className="text-sm text-[#78716C] max-w-xs mx-auto">
                  Explore footwears, timepieces, silk dresses, skincare, and fragrances curated for modern living.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 bg-[#141413] text-white text-sm font-medium hover:bg-[#292524]"
                >
                  Browse Collection
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#E5E2DC]">
                {cart.map((item) => (
                  <div
                    key={`${item.product.id}_${item.variant}`}
                    className="py-5 first:pt-0 flex gap-4"
                  >
                    <div className="w-20 h-24 shrink-0 bg-[#F3EFE8] border border-[#E5E2DC] overflow-hidden">
                      <ProductVisual
                        imageUrl={item.product.imageUrl}
                        visualKey={item.product.visualKey}
                        name={item.product.name}
                        categoryName={item.product.categoryName}
                      />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[#141413] truncate">
                            {item.product.name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.product.id, item.variant)}
                            aria-label={`Remove ${item.product.name}`}
                            className="text-[#78716C] hover:text-[#DC2626] p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-xs text-[#78716C] mt-0.5">
                          {item.product.categoryName} · {item.variant}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-3">
                        <div className="flex items-center border border-[#D6D3CD]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.product.id, item.variant, -1)}
                            aria-label="Decrease quantity"
                            className="w-8 h-8 flex items-center justify-center hover:bg-[#FAF9F7]"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center text-xs font-medium tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.product.id, item.variant, 1)}
                            aria-label="Increase quantity"
                            className="w-8 h-8 flex items-center justify-center hover:bg-[#FAF9F7]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <span className="text-sm font-semibold text-[#141413] tabular-nums">
                          {formatCurrency(item.product.price * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            <form id="checkout-form" onSubmit={handlePlaceOrder} className="space-y-6">
              {!user && (
                <div className="p-4 bg-[#F3EFE8] border border-[#E5E2DC] space-y-3">
                  <p className="text-xs font-semibold text-[#141413]">
                    Customer Account Verification
                  </p>
                  <p className="text-xs text-[#57534E]">
                    Sign in once with Google so your order receipt and real-time tracking link to your account.
                  </p>
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={handleGoogleSignIn}
                    className="w-full py-2.5 px-4 bg-[#141413] text-white text-xs font-medium hover:bg-[#292524] transition-colors"
                  >
                    {signingIn ? 'Connecting Google Account...' : 'Sign in with Google to Checkout'}
                  </button>
                </div>
              )}

              {user && (
                <div className="px-4 py-3 bg-[#FAF9F7] border border-[#E5E2DC] flex items-center justify-between text-xs">
                  <span className="text-[#57534E]">Signed in as</span>
                  <span className="font-medium text-[#141413] truncate max-w-[240px]">
                    {user.email}
                  </span>
                </div>
              )}

              {/* Shipping Info */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#78716C]">
                  Delivery Destination
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#141413]">Full Name</span>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Adaeze Okonkwo"
                      className="w-full px-3 py-2 text-sm border border-[#D6D3CD] focus:outline-none focus:border-[#141413]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#141413]">Phone Number</span>
                    <input
                      type="tel"
                      required
                      maxLength={40}
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+1 555 234 5678"
                      className="w-full px-3 py-2 text-sm border border-[#D6D3CD] focus:outline-none focus:border-[#141413]"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#141413]">Street Address</span>
                  <input
                    type="text"
                    required
                    maxLength={300}
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="420 Mercer Street, Apt 5B"
                    className="w-full px-3 py-2 text-sm border border-[#D6D3CD] focus:outline-none focus:border-[#141413]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#141413]">City</span>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="New York"
                      className="w-full px-3 py-2 text-sm border border-[#D6D3CD] focus:outline-none focus:border-[#141413]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#141413]">Country</span>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      placeholder="United States"
                      className="w-full px-3 py-2 text-sm border border-[#D6D3CD] focus:outline-none focus:border-[#141413]"
                    />
                  </label>
                </div>
              </div>

              {/* Payment Gateway Selection */}
              <div className="space-y-3 pt-2 border-t border-[#E5E2DC]">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#78716C]">
                    Payment Gateway
                  </h3>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#57534E]">
                    <Lock className="w-3 h-3 text-[#9A7B4F]" />
                    256-bit TLS Encrypted
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'card' as const, label: 'Card', icon: CreditCard },
                    { id: 'bank_transfer' as const, label: 'Transfer', icon: Building2 },
                    { id: 'cod' as const, label: 'Pay on Delivery', icon: Truck },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = paymentMethod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPaymentMethod(opt.id)}
                        className={`p-3 border text-left transition-colors flex flex-col gap-1.5 ${
                          active
                            ? 'border-[#141413] bg-[#F3EFE8] text-[#141413]'
                            : 'border-[#E5E2DC] bg-white text-[#57534E] hover:border-[#A8A29E]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-xs font-medium leading-tight">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                {paymentMethod === 'card' && (
                  <div className="p-4 bg-[#FAF9F7] border border-[#E5E2DC] space-y-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-[#141413]">Card Number</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                        placeholder="4242 4242 4242 4242"
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D6D3CD] focus:outline-none focus:border-[#141413]"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-[#141413]">Expiry (MM/YY)</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                          placeholder="09/28"
                          className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D6D3CD] focus:outline-none focus:border-[#141413]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-[#141413]">Security Code</span>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          value={cardCvc}
                          onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, ''))}
                          placeholder="123"
                          className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D6D3CD] focus:outline-none focus:border-[#141413]"
                        />
                      </label>
                    </div>
                    <p className="text-[11px] text-[#78716C]">
                      Only masked last-4 authorization metadata is persisted; raw card numbers never leave this gateway session.
                    </p>
                  </div>
                )}

                {paymentMethod === 'bank_transfer' && (
                  <div className="p-4 bg-[#FAF9F7] border border-[#E5E2DC] space-y-3 text-xs">
                    <div className="space-y-1 text-[#57534E]">
                      <p className="font-semibold text-[#141413]">
                        COMFORT EMPIRE Treasury Escrow
                      </p>
                      <p>Bank: Meridian Commercial Bank · Routing: 021000021 · Acct: 884019204</p>
                    </div>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-[#141413]">
                        Transfer Confirmation Reference
                      </span>
                      <input
                        type="text"
                        maxLength={40}
                        value={bankRef}
                        onChange={(e) => setBankRef(e.target.value)}
                        placeholder="TRF-902841"
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#D6D3CD] focus:outline-none focus:border-[#141413]"
                      />
                    </label>
                  </div>
                )}

                {paymentMethod === 'cod' && (
                  <div className="p-4 bg-[#FAF9F7] border border-[#E5E2DC] text-xs text-[#57534E] space-y-1">
                    <p className="font-semibold text-[#141413]">
                      Pay on Delivery Verification
                    </p>
                    <p>
                      Settle {formatCurrency(totalAmount)} by card terminal or cash directly with our uniformed courier upon inspection.
                    </p>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                  {errorMsg}
                </div>
              )}
            </form>
          )}
        </div>

        {/* Drawer Footer */}
        {step !== 'confirmed' && cart.length > 0 && (
          <div className="px-6 py-5 border-t border-[#E5E2DC] bg-[#FAF9F7] space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#57534E]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#57534E]">
                <span>Shipping</span>
                <span className="tabular-nums">
                  {shippingFee === 0 ? 'Complimentary' : formatCurrency(shippingFee)}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold text-[#141413] pt-2 border-t border-[#E5E2DC]">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(totalAmount)}</span>
              </div>
            </div>

            {step === 'bag' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full py-3.5 px-5 bg-[#141413] text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-[#292524] transition-colors"
              >
                <span>Proceed to Secure Checkout</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setStep('bag')}
                  className="px-4 py-3.5 border border-[#D6D3CD] bg-white text-sm font-medium text-[#141413] hover:bg-[#FAF9F7]"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting}
                  className="flex-1 py-3.5 px-5 bg-[#141413] text-white text-sm font-medium hover:bg-[#292524] disabled:bg-[#78716C] transition-colors"
                >
                  {submitting
                    ? 'Authorizing Order...'
                    : `Complete Order — ${formatCurrency(totalAmount)}`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
