'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Calendar, CheckCircle2, Clock, MapPin, ShieldCheck, Wrench } from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';
import { formatServiceCategory, formatServicePricing } from '@/lib/labels';

interface CommissionCalc {
  ruleName: string;
  commissionBps: number;
  totalCommissionNgwee: number;
  netToProviderNgwee: number;
}

interface ServiceDetail {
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
  imageUrls: string[];
  districtName: string;
  provider: { id: string; displayName: string; verified: boolean };
  commissionPreview: CommissionCalc;
}

export default function ServiceDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug;

  const [service, setService] = useState<ServiceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [budgetZmw, setBudgetZmw] = useState('');
  const [locationArea, setLocationArea] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [jobDetails, setJobDetails] = useState('');
  const [liveCommission, setLiveCommission] = useState<CommissionCalc | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!slug) return;
    apiFetch<ServiceDetail>(`/services/${slug}`)
      .then((res) => {
        setService(res.data);
        setBudgetZmw(String(Math.round(res.data.rateNgwee / 100)));
        setLiveCommission(res.data.commissionPreview);
      })
      .catch(() => setService(null))
      .finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    if (!service || !budgetZmw || Number(budgetZmw) <= 0) return;
    const ngwee = Math.round(Number(budgetZmw) * 100);
    apiFetch<CommissionCalc>(
      `/commission-rules/preview?scope=services&categoryCode=${encodeURIComponent(service.serviceCategory)}&amountNgwee=${ngwee}`
    )
      .then((res) => setLiveCommission(res.data))
      .catch(() => undefined);
  }, [service, budgetZmw]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!service) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiFetch(`/services/${service.id}/bookings`, {
        method: 'POST',
        body: JSON.stringify({
          locationArea: locationArea.trim(),
          preferredDate: preferredDate || undefined,
          proposedBudgetNgwee: Math.round(Number(budgetZmw) * 100),
          jobDetails: jobDetails.trim(),
        }),
      });
      setFeedback({
        type: 'success',
        text: 'Booking request sent! The verified provider has been notified and will confirm shortly.',
      });
      setJobDetails('');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Sign in as a verified user to book this service.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="h-96 rounded-3xl bg-ebay-panel animate-pulse" />;
  if (!service) {
    return (
      <div className="rounded-3xl border border-red-200 bg-red-50 p-6 space-y-2">
        <p className="font-bold text-red-700">Service not found.</p>
        <Link href="/services" className="text-sm font-semibold text-[#198A00] hover:underline">
          ← Back to Services &amp; Trades
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link href="/services" className="inline-flex items-center gap-1.5 text-xs font-semibold text-ebay-muted hover:text-[#198A00]">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Services &amp; Trades
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          <div className="rounded-3xl border border-surface-border bg-white overflow-hidden">
            <div className="relative aspect-[16/9] bg-ebay-panel">
              <img
                src={service.imageUrls[0] ?? '/images/listings/cordless-drill-kit.jpg'}
                alt={service.title}
                className="w-full h-full object-cover"
              />
              <span className="absolute top-4 left-4 rounded-full bg-[#198A00] text-white px-3 py-1 text-xs font-bold shadow">
                {formatServiceCategory(service.serviceCategory)}
              </span>
            </div>
            <div className="p-6 space-y-4">
              <h1 className="text-2xl font-extrabold text-ebay-ink">{service.title}</h1>
              <p className="inline-flex items-center gap-1.5 text-sm text-ebay-muted">
                <MapPin className="h-4 w-4 text-[#EF7D00]" />
                {service.suburbArea} ({service.districtName})
              </p>

              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-ebay-panel px-3 py-1 text-xs font-semibold">
                  <Clock className="h-3.5 w-3.5 text-[#198A00]" /> {service.experienceYears} years experience
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-ebay-panel px-3 py-1 text-xs font-semibold">
                  <Calendar className="h-3.5 w-3.5 text-[#198A00]" /> {service.availabilityNote}
                </span>
                {service.backgroundChecked && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-trust-50 text-[#198A00] px-3 py-1 text-xs font-bold">
                    <ShieldCheck className="h-3.5 w-3.5" /> NRC Verified &amp; Screened
                  </span>
                )}
                {service.toolsIncluded && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-[#EF7D00] px-3 py-1 text-xs font-bold">
                    <Wrench className="h-3.5 w-3.5" /> Brings Own Tools
                  </span>
                )}
              </div>

              <div className="border-t border-surface-border pt-4">
                <h2 className="text-sm font-extrabold text-ebay-ink mb-2">Service Details</h2>
                <p className="text-sm text-ebay-ink leading-relaxed whitespace-pre-line">{service.description}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Rate + Transparent Commission Preview + Book Form */}
        <div className="space-y-5">
          <div className="rounded-3xl border border-surface-border bg-white p-5 space-y-3">
            <p className="text-3xl font-extrabold text-[#198A00]">
              {formatZmwClient(service.rateNgwee)}{' '}
              <span className="text-xs font-semibold text-ebay-muted">{formatServicePricing(service.pricingModel)}</span>
            </p>
            <div className="rounded-2xl bg-ebay-panel/70 p-3 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-ebay-muted">Verified Provider</p>
                <Link href={`/sellers/${service.provider.id}`} className="text-sm font-bold text-ebay-ink hover:underline">
                  {service.provider.displayName}
                </Link>
              </div>
              <CheckCircle2 className="h-5 w-5 text-[#198A00]" />
            </div>
          </div>

          <form onSubmit={handleBook} className="rounded-3xl border border-surface-border bg-white p-5 space-y-3.5">
            <h2 className="text-sm font-extrabold text-ebay-ink">Book This Service</h2>

            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Your Suburb / Site Location *</label>
              <input
                required
                value={locationArea}
                onChange={(e) => setLocationArea(e.target.value)}
                placeholder="e.g. Kabitaka, Saviye, Mushitala, Manyama"
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Proposed Job Budget (ZMW) *</label>
              <input
                required
                type="number"
                min={20}
                value={budgetZmw}
                onChange={(e) => setBudgetZmw(e.target.value)}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>

            {liveCommission && (
              <div className="rounded-xl bg-trust-50/70 border border-[#198A00]/20 p-3 text-[11px] space-y-0.5">
                <p className="font-bold text-[#198A00]">Transparent Fee Preview ({liveCommission.ruleName})</p>
                <p className="text-ebay-muted">
                  Platform Commission: <strong>{(liveCommission.commissionBps / 100).toFixed(1)}%</strong> (
                  {formatZmwClient(liveCommission.totalCommissionNgwee)}) · Provider receives:{' '}
                  <strong>{formatZmwClient(liveCommission.netToProviderNgwee)}</strong>
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Preferred Date</label>
              <input
                type="date"
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Describe the Work Needed *</label>
              <textarea
                required
                minLength={10}
                rows={3}
                value={jobDetails}
                onChange={(e) => setJobDetails(e.target.value)}
                placeholder="Share measurements, room count, or issue details..."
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
              className="w-full rounded-full bg-gradient-to-r from-[#198A00] to-[#0F6B00] text-white font-bold text-sm py-2.5 shadow-sm disabled:opacity-60"
            >
              {submitting ? 'Sending Booking...' : 'Request Booking'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
