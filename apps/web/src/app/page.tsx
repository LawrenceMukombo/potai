'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Heart,
  MapPin,
  Package,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';
import { formatCondition } from '@/lib/labels';
import { useLowDataMode, useShopState } from '@/components/AppShell';
import { HeroCarousel } from '@/components/HeroCarousel';
import { AiSmartSearchBox } from '@/components/AiSmartSearchBox';
import { AiRecommendationsStrip } from '@/components/AiRecommendationsStrip';

interface ListingSummary {
  id: string;
  slug: string;
  title: string;
  summary: string;
  condition: string;
  listingType?: 'fixed_price' | 'offer_enabled' | 'auction_bid' | 'inquiry_only';
  priceNgwee: number;
  startingBidNgwee?: number | null;
  currentBidNgwee?: number | null;
  bidCount?: number;
  inspectionEligible: boolean;
  protectedPaymentAvailable: boolean;
  category: { slug: string; name: string };
  location: { districtCode: string; districtName: string; pickupPointName: string | null };
  seller: { displayName: string; identityVerifiedBadge: boolean };
  primaryMedia: { url: string; altText: string } | null;
}

interface CategoryItem {
  slug: string;
  name: string;
  checkoutEnabled: boolean;
  activeListingCount: number;
}

const CATEGORY_THUMBNAILS: Record<string, string> = {
  electronics: '/images/listings/business-laptop-i5.jpg',
  'home-living': '/images/listings/three-seater-sofa.jpg',
  'solar-energy': '/images/listings/solar-inverter-5kva.jpg',
  agriculture: '/images/listings/farm-eggs-tray.jpg',
  'hardware-tools': '/images/listings/cordless-drill-kit.jpg',
  education: '/images/listings/timber-study-desk.jpg',
};

export default function HomePage() {
  const { lowDataMode } = useLowDataMode();
  const { toggleWatchlist, isWatched } = useShopState();
  const [listings, setListings] = useState<ListingSummary[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ items: ListingSummary[] }>('/listings?pageSize=8'),
      apiFetch<{ categories: CategoryItem[] }>('/categories'),
    ])
      .then(([listRes, catRes]) => {
        if (!active) return;
        setListings(listRes.data.items);
        setCategories(catRes.data.categories.slice(0, 6));
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err.message || 'Unable to load marketplace catalogue.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-10">
      {/* Auto-Playing eBay-Style Moving Hero Carousel */}
      <HeroCarousel />

      {/* AI Smart Search across Products, Real Estate & Services */}
      <AiSmartSearchBox />

      {/* eBay Signature Circular Category Bubbles */}
      <section aria-labelledby="categories-heading" className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 id="categories-heading" className="text-xl sm:text-2xl font-bold text-ebay-ink">
            Explore Popular Categories
          </h2>
          <Link href="/browse" className="text-sm font-semibold text-ebay-ink hover:underline inline-flex items-center gap-1">
            See all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-4">
          {categories.map((cat) => {
            const thumb = CATEGORY_THUMBNAILS[cat.slug];
            return (
              <Link
                key={cat.slug}
                href={`/browse?category=${cat.slug}`}
                className="group flex flex-col items-center text-center gap-2.5"
              >
                <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-full bg-ebay-panel border border-surface-border overflow-hidden flex items-center justify-center group-hover:ring-2 group-hover:ring-ebay-blue transition">
                  {!lowDataMode && thumb ? (
                    <img
                      src={thumb}
                      alt={cat.name}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                  ) : (
                    <Tag className="h-7 w-7 text-ebay-blue" />
                  )}
                </div>
                <span className="text-xs sm:text-sm font-semibold text-ebay-ink group-hover:underline leading-snug">
                  {cat.name}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Featured Deals Product Grid */}
      <section aria-labelledby="featured-heading" className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 id="featured-heading" className="text-xl sm:text-2xl font-bold text-ebay-ink">
              Today&apos;s Featured Finds
            </h2>
            <p className="text-xs text-ebay-muted mt-0.5">
              Verified local items in Solwezi, Manyama, and Kalumbila · All prices in ZMW
            </p>
          </div>
          <Link href="/browse" className="text-sm font-semibold text-ebay-ink hover:underline inline-flex items-center gap-1">
            View all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5" aria-busy="true">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-72 rounded-2xl bg-ebay-panel animate-pulse" />
            ))}
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">
            <p className="font-semibold">Unable to load listings</p>
            <p className="text-xs mt-1">{error}</p>
          </div>
        )}

        {!loading && !error && listings.length === 0 && (
          <div className="rounded-2xl bg-ebay-panel border border-surface-border p-10 text-center text-sm text-ebay-muted">
            No active listings available yet. Visit the Seller Hub to list your first item.
          </div>
        )}

        {!loading && !error && listings.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {listings.map((item) => (
              <Link
                key={item.id}
                href={`/listings/${item.slug}`}
                className="group flex flex-col bg-white rounded-2xl border border-transparent hover:border-surface-border hover:shadow-md transition overflow-hidden"
              >
                {!lowDataMode && (
                  <div className="relative aspect-[4/3] w-full rounded-2xl bg-ebay-panel overflow-hidden">
                    {item.primaryMedia?.url ? (
                      <img
                        src={item.primaryMedia.url}
                        alt={item.primaryMedia.altText || item.title}
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-ebay-muted">
                        <Package className="h-9 w-9" />
                      </div>
                    )}
                    {item.inspectionEligible && (
                      <span className="absolute bottom-2.5 left-2.5 rounded-full bg-white/95 text-ebay-emerald text-[11px] font-bold px-2.5 py-0.5 shadow-sm">
                        Inspectable
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={isWatched(item.id) ? 'Remove from watchlist' : 'Save to watchlist'}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        toggleWatchlist({
                          id: item.id,
                          slug: item.slug,
                          title: item.title,
                          priceNgwee: item.priceNgwee,
                          imageUrl: item.primaryMedia?.url ?? null,
                          districtName: item.location.districtName,
                        });
                      }}
                      className="absolute top-2.5 right-2.5 h-8 w-8 rounded-full bg-white/90 hover:bg-white shadow flex items-center justify-center transition"
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          isWatched(item.id) ? 'fill-[#DE2010] text-[#DE2010]' : 'text-ebay-ink'
                        }`}
                      />
                    </button>
                  </div>
                )}

                <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2">
                  <div>
                    <h3 className="text-sm font-medium text-ebay-ink group-hover:underline line-clamp-2 leading-snug">
                      {item.title}
                    </h3>
                    {item.listingType === 'auction_bid' ? (
                      <div className="mt-1.5 flex items-baseline gap-2">
                        <p className="text-lg font-extrabold text-ebay-ink">
                          {formatZmwClient(item.currentBidNgwee ?? item.startingBidNgwee ?? item.priceNgwee)}
                        </p>
                        <span className="rounded-full bg-gradient-to-r from-[#DE2010] to-[#EF7D00] text-white text-[10px] font-bold px-2 py-0.5">
                          Auction{item.bidCount ? ` · ${item.bidCount} bids` : ''}
                        </span>
                      </div>
                    ) : (
                      <div className="mt-1.5 flex items-baseline gap-2">
                        <p className="text-lg font-extrabold text-ebay-ink">{formatZmwClient(item.priceNgwee)}</p>
                        {item.listingType === 'offer_enabled' && (
                          <span className="text-[11px] font-semibold text-[#EF7D00]">or Best Offer</span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="space-y-1 text-xs text-ebay-muted pt-1">
                    <p className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {item.location.districtName} · {formatCondition(item.condition)}
                      </span>
                    </p>
                    {item.seller.identityVerifiedBadge && (
                      <p className="inline-flex items-center gap-1 text-ebay-emerald font-semibold">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Verified Seller
                      </p>
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* AI Picks — Items You May Be Interested In */}
      <AiRecommendationsStrip
        title="Items You May Be Interested In"
        subtitle="AI-curated picks based on your interests, saved searches, and trending local deals"
        limit={8}
      />

      {/* Clean eBay-Style Trust & Protection Strip with Subtle Zambian Gradient Accents */}
      <section className="rounded-3xl bg-gradient-to-br from-[#F7FBF6] via-[#F7F7F7] to-[#FFF9F2] border border-surface-border p-6 sm:p-8 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="space-y-1.5">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#198A00] to-[#0D5E00] text-white mb-1 shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h3 className="font-bold text-ebay-ink">Verified Identity Gate</h3>
          <p className="text-xs text-ebay-muted leading-relaxed">
            Every active seller passes server-enforced identity, mobile SIM ownership, and supervised review checks.
          </p>
        </div>
        <div className="space-y-1.5">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#DE2010] to-[#EF7D00] text-white mb-1 shadow-sm">
            <MapPin className="h-5 w-5" />
          </div>
          <h3 className="font-bold text-ebay-ink">Local Inspection Desk</h3>
          <p className="text-xs text-ebay-muted leading-relaxed">
            Inspect eligible electronics, solar gear, and tools at our Solwezi collection point before completing handover.
          </p>
        </div>
        <div className="space-y-1.5">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#111111] to-[#333333] text-[#EF7D00] mb-1 shadow-sm">
            <Tag className="h-5 w-5" />
          </div>
          <h3 className="font-bold text-ebay-ink">Transparent ZMW Pricing</h3>
          <p className="text-xs text-ebay-muted leading-relaxed">
            Clear Kwacha pricing with upfront delivery and fee breakdowns—zero hidden charges or private phone exposure.
          </p>
        </div>
      </section>
    </div>
  );
}
