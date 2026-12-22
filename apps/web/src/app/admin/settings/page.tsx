'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  History,
  Lock,
  Palette,
  Save,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  ToggleRight,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSiteConfig, type SiteConfigData } from '@/components/AppShell';
import { ZamBidLogo } from '@/components/ZamBidLogo';
import { CommissionRulesPanel } from '@/components/CommissionRulesPanel';
import { MobileOtaPanel } from '@/components/MobileOtaPanel';
import { AdminFeedbackPanel } from '@/components/AdminFeedbackPanel';

interface AuditEventItem {
  id: string;
  action: string;
  actorRole: string | null;
  actorName: string | null;
  metadata: { changedKeys?: string[] };
  createdAt: string;
}

const BRAND_PRESETS = [
  {
    label: 'Potai (Kaonde — Buy)',
    brandName: 'Potai',
    brandPrimaryWord: 'Pot',
    brandAccentWord: 'ai',
    tagline: 'SecureTrade Zambia',
  },
  {
    label: 'PotaBid (Kaonde + Bid)',
    brandName: 'PotaBid',
    brandPrimaryWord: 'Pota',
    brandAccentWord: 'Bid',
    tagline: 'Buy · Bid · Property Zambia',
  },
  {
    label: 'ZachiTrade (Conflict-free)',
    brandName: 'ZachiTrade',
    brandPrimaryWord: 'Zachi',
    brandAccentWord: 'Trade',
    tagline: 'Verified Zambian Marketplace',
  },
  {
    label: 'KwachaBay (Conflict-free)',
    brandName: 'KwachaBay',
    brandPrimaryWord: 'Kwacha',
    brandAccentWord: 'Bay',
    tagline: 'SecureTrade Zambia',
  },
];

export default function AdminSiteSettingsPage() {
  const { siteConfig, refreshSiteConfig } = useSiteConfig();
  const [form, setForm] = useState<SiteConfigData>(siteConfig);
  const [auditEvents, setAuditEvents] = useState<AuditEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadSettingsAndAudit = useCallback(async () => {
    setLoading(true);
    setAuthError(null);
    try {
      const cfgRes = await apiFetch<SiteConfigData>('/site-config');
      setForm(cfgRes.data);
      const auditRes = await apiFetch<{ events: AuditEventItem[] }>('/site-config/audit');
      setAuditEvents(auditRes.data.events);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Sign in as a Super Administrator or Configuration Admin to customize site settings.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettingsAndAudit();
  }, [loadSettingsAndAudit]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch<SiteConfigData>('/site-config', {
        method: 'PATCH',
        body: JSON.stringify({
          brandName: form.brandName,
          brandPrimaryWord: form.brandPrimaryWord,
          brandAccentWord: form.brandAccentWord,
          tagline: form.tagline,
          heroAnnouncement: form.heroAnnouncement,
          supportEmail: form.supportEmail,
          supportPhone: form.supportPhone,
          primaryColorHex: form.primaryColorHex,
          accentColorHex: form.accentColorHex,
          highlightColorHex: form.highlightColorHex,
          enableRealEstate: form.enableRealEstate,
          enableAuctions: form.enableAuctions,
          enableMakeOffer: form.enableMakeOffer,
          enableVideoTours: form.enableVideoTours,
          enableMobileInstallPrompt: form.enableMobileInstallPrompt,
          defaultLowDataMode: form.defaultLowDataMode,
          defaultCommissionBps: Number(form.defaultCommissionBps),
          collectionDeskName: form.collectionDeskName,
          complianceNotice: form.complianceNotice,
        }),
      });
      await refreshSiteConfig();
      await loadSettingsAndAudit();
      setFeedback({
        type: 'success',
        text: 'Site configuration saved, audited, and applied live across the platform.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save site configuration.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-96 rounded-3xl bg-ebay-panel animate-pulse" />;
  }

  if (authError) {
    return (
      <div className="rounded-3xl border border-amber-200 bg-amber-50 p-6 space-y-3 max-w-2xl">
        <h1 className="text-lg font-extrabold text-amber-900">Administrator Access Required</h1>
        <p className="text-sm text-amber-800">{authError}</p>
        <Link
          href="/login"
          className="inline-flex items-center gap-2 rounded-full bg-[#198A00] text-white text-xs font-bold px-5 py-2.5"
        >
          Sign In as Administrator
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <section className="rounded-3xl bg-gradient-to-r from-[#111111] via-[#198A00] to-[#EF7D00] p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <Settings className="h-3.5 w-3.5" /> Enterprise Application Control Center
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight">Admin Site Configuration</h1>
            <p className="text-xs sm:text-sm text-white/90 max-w-2xl">
              Customize live platform branding, Zambian flag accent colors, active marketplace modules, and regulatory
              disclosures — safely stored in PostgreSQL with full audit logging (never touching server `.env` files).
            </p>
          </div>
          <div className="rounded-2xl bg-white px-4 py-3 shadow-md">
            <p className="text-[10px] font-bold uppercase tracking-wider text-ebay-muted mb-1">Live Brand Preview</p>
            <ZamBidLogo
              size="md"
              showTagline
              brandPrimary={form.brandPrimaryWord}
              brandAccent={form.brandAccentWord}
              tagline={form.tagline}
              primaryColor={form.primaryColorHex}
              accentColor={form.accentColorHex}
              highlightColor={form.highlightColorHex}
            />
          </div>
        </div>
      </section>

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

      <form onSubmit={handleSave} className="space-y-6">
        {/* 1. Brand Identity & One-Click Presets */}
        <section className="rounded-3xl border border-surface-border bg-white p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-surface-border pb-3">
            <Palette className="h-5 w-5 text-[#198A00]" />
            <div>
              <h2 className="text-base font-extrabold text-ebay-ink">1. Brand Identity &amp; Theme Colors</h2>
              <p className="text-xs text-ebay-muted">
                Switch your marketplace name and Zambian gradient colors anytime — updates the header, logo, and footer
                instantly.
              </p>
            </div>
          </div>

          {/* Conflict-free Name Presets */}
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-ebay-ink flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#EF7D00]" /> Quick Conflict-Free Brand Presets (click to preview):
            </p>
            <div className="flex flex-wrap gap-2">
              {BRAND_PRESETS.map((preset) => (
                <button
                  key={preset.brandName}
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      brandName: preset.brandName,
                      brandPrimaryWord: preset.brandPrimaryWord,
                      brandAccentWord: preset.brandAccentWord,
                      tagline: preset.tagline,
                    }))
                  }
                  className="rounded-full border border-surface-border bg-ebay-panel/70 hover:border-[#198A00] hover:bg-trust-50 px-3 py-1.5 text-xs font-semibold text-ebay-ink transition"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Full Brand Name</label>
              <input
                required
                value={form.brandName}
                onChange={(e) => setForm({ ...form, brandName: e.target.value })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Logo First Half (Green Gradient)</label>
              <input
                required
                value={form.brandPrimaryWord}
                onChange={(e) => setForm({ ...form, brandPrimaryWord: e.target.value })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Logo Second Half (Copper/Red Gradient)</label>
              <input
                value={form.brandAccentWord}
                onChange={(e) => setForm({ ...form, brandAccentWord: e.target.value })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Brand Tagline</label>
              <input
                required
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Support Email</label>
              <input
                type="email"
                required
                value={form.supportEmail}
                onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Support Phone (Zambia)</label>
              <input
                required
                value={form.supportPhone}
                onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
            {[
              { key: 'primaryColorHex', label: 'Primary Zambian Green' },
              { key: 'accentColorHex', label: 'Copper / Orange Accent' },
              { key: 'highlightColorHex', label: 'Alert / Red Highlight' },
            ].map((c) => (
              <div key={c.key} className="flex items-center gap-3 rounded-xl border border-surface-border p-2.5">
                <input
                  type="color"
                  value={String(form[c.key as keyof SiteConfigData])}
                  onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}
                  className="h-9 w-11 rounded cursor-pointer border-0 bg-transparent"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-ebay-ink">{c.label}</p>
                  <input
                    value={String(form[c.key as keyof SiteConfigData])}
                    onChange={(e) => setForm({ ...form, [c.key]: e.target.value })}
                    className="w-full text-xs font-mono text-ebay-muted focus:outline-none"
                  />
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-bold text-ebay-ink mb-1">
              Top Announcement / Maintenance Banner (optional — leave blank to hide)
            </label>
            <input
              value={form.heroAnnouncement}
              onChange={(e) => setForm({ ...form, heroAnnouncement: e.target.value })}
              placeholder="e.g. Welcome to North-Western Province's verified marketplace — Free property listings this month!"
              className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
            />
          </div>
        </section>

        {/* 2. Modules & Mobile Feature Toggles */}
        <section className="rounded-3xl border border-surface-border bg-white p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-surface-border pb-3">
            <ToggleRight className="h-5 w-5 text-[#198A00]" />
            <div>
              <h2 className="text-base font-extrabold text-ebay-ink">2. Active Modules &amp; Mobile Experience</h2>
              <p className="text-xs text-ebay-muted">
                Enable or disable marketplace modules and mobile bandwidth optimizations in real time.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              {
                key: 'enableRealEstate',
                title: 'Real Estate & Land Module',
                desc: 'Houses, apartments, residential/commercial land plots, and rentals.',
              },
              {
                key: 'enableAuctions',
                title: 'Timed Auctions & Bidding',
                desc: 'Allow verified sellers to run timed auctions with anti-self-bid enforcement.',
              },
              {
                key: 'enableMakeOffer',
                title: 'Make an Offer Negotiation',
                desc: 'Allow buyers to negotiate prices on offer-enabled listings.',
              },
              {
                key: 'enableVideoTours',
                title: 'Video Walk-Throughs & Virtual Tours',
                desc: 'Prepare listings & properties for short video walk-through attachments.',
              },
              {
                key: 'enableMobileInstallPrompt',
                title: 'iOS & Android PWA Install Prompt',
                desc: 'Help mobile visitors install the app directly to their Home Screen.',
              },
              {
                key: 'defaultLowDataMode',
                title: 'Default Low-Data Mode (Mobile)',
                desc: 'Optimize image loading for 3G/rural North-Western connections by default.',
              },
            ].map((toggle) => (
              <label
                key={toggle.key}
                className="flex items-start justify-between gap-3 rounded-2xl border border-surface-border p-3.5 hover:bg-ebay-panel/40 cursor-pointer"
              >
                <div>
                  <p className="text-xs font-bold text-ebay-ink">{toggle.title}</p>
                  <p className="text-[11px] text-ebay-muted mt-0.5">{toggle.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(form[toggle.key as keyof SiteConfigData])}
                  onChange={(e) => setForm({ ...form, [toggle.key]: e.target.checked })}
                  className="mt-1 h-4 w-4 rounded border-surface-border text-[#198A00] focus:ring-[#198A00]"
                />
              </label>
            ))}
          </div>
        </section>

        {/* 3. Commerce, Compliance & Locked Regulatory Safeguards */}
        <section className="rounded-3xl border border-surface-border bg-white p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-surface-border pb-3">
            <ShieldCheck className="h-5 w-5 text-[#198A00]" />
            <div>
              <h2 className="text-base font-extrabold text-ebay-ink">
                3. Commerce, Regulatory Compliance &amp; Mobile App Store Guards
              </h2>
              <p className="text-xs text-ebay-muted">
                Zambian regulatory controls (Data Protection Act No. 3 of 2021, Bank of Zambia, PACRA/ZICTA) and
                iOS/Android store compliance.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">
                Default Platform Commission (Basis Points — 400 = 4.0%)
              </label>
              <input
                type="number"
                min={0}
                max={2000}
                value={form.defaultCommissionBps}
                onChange={(e) => setForm({ ...form, defaultCommissionBps: Number(e.target.value) })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Supervised Collection Desk Name</label>
              <input
                required
                value={form.collectionDeskName}
                onChange={(e) => setForm({ ...form, collectionDeskName: e.target.value })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-ebay-ink mb-1">
                Public Regulatory &amp; Privacy Disclosure (shown in app footer)
              </label>
              <textarea
                required
                rows={2}
                value={form.complianceNotice}
                onChange={(e) => setForm({ ...form, complianceNotice: e.target.value })}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Non-Disableable Compliance Locks */}
          <div className="rounded-2xl bg-trust-50/70 border border-[#198A00]/20 p-4 space-y-2">
            <p className="text-xs font-extrabold text-[#198A00] flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5" /> Mandatory Compliance Controls (Hard-Locked ON)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px] font-semibold text-ebay-ink">
              {[
                'Age 18+ Verification Gate Enforced',
                'KYC + MNO SIM Ownership Required to Trade',
                'Private Phone Numbers Redacted in Messages',
                'Non-Custodial BoZ Payment Gate Enforced',
                'Zambia Data Protection Act (2021) AES-256 Vault',
                'Immutable Audit Trail on All Admin Actions',
              ].map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#198A00] shrink-0" />
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-ebay-panel/70 border border-surface-border p-4 flex items-start gap-3">
            <Smartphone className="h-5 w-5 text-[#EF7D00] shrink-0 mt-0.5" />
            <div className="text-xs text-ebay-muted space-y-1">
              <p className="font-bold text-ebay-ink">iOS &amp; Android Mobile Readiness</p>
              <p>
                Installable PWA with native safe-area bottom navigation, offline service worker, and 44px+ touch targets
                is active now. Ready to wrap with <strong>Capacitor</strong> for Apple App Store &amp; Google Play Store
                submission (with privacy policy, moderated reporting, and account controls built in).
              </p>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#198A00] to-[#0F6B00] hover:from-[#147000] hover:to-[#0A4D00] text-white font-bold text-sm px-7 py-3 shadow-sm disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving Configuration...' : 'Save & Apply Live Configuration'}
            </button>
          </div>
        </section>
      </form>

      {/* 4. Configurable Category & Value Commission Rules */}
      <CommissionRulesPanel />

      {/* 4b. Self-Hosted Mobile OTA Updates (Android APK & iOS) */}
      <MobileOtaPanel />

      {/* 4c. Tester Feedback & Reviews Inbox (Admin) */}
      <AdminFeedbackPanel />

      {/* 5. Configuration Audit Trail */}
      <section className="rounded-3xl border border-surface-border bg-white p-6 space-y-3">
        <div className="flex items-center gap-2 border-b border-surface-border pb-3">
          <History className="h-5 w-5 text-ebay-muted" />
          <h2 className="text-base font-extrabold text-ebay-ink">Configuration Change Audit Log</h2>
        </div>
        {auditEvents.length === 0 ? (
          <p className="text-xs text-ebay-muted">No configuration changes have been recorded yet.</p>
        ) : (
          <ul className="divide-y divide-surface-border text-xs">
            {auditEvents.map((ev) => (
              <li key={ev.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-ebay-ink">{ev.actorName ?? 'Administrator'}</span>{' '}
                  <span className="text-ebay-muted">updated site configuration</span>
                  {ev.metadata?.changedKeys && ev.metadata.changedKeys.length > 0 && (
                    <span className="text-ebay-muted">
                      {' '}
                      ({ev.metadata.changedKeys.slice(0, 6).join(', ')}
                      {ev.metadata.changedKeys.length > 6 ? '…' : ''})
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-ebay-muted">
                  {new Date(ev.createdAt).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
