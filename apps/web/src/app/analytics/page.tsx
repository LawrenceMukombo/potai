'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  Building2,
  Compass,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Star,
  Users,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { PotaiGisMap, type GisFeature } from '@/components/PotaiGisMap';

interface AnalyticsOverview {
  kpis: {
    activeListings: number;
    totalProperties: number;
    totalServices: number;
    totalOrders: number;
    totalGmvZmw: number;
    activeEscrowZmw: number;
    verifiedUsers: number;
    feedbackCount: number;
    avgFeedbackRating: number;
    avgNps: number;
  };
  byCategory: Array<{
    slug: string;
    name: string;
    itemCount: number;
    totalValueZmw: number;
    avgPriceZmw: number;
  }>;
  byDistrict: Array<{
    code: string;
    name: string;
    listings: number;
    properties: number;
    services: number;
    orders: number;
  }>;
  sellingFormats: Array<{ key: string; name: string; value: number }>;
  paymentBreakdown: Array<{ key: string; name: string; orders: number; volumeZmw: number }>;
  propertyRentBySuburb: Array<{
    suburb: string;
    fullSuburb: string;
    count: number;
    avgRentZmw: number;
    minRentZmw: number;
    maxRentZmw: number;
    tier: string;
  }>;
  monthlyOrdersTrend: Array<{ month: string; orders: number; gmvZmw: number }>;
  feedbackMetrics: Array<{ metric: string; score: number }>;
}

const ZAMBIAN_PALETTE = ['#198A00', '#EF7D00', '#2563EB', '#DE2010', '#0F766E', '#7C3AED', '#D97706', '#111827'];

const TIER_COLORS: Record<string, string> = {
  'High-Cost': '#198A00',
  'Medium-Cost': '#EF7D00',
  Suburb: '#2563EB',
};

export default function AnalyticsAndGisPage() {
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [features, setFeatures] = useState<GisFeature[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, gisRes] = await Promise.all([
        apiFetch<AnalyticsOverview>('/analytics/overview'),
        apiFetch<{ features: GisFeature[] }>('/analytics/gis/geojson'),
      ]);
      setOverview(ovRes.data);
      setFeatures(gisRes.data.features ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics and GIS data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  return (
    <div className="max-w-[1680px] mx-auto px-4 sm:px-6 space-y-6">
      {/* Hero Banner */}
      <section className="rounded-3xl bg-gradient-to-r from-[#198A00] via-[#0F6B00] to-[#EF7D00] p-6 sm:p-7 text-white shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
            <Compass className="h-3.5 w-3.5" />
            Live PostGIS Spatial Intelligence &amp; Marketplace Analytics
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Potai GIS Map &amp; Market Insights
          </h1>
          <p className="text-xs sm:text-sm text-white/90 max-w-2xl">
            Explore real-time property locations, Solwezi/Manyama/Kalumbila rental pricing tiers, category inventory
            values, BoZ escrow volumes, and tester quality metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/20 hover:bg-white/30 px-4 py-2 text-xs font-bold text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Live Data
          </button>
          <Link
            href="/real-estate"
            className="rounded-full bg-white text-[#198A00] font-extrabold text-xs px-4 py-2 hover:bg-slate-50"
          >
            Browse Properties
          </Link>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {/* Executive KPI Strip */}
      {overview && (
        <section className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
          {[
            { label: 'Active Products', value: overview.kpis.activeListings.toLocaleString(), icon: <ShoppingBag className="h-4 w-4 text-[#198A00]" /> },
            { label: 'Real Estate', value: overview.kpis.totalProperties.toLocaleString(), icon: <Building2 className="h-4 w-4 text-[#EF7D00]" /> },
            { label: 'Local Services', value: overview.kpis.totalServices.toLocaleString(), icon: <Wrench className="h-4 w-4 text-[#2563EB]" /> },
            { label: 'Orders GMV', value: `K${overview.kpis.totalGmvZmw.toLocaleString('en-ZM')}`, icon: <BarChart3 className="h-4 w-4 text-[#198A00]" /> },
            { label: 'BoZ Escrow Held', value: `K${overview.kpis.activeEscrowZmw.toLocaleString('en-ZM')}`, icon: <ShieldCheck className="h-4 w-4 text-emerald-700" /> },
            { label: 'Verified Users', value: overview.kpis.verifiedUsers.toLocaleString(), icon: <Users className="h-4 w-4 text-slate-700" /> },
            {
              label: 'Tester Rating',
              value: overview.kpis.feedbackCount > 0 ? `★ ${overview.kpis.avgFeedbackRating.toFixed(1)}/5` : 'New',
              icon: <Star className="h-4 w-4 text-amber-500" />,
            },
          ].map((kpi) => (
            <div key={kpi.label} className="rounded-2xl border border-surface-border bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-ebay-muted">{kpi.label}</span>
                {kpi.icon}
              </div>
              <p className="text-lg sm:text-xl font-black text-ebay-ink mt-1.5">{kpi.value}</p>
            </div>
          ))}
        </section>
      )}

      {/* Interactive PostGIS + CARTO / OSM Map */}
      <PotaiGisMap features={features} heightClass="h-[460px] sm:h-[520px]" />

      {/* Interactive Recharts Grid */}
      {overview && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 1. Category Inventory Value (ZMW) */}
          <section className="rounded-3xl border border-surface-border bg-white p-5 space-y-3 shadow-xs">
            <div>
              <h2 className="text-sm font-extrabold text-ebay-ink">Catalogue Inventory Value by Category (ZMW)</h2>
              <p className="text-[11px] text-ebay-muted">Total active listing value across all 8 Potai categories</p>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview.byCategory} margin={{ top: 10, right: 16, left: 0, bottom: 32 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="name" angle={-22} textAnchor="end" interval={0} tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `K${Number(v).toLocaleString()}`} />
                  <Tooltip formatter={(val) => [`K${Number(val).toLocaleString('en-ZM')}`, 'Total Value']} />
                  <Bar dataKey="totalValueZmw" radius={[8, 8, 0, 0]}>
                    {overview.byCategory.map((entry, idx) => (
                      <Cell key={entry.slug} fill={ZAMBIAN_PALETTE[idx % ZAMBIAN_PALETTE.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* 2. District Market Footprint (Solwezi vs Manyama vs Kalumbila) */}
          <section className="rounded-3xl border border-surface-border bg-white p-5 space-y-3 shadow-xs">
            <div>
              <h2 className="text-sm font-extrabold text-ebay-ink">District Market Footprint (Solwezi · Manyama · Kalumbila)</h2>
              <p className="text-[11px] text-ebay-muted">Comparison of active listings, real estate, services, and orders</p>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview.byDistrict} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fontWeight: 700 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="listings" name="Products" fill="#198A00" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="properties" name="Properties" fill="#EF7D00" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="services" name="Services" fill="#2563EB" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="orders" name="Orders" fill="#DE2010" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* 3. Real Estate Monthly Rent by Suburb (High-Cost vs Medium-Cost vs Suburb) */}
          <section className="rounded-3xl border border-surface-border bg-white p-5 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-ebay-ink">Average Monthly Rent by Suburb (ZMW / Month)</h2>
                <p className="text-[11px] text-ebay-muted">Solwezi, Manyama &amp; Kalumbila rental pricing tiers</p>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-bold">
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-[#198A00]" /> High-Cost</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-[#EF7D00]" /> Medium-Cost</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" /> Suburb</span>
              </div>
            </div>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={overview.propertyRentBySuburb}
                  layout="vertical"
                  margin={{ top: 5, right: 24, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={(v) => `K${Number(v).toLocaleString()}`} />
                  <YAxis type="category" dataKey="suburb" width={110} tick={{ fontSize: 10, fontWeight: 600 }} />
                  <Tooltip formatter={(val) => [`K${Number(val).toLocaleString('en-ZM')}/mo`, 'Avg Rent']} />
                  <Bar dataKey="avgRentZmw" radius={[0, 8, 8, 0]}>
                    {overview.propertyRentBySuburb.map((entry) => (
                      <Cell key={entry.fullSuburb} fill={TIER_COLORS[entry.tier] ?? '#EF7D00'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* 4. Order GMV Trend (ZMW) */}
          <section className="rounded-3xl border border-surface-border bg-white p-5 space-y-3 shadow-xs">
            <div>
              <h2 className="text-sm font-extrabold text-ebay-ink">Order Volume &amp; GMV Trend (ZMW)</h2>
              <p className="text-[11px] text-ebay-muted">Monthly marketplace order value across all fulfilment methods</p>
            </div>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={overview.monthlyOrdersTrend} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                  <defs>
                    <linearGradient id="gmvFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#198A00" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#198A00" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `K${Number(v).toLocaleString()}`} />
                  <Tooltip formatter={(val) => [`K${Number(val).toLocaleString('en-ZM')}`, 'GMV (ZMW)']} />
                  <Area type="monotone" dataKey="gmvZmw" stroke="#198A00" strokeWidth={2.5} fill="url(#gmvFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* 5. Selling Formats & Payment Escrow Breakdown */}
          <section className="rounded-3xl border border-surface-border bg-white p-5 space-y-3 shadow-xs">
            <div>
              <h2 className="text-sm font-extrabold text-ebay-ink">Selling Formats &amp; Payment Escrow Mix</h2>
              <p className="text-[11px] text-ebay-muted">Direct Sale vs Make an Offer vs Auction + BoZ Escrow status</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={overview.sellingFormats}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={4}
                  >
                    {overview.sellingFormats.map((entry, idx) => (
                      <Cell key={entry.key} fill={ZAMBIAN_PALETTE[idx % ZAMBIAN_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>

              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={overview.paymentBreakdown}
                    dataKey="orders"
                    nameKey="name"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={4}
                  >
                    {overview.paymentBreakdown.map((entry, idx) => (
                      <Cell key={entry.key} fill={ZAMBIAN_PALETTE[(idx + 2) % ZAMBIAN_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* 6. Tester Feedback & Quality Metrics */}
          <section className="rounded-3xl border border-surface-border bg-white p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-ebay-ink">Tester Experience &amp; Quality Scores (Out of 5)</h2>
                <p className="text-[11px] text-ebay-muted">
                  Live averages from {overview.kpis.feedbackCount} tester review(s) · Avg NPS {overview.kpis.avgNps}/10
                </p>
              </div>
              <Link
                href="/feedback"
                className="rounded-full bg-trust-50 border border-[#198A00]/30 px-3 py-1 text-[11px] font-bold text-[#198A00] hover:bg-[#198A00] hover:text-white transition"
              >
                + Rate Potai
              </Link>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview.feedbackMetrics} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="metric" tick={{ fontSize: 11, fontWeight: 600 }} />
                  <YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => [`${val} / 5`, 'Average Score']} />
                  <Bar dataKey="score" fill="#EF7D00" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
