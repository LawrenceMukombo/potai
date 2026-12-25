'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Clock,
  ExternalLink,
  Gavel,
  Home,
  Megaphone,
  MessageSquare,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface NotificationItem {
  id: string;
  category: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  title: string;
  body: string;
  linkHref: string | null;
  isRead: boolean;
  isArchived: boolean;
  readAt: string | null;
  createdAt: string;
}

interface NotificationPrefs {
  ordersEnabled: boolean;
  bidsOffersEnabled: boolean;
  messagesEnabled: boolean;
  propertiesServicesEnabled: boolean;
  savedSearchesEnabled: boolean;
  securityEnabled: boolean;
  inAppEnabled: boolean;
  smsEnabled: boolean;
  emailEnabled: boolean;
  soundEnabled: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
}

const DEFAULT_PREFS: NotificationPrefs = {
  ordersEnabled: true,
  bidsOffersEnabled: true,
  messagesEnabled: true,
  propertiesServicesEnabled: true,
  savedSearchesEnabled: true,
  securityEnabled: true,
  inAppEnabled: true,
  smsEnabled: true,
  emailEnabled: true,
  soundEnabled: true,
  quietHoursStart: null,
  quietHoursEnd: null,
};

const CATEGORY_META: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  order: { label: 'Orders & Escrow', color: 'bg-emerald-100 text-emerald-800', icon: <ShoppingBag className="h-3.5 w-3.5" /> },
  bid: { label: 'Auction Bids', color: 'bg-amber-100 text-amber-900', icon: <Gavel className="h-3.5 w-3.5" /> },
  offer: { label: 'Best Offers', color: 'bg-orange-100 text-orange-900', icon: <Gavel className="h-3.5 w-3.5" /> },
  message: { label: 'Messages', color: 'bg-blue-100 text-blue-800', icon: <MessageSquare className="h-3.5 w-3.5" /> },
  property: { label: 'Real Estate', color: 'bg-teal-100 text-teal-800', icon: <Home className="h-3.5 w-3.5" /> },
  service: { label: 'Services', color: 'bg-indigo-100 text-indigo-800', icon: <Wrench className="h-3.5 w-3.5" /> },
  saved_search: { label: 'Saved Searches', color: 'bg-purple-100 text-purple-800', icon: <Sparkles className="h-3.5 w-3.5" /> },
  verification: { label: 'Verification & KYC', color: 'bg-emerald-100 text-emerald-900', icon: <ShieldAlert className="h-3.5 w-3.5" /> },
  security: { label: 'Security', color: 'bg-red-100 text-red-800', icon: <ShieldAlert className="h-3.5 w-3.5" /> },
  system: { label: 'Announcements', color: 'bg-slate-100 text-slate-800', icon: <Megaphone className="h-3.5 w-3.5" /> },
};

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(iso).toLocaleDateString('en-ZM', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function NotificationsCenterPage() {
  const [activeTab, setActiveTab] = useState<'inbox' | 'preferences' | 'broadcast'>('inbox');
  const [statusFilter, setStatusFilter] = useState<'active' | 'unread' | 'archived'>('active');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchText, setSearchText] = useState('');

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeCount, setActiveCount] = useState(0);
  const [archivedCount, setArchivedCount] = useState(0);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Preferences state
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS);
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Admin broadcast state
  const [bcTitle, setBcTitle] = useState('');
  const [bcBody, setBcBody] = useState('');
  const [bcCategory, setBcCategory] = useState<'system' | 'security' | 'order' | 'property' | 'service'>('system');
  const [bcPriority, setBcPriority] = useState<'low' | 'normal' | 'high' | 'urgent'>('normal');
  const [bcDistrict, setBcDistrict] = useState('');
  const [bcLink, setBcLink] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        status: statusFilter,
        category: categoryFilter,
        limit: '60',
      });
      if (searchText.trim()) params.set('q', searchText.trim());
      const res = await apiFetch<{
        unreadCount: number;
        activeCount: number;
        archivedCount: number;
        categoryCounts: Record<string, number>;
        notifications: NotificationItem[];
      }>(`/notifications?${params.toString()}`);

      setNotifications(res.data.notifications);
      setUnreadCount(res.data.unreadCount);
      setActiveCount(res.data.activeCount);
      setArchivedCount(res.data.archivedCount);
      setCategoryCounts(res.data.categoryCounts ?? {});
      setAuthRequired(false);
    } catch {
      setAuthRequired(true);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter, searchText]);

  const loadPrefsAndRole = useCallback(async () => {
    try {
      const [meRes, prefRes] = await Promise.all([
        apiFetch<{ roles: string[] }>('/auth/me'),
        apiFetch<NotificationPrefs>('/notifications/preferences'),
      ]);
      const roles = meRes.data.roles ?? [];
      setIsAdmin(roles.includes('superadmin') || roles.includes('config_admin'));
      if (prefRes.data) setPrefs(prefRes.data);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    void loadPrefsAndRole();
  }, [loadPrefsAndRole]);

  // Real-time SSE subscription for live updates
  useEffect(() => {
    if (authRequired || typeof window === 'undefined' || !('EventSource' in window)) return;
    const es = new EventSource('/api/v1/notifications/stream', { withCredentials: true });
    es.addEventListener('connected', () => setSseConnected(true));
    es.addEventListener('notification', (ev) => {
      try {
        const incoming = JSON.parse((ev as MessageEvent).data) as NotificationItem;
        setUnreadCount((c) => c + 1);
        setActiveCount((c) => c + 1);
        if (statusFilter !== 'archived' && (categoryFilter === 'all' || categoryFilter === incoming.category)) {
          setNotifications((prev) => [incoming, ...prev.filter((x) => x.id !== incoming.id)]);
        }
      } catch {
        // ignore malformed event
      }
    });
    es.onerror = () => setSseConnected(false);
    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [authRequired, statusFilter, categoryFilter]);

  const handleToggleRead = async (n: NotificationItem) => {
    const endpoint = n.isRead ? `/notifications/${n.id}/unread` : `/notifications/${n.id}/read`;
    await apiFetch(endpoint, { method: 'POST' });
    void loadNotifications();
  };

  const handleArchiveToggle = async (n: NotificationItem) => {
    const endpoint = n.isArchived ? `/notifications/${n.id}/restore` : `/notifications/${n.id}/archive`;
    await apiFetch(endpoint, { method: 'POST' });
    setToast({ type: 'ok', text: n.isArchived ? 'Notification restored to inbox.' : 'Notification archived.' });
    void loadNotifications();
  };

  const handleMarkAllRead = async () => {
    const qs = categoryFilter !== 'all' ? `?category=${encodeURIComponent(categoryFilter)}` : '';
    await apiFetch(`/notifications/read-all${qs}`, { method: 'POST' });
    setToast({ type: 'ok', text: 'All visible notifications marked as read.' });
    void loadNotifications();
  };

  const handleArchiveRead = async () => {
    const res = await apiFetch<{ archivedCount: number }>('/notifications/archive-read', { method: 'POST' });
    setToast({ type: 'ok', text: `Archived ${res.data.archivedCount} read notification(s).` });
    void loadNotifications();
  };

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    setToast(null);
    try {
      await apiFetch('/notifications/preferences', {
        method: 'PATCH',
        body: JSON.stringify(prefs),
      });
      setToast({ type: 'ok', text: 'Notification preferences saved.' });
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Unable to save preferences.' });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingBroadcast(true);
    setToast(null);
    try {
      const res = await apiFetch<{ sentCount: number }>('/notifications/admin/broadcast', {
        method: 'POST',
        body: JSON.stringify({
          title: bcTitle.trim(),
          body: bcBody.trim(),
          category: bcCategory,
          priority: bcPriority,
          ...(bcDistrict ? { targetDistrictCode: bcDistrict } : {}),
          ...(bcLink.trim() ? { linkHref: bcLink.trim() } : {}),
        }),
      });
      setToast({ type: 'ok', text: `Live broadcast delivered to ${res.data.sentCount} user(s)!` });
      setBcTitle('');
      setBcBody('');
      setBcLink('');
      void loadNotifications();
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Broadcast failed.' });
    } finally {
      setSendingBroadcast(false);
    }
  };

  if (authRequired) {
    return (
      <div className="max-w-lg mx-auto rounded-3xl bg-white border border-surface-border p-8 text-center space-y-4">
        <BellOff className="h-10 w-10 text-ebay-muted mx-auto" />
        <h1 className="text-xl font-extrabold text-ebay-ink">Sign in to view your Notifications</h1>
        <p className="text-sm text-ebay-muted">
          Track real-time BoZ escrow updates, auction bids, buyer offers, messages, and saved-search alerts.
        </p>
        <Link
          href="/login"
          className="inline-flex rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] text-white font-bold text-sm px-6 py-2.5"
        >
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Header Banner */}
      <section className="rounded-3xl bg-gradient-to-r from-[#0F5C00] via-[#198A00] to-[#EF7D00] p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-bold">
                <Bell className="h-3.5 w-3.5" /> Potai Notifications Center
              </span>
              {sseConnected && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-950/40 border border-white/25 px-2.5 py-0.5 text-[11px] font-bold">
                  <span className="h-2 w-2 rounded-full bg-emerald-300 animate-pulse" />
                  Live Stream Connected
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Alerts, Activity &amp; Preferences</h1>
            <p className="text-xs sm:text-sm text-white/90">
              Real-time updates for orders, BoZ escrow releases, auctions, offers, real estate inquiries, and account security.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-2xl bg-white/15 backdrop-blur px-4 py-2.5">
              <p className="text-xl font-black">{unreadCount}</p>
              <p className="text-[10px] uppercase tracking-wider text-white/80">Unread</p>
            </div>
            <div className="rounded-2xl bg-white/15 backdrop-blur px-4 py-2.5">
              <p className="text-xl font-black">{activeCount}</p>
              <p className="text-[10px] uppercase tracking-wider text-white/80">Inbox</p>
            </div>
            <div className="rounded-2xl bg-white/15 backdrop-blur px-4 py-2.5">
              <p className="text-xl font-black">{archivedCount}</p>
              <p className="text-[10px] uppercase tracking-wider text-white/80">Archived</p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Module Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-surface-border pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('inbox')}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs sm:text-sm font-bold transition ${
            activeTab === 'inbox'
              ? 'bg-[#198A00] text-white'
              : 'bg-ebay-panel text-ebay-ink hover:bg-slate-200/70'
          }`}
        >
          <Bell className="h-4 w-4" /> Inbox ({activeCount})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('preferences')}
          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs sm:text-sm font-bold transition ${
            activeTab === 'preferences'
              ? 'bg-[#198A00] text-white'
              : 'bg-ebay-panel text-ebay-ink hover:bg-slate-200/70'
          }`}
        >
          <Settings className="h-4 w-4" /> Alert Preferences
        </button>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('broadcast')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs sm:text-sm font-bold transition ${
              activeTab === 'broadcast'
                ? 'bg-[#EF7D00] text-white'
                : 'bg-amber-50 border border-amber-200 text-amber-900 hover:bg-amber-100'
            }`}
          >
            <Megaphone className="h-4 w-4" /> Admin Broadcast
          </button>
        )}
      </div>

      {toast && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs sm:text-sm font-semibold border ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* TAB 1: INBOX */}
      {activeTab === 'inbox' && (
        <div className="space-y-4">
          {/* Controls Row */}
          <div className="rounded-2xl border border-surface-border bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'active', label: `All Active (${activeCount})` },
                    { id: 'unread', label: `Unread (${unreadCount})` },
                    { id: 'archived', label: `Archived (${archivedCount})` },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStatusFilter(s.id)}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                      statusFilter === s.id
                        ? 'bg-ebay-ink text-white'
                        : 'bg-ebay-panel text-ebay-ink hover:bg-slate-200'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-ebay-muted absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search notifications..."
                    className="rounded-full border border-surface-border bg-white pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-[#198A00]"
                  />
                </div>
                {unreadCount > 0 && statusFilter !== 'archived' && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="inline-flex items-center gap-1 rounded-full bg-trust-50 border border-[#198A00]/30 text-[#198A00] hover:bg-emerald-100 px-3 py-1.5 text-xs font-bold"
                  >
                    <CheckCheck className="h-3.5 w-3.5" /> Mark All Read
                  </button>
                )}
                {statusFilter !== 'archived' && (
                  <button
                    type="button"
                    onClick={() => void handleArchiveRead()}
                    className="inline-flex items-center gap-1 rounded-full border border-surface-border bg-white hover:bg-ebay-panel px-3 py-1.5 text-xs font-bold text-ebay-ink"
                  >
                    <Archive className="h-3.5 w-3.5" /> Archive Read
                  </button>
                )}
              </div>
            </div>

            {/* Category Pills */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-surface-border">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  categoryFilter === 'all'
                    ? 'bg-[#198A00] text-white'
                    : 'bg-ebay-panel text-ebay-ink hover:bg-slate-200'
                }`}
              >
                All Categories
              </button>
              {Object.entries(CATEGORY_META).map(([key, meta]) => {
                const count = categoryCounts[key] ?? 0;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCategoryFilter(key)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                      categoryFilter === key
                        ? 'bg-[#198A00] text-white'
                        : 'bg-ebay-panel text-ebay-ink hover:bg-slate-200'
                    }`}
                  >
                    {meta.icon}
                    <span>{meta.label}</span>
                    {count > 0 && <span className="opacity-75">({count})</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Notifications List */}
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-24 rounded-2xl bg-ebay-panel animate-pulse" />
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <div className="rounded-3xl border border-surface-border bg-white p-10 text-center space-y-2">
              <Bell className="h-8 w-8 text-ebay-muted mx-auto" />
              <p className="font-bold text-sm text-ebay-ink">No notifications in this view.</p>
              <p className="text-xs text-ebay-muted">
                You&apos;re all caught up! Real-time alerts will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {notifications.map((n) => {
                const meta = CATEGORY_META[n.category] ?? CATEGORY_META.system!;
                return (
                  <article
                    key={n.id}
                    className={`rounded-2xl border p-4 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      n.isRead
                        ? 'bg-white border-surface-border'
                        : 'bg-trust-50/50 border-[#198A00]/40 shadow-xs'
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {!n.isRead && <span className="h-2.5 w-2.5 rounded-full bg-[#198A00] shrink-0" />}
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${meta.color}`}>
                          {meta.icon}
                          {meta.label}
                        </span>
                        {(n.priority === 'urgent' || n.priority === 'high') && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                              n.priority === 'urgent' ? 'bg-red-600 text-white' : 'bg-amber-500 text-white'
                            }`}
                          >
                            {n.priority}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-[11px] text-ebay-muted">
                          <Clock className="h-3 w-3" /> {formatRelativeTime(n.createdAt)}
                        </span>
                      </div>
                      <h2 className="text-sm font-extrabold text-ebay-ink">{n.title}</h2>
                      <p className="text-xs text-ebay-muted leading-relaxed">{n.body}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {n.linkHref && (
                        <Link
                          href={n.linkHref}
                          onClick={() => {
                            if (!n.isRead) void apiFetch(`/notifications/${n.id}/read`, { method: 'POST' });
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-[#198A00] hover:bg-[#147000] text-white px-3 py-1.5 text-xs font-bold"
                        >
                          Open <ExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                      {!n.isArchived && (
                        <button
                          type="button"
                          onClick={() => void handleToggleRead(n)}
                          className="inline-flex items-center gap-1 rounded-full border border-surface-border bg-white hover:bg-ebay-panel px-3 py-1.5 text-xs font-semibold text-ebay-ink"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {n.isRead ? 'Mark Unread' : 'Mark Read'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleArchiveToggle(n)}
                        className="inline-flex items-center gap-1 rounded-full border border-surface-border bg-white hover:bg-ebay-panel px-3 py-1.5 text-xs font-semibold text-ebay-muted hover:text-ebay-ink"
                      >
                        {n.isArchived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                        {n.isArchived ? 'Restore' : 'Archive'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ALERT PREFERENCES */}
      {activeTab === 'preferences' && (
        <form
          onSubmit={handleSavePrefs}
          className="rounded-3xl border border-surface-border bg-white p-6 space-y-6 max-w-3xl"
        >
          <div>
            <h2 className="text-lg font-extrabold text-ebay-ink">Notification Preferences</h2>
            <p className="text-xs text-ebay-muted mt-0.5">
              Choose which categories and delivery channels you want enabled. Account security &amp; KYC alerts always stay active for your protection.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-ebay-muted">Categories</h3>
            {(
              [
                { key: 'ordersEnabled', label: 'Orders, Split Checkout & BoZ Escrow Releases', desc: 'Confirmations, handover codes, and delivery releases.' },
                { key: 'bidsOffersEnabled', label: 'Auction Bids & Best Offers', desc: 'Outbid alerts, counter-offers, and accepted offers.' },
                { key: 'messagesEnabled', label: 'Direct Messages', desc: 'New SecureTrade messages from verified buyers or sellers.' },
                { key: 'propertiesServicesEnabled', label: 'Real Estate & Services Inquiries', desc: 'Viewing requests, rental inquiries, and service bookings.' },
                { key: 'savedSearchesEnabled', label: 'AI Saved Search Alerts', desc: 'Instant match alerts when new listings match your saved filters.' },
              ] as Array<{ key: keyof NotificationPrefs; label: string; desc: string }>
            ).map((row) => (
              <label
                key={row.key}
                className="flex items-center justify-between gap-4 rounded-2xl border border-surface-border p-3.5 cursor-pointer hover:bg-ebay-panel/40"
              >
                <div>
                  <p className="text-xs font-bold text-ebay-ink">{row.label}</p>
                  <p className="text-[11px] text-ebay-muted">{row.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(prefs[row.key])}
                  onChange={(e) => setPrefs((p) => ({ ...p, [row.key]: e.target.checked }))}
                  className="h-4 w-4 accent-[#198A00]"
                />
              </label>
            ))}
          </div>

          <div className="space-y-3 pt-2 border-t border-surface-border">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-ebay-muted">Delivery Channels</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  { key: 'inAppEnabled', label: 'In-App Real-Time Alerts' },
                  { key: 'smsEnabled', label: 'SMS Alerts (Zambian Mobile)' },
                  { key: 'emailEnabled', label: 'Email Summaries' },
                  { key: 'soundEnabled', label: 'Notification Sound / Chime' },
                ] as Array<{ key: keyof NotificationPrefs; label: string }>
              ).map((ch) => (
                <label
                  key={ch.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-surface-border p-3 cursor-pointer"
                >
                  <span className="text-xs font-bold text-ebay-ink">{ch.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[ch.key])}
                    onChange={(e) => setPrefs((p) => ({ ...p, [ch.key]: e.target.checked }))}
                    className="h-4 w-4 accent-[#198A00]"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-surface-border">
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Quiet Hours Start (Optional)</label>
              <input
                type="time"
                value={prefs.quietHoursStart ?? ''}
                onChange={(e) => setPrefs((p) => ({ ...p, quietHoursStart: e.target.value || null }))}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Quiet Hours End (Optional)</label>
              <input
                type="time"
                value={prefs.quietHoursEnd ?? ''}
                onChange={(e) => setPrefs((p) => ({ ...p, quietHoursEnd: e.target.value || null }))}
                className="w-full rounded-xl border border-surface-border px-3 py-2 text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingPrefs}
            className="rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] text-white font-bold text-xs px-6 py-2.5 shadow-sm disabled:opacity-60"
          >
            {savingPrefs ? 'Saving Preferences...' : 'Save Preferences'}
          </button>
        </form>
      )}

      {/* TAB 3: ADMIN BROADCAST */}
      {activeTab === 'broadcast' && isAdmin && (
        <form
          onSubmit={handleSendBroadcast}
          className="rounded-3xl border border-amber-200 bg-white p-6 space-y-4 max-w-3xl"
        >
          <div>
            <h2 className="text-lg font-extrabold text-ebay-ink flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-[#EF7D00]" /> Send Instant Platform Broadcast
            </h2>
            <p className="text-xs text-ebay-muted mt-0.5">
              Pushes a real-time notification to all active Potai users (or a targeted district) and writes an immutable audit log.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-ebay-ink mb-1">Announcement Title *</label>
            <input
              required
              minLength={3}
              maxLength={160}
              value={bcTitle}
              onChange={(e) => setBcTitle(e.target.value)}
              placeholder="e.g. BoZ Live Protected Escrow Now Available Across Solwezi & Manyama"
              className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-ebay-ink mb-1">Message Body *</label>
            <textarea
              required
              minLength={5}
              maxLength={1000}
              rows={3}
              value={bcBody}
              onChange={(e) => setBcBody(e.target.value)}
              placeholder="Write a clear announcement for buyers and sellers..."
              className="w-full rounded-xl border border-surface-border px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Category</label>
              <select
                value={bcCategory}
                onChange={(e) => setBcCategory(e.target.value as typeof bcCategory)}
                className="w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
              >
                <option value="system">System Announcement</option>
                <option value="security">Security Notice</option>
                <option value="order">Orders &amp; Escrow</option>
                <option value="property">Real Estate</option>
                <option value="service">Services &amp; Trades</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Priority</label>
              <select
                value={bcPriority}
                onChange={(e) => setBcPriority(e.target.value as typeof bcPriority)}
                className="w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
              >
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-ebay-ink mb-1">Target Audience</label>
              <select
                value={bcDistrict}
                onChange={(e) => setBcDistrict(e.target.value)}
                className="w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-xs"
              >
                <option value="">All Districts (Everyone)</option>
                <option value="SOLWEZI">Solwezi Users Only</option>
                <option value="MANYAMA">Manyama Users Only</option>
                <option value="KALUMBILA">Kalumbila Users Only</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-ebay-ink mb-1">Optional Action Link</label>
            <input
              value={bcLink}
              onChange={(e) => setBcLink(e.target.value)}
              placeholder="/browse or /real-estate"
              className="w-full rounded-xl border border-surface-border px-3 py-2 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={sendingBroadcast}
            className="rounded-full bg-gradient-to-r from-[#EF7D00] to-[#DE2010] text-white font-bold text-xs px-6 py-2.5 shadow-sm disabled:opacity-60"
          >
            {sendingBroadcast ? 'Sending Live Broadcast...' : 'Send Broadcast Now'}
          </button>
        </form>
      )}
    </div>
  );
}
