'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Heart, MapPin, Package, Search, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';
import { formatCondition, formatSellingFormat } from '@/lib/labels';
import { useShopState } from '@/components/AppShell';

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
  category: { slug: string; name: string };
  location: { districtCode: string; districtName: string };
  seller: { displayName: string; identityVerifiedBadge: boolean };
  primaryMedia: { url: string; altText: string } | null;
}

interface District {
  code: string;
  name: string;
  isActive: boolean;
}

interface Category {
  slug: string;
  name: string;
}

function BrowseContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { toggleWatchlist, isWatched } = useShopState();

  const [q, setQ] = useState(searchParams.get('q') ?? '');
  const [district, setDistrict] = useState(searchParams.get('district') ?? '');
  const [category, setCategory] = useState(searchParams.get('category') ?? '');
  const [condition, setCondition] = useState(searchParams.get('condition') ?? '');
  const [listingType, setListingType] = useState(searchParams.get('listingType') ?? '');
  const [minPriceZmw, setMinPriceZmw] = useState(searchParams.get('minPriceZmw') ?? '');
  const [maxPriceZmw, setMaxPriceZmw] = useState(searchParams.get('maxPriceZmw') ?? '');
  const [sort, setSort] = useState(searchParams.get('sort') ?? 'newest');
  const [inspectionOnly, setInspectionOnly] = useState(searchParams.get('inspectionEligible') === 'true');

  const [districts, setDistricts] = useState<District[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<ListingSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Sync state when URL changes (e.g. clicking sidebar or header links)
  useEffect(() => {
    setQ(searchParams.get('q') ?? '');
    setDistrict(searchParams.get('district') ?? '');
    setCategory(searchParams.get('category') ?? '');
    setCondition(searchParams.get('condition') ?? '');
    setListingType(searchParams.get('listingType') ?? '');
    setMinPriceZmw(searchParams.get('minPriceZmw') ?? '');
    setMaxPriceZmw(searchParams.get('maxPriceZmw') ?? '');
    setSort(searchParams.get('sort') ?? 'newest');
    setInspectionOnly(searchParams.get('inspectionEligible') === 'true');
  }, [searchParams]);

  useEffect(() => {
    Promise.all([
      apiFetch<{ districts: District[] }>('/geography/districts?activeOnly=true'),
      apiFetch<{ categories: Category[] }>('/categories'),
    ])
      .then(([d, c]) => {
        setDistricts(d.data.districts);
        setCategories(c.data.categories);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams();
    if (q.trim()) qs.set('q', q.trim());
    if (district) qs.set('district', district);
    if (category) qs.set('category', category);
    if (condition) qs.set('condition', condition);
    if (listingType) qs.set('listingType', listingType);
    if (minPriceZmw && !Number.isNaN(Number(minPriceZmw)) && Number(minPriceZmw) >= 0) {
      qs.set('minPriceNgwee', String(Math.round(Number(minPriceZmw) * 100)));
    }
    if (maxPriceZmw && !Number.isNaN(Number(maxPriceZmw)) && Number(maxPriceZmw) > 0) {
      qs.set('maxPriceNgwee', String(Math.round(Number(maxPriceZmw) * 100)));
    }
    if (inspectionOnly) qs.set('inspectionEligible', 'true');
    qs.set('sort', sort);
    qs.set('pageSize', '24');

    apiFetch<{ items: ListingSummary[]; pagination: { total: number } }>(`/listings?${qs.toString()}`)
      .then((res) => {
        if (!active) return;
        setItems(res.data.items);
        setTotal(res.data.pagination.total);
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [q, district, category, condition, listingType, minPriceZmw, maxPriceZmw, sort, inspectionOnly]);

  function clearFilters() {
    setQ('');
    setDistrict('');
    setCategory('');
    setCondition('');
    setListingType('');
    setMinPriceZmw('');
    setMaxPriceZmw('');
    setInspectionOnly(false);
    setSort('newest');
    router.replace('/browse');
  }

  const activeChips: Array<{ label: string; onClear: () => void }> = [];
  if (q.trim()) activeChips.push({ label: `Search: "${q.trim()}"`, onClear: () => setQ('') });
  if (category) {
    const catName = categories.find((c) => c.slug === category)?.name ?? category;
    activeChips.push({ label: `Category: ${catName}`, onClear: () => setCategory('') });
  }
  if (district) {
    const distName = districts.find((d) => d.code === district)?.name ?? district;
    activeChips.push({ label: `District: ${distName}`, onClear: () => setDistrict('') });
  }
  if (listingType) {
    activeChips.push({ label: `Format: ${formatSellingFormat(listingType)}`, onClear: () => setListingType('') });
  }
  if (condition) {
    activeChips.push({ label: `Condition: ${formatCondition(condition)}`, onClear: () => setCondition('') });
  }
  if (minPriceZmw) activeChips.push({ label: `Min K${minPriceZmw}`, onClear: () => setMinPriceZmw('') });
  if (maxPriceZmw) activeChips.push({ label: `Max K${maxPriceZmw}`, onClear: () => setMaxPriceZmw('') });
  if (inspectionOnly) {
    activeChips.push({ label: 'Inspectable Only', onClear: () => setInspectionOnly(false) });
  }

  return (
    <div className="space-y-5">
      {/* Top Filter Controls Bar */}
      <div className="rounded-2xl bg-ebay-panel border border-surface-border p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-sm text-ebay-ink flex items-center gap-1.5">
            <SlidersHorizontal className="h-4 w-4 text-[#198A00]" /> Filter Marketplace
          </span>
          {activeChips.length > 0 && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-bold text-[#DE2010] hover:underline"
            >
              Clear all filters ({activeChips.length})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-ebay-muted absolute left-3 top-2.5" />
            <input
              id="search-q"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Keyword..."
              className="w-full rounded-full border border-surface-border bg-white pl-9 pr-3 py-2 text-xs"
            />
          </div>

          <select
            aria-label="Category filter"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-full border border-surface-border px-3 py-2 text-xs font-medium bg-white"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Selling format filter"
            value={listingType}
            onChange={(e) => setListingType(e.target.value)}
            className="w-full rounded-full border border-surface-border px-3 py-2 text-xs font-medium bg-white"
          >
            <option value="">All Selling Formats</option>
            <option value="fixed_price">Direct Sale (Buy It Now)</option>
            <option value="offer_enabled">Make an Offer</option>
            <option value="auction_bid">Timed Auctions (Bid)</option>
          </select>

          <select
            aria-label="District filter"
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="w-full rounded-full border border-surface-border px-3 py-2 text-xs font-medium bg-white"
          >
            <option value="">All Active Districts</option>
            {districts.map((d) => (
              <option key={d.code} value={d.code}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Condition filter"
            value={condition}
            onChange={(e) => setCondition(e.target.value)}
            className="w-full rounded-full border border-surface-border px-3 py-2 text-xs font-medium bg-white"
          >
            <option value="">Any Condition</option>
            <option value="new">Brand New</option>
            <option value="like_new">Like New</option>
            <option value="used_good">Used — Good</option>
            <option value="used_fair">Used — Fair</option>
          </select>

          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={0}
              value={minPriceZmw}
              onChange={(e) => setMinPriceZmw(e.target.value)}
              placeholder="Min K"
              className="w-1/2 rounded-full border border-surface-border bg-white px-3 py-2 text-xs"
            />
            <input
              type="number"
              min={0}
              value={maxPriceZmw}
              onChange={(e) => setMaxPriceZmw(e.target.value)}
              placeholder="Max K"
              className="w-1/2 rounded-full border border-surface-border bg-white px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-ebay-ink cursor-pointer">
            <input
              type="checkbox"
              checked={inspectionOnly}
              onChange={(e) => setInspectionOnly(e.target.checked)}
              className="rounded border-surface-border accent-[#198A00]"
            />
            <span>Supervised Inspection Eligible Only</span>
          </label>

          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="filter-sort" className="font-semibold text-ebay-muted">
              Sort:
            </label>
            <select
              id="filter-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-full border border-surface-border px-3.5 py-1.5 text-xs font-semibold bg-white"
            >
              <option value="newest">Newly Listed</option>
              <option value="price_asc">Price: Lowest first</option>
              <option value="price_desc">Price: Highest first</option>
            </select>
          </div>
        </div>

        {/* Active Filter Chips */}
        {activeChips.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-surface-border">
            {activeChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={chip.onClear}
                className="inline-flex items-center gap-1 rounded-full bg-white border border-surface-border px-2.5 py-1 text-[11px] font-semibold text-ebay-ink hover:bg-red-50 hover:border-red-200 hover:text-red-700 transition"
              >
                <span>{chip.label}</span>
                <X className="h-3 w-3" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-ebay-ink">
            {q ? `Results for "${q}"` : 'Marketplace Listings'}
          </h1>
          <p className="text-xs text-ebay-muted mt-0.5">{total} item(s) matching your filters</p>
        </div>
      </div>

      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-72 rounded-2xl bg-ebay-panel animate-pulse" />
          ))}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="rounded-2xl bg-ebay-panel border border-surface-border p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-ebay-ink">No exact matches found</p>
          <p className="text-xs text-ebay-muted">Try adjusting your keyword, price range, format, or district filters.</p>
          <button
            type="button"
            onClick={clearFilters}
            className="rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] text-white px-5 py-2 text-xs font-bold"
          >
            Clear all filters
          </button>
        </div>
      )}

      {!loading && !error && items.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {items.map((item) => (
            <Link
              key={item.id}
              href={`/listings/${item.slug}`}
              className="group rounded-2xl bg-white border border-surface-border hover:shadow-md transition overflow-hidden flex flex-col justify-between"
            >
              <div className="relative aspect-[4/3] w-full bg-ebay-panel overflow-hidden">
                {item.primaryMedia?.url ? (
                  <img
                    src={item.primaryMedia.url}
                    alt={item.primaryMedia.altText || item.title}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center text-ebay-muted">
                    <Package className="h-8 w-8" />
                  </div>
                )}
                <span className="absolute top-2.5 left-2.5 rounded-full bg-white/95 text-ebay-ink text-[11px] font-semibold px-2.5 py-0.5 shadow-sm">
                  {item.category.name}
                </span>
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
              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div>
                  <h2 className="text-sm font-semibold text-ebay-ink group-hover:underline line-clamp-2">
                    {item.title}
                  </h2>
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
                  <p className="text-xs text-ebay-muted mt-1 line-clamp-2">{item.summary}</p>
                </div>
                <div className="pt-2.5 border-t border-surface-border text-xs text-ebay-muted flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {item.location.districtName}
                  </span>
                  {item.inspectionEligible ? (
                    <span className="inline-flex items-center gap-1 text-ebay-emerald font-semibold">
                      <ShieldCheck className="h-3.5 w-3.5" /> Inspectable
                    </span>
                  ) : item.seller.identityVerifiedBadge ? (
                    <span className="inline-flex items-center gap-1 text-ebay-emerald font-semibold">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                    </span>
                  ) : null}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function BrowsePage() {
  return (
    <Suspense fallback={<p className="text-sm text-ebay-muted">Loading marketplace...</p>}>
      <BrowseContent />
    </Suspense>
  );
}
