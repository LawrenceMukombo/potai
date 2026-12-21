'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Briefcase,
  CheckCircle2,
  Clock,
  Edit3,
  Hammer,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';
import { formatServiceCategory, formatServicePricing } from '@/lib/labels';

interface ServiceItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  serviceCategory: string;
  pricingModel: string;
  rateNgwee: number;
  suburbArea: string;
  experienceYears: number;
  availabilityNote: string;
  backgroundChecked: boolean;
  toolsIncluded: boolean;
  status: string;
  imageUrls: string[];
  districtCode: string;
  districtName: string;
  provider?: {
    id: string;
    displayName: string;
    verified: boolean;
  };
}

interface BookingItem {
  id: string;
  serviceId: string;
  serviceTitle: string;
  serviceSlug: string;
  preferredDate: string | null;
  locationArea: string;
  proposedBudgetNgwee: number;
  commissionBpsApplied: number;
  commissionNgwee: number;
  commissionRuleName: string | null;
  jobDetails: string;
  status: string;
  providerResponse: string | null;
  customerName: string;
  createdAt: string;
}

const SERVICE_CATEGORIES = [
  { code: 'maids_cleaning', label: 'Maids & Domestic Cleaning' },
  { code: 'carpentry', label: 'Carpentry & Joinery' },
  { code: 'welding_fabrication', label: 'Welding & Metal Fabrication' },
  { code: 'plumbing', label: 'Plumbing & Borehole' },
  { code: 'electrical_solar', label: 'Electrical & Solar' },
  { code: 'painting_tiling', label: 'Painting & Tiling' },
  { code: 'mechanics_auto', label: 'Auto Mechanics & 4x4' },
  { code: 'landscaping_gardening', label: 'Landscaping & Gardening' },
  { code: 'tutoring_training', label: 'Tutoring & Training' },
  { code: 'catering_events', label: 'Catering & Events' },
  { code: 'transport_moving', label: 'Moving & Truck Hire' },
  { code: 'security_fencing', label: 'Security, CCTV & Fencing' },
  { code: 'other', label: 'Other Local Services' },
];

const EMPTY_FORM = {
  title: '',
  description: '',
  districtCode: 'SOLWEZI',
  suburbArea: '',
  serviceCategory: 'carpentry',
  pricingModel: 'fixed_job',
  rateZmw: '',
  experienceYears: '3',
  availabilityNote: 'Mon–Sat, 07:30–17:30',
  backgroundChecked: true,
  toolsIncluded: true,
  imageUrls: [] as string[],
};

export default function ServicesPage() {
  const [tab, setTab] = useState<'browse' | 'offer' | 'mine'>('browse');
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [district, setDistrict] = useState('');
  const [sort, setSort] = useState('newest');

  // Provider CRUD & Bookings
  const [myServices, setMyServices] = useState<ServiceItem[]>([]);
  const [myBookings, setMyBookings] = useState<BookingItem[]>([]);
  const [mineLoading, setMineLoading] = useState(false);
  const [mineAuthError, setMineAuthError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [responseNotes, setResponseNotes] = useState<Record<string, string>>({});

  const loadServices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (category) params.set('serviceCategory', category);
      if (district) params.set('district', district);
      if (sort) params.set('sort', sort);
      const res = await apiFetch<{ total: number; services: ServiceItem[] }>(
        `/services${params.toString() ? `?${params.toString()}` : ''}`
      );
      setServices(res.data.services);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load services.');
    } finally {
      setLoading(false);
    }
  }, [q, category, district, sort]);

  const loadMine = useCallback(async () => {
    setMineLoading(true);
    setMineAuthError(null);
    try {
      const res = await apiFetch<{ services: ServiceItem[]; bookings: BookingItem[] }>('/services/mine');
      setMyServices(res.data.services);
      setMyBookings(res.data.bookings);
    } catch (err) {
      setMineAuthError(err instanceof Error ? err.message : 'Sign in as a verified provider to manage your services.');
    } finally {
      setMineLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'mine') void loadMine();
    else if (tab === 'browse') void loadServices();
  }, [tab, loadServices, loadMine]);

  const handleUploadImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const fd = new FormData();
      Array.from(files).slice(0, 6).forEach((f) => fd.append('images', f));
      const res = await fetch('/api/v1/uploads/listing-images', { method: 'POST', body: fd, credentials: 'include' });
      const json = (await res.json()) as { success?: boolean; message?: string; data?: { urls: string[] } };
      if (!res.ok || !json.success || !json.data) throw new Error(json.message ?? 'Upload failed.');
      setForm((prev) => ({ ...prev, imageUrls: [...prev.imageUrls, ...json.data!.urls].slice(0, 8) }));
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Upload failed.' });
    } finally {
      setUploading(false);
    }
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const rateNum = Number(form.rateZmw);
      if (!Number.isFinite(rateNum) || rateNum <= 0) throw new Error('Enter a valid rate in ZMW.');
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        districtCode: form.districtCode,
        suburbArea: form.suburbArea.trim(),
        serviceCategory: form.serviceCategory,
        pricingModel: form.pricingModel,
        rateNgwee: Math.round(rateNum * 100),
        experienceYears: Number(form.experienceYears || 1),
        availabilityNote: form.availabilityNote.trim(),
        backgroundChecked: form.backgroundChecked,
        toolsIncluded: form.toolsIncluded,
        imageUrls: form.imageUrls.length > 0 ? form.imageUrls : ['/images/listings/cordless-drill-kit.jpg'],
      };
      if (editingId) {
        await apiFetch(`/services/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        setFeedback({ type: 'success', text: 'Service listing updated.' });
      } else {
        await apiFetch('/services', { method: 'POST', body: JSON.stringify(payload) });
        setFeedback({ type: 'success', text: 'Service published! Customers can now browse and book you.' });
      }
      setEditingId(null);
      setForm(EMPTY_FORM);
      void loadServices();
      void loadMine();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to save service.' });
    } finally {
      setSaving(false);
    }
  };

  const handleRespondBooking = async (bookingId: string, decision: 'accepted' | 'declined' | 'completed') => {
    const providerResponse =
      responseNotes[bookingId]?.trim() ||
      (decision === 'accepted'
        ? 'Booking confirmed! I will arrive as scheduled.'
        : decision === 'completed'
          ? 'Job completed. Thank you for booking!'
          : 'Unable to take this booking for the requested date.');
    try {
      await apiFetch(`/services/bookings/${bookingId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision, providerResponse }),
      });
      setFeedback({ type: 'success', text: `Booking updated (${decision}).` });
      void loadMine();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Could not update booking.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-3xl bg-gradient-to-r from-[#111111] via-[#198A00] to-[#EF7D00] p-6 sm:p-8 text-white shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <Wrench className="h-3.5 w-3.5" /> Verified Zambian Trades &amp; Domestic Services
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Local Services, Artisans &amp; Trades
            </h1>
            <p className="text-sm text-white/90">
              Hire NRC-verified maids, carpenters, welders, plumbers, solar electricians, painters, mechanics, tutors,
              and movers across Solwezi, Manyama, and Kalumbila.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(EMPTY_FORM);
                setTab('offer');
              }}
              className="inline-flex items-center gap-2 rounded-full bg-white text-[#198A00] hover:bg-slate-100 font-bold text-sm px-5 py-2.5 shadow-sm"
            >
              <Plus className="h-4 w-4" /> Offer a Service / Trade
            </button>
            <button
              type="button"
              onClick={() => setTab('mine')}
              className="inline-flex items-center gap-2 rounded-full bg-black/25 hover:bg-black/35 text-white border border-white/30 font-semibold text-sm px-5 py-2.5"
            >
              My Services &amp; Bookings
            </button>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-surface-border pb-3">
        {[
          { id: 'browse', label: 'Browse All Services', icon: <Hammer className="h-4 w-4" /> },
          { id: 'offer', label: editingId ? 'Edit Service' : 'Offer a Service', icon: <Plus className="h-4 w-4" /> },
          { id: 'mine', label: 'My Services & Bookings', icon: <Briefcase className="h-4 w-4" /> },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as 'browse' | 'offer' | 'mine')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition ${
              tab === t.id
                ? 'bg-gradient-to-r from-[#198A00] to-[#0F6B00] text-white shadow-sm'
                : 'bg-ebay-panel text-ebay-ink hover:bg-slate-200/70'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-medium border ${
            feedback.type === 'success'
              ? 'bg-trust-50 border-[#198A00]/30 text-[#198A00]'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {tab === 'browse' && (
        <div className="space-y-5">
          {/* Quick Category Pills */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCategory('')}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition ${
                category === ''
                  ? 'bg-[#111111] text-white border-[#111111]'
                  : 'bg-white text-ebay-ink border-surface-border hover:bg-ebay-panel'
              }`}
            >
              All Trades
            </button>
            {SERVICE_CATEGORIES.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => setCategory(c.code)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition ${
                  category === c.code
                    ? 'bg-[#198A00] text-white border-[#198A00]'
                    : 'bg-white text-ebay-ink border-surface-border hover:bg-ebay-panel'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {/* Search & District Filter */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-surface-border bg-ebay-panel/60 p-4">
            <div className="relative">
              <Search className="h-4 w-4 text-ebay-muted absolute left-3 top-2.5" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search maid, welder, carpenter, solar, plumber..."
                className="w-full rounded-xl border border-surface-border bg-white pl-9 pr-3 py-2 text-sm"
              />
            </div>
            <select
              aria-label="Filter by district"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="rounded-xl border border-surface-border bg-white px-3 py-2 text-sm"
            >
              <option value="">All Districts</option>
              <option value="SOLWEZI">Solwezi</option>
              <option value="MANYAMA">Manyama</option>
              <option value="KALUMBILA">Kalumbila</option>
            </select>
            <select
              aria-label="Sort services"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-xl border border-surface-border bg-white px-3 py-2 text-sm"
            >
              <option value="newest">Newest First</option>
              <option value="rate_asc">Rate: Low to High</option>
              <option value="rate_desc">Rate: High to Low</option>
            </select>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-72 rounded-2xl bg-ebay-panel animate-pulse" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">{error}</div>
          ) : services.length === 0 ? (
            <div className="rounded-2xl border border-surface-border bg-white p-10 text-center text-sm text-ebay-muted">
              No services match your filters yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {services.map((s) => (
                <Link
                  key={s.id}
                  href={`/services/${s.slug}`}
                  className="group rounded-2xl border border-surface-border bg-white overflow-hidden hover:shadow-lg transition flex flex-col"
                >
                  <div className="relative aspect-[16/10] bg-ebay-panel overflow-hidden">
                    <img
                      src={s.imageUrls[0] ?? '/images/listings/cordless-drill-kit.jpg'}
                      alt={s.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                    <span className="absolute top-3 left-3 rounded-full bg-[#198A00] text-white px-2.5 py-1 text-[11px] font-bold shadow">
                      {formatServiceCategory(s.serviceCategory)}
                    </span>
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-1.5">
                      <p className="text-xl font-extrabold text-[#198A00]">
                        {formatZmwClient(s.rateNgwee)}{' '}
                        <span className="text-xs font-semibold text-ebay-muted">
                          {formatServicePricing(s.pricingModel)}
                        </span>
                      </p>
                      <h2 className="font-bold text-sm text-ebay-ink group-hover:text-[#198A00] line-clamp-2">
                        {s.title}
                      </h2>
                      <p className="inline-flex items-center gap-1 text-xs text-ebay-muted">
                        <MapPin className="h-3.5 w-3.5 text-[#EF7D00] shrink-0" />
                        {s.suburbArea}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-surface-border flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1 text-ebay-muted">
                        <Clock className="h-3.5 w-3.5" /> {s.experienceYears} yrs exp
                      </span>
                      {s.provider?.verified && (
                        <span className="inline-flex items-center gap-1 font-bold text-[#198A00]">
                          <ShieldCheck className="h-3.5 w-3.5" /> Verified Pro
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'offer' && (
        <form onSubmit={handleSaveService} className="rounded-3xl border border-surface-border bg-white p-6 space-y-4 max-w-3xl">
          <h2 className="text-lg font-extrabold text-ebay-ink">
            {editingId ? 'Edit Your Service' : 'List Your Service or Trade'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-ebay-ink mb-1">Service Headline *</label>
              <input
                required
                minLength={6}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Custom Kitchen Carpentry & Built-in Wardrobes — Solwezi"
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Trade / Service Category *</label>
              <select
                value={form.serviceCategory}
                onChange={(e) => setForm({ ...form, serviceCategory: e.target.value })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm bg-white"
              >
                {SERVICE_CATEGORIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Pricing Model *</label>
              <select
                value={form.pricingModel}
                onChange={(e) => setForm({ ...form, pricingModel: e.target.value })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm bg-white"
              >
                <option value="fixed_job">Starting Rate per Job</option>
                <option value="per_hour">Per Hour</option>
                <option value="per_day">Per Day</option>
                <option value="per_month">Per Month (e.g. Live-out Maid)</option>
                <option value="quote_on_site">On-Site Quote</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Base Rate (ZMW) *</label>
              <input
                required
                type="number"
                min={20}
                value={form.rateZmw}
                onChange={(e) => setForm({ ...form, rateZmw: e.target.value })}
                placeholder="e.g. 450"
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">District *</label>
              <select
                value={form.districtCode}
                onChange={(e) => setForm({ ...form, districtCode: e.target.value })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm bg-white"
              >
                <option value="SOLWEZI">Solwezi</option>
                <option value="MANYAMA">Manyama</option>
                <option value="KALUMBILA">Kalumbila</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Areas Covered *</label>
              <input
                required
                value={form.suburbArea}
                onChange={(e) => setForm({ ...form, suburbArea: e.target.value })}
                placeholder="e.g. Kabitaka, Saviye, Mushitala, Town"
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Years of Experience</label>
              <input
                type="number"
                min={0}
                max={60}
                value={form.experienceYears}
                onChange={(e) => setForm({ ...form, experienceYears: e.target.value })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-ebay-ink mb-1">Service Description *</label>
              <textarea
                required
                minLength={20}
                rows={4}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Describe your skills, past projects, tools you bring, and turnaround time..."
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-surface-border hover:border-[#198A00] bg-ebay-panel/40 p-4 cursor-pointer">
              <Upload className="h-5 w-5 text-[#198A00] mb-1" />
              <span className="text-xs font-semibold text-ebay-ink">
                {uploading ? 'Uploading work photos...' : 'Upload Portfolio / Work Photos (JPG/PNG)'}
              </span>
              <input type="file" accept="image/*" multiple onChange={(e) => void handleUploadImages(e.target.files)} className="hidden" />
            </label>
            {form.imageUrls.length > 0 && (
              <div className="flex gap-2 flex-wrap">
                {form.imageUrls.map((u, i) => (
                  <div key={u + i} className="relative w-20 h-16 rounded-lg overflow-hidden border">
                    <img src={u} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, imageUrls: p.imageUrls.filter((_, idx) => idx !== i) }))}
                      className="absolute top-0.5 right-0.5 bg-black/70 text-white rounded-full p-0.5"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-gradient-to-r from-[#198A00] to-[#0F6B00] text-white font-bold text-sm px-6 py-2.5"
          >
            {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Publish Service'}
          </button>
        </form>
      )}

      {tab === 'mine' && (
        <div className="space-y-6">
          {mineLoading ? (
            <div className="h-40 rounded-2xl bg-ebay-panel animate-pulse" />
          ) : mineAuthError ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 space-y-2">
              <p>{mineAuthError}</p>
              <Link href="/login" className="inline-block rounded-full bg-[#198A00] text-white text-xs font-bold px-4 py-2">
                Sign In
              </Link>
            </div>
          ) : (
            <>
              <section className="space-y-3">
                <h2 className="text-base font-extrabold text-ebay-ink">Your Listed Services ({myServices.length})</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {myServices.map((s) => (
                    <div key={s.id} className="rounded-2xl border border-surface-border bg-white p-4 flex gap-3">
                      <img
                        src={s.imageUrls[0] ?? '/images/listings/cordless-drill-kit.jpg'}
                        alt={s.title}
                        className="w-20 h-16 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <Link href={`/services/${s.slug}`} className="font-bold text-sm text-ebay-ink hover:underline line-clamp-1">
                          {s.title}
                        </Link>
                        <p className="text-xs font-bold text-[#198A00]">
                          {formatZmwClient(s.rateNgwee)} {formatServicePricing(s.pricingModel)}
                        </p>
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(s.id);
                              setForm({
                                title: s.title,
                                description: s.description,
                                districtCode: s.districtCode,
                                suburbArea: s.suburbArea,
                                serviceCategory: s.serviceCategory,
                                pricingModel: s.pricingModel,
                                rateZmw: String(Math.round(s.rateNgwee / 100)),
                                experienceYears: String(s.experienceYears),
                                availabilityNote: s.availabilityNote,
                                backgroundChecked: s.backgroundChecked,
                                toolsIncluded: s.toolsIncluded,
                                imageUrls: s.imageUrls,
                              });
                              setTab('offer');
                            }}
                            className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold"
                          >
                            <Edit3 className="h-3 w-3" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void apiFetch(`/services/${s.id}`, { method: 'DELETE' }).then(() => void loadMine())
                            }
                            className="inline-flex items-center gap-1 rounded-full border border-red-200 text-red-700 px-3 py-1 text-xs font-semibold"
                          >
                            <Trash2 className="h-3 w-3" /> Archive
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-3">
                <h2 className="text-base font-extrabold text-ebay-ink">Incoming Customer Bookings ({myBookings.length})</h2>
                {myBookings.length === 0 ? (
                  <p className="text-sm text-ebay-muted">No incoming bookings yet.</p>
                ) : (
                  <div className="space-y-3">
                    {myBookings.map((b) => (
                      <div key={b.id} className="rounded-2xl border border-surface-border bg-white p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-sm text-ebay-ink">{b.serviceTitle}</span>
                          <span className="text-xs font-bold uppercase text-[#198A00]">{b.status}</span>
                        </div>
                        <p className="text-xs text-ebay-muted">
                          Customer: <strong className="text-ebay-ink">{b.customerName}</strong> · Location:{' '}
                          <strong className="text-ebay-ink">{b.locationArea}</strong> · Budget:{' '}
                          <strong className="text-[#198A00]">{formatZmwClient(b.proposedBudgetNgwee)}</strong> ·
                          Platform Fee: {(b.commissionBpsApplied / 100).toFixed(1)}% ({formatZmwClient(b.commissionNgwee)})
                        </p>
                        <p className="text-sm bg-ebay-panel/60 rounded-xl p-3">{b.jobDetails}</p>
                        {b.status === 'pending' && (
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              value={responseNotes[b.id] ?? ''}
                              onChange={(e) => setResponseNotes({ ...responseNotes, [b.id]: e.target.value })}
                              placeholder="Response note..."
                              className="flex-1 rounded-xl border border-surface-border px-3 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => void handleRespondBooking(b.id, 'accepted')}
                              className="inline-flex items-center gap-1 rounded-full bg-[#198A00] text-white text-xs font-bold px-4 py-1.5"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRespondBooking(b.id, 'declined')}
                              className="rounded-full border border-red-200 text-red-700 text-xs font-bold px-4 py-1.5"
                            >
                              Decline
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
}
