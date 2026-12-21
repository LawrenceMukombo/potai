'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  History,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface OtaReleaseItem {
  id: string;
  version: string;
  channel: 'production' | 'staging' | 'beta';
  platform: 'android' | 'ios' | 'all';
  targetUrl: string;
  minNativeVersion: string;
  releaseNotes: string;
  isMandatory: boolean;
  isActive: boolean;
  publisherName: string | null;
  createdAt: string;
}

export function MobileOtaPanel() {
  const [releases, setReleases] = useState<OtaReleaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [version, setVersion] = useState('1.0.1');
  const [platform, setPlatform] = useState<'android' | 'ios' | 'all'>('android');
  const [channel, setChannel] = useState<'production' | 'staging' | 'beta'>('production');
  const [targetUrl, setTargetUrl] = useState('https://potai.lamtoninvestments.com');
  const [minNativeVersion, setMinNativeVersion] = useState('1.0.0');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [isMandatory, setIsMandatory] = useState(false);

  const loadReleases = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ releases: OtaReleaseItem[] }>('/mobile/ota/releases');
      setReleases(res.data.releases);
      const latest = res.data.releases[0];
      if (latest) {
        const parts = latest.version.split('.').map((n) => Number.parseInt(n, 10) || 0);
        setVersion(`${parts[0] ?? 1}.${parts[1] ?? 0}.${(parts[2] ?? 0) + 1}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load OTA releases.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReleases();
  }, [loadReleases]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishing(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await apiFetch<{ release: OtaReleaseItem }>('/mobile/ota/releases', {
        method: 'POST',
        body: JSON.stringify({
          version: version.trim(),
          platform,
          channel,
          targetUrl: targetUrl.trim(),
          minNativeVersion: minNativeVersion.trim(),
          releaseNotes: releaseNotes.trim(),
          isMandatory,
        }),
      });
      setSuccess(res.message);
      setReleaseNotes('');
      await loadReleases();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish OTA release.');
    } finally {
      setPublishing(false);
    }
  };

  const handleRollback = async (id: string) => {
    setRollingBackId(id);
    setError(null);
    setSuccess(null);
    try {
      const res = await apiFetch<{ release: OtaReleaseItem }>(`/mobile/ota/releases/${id}/rollback`, {
        method: 'POST',
      });
      setSuccess(res.message);
      await loadReleases();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rollback failed.');
    } finally {
      setRollingBackId(null);
    }
  };

  return (
    <section className="rounded-3xl border border-surface-border bg-white p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-2xl bg-gradient-to-br from-[#198A00] to-[#EF7D00] text-white flex items-center justify-center shadow-sm">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-ebay-ink">
              Mobile App OTA Updates (Android APK &amp; iOS)
            </h2>
            <p className="text-xs text-ebay-muted">
              Push Over-The-Air updates directly to installed Potai APKs without requiring users to reinstall.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadReleases()}
          className="inline-flex items-center gap-1.5 rounded-full border border-surface-border px-3 py-1.5 text-xs font-semibold text-ebay-ink hover:bg-ebay-panel"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Publish New OTA Release Form */}
      <form onSubmit={handlePublish} className="rounded-2xl bg-ebay-panel/60 border border-surface-border p-4 space-y-4">
        <p className="text-xs font-extrabold text-ebay-ink uppercase tracking-wide flex items-center gap-1.5">
          <CloudUpload className="h-4 w-4 text-[#198A00]" />
          Publish New OTA Release
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-ebay-ink">Release Version (SemVer)</span>
            <input
              type="text"
              required
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder="1.0.1"
              className="w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-sm text-ebay-ink"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-ebay-ink">Platform</span>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value as 'android' | 'ios' | 'all')}
              className="w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-sm text-ebay-ink"
            >
              <option value="android">Android APK</option>
              <option value="ios">iOS</option>
              <option value="all">All Mobile Platforms</option>
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-ebay-ink">Channel</span>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as 'production' | 'staging' | 'beta')}
              className="w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-sm text-ebay-ink"
            >
              <option value="production">Production</option>
              <option value="beta">Beta</option>
              <option value="staging">Staging</option>
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-ebay-ink">Min Native APK Version</span>
            <input
              type="text"
              required
              value={minNativeVersion}
              onChange={(e) => setMinNativeVersion(e.target.value)}
              placeholder="1.0.0"
              className="w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-sm text-ebay-ink"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-ebay-ink">Live App Origin / Target URL</span>
            <input
              type="url"
              required
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://potai.lamtoninvestments.com"
              className="w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-sm text-ebay-ink"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-ebay-ink">Release Notes (Shown to Mobile Users)</span>
            <input
              type="text"
              required
              value={releaseNotes}
              onChange={(e) => setReleaseNotes(e.target.value)}
              placeholder="e.g. Faster Real Estate search, improved camera uploads & bug fixes"
              className="w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-sm text-ebay-ink"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-ebay-ink cursor-pointer">
            <input
              type="checkbox"
              checked={isMandatory}
              onChange={(e) => setIsMandatory(e.target.checked)}
              className="h-4 w-4 rounded accent-[#DE2010]"
            />
            <ShieldAlert className="h-4 w-4 text-[#DE2010]" />
            <span>Mandatory Update (requires users to apply update immediately)</span>
          </label>

          <button
            type="submit"
            disabled={publishing}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#198A00] to-[#0F6B00] hover:from-[#147000] hover:to-[#0A4D00] text-white font-bold text-xs px-5 py-2.5 shadow-sm disabled:opacity-60"
          >
            <CloudUpload className="h-4 w-4" />
            {publishing ? 'Publishing OTA...' : `Push OTA v${version}`}
          </button>
        </div>
      </form>

      {/* Versioned OTA Release History */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-ebay-ink">
          <History className="h-4 w-4 text-ebay-muted" />
          <span>Release History ({releases.length})</span>
        </div>

        {loading ? (
          <p className="text-xs text-ebay-muted">Loading OTA releases...</p>
        ) : releases.length === 0 ? (
          <p className="text-xs text-ebay-muted">No OTA releases published yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-surface-border">
            <table className="w-full text-left text-xs">
              <thead className="bg-ebay-panel text-ebay-muted">
                <tr>
                  <th className="px-3 py-2.5 font-bold">Version</th>
                  <th className="px-3 py-2.5 font-bold">Platform / Channel</th>
                  <th className="px-3 py-2.5 font-bold">Release Notes</th>
                  <th className="px-3 py-2.5 font-bold">Status</th>
                  <th className="px-3 py-2.5 font-bold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {releases.map((rel) => (
                  <tr key={rel.id} className={rel.isActive ? 'bg-emerald-50/40' : 'bg-white'}>
                    <td className="px-3 py-2.5 font-extrabold text-ebay-ink whitespace-nowrap">
                      v{rel.version}
                      {rel.isMandatory && (
                        <span className="ml-1.5 rounded-full bg-red-100 text-red-700 px-1.5 py-0.5 text-[10px] font-bold">
                          Mandatory
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-ebay-muted whitespace-nowrap">
                      {rel.platform} · {rel.channel}
                    </td>
                    <td className="px-3 py-2.5 text-ebay-ink max-w-md">{rel.releaseNotes}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {rel.isActive ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[11px] font-bold">
                          <CheckCircle2 className="h-3 w-3" /> Active Live
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 text-slate-600 px-2.5 py-0.5 text-[11px] font-semibold">
                          Archived
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {!rel.isActive && (
                        <button
                          type="button"
                          disabled={rollingBackId === rel.id}
                          onClick={() => void handleRollback(rel.id)}
                          className="inline-flex items-center gap-1 rounded-full border border-surface-border px-3 py-1 text-[11px] font-bold text-ebay-ink hover:bg-ebay-panel disabled:opacity-50"
                        >
                          <RotateCcw className="h-3 w-3" />
                          {rollingBackId === rel.id ? 'Restoring...' : 'Rollback'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
