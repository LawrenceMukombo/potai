'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Gavel,
  Handshake,
  Heart,
  MapPin,
  Maximize2,
  MessageSquare,
  Package,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Store,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';
import { formatCondition, formatSellingFormat } from '@/lib/labels';
import { AiRecommendationsStrip } from '@/components/AiRecommendationsStrip';
import { useShopState } from '@/components/AppShell';

interface ListingDetail {
  id: string;
  slug: string;
  title: string;
  description: string;
  condition: string;
  listingType: 'fixed_price' | 'offer_enabled' | 'auction_bid' | 'inquiry_only';
  priceNgwee: number;
  startingBidNgwee?: number | null;
  currentBidNgwee?: number | null;
  bidIncrementNgwee?: number;
  auctionEndsAt?: string | null;
  minOfferNgwee?: number | null;
  bids?: Array<{ id: string; amountNgwee: number; bidderName: string; createdAt: string }>;
  quantityAvailable: number;
  knownDefects: string | null;
  warrantyTerms: string | null;
  returnTerms: string | null;
  inspectionEligible: boolean;
  protectedPaymentAvailable: boolean;
  protectionNotice: string;
  category: { slug?: string; name: string; checkoutEnabled: boolean };
  location: {
    districtName: string;
    pickupPoint: { name: string; addressSummary: string } | null;
  };
  seller: { id?: string; displayName: string; identityVerifiedBadge: boolean };
  media: Array<{ id: string; url: string; altText: string }>;
  feeEstimateWithStandardSolweziDelivery: {
    itemSubtotalNgwee: number;
    deliveryFeeNgwee: number;
    buyerTotalNgwee: number;
    platformCommissionNgwee: number;
    sellerProceedsNgwee: number;
    commissionBps: number;
    notes: string;
  };
}

export default function ListingDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const { addToCart, toggleWatchlist, isWatched } = useShopState();

  const [listing, setListing] = useState<ListingDetail | null>(null);
  const [selectedMediaIdx, setSelectedMediaIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [canEdit, setCanEdit] = useState(false);

  const [buyError, setBuyError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [bidAmountZmw, setBidAmountZmw] = useState('');
  const [placingBid, setPlacingBid] = useState(false);
  const [showOfferBox, setShowOfferBox] = useState(false);
  const [offerAmountZmw, setOfferAmountZmw] = useState('');
  const [offerMessage, setOfferMessage] = useState('');
  const [sendingOffer, setSendingOffer] = useState(false);
  const [showMsgBox, setShowMsgBox] = useState(false);
  const [msgBody, setMsgBody] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params?.slug) return;
    setLoading(true);
    Promise.all([
      apiFetch<ListingDetail>(`/listings/${params.slug}`),
      apiFetch<{ id: string; roles: string[] }>('/auth/me').catch(() => null),
    ])
      .then(([listRes, meRes]) => {
        setListing(listRes.data);
        if (meRes?.data) {
          const isAdmin =
            meRes.data.roles.includes('superadmin') ||
            meRes.data.roles.includes('config_admin') ||
            meRes.data.roles.includes('moderator');
          const isOwner = Boolean(listRes.data.seller.id && meRes.data.id === listRes.data.seller.id);
          setCanEdit(isAdmin || isOwner);
        }
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [params?.slug]);

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 h-[460px] rounded-3xl bg-ebay-panel animate-pulse" />
        <div className="lg:col-span-5 h-[460px] rounded-3xl bg-ebay-panel animate-pulse" />
      </div>
    );
  }

  if (error || !listing) {
    return (
      <div className="space-y-4">
        <Link href="/browse" className="inline-flex items-center gap-1 text-sm text-[#198A00] hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to search results
        </Link>
        <div role="alert" className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">
          {error || 'Listing not found.'}
        </div>
      </div>
    );
  }

  const fee = listing.feeEstimateWithStandardSolweziDelivery;
  const mediaList = listing.media && listing.media.length > 0 ? listing.media : [];
  const activeMedia = mediaList[selectedMediaIdx] ?? mediaList[0] ?? null;
  const watched = isWatched(listing.id);
  const sellerInitials = listing.seller.displayName
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const currentBid = listing.currentBidNgwee ?? listing.startingBidNgwee ?? listing.priceNgwee;
  const minNextBidNgwee = currentBid + (listing.bidIncrementNgwee ?? 5000);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2500);
    } catch {
      setShareCopied(false);
    }
  };

  const handleBuyItNow = () => {
    addToCart({
      id: listing.id,
      slug: listing.slug,
      title: listing.title,
      priceNgwee: listing.priceNgwee,
      imageUrl: activeMedia?.url ?? null,
      districtName: listing.location.districtName,
      sellerId: listing.seller.id,
      sellerName: listing.seller.displayName,
    });
    router.push('/checkout');
  };

  const handleAddToCart = () => {
    addToCart({
      id: listing.id,
      slug: listing.slug,
      title: listing.title,
      priceNgwee: listing.priceNgwee,
      imageUrl: activeMedia?.url ?? null,
      districtName: listing.location.districtName,
      sellerId: listing.seller.id,
      sellerName: listing.seller.displayName,
    });
    setActionSuccess('Added to your shopping cart.');
  };

  const handlePlaceBid = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuyError(null);
    setActionSuccess(null);
    setPlacingBid(true);
    try {
      const ngwee = Math.round(Number(bidAmountZmw) * 100);
      const res = await apiFetch<{ currentBidNgwee: number }>(`/listings/${listing.id}/bids`, {
        method: 'POST',
        body: JSON.stringify({ amountNgwee: ngwee }),
      });
      setActionSuccess(`Bid placed! Current high bid is now ${formatZmwClient(res.data.currentBidNgwee)}.`);
      setBidAmountZmw('');
      const refreshed = await apiFetch<ListingDetail>(`/listings/${listing.slug}`);
      setListing(refreshed.data);
    } catch (err) {
      setBuyError(err instanceof Error ? err.message : 'Unable to place bid.');
    } finally {
      setPlacingBid(false);
    }
  };

  const handleSubmitOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuyError(null);
    setActionSuccess(null);
    setSendingOffer(true);
    try {
      const ngwee = Math.round(Number(offerAmountZmw) * 100);
      await apiFetch(`/listings/${listing.id}/offers`, {
        method: 'POST',
        body: JSON.stringify({
          offerAmountNgwee: ngwee,
          quantity: 1,
          buyerMessage: offerMessage.trim() || undefined,
        }),
      });
      setActionSuccess('Your offer has been sent to the verified seller!');
      setShowOfferBox(false);
      setOfferAmountZmw('');
      setOfferMessage('');
    } catch (err) {
      setBuyError(err instanceof Error ? err.message : 'Unable to submit offer.');
    } finally {
      setSendingOffer(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listing.seller.id) return;
    setBuyError(null);
    setActionSuccess(null);
    setSendingMsg(true);
    try {
      await apiFetch('/messages', {
        method: 'POST',
        body: JSON.stringify({
          recipientId: listing.seller.id,
          listingId: listing.id,
          body: msgBody.trim(),
        }),
      });
      setActionSuccess('Message sent safely via Potai moderated inbox.');
      setShowMsgBox(false);
      setMsgBody('');
    } catch (err) {
      setBuyError(err instanceof Error ? err.message : 'Sign in to message the seller.');
    } finally {
      setSendingMsg(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Breadcrumb Bar + Seller/Admin Quick Edit */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-ebay-muted">
          <Link href="/browse" className="inline-flex items-center gap-1 font-semibold text-[#198A00] hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to results
          </Link>
          <span>/</span>
          <Link href={`/browse?category=${listing.category.slug ?? ''}`} className="hover:underline">
            {listing.category.name}
          </Link>
          <span>/</span>
          <span className="text-ebay-ink truncate max-w-[260px]">{listing.title}</span>
        </nav>

        {canEdit && (
          <Link
            href={`/seller/listings?edit=${listing.id}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] hover:bg-black text-white text-xs font-bold px-4 py-1.5 shadow-sm"
          >
            <Edit3 className="h-3.5 w-3.5" /> Edit This Listing
          </Link>
        )}
      </div>

      {/* eBay-Style 2-Column Product Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN (7 cols): Vertical Thumbnails + Main Photo Stage + Share */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-col-reverse sm:flex-row gap-3">
            {/* Vertical Thumbnail Rail (eBay Style) */}
            {mediaList.length > 0 && (
              <div className="flex sm:flex-col gap-2 overflow-x-auto sm:overflow-y-auto sm:max-h-[480px] sm:w-20 shrink-0">
                {mediaList.map((m, idx) => (
                  <button
                    key={m.id || idx}
                    type="button"
                    onClick={() => setSelectedMediaIdx(idx)}
                    className={`w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border-2 shrink-0 bg-ebay-panel transition ${
                      selectedMediaIdx === idx
                        ? 'border-ebay-ink ring-2 ring-[#198A00]/30'
                        : 'border-surface-border hover:border-slate-400 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <img src={m.url} alt={m.altText || `Thumb ${idx + 1}`} className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {/* Main Large Photo Stage with < > Arrows, Top Badges, Zoom & Heart */}
            <div className="relative flex-1 rounded-3xl bg-[#F4F4F4] border border-surface-border overflow-hidden aspect-[4/3] flex items-center justify-center group">
              {activeMedia ? (
                <img
                  src={activeMedia.url}
                  alt={activeMedia.altText || listing.title}
                  className="h-full w-full object-contain bg-[#F4F4F4]"
                />
              ) : (
                <Package className="h-16 w-16 text-ebay-muted" />
              )}

              {/* Top-left eBay-style Urgency Pill */}
              <div className="absolute top-3.5 left-3.5 flex flex-wrap gap-1.5">
                <span className="rounded-md bg-[#DE2010] text-white text-[11px] font-extrabold uppercase tracking-wide px-2.5 py-1 shadow">
                  {listing.listingType === 'auction_bid'
                    ? `LIVE AUCTION · ${listing.bids?.length ?? 0} BIDS`
                    : listing.inspectionEligible
                      ? 'INSPECTABLE AT ZACHI DESK'
                      : 'VERIFIED LOCAL ITEM'}
                </span>
              </div>

              {/* Top-right Zoom & Watchlist Heart Pill */}
              <div className="absolute top-3.5 right-3.5 flex items-center gap-2">
                {activeMedia && (
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    aria-label="Expand full screen photo"
                    className="h-9 w-9 rounded-full bg-white/95 hover:bg-white border border-surface-border shadow flex items-center justify-center text-ebay-ink"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    toggleWatchlist({
                      id: listing.id,
                      slug: listing.slug,
                      title: listing.title,
                      priceNgwee: listing.priceNgwee,
                      imageUrl: activeMedia?.url ?? null,
                      districtName: listing.location.districtName,
                    })
                  }
                  aria-label="Toggle Watchlist"
                  className="h-9 px-3 rounded-full bg-white/95 hover:bg-white border border-surface-border shadow inline-flex items-center gap-1.5 text-xs font-bold text-ebay-ink"
                >
                  <Heart className={`h-4 w-4 ${watched ? 'fill-[#DE2010] text-[#DE2010]' : 'text-ebay-ink'}`} />
                </button>
              </div>

              {/* Prev / Next Navigation Arrows */}
              {mediaList.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous photo"
                    onClick={() => setSelectedMediaIdx((i) => (i === 0 ? mediaList.length - 1 : i - 1))}
                    className="absolute left-3 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/90 hover:bg-white border border-surface-border shadow flex items-center justify-center text-ebay-ink"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next photo"
                    onClick={() => setSelectedMediaIdx((i) => (i === mediaList.length - 1 ? 0 : i + 1))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/90 hover:bg-white border border-surface-border shadow flex items-center justify-center text-ebay-ink"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Share Button Row */}
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex items-center gap-1.5 rounded-full border border-surface-border bg-white hover:bg-ebay-panel px-4 py-1.5 text-xs font-semibold text-ebay-ink"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{shareCopied ? 'Link copied!' : 'Share'}</span>
            </button>
            <span className="text-xs text-ebay-muted">
              {formatSellingFormat(listing.listingType)} · Qty available: <strong>{listing.quantityAvailable}</strong>
            </span>
          </div>
        </div>

        {/* RIGHT COLUMN (5 cols): eBay Buy Box */}
        <div className="lg:col-span-5 space-y-5">
          {/* Title */}
          <h1 className="text-xl sm:text-2xl font-extrabold text-ebay-ink leading-snug">{listing.title}</h1>

          {/* Seller Profile Row (Exact eBay layout) */}
          <div className="flex items-center justify-between gap-3 py-3 border-y border-surface-border">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-full bg-gradient-to-br from-[#198A00] to-[#0F5C00] text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                {sellerInitials || 'PT'}
              </div>
              <div className="min-w-0 text-xs">
                <div className="flex items-center gap-1.5">
                  <Link
                    href={listing.seller.id ? `/sellers/${listing.seller.id}` : '/browse'}
                    className="font-bold text-ebay-ink hover:underline truncate"
                  >
                    {listing.seller.displayName}
                  </Link>
                  {listing.seller.identityVerifiedBadge && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#198A00] shrink-0" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-ebay-muted mt-0.5">
                  <span className="font-semibold text-[#198A00]">100% Verified KYC</span>
                  <span>·</span>
                  <Link
                    href={listing.seller.id ? `/sellers/${listing.seller.id}` : '/browse'}
                    className="underline hover:text-ebay-ink"
                  >
                    Seller&apos;s other items
                  </Link>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => setShowMsgBox((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-full border border-surface-border px-2.5 py-0.5 text-[11px] font-semibold text-ebay-ink hover:bg-ebay-panel"
                  >
                    <MessageSquare className="h-3 w-3" /> Message
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Inline Moderated Seller Message Box */}
          {showMsgBox && (
            <form onSubmit={handleSendMessage} className="rounded-2xl border border-surface-border bg-ebay-panel/50 p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-ebay-ink">Message {listing.seller.displayName}</p>
              <textarea
                required
                minLength={5}
                rows={2}
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="Ask about condition, specs, or inspection timing (phone numbers auto-protected)..."
                className="w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={sendingMsg}
                className="rounded-full bg-[#198A00] text-white text-xs font-bold px-4 py-1.5"
              >
                {sendingMsg ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          )}

          {/* Price & Condition */}
          <div className="space-y-1.5">
            {listing.listingType === 'auction_bid' ? (
              <div>
                <p className="text-xs font-semibold text-ebay-muted uppercase">Current Bid</p>
                <div className="flex items-baseline gap-2.5">
                  <p className="text-3xl font-black text-ebay-ink">{formatZmwClient(currentBid)}</p>
                  <span className="text-xs font-bold text-[#DE2010]">
                    {listing.bids?.length ?? 0} bids · Min next: {formatZmwClient(minNextBidNgwee)}
                  </span>
                </div>
                {listing.auctionEndsAt && (
                  <p className="inline-flex items-center gap-1 text-xs text-ebay-muted mt-1">
                    <Clock className="h-3.5 w-3.5" /> Ends {new Date(listing.auctionEndsAt).toLocaleString()}
                  </p>
                )}
              </div>
            ) : (
              <div>
                <div className="flex items-baseline gap-2">
                  <p className="text-3xl font-black text-ebay-ink">{formatZmwClient(listing.priceNgwee)}</p>
                  {listing.listingType === 'offer_enabled' && (
                    <span className="text-xs font-semibold text-ebay-muted">or Best Offer</span>
                  )}
                </div>
                <p className="text-xs text-ebay-muted">
                  Transparent local ZMW pricing · Includes 4% platform protection breakdown below
                </p>
              </div>
            )}

            <p className="text-sm text-ebay-ink pt-2">
              <span className="text-ebay-muted">Condition:</span>{' '}
              <strong className="font-bold">{formatCondition(listing.condition)}</strong>
            </p>
          </div>

          {buyError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              {buyError}
            </div>
          )}
          {actionSuccess && (
            <div className="rounded-xl border border-[#198A00]/30 bg-trust-50 px-3.5 py-2.5 text-xs font-semibold text-[#198A00]">
              {actionSuccess}
            </div>
          )}

          {/* Stacked Full-Width Pill Action Buttons (Exact eBay Hierarchy) */}
          <div className="space-y-2.5">
            {listing.listingType === 'auction_bid' ? (
              <form onSubmit={handlePlaceBid} className="space-y-2">
                <div className="flex gap-2">
                  <input
                    required
                    type="number"
                    min={Math.ceil(minNextBidNgwee / 100)}
                    value={bidAmountZmw}
                    onChange={(e) => setBidAmountZmw(e.target.value)}
                    placeholder={`Enter K${Math.ceil(minNextBidNgwee / 100).toLocaleString()} or more`}
                    className="flex-1 rounded-full border border-surface-border px-4 py-2.5 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={placingBid}
                    className="rounded-full bg-gradient-to-r from-[#198A00] to-[#0F6B00] hover:opacity-95 text-white font-bold text-sm px-6 py-2.5 inline-flex items-center gap-1.5 shadow-sm"
                  >
                    <Gavel className="h-4 w-4" /> {placingBid ? 'Bidding...' : 'Place Bid'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleBuyItNow}
                  className="w-full rounded-full bg-gradient-to-r from-[#198A00] to-[#0F6B00] hover:from-[#157500] hover:to-[#0A4D00] text-white font-bold text-sm py-3 shadow-sm transition"
                >
                  Buy It Now
                </button>
                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="w-full rounded-full border-2 border-[#198A00] text-[#198A00] hover:bg-trust-50 font-bold text-sm py-2.5 inline-flex items-center justify-center gap-2 transition"
                >
                  <ShoppingCart className="h-4 w-4" /> Add to cart
                </button>
                {listing.listingType === 'offer_enabled' && (
                  <button
                    type="button"
                    onClick={() => setShowOfferBox((v) => !v)}
                    className="w-full rounded-full border border-ebay-ink/30 text-ebay-ink hover:bg-ebay-panel font-bold text-sm py-2.5 inline-flex items-center justify-center gap-2 transition"
                  >
                    <Handshake className="h-4 w-4 text-[#EF7D00]" /> Make offer
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() =>
                toggleWatchlist({
                  id: listing.id,
                  slug: listing.slug,
                  title: listing.title,
                  priceNgwee: listing.priceNgwee,
                  imageUrl: activeMedia?.url ?? null,
                  districtName: listing.location.districtName,
                })
              }
              className="w-full rounded-full border border-surface-border text-ebay-ink hover:bg-ebay-panel font-semibold text-sm py-2.5 inline-flex items-center justify-center gap-2 transition"
            >
              <Heart className={`h-4 w-4 ${watched ? 'fill-[#DE2010] text-[#DE2010]' : ''}`} />
              <span>{watched ? 'Saved in Watchlist' : 'Add to Watchlist'}</span>
            </button>
          </div>

          {/* Inline Make an Offer Form */}
          {showOfferBox && (
            <form onSubmit={handleSubmitOffer} className="rounded-2xl border border-[#EF7D00]/40 bg-amber-50/40 p-4 space-y-2.5">
              <p className="text-xs font-extrabold text-ebay-ink">Submit Your Best Offer (ZMW)</p>
              <input
                required
                type="number"
                min={10}
                value={offerAmountZmw}
                onChange={(e) => setOfferAmountZmw(e.target.value)}
                placeholder={
                  listing.minOfferNgwee
                    ? `Minimum K${Math.round(listing.minOfferNgwee / 100).toLocaleString()}`
                    : 'Enter your offer in ZMW'
                }
                className="w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-sm"
              />
              <input
                value={offerMessage}
                onChange={(e) => setOfferMessage(e.target.value)}
                placeholder="Optional note to seller..."
                className="w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={sendingOffer}
                className="w-full rounded-full bg-[#EF7D00] hover:bg-[#d96f00] text-white font-bold text-xs py-2"
              >
                {sendingOffer ? 'Submitting Offer...' : 'Send Offer to Seller'}
              </button>
            </form>
          )}

          {/* eBay "People want this" Interest Box */}
          <div className="rounded-2xl bg-ebay-panel/70 border border-surface-border px-4 py-3 flex items-center gap-3 text-xs">
            <Zap className="h-4 w-4 text-[#EF7D00] shrink-0" />
            <p className="text-ebay-ink">
              <strong>People want this.</strong> Verified local listing in{' '}
              <strong>{listing.location.districtName}</strong> with Potai SecureTrade identity checks.
            </p>
          </div>

          {/* Shipping, Returns, and Payments (Exact eBay Table) */}
          <div className="space-y-3 pt-2 border-t border-surface-border text-xs">
            <h2 className="font-extrabold text-sm text-ebay-ink">Shipping, returns, and payments</h2>
            <div className="grid grid-cols-12 gap-y-2.5">
              <span className="col-span-3 text-ebay-muted font-medium">Delivery:</span>
              <div className="col-span-9 space-y-0.5 text-ebay-ink">
                <p className="font-bold">
                  {formatZmwClient(fee.deliveryFeeNgwee)} standard local delivery ·{' '}
                  <span className="text-[#198A00]">Free pickup at Zachi Desk</span>
                </p>
                <p className="text-ebay-muted">
                  Located in: <strong>{listing.location.districtName}, North-Western Province, Zambia</strong>
                </p>
              </div>

              <span className="col-span-3 text-ebay-muted font-medium">Returns:</span>
              <div className="col-span-9 text-ebay-ink">
                {listing.returnTerms || 'Eligible for supervised inspection & return if misdescribed at handover.'}
              </div>

              <span className="col-span-3 text-ebay-muted font-medium">Payments:</span>
              <div className="col-span-9 flex flex-wrap gap-1.5">
                {['MTN MoMo', 'Airtel Money', 'Zamtel Kwacha', 'Pay at Collection', 'VISA / Card'].map((pm) => (
                  <span
                    key={pm}
                    className="rounded-md border border-surface-border bg-white px-2 py-0.5 text-[10px] font-bold text-ebay-ink"
                  >
                    {pm}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Shop with Confidence */}
          <div className="rounded-2xl border border-[#198A00]/25 bg-trust-50/50 p-4 flex items-start gap-3 text-xs">
            <ShieldCheck className="h-5 w-5 text-[#198A00] shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold text-ebay-ink">Potai SecureTrade Protection</p>
              <p className="text-ebay-muted mt-0.5">{listing.protectionNotice}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Similar Items (Right below main showcase, eBay style) */}
      <AiRecommendationsStrip
        listingId={listing.id}
        title="Similar Items"
        subtitle="AI-matched by category, ZMW price proximity, and district"
        limit={4}
      />

      {/* Full Item Description & Specifications */}
      <div className="rounded-3xl border border-surface-border bg-white p-6 space-y-4">
        <h2 className="text-base font-extrabold text-ebay-ink flex items-center gap-2">
          <Store className="h-4 w-4 text-[#198A00]" /> Item Description &amp; Details
        </h2>
        <p className="text-sm text-ebay-ink leading-relaxed whitespace-pre-line">{listing.description}</p>
        {listing.knownDefects && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              <strong>Declared Notes / Defects:</strong> {listing.knownDefects}
            </span>
          </div>
        )}
        <div className="pt-3 border-t border-surface-border flex flex-wrap items-center justify-between gap-2 text-xs text-ebay-muted">
          <span>
            <MapPin className="h-3.5 w-3.5 inline mr-1 text-[#EF7D00]" />
            Collection Point: {listing.location.pickupPoint?.name ?? 'Arranged Local Handover'}
          </span>
          <span>
            Transparent Fee Breakdown: Buyer Total {formatZmwClient(fee.buyerTotalNgwee)} · Platform Fee{' '}
            {formatZmwClient(fee.platformCommissionNgwee)} · Seller Receives {formatZmwClient(fee.sellerProceedsNgwee)}
          </span>
        </div>
      </div>

      {/* Fullscreen Image Lightbox */}
      {lightboxOpen && activeMedia && (
        <div
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close fullscreen preview"
            className="absolute top-4 right-4 rounded-full bg-white/15 hover:bg-white/25 text-white p-2"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={activeMedia.url}
            alt={listing.title}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[92vw] object-contain rounded-2xl shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
