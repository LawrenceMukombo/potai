'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  CopyMinus,
  Download,
  MessageSquareHeart,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Star,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface AdminFeedbackRow {
  id: string;
  tester_name: string;
  tester_contact: string | null;
  device_type: string;
  overall_rating: number;
  ease_of_use_rating: number;
  speed_rating: number;
  design_rating: number;
  nps_score: number;
  favorite_feature: string;
  most_wanted_feature: string;
  issues_encountered: string;
  expectations_met: string;
  additional_comments: string;
  app_version: string;
  status: 'active' | 'archived';
  is_duplicate_group?: boolean;
  created_at: string;
}

const DEVICE_LABELS: Record<string, string> = {
  android_apk: 'Android APK',
  ios_mobile: 'iOS / iPhone',
  mobile_web: 'Mobile Web',
  desktop_web: 'Desktop Web',
};

const EXPECTATION_LABELS: Record<string, string> = {
  exceeded: 'Exceeded expectations',
  fully_met: 'Fully met',
  mostly_met: 'Mostly met',
  needs_work: 'Needs work',
};

export function AdminFeedbackPanel() {
  const [rows, setRows] = useState<AdminFeedbackRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cleaningDups, setCleaningDups] = useState(false);

  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [deviceFilter, setDeviceFilter] = useState<string>('all');
  const [ratingFilter, setRatingFilter] = useState<string>('all');

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ feedback: AdminFeedbackRow[] }>('/feedback/admin');
      setRows(res.data.feedback ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load tester feedback.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFeedback();
  }, [loadFeedback]);

  const activeRows = rows.filter((r) => r.status !== 'archived');
  const archivedRows = rows.filter((r) => r.status === 'archived');
  const duplicateRowsCount = activeRows.filter((r) => r.is_duplicate_group).length;

  const filtered = rows.filter((r) => {
    if (statusFilter === 'active' && r.status === 'archived') return false;
    if (statusFilter === 'archived' && r.status !== 'archived') return false;
    if (deviceFilter !== 'all' && r.device_type !== deviceFilter) return false;
    if (ratingFilter === 'low' && r.overall_rating > 2) return false;
    if (ratingFilter === 'mid' && r.overall_rating !== 3) return false;
    if (ratingFilter === 'high' && r.overall_rating < 4) return false;
    return true;
  });

  const avg = (key: 'overall_rating' | 'ease_of_use_rating' | 'speed_rating' | 'design_rating' | 'nps_score') => {
    if (activeRows.length === 0) return '0.0';
    const sum = activeRows.reduce((acc, r) => acc + Number(r[key] ?? 0), 0);
    return (sum / activeRows.length).toFixed(1);
  };

  const handleToggleArchive = async (id: string, archive: boolean) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch(`/feedback/admin/${id}/archive`, {
        method: 'PATCH',
        body: JSON.stringify({ archived: archive }),
      });
      setNotice(res.message);
      await loadFeedback();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update feedback status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleArchiveAllDuplicates = async () => {
    setCleaningDups(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ archivedCount: number }>('/feedback/admin/archive-duplicates', {
        method: 'POST',
      });
      setNotice(res.message);
      await loadFeedback();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to archive duplicates.');
    } finally {
      setCleaningDups(false);
    }
  };

  const exportCsv = () => {
    const headers = [
      'Date',
      'Status',
      'Tester Name',
      'Contact',
      'Device',
      'App Version',
      'Overall (1-5)',
      'Ease (1-5)',
      'Speed (1-5)',
      'Design (1-5)',
      'NPS (0-10)',
      'Expectations',
      'Favorite Feature',
      'Most Wanted Feature',
      'Issues / Bugs',
      'Comments',
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.map(esc).join(','),
      ...filtered.map((r) =>
        [
          new Date(r.created_at).toISOString(),
          r.status,
          r.tester_name,
          r.tester_contact ?? '',
          DEVICE_LABELS[r.device_type] ?? r.device_type,
          r.app_version,
          r.overall_rating,
          r.ease_of_use_rating,
          r.speed_rating,
          r.design_rating,
          r.nps_score,
          EXPECTATION_LABELS[r.expectations_met] ?? r.expectations_met,
          r.favorite_feature,
          r.most_wanted_feature,
          r.issues_encountered,
          r.additional_comments,
        ]
          .map(esc)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `potai-tester-feedback-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-3xl border border-surface-border bg-white p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-2xl bg-gradient-to-br from-[#198A00] to-[#EF7D00] text-white flex items-center justify-center shadow-sm">
            <MessageSquareHeart className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-ebay-ink">
              Tester Feedback &amp; Reviews Inbox (Admin)
            </h2>
            <p className="text-xs text-ebay-muted">
              Review ratings, archive duplicate taps safely (reversible), and export feedback to CSV.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {duplicateRowsCount > 0 && (
            <button
              type="button"
              disabled={cleaningDups}
              onClick={() => void handleArchiveAllDuplicates()}
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white px-3.5 py-1.5 text-xs font-bold disabled:opacity-60"
            >
              <CopyMinus className="h-3.5 w-3.5" />
              {cleaningDups ? 'Archiving Duplicates...' : 'Archive All Duplicates'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadFeedback()}
            className="inline-flex items-center gap-1.5 rounded-full border border-surface-border px-3 py-1.5 text-xs font-semibold text-ebay-ink hover:bg-ebay-panel"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#198A00] hover:bg-[#147000] text-white px-3.5 py-1.5 text-xs font-bold disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Summary KPIs (Active Reviews Only) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-2xl bg-ebay-panel/70 border border-surface-border p-3">
          <p className="text-[11px] text-ebay-muted">Active Reviews</p>
          <p className="text-lg font-extrabold text-ebay-ink">{activeRows.length}</p>
        </div>
        <div className="rounded-2xl bg-ebay-panel/70 border border-surface-border p-3">
          <p className="text-[11px] text-ebay-muted">Overall Rating</p>
          <p className="text-lg font-extrabold text-[#198A00]">★ {avg('overall_rating')} / 5</p>
        </div>
        <div className="rounded-2xl bg-ebay-panel/70 border border-surface-border p-3">
          <p className="text-[11px] text-ebay-muted">Ease of Use</p>
          <p className="text-lg font-extrabold text-ebay-ink">{avg('ease_of_use_rating')} / 5</p>
        </div>
        <div className="rounded-2xl bg-ebay-panel/70 border border-surface-border p-3">
          <p className="text-[11px] text-ebay-muted">Speed</p>
          <p className="text-lg font-extrabold text-ebay-ink">{avg('speed_rating')} / 5</p>
        </div>
        <div className="rounded-2xl bg-ebay-panel/70 border border-surface-border p-3">
          <p className="text-[11px] text-ebay-muted">Design &amp; Photos</p>
          <p className="text-lg font-extrabold text-ebay-ink">{avg('design_rating')} / 5</p>
        </div>
        <div className="rounded-2xl bg-ebay-panel/70 border border-surface-border p-3">
          <p className="text-[11px] text-ebay-muted">Avg NPS</p>
          <p className="text-lg font-extrabold text-[#EF7D00]">{avg('nps_score')} / 10</p>
        </div>
      </div>

      {/* Status Tabs + Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'active', label: `Active (${activeRows.length})` },
              { id: 'archived', label: `Archived (${archivedRows.length})` },
              { id: 'all', label: `All (${rows.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-full px-3.5 py-1.5 font-bold transition ${
                statusFilter === tab.id
                  ? 'bg-[#198A00] text-white'
                  : 'bg-white border border-surface-border text-ebay-ink hover:bg-ebay-panel'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={deviceFilter}
            onChange={(e) => setDeviceFilter(e.target.value)}
            className="rounded-full border border-surface-border bg-white px-3.5 py-1.5 font-semibold text-ebay-ink"
          >
            <option value="all">All Devices</option>
            <option value="android_apk">Android APK</option>
            <option value="ios_mobile">iOS / iPhone</option>
            <option value="mobile_web">Mobile Web</option>
            <option value="desktop_web">Desktop Web</option>
          </select>
          <select
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value)}
            className="rounded-full border border-surface-border bg-white px-3.5 py-1.5 font-semibold text-ebay-ink"
          >
            <option value="all">All Star Ratings</option>
            <option value="low">1–2 ★ (Needs Attention)</option>
            <option value="mid">3 ★ (Neutral)</option>
            <option value="high">4–5 ★ (Positive)</option>
          </select>
        </div>
      </div>

      {notice && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-xs text-ebay-muted">Loading tester feedback...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-ebay-panel/50 border border-surface-border p-6 text-center text-xs text-ebay-muted">
          No tester feedback submissions match the current filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const isArchived = item.status === 'archived';
            return (
              <article
                key={item.id}
                className={`rounded-2xl border p-4 space-y-2.5 ${
                  isArchived
                    ? 'border-slate-200 bg-slate-50/70 opacity-80'
                    : item.is_duplicate_group
                      ? 'border-amber-300 bg-amber-50/30'
                      : 'border-surface-border bg-ebay-panel/40'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-ebay-ink">{item.tester_name}</span>
                    {item.tester_contact && (
                      <span className="rounded-full bg-white border border-surface-border px-2.5 py-0.5 text-[11px] font-mono text-ebay-muted">
                        {item.tester_contact}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-full bg-white border border-surface-border px-2.5 py-0.5 text-[11px] font-semibold text-ebay-ink">
                      <Smartphone className="h-3 w-3 text-[#198A00]" />
                      {DEVICE_LABELS[item.device_type] ?? item.device_type} · v{item.app_version}
                    </span>
                    {item.is_duplicate_group && !isArchived && (
                      <span className="rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5 text-[10px] font-extrabold">
                        Duplicate Tester
                      </span>
                    )}
                    {isArchived && (
                      <span className="rounded-full bg-slate-200 text-slate-700 px-2.5 py-0.5 text-[10px] font-extrabold">
                        Archived
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="inline-flex items-center gap-1 font-extrabold text-amber-600">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                      {item.overall_rating}/5
                    </span>
                    <span className="font-bold text-[#198A00]">NPS {item.nps_score}/10</span>
                    <span className="text-[11px] text-ebay-muted">
                      {new Date(item.created_at).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleToggleArchive(item.id, !isArchived)}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold border transition disabled:opacity-50 ${
                        isArchived
                          ? 'bg-white border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                          : 'bg-white border-red-200 text-red-700 hover:bg-red-50'
                      }`}
                    >
                      {isArchived ? <RotateCcw className="h-3 w-3" /> : <Archive className="h-3 w-3" />}
                      {busyId === item.id ? 'Updating...' : isArchived ? 'Restore' : 'Archive'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 text-[11px] text-ebay-muted">
                  <span>Ease: <strong>{item.ease_of_use_rating}/5</strong></span>
                  <span>·</span>
                  <span>Speed: <strong>{item.speed_rating}/5</strong></span>
                  <span>·</span>
                  <span>Design/Photos: <strong>{item.design_rating}/5</strong></span>
                  <span>·</span>
                  <span>Expectations: <strong>{EXPECTATION_LABELS[item.expectations_met] ?? item.expectations_met}</strong></span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                  {item.favorite_feature && (
                    <div className="rounded-xl bg-white border border-surface-border p-2.5">
                      <span className="font-bold text-[#198A00] block text-[11px]">Favorite Feature</span>
                      <p className="text-ebay-ink mt-0.5">{item.favorite_feature}</p>
                    </div>
                  )}
                  {item.most_wanted_feature && (
                    <div className="rounded-xl bg-white border border-surface-border p-2.5">
                      <span className="font-bold text-[#EF7D00] block text-[11px]">Most Wanted Next Feature</span>
                      <p className="text-ebay-ink mt-0.5">{item.most_wanted_feature}</p>
                    </div>
                  )}
                </div>

                {item.issues_encountered && (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 text-xs">
                    <span className="font-bold text-red-800 inline-flex items-center gap-1 text-[11px]">
                      <AlertTriangle className="h-3.5 w-3.5" /> Bugs / Issues Reported
                    </span>
                    <p className="text-red-900 mt-0.5">{item.issues_encountered}</p>
                  </div>
                )}

                {item.additional_comments && (
                  <p className="text-xs text-ebay-muted italic">
                    &ldquo;{item.additional_comments}&rdquo;
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
