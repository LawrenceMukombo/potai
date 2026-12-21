'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { DownloadCloud, RefreshCw, Sparkles, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';

declare global {
  interface Window {
    __POTAI_NATIVE__?: {
      platform: 'android' | 'ios';
      nativeVersion: string;
      channel?: 'production' | 'staging' | 'beta';
      otaEnabled?: boolean;
    };
  }
}

interface OtaManifestResponse {
  platform: 'android' | 'ios';
  channel: string;
  currentVersion: string;
  updateAvailable: boolean;
  nativeUpgradeRequired: boolean;
  latestRelease: {
    id: string;
    version: string;
    targetUrl: string;
    minNativeVersion: string;
    releaseNotes: string;
    isMandatory: boolean;
  } | null;
}

const APPLIED_VERSION_KEY = 'potai_ota_applied_version';
const DISMISSED_VERSION_KEY = 'potai_ota_dismissed_version';

export function MobileOtaUpdater() {
  const [manifest, setManifest] = useState<OtaManifestResponse | null>(null);
  const [applying, setApplying] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const checkOta = useCallback(async () => {
    if (typeof window === 'undefined') return;
    const nativeInfo = window.__POTAI_NATIVE__;
    const isNativeUa = /PotaiAndroid|PotaiIOS/i.test(navigator.userAgent);
    // Only prompt inside the native APK / mobile app container (or when ?otaCheck=1 is tested)
    const forceTest = new URLSearchParams(window.location.search).get('otaCheck') === '1';
    if (!nativeInfo && !isNativeUa && !forceTest) return;

    const platform = nativeInfo?.platform ?? (/PotaiIOS/i.test(navigator.userAgent) ? 'ios' : 'android');
    const channel = nativeInfo?.channel ?? 'production';
    const nativeVersion = nativeInfo?.nativeVersion ?? '1.0.0';
    const currentVersion = window.localStorage.getItem(APPLIED_VERSION_KEY) ?? nativeVersion;

    try {
      const res = await apiFetch<OtaManifestResponse>(
        `/mobile/ota/manifest?platform=${encodeURIComponent(platform)}&channel=${encodeURIComponent(channel)}&currentVersion=${encodeURIComponent(currentVersion)}&nativeVersion=${encodeURIComponent(nativeVersion)}`
      );
      if (res.data.updateAvailable && res.data.latestRelease) {
        const dismissedVer = window.localStorage.getItem(DISMISSED_VERSION_KEY);
        if (!res.data.latestRelease.isMandatory && dismissedVer === res.data.latestRelease.version) {
          return;
        }
        setManifest(res.data);
        setDismissed(false);
      }
    } catch {
      // Silently ignore when offline
    }
  }, []);

  useEffect(() => {
    void checkOta();
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void checkOta();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [checkOta]);

  const applyOtaUpdate = async () => {
    if (!manifest?.latestRelease) return;
    setApplying(true);
    try {
      window.localStorage.setItem(APPLIED_VERSION_KEY, manifest.latestRelease.version);
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => undefined)));
      }
    } finally {
      const target = manifest.latestRelease.targetUrl;
      if (target && !window.location.href.startsWith(target)) {
        window.location.href = target;
      } else {
        window.location.reload();
      }
    }
  };

  const dismissBanner = () => {
    if (manifest?.latestRelease && !manifest.latestRelease.isMandatory) {
      window.localStorage.setItem(DISMISSED_VERSION_KEY, manifest.latestRelease.version);
      setDismissed(true);
    }
  };

  if (!manifest?.latestRelease || dismissed) return null;

  const rel = manifest.latestRelease;

  if (rel.isMandatory) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Required Potai App Update"
        className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      >
        <div className="w-full max-w-md rounded-3xl bg-white border border-surface-border shadow-2xl overflow-hidden">
          <div className="bg-gradient-to-r from-[#198A00] via-[#0F6B00] to-[#EF7D00] p-5 text-white">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold">
              <Sparkles className="h-3.5 w-3.5" />
              Potai OTA Update v{rel.version}
            </div>
            <h2 className="text-lg font-extrabold mt-2">Important Update Ready</h2>
          </div>
          <div className="p-5 space-y-4">
            <p className="text-sm text-ebay-ink leading-relaxed">{rel.releaseNotes}</p>
            <button
              type="button"
              disabled={applying}
              onClick={() => void applyOtaUpdate()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#198A00] to-[#0F6B00] py-3 text-sm font-bold text-white shadow-sm disabled:opacity-60"
            >
              {applying ? <RefreshCw className="h-4 w-4 animate-spin" /> : <DownloadCloud className="h-4 w-4" />}
              {applying ? 'Applying Update...' : `Update Now to v${rel.version}`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed bottom-20 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm z-50 rounded-2xl bg-ebay-ink text-white shadow-2xl border border-white/10 p-4 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-[#198A00] to-[#EF7D00] flex items-center justify-center shrink-0">
            <DownloadCloud className="h-4 w-4 text-white" />
          </span>
          <div>
            <p className="text-xs font-extrabold">Potai Update v{rel.version} Available</p>
            <p className="text-[11px] text-white/75 line-clamp-2">{rel.releaseNotes}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={dismissBanner}
          aria-label="Dismiss update notification"
          className="p-1 text-white/60 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={applying}
          onClick={() => void applyOtaUpdate()}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#198A00] hover:bg-[#147000] py-2 text-xs font-bold text-white disabled:opacity-60"
        >
          {applying ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <DownloadCloud className="h-3.5 w-3.5" />}
          {applying ? 'Updating...' : 'Apply OTA Update'}
        </button>
        <button
          type="button"
          onClick={dismissBanner}
          className="rounded-full bg-white/10 hover:bg-white/20 px-3.5 py-2 text-xs font-semibold text-white"
        >
          Later
        </button>
      </div>
    </div>
  );
}
