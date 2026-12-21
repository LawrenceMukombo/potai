'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Calculator, Percent, Plus, Power } from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';
import { formatCommissionScope } from '@/lib/labels';

interface CommissionRule {
  id: string;
  code: string;
  name: string;
  scope: 'marketplace' | 'real_estate' | 'services' | 'all';
  categoryCode: string | null;
  minValueNgwee: number;
  maxValueNgwee: number | null;
  commissionBps: number;
  flatFeeNgwee: number;
  priority: number;
  isActive: boolean;
}

interface PreviewResult {
  ruleName: string;
  commissionBps: number;
  flatFeeNgwee: number;
  totalCommissionNgwee: number;
  netToProviderNgwee: number;
}

export function CommissionRulesPanel() {
  const [rules, setRules] = useState<CommissionRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add new rule form
  const [name, setName] = useState('');
  const [scope, setScope] = useState<'marketplace' | 'real_estate' | 'services' | 'all'>('services');
  const [categoryCode, setCategoryCode] = useState('');
  const [minZmw, setMinZmw] = useState('0');
  const [maxZmw, setMaxZmw] = useState('');
  const [percentRate, setPercentRate] = useState('6.0');
  const [flatFeeZmw, setFlatFeeZmw] = useState('0');
  const [priority, setPriority] = useState('15');
  const [creating, setCreating] = useState(false);

  // Simulator
  const [simScope, setSimScope] = useState<'marketplace' | 'real_estate' | 'services'>('services');
  const [simCategory, setSimCategory] = useState('carpentry');
  const [simAmountZmw, setSimAmountZmw] = useState('5000');
  const [simResult, setSimResult] = useState<PreviewResult | null>(null);

  const loadRules = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ rules: CommissionRule[] }>('/commission-rules');
      setRules(res.data.rules);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  const runSimulator = useCallback(async () => {
    const val = Number(simAmountZmw);
    if (!Number.isFinite(val) || val <= 0) return;
    try {
      const params = new URLSearchParams({
        scope: simScope,
        amountNgwee: String(Math.round(val * 100)),
      });
      if (simCategory.trim()) params.set('categoryCode', simCategory.trim());
      const res = await apiFetch<PreviewResult>(`/commission-rules/preview?${params.toString()}`);
      setSimResult(res.data);
    } catch {
      setSimResult(null);
    }
  }, [simScope, simCategory, simAmountZmw]);

  useEffect(() => {
    void runSimulator();
  }, [runSimulator]);

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setFeedback(null);
    try {
      await apiFetch('/commission-rules', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          scope,
          categoryCode: categoryCode.trim() || null,
          minValueNgwee: Math.round(Number(minZmw || 0) * 100),
          maxValueNgwee: maxZmw.trim() ? Math.round(Number(maxZmw) * 100) : null,
          commissionBps: Math.round(Number(percentRate) * 100),
          flatFeeNgwee: Math.round(Number(flatFeeZmw || 0) * 100),
          priority: Number(priority || 50),
          isActive: true,
        }),
      });
      setName('');
      setCategoryCode('');
      setMaxZmw('');
      setFeedback({ type: 'success', text: 'Commission rule added and audited.' });
      await loadRules();
      await runSimulator();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to create rule.' });
    } finally {
      setCreating(false);
    }
  };

  const toggleRuleActive = async (rule: CommissionRule) => {
    try {
      await apiFetch(`/commission-rules/${rule.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !rule.isActive }),
      });
      await loadRules();
      await runSimulator();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Could not update rule.' });
    }
  };

  return (
    <section className="rounded-3xl border border-surface-border bg-white p-6 space-y-5">
      <div className="flex items-center gap-2 border-b border-surface-border pb-3">
        <Percent className="h-5 w-5 text-[#198A00]" />
        <div>
          <h2 className="text-base font-extrabold text-ebay-ink">
            4. Configurable Commission Rules (By Category &amp; Transaction Value)
          </h2>
          <p className="text-xs text-ebay-muted">
            Set different commission percentages and/or flat ZMW fees for Marketplace items, Real Estate sales/rentals,
            and Services/Trades — tiered by category or ZMW value band.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold border ${
            feedback.type === 'success'
              ? 'bg-trust-50 border-[#198A00]/30 text-[#198A00]'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Existing Rules Table */}
      {loading ? (
        <div className="h-32 rounded-2xl bg-ebay-panel animate-pulse" />
      ) : (
        <div className="overflow-x-auto border border-surface-border rounded-2xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-ebay-panel/70 text-ebay-muted uppercase text-[10px]">
              <tr>
                <th className="px-3 py-2.5">Rule Name</th>
                <th className="px-3 py-2.5">Module</th>
                <th className="px-3 py-2.5">Category</th>
                <th className="px-3 py-2.5">Value Band (ZMW)</th>
                <th className="px-3 py-2.5">Commission</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border">
              {rules.map((r) => (
                <tr key={r.id} className={r.isActive ? '' : 'opacity-50'}>
                  <td className="px-3 py-2.5 font-bold text-ebay-ink">{r.name}</td>
                  <td className="px-3 py-2.5">{formatCommissionScope(r.scope)}</td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-ebay-muted">
                    {r.categoryCode ?? 'All categories'}
                  </td>
                  <td className="px-3 py-2.5">
                    {formatZmwClient(r.minValueNgwee)} –{' '}
                    {r.maxValueNgwee !== null ? formatZmwClient(r.maxValueNgwee) : 'No cap'}
                  </td>
                  <td className="px-3 py-2.5 font-extrabold text-[#198A00]">
                    {(r.commissionBps / 100).toFixed(2)}%
                    {r.flatFeeNgwee > 0 ? ` + ${formatZmwClient(r.flatFeeNgwee)}` : ''}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        r.isActive ? 'bg-trust-50 text-[#198A00]' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {r.isActive ? 'Active' : 'Paused'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => void toggleRuleActive(r)}
                      className="inline-flex items-center gap-1 rounded-full border border-surface-border px-2.5 py-1 text-[11px] font-semibold hover:bg-ebay-panel"
                    >
                      <Power className="h-3 w-3" /> {r.isActive ? 'Pause' : 'Enable'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add New Rule Form */}
      <form onSubmit={handleCreateRule} className="rounded-2xl bg-ebay-panel/50 border border-surface-border p-4 space-y-3">
        <p className="text-xs font-extrabold text-ebay-ink flex items-center gap-1.5">
          <Plus className="h-3.5 w-3.5 text-[#198A00]" /> Add New Category / Value Commission Rule
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Rule name (e.g. Welding Jobs 7%)"
            className="rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
          />
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as typeof scope)}
            className="rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
          >
            <option value="marketplace">Marketplace Items</option>
            <option value="real_estate">Real Estate &amp; Land</option>
            <option value="services">Services &amp; Trades</option>
            <option value="all">All Modules</option>
          </select>
          <input
            value={categoryCode}
            onChange={(e) => setCategoryCode(e.target.value)}
            placeholder="Category code (optional, e.g. carpentry, for_sale)"
            className="rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
          />
          <input
            required
            type="number"
            step="0.1"
            min="0"
            max="50"
            value={percentRate}
            onChange={(e) => setPercentRate(e.target.value)}
            placeholder="Commission %"
            className="rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
          />
          <input
            type="number"
            min="0"
            value={minZmw}
            onChange={(e) => setMinZmw(e.target.value)}
            placeholder="Min Value (ZMW)"
            className="rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
          />
          <input
            type="number"
            min="0"
            value={maxZmw}
            onChange={(e) => setMaxZmw(e.target.value)}
            placeholder="Max Value (ZMW, blank = no cap)"
            className="rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
          />
          <input
            type="number"
            min="0"
            value={flatFeeZmw}
            onChange={(e) => setFlatFeeZmw(e.target.value)}
            placeholder="Optional Flat Fee (ZMW)"
            className="rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
          />
          <input
            type="number"
            min="1"
            max="1000"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            placeholder="Priority (1=highest)"
            className="rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
          />
        </div>
        <button
          type="submit"
          disabled={creating}
          className="rounded-full bg-[#198A00] hover:bg-[#147000] text-white text-xs font-bold px-5 py-2"
        >
          {creating ? 'Adding Rule...' : 'Save New Commission Rule'}
        </button>
      </form>

      {/* Live Commission Simulator */}
      <div className="rounded-2xl bg-trust-50/70 border border-[#198A00]/25 p-4 space-y-3">
        <p className="text-xs font-extrabold text-[#198A00] flex items-center gap-1.5">
          <Calculator className="h-4 w-4" /> Live Commission Simulator
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={simScope}
            onChange={(e) => setSimScope(e.target.value as typeof simScope)}
            className="rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
          >
            <option value="marketplace">Marketplace Items</option>
            <option value="real_estate">Real Estate &amp; Land</option>
            <option value="services">Services &amp; Trades</option>
          </select>
          <input
            value={simCategory}
            onChange={(e) => setSimCategory(e.target.value)}
            placeholder="Category (e.g. maids_cleaning, carpentry, for_sale)"
            className="rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
          />
          <input
            type="number"
            min="10"
            value={simAmountZmw}
            onChange={(e) => setSimAmountZmw(e.target.value)}
            placeholder="Transaction Value (ZMW)"
            className="rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
          />
        </div>
        {simResult && (
          <div className="text-xs text-ebay-ink flex flex-wrap gap-4 pt-1">
            <span>
              Matched Rule: <strong>{simResult.ruleName}</strong>
            </span>
            <span>
              Rate: <strong className="text-[#198A00]">{(simResult.commissionBps / 100).toFixed(2)}%</strong>
            </span>
            <span>
              Platform Fee: <strong className="text-[#198A00]">{formatZmwClient(simResult.totalCommissionNgwee)}</strong>
            </span>
            <span>
              Seller / Provider Net: <strong>{formatZmwClient(simResult.netToProviderNgwee)}</strong>
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
