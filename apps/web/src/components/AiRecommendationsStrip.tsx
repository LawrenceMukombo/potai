'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { MapPin, Sparkles } from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';

interface RecommendedItem {
  id: string;
  slug: string;
  title: string;
  priceNgwee: number;
  listingType: string;
  categorySlug?: string;
  categoryName: string;
  districtName: string;
  imageUrl: string | null;
  reason: string;
}

export function AiRecommendationsStrip({
  listingId,
  title,
  subtitle,
  limit = 8,
}: {
  listingId?: string;
  title: string;
  subtitle?: string;
  limit?: number;
}) {
  const [items, setItems] = useState<RecommendedItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (listingId) params.set('listingId', listingId);
    apiFetch<{ items: RecommendedItem[] }>(`/ai/recommendations?${params.toString()}`)
      .then((res) => setItems(res.data.items))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [listingId, limit]);

  if (loading) {
    return (
      <section className="space-y-3">
        <div className="h-6 w-56 bg-ebay-panel rounded animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-56 rounded-2xl bg-ebay-panel animate-pulse" />
          ))}
        </div>
      </section>
    );
  }

  if (items.length === 0) return null;

  const firstCategorySlug = listingId ? items[0]?.categorySlug : undefined;
  const exploreHref = firstCategorySlug ? `/browse?category=${encodeURIComponent(firstCategorySlug)}` : '/browse';
  const gridColsClass =
    items.length === 1
      ? 'grid-cols-1 sm:grid-cols-2'
      : items.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : items.length === 3
          ? 'grid-cols-1 sm:grid-cols-3'
          : 'grid-cols-2 md:grid-cols-4';

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-ebay-ink flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#EF7D00]" />
            <span>{title}</span>
          </h2>
          {subtitle && <p className="text-xs text-ebay-muted mt-0.5">{subtitle}</p>}
        </div>
        <Link href={exploreHref} className="text-xs font-bold text-[#198A00] hover:underline shrink-0">
          {firstCategorySlug ? `Explore all ${items[0]?.categoryName} →` : 'Explore all →'}
        </Link>
      </div>

      <div className={`grid ${gridColsClass} gap-4`}>
        {items.map((item) => (
          <Link
            key={item.id}
            href={`/listings/${item.slug}`}
            className="group rounded-2xl border border-surface-border bg-white overflow-hidden hover:shadow-md transition flex flex-col"
          >
            <div className="aspect-[16/10] bg-ebay-panel overflow-hidden relative">
              {item.imageUrl ? (
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                />
              ) : null}
              <span className="absolute bottom-2 left-2 rounded-full bg-black/70 text-white text-[10px] font-semibold px-2 py-0.5">
                {item.reason}
              </span>
            </div>
            <div className="p-3 flex-1 flex flex-col justify-between space-y-1.5">
              <p className="text-xs font-bold text-ebay-ink group-hover:text-[#198A00] line-clamp-2">{item.title}</p>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-sm font-extrabold text-[#198A00]">{formatZmwClient(item.priceNgwee)}</span>
                <span className="inline-flex items-center gap-0.5 text-[10px] text-ebay-muted">
                  <MapPin className="h-3 w-3" /> {item.districtName}
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
