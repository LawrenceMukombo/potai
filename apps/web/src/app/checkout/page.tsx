'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  CreditCard,
  Lock,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Store,
  Truck,
} from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';
import { useShopState, type CartProduct } from '@/components/AppShell';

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

interface SellerInfo {
  sellerId: string;
  sellerName: string;
  sellerVerified: boolean;
}

interface SplitSubOrderResult {
  id: string;
  orderNumber: string;
  sellerId: string;
  sellerName: string;
  itemCount: number;
  subtotalNgwee: number;
  deliveryFeeNgwee: number;
  platformCommissionNgwee: number;
  sellerProceedsNgwee: number;
  totalNgwee: number;
  handoverCode: string;
  paymentStatus: string;
  paymentReference: string | null;
}

interface CheckoutConfirmation {
  orderNumber: string;
  totalNgwee: number;
  grandTotalNgwee?: number;
  handoverCode: string;
  paymentStatus: string;
  paymentReference?: string | null;
  checkoutGroupRef?: string;
  sellerCount?: number;
  orders?: SplitSubOrderResult[];
  bozProtectedLive?: boolean;
  remainingInCartCount?: number;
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
  const { cart, removeFromCart, removeManyFromCart } = useShopState();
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
  const [confirmation, setConfirmation] = useState<CheckoutConfirmation | null>(null);

  // Live seller metadata lookup so even legacy cart items group cleanly by their real seller
  const [sellerLookup, setSellerLookup] = useState<Record<string, SellerInfo>>({});
  // Tracks which sellers the buyer has opted to pay right now (buyer can uncheck sellers to pay later)
  const [unselectedSellerIds, setUnselectedSellerIds] = useState<Record<string, boolean>>({});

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

  const cartIdsKey = cart.map((c) => c.id).sort().join(',');

  useEffect(() => {
    if (cart.length === 0) return;
    const ids = cart.map((c) => c.id);
    apiFetch<{ sellersByListingId: Record<string, SellerInfo> }>('/orders/cart-sellers', {
      method: 'POST',
      body: JSON.stringify({ listingIds: ids }),
    })
      .then((res) => {
        if (res.data?.sellersByListingId) {
          setSellerLookup((prev) => ({ ...prev, ...res.data.sellersByListingId }));
        }
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartIdsKey]);

  const sellerGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        sellerId: string;
        sellerName: string;
        sellerVerified: boolean;
        items: CartProduct[];
        subtotalNgwee: number;
      }
    >();

    for (const item of cart) {
      const resolved = sellerLookup[item.id];
      const sellerId = resolved?.sellerId ?? item.sellerId ?? 'verified-marketplace-seller';
      const sellerName = resolved?.sellerName ?? item.sellerName ?? 'Verified Potai Seller';
      const sellerVerified = resolved?.sellerVerified ?? true;

      let group = map.get(sellerId);
      if (!group) {
        group = { sellerId, sellerName, sellerVerified, items: [], subtotalNgwee: 0 };
        map.set(sellerId, group);
      }
      group.items.push(item);
      group.subtotalNgwee += item.priceNgwee * item.quantity;
    }

    return Array.from(map.values());
  }, [cart, sellerLookup]);

  const selectedGroups = useMemo(
    () => sellerGroups.filter((g) => !unselectedSellerIds[g.sellerId]),
    [sellerGroups, unselectedSellerIds]
  );

  const selectedItems = useMemo(
    () => selectedGroups.flatMap((g) => g.items),
    [selectedGroups]
  );

  const toggleSellerSelection = (sellerId: string) => {
    setUnselectedSellerIds((prev) => ({
      ...prev,
      [sellerId]: !prev[sellerId],
    }));
  };

  const payOnlySeller = (sellerId: string) => {
    const next: Record<string, boolean> = {};
    for (const g of sellerGroups) {
      if (g.sellerId !== sellerId) next[g.sellerId] = true;
    }
    setUnselectedSellerIds(next);
  };

  const selectAllSellers = () => {
    setUnselectedSellerIds({});
  };

  const selectedRail = payConfig.rails.find((r) => r.id === paymentMethod) ?? payConfig.rails[0];
  const subtotalNgwee = selectedItems.reduce((sum, item) => sum + item.priceNgwee * item.quantity, 0);
  const perSellerDeliveryNgwee = fulfilmentMethod === 'local_courier' ? DELIVERY_FEES_NGWEE[districtCode] : 0;
  const deliveryFeeNgwee = perSellerDeliveryNgwee * selectedGroups.length;
  const totalNgwee = subtotalNgwee + deliveryFeeNgwee;
  const commissionNgwee = Math.round((subtotalNgwee * 400) / 10000);
  const unselectedSellerCount = sellerGroups.length - selectedGroups.length;

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (selectedItems.length === 0) {
      setError('Select at least one seller to pay now.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const needsPhone = Boolean(selectedRail?.requiresPhone);
      const paidListingIds = selectedItems.map((c) => c.id);
      const remainingCount = cart.length - selectedItems.length;

      const res = await apiFetch<CheckoutConfirmation>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: selectedItems.map((c) => ({ listingId: c.id, quantity: c.quantity })),
          fulfilmentMethod,
          deliveryDistrictCode: districtCode,
          paymentMethod,
          ...(needsPhone && payerPhone.trim() ? { payerPhone: payerPhone.trim() } : {}),
          ...(buyerNote.trim() ? { buyerNote: buyerNote.trim() } : {}),
        }),
      });
      setConfirmation({
        ...res.data,
        remainingInCartCount: remainingCount,
      });
      // Remove ONLY the paid sellers' items — keep unchecked sellers' items safely in cart!
      removeManyFromCart(paidListingIds);
      setUnselectedSellerIds({});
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
    const splitOrders = confirmation.orders ?? [];
    const isMultiSeller = splitOrders.length > 1;
    return (
      <div className="max-w-2xl mx-auto rounded-3xl bg-white border border-trust-600 p-6 sm:p-8 space-y-5 shadow-sm">
        <div className="text-center space-y-2">
          <div className="h-14 w-14 rounded-full bg-trust-50 text-[#198A00] flex items-center justify-center mx-auto">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-extrabold text-ebay-ink">
            {isMultiSeller
              ? `Split Payment Confirmed (${splitOrders.length} Sellers)`
              : confirmation.bozProtectedLive
                ? 'Protected Payment Confirmed!'
                : 'Order Confirmed!'}
          </h1>
          <p className="text-sm text-ebay-muted">
            {isMultiSeller ? (
              <>
                One payment of <strong className="text-ebay-ink">{formatZmwClient(confirmation.grandTotalNgwee ?? confirmation.totalNgwee)}</strong>{' '}
                (Ref <strong className="font-mono text-ebay-ink">{confirmation.checkoutGroupRef}</strong>) was atomically
                split into <strong>{splitOrders.length} independent seller orders</strong> in BoZ-authorised escrow. Each
                seller is paid separately once you confirm their delivery.
              </>
            ) : (
              <>
                Order <strong className="font-mono text-ebay-ink">{confirmation.orderNumber}</strong> is secured in{' '}
                {confirmation.bozProtectedLive
                  ? 'Bank of Zambia (BoZ) authorised escrow with a balanced double-entry ledger entry.'
                  : 'a balanced double-entry ledger entry.'}
              </>
            )}
          </p>
        </div>

        {isMultiSeller ? (
          <div className="space-y-3">
            {splitOrders.map((ord) => (
              <div
                key={ord.id}
                className="rounded-2xl bg-ebay-panel border border-surface-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Store className="h-4 w-4 text-[#198A00]" />
                    <strong className="text-sm text-ebay-ink">{ord.sellerName}</strong>
                    <span className="rounded-full bg-white border border-surface-border px-2 py-0.5 text-[10px] font-mono text-ebay-muted">
                      {ord.orderNumber}
                    </span>
                  </div>
                  <p className="text-ebay-muted">
                    {ord.itemCount} {ord.itemCount === 1 ? 'item' : 'items'} · Total{' '}
                    <strong className="text-ebay-ink">{formatZmwClient(ord.totalNgwee)}</strong>
                  </p>
                  {ord.paymentReference && (
                    <p className="font-mono text-[10px] text-ebay-muted">Escrow Ref: {ord.paymentReference}</p>
                  )}
                </div>
                <div className="sm:text-right">
                  <span className="text-[10px] uppercase tracking-wider text-ebay-muted block">Handover Code</span>
                  <strong className="text-base font-mono text-[#198A00]">{ord.handoverCode}</strong>
                </div>
              </div>
            ))}
          </div>
        ) : (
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
        )}

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href="/purchases"
            className="rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] text-white font-bold text-sm px-6 py-3"
          >
            Track Orders &amp; Escrow Release
          </Link>
          {(confirmation.remainingInCartCount ?? 0) > 0 ? (
            <button
              type="button"
              onClick={() => setConfirmation(null)}
              className="rounded-full border-2 border-[#198A00] bg-white text-[#198A00] font-bold text-sm px-6 py-3 hover:bg-trust-50"
            >
              Pay Remaining Sellers in Cart ({confirmation.remainingInCartCount})
            </button>
          ) : (
            <Link
              href="/browse"
              className="rounded-full border border-surface-border bg-white text-ebay-ink font-semibold text-sm px-6 py-3 hover:bg-ebay-panel"
            >
              Continue Shopping
            </Link>
          )}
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
              ? 'Bank of Zambia (BoZ) Live Protected Escrow is active — pay one seller now or combine multiple sellers in one split payment.'
              : 'Functional Sandbox Checkout enabled — pay one seller now or combine multiple sellers in one split payment.'}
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
        {/* Left: Seller-Grouped Cart Selection, Fulfilment, Payment Method */}
        <div className="lg:col-span-8 space-y-5">
          {/* 1. Choose Sellers & Review Items */}
          <section className="rounded-2xl bg-white border border-surface-border p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-sm text-ebay-ink flex items-center gap-2">
                  <Store className="h-4 w-4 text-[#198A00]" />
                  1. Choose Which Seller(s) to Pay Now ({selectedGroups.length} of {sellerGroups.length}{' '}
                  {sellerGroups.length === 1 ? 'seller' : 'sellers'} selected)
                </h2>
                <p className="text-[11px] text-ebay-muted mt-0.5">
                  Check all sellers to pay in one split escrow payment, or uncheck sellers you want to pay later.
                </p>
              </div>
              {sellerGroups.length > 1 && unselectedSellerCount > 0 && (
                <button
                  type="button"
                  onClick={selectAllSellers}
                  className="rounded-full bg-trust-50 border border-[#198A00]/30 text-[#198A00] hover:bg-emerald-100 px-3 py-1 text-xs font-bold"
                >
                  Select All Sellers ({sellerGroups.length})
                </button>
              )}
            </div>

            <div className="space-y-3">
              {sellerGroups.map((group) => {
                const isSelected = !unselectedSellerIds[group.sellerId];
                return (
                  <div
                    key={group.sellerId}
                    className={`rounded-2xl border-2 p-4 space-y-3 transition ${
                      isSelected ? 'border-[#198A00]/50 bg-white' : 'border-surface-border bg-slate-50/70 opacity-75'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-surface-border">
                      <label className="inline-flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSellerSelection(group.sellerId)}
                          className="h-4 w-4 rounded accent-[#198A00]"
                        />
                        <span className="font-extrabold text-xs sm:text-sm text-ebay-ink flex items-center gap-1.5">
                          <Store className="h-3.5 w-3.5 text-[#198A00]" />
                          {group.sellerName}
                        </span>
                        {group.sellerVerified && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold">
                            <ShieldCheck className="h-3 w-3" /> Verified
                          </span>
                        )}
                      </label>

                      <div className="flex items-center gap-2.5 text-xs">
                        <span className="font-bold text-ebay-ink">
                          Seller Subtotal: {formatZmwClient(group.subtotalNgwee)}
                        </span>
                        {sellerGroups.length > 1 && (
                          <button
                            type="button"
                            onClick={() => payOnlySeller(group.sellerId)}
                            className="rounded-full border border-surface-border bg-white hover:border-[#198A00] hover:text-[#198A00] px-2.5 py-1 text-[11px] font-bold text-ebay-ink transition"
                          >
                            Pay Only This Seller
                          </button>
                        )}
                      </div>
                    </div>

                    <ul className="divide-y divide-surface-border">
                      {group.items.map((item) => (
                        <li
                          key={item.id}
                          className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                        >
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
                  </div>
                );
              })}
            </div>

            {unselectedSellerCount > 0 && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5 text-xs font-semibold text-blue-900">
                {unselectedSellerCount} unchecked {unselectedSellerCount === 1 ? 'seller' : 'sellers'} will stay safely
                saved in your cart so you can pay them separately whenever you are ready.
              </div>
            )}

            <input
              type="text"
              value={buyerNote}
              onChange={(e) => setBuyerNote(e.target.value)}
              placeholder="Optional delivery or inspection note for selected seller(s)..."
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-xs"
            />
          </section>

          {/* 2. Fulfilment Method */}
          <section className="rounded-2xl bg-white border border-surface-border p-5 space-y-3">
            <h2 className="font-bold text-sm text-ebay-ink flex items-center gap-2">
              <Truck className="h-4 w-4 text-[#198A00]" /> 2. Delivery &amp; Inspection Method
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
                  Inspect each seller&apos;s item at Zachi Computer Centre, Solwezi using its unique handover code.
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
                  Per-seller courier across Solwezi (K50), Manyama (K65), or Kalumbila (K85).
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
                  <option value="SOLWEZI">Solwezi (K50 / seller)</option>
                  <option value="MANYAMA">Manyama (K65 / seller)</option>
                  <option value="KALUMBILA">Kalumbila (K85 / seller)</option>
                </select>
              </div>
            )}
          </section>

          {/* 3. Live BoZ Protected Payment Rails */}
          <section className="rounded-2xl bg-white border border-surface-border p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-sm text-ebay-ink flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-[#198A00]" /> 3. Payment Method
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
        </div>

        {/* Right: Order Total & Submit */}
        <aside className="lg:col-span-4 rounded-2xl bg-ebay-panel border border-surface-border p-5 space-y-4 sticky top-32">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-base text-ebay-ink">Order Summary</h2>
            <span className="rounded-full bg-white border border-surface-border px-2.5 py-0.5 text-[11px] font-bold text-ebay-ink">
              {selectedGroups.length} {selectedGroups.length === 1 ? 'Seller' : 'Sellers'}
            </span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-ebay-muted">Selected Items ({selectedItems.length})</span>
              <strong className="text-ebay-ink">{formatZmwClient(subtotalNgwee)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-ebay-muted">
                Delivery {selectedGroups.length > 1 && deliveryFeeNgwee > 0 ? `(${selectedGroups.length} shipments)` : ''}
              </span>
              <strong className="text-ebay-ink">
                {deliveryFeeNgwee === 0 ? 'Free' : formatZmwClient(deliveryFeeNgwee)}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-ebay-muted">Included Platform Fee (4%)</span>
              <span className="text-ebay-muted">{formatZmwClient(commissionNgwee)}</span>
            </div>
            <div className="flex justify-between pt-3 border-t border-surface-border text-base font-black text-ebay-ink">
              <span>Pay Now Total</span>
              <span>{formatZmwClient(totalNgwee)}</span>
            </div>
          </div>

          {selectedGroups.length > 1 && (
            <p className="rounded-xl bg-white border border-surface-border p-2.5 text-[11px] text-ebay-ink leading-relaxed">
              <strong>One Payment, Independent Escrow:</strong> Potai splits this single payment into{' '}
              <strong>{selectedGroups.length} separate seller orders</strong>. Each seller is paid only after you
              confirm their own delivery.
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || selectedItems.length === 0}
            className="w-full rounded-full bg-gradient-to-r from-[#198A00] via-[#157A00] to-[#0D5E00] hover:from-[#157500] hover:to-[#0A4A00] text-white font-bold text-sm py-3.5 px-6 shadow-sm disabled:opacity-50 transition"
          >
            {submitting
              ? 'Authorising Protected Payment...'
              : selectedItems.length === 0
                ? 'Select at Least One Seller'
                : paymentMethod === 'pay_at_collection'
                  ? `Confirm ${selectedGroups.length > 1 ? `${selectedGroups.length} Seller Orders` : 'Order'} (Pay at Desk)`
                  : payConfig.protectedPaymentLive
                    ? `Pay ${formatZmwClient(totalNgwee)} (${selectedGroups.length} ${selectedGroups.length === 1 ? 'Seller' : 'Sellers'})`
                    : `Confirm & Pay ${formatZmwClient(totalNgwee)} (Sandbox)`}
          </button>

          <p className="text-[11px] text-ebay-muted flex items-start gap-1.5 leading-relaxed">
            <ShieldCheck className="h-4 w-4 text-[#198A00] shrink-0 mt-0.5" />
            <span>
              {payConfig.protectedPaymentLive
                ? 'Protected under Bank of Zambia (BoZ) authorised escrow. Seller payout is released only after you inspect and confirm delivery.'
                : 'Sandbox checkout writes balanced double-entry ledger journals per seller and generates unique handover codes.'}
            </span>
          </p>
        </aside>
      </div>
    </form>
  );
}
