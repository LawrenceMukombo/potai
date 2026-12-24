'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bath,
  BedDouble,
  Building2,
  CheckCircle2,
  Droplets,
  Edit3,
  FileCheck2,
  Home,
  ImagePlus,
  LandPlot,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';
import { RealEstateExplorerMap, type SpatialFilterState } from '@/components/RealEstateExplorerMap';
import { formatDistanceLabel } from '@/components/leafletBasemaps';
import {
  formatPricePeriod,
  formatPropertyInquiryStatus,
  formatPropertyInquiryType,
  formatPropertyStatus,
  formatPropertyTransactionType,
  formatPropertyType,
  formatTenureType,
} from '@/lib/labels';

interface PropertyItem {
  id: string;
  slug: string;
  title: string;
  summary?: string;
  description: string;
  transactionType: string;
  propertyType: string;
  tenureType: string;
  priceNgwee: number;
  pricePeriod: string;
  depositNgwee: number | null;
  suburbArea: string;
  bedrooms: number | null;
  bathrooms: number | null;
  areaSqm: number | null;
  areaHectares: number | null;
  furnished: boolean;
  hasBorehole: boolean;
  hasSolarBackup: boolean;
  hasWallFence: boolean;
  status: string;
  imageUrls: string[];
  latitude?: number | null;
  longitude?: number | null;
  gpsVerified?: boolean;
  gpsSource?: string;
  districtCode: string;
  districtName: string;
  owner?: {
    id: string;
    displayName: string;
    verified: boolean;
  };
  createdAt?: string;
}

interface PropertyInquiryItem {
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertySlug: string;
  inquiryType: string;
  proposedAmountNgwee: number | null;
  preferredDate: string | null;
  leaseMonths: number | null;
  message: string;
  status: string;
  ownerResponse: string | null;
  applicantName: string;
  createdAt: string;
}

type ActiveTab = 'all' | 'for_sale' | 'for_rent' | 'land' | 'advertise' | 'mine';

const EMPTY_FORM = {
  title: '',
  description: '',
  districtCode: 'SOLWEZI',
  suburbArea: '',
  transactionType: 'for_sale',
  propertyType: 'house',
  tenureType: 'certificate_of_title',
  priceZmw: '',
  pricePeriod: 'total',
  depositZmw: '',
  bedrooms: '',
  bathrooms: '',
  areaSqm: '',
  areaHectares: '',
  furnished: false,
  hasBorehole: true,
  hasSolarBackup: false,
  hasWallFence: true,
  status: 'active',
  imageUrls: [] as string[],
};

export default function RealEstatePage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('all');
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [q, setQ] = useState('');
  const [district, setDistrict] = useState('');
  const [propertyType, setPropertyType] = useState('');
  const [tenureType, setTenureType] = useState('');
  const [minPriceZmw, setMinPriceZmw] = useState('');
  const [maxPriceZmw, setMaxPriceZmw] = useState('');
  const [minBedrooms, setMinBedrooms] = useState('');
  const [sort, setSort] = useState('newest');
  const [spatialFilter, setSpatialFilter] = useState<SpatialFilterState | null>(null);
  const [clearPinSignal, setClearPinSignal] = useState(0);

  const displayedProperties = useMemo(() => {
    if (!spatialFilter?.active) return properties;
    const allowed = new Set(spatialFilter.matchingIds);
    return properties
      .filter((p) => allowed.has(p.id))
      .sort((a, b) => {
        const da = spatialFilter.distanceById[a.id] ?? Number.POSITIVE_INFINITY;
        const db = spatialFilter.distanceById[b.id] ?? Number.POSITIVE_INFINITY;
        return da - db;
      });
  }, [properties, spatialFilter]);

  // Owner CRUD & Inquiries state
  const [myProperties, setMyProperties] = useState<PropertyItem[]>([]);
  const [myInquiries, setMyInquiries] = useState<PropertyInquiryItem[]>([]);
  const [mineLoading, setMineLoading] = useState(false);
  const [mineAuthError, setMineAuthError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [responseNotes, setResponseNotes] = useState<Record<string, string>>({});

  const loadProperties = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (district) params.set('district', district);
      if (tenureType) params.set('tenureType', tenureType);
      if (minPriceZmw && Number(minPriceZmw) > 0) params.set('minPriceNgwee', String(Math.round(Number(minPriceZmw) * 100)));
      if (maxPriceZmw && Number(maxPriceZmw) > 0) params.set('maxPriceNgwee', String(Math.round(Number(maxPriceZmw) * 100)));
      if (minBedrooms && Number(minBedrooms) > 0) params.set('minBedrooms', minBedrooms);
      if (sort) params.set('sort', sort);

      if (activeTab === 'for_sale') params.set('transactionType', 'for_sale');
      if (activeTab === 'for_rent') params.set('transactionType', 'for_rent');
      if (propertyType) params.set('propertyType', propertyType);

      const res = await apiFetch<{ total: number; properties: PropertyItem[] }>(
        `/properties${params.toString() ? `?${params.toString()}` : ''}`
      );
      let list = res.data.properties;
      if (activeTab === 'land' && !propertyType) {
        list = list.filter((p) =>
          ['residential_plot', 'commercial_land', 'farm_smallholding'].includes(p.propertyType)
        );
      }
      setProperties(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load properties.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, q, district, propertyType, tenureType, minPriceZmw, maxPriceZmw, minBedrooms, sort]);

  const loadMine = useCallback(async () => {
    setMineLoading(true);
    setMineAuthError(null);
    try {
      const res = await apiFetch<{ properties: PropertyItem[]; inquiries: PropertyInquiryItem[] }>('/properties/mine');
      setMyProperties(res.data.properties);
      setMyInquiries(res.data.inquiries);
    } catch (err) {
      setMineAuthError(err instanceof Error ? err.message : 'Sign in as a verified property owner to manage listings.');
    } finally {
      setMineLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'mine') {
      void loadMine();
    } else if (activeTab !== 'advertise') {
      void loadProperties();
    }
  }, [activeTab, loadProperties, loadMine]);

  const handleImageFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingImages(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      Array.from(files)
        .slice(0, 8)
        .forEach((f) => formData.append('images', f));
      const res = await fetch('/api/v1/uploads/listing-images', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });
      const json = (await res.json()) as { success?: boolean; message?: string; data?: { urls: string[] } };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.message ?? 'Image upload failed.');
      }
      setForm((prev) => ({
        ...prev,
        imageUrls: [...prev.imageUrls, ...json.data!.urls].slice(0, 8),
      }));
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Image upload failed.' });
    } finally {
      setUploadingImages(false);
    }
  };

  const handleSubmitProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const priceNum = Number(form.priceZmw);
      if (!Number.isFinite(priceNum) || priceNum <= 0) {
        throw new Error('Please enter a valid price in ZMW.');
      }
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        districtCode: form.districtCode,
        suburbArea: form.suburbArea.trim(),
        transactionType: form.transactionType,
        propertyType: form.propertyType,
        tenureType: form.tenureType,
        priceNgwee: Math.round(priceNum * 100),
        pricePeriod: form.transactionType === 'for_sale' ? 'total' : form.pricePeriod,
        depositNgwee: form.depositZmw ? Math.round(Number(form.depositZmw) * 100) : null,
        bedrooms: form.bedrooms ? Number(form.bedrooms) : null,
        bathrooms: form.bathrooms ? Number(form.bathrooms) : null,
        areaSqm: form.areaSqm ? Number(form.areaSqm) : null,
        areaHectares: form.areaHectares ? Number(form.areaHectares) : null,
        furnished: form.furnished,
        hasBorehole: form.hasBorehole,
        hasSolarBackup: form.hasSolarBackup,
        hasWallFence: form.hasWallFence,
        status: form.status,
        imageUrls:
          form.imageUrls.length > 0 ? form.imageUrls : ['/images/properties/modern-solwezi-house.jpg'],
      };

      if (editingId) {
        await apiFetch(`/properties/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setFeedback({ type: 'success', text: 'Property advertisement updated successfully.' });
      } else {
        await apiFetch('/properties', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setFeedback({ type: 'success', text: 'Property published! Buyers and tenants can now browse and inquire.' });
      }
      setEditingId(null);
      setForm(EMPTY_FORM);
      void loadMine();
      void loadProperties();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Could not save property.' });
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (p: PropertyItem) => {
    setEditingId(p.id);
    setForm({
      title: p.title,
      description: p.description,
      districtCode: p.districtCode,
      suburbArea: p.suburbArea,
      transactionType: p.transactionType,
      propertyType: p.propertyType,
      tenureType: p.tenureType,
      priceZmw: String(Math.round(p.priceNgwee / 100)),
      pricePeriod: p.pricePeriod,
      depositZmw: p.depositNgwee ? String(Math.round(p.depositNgwee / 100)) : '',
      bedrooms: p.bedrooms !== null ? String(p.bedrooms) : '',
      bathrooms: p.bathrooms !== null ? String(p.bathrooms) : '',
      areaSqm: p.areaSqm !== null ? String(p.areaSqm) : '',
      areaHectares: p.areaHectares !== null ? String(p.areaHectares) : '',
      furnished: p.furnished,
      hasBorehole: p.hasBorehole,
      hasSolarBackup: p.hasSolarBackup,
      hasWallFence: p.hasWallFence,
      status: p.status,
      imageUrls: p.imageUrls ?? [],
    });
    setFeedback(null);
    setActiveTab('advertise');
  };

  const handleArchive = async (id: string) => {
    try {
      await apiFetch(`/properties/${id}`, { method: 'DELETE' });
      setMyProperties((prev) => prev.filter((p) => p.id !== id));
      setFeedback({ type: 'success', text: 'Property archived.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to archive property.' });
    }
  };

  const handleRespondInquiry = async (inquiryId: string, decision: 'accepted' | 'declined' | 'completed') => {
    const ownerResponse =
      responseNotes[inquiryId]?.trim() ||
      (decision === 'accepted'
        ? 'Thank you! Your request has been accepted. Let us coordinate viewing and legal documentation.'
        : decision === 'completed'
          ? 'Viewing / handover completed. Thank you.'
          : 'Thank you for your interest. This request cannot be accepted at this time.');
    try {
      await apiFetch(`/properties/inquiries/${inquiryId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision, ownerResponse }),
      });
      setFeedback({ type: 'success', text: `Inquiry marked as ${formatPropertyInquiryStatus(decision)}.` });
      void loadMine();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Could not update inquiry.' });
    }
  };

  const resetFilters = () => {
    setQ('');
    setDistrict('');
    setPropertyType('');
    setTenureType('');
    setMinPriceZmw('');
    setMaxPriceZmw('');
    setMinBedrooms('');
    setSort('newest');
  };

  return (
    <div className="space-y-6">
      {/* Zambian Real Estate & Land Hero Banner */}
      <section className="rounded-3xl bg-gradient-to-r from-[#0F5C00] via-[#198A00] to-[#EF7D00] p-6 sm:p-8 text-white shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur px-3 py-1 text-xs font-semibold">
              <Building2 className="h-3.5 w-3.5" />
              Verified Zambian Property &amp; Land Marketplace
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Real Estate, Land &amp; Rentals
            </h1>
            <p className="text-sm text-white/90">
              Buy titled houses, residential plots, commercial buildings, and farmland — or rent executive apartments
              across Solwezi, Manyama, and Kalumbila directly from verified property owners.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(EMPTY_FORM);
                setActiveTab('advertise');
              }}
              className="inline-flex items-center gap-2 rounded-full bg-white text-[#198A00] hover:bg-slate-100 font-bold text-sm px-5 py-2.5 shadow-sm transition"
            >
              <Plus className="h-4 w-4" />
              Advertise Property / Land
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('mine')}
              className="inline-flex items-center gap-2 rounded-full bg-black/25 hover:bg-black/35 text-white border border-white/30 font-semibold text-sm px-5 py-2.5 transition"
            >
              My Properties &amp; Inquiries
            </button>
          </div>
        </div>
      </section>

      {/* Module Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-surface-border pb-3">
        {(
          [
            { id: 'all', label: 'All Properties', icon: <Building2 className="h-4 w-4" /> },
            { id: 'for_sale', label: 'For Sale', icon: <Home className="h-4 w-4" /> },
            { id: 'for_rent', label: 'For Rent', icon: <Home className="h-4 w-4" /> },
            { id: 'land', label: 'Land & Plots', icon: <LandPlot className="h-4 w-4" /> },
            { id: 'advertise', label: editingId ? 'Edit Property' : 'Advertise Property', icon: <Plus className="h-4 w-4" /> },
            { id: 'mine', label: 'My Properties & Inquiries', icon: <FileCheck2 className="h-4 w-4" /> },
          ] as Array<{ id: ActiveTab; label: string; icon: React.ReactNode }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition ${
              activeTab === tab.id
                ? 'bg-gradient-to-r from-[#198A00] to-[#0F6B00] text-white shadow-sm'
                : 'bg-ebay-panel text-ebay-ink hover:bg-slate-200/70'
            }`}
          >
            {tab.icon}
            {tab.label}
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

      {/* BROWSE / FILTER VIEW */}
      {activeTab !== 'advertise' && activeTab !== 'mine' && (
        <div className="space-y-5">
          {/* Interactive Buyer GIS Map & Multi-Photo Property Popup Explorer */}
          {!loading && properties.length > 0 && (
            <RealEstateExplorerMap
              properties={properties}
              onSpatialFilterChange={setSpatialFilter}
              clearPinSignal={clearPinSignal}
            />
          )}

          {/* Filter Bar */}
          <div className="rounded-2xl border border-surface-border bg-ebay-panel/60 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative">
                <Search className="h-4 w-4 text-ebay-muted absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search suburb, title, plot size..."
                  className="w-full rounded-xl border border-surface-border bg-white pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#198A00]"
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
                aria-label="Filter by property type"
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value)}
                className="rounded-xl border border-surface-border bg-white px-3 py-2 text-sm"
              >
                <option value="">All Property Types</option>
                <option value="bedsitter">Bedsitter / Studio</option>
                <option value="house">House</option>
                <option value="apartment">Apartment</option>
                <option value="residential_plot">Residential Plot</option>
                <option value="commercial_land">Commercial Land</option>
                <option value="farm_smallholding">Farm / Smallholding</option>
                <option value="commercial_building">Commercial Building</option>
                <option value="boarding_house">Boarding House</option>
              </select>

              <select
                aria-label="Filter by land tenure"
                value={tenureType}
                onChange={(e) => setTenureType(e.target.value)}
                className="rounded-xl border border-surface-border bg-white px-3 py-2 text-sm"
              >
                <option value="">All Title / Tenure Types</option>
                <option value="certificate_of_title">Certificate of Title</option>
                <option value="council_offer_letter">Council Offer Letter</option>
                <option value="traditional_customary">Traditional / Chief&apos;s Consent</option>
                <option value="leasehold">Leasehold</option>
                <option value="not_applicable">Rental / Tenancy</option>
              </select>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-center">
              <input
                type="number"
                min={0}
                value={minPriceZmw}
                onChange={(e) => setMinPriceZmw(e.target.value)}
                placeholder="Min ZMW"
                className="rounded-xl border border-surface-border bg-white px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={0}
                value={maxPriceZmw}
                onChange={(e) => setMaxPriceZmw(e.target.value)}
                placeholder="Max ZMW"
                className="rounded-xl border border-surface-border bg-white px-3 py-2 text-sm"
              />
              <select
                aria-label="Minimum bedrooms"
                value={minBedrooms}
                onChange={(e) => setMinBedrooms(e.target.value)}
                className="rounded-xl border border-surface-border bg-white px-3 py-2 text-sm"
              >
                <option value="">Any Bedrooms</option>
                <option value="1">1+ Bedrooms</option>
                <option value="2">2+ Bedrooms</option>
                <option value="3">3+ Bedrooms</option>
                <option value="4">4+ Bedrooms</option>
              </select>
              <select
                aria-label="Sort properties"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="rounded-xl border border-surface-border bg-white px-3 py-2 text-sm"
              >
                <option value="newest">Newest First</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-xl border border-surface-border bg-white hover:bg-ebay-panel px-3 py-2 text-xs font-semibold text-ebay-muted hover:text-ebay-ink"
              >
                Reset Filters
              </button>
            </div>
          </div>

          {/* Live GIS Spatial Radius Filter Banner */}
          {spatialFilter?.active && !loading && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-blue-950">
                <MapPin className="h-4 w-4 text-[#2563EB] shrink-0" />
                <span>
                  Showing {displayedProperties.length} of {properties.length}{' '}
                  {displayedProperties.length === 1 ? 'property' : 'properties'}
                  {spatialFilter.radiusKm > 0
                    ? ` within ${spatialFilter.radiusKm} km of your GIS pin`
                    : ' sorted nearest to your GIS pin'}
                  {spatialFilter.radiusKm > 0 ? ' (sorted nearest first)' : ''}.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setClearPinSignal((n) => n + 1)}
                className="rounded-full bg-white border border-blue-300 hover:bg-blue-100 px-3 py-1 text-xs font-bold text-blue-900"
              >
                Clear GIS Pin
              </button>
            </div>
          )}

          {/* Results */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-80 rounded-2xl bg-ebay-panel animate-pulse" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">{error}</div>
          ) : displayedProperties.length === 0 ? (
            <div className="rounded-2xl border border-surface-border bg-white p-10 text-center space-y-3">
              {spatialFilter?.active ? (
                <>
                  <p className="font-bold text-ebay-ink">
                    0 properties found within {spatialFilter.radiusKm} km of your GIS pin.
                  </p>
                  <p className="text-xs text-ebay-muted max-w-md mx-auto">
                    Drag your blue pin closer to Solwezi, Manyama, or Kalumbila on the map above, increase the radius
                    slider, or clear the pin to view all {properties.length} properties.
                  </p>
                  <button
                    type="button"
                    onClick={() => setClearPinSignal((n) => n + 1)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold"
                  >
                    Clear GIS Pin &amp; Show All Properties
                  </button>
                </>
              ) : (
                <>
                  <p className="font-bold text-ebay-ink">No properties match your current filters.</p>
                  <p className="text-xs text-ebay-muted">Try clearing filters or advertise a property in this area.</p>
                </>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {displayedProperties.map((p) => {
                const cover = p.imageUrls[0] ?? '/images/properties/modern-solwezi-house.jpg';
                const periodLabel = formatPricePeriod(p.pricePeriod);
                const distFromPin = spatialFilter?.active ? spatialFilter.distanceById[p.id] : undefined;
                return (
                  <Link
                    key={p.id}
                    href={`/real-estate/${p.slug}`}
                    className="group rounded-2xl border border-surface-border bg-white overflow-hidden hover:shadow-lg transition flex flex-col"
                  >
                    <div className="relative aspect-[16/10] bg-ebay-panel overflow-hidden">
                      <img
                        src={cover}
                        alt={p.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-bold text-white shadow-sm ${
                            p.transactionType === 'for_sale'
                              ? 'bg-[#198A00]'
                              : p.transactionType === 'for_rent'
                                ? 'bg-[#EF7D00]'
                                : 'bg-[#111111]'
                          }`}
                        >
                          {formatPropertyTransactionType(p.transactionType)}
                        </span>
                        <span className="rounded-full bg-white/95 text-ebay-ink px-2.5 py-1 text-[11px] font-semibold shadow-sm">
                          {formatPropertyType(p.propertyType)}
                        </span>
                      </div>
                      {typeof distFromPin === 'number' && (
                        <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-[#2563EB]/95 text-white px-2.5 py-1 text-[11px] font-bold shadow-md">
                          <MapPin className="h-3 w-3" />
                          {formatDistanceLabel(distFromPin)} from your pin
                        </span>
                      )}
                      {p.status === 'under_offer' && (
                        <span className="absolute top-3 right-3 rounded-full bg-[#DE2010] text-white px-2.5 py-1 text-[11px] font-bold">
                          Under Offer
                        </span>
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-xl font-extrabold text-[#198A00]">
                            {formatZmwClient(p.priceNgwee)}
                            {periodLabel && (
                              <span className="text-xs font-semibold text-ebay-muted ml-1">{periodLabel}</span>
                            )}
                          </p>
                          <span className="text-[11px] font-semibold text-ebay-muted bg-ebay-panel px-2 py-0.5 rounded-full">
                            {formatTenureType(p.tenureType)}
                          </span>
                        </div>
                        <h2 className="font-bold text-sm text-ebay-ink group-hover:text-[#198A00] line-clamp-2">
                          {p.title}
                        </h2>
                        <p className="inline-flex items-center gap-1 text-xs text-ebay-muted">
                          <MapPin className="h-3.5 w-3.5 text-[#EF7D00] shrink-0" />
                          <span>
                            {p.suburbArea}, {p.districtName}
                          </span>
                        </p>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-surface-border">
                        <div className="flex flex-wrap items-center gap-3 text-xs text-ebay-ink font-medium">
                          {p.bedrooms !== null && (
                            <span className="inline-flex items-center gap-1">
                              <BedDouble className="h-3.5 w-3.5 text-ebay-muted" />
                              {p.bedrooms} Bed
                            </span>
                          )}
                          {p.bathrooms !== null && (
                            <span className="inline-flex items-center gap-1">
                              <Bath className="h-3.5 w-3.5 text-ebay-muted" />
                              {p.bathrooms} Bath
                            </span>
                          )}
                          {p.areaHectares !== null ? (
                            <span className="inline-flex items-center gap-1">
                              <LandPlot className="h-3.5 w-3.5 text-ebay-muted" />
                              {p.areaHectares} ha
                            </span>
                          ) : p.areaSqm !== null ? (
                            <span className="inline-flex items-center gap-1">
                              <LandPlot className="h-3.5 w-3.5 text-ebay-muted" />
                              {p.areaSqm.toLocaleString()} m²
                            </span>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap gap-1">
                            {p.hasBorehole && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold bg-trust-50 text-[#198A00] px-2 py-0.5 rounded-full">
                                <Droplets className="h-3 w-3" /> Borehole
                              </span>
                            )}
                            {p.hasSolarBackup && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold bg-amber-50 text-[#EF7D00] px-2 py-0.5 rounded-full">
                                <Sun className="h-3 w-3" /> Solar
                              </span>
                            )}
                            {p.hasWallFence && (
                              <span className="text-[10px] font-semibold bg-ebay-panel text-ebay-ink px-2 py-0.5 rounded-full">
                                Wall Fence
                              </span>
                            )}
                          </div>
                          {p.owner?.verified && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#198A00]">
                              <ShieldCheck className="h-3.5 w-3.5" /> Verified Owner
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ADVERTISE / EDIT PROPERTY (CRUD FORM) */}
      {activeTab === 'advertise' && (
        <form
          onSubmit={handleSubmitProperty}
          className="rounded-3xl border border-surface-border bg-white p-6 space-y-5 max-w-4xl"
        >
          <div className="flex items-center justify-between gap-3 border-b border-surface-border pb-3">
            <div>
              <h2 className="text-lg font-extrabold text-ebay-ink">
                {editingId ? 'Edit Property Advertisement' : 'Advertise Property or Land'}
              </h2>
              <p className="text-xs text-ebay-muted">
                Verified property owners can list houses, apartments, residential/commercial land plots, and farms for
                sale or rent.
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm(EMPTY_FORM);
                }}
                className="text-xs font-semibold text-ebay-muted hover:text-ebay-ink underline"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-ebay-ink mb-1">Property Headline *</label>
              <input
                required
                minLength={6}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Executive 3-Bedroom House on Title with Borehole — Kimbale"
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Listing Type *</label>
              <select
                value={form.transactionType}
                onChange={(e) =>
                  setForm({
                    ...form,
                    transactionType: e.target.value,
                    pricePeriod: e.target.value === 'for_sale' ? 'total' : 'per_month',
                  })
                }
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm bg-white"
              >
                <option value="for_sale">For Sale</option>
                <option value="for_rent">For Rent</option>
                <option value="lease_commercial">Commercial Lease</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Property / Land Category *</label>
              <select
                value={form.propertyType}
                onChange={(e) => setForm({ ...form, propertyType: e.target.value })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm bg-white"
              >
                <option value="bedsitter">Bedsitter / Studio</option>
                <option value="house">House</option>
                <option value="apartment">Apartment</option>
                <option value="residential_plot">Residential Plot</option>
                <option value="commercial_land">Commercial Land</option>
                <option value="farm_smallholding">Farm / Smallholding</option>
                <option value="commercial_building">Commercial Building</option>
                <option value="boarding_house">Boarding House</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Zambian Land Tenure / Title *</label>
              <select
                value={form.tenureType}
                onChange={(e) => setForm({ ...form, tenureType: e.target.value })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm bg-white"
              >
                <option value="certificate_of_title">Certificate of Title (Ministry of Lands)</option>
                <option value="council_offer_letter">Council Offer Letter</option>
                <option value="traditional_customary">Traditional / Chief&apos;s Consent</option>
                <option value="leasehold">Leasehold</option>
                <option value="not_applicable">Rental / Tenancy</option>
              </select>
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
              <label className="block text-xs font-bold text-ebay-ink mb-1">Suburb / Area / Road *</label>
              <input
                required
                value={form.suburbArea}
                onChange={(e) => setForm({ ...form, suburbArea: e.target.value })}
                placeholder="e.g. Kimbale, Mushitala, Kalumbila Town"
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">
                Price in ZMW ({form.transactionType === 'for_sale' ? 'Total Sale Price' : 'Rent / Lease'}) *
              </label>
              <input
                required
                type="number"
                min={100}
                value={form.priceZmw}
                onChange={(e) => setForm({ ...form, priceZmw: e.target.value })}
                placeholder="e.g. 145000"
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>

            {form.transactionType !== 'for_sale' && (
              <>
                <div>
                  <label className="block text-xs font-bold text-ebay-ink mb-1">Billing Period</label>
                  <select
                    value={form.pricePeriod}
                    onChange={(e) => setForm({ ...form, pricePeriod: e.target.value })}
                    className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm bg-white"
                  >
                    <option value="per_month">Per Month</option>
                    <option value="per_year">Per Year</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-ebay-ink mb-1">Security Deposit (ZMW, optional)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.depositZmw}
                    onChange={(e) => setForm({ ...form, depositZmw: e.target.value })}
                    placeholder="e.g. 9500"
                    className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Bedrooms (optional for land)</label>
              <input
                type="number"
                min={0}
                value={form.bedrooms}
                onChange={(e) => setForm({ ...form, bedrooms: e.target.value })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Bathrooms (optional for land)</label>
              <input
                type="number"
                min={0}
                value={form.bathrooms}
                onChange={(e) => setForm({ ...form, bathrooms: e.target.value })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Plot / Floor Area (m²)</label>
              <input
                type="number"
                min={0}
                step="0.1"
                value={form.areaSqm}
                onChange={(e) => setForm({ ...form, areaSqm: e.target.value })}
                placeholder="e.g. 1200 (for 40m × 30m)"
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Farm / Land Size (Hectares)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={form.areaHectares}
                onChange={(e) => setForm({ ...form, areaHectares: e.target.value })}
                placeholder="e.g. 5.0"
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-ebay-ink mb-1">Full Description *</label>
              <textarea
                required
                minLength={20}
                rows={4}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Describe access roads, ZESCO power, water supply, title deed status, beaconed boundaries, and viewing terms..."
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Utilities & Features Checkboxes */}
          <div className="flex flex-wrap gap-4 pt-1">
            {[
              { key: 'hasBorehole', label: 'Borehole / Water Tank' },
              { key: 'hasSolarBackup', label: 'Solar Power Backup' },
              { key: 'hasWallFence', label: 'Wall Fence / Gate' },
              { key: 'furnished', label: 'Furnished' },
            ].map((feat) => (
              <label key={feat.key} className="inline-flex items-center gap-2 text-xs font-semibold text-ebay-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form[feat.key as keyof typeof form])}
                  onChange={(e) => setForm({ ...form, [feat.key]: e.target.checked })}
                  className="rounded border-surface-border text-[#198A00] focus:ring-[#198A00]"
                />
                {feat.label}
              </label>
            ))}
          </div>

          {/* Multi-Image Uploader */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-ebay-ink">Property Photos (up to 8 images)</label>
            <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-surface-border hover:border-[#198A00] bg-ebay-panel/40 p-5 cursor-pointer transition">
              <Upload className="h-5 w-5 text-[#198A00] mb-1" />
              <span className="text-xs font-semibold text-ebay-ink">
                {uploadingImages ? 'Uploading property photos...' : 'Click to upload JPG/PNG/WebP photos'}
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={uploadingImages}
                onChange={(e) => void handleImageFiles(e.target.files)}
                className="hidden"
              />
            </label>
            {form.imageUrls.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 pt-2">
                {form.imageUrls.map((url, idx) => (
                  <div key={url + idx} className="relative aspect-[4/3] rounded-xl overflow-hidden border border-surface-border">
                    <img src={url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          imageUrls: prev.imageUrls.filter((_, i) => i !== idx),
                        }))
                      }
                      aria-label="Remove photo"
                      className="absolute top-1 right-1 rounded-full bg-black/70 text-white p-1 hover:bg-red-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#198A00] to-[#0F6B00] hover:from-[#147000] hover:to-[#0A4D00] text-white font-bold text-sm px-6 py-2.5 shadow-sm disabled:opacity-60"
            >
              <ImagePlus className="h-4 w-4" />
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Publish Property Advertisement'}
            </button>
          </div>
        </form>
      )}

      {/* MY PROPERTIES & INCOMING INQUIRIES */}
      {activeTab === 'mine' && (
        <div className="space-y-6">
          {mineLoading ? (
            <div className="h-40 rounded-2xl bg-ebay-panel animate-pulse" />
          ) : mineAuthError ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900 space-y-2">
              <p className="font-bold">Sign in required</p>
              <p>{mineAuthError}</p>
              <Link
                href="/login"
                className="inline-block rounded-full bg-[#198A00] text-white font-semibold text-xs px-4 py-2"
              >
                Sign In to Manage Properties
              </Link>
            </div>
          ) : (
            <>
              {/* Owner's Properties */}
              <section className="space-y-3">
                <h2 className="text-base font-extrabold text-ebay-ink">
                  Your Property Advertisements ({myProperties.length})
                </h2>
                {myProperties.length === 0 ? (
                  <p className="text-sm text-ebay-muted">You have not advertised any properties yet.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {myProperties.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-2xl border border-surface-border bg-white p-4 flex gap-4 items-start"
                      >
                        <img
                          src={p.imageUrls[0] ?? '/images/properties/modern-solwezi-house.jpg'}
                          alt={p.title}
                          className="w-24 h-20 rounded-xl object-cover shrink-0 bg-ebay-panel"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[#198A00]">
                              {formatPropertyTransactionType(p.transactionType)} · {formatPropertyStatus(p.status)}
                            </span>
                          </div>
                          <Link href={`/real-estate/${p.slug}`} className="font-bold text-sm text-ebay-ink hover:underline line-clamp-1">
                            {p.title}
                          </Link>
                          <p className="text-xs font-extrabold text-ebay-ink">
                            {formatZmwClient(p.priceNgwee)} {formatPricePeriod(p.pricePeriod)}
                          </p>
                          <div className="flex items-center gap-2 pt-1.5">
                            <button
                              type="button"
                              onClick={() => startEdit(p)}
                              className="inline-flex items-center gap-1 rounded-full border border-surface-border px-3 py-1 text-xs font-semibold hover:bg-ebay-panel"
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleArchive(p.id)}
                              className="inline-flex items-center gap-1 rounded-full border border-red-200 text-red-700 px-3 py-1 text-xs font-semibold hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Archive
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Incoming Buyer / Tenant Inquiries */}
              <section className="space-y-3">
                <h2 className="text-base font-extrabold text-ebay-ink">
                  Incoming Viewing, Buy &amp; Rent Inquiries ({myInquiries.length})
                </h2>
                {myInquiries.length === 0 ? (
                  <p className="text-sm text-ebay-muted">
                    No buyer or tenant inquiries yet. Incoming viewing requests, purchase offers, and rental
                    applications will appear here.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {myInquiries.map((inq) => (
                      <div key={inq.id} className="rounded-2xl border border-surface-border bg-white p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="inline-block rounded-full bg-trust-50 text-[#198A00] text-[11px] font-bold px-2.5 py-0.5 mr-2">
                              {formatPropertyInquiryType(inq.inquiryType)}
                            </span>
                            <Link href={`/real-estate/${inq.propertySlug}`} className="font-bold text-sm text-ebay-ink hover:underline">
                              {inq.propertyTitle}
                            </Link>
                          </div>
                          <span className="text-xs font-semibold text-ebay-muted">
                            {formatPropertyInquiryStatus(inq.status)}
                          </span>
                        </div>
                        <p className="text-xs text-ebay-muted">
                          From <strong className="text-ebay-ink">{inq.applicantName}</strong>
                          {inq.proposedAmountNgwee ? ` · Offer: ${formatZmwClient(inq.proposedAmountNgwee)}` : ''}
                          {inq.leaseMonths ? ` · Lease: ${inq.leaseMonths} months` : ''}
                          {inq.preferredDate ? ` · Preferred Date: ${new Date(inq.preferredDate).toLocaleDateString()}` : ''}
                        </p>
                        <p className="text-sm text-ebay-ink bg-ebay-panel/60 rounded-xl p-3">{inq.message}</p>

                        {inq.status === 'pending' && (
                          <div className="flex flex-col sm:flex-row gap-2 pt-1">
                            <input
                              type="text"
                              value={responseNotes[inq.id] ?? ''}
                              onChange={(e) => setResponseNotes({ ...responseNotes, [inq.id]: e.target.value })}
                              placeholder="Optional response note (e.g. viewing time or next steps)..."
                              className="flex-1 rounded-xl border border-surface-border px-3 py-1.5 text-xs"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => void handleRespondInquiry(inq.id, 'accepted')}
                                className="inline-flex items-center gap-1 rounded-full bg-[#198A00] text-white text-xs font-bold px-4 py-1.5 hover:bg-[#147000]"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Accept
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRespondInquiry(inq.id, 'declined')}
                                className="rounded-full border border-red-200 text-red-700 text-xs font-bold px-4 py-1.5 hover:bg-red-50"
                              >
                                Decline
                              </button>
                            </div>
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
