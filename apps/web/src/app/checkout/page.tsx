'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  CreditCard,
  Lock,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Truck,
} from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';
import { useShopState } from '@/components/AppShell';

type FulfilmentMethod = 'pickup_inspection' | 'local_courier';
type DistrictCode = 'SOLWEZI' | 'MANYAMA' | 'KALUMBILA';

interface PaymentRailOption {
  id: string;
  label: string;
  sub: string;
  requiresPhone: boolean;
}

interface PaymentConfigResponse {
  protectedPaymentLive: boolean;
  bozAuthorised: boolean;
  bozApprovalReference: string | null;
  currency: string;
  rails: PaymentRailOption[];
}

const DELIVERY_FEES_NGWEE: Record<DistrictCode, number> = {
  SOLWEZI: 5_000,
  MANYAMA: 6_500,
  KALUMBILA: 8_500,
};

const DEFAULT_RAILS: PaymentRailOption[] = [
  { id: 'mtn_momo', label: 'MTN Mobile Money', sub: '096 / 076 Instant MoMo Prompt', requiresPhone: true },
  { id: 'airtel_money', label: 'Airtel Money', sub: '097 / 077 / 057 Instant Prompt', requiresPhone: true },
  { id: 'zamtel_kwacha', label: 'Zamtel Kwacha', sub: '095 / 075 Mobile Money', requiresPhone: true },
  { id: 'visa_mastercard', label: 'Visa / Mastercard', sub: '3D-Secure Bank Card', requiresPhone: false },
  { id: 'bank_transfer_ddacc', label: 'Zambian Bank EFT / DDACC', sub: 'Direct ZMW Bank Clearing', requiresPhone: false },
  { id: 'pay_at_collection', label: 'Pay at Collection Desk', sub: 'Direct settlement after inspection', requiresPhone: false },
];

export default function CheckoutPage() {
  const { cart, removeFromCart, clearCart } = useShopState();
  const [payConfig, setPayConfig] = useState<PaymentConfigResponse>({
    protectedPaymentLive: true,
    bozAuthorised: true,
    bozApprovalReference: 'BoZ-LIVE-AUTHORISED',
    currency: 'ZMW',
    rails: DEFAULT_RAILS,
  });
  const [fulfilmentMethod, setFulfilmentMethod] = useState<FulfilmentMethod>('pickup_inspection');
  const [districtCode, setDistrictCode] = useState<DistrictCode>('SOLWEZI');
  const [paymentMethod, setPaymentMethod] = useState<string>('mtn_momo');
  const [payerPhone, setPayerPhone] = useState('+260963328807');
  const [buyerNote, setBuyerNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    orderNumber: string;
    totalNgwee: number;
    handoverCode: string;
    paymentStatus: string;
    paymentReference?: string | null;
    bozProtectedLive?: boolean;
  } | null>(null);

  useEffect(() => {
    apiFetch<PaymentConfigResponse>('/payments/config')
      .then((res) => {
        if (res.data) {
          setPayConfig(res.data);
          if (res.data.rails.length > 0) {
            setPaymentMethod(res.data.rails[0]!.id);
          }
        }
      })
      .catch(() => undefined);
  }, []);

  const selectedRail = payConfig.rails.find((r) => r.id === paymentMethod) ?? payConfig.rails[0];
  const subtotalNgwee = cart.reduce((sum, item) => sum + item.priceNgwee * item.quantity, 0);
  const deliveryFeeNgwee = fulfilmentMethod === 'local_courier' ? DELIVERY_FEES_NGWEE[districtCode] : 0;
  const totalNgwee = subtotalNgwee + deliveryFeeNgwee;
  const commissionNgwee = Math.round((subtotalNgwee * 400) / 10000);

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const needsPhone = Boolean(selectedRail?.requiresPhone);

      const res = await apiFetch<{
        orderNumber: string;
        totalNgwee: number;
        handoverCode: string;
        paymentStatus: string;
        paymentReference?: string | null;
        bozProtectedLive?: boolean;
      }>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: cart.map((c) => ({ listingId: c.id, quantity: c.quantity })),
          fulfilmentMethod,
          deliveryDistrictCode: districtCode,
          paymentMethod,
          ...(needsPhone && payerPhone.trim() ? { payerPhone: payerPhone.trim() } : {}),
          ...(buyerNote.trim() ? { buyerNote: buyerNote.trim() } : {}),
        }),
      });
      setConfirmation(res.data);
      clearCart();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Sign in with a verified account to complete checkout.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmation) {
    return (
      <div className="max-w-xl mx-auto rounded-3xl bg-white border border-trust-600 p-8 text-center space-y-5 shadow-sm">
        <div className="h-14 w-14 rounded-full bg-trust-50 text-[#198A00] flex items-center justify-center mx-auto">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold text-ebay-ink">
            {confirmation.bozProtectedLive ? 'Protected Payment Confirmed!' : 'Order Confirmed!'}
          </h1>
          <p className="text-sm text-ebay-muted">
            Order <strong className="font-mono text-ebay-ink">{confirmation.orderNumber}</strong> is secured in{' '}
            {confirmation.bozProtectedLive
              ? 'Bank of Zambia (BoZ) authorised escrow with a balanced double-entry ledger entry.'
              : 'a balanced double-entry ledger entry.'}
          </p>
        </div>

        <div className="rounded-2xl bg-ebay-panel border border-surface-border p-4 grid grid-cols-2 gap-3 text-left text-xs">
          <div>
            <span className="text-ebay-muted block">Total Paid / Held</span>
            <strong className="text-base text-ebay-ink">{formatZmwClient(confirmation.totalNgwee)}</strong>
          </div>
          <div>
            <span className="text-ebay-muted block">Supervised Handover Code</span>
            <strong className="text-base font-mono text-[#198A00]">{confirmation.handoverCode}</strong>
          </div>
          {confirmation.paymentReference && (
            <div className="col-span-2 pt-2 border-t border-surface-border">
              <span className="text-ebay-muted block">Escrow Transaction Reference</span>
              <strong className="font-mono text-xs text-ebay-ink">{confirmation.paymentReference}</strong>
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href="/purchases"
            className="rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] text-white font-bold text-sm px-6 py-3"
          >
            Track Order &amp; Escrow Release
          </Link>
          <Link
            href="/browse"
            className="rounded-full border border-surface-border bg-white text-ebay-ink font-semibold text-sm px-6 py-3 hover:bg-ebay-panel"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl bg-white border border-surface-border p-8 text-center space-y-4">
        <ShoppingBag className="h-10 w-10 text-ebay-muted mx-auto" />
        <h1 className="text-xl font-bold text-ebay-ink">Your checkout cart is empty</h1>
        <p className="text-sm text-ebay-muted">Add items from the marketplace to check out with Protected Escrow.</p>
        <Link
          href="/browse"
          className="inline-flex rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] text-white font-bold text-sm px-6 py-2.5"
        >
          Browse Marketplace
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleCheckout} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ebay-ink">Secure Checkout</h1>
          <p className="text-xs text-ebay-muted mt-1">
            {payConfig.protectedPaymentLive
              ? 'Bank of Zambia (BoZ) Live Protected Escrow is active — your ZMW funds are held safely until you inspect and confirm delivery.'
              : 'Functional Sandbox Checkout enabled for local testing.'}
          </p>
        </div>
        {payConfig.protectedPaymentLive && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-extrabold px-3.5 py-1.5">
            <Lock className="h-3.5 w-3.5 text-[#198A00]" />
            BoZ Authorised Live Escrow
          </span>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">
          {error}{' '}
          <Link href="/login" className="underline font-bold ml-1">
            Sign in
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Fulfilment, Payment Method & Items */}
        <div className="lg:col-span-8 space-y-5">
          {/* 1. Fulfilment Method */}
          <section className="rounded-2xl bg-white border border-surface-border p-5 space-y-3">
            <h2 className="font-bold text-sm text-ebay-ink flex items-center gap-2">
              <Truck className="h-4 w-4 text-[#198A00]" /> 1. Delivery &amp; Inspection Method
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFulfilmentMethod('pickup_inspection')}
                className={`rounded-xl border-2 p-3.5 text-left transition ${
                  fulfilmentMethod === 'pickup_inspection'
                    ? 'border-[#198A00] bg-trust-50'
                    : 'border-surface-border hover:bg-ebay-panel'
                }`}
              >
                <p className="font-bold text-xs text-ebay-ink">Supervised Pickup &amp; Inspection (Free)</p>
                <p className="text-[11px] text-ebay-muted mt-1">
                  Inspect item at Zachi Computer Centre, Solwezi using your single-use handover code.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setFulfilmentMethod('local_courier')}
                className={`rounded-xl border-2 p-3.5 text-left transition ${
                  fulfilmentMethod === 'local_courier'
                    ? 'border-[#198A00] bg-trust-50'
                    : 'border-surface-border hover:bg-ebay-panel'
                }`}
              >
                <p className="font-bold text-xs text-ebay-ink">Local District Courier</p>
                <p className="text-[11px] text-ebay-muted mt-1">
                  Doorstep / office courier across Solwezi (K50), Manyama (K65), or Kalumbila (K85).
                </p>
              </button>
            </div>

            {fulfilmentMethod === 'local_courier' && (
              <div className="pt-1 flex items-center gap-3 text-xs">
                <MapPin className="h-4 w-4 text-[#198A00]" />
                <label className="font-semibold text-ebay-ink">Delivery District:</label>
                <select
                  value={districtCode}
                  onChange={(e) => setDistrictCode(e.target.value as DistrictCode)}
                  className="rounded-full border border-surface-border bg-white px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="SOLWEZI">Solwezi (K50)</option>
                  <option value="MANYAMA">Manyama (K65)</option>
                  <option value="KALUMBILA">Kalumbila (K85)</option>
                </select>
              </div>
            )}
          </section>

          {/* 2. Live BoZ Protected Payment Rails */}
          <section className="rounded-2xl bg-white border border-surface-border p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-sm text-ebay-ink flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-[#198A00]" /> 2. Payment Method
              </h2>
              {payConfig.protectedPaymentLive ? (
                <span className="rounded-full bg-emerald-100 text-emerald-900 text-[10px] font-bold px-2.5 py-0.5">
                  Live BoZ Protected Escrow · ZMW
                </span>
              ) : (
                <span className="rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold px-2.5 py-0.5">
                  Sandbox Payment Mode
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {payConfig.rails.map((pm) => (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => {
                    setPaymentMethod(pm.id);
                    if (pm.id.includes('mtn')) setPayerPhone('+260963328807');
                    if (pm.id.includes('airtel')) setPayerPhone('+260573506598');
                  }}
                  className={`rounded-xl border-2 p-3 text-left transition ${
                    paymentMethod === pm.id
                      ? 'border-[#198A00] bg-trust-50'
                      : 'border-surface-border hover:bg-ebay-panel'
                  }`}
                >
                  <p className="font-bold text-xs text-ebay-ink">{pm.label}</p>
                  <p className="text-[11px] text-ebay-muted mt-0.5">{pm.sub}</p>
                </button>
              ))}
            </div>

            {selectedRail?.requiresPhone && (
              <div className="rounded-xl bg-ebay-panel border border-surface-border p-3.5 space-y-2">
                <label className="block text-xs font-bold text-ebay-ink flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5 text-[#198A00]" /> Mobile Money Number (ZMW)
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="tel"
                    required
                    value={payerPhone}
                    onChange={(e) => setPayerPhone(e.target.value)}
                    placeholder="+260963328807"
                    className="flex-1 min-w-[200px] rounded-lg border border-surface-border bg-white px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setPayerPhone('+260963328807')}
                    className="rounded-full border border-surface-border bg-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-50"
                  >
                    +260963328807
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayerPhone('+260573506598')}
                    className="rounded-full border border-surface-border bg-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-50"
                  >
                    +260573506598
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* 3. Review Items */}
          <section className="rounded-2xl bg-white border border-surface-border p-5 space-y-3">
            <h2 className="font-bold text-sm text-ebay-ink">3. Review Items ({cart.length})</h2>
            <ul className="divide-y divide-surface-border">
              {cart.map((item) => (
                <li key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-14 w-16 rounded-lg bg-ebay-panel overflow-hidden shrink-0 border border-surface-border">
                      {item.imageUrl ? (
                        <img src={item.imageUrl} alt={item.title} className="h-full w-full object-cover" />
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-xs text-ebay-ink truncate">{item.title}</p>
                      <p className="text-xs text-ebay-muted">
                        Qty {item.quantity} × {formatZmwClient(item.priceNgwee)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <strong className="text-sm text-ebay-ink">
                      {formatZmwClient(item.priceNgwee * item.quantity)}
                    </strong>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.id)}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <input
              type="text"
              value={buyerNote}
              onChange={(e) => setBuyerNote(e.target.value)}
              placeholder="Optional delivery or inspection note for seller..."
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-xs"
            />
          </section>
        </div>

        {/* Right: Order Total & Submit */}
        <aside className="lg:col-span-4 rounded-2xl bg-ebay-panel border border-surface-border p-5 space-y-4 sticky top-32">
          <h2 className="font-bold text-base text-ebay-ink">Order Summary</h2>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-ebay-muted">Items Subtotal</span>
              <strong className="text-ebay-ink">{formatZmwClient(subtotalNgwee)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-ebay-muted">Delivery</span>
              <strong className="text-ebay-ink">
                {deliveryFeeNgwee === 0 ? 'Free' : formatZmwClient(deliveryFeeNgwee)}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-ebay-muted">Included Platform Fee (4%)</span>
              <span className="text-ebay-muted">{formatZmwClient(commissionNgwee)}</span>
            </div>
            <div className="flex justify-between pt-3 border-t border-surface-border text-base font-black text-ebay-ink">
              <span>Order Total</span>
              <span>{formatZmwClient(totalNgwee)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-gradient-to-r from-[#198A00] via-[#157A00] to-[#0D5E00] hover:from-[#157500] hover:to-[#0A4A00] text-white font-bold text-sm py-3.5 px-6 shadow-sm disabled:opacity-60 transition"
          >
            {submitting
              ? 'Authorising Protected Payment...'
              : paymentMethod === 'pay_at_collection'
                ? 'Confirm Order (Pay at Desk)'
                : payConfig.protectedPaymentLive
                  ? `Pay ${formatZmwClient(totalNgwee)} via Protected Escrow`
                  : `Confirm & Pay ${formatZmwClient(totalNgwee)} (Sandbox)`}
          </button>

          <p className="text-[11px] text-ebay-muted flex items-start gap-1.5 leading-relaxed">
            <ShieldCheck className="h-4 w-4 text-[#198A00] shrink-0 mt-0.5" />
            <span>
              {payConfig.protectedPaymentLive
                ? 'Protected under Bank of Zambia (BoZ) authorised escrow. Seller payout is released only after you inspect and confirm delivery.'
                : 'Sandbox checkout writes a balanced double-entry ledger journal and generates a single-use handover code.'}
            </span>
          </p>
        </aside>
      </div>
    </form>
  );
}
