'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  MapPin,
  Package,
  Receipt,
  RotateCcw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Star,
  Truck,
  XCircle,
} from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';
import {
  formatCondition,
  formatFulfilmentMethod,
  formatOrderStatus,
  formatPaymentStatus,
} from '@/lib/labels';
import { useShopState } from '@/components/AppShell';

interface PurchaseItem {
  id: string;
  listingId: string | null;
  listingSlug: string;
  title: string;
  imageUrl: string | null;
  condition: string;
  unitPriceNgwee: number;
  quantity: number;
  lineTotalNgwee: number;
}

interface PurchaseOrder {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  fulfilmentMethod: string;
  itemSubtotalNgwee: number;
  deliveryFeeNgwee: number;
  platformCommissionNgwee: number;
  totalNgwee: number;
  handoverCode: string | null;
  trackingNote: string | null;
  returnReason: string | null;
  review: { rating: number; comment: string; reviewedAt: string | null } | null;
  placedAt: string;
  deliveredAt: string | null;
  seller: { displayName: string; verified: boolean };
  location: { districtName: string | null; pickupPointName: string | null };
  items: PurchaseItem[];
}

interface PurchaseSummary {
  totalOrders: number;
  activeOrders: number;
  completedOrders: number;
  totalSpentNgwee: number;
}

function formatDateLusaka(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-ZM', {
      dateStyle: 'medium',
      timeZone: 'Africa/Lusaka',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function getProgressIndex(status: string): number {
  if (status === 'placed' || status === 'awaiting_handover') return 1;
  if (status === 'in_transit' || status === 'ready_for_pickup') return 2;
  if (status === 'delivered') return 3;
  if (status === 'completed') return 4;
  return 0;
}

export default function PurchasesPage() {
  const { addToCart } = useShopState();
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [summary, setSummary] = useState<PurchaseSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [q, setQ] = useState('');
  const [statusTab, setStatusTab] = useState<'all' | 'active' | 'completed' | 'returns'>('all');
  const [period, setPeriod] = useState<'all' | 'last_30_days' | 'last_6_months' | '2026' | '2025'>('all');

  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null);
  const [reviewingOrderId, setReviewingOrderId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [returningOrderId, setReturningOrderId] = useState<string | null>(null);
  const [returnReason, setReturnReason] = useState('');

  const loadPurchases = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set('q', q.trim());
      if (statusTab !== 'all') qs.set('status', statusTab);
      if (period !== 'all') qs.set('period', period);

      const res = await apiFetch<{ summary: PurchaseSummary; orders: PurchaseOrder[] }>(
        `/orders/purchases?${qs.toString()}`
      );
      setSummary(res.data.summary);
      setOrders(res.data.orders);
      setUnauthenticated(false);
    } catch {
      setUnauthenticated(true);
    } finally {
      setLoading(false);
    }
  }, [q, statusTab, period]);

  useEffect(() => {
    void loadPurchases();
  }, [loadPurchases]);

  async function handleConfirmDelivery(orderId: string, isEscrowHeld: boolean) {
    setFeedback(null);
    try {
      const endpoint = isEscrowHeld
        ? `/payments/${orderId}/confirm-delivery-release`
        : `/orders/${orderId}/confirm-delivery`;
      const res = await apiFetch(endpoint, { method: 'POST' });
      setFeedback({ type: 'ok', text: res.message });
      await loadPurchases();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to confirm delivery.' });
    }
  }

  async function handleSubmitReview(e: React.FormEvent, orderId: string) {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiFetch(`/orders/${orderId}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ rating: reviewRating, comment: reviewComment }),
      });
      setFeedback({ type: 'ok', text: res.message });
      setReviewingOrderId(null);
      setReviewComment('');
      setReviewRating(5);
      await loadPurchases();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to submit feedback.' });
    }
  }

  async function handleSubmitReturn(e: React.FormEvent, orderId: string) {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiFetch(`/orders/${orderId}/return-request`, {
        method: 'POST',
        body: JSON.stringify({ reason: returnReason }),
      });
      setFeedback({ type: 'ok', text: res.message });
      setReturningOrderId(null);
      setReturnReason('');
      await loadPurchases();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to open return request.' });
    }
  }

  async function handleCancelOrder(orderId: string) {
    setFeedback(null);
    try {
      const res = await apiFetch(`/orders/${orderId}/cancel`, { method: 'POST' });
      setFeedback({ type: 'ok', text: res.message });
      await loadPurchases();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to cancel order.' });
    }
  }

  if (unauthenticated) {
    return (
      <div className="max-w-lg rounded-2xl bg-white border border-surface-border p-6 space-y-4">
        <h1 className="text-xl font-bold text-ebay-ink">Sign in to view your Purchases</h1>
        <p className="text-sm text-ebay-muted">
          Track active orders, view past purchase receipts, confirm supervised handovers, leave seller feedback, or buy again.
        </p>
        <Link
          href="/login"
          className="inline-flex rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] px-5 py-2.5 text-sm font-bold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ebay-ink flex items-center gap-2">
            <ShoppingBag className="h-7 w-7 text-[#198A00]" />
            <span>Purchases</span>
          </h1>
          <p className="text-xs text-ebay-muted mt-1">
            All your current and past ZamBid orders, supervised inspection codes, receipts, and seller feedback.
          </p>
        </div>
        <Link
          href="/browse"
          className="rounded-full border border-surface-border bg-white px-4 py-2 text-xs font-bold text-ebay-ink hover:bg-ebay-panel"
        >
          Continue Shopping
        </Link>
      </div>

      {/* Summary KPI Strip */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-white border border-surface-border p-4">
            <span className="text-xs text-ebay-muted block">Total Purchases</span>
            <strong className="text-2xl font-black text-ebay-ink">{summary.totalOrders}</strong>
          </div>
          <div className="rounded-2xl bg-white border border-surface-border p-4">
            <span className="text-xs text-ebay-muted block">Active / In Progress</span>
            <strong className="text-2xl font-black text-[#EF7D00]">{summary.activeOrders}</strong>
          </div>
          <div className="rounded-2xl bg-white border border-surface-border p-4">
            <span className="text-xs text-ebay-muted block">Delivered &amp; Completed</span>
            <strong className="text-2xl font-black text-[#198A00]">{summary.completedOrders}</strong>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-[#F2FBF0] to-white border border-trust-100 p-4">
            <span className="text-xs text-ebay-muted block">Total Spent (ZMW)</span>
            <strong className="text-2xl font-black text-ebay-ink">{formatZmwClient(summary.totalSpentNgwee)}</strong>
          </div>
        </div>
      )}

      {feedback && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'bg-trust-50 border-trust-600 text-trust-700'
              : 'bg-red-50 border-red-300 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* eBay-Style Filter Tabs + Search + Period Selector */}
      <div className="rounded-2xl bg-ebay-panel border border-surface-border p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All Purchases' },
                { id: 'active', label: 'Active & Pickup' },
                { id: 'completed', label: 'Past & Completed' },
                { id: 'returns', label: 'Returns & Cancelled' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusTab(tab.id)}
                className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                  statusTab === tab.id
                    ? 'bg-gradient-to-r from-[#198A00] to-[#0D5E00] text-white shadow-sm'
                    : 'bg-white border border-surface-border text-ebay-ink hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-4 w-4 text-ebay-muted absolute left-3 top-2" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search item, seller, or order #..."
                className="rounded-full border border-surface-border bg-white pl-9 pr-3 py-1.5 text-xs w-60"
              />
            </div>
            <select
              aria-label="Filter by time period"
              value={period}
              onChange={(e) => setPeriod(e.target.value as typeof period)}
              className="rounded-full border border-surface-border bg-white px-3 py-1.5 text-xs font-semibold"
            >
              <option value="all">See orders from: All Time</option>
              <option value="last_30_days">Last 30 Days</option>
              <option value="last_6_months">Last 6 Months</option>
              <option value="2026">Year 2026</option>
              <option value="2025">Year 2025</option>
            </select>
          </div>
        </div>
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-44 rounded-2xl bg-ebay-panel animate-pulse" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl bg-white border border-surface-border p-10 text-center space-y-3">
          <Package className="h-10 w-10 text-ebay-muted mx-auto" />
          <p className="font-bold text-ebay-ink">No purchases match this filter</p>
          <p className="text-xs text-ebay-muted">
            Try switching to &ldquo;All Purchases&rdquo; or &ldquo;All Time&rdquo;, or explore today&apos;s listings.
          </p>
          <Link
            href="/browse"
            className="inline-flex rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] px-5 py-2 text-xs font-bold text-white"
          >
            Browse Marketplace
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const progressStep = getProgressIndex(order.status);
            const showReceipt = expandedReceiptId === order.id;

            return (
              <article
                key={order.id}
                className="rounded-2xl bg-white border border-surface-border overflow-hidden shadow-sm"
              >
                {/* eBay-Style Order Top Header Bar */}
                <div className="bg-ebay-panel border-b border-surface-border px-5 py-3 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <div className="flex flex-wrap items-center gap-6">
                    <div>
                      <span className="text-[11px] uppercase tracking-wide text-ebay-muted block">Order Placed</span>
                      <strong className="text-ebay-ink">{formatDateLusaka(order.placedAt)}</strong>
                    </div>
                    <div>
                      <span className="text-[11px] uppercase tracking-wide text-ebay-muted block">Order Total</span>
                      <strong className="text-ebay-ink">{formatZmwClient(order.totalNgwee)}</strong>
                    </div>
                    <div>
                      <span className="text-[11px] uppercase tracking-wide text-ebay-muted block">Seller</span>
                      <span className="font-semibold text-ebay-ink inline-flex items-center gap-1">
                        {order.seller.displayName}
                        {order.seller.verified && <CheckCircle2 className="h-3.5 w-3.5 text-[#198A00]" />}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-ebay-muted">
                      Order #: <strong className="text-ebay-ink font-mono">{order.orderNumber}</strong>
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                        order.status === 'completed' || order.status === 'delivered'
                          ? 'bg-trust-50 text-trust-700'
                          : order.status === 'cancelled' || order.status === 'return_requested'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {formatOrderStatus(order.status)}
                    </span>
                  </div>
                </div>

                {/* Order Body: Left Items + Tracking, Right eBay Action Stack */}
                <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-9 space-y-4">
                    {/* Tracking & Handover Status */}
                    <div className="rounded-xl bg-surface-warm border border-surface-border p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-ebay-ink inline-flex items-center gap-1.5">
                          <Truck className="h-4 w-4 text-[#198A00]" />
                          {order.trackingNote || formatFulfilmentMethod(order.fulfilmentMethod)}
                        </span>
                        {order.handoverCode && order.status !== 'cancelled' && (
                          <span className="rounded-full bg-[#111111] text-[#EF7D00] font-mono text-[11px] font-bold px-3 py-0.5">
                            Handover Code: {order.handoverCode}
                          </span>
                        )}
                      </div>

                      {progressStep > 0 && (
                        <div className="grid grid-cols-4 gap-1.5 pt-1">
                          {['Placed', 'Ready / Transit', 'Delivered', 'Completed'].map((label, idx) => (
                            <div key={label} className="space-y-1">
                              <div
                                className={`h-1.5 rounded-full ${
                                  idx + 1 <= progressStep ? 'bg-[#198A00]' : 'bg-slate-200'
                                }`}
                              />
                              <span
                                className={`block text-[10px] font-semibold ${
                                  idx + 1 <= progressStep ? 'text-[#198A00]' : 'text-slate-400'
                                }`}
                              >
                                {label}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-4 text-[11px] text-ebay-muted pt-1">
                        <span>Payment: <strong className="text-ebay-ink">{formatPaymentStatus(order.paymentStatus)}</strong></span>
                        <span>Fulfilment: <strong className="text-ebay-ink">{formatFulfilmentMethod(order.fulfilmentMethod)}</strong></span>
                        {order.location.pickupPointName && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-[#198A00]" /> {order.location.pickupPointName}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Items List */}
                    <div className="divide-y divide-surface-border">
                      {order.items.map((item) => (
                        <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex gap-4 items-start">
                          <Link
                            href={`/listings/${item.listingSlug}`}
                            className="h-20 w-24 rounded-xl bg-ebay-panel border border-surface-border overflow-hidden shrink-0"
                          >
                            {item.imageUrl ? (
                              <img src={item.imageUrl} alt={item.title} className="h-full w-full object-cover" />
                            ) : (
                              <div className="h-full w-full flex items-center justify-center text-ebay-muted">
                                <Package className="h-6 w-6" />
                              </div>
                            )}
                          </Link>
                          <div className="flex-1 min-w-0 space-y-1">
                            <Link
                              href={`/listings/${item.listingSlug}`}
                              className="font-bold text-sm text-ebay-ink hover:underline line-clamp-2"
                            >
                              {item.title}
                            </Link>
                            <p className="text-xs text-ebay-muted">
                              Condition: {formatCondition(item.condition)} · Qty: {item.quantity} ·{' '}
                              <strong className="text-ebay-ink">{formatZmwClient(item.unitPriceNgwee)}</strong> each
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Existing Buyer Review */}
                    {order.review && (
                      <div className="rounded-xl bg-trust-50 border border-trust-100 p-3 text-xs space-y-1">
                        <div className="flex items-center gap-1 text-[#EF7D00] font-bold">
                          {Array.from({ length: order.review.rating }).map((_, i) => (
                            <Star key={i} className="h-3.5 w-3.5 fill-[#EF7D00] text-[#EF7D00]" />
                          ))}
                          <span className="text-trust-700 ml-1">Your Seller Feedback</span>
                        </div>
                        <p className="text-ebay-ink">{order.review.comment}</p>
                      </div>
                    )}

                    {/* Expandable ZMW Receipt */}
                    {showReceipt && (
                      <div className="rounded-xl bg-ebay-panel border border-surface-border p-4 text-xs space-y-1.5">
                        <p className="font-bold text-ebay-ink mb-2">Order Receipt &amp; ZMW Breakdown</p>
                        <div className="flex justify-between">
                          <span className="text-ebay-muted">Item Subtotal</span>
                          <span className="font-semibold">{formatZmwClient(order.itemSubtotalNgwee)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-ebay-muted">Delivery Fee</span>
                          <span className="font-semibold">{formatZmwClient(order.deliveryFeeNgwee)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-ebay-muted">Included Platform Fee (4%)</span>
                          <span className="font-semibold">{formatZmwClient(order.platformCommissionNgwee)}</span>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-surface-border font-bold text-sm text-ebay-ink">
                          <span>Total</span>
                          <span>{formatZmwClient(order.totalNgwee)}</span>
                        </div>
                      </div>
                    )}

                    {/* Inline Feedback Form */}
                    {reviewingOrderId === order.id && (
                      <form
                        onSubmit={(e) => handleSubmitReview(e, order.id)}
                        className="rounded-xl bg-surface-warm border border-surface-border p-4 space-y-3"
                      >
                        <p className="font-bold text-xs text-ebay-ink">Leave Seller Feedback</p>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => setReviewRating(n)}
                              className="p-1"
                              aria-label={`${n} stars`}
                            >
                              <Star
                                className={`h-5 w-5 ${
                                  n <= reviewRating ? 'fill-[#EF7D00] text-[#EF7D00]' : 'text-slate-300'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                        <textarea
                          required
                          minLength={4}
                          rows={2}
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder="Share your experience with the item condition and handover..."
                          className="w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="submit"
                            className="rounded-full bg-[#198A00] text-white px-4 py-1.5 text-xs font-bold"
                          >
                            Submit Feedback
                          </button>
                          <button
                            type="button"
                            onClick={() => setReviewingOrderId(null)}
                            className="rounded-full border border-surface-border bg-white px-4 py-1.5 text-xs font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Inline Return Form */}
                    {returningOrderId === order.id && (
                      <form
                        onSubmit={(e) => handleSubmitReturn(e, order.id)}
                        className="rounded-xl bg-red-50 border border-red-200 p-4 space-y-3"
                      >
                        <p className="font-bold text-xs text-red-900">Request a Return / Report an Issue</p>
                        <textarea
                          required
                          minLength={10}
                          rows={2}
                          value={returnReason}
                          onChange={(e) => setReturnReason(e.target.value)}
                          placeholder="Describe the discrepancy or issue with your order..."
                          className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="submit"
                            className="rounded-full bg-red-700 text-white px-4 py-1.5 text-xs font-bold"
                          >
                            Submit Return Request
                          </button>
                          <button
                            type="button"
                            onClick={() => setReturningOrderId(null)}
                            className="rounded-full border border-red-200 bg-white px-4 py-1.5 text-xs font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  {/* Right eBay-Style Action Buttons Stack */}
                  <div className="lg:col-span-3 flex flex-col gap-2">
                    {order.items[0] && (
                      <button
                        type="button"
                        onClick={() => {
                          const first = order.items[0]!;
                          addToCart({
                            id: first.listingId ?? first.id,
                            slug: first.listingSlug,
                            title: first.title,
                            priceNgwee: first.unitPriceNgwee,
                            imageUrl: first.imageUrl,
                            districtName: order.location.districtName ?? undefined,
                          });
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] hover:from-[#157500] hover:to-[#0A4A00] text-white text-xs font-bold py-2.5 px-4 shadow-sm transition"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" /> Buy It Again
                      </button>
                    )}

                    {['placed', 'awaiting_handover', 'in_transit', 'ready_for_pickup', 'delivered'].includes(
                      order.status
                    ) && (
                      <button
                        type="button"
                        onClick={() => handleConfirmDelivery(order.id, order.paymentStatus === 'protected_held')}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-[#198A00] text-[#198A00] hover:bg-trust-50 text-xs font-bold py-2 px-4 transition"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {order.paymentStatus === 'protected_held'
                          ? 'Confirm Receipt & Release Escrow'
                          : 'Confirm Receipt'}
                      </button>
                    )}

                    {(order.status === 'delivered' || order.status === 'completed') && !order.review && (
                      <button
                        type="button"
                        onClick={() => setReviewingOrderId(order.id)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-full border border-surface-border bg-white hover:bg-ebay-panel text-ebay-ink text-xs font-semibold py-2 px-4 transition"
                      >
                        <Star className="h-3.5 w-3.5 text-[#EF7D00]" /> Leave Feedback
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedReceiptId(showReceipt ? null : order.id)}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-full border border-surface-border bg-white hover:bg-ebay-panel text-ebay-ink text-xs font-semibold py-2 px-4 transition"
                    >
                      <Receipt className="h-3.5 w-3.5" /> {showReceipt ? 'Hide Receipt' : 'View Order Receipt'}
                    </button>

                    {['ready_for_pickup', 'delivered', 'completed'].includes(order.status) && (
                      <button
                        type="button"
                        onClick={() => setReturningOrderId(order.id)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-full border border-surface-border bg-white hover:bg-red-50 hover:text-red-700 text-ebay-muted text-xs font-semibold py-2 px-4 transition"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Return Item
                      </button>
                    )}

                    {['placed', 'awaiting_handover'].includes(order.status) && (
                      <button
                        type="button"
                        onClick={() => handleCancelOrder(order.id)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-full border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold py-2 px-4 transition"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Cancel Order
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
