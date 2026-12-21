'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, BellOff, BellPlus, Search, Trash2 } from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';

interface SavedSearchItem {
  id: string;
  name: string;
  scope: 'marketplace' | 'real_estate' | 'services';
  queryText: string;
  categoryCode: string;
  districtCode: string;
  minPriceNgwee: number | null;
  maxPriceNgwee: number | null;
  notifyEnabled: boolean;
  lastNotifiedAt: string | null;
  createdAt: string;
}

export default function SavedSearchesPage() {
  const [items, setItems] = useState<SavedSearchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  // Create form
  const [name, setName] = useState('');
  const [scope, setScope] = useState<'marketplace' | 'real_estate' | 'services'>('marketplace');
  const [queryText, setQueryText] = useState('');
  const [districtCode, setDistrictCode] = useState('');
  const [maxPriceZmw, setMaxPriceZmw] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadSaved = useCallback(async () => {
    setLoading(true);
    setAuthError(null);
    try {
      const res = await apiFetch<{ savedSearches: SavedSearchItem[] }>('/saved-searches');
      setItems(res.data.savedSearches);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign in to manage your saved searches and instant alerts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSaved();
  }, [loadSaved]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch('/saved-searches', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          scope,
          queryText: queryText.trim() || undefined,
          districtCode: districtCode || undefined,
          maxPriceNgwee: maxPriceZmw ? Math.round(Number(maxPriceZmw) * 100) : undefined,
          notifyEnabled: true,
        }),
      });
      setName('');
      setQueryText('');
      setMaxPriceZmw('');
      setFeedback('Saved search created! You will receive a live notification as soon as a matching listing is posted.');
      await loadSaved();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not save search.');
    } finally {
      setSaving(false);
    }
  };

  const toggleNotify = async (item: SavedSearchItem) => {
    await apiFetch(`/saved-searches/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ notifyEnabled: !item.notifyEnabled }),
    });
    await loadSaved();
  };

  const removeSearch = async (id: string) => {
    await apiFetch(`/saved-searches/${id}`, { method: 'DELETE' });
    setItems((prev) => prev.filter((x) => x.id !== id));
  };

  const buildRunHref = (s: SavedSearchItem) => {
    if (s.scope === 'real_estate') return '/real-estate';
    if (s.scope === 'services') return '/services';
    const qs = new URLSearchParams();
    if (s.queryText) qs.set('q', s.queryText);
    if (s.districtCode) qs.set('district', s.districtCode);
    if (s.categoryCode) qs.set('category', s.categoryCode);
    return `/browse${qs.toString() ? `?${qs.toString()}` : ''}`;
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <section className="rounded-3xl bg-gradient-to-r from-[#198A00] via-[#0F6B00] to-[#EF7D00] p-6 text-white">
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <Bell className="h-6 w-6" /> Saved Searches &amp; Instant Alerts
        </h1>
        <p className="text-xs sm:text-sm text-white/90 mt-1">
          Save any search across Marketplace Products, Real Estate &amp; Land, or Local Services — we&apos;ll send you a
          live notification the moment a matching item is posted.
        </p>
      </section>

      {loading ? (
        <div className="h-40 rounded-2xl bg-ebay-panel animate-pulse" />
      ) : authError ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 space-y-3">
          <p className="text-sm font-bold text-amber-900">{authError}</p>
          <Link href="/login" className="inline-block rounded-full bg-[#198A00] text-white text-xs font-bold px-5 py-2">
            Sign In to Save Searches
          </Link>
        </div>
      ) : (
        <>
          <form onSubmit={handleCreate} className="rounded-3xl border border-surface-border bg-white p-5 space-y-3">
            <p className="text-sm font-extrabold text-ebay-ink flex items-center gap-1.5">
              <BellPlus className="h-4 w-4 text-[#198A00]" /> Create a New Search Alert
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alert name (e.g. 2-Bed Mushitala)"
                className="rounded-xl border border-surface-border px-3 py-2 text-xs lg:col-span-2"
              />
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as typeof scope)}
                className="rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
              >
                <option value="marketplace">Marketplace Items</option>
                <option value="real_estate">Real Estate &amp; Land</option>
                <option value="services">Services &amp; Trades</option>
              </select>
              <select
                value={districtCode}
                onChange={(e) => setDistrictCode(e.target.value)}
                className="rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
              >
                <option value="">Any District</option>
                <option value="SOLWEZI">Solwezi</option>
                <option value="MANYAMA">Manyama</option>
                <option value="KALUMBILA">Kalumbila</option>
              </select>
              <input
                type="number"
                min={0}
                value={maxPriceZmw}
                onChange={(e) => setMaxPriceZmw(e.target.value)}
                placeholder="Max ZMW (optional)"
                className="rounded-xl border border-surface-border px-3 py-2 text-xs"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Keywords (e.g. inverter, bedsitter, Kabitaka, welder)..."
                className="flex-1 rounded-xl border border-surface-border px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-[#198A00] hover:bg-[#147000] text-white text-xs font-bold px-5 py-2"
              >
                {saving ? 'Saving...' : 'Save Alert'}
              </button>
            </div>
            {feedback && <p className="text-xs font-semibold text-[#198A00]">{feedback}</p>}
          </form>

          <section className="space-y-3">
            <h2 className="text-base font-extrabold text-ebay-ink">Your Active Search Alerts ({items.length})</h2>
            {items.length === 0 ? (
              <p className="text-sm text-ebay-muted">
                You haven&apos;t saved any searches yet. Create one above or click &ldquo;Save Search &amp; Notify Me&rdquo;
                in AI Smart Search!
              </p>
            ) : (
              <div className="space-y-2.5">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-surface-border bg-white p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <p className="font-bold text-sm text-ebay-ink">{item.name}</p>
                      <p className="text-xs text-ebay-muted">
                        Module: <strong>{item.scope.replace('_', ' ')}</strong>
                        {item.queryText ? ` · Keyword: "${item.queryText}"` : ''}
                        {item.districtCode ? ` · District: ${item.districtCode}` : ''}
                        {item.maxPriceNgwee ? ` · Max: ${formatZmwClient(item.maxPriceNgwee)}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={buildRunHref(item)}
                        className="inline-flex items-center gap-1 rounded-full bg-ebay-panel hover:bg-slate-200 px-3 py-1.5 text-xs font-semibold text-ebay-ink"
                      >
                        <Search className="h-3.5 w-3.5" /> View Matches
                      </Link>
                      <button
                        type="button"
                        onClick={() => void toggleNotify(item)}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold border ${
                          item.notifyEnabled
                            ? 'bg-trust-50 text-[#198A00] border-[#198A00]/30'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {item.notifyEnabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
                        {item.notifyEnabled ? 'Alerts ON' : 'Muted'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeSearch(item.id)}
                        aria-label="Delete saved search"
                        className="p-1.5 rounded-full text-slate-400 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
