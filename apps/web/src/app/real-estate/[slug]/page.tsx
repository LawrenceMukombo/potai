'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Bath,
  BedDouble,
  Calendar,
  CheckCircle2,
  Droplets,
  FileCheck2,
  Home,
  LandPlot,
  MapPin,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';
import { PropertyGpsEditor } from '@/components/PropertyGpsEditor';
import {
  formatPricePeriod,
  formatPropertyStatus,
  formatPropertyTransactionType,
  formatPropertyType,
  formatTenureType,
} from '@/lib/labels';

interface PropertyDetail {
  id: string;
  slug: string;
  title: string;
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
  owner: {
    id: string;
    displayName: string;
    verified: boolean;
  };
  createdAt: string;
}

export default function PropertyDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug;

  const [property, setProperty] = useState<PropertyDetail | null>(null);
  const [viewer, setViewer] = useState<{ id: string; roles: string[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activePhoto, setActivePhoto] = useState(0);

  // Action form state
  const [inquiryType, setInquiryType] = useState<'viewing_request' | 'purchase_offer' | 'rental_application'>(
    'viewing_request'
  );
  const [proposedZmw, setProposedZmw] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [leaseMonths, setLeaseMonths] = useState('12');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    apiFetch<{ id: string; roles: string[] }>('/auth/me')
      .then((res) => setViewer(res.data))
      .catch(() => setViewer(null));
  }, []);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    apiFetch<PropertyDetail>(`/properties/${slug}`)
      .then((res) => {
        setProperty(res.data);
        setProposedZmw(String(Math.round(res.data.priceNgwee / 100)));
        setInquiryType(
          res.data.transactionType === 'for_sale' ? 'purchase_offer' : 'rental_application'
        );
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load property details.'))
      .finally(() => setLoading(false));
  }, [slug]);

  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!property) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiFetch(`/properties/${property.id}/inquiries`, {
        method: 'POST',
        body: JSON.stringify({
          inquiryType,
          proposedAmountNgwee:
            inquiryType !== 'viewing_request' && proposedZmw
              ? Math.round(Number(proposedZmw) * 100)
              : undefined,
          preferredDate: preferredDate || undefined,
          leaseMonths: inquiryType === 'rental_application' && leaseMonths ? Number(leaseMonths) : undefined,
          message: message.trim(),
        }),
      });
      setFeedback({
        type: 'success',
        text: 'Your request has been sent to the verified property owner. You will receive a live notification when they respond.',
      });
      setMessage('');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not send request. Please sign in as a verified user.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="h-96 rounded-3xl bg-ebay-panel animate-pulse" />;
  }

  if (error || !property) {
    return (
      <div className="rounded-3xl border border-red-200 bg-red-50 p-6 space-y-3">
        <p className="font-bold text-red-700">{error ?? 'Property not found.'}</p>
        <Link href="/real-estate" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#198A00] hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to Real Estate &amp; Land
        </Link>
      </div>
    );
  }

  const photos =
    property.imageUrls.length > 0 ? property.imageUrls : ['/images/properties/modern-solwezi-house.jpg'];
  const periodLabel = formatPricePeriod(property.pricePeriod);

  return (
    <div className="space-y-6">
      <Link
        href="/real-estate"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-ebay-muted hover:text-[#198A00]"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Real Estate &amp; Land
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Gallery & Full Details */}
        <div className="lg:col-span-2 space-y-5">
          {/* Photo Gallery */}
          <div className="rounded-3xl border border-surface-border bg-white overflow-hidden">
            <div className="relative aspect-[16/10] bg-ebay-panel">
              <img
                src={photos[activePhoto] ?? photos[0]}
                alt={property.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute top-4 left-4 flex flex-wrap gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold text-white shadow ${
                    property.transactionType === 'for_sale'
                      ? 'bg-[#198A00]'
                      : property.transactionType === 'for_rent'
                        ? 'bg-[#EF7D00]'
                        : 'bg-[#111111]'
                  }`}
                >
                  {formatPropertyTransactionType(property.transactionType)}
                </span>
                <span className="rounded-full bg-white/95 text-ebay-ink px-3 py-1 text-xs font-semibold shadow">
                  {formatPropertyType(property.propertyType)}
                </span>
                <span className="rounded-full bg-white/95 text-[#198A00] px-3 py-1 text-xs font-bold shadow">
                  {formatPropertyStatus(property.status)}
                </span>
              </div>
            </div>
            {photos.length > 1 && (
              <div className="p-3 flex gap-2 overflow-x-auto border-t border-surface-border">
                {photos.map((url, idx) => (
                  <button
                    key={url + idx}
                    type="button"
                    onClick={() => setActivePhoto(idx)}
                    className={`w-20 h-16 rounded-xl overflow-hidden border-2 shrink-0 ${
                      activePhoto === idx ? 'border-[#198A00]' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={url} alt={`Photo ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Headline, Key Specs & Description */}
          <div className="rounded-3xl border border-surface-border bg-white p-6 space-y-5">
            <div className="space-y-2">
              <h1 className="text-2xl font-extrabold text-ebay-ink">{property.title}</h1>
              <p className="inline-flex items-center gap-1.5 text-sm text-ebay-muted">
                <MapPin className="h-4 w-4 text-[#EF7D00]" />
                {property.suburbArea}, {property.districtName}, North-Western Province, Zambia
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-ebay-panel/70 p-3">
                <p className="text-[11px] text-ebay-muted font-semibold">Land Tenure / Title</p>
                <p className="text-xs font-bold text-ebay-ink mt-1 flex items-center gap-1">
                  <FileCheck2 className="h-3.5 w-3.5 text-[#198A00]" />
                  {formatTenureType(property.tenureType)}
                </p>
              </div>
              {property.bedrooms !== null && (
                <div className="rounded-2xl bg-ebay-panel/70 p-3">
                  <p className="text-[11px] text-ebay-muted font-semibold">Bedrooms</p>
                  <p className="text-sm font-bold text-ebay-ink mt-1 flex items-center gap-1">
                    <BedDouble className="h-4 w-4 text-[#198A00]" /> {property.bedrooms}
                  </p>
                </div>
              )}
              {property.bathrooms !== null && (
                <div className="rounded-2xl bg-ebay-panel/70 p-3">
                  <p className="text-[11px] text-ebay-muted font-semibold">Bathrooms</p>
                  <p className="text-sm font-bold text-ebay-ink mt-1 flex items-center gap-1">
                    <Bath className="h-4 w-4 text-[#198A00]" /> {property.bathrooms}
                  </p>
                </div>
              )}
              {(property.areaHectares !== null || property.areaSqm !== null) && (
                <div className="rounded-2xl bg-ebay-panel/70 p-3">
                  <p className="text-[11px] text-ebay-muted font-semibold">Land / Floor Size</p>
                  <p className="text-sm font-bold text-ebay-ink mt-1 flex items-center gap-1">
                    <LandPlot className="h-4 w-4 text-[#198A00]" />
                    {property.areaHectares !== null
                      ? `${property.areaHectares} hectares`
                      : `${property.areaSqm?.toLocaleString()} m²`}
                  </p>
                </div>
              )}
            </div>

            {/* Utilities & Amenities */}
            <div className="flex flex-wrap gap-2">
              {property.hasBorehole && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-trust-50 text-[#198A00] text-xs font-semibold px-3 py-1">
                  <Droplets className="h-3.5 w-3.5" /> Borehole / Overhead Water
                </span>
              )}
              {property.hasSolarBackup && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 text-[#EF7D00] text-xs font-semibold px-3 py-1">
                  <Sun className="h-3.5 w-3.5" /> Solar Power Backup
                </span>
              )}
              {property.hasWallFence && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-ebay-panel text-ebay-ink text-xs font-semibold px-3 py-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#198A00]" /> Wall Fence &amp; Gate
                </span>
              )}
              {property.furnished && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-ebay-panel text-ebay-ink text-xs font-semibold px-3 py-1">
                  <Home className="h-3.5 w-3.5 text-[#198A00]" /> Furnished
                </span>
              )}
            </div>

            <div className="space-y-2 border-t border-surface-border pt-4">
              <h2 className="text-sm font-extrabold text-ebay-ink">Property Description</h2>
              <p className="text-sm text-ebay-ink leading-relaxed whitespace-pre-line">{property.description}</p>
            </div>
          </div>

          {/* Interactive Property GPS Location & Seller/Admin Multi-Option Coordinate Editor */}
          <PropertyGpsEditor
            propertyId={property.id}
            title={property.title}
            suburbArea={property.suburbArea}
            initialLat={property.latitude ?? null}
            initialLng={property.longitude ?? null}
            gpsVerified={Boolean(property.gpsVerified)}
            gpsSource={property.gpsSource}
            canEdit={Boolean(
              viewer &&
                (viewer.id === property.owner.id ||
                  viewer.roles.includes('superadmin') ||
                  viewer.roles.includes('config_admin') ||
                  viewer.roles.includes('moderator'))
            )}
            onUpdated={(next) =>
              setProperty((prev) =>
                prev
                  ? {
                      ...prev,
                      latitude: next.latitude,
                      longitude: next.longitude,
                      gpsVerified: next.gpsVerified,
                      gpsSource: next.gpsSource,
                    }
                  : prev
              )
            }
          />
        </div>

        {/* Right Column: Price, Owner Card, Buy/Rent/Viewing Action Form */}
        <div className="space-y-5">
          {/* Pricing & Owner Card */}
          <div className="rounded-3xl border border-surface-border bg-white p-5 space-y-4">
            <div>
              <p className="text-xs font-semibold text-ebay-muted uppercase tracking-wide">
                {formatPropertyTransactionType(property.transactionType)}
              </p>
              <p className="text-3xl font-extrabold text-[#198A00] mt-1">
                {formatZmwClient(property.priceNgwee)}
                {periodLabel && <span className="text-sm font-semibold text-ebay-muted ml-1">{periodLabel}</span>}
              </p>
              {property.depositNgwee && (
                <p className="text-xs text-ebay-muted mt-1">
                  Security deposit: <strong>{formatZmwClient(property.depositNgwee)}</strong>
                </p>
              )}
            </div>

            <div className="rounded-2xl bg-ebay-panel/70 p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] text-ebay-muted">Property Owner / Landlord</p>
                <Link
                  href={`/sellers/${property.owner.id}`}
                  className="text-sm font-bold text-ebay-ink hover:text-[#198A00] hover:underline"
                >
                  {property.owner.displayName}
                </Link>
              </div>
              {property.owner.verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-trust-50 text-[#198A00] text-[11px] font-bold px-2.5 py-1">
                  <ShieldCheck className="h-3.5 w-3.5" /> KYC Verified
                </span>
              )}
            </div>
          </div>

          {/* Buy / Rent / Schedule Viewing Form */}
          <form
            onSubmit={handleSubmitInquiry}
            className="rounded-3xl border border-surface-border bg-white p-5 space-y-4"
          >
            <h2 className="text-sm font-extrabold text-ebay-ink">Take Action on This Property</h2>

            <div className="grid grid-cols-2 gap-2">
              {property.transactionType === 'for_sale' ? (
                <button
                  type="button"
                  onClick={() => setInquiryType('purchase_offer')}
                  className={`rounded-xl py-2 px-3 text-xs font-bold border transition ${
                    inquiryType === 'purchase_offer'
                      ? 'bg-[#198A00] text-white border-[#198A00]'
                      : 'bg-white text-ebay-ink border-surface-border hover:bg-ebay-panel'
                  }`}
                >
                  Buy / Make Offer
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setInquiryType('rental_application')}
                  className={`rounded-xl py-2 px-3 text-xs font-bold border transition ${
                    inquiryType === 'rental_application'
                      ? 'bg-[#EF7D00] text-white border-[#EF7D00]'
                      : 'bg-white text-ebay-ink border-surface-border hover:bg-ebay-panel'
                  }`}
                >
                  Apply to Rent
                </button>
              )}
              <button
                type="button"
                onClick={() => setInquiryType('viewing_request')}
                className={`rounded-xl py-2 px-3 text-xs font-bold border transition inline-flex items-center justify-center gap-1 ${
                  inquiryType === 'viewing_request'
                    ? 'bg-[#111111] text-white border-[#111111]'
                    : 'bg-white text-ebay-ink border-surface-border hover:bg-ebay-panel'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" /> Schedule Viewing
              </button>
            </div>

            {inquiryType !== 'viewing_request' && (
              <div>
                <label className="block text-xs font-bold text-ebay-ink mb-1">
                  {inquiryType === 'purchase_offer' ? 'Your Purchase Offer (ZMW)' : 'Proposed Rent (ZMW)'}
                </label>
                <input
                  type="number"
                  min={100}
                  value={proposedZmw}
                  onChange={(e) => setProposedZmw(e.target.value)}
                  className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
                />
              </div>
            )}

            {inquiryType === 'rental_application' && (
              <div>
                <label className="block text-xs font-bold text-ebay-ink mb-1">Desired Lease Duration (Months)</label>
                <select
                  value={leaseMonths}
                  onChange={(e) => setLeaseMonths(e.target.value)}
                  className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm bg-white"
                >
                  <option value="6">6 Months</option>
                  <option value="12">12 Months (1 Year)</option>
                  <option value="24">24 Months (2 Years)</option>
                  <option value="36">36 Months (3 Years)</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">
                Preferred Viewing / Move-In Date (optional)
              </label>
              <input
                type="date"
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Message to Verified Owner *</label>
              <textarea
                required
                minLength={10}
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={
                  inquiryType === 'purchase_offer'
                    ? 'State your payment readiness, request title deed inspection, or propose viewing...'
                    : inquiryType === 'rental_application'
                      ? 'Introduce yourself, desired move-in date, and number of occupants...'
                      : 'Propose your preferred day and time to inspect the property...'
                }
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>

            {feedback && (
              <div
                className={`rounded-xl px-3 py-2 text-xs font-medium border ${
                  feedback.type === 'success'
                    ? 'bg-trust-50 border-[#198A00]/30 text-[#198A00]'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-gradient-to-r from-[#198A00] to-[#0F6B00] hover:from-[#147000] hover:to-[#0A4D00] text-white font-bold text-sm py-2.5 shadow-sm disabled:opacity-60"
            >
              {submitting
                ? 'Sending...'
                : inquiryType === 'purchase_offer'
                  ? 'Submit Purchase Offer'
                  : inquiryType === 'rental_application'
                    ? 'Submit Rental Application'
                    : 'Request Property Viewing'}
            </button>

            <p className="text-[11px] text-ebay-muted text-center">
              Safe Zambian Land Rule: Always verify Certificate of Title at the Ministry of Lands / Council before
              releasing funds.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
