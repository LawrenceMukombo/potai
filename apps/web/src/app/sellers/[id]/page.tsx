'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, MapPin, Package, ShieldCheck, Star, Store } from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';
import { formatCondition } from '@/lib/labels';

interface StorefrontData {
  seller: {
    id: string;
    displayName: string;
    identityVerified: boolean;
    districtName: string;
    memberSince: string;
  };
  reputation: {
    completedSales: number;
    reviewCount: number;
    positivePercent: number;
    averageRating: number | null;
  };
  reviews: Array<{
    id: string;
    orderNumber: string;
    rating: number;
    comment: string;
    buyerName: string;
    reviewedAt: string;
  }>;
  listings: Array<{
    id: string;
    slug: string;
    title: string;
    condition: string;
    listingType: string;
    priceNgwee: number;
    currentBidNgwee: number | null;
    startingBidNgwee: number | null;
    inspectionEligible: boolean;
    districtName: string;
    categoryName: string;
    primaryImageUrl: string | null;
  }>;
}

export default function SellerStorefrontPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<StorefrontData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params?.id) return;
    apiFetch<StorefrontData>(`/sellers/${params.id}`)
      .then((res) => setData(res.data))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [params?.id]);

  if (loading) return <p className="text-sm text-ebay-muted">Loading seller storefront...</p>;
  if (error || !data) {
    return (
      <div className="space-y-4">
        <Link href="/browse" className="inline-flex items-center gap-1 text-sm text-[#198A00] hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to marketplace
        </Link>
        <div role="alert" className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">
          {error || 'Seller storefront not found.'}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Storefront Hero Header */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0E6400] via-[#198A00] to-[#111111] text-white p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center">
            <Store className="h-8 w-8 text-[#EF7D00]" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold">{data.seller.displayName}</h1>
              {data.seller.identityVerified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white text-[#198A00] text-xs font-bold px-3 py-0.5">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Verified Seller
                </span>
              )}
            </div>
            <p className="text-xs text-emerald-100 flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {data.seller.districtName}
              </span>
              <span>
                Member since {new Date(data.seller.memberSince).toLocaleDateString('en-ZM', { year: 'numeric', month: 'short' })}
              </span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 text-center">
          <div className="rounded-2xl bg-white/10 px-4 py-3">
            <strong className="text-xl font-black block">{data.reputation.positivePercent}%</strong>
            <span className="text-[11px] text-emerald-100">Positive Feedback</span>
          </div>
          <div className="rounded-2xl bg-white/10 px-4 py-3">
            <strong className="text-xl font-black block">{data.reputation.completedSales}</strong>
            <span className="text-[11px] text-emerald-100">Completed Sales</span>
          </div>
          <div className="rounded-2xl bg-white/10 px-4 py-3">
            <strong className="text-xl font-black block">
              {data.reputation.averageRating ? `${data.reputation.averageRating} ★` : 'New'}
            </strong>
            <span className="text-[11px] text-emerald-100">{data.reputation.reviewCount} Reviews</span>
          </div>
        </div>
      </section>

      {/* Active Listings */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-ebay-ink">
          Active Listings by {data.seller.displayName} ({data.listings.length})
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {data.listings.map((item) => (
            <Link
              key={item.id}
              href={`/listings/${item.slug}`}
              className="group rounded-2xl bg-white border border-surface-border hover:shadow-md transition overflow-hidden flex flex-col"
            >
              <div className="relative aspect-[4/3] bg-ebay-panel overflow-hidden">
                {item.primaryImageUrl ? (
                  <img
                    src={item.primaryImageUrl}
                    alt={item.title}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center text-ebay-muted">
                    <Package className="h-8 w-8" />
                  </div>
                )}
              </div>
              <div className="p-4 space-y-1.5">
                <h3 className="text-sm font-semibold text-ebay-ink group-hover:underline line-clamp-2">
                  {item.title}
                </h3>
                <p className="text-lg font-extrabold text-ebay-ink">
                  {formatZmwClient(
                    item.listingType === 'auction_bid'
                      ? (item.currentBidNgwee ?? item.startingBidNgwee ?? item.priceNgwee)
                      : item.priceNgwee
                  )}
                </p>
                <p className="text-xs text-ebay-muted">
                  {formatCondition(item.condition)} · {item.districtName}
                </p>
                {item.inspectionEligible && (
                  <p className="text-xs font-semibold text-[#198A00] inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5" /> Inspectable
                  </p>
                )}
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Buyer Reviews */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-ebay-ink">Verified Buyer Feedback ({data.reviews.length})</h2>
        {data.reviews.length === 0 ? (
          <div className="rounded-2xl bg-ebay-panel border border-surface-border p-6 text-sm text-ebay-muted">
            No buyer feedback submitted yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.reviews.map((rev) => (
              <div key={rev.id} className="rounded-2xl bg-white border border-surface-border p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-0.5 text-[#EF7D00]">
                    {Array.from({ length: rev.rating }).map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-[#EF7D00] text-[#EF7D00]" />
                    ))}
                  </div>
                  <span className="text-ebay-muted">
                    {new Date(rev.reviewedAt).toLocaleDateString('en-ZM')}
                  </span>
                </div>
                <p className="text-sm text-ebay-ink">{rev.comment}</p>
                <p className="text-xs text-ebay-muted">
                  — <strong>{rev.buyerName}</strong> · Order {rev.orderNumber}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
