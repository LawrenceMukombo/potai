'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BellPlus, Search, Sparkles } from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';

interface AiSearchResponse {
  intent: {
    scope: 'all' | 'marketplace' | 'real_estate' | 'services';
    districtCode: string | null;
    categoryHint: string | null;
    maxPriceNgwee: number | null;
    minPriceNgwee: number | null;
    summary: string;
  };
  listings: Array<{ id: string; title: string; priceNgwee: number; districtName: string; imageUrl: string | null; href: string }>;
  properties: Array<{ id: string; title: string; priceNgwee: number; pricePeriod: string; suburbArea: string; imageUrl: string | null; href: string }>;
  services: Array<{ id: string; title: string; priceNgwee: number; suburbArea: string; imageUrl: string | null; href: string }>;
}

export function AiSmartSearchBox() {
  const [prompt, setPrompt] = useState('');
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<AiSearchResponse | null>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const runSearch = async (text: string) => {
    const q = text.trim();
    if (q.length < 2) return;
    setSearching(true);
    setSaveMsg(null);
    try {
      const res = await apiFetch<AiSearchResponse>('/ai/search', {
        method: 'POST',
        body: JSON.stringify({ prompt: q }),
      });
      setResult(res.data);
    } catch {
      setResult(null);
    } finally {
      setSearching(false);
    }
  };

  const handleSaveSearch = async () => {
    if (!result || !prompt.trim()) return;
    setSaveMsg(null);
    try {
      const scope = result.intent.scope === 'all' ? 'marketplace' : result.intent.scope;
      await apiFetch('/saved-searches', {
        method: 'POST',
        body: JSON.stringify({
          name: prompt.trim().slice(0, 80),
          scope,
          queryText: prompt.trim(),
          categoryCode: result.intent.categoryHint ?? undefined,
          districtCode: result.intent.districtCode ?? undefined,
          minPriceNgwee: result.intent.minPriceNgwee ?? undefined,
          maxPriceNgwee: result.intent.maxPriceNgwee ?? undefined,
          notifyEnabled: true,
        }),
      });
      setSaveMsg('Search saved! We will notify you automatically whenever matching listings are posted.');
    } catch (err) {
      setSaveMsg(err instanceof Error ? err.message : 'Sign in to save searches and receive instant alerts.');
    }
  };

  const totalFound =
    (result?.listings.length ?? 0) + (result?.properties.length ?? 0) + (result?.services.length ?? 0);

  return (
    <section className="rounded-3xl border border-[#198A00]/25 bg-gradient-to-br from-trust-50/60 via-white to-amber-50/40 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#198A00]" />
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-ebay-ink">
              AI Smart Search (Products, Houses &amp; Local Trades)
            </h2>
            <p className="text-xs text-ebay-muted">
              Ask naturally — e.g. &ldquo;3 bedroom house in Kabitaka under K9000&rdquo;, &ldquo;5kVA solar inverter in
              Solwezi&rdquo;, or &ldquo;welder in Kyawama&rdquo;.
            </p>
          </div>
        </div>
        <Link href="/saved-searches" className="text-xs font-bold text-[#198A00] hover:underline">
          My Saved Searches →
        </Link>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch(prompt);
        }}
        className="flex flex-col sm:flex-row gap-2"
      >
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-ebay-muted absolute left-3.5 top-3" />
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Try: 2 bedroom flat in Mushitala under K6000, or solar battery in Solwezi..."
            className="w-full rounded-full border border-surface-border bg-white pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-[#198A00]"
          />
        </div>
        <button
          type="submit"
          disabled={searching}
          className="rounded-full bg-gradient-to-r from-[#198A00] to-[#0F6B00] text-white font-bold text-sm px-6 py-2.5 shadow-sm disabled:opacity-60"
        >
          {searching ? 'Thinking...' : 'AI Search'}
        </button>
      </form>

      {result && (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-ebay-muted">
              AI understood: <strong className="text-ebay-ink">{result.intent.summary}</strong> ({totalFound} matches)
            </span>
            <button
              type="button"
              onClick={() => void handleSaveSearch()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#EF7D00] hover:bg-[#d96f00] text-white font-bold px-3.5 py-1.5 text-xs shadow-xs"
            >
              <BellPlus className="h-3.5 w-3.5" /> Save Search &amp; Notify Me
            </button>
          </div>

          {saveMsg && (
            <p className="text-xs font-semibold text-[#198A00] bg-trust-50 border border-[#198A00]/20 rounded-xl px-3 py-2">
              {saveMsg}
            </p>
          )}

          {totalFound > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                ...result.properties.map((p) => ({
                  id: p.id,
                  title: p.title,
                  price: `${formatZmwClient(p.priceNgwee)}${p.pricePeriod === 'per_month' ? '/mo' : ''}`,
                  meta: p.suburbArea,
                  tag: 'Real Estate',
                  imageUrl: p.imageUrl,
                  href: p.href,
                })),
                ...result.services.map((s) => ({
                  id: s.id,
                  title: s.title,
                  price: formatZmwClient(s.priceNgwee),
                  meta: s.suburbArea,
                  tag: 'Service',
                  imageUrl: s.imageUrl,
                  href: s.href,
                })),
                ...result.listings.map((l) => ({
                  id: l.id,
                  title: l.title,
                  price: formatZmwClient(l.priceNgwee),
                  meta: l.districtName,
                  tag: 'Marketplace',
                  imageUrl: l.imageUrl,
                  href: l.href,
                })),
              ]
                .slice(0, 8)
                .map((card) => (
                  <Link
                    key={card.href + card.id}
                    href={card.href}
                    className="rounded-2xl border border-surface-border bg-white overflow-hidden hover:shadow-md transition flex flex-col"
                  >
                    <div className="aspect-[16/9] bg-ebay-panel relative overflow-hidden">
                      {card.imageUrl && <img src={card.imageUrl} alt={card.title} className="w-full h-full object-cover" />}
                      <span className="absolute top-2 left-2 rounded-full bg-[#198A00] text-white text-[10px] font-bold px-2 py-0.5">
                        {card.tag}
                      </span>
                    </div>
                    <div className="p-3 space-y-1">
                      <p className="text-xs font-bold text-ebay-ink line-clamp-2">{card.title}</p>
                      <p className="text-sm font-extrabold text-[#198A00]">{card.price}</p>
                      <p className="text-[10px] text-ebay-muted truncate">{card.meta}</p>
                    </div>
                  </Link>
                ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
