'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Building2,
  ChevronDown,
  ChevronRight,
  Compass,
  Heart,
  Home,
  LogIn,
  MapPin,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Store,
  Tag,
  Trash2,
  UserCheck,
  UserPlus,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ZamBidLogo } from '@/components/ZamBidLogo';
import { AiChatWidget } from '@/components/AiChatWidget';
import { MobileOtaUpdater } from '@/components/MobileOtaUpdater';
import { apiFetch, formatZmwClient } from '@/lib/api';

export interface SiteConfigData {
  brandName: string;
  brandPrimaryWord: string;
  brandAccentWord: string;
  tagline: string;
  heroAnnouncement: string;
  supportEmail: string;
  supportPhone: string;
  primaryColorHex: string;
  accentColorHex: string;
  highlightColorHex: string;
  enableRealEstate: boolean;
  enableAuctions: boolean;
  enableMakeOffer: boolean;
  enableVideoTours: boolean;
  enableMobileInstallPrompt: boolean;
  defaultLowDataMode: boolean;
  defaultCommissionBps: number;
  collectionDeskName: string;
  complianceNotice: string;
}

const DEFAULT_SITE_CONFIG: SiteConfigData = {
  brandName: 'Potai',
  brandPrimaryWord: 'Pot',
  brandAccentWord: 'ai',
  tagline: 'SecureTrade Zambia',
  heroAnnouncement: '',
  supportEmail: 'support@potai.co.zm',
  supportPhone: '+260 963 328 807',
  primaryColorHex: '#198A00',
  accentColorHex: '#EF7D00',
  highlightColorHex: '#DE2010',
  enableRealEstate: true,
  enableAuctions: true,
  enableMakeOffer: true,
  enableVideoTours: true,
  enableMobileInstallPrompt: true,
  defaultLowDataMode: false,
  defaultCommissionBps: 400,
  collectionDeskName: 'Zachi SecureTrade Desk, Solwezi',
  complianceNotice:
    'Operated under Zambian Data Protection Act No. 3 of 2021 standards. Payments operate in non-custodial / sandbox mode pending Bank of Zambia authorisation.',
};

export interface SavedProduct {
  id: string;
  slug: string;
  title: string;
  priceNgwee: number;
  imageUrl?: string | null;
  districtName?: string;
  sellerId?: string;
  sellerName?: string;
}

export interface CartProduct extends SavedProduct {
  quantity: number;
}

interface LowDataContextValue {
  lowDataMode: boolean;
  toggleLowDataMode: () => void;
  watchlist: SavedProduct[];
  toggleWatchlist: (item: SavedProduct) => void;
  isWatched: (id: string) => boolean;
  cart: CartProduct[];
  addToCart: (item: SavedProduct) => void;
  removeFromCart: (id: string) => void;
  removeManyFromCart: (ids: string[]) => void;
  clearCart: () => void;
  siteConfig: SiteConfigData;
  refreshSiteConfig: () => Promise<void>;
}

const LowDataContext = createContext<LowDataContextValue>({
  lowDataMode: false,
  toggleLowDataMode: () => undefined,
  watchlist: [],
  toggleWatchlist: () => undefined,
  isWatched: () => false,
  cart: [],
  addToCart: () => undefined,
  removeFromCart: () => undefined,
  removeManyFromCart: () => undefined,
  clearCart: () => undefined,
  siteConfig: DEFAULT_SITE_CONFIG,
  refreshSiteConfig: async () => undefined,
});

export function useLowDataMode() {
  return useContext(LowDataContext);
}

export function useShopState() {
  return useContext(LowDataContext);
}

export function useSiteConfig() {
  const ctx = useContext(LowDataContext);
  return { siteConfig: ctx.siteConfig, refreshSiteConfig: ctx.refreshSiteConfig };
}

interface NavGroup {
  id: string;
  label: string;
  items: Array<{ href: string; label: string; icon: React.ReactNode; badge?: string }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'categories',
    label: 'Shop by Category',
    items: [
      { href: '/real-estate', label: 'Real Estate & Land', icon: <Home className="h-4 w-4" />, badge: 'New' },
      { href: '/services', label: 'Services & Trades', icon: <Compass className="h-4 w-4" />, badge: 'New' },
      { href: '/browse?category=electronics', label: 'Electronics', icon: <Tag className="h-4 w-4" /> },
      { href: '/browse?category=solar-energy', label: 'Solar & Energy', icon: <Tag className="h-4 w-4" /> },
      { href: '/browse?category=home-living', label: 'Home & Living', icon: <Tag className="h-4 w-4" /> },
      { href: '/browse?category=hardware-tools', label: 'Hardware & Tools', icon: <Tag className="h-4 w-4" /> },
      { href: '/browse?category=agriculture', label: 'Agriculture', icon: <Tag className="h-4 w-4" /> },
      { href: '/browse?category=education', label: 'Education & Books', icon: <Tag className="h-4 w-4" /> },
      { href: '/browse?category=fashion', label: 'Fashion & Apparel', icon: <Tag className="h-4 w-4" /> },
      { href: '/browse?category=mining-supplies', label: 'Mining Supplies & PPE', icon: <ShieldCheck className="h-4 w-4" />, badge: 'New' },
    ],
  },
  {
    id: 'formats',
    label: 'Selling Format',
    items: [
      { href: '/browse?listingType=auction_bid', label: 'Timed Auctions', icon: <Compass className="h-4 w-4" />, badge: 'Bid' },
      { href: '/browse?listingType=offer_enabled', label: 'Make an Offer', icon: <Tag className="h-4 w-4" /> },
      { href: '/browse?listingType=fixed_price', label: 'Direct Sale (Buy Now)', icon: <ShoppingCart className="h-4 w-4" /> },
      { href: '/browse?inspectionEligible=true', label: 'Inspectable Items', icon: <ShieldCheck className="h-4 w-4" /> },
    ],
  },
  {
    id: 'districts',
    label: 'Shop by District',
    items: [
      { href: '/browse?district=SOLWEZI', label: 'Solwezi', icon: <MapPin className="h-4 w-4" /> },
      { href: '/browse?district=MANYAMA', label: 'Manyama', icon: <MapPin className="h-4 w-4" /> },
      { href: '/browse?district=KALUMBILA', label: 'Kalumbila', icon: <MapPin className="h-4 w-4" /> },
    ],
  },
  {
    id: 'marketplace',
    label: 'My Potai & Tools',
    items: [
      { href: '/', label: 'Home', icon: <Home className="h-4 w-4" /> },
      { href: '/purchases', label: 'Purchases & Orders', icon: <ShoppingCart className="h-4 w-4" /> },
      { href: '/notifications', label: 'Notifications Center', icon: <Bell className="h-4 w-4" />, badge: 'Live' },
      { href: '/saved-searches', label: 'Saved Searches & Alerts', icon: <Bell className="h-4 w-4" />, badge: 'AI' },
      { href: '/real-estate', label: 'Real Estate & Land', icon: <Home className="h-4 w-4" />, badge: 'New' },
      { href: '/analytics', label: 'GIS Map & Analytics', icon: <Compass className="h-4 w-4" />, badge: 'GIS' },
      { href: '/messages', label: 'Messages', icon: <Compass className="h-4 w-4" /> },
      { href: '/seller/listings', label: 'Seller Listing Studio', icon: <Store className="h-4 w-4" />, badge: 'Sell' },
      { href: '/account/verification', label: 'Verification & Password', icon: <UserCheck className="h-4 w-4" /> },
      { href: '/ops/operations', label: 'Operations Hub (Desk/Fin)', icon: <ShieldCheck className="h-4 w-4" /> },
      { href: '/ops/kyc', label: 'Ops KYC & Risk Console', icon: <ShieldCheck className="h-4 w-4" /> },
      { href: '/admin/users', label: 'User Management', icon: <UserCheck className="h-4 w-4" />, badge: 'Admin' },
      { href: '/admin/settings', label: 'Site Configuration', icon: <Settings className="h-4 w-4" />, badge: 'Admin' },
      { href: '/admin/feedback', label: 'Tester Feedback Inbox', icon: <Heart className="h-4 w-4" />, badge: 'Admin' },
      { href: '/feedback', label: 'Give Tester Feedback', icon: <Heart className="h-4 w-4" />, badge: 'Rate' },
    ],
  },
];

const SHOP_CATEGORIES = [
  { slug: 'electronics', label: 'Electronics', desc: 'Laptops, phones & ICT' },
  { slug: 'solar-energy', label: 'Solar & Energy', desc: 'Inverters, panels & backup' },
  { slug: 'home-living', label: 'Home & Living', desc: 'Sofas, decor & appliances' },
  { slug: 'hardware-tools', label: 'Hardware & Tools', desc: 'Power tools & site gear' },
  { slug: 'agriculture', label: 'Agriculture', desc: 'Farm produce & inputs' },
  { slug: 'education', label: 'Education & Books', desc: 'Desks, books & stationery' },
  { slug: 'fashion', label: 'Fashion & Apparel', desc: "Men's, women's & kids' wear" },
  { slug: 'mining-supplies', label: 'Mining Supplies & PPE', desc: 'Hard hats, overalls & safety gear' },
];

const QUICK_CATEGORIES = [
  { href: '/real-estate', label: 'Real Estate & Land' },
  { href: '/analytics', label: 'GIS Map & Charts' },
  { href: '/services', label: 'Services & Trades' },
  { href: '/browse?category=electronics', label: 'Electronics' },
  { href: '/browse?category=solar-energy', label: 'Solar & Energy' },
  { href: '/browse?category=home-living', label: 'Home & Living' },
  { href: '/browse?category=hardware-tools', label: 'Hardware & Tools' },
  { href: '/browse?category=agriculture', label: 'Agriculture' },
  { href: '/browse?category=education', label: 'Education' },
  { href: '/browse?category=fashion', label: 'Fashion' },
  { href: '/browse?category=mining-supplies', label: 'Mining PPE' },
  { href: '/browse?inspectionEligible=true', label: 'Inspectable' },
  { href: '/browse', label: 'Deals' },
  { href: '/seller/listings', label: 'Sell' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [lowDataMode, setLowDataMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<
    null | 'categories' | 'watchlist' | 'myzambid' | 'notifications' | 'district'
  >(null);
  const [selectedDistrict, setSelectedDistrict] = useState('Zambia (NW)');
  const [searchText, setSearchText] = useState('');
  const [searchCategory, setSearchCategory] = useState('');
  const [watchlist, setWatchlist] = useState<SavedProduct[]>([]);
  const [cart, setCart] = useState<CartProduct[]>([]);
  const [siteConfig, setSiteConfig] = useState<SiteConfigData>(DEFAULT_SITE_CONFIG);
  const [isOffline, setIsOffline] = useState(false);
  const [currentUser, setCurrentUser] = useState<{ displayName: string; roles: string[] } | null>(null);
  const [notifications, setNotifications] = useState<
    Array<{
      id: string;
      category: string;
      priority?: string;
      title: string;
      body: string;
      linkHref: string | null;
      isRead: boolean;
      createdAt: string;
    }>
  >([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveToast, setLiveToast] = useState<{ title: string; body: string; linkHref: string | null } | null>(null);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    categories: true,
    formats: true,
    districts: true,
    marketplace: true,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.localStorage.getItem('zambid_low_data') === 'true') setLowDataMode(true);
    try {
      const savedWatch = window.localStorage.getItem('zambid_watchlist');
      if (savedWatch) setWatchlist(JSON.parse(savedWatch) as SavedProduct[]);
      const savedCart = window.localStorage.getItem('zambid_cart');
      if (savedCart) setCart(JSON.parse(savedCart) as CartProduct[]);
    } catch {
      // ignore malformed storage
    }
    const isNativeMobileApp = /PotaiAndroid|PotaiIOS/i.test(navigator.userAgent);
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production' && !isNativeMobileApp) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    setIsOffline(!navigator.onLine);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    apiFetch<SiteConfigData>('/site-config')
      .then((res) => {
        if (res.data) setSiteConfig(res.data);
      })
      .catch(() => undefined);

    // Load authenticated user and live notifications if signed in
    apiFetch<{ displayName: string; roles: string[] }>('/auth/me')
      .then((res) => {
        setCurrentUser(res.data);
        return apiFetch<{
          unreadCount: number;
          notifications: typeof notifications;
        }>('/notifications');
      })
      .then((nRes) => {
        if (nRes) {
          setNotifications(nRes.data.notifications);
          setUnreadCount(nRes.data.unreadCount);
        }
      })
      .catch(() => {
        setCurrentUser(null);
      });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [pathname]);

  // Real-time SSE notification stream for signed-in users
  useEffect(() => {
    if (!currentUser || typeof window === 'undefined' || !('EventSource' in window)) return;
    const es = new EventSource('/api/v1/notifications/stream', { withCredentials: true });
    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    es.addEventListener('notification', (ev) => {
      try {
        const incoming = JSON.parse((ev as MessageEvent).data) as {
          id: string;
          category: string;
          priority?: string;
          title: string;
          body: string;
          linkHref: string | null;
          isRead: boolean;
          createdAt: string;
        };
        setNotifications((prev) => [incoming, ...prev.filter((n) => n.id !== incoming.id)].slice(0, 30));
        setUnreadCount((c) => c + 1);
        setLiveToast({ title: incoming.title, body: incoming.body, linkHref: incoming.linkHref });
        if (hideTimer) clearTimeout(hideTimer);
        hideTimer = setTimeout(() => setLiveToast(null), 6000);
      } catch {
        // ignore malformed SSE frame
      }
    });
    return () => {
      if (hideTimer) clearTimeout(hideTimer);
      es.close();
    };
  }, [currentUser]);

  const refreshSiteConfig = async () => {
    try {
      const res = await apiFetch<SiteConfigData>('/site-config');
      if (res.data) setSiteConfig(res.data);
    } catch {
      // ignore
    }
  };

  const toggleLowDataMode = () => {
    setLowDataMode((prev) => {
      const next = !prev;
      window.localStorage.setItem('zambid_low_data', String(next));
      return next;
    });
  };

  const toggleWatchlist = (item: SavedProduct) => {
    setWatchlist((prev) => {
      const exists = prev.some((p) => p.id === item.id);
      const next = exists ? prev.filter((p) => p.id !== item.id) : [item, ...prev];
      window.localStorage.setItem('zambid_watchlist', JSON.stringify(next));
      return next;
    });
  };

  const isWatched = (id: string) => watchlist.some((p) => p.id === id);

  const addToCart = (item: SavedProduct) => {
    setCart((prev) => {
      const existing = prev.find((p) => p.id === item.id);
      const next = existing
        ? prev.map((p) => (p.id === item.id ? { ...p, quantity: p.quantity + 1 } : p))
        : [{ ...item, quantity: 1 }, ...prev];
      window.localStorage.setItem('zambid_cart', JSON.stringify(next));
      return next;
    });
    setCartOpen(true);
  };

  const removeFromCart = (id: string) => {
    setCart((prev) => {
      const next = prev.filter((p) => p.id !== id);
      window.localStorage.setItem('zambid_cart', JSON.stringify(next));
      return next;
    });
  };

  const removeManyFromCart = (ids: string[]) => {
    const idSet = new Set(ids);
    setCart((prev) => {
      const next = prev.filter((p) => !idSet.has(p.id));
      if (next.length === 0) {
        window.localStorage.removeItem('zambid_cart');
      } else {
        window.localStorage.setItem('zambid_cart', JSON.stringify(next));
      }
      return next;
    });
  };

  const clearCart = () => {
    setCart([]);
    window.localStorage.removeItem('zambid_cart');
  };

  const refreshNotifications = async () => {
    try {
      const nRes = await apiFetch<{ unreadCount: number; notifications: typeof notifications }>(
        '/notifications'
      );
      setNotifications(nRes.data.notifications);
      setUnreadCount(nRes.data.unreadCount);
    } catch {
      // unauthenticated
    }
  };

  const markNotificationRead = async (id: string, linkHref: string | null) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
    await apiFetch(`/notifications/${id}/read`, { method: 'POST' }).catch(() => undefined);
    setActiveDropdown(null);
    if (linkHref) router.push(linkHref);
  };

  const markAllNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    await apiFetch('/notifications/read-all', { method: 'POST' }).catch(() => undefined);
  };

  const handleHeaderLogout = async () => {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setCurrentUser(null);
    setNotifications([]);
    setUnreadCount(0);
    router.push('/');
  };

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleHeaderSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveDropdown(null);
    const qs = new URLSearchParams();
    if (searchText.trim()) qs.set('q', searchText.trim());
    if (searchCategory) qs.set('category', searchCategory);
    router.push(`/browse${qs.toString() ? `?${qs.toString()}` : ''}`);
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotalNgwee = cart.reduce((sum, item) => sum + item.priceNgwee * item.quantity, 0);

  return (
    <LowDataContext.Provider
      value={{
        lowDataMode,
        toggleLowDataMode,
        watchlist,
        toggleWatchlist,
        isWatched,
        cart,
        addToCart,
        removeFromCart,
        removeManyFromCart,
        clearCart,
        siteConfig,
        refreshSiteConfig,
      }}
    >
      <div className="min-h-screen flex flex-col bg-white text-ebay-ink pb-16 lg:pb-0">
        {/* Subtle Zambian Flag Gradient Hairline */}
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-[#198A00] via-[#DE2010] via-[#111111] to-[#EF7D00]"
        />

        {/* Offline Connectivity Indicator (Mobile / Field Offline-First Compliance) */}
        {isOffline && (
          <div className="bg-amber-600 text-white text-xs font-semibold text-center px-4 py-1.5">
            You are currently offline. Saved watchlist, cart, and cached pages remain available until connectivity returns.
          </div>
        )}

        {/* Optional Admin-Configured Top Announcement Banner */}
        {siteConfig.heroAnnouncement && (
          <div className="bg-gradient-to-r from-[#198A00] to-[#0F6B00] text-white text-xs font-semibold text-center px-4 py-1.5">
            {siteConfig.heroAnnouncement}
          </div>
        )}

        {/* Real-Time Live Notification Toast */}
        {liveToast && (
          <div className="fixed top-4 right-4 z-[60] max-w-sm rounded-2xl bg-white border-2 border-[#198A00] shadow-2xl p-3.5 flex items-start gap-3">
            <span className="h-8 w-8 rounded-full bg-trust-50 text-[#198A00] flex items-center justify-center shrink-0">
              <Bell className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-extrabold text-ebay-ink">{liveToast.title}</p>
              <p className="text-[11px] text-ebay-muted line-clamp-2">{liveToast.body}</p>
              {liveToast.linkHref && (
                <Link
                  href={liveToast.linkHref}
                  onClick={() => setLiveToast(null)}
                  className="inline-block text-[11px] font-bold text-[#198A00] hover:underline pt-0.5"
                >
                  View details →
                </Link>
              )}
            </div>
            <button
              type="button"
              aria-label="Dismiss notification toast"
              onClick={() => setLiveToast(null)}
              className="text-ebay-muted hover:text-ebay-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Classic eBay-Style Top Utility Bar */}
        <div className="border-b border-surface-border bg-white text-xs text-ebay-ink relative z-40">
          <div className="w-full max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 h-9 flex items-center justify-between gap-3">
            {/* Left utility links */}
            <div className="flex items-center gap-4">
              {currentUser ? (
                <span className="inline-flex items-center gap-2">
                  <span>
                    Hi, <strong className="text-ebay-ink">{currentUser.displayName}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={handleHeaderLogout}
                    className="text-ebay-muted hover:text-[#DE2010] underline"
                  >
                    Sign out
                  </button>
                </span>
              ) : (
                <span>
                  Hi!{' '}
                  <Link href="/login" className="text-ebay-blue underline hover:text-ebay-blueHover font-medium">
                    Sign in
                  </Link>{' '}
                  or{' '}
                  <Link href="/register" className="text-ebay-blue underline hover:text-ebay-blueHover font-medium">
                    register
                  </Link>
                </span>
              )}
              <Link href="/browse" className="hidden sm:inline hover:underline">
                Daily Deals
              </Link>
              <Link href="/browse?condition=new" className="hidden md:inline hover:underline">
                Brand Outlet
              </Link>
              <Link href="/trust" className="hidden lg:inline hover:underline">
                Help &amp; Contact
              </Link>
              <Link
                href="/feedback"
                className="inline-flex items-center gap-1 rounded-full bg-trust-50 border border-[#198A00]/30 px-2.5 py-0.5 text-[11px] font-bold text-[#198A00] hover:bg-[#198A00] hover:text-white transition"
              >
                ★ Give Feedback
              </Link>
            </div>

            {/* Right utility links (Ship to, Sell, Watchlist, My ZamBid, Bell, Cart) */}
            <div className="flex items-center gap-3 sm:gap-4">
              {/* District / Ship to */}
              <div className="relative hidden md:block">
                <button
                  type="button"
                  onClick={() => setActiveDropdown((d) => (d === 'district' ? null : 'district'))}
                  className="inline-flex items-center gap-1 hover:underline text-ebay-ink"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#198A00]" />
                  <span>{selectedDistrict}</span>
                  <ChevronDown className="h-3 w-3" />
                </button>
                {activeDropdown === 'district' && (
                  <div className="absolute right-0 mt-2 w-48 rounded-xl bg-white border border-surface-border shadow-xl p-1.5 z-50">
                    {[
                      { label: 'All NW Districts', code: '' },
                      { label: 'Solwezi', code: 'SOLWEZI' },
                      { label: 'Manyama', code: 'MANYAMA' },
                      { label: 'Kalumbila', code: 'KALUMBILA' },
                    ].map((d) => (
                      <button
                        key={d.label}
                        type="button"
                        onClick={() => {
                          setSelectedDistrict(d.label);
                          setActiveDropdown(null);
                          router.push(d.code ? `/browse?district=${d.code}` : '/browse');
                        }}
                        className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-ebay-panel text-xs font-medium"
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <Link href="/seller/listings" className="font-medium hover:underline">
                Sell
              </Link>

              <Link href="/purchases" className="hidden sm:inline font-medium hover:underline">
                Purchases
              </Link>

              {/* Watchlist Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setActiveDropdown((d) => (d === 'watchlist' ? null : 'watchlist'))}
                  className="inline-flex items-center gap-1 hover:underline font-medium"
                >
                  <span>Watchlist</span>
                  {watchlist.length > 0 && (
                    <span className="rounded-full bg-[#DE2010] text-white text-[10px] font-bold px-1.5 leading-4">
                      {watchlist.length}
                    </span>
                  )}
                  <ChevronDown className="h-3 w-3" />
                </button>
                {activeDropdown === 'watchlist' && (
                  <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white border border-surface-border shadow-xl p-3 z-50 space-y-2">
                    <p className="font-bold text-xs text-ebay-ink border-b border-surface-border pb-2">
                      Your Watchlist ({watchlist.length})
                    </p>
                    {watchlist.length === 0 ? (
                      <p className="text-xs text-ebay-muted py-3 text-center">
                        Click the heart icon on any item to save it here.
                      </p>
                    ) : (
                      <ul className="divide-y divide-surface-border max-h-64 overflow-y-auto">
                        {watchlist.map((item) => (
                          <li key={item.id} className="py-2 flex items-center justify-between gap-2">
                            <Link
                              href={`/listings/${item.slug}`}
                              onClick={() => setActiveDropdown(null)}
                              className="min-w-0 flex-1 hover:underline"
                            >
                              <p className="text-xs font-semibold text-ebay-ink truncate">{item.title}</p>
                              <p className="text-xs font-bold text-[#198A00]">{formatZmwClient(item.priceNgwee)}</p>
                            </Link>
                            <button
                              type="button"
                              onClick={() => toggleWatchlist(item)}
                              aria-label="Remove from watchlist"
                              className="p-1 text-slate-400 hover:text-red-600"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* My ZamBid Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setActiveDropdown((d) => (d === 'myzambid' ? null : 'myzambid'))}
                  className="inline-flex items-center gap-1 hover:underline font-medium"
                >
                  <span>My {siteConfig.brandName}</span>
                  <ChevronDown className="h-3 w-3" />
                </button>
                {activeDropdown === 'myzambid' && (
                  <div className="absolute right-0 mt-2 w-52 rounded-2xl bg-white border border-surface-border shadow-xl p-1.5 z-50 text-xs">
                    {[
                      { href: '/purchases', label: 'Purchase History (All Orders)' },
                      { href: '/saved-searches', label: 'Saved Searches & Alerts' },
                      { href: '/real-estate', label: 'Real Estate & Land Hub' },
                      { href: '/services', label: 'Services & Trades Hub' },
                      { href: '/messages', label: 'Messages Inbox' },
                      { href: '/account/verification', label: 'Verification & Password' },
                      { href: '/seller/listings', label: 'Seller Listing Studio' },
                      { href: '/ops/operations', label: 'Operations Hub (Desk / Disputes / Finance)' },
                      { href: '/ops/kyc', label: 'Ops KYC & Risk Console' },
                      { href: '/admin/users', label: 'User Management (Admin)' },
                      { href: '/admin/settings', label: 'Site Configuration (Admin)' },
                      { href: '/admin/feedback', label: 'Tester Feedback Inbox (Admin)' },
                      { href: '/login', label: 'Sign In / Switch Account' },
                    ].map((link) => (
                      <Link
                        key={link.href}
                        href={link.href}
                        onClick={() => setActiveDropdown(null)}
                        className="block px-3 py-2 rounded-xl hover:bg-ebay-panel font-medium text-ebay-ink"
                      >
                        {link.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Live Notifications Bell */}
              <div className="relative">
                <button
                  type="button"
                  aria-label="Notifications"
                  onClick={() => {
                    const next = activeDropdown === 'notifications' ? null : 'notifications';
                    setActiveDropdown(next);
                    if (next === 'notifications') void refreshNotifications();
                  }}
                  className="relative p-1 rounded-full hover:bg-ebay-panel"
                >
                  <Bell className="h-4 w-4 text-ebay-ink" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1.5 min-w-[16px] h-4 rounded-full bg-[#DE2010] text-white text-[10px] font-bold flex items-center justify-center px-1">
                      {unreadCount}
                    </span>
                  )}
                </button>
                {activeDropdown === 'notifications' && (
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-white border border-surface-border shadow-xl p-3 z-50 space-y-2">
                    <div className="flex items-center justify-between border-b border-surface-border pb-2">
                      <p className="font-bold text-xs text-ebay-ink">
                        Notifications {unreadCount > 0 ? `(${unreadCount} unread)` : ''}
                      </p>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="text-[11px] font-semibold text-[#198A00] hover:underline"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    {!currentUser ? (
                      <p className="text-xs text-ebay-muted py-3 text-center">
                        <Link href="/login" className="text-[#198A00] font-semibold underline">
                          Sign in
                        </Link>{' '}
                        to see live order, bid, offer, and OTP notifications.
                      </p>
                    ) : notifications.length === 0 ? (
                      <p className="text-xs text-ebay-muted py-3 text-center">You&apos;re all caught up!</p>
                    ) : (
                      <ul className="divide-y divide-surface-border max-h-72 overflow-y-auto">
                        {notifications.slice(0, 12).map((n) => (
                          <li key={n.id}>
                            <button
                              type="button"
                              onClick={() => markNotificationRead(n.id, n.linkHref)}
                              className={`w-full text-left py-2.5 px-2 rounded-lg transition hover:bg-ebay-panel ${
                                n.isRead ? 'opacity-70' : 'bg-trust-50/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-xs text-ebay-ink line-clamp-1">{n.title}</span>
                                {!n.isRead && <span className="h-2 w-2 rounded-full bg-[#198A00] shrink-0" />}
                              </div>
                              <p className="text-[11px] text-ebay-muted mt-0.5 line-clamp-2">{n.body}</p>
                              <div className="mt-1 flex items-center justify-between text-[10px] text-ebay-muted">
                                <span className="uppercase font-semibold">{n.category.replace('_', ' ')}</span>
                                <span>{new Date(n.createdAt).toLocaleDateString('en-ZM', { day: 'numeric', month: 'short' })}</span>
                              </div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="border-t border-surface-border pt-2 flex items-center justify-between text-[11px]">
                      <Link
                        href="/notifications"
                        onClick={() => setActiveDropdown(null)}
                        className="font-bold text-[#198A00] hover:underline"
                      >
                        Open Notifications Center →
                      </Link>
                      <Link
                        href="/notifications"
                        onClick={() => setActiveDropdown(null)}
                        className="text-ebay-muted hover:text-ebay-ink"
                      >
                        Preferences
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {/* Shopping Cart Icon */}
              <button
                type="button"
                aria-label="Shopping cart"
                onClick={() => {
                  setActiveDropdown(null);
                  setCartOpen(true);
                }}
                className="relative p-1 rounded-full hover:bg-ebay-panel"
              >
                <ShoppingCart className="h-4 w-4 text-ebay-ink" />
                {cartCount > 0 && (
                  <span className="absolute -top-1 -right-1.5 min-w-[16px] h-4 rounded-full bg-[#DE2010] text-white text-[10px] font-bold flex items-center justify-center px-1">
                    {cartCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={toggleLowDataMode}
                aria-pressed={lowDataMode}
                className={`hidden xl:inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border transition ${
                  lowDataMode
                    ? 'bg-trust-50 border-[#198A00] text-[#198A00]'
                    : 'bg-ebay-panel border-surface-border text-ebay-muted hover:text-ebay-ink'
                }`}
              >
                {lowDataMode ? <WifiOff className="h-3 w-3" /> : <Wifi className="h-3 w-3" />}
                <span>{lowDataMode ? 'Low-Data ON' : 'Low-Data'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Main eBay-Style Search Header */}
        <header className="sticky top-0 z-30 bg-white border-b border-surface-border">
          <div className="w-full max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center gap-3 sm:gap-4">
            {/* Sidebar Drawer Toggle */}
            <button
              type="button"
              aria-label="Toggle categorized navigation menu"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-surface-border px-3 py-2 text-xs font-semibold text-ebay-ink hover:bg-ebay-panel shrink-0"
            >
              {sidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              <span className="hidden sm:inline">Menu</span>
            </button>

            {/* Zambian-Color Brand Logo (Live from Site Config) */}
            <Link href="/" className="shrink-0" aria-label={`${siteConfig.brandName} Home`}>
              <ZamBidLogo
                size="md"
                brandPrimary={siteConfig.brandPrimaryWord}
                brandAccent={siteConfig.brandAccentWord}
                tagline={siteConfig.tagline}
                primaryColor={siteConfig.primaryColorHex}
                accentColor={siteConfig.accentColorHex}
                highlightColor={siteConfig.highlightColorHex}
              />
            </Link>

            {/* eBay-Style "Shop by category" Dropdown */}
            <div className="relative hidden lg:block shrink-0">
              <button
                type="button"
                onClick={() => setActiveDropdown((d) => (d === 'categories' ? null : 'categories'))}
                className="inline-flex items-center gap-1 text-xs font-semibold text-ebay-muted hover:text-ebay-ink leading-tight text-left px-1"
              >
                <span>
                  Shop by
                  <br />
                  category
                </span>
                <ChevronDown className="h-4 w-4" />
              </button>
              {activeDropdown === 'categories' && (
                <div className="absolute left-0 mt-3 w-[480px] rounded-2xl bg-white border border-surface-border shadow-2xl p-4 grid grid-cols-2 gap-2 z-50">
                  {SHOP_CATEGORIES.map((c) => (
                    <Link
                      key={c.slug}
                      href={`/browse?category=${c.slug}`}
                      onClick={() => setActiveDropdown(null)}
                      className="rounded-xl p-2.5 hover:bg-ebay-panel transition"
                    >
                      <p className="text-xs font-bold text-ebay-ink">{c.label}</p>
                      <p className="text-[11px] text-ebay-muted">{c.desc}</p>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Full-Width eBay-Style Search Box + Advanced Link */}
            <form onSubmit={handleHeaderSearch} className="flex-1 flex items-center gap-2 min-w-0">
              <div className="flex-1 flex items-center rounded-full border-2 border-ebay-ink bg-white overflow-hidden focus-within:border-[#198A00] transition">
                <Search className="h-4 w-4 text-ebay-muted ml-4 shrink-0" />
                <input
                  type="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search for anything in Solwezi, Manyama & Kalumbila..."
                  className="w-full px-3 py-2 text-sm text-ebay-ink placeholder:text-ebay-muted focus:outline-none bg-transparent"
                />
                <div className="hidden md:block h-6 w-px bg-surface-border" />
                <select
                  aria-label="Search category"
                  value={searchCategory}
                  onChange={(e) => setSearchCategory(e.target.value)}
                  className="hidden md:block px-3 py-2 text-xs font-medium text-ebay-ink bg-transparent focus:outline-none cursor-pointer"
                >
                  <option value="">All Categories</option>
                  {SHOP_CATEGORIES.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="rounded-full bg-gradient-to-r from-[#198A00] via-[#157A00] to-[#0D5E00] hover:from-[#157500] hover:to-[#0A4A00] text-white font-semibold text-sm px-5 sm:px-7 py-2.5 shadow-sm transition shrink-0"
              >
                Search
              </button>
              <Link
                href="/browse"
                className="hidden xl:inline text-xs text-ebay-muted hover:text-ebay-ink hover:underline shrink-0 pl-1"
              >
                Advanced
              </Link>
            </form>
          </div>

          {/* Horizontal eBay Category Bar */}
          <nav
            aria-label="Category shortcuts"
            className="w-full max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 border-t border-surface-border overflow-x-auto"
          >
            <ul className="flex items-center gap-1 py-2 text-xs font-medium whitespace-nowrap">
              <li>
                <button
                  type="button"
                  onClick={() => setActiveDropdown((d) => (d === 'watchlist' ? null : 'watchlist'))}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-ebay-ink hover:bg-ebay-panel hover:text-[#198A00] transition"
                >
                  <Heart className="h-3.5 w-3.5 text-[#DE2010]" />
                  <span>Saved</span>
                </button>
              </li>
              {QUICK_CATEGORIES.map((cat) => {
                const isActive = pathname === cat.href;
                return (
                  <li key={cat.href + cat.label}>
                    <Link
                      href={cat.href}
                      className={`inline-block rounded-full px-3 py-1.5 transition ${
                        isActive
                          ? 'bg-gradient-to-r from-[#198A00] to-[#0F6B00] text-white font-semibold shadow-sm'
                          : 'text-ebay-ink hover:bg-ebay-panel hover:text-[#198A00]'
                      }`}
                    >
                      {cat.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </header>

        {/* Persistent eBay-Style Left Sidebar on Desktop + Full-Width Marketplace Workspace */}
        <div className="flex-1 w-full max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 flex gap-6 relative">
          {/* Desktop Persistent Left Sidebar (eBay UK style) */}
          <aside
            aria-label="Category and marketplace navigation"
            className="hidden lg:block w-56 xl:w-60 shrink-0 py-6 border-r border-surface-border pr-5"
          >
            <nav className="space-y-4 sticky top-32">
              {NAV_GROUPS.map((group) => {
                const isOpen = openGroups[group.id] ?? true;
                return (
                  <div key={group.id} className="border-b border-surface-border pb-3.5 last:border-b-0">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.id)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center justify-between text-xs font-bold text-ebay-ink py-1 hover:text-[#198A00]"
                    >
                      <span>{group.label}</span>
                      {isOpen ? <ChevronDown className="h-3.5 w-3.5 text-ebay-muted" /> : <ChevronRight className="h-3.5 w-3.5 text-ebay-muted" />}
                    </button>
                    {isOpen && (
                      <ul className="mt-1.5 space-y-0.5">
                        {group.items.map((item) => {
                          const active = pathname === item.href;
                          return (
                            <li key={item.href + item.label}>
                              <Link
                                href={item.href}
                                className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                                  active
                                    ? 'bg-trust-50 text-[#198A00] font-bold'
                                    : 'text-ebay-muted hover:text-ebay-ink hover:bg-ebay-panel'
                                }`}
                              >
                                <span className="truncate">{item.label}</span>
                                {item.badge && (
                                  <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded-full bg-gradient-to-r from-[#DE2010] to-[#EF7D00] text-white shrink-0">
                                    {item.badge}
                                  </span>
                                )}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </nav>
          </aside>

          {/* Mobile Slide-Over Sidebar Drawer */}
          {sidebarOpen && (
            <>
              <div
                onClick={() => setSidebarOpen(false)}
                className="fixed inset-0 bg-black/25 z-40"
                aria-hidden="true"
              />
              <aside
                aria-label="Categorized navigation"
                className="fixed inset-y-0 left-0 z-50 w-72 bg-white border-r border-surface-border shadow-2xl p-5 overflow-y-auto"
              >
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-surface-border">
                  <ZamBidLogo size="sm" />
                  <button
                    type="button"
                    aria-label="Close navigation menu"
                    onClick={() => setSidebarOpen(false)}
                    className="p-1.5 rounded-full hover:bg-ebay-panel"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <nav className="space-y-4">
                  {NAV_GROUPS.map((group) => {
                    const isOpen = openGroups[group.id] ?? true;
                    return (
                      <div key={group.id} className="border-b border-surface-border pb-3 last:border-b-0">
                        <button
                          type="button"
                          onClick={() => toggleGroup(group.id)}
                          aria-expanded={isOpen}
                          className="w-full flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ebay-muted py-1.5 hover:text-ebay-ink"
                        >
                          <span>{group.label}</span>
                          {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </button>
                        {isOpen && (
                          <ul className="mt-1 space-y-1">
                            {group.items.map((item) => {
                              const active = pathname === item.href;
                              return (
                                <li key={item.href}>
                                  <Link
                                    href={item.href}
                                    onClick={() => setSidebarOpen(false)}
                                    className={`flex items-center justify-between gap-2 rounded-full px-3 py-2 text-sm font-medium transition ${
                                      active
                                        ? 'bg-trust-50 text-[#198A00] font-semibold'
                                        : 'text-ebay-ink hover:bg-ebay-panel'
                                    }`}
                                  >
                                    <span className="flex items-center gap-2.5">
                                      {item.icon}
                                      <span>{item.label}</span>
                                    </span>
                                    {item.badge && (
                                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-gradient-to-r from-[#DE2010] to-[#EF7D00] text-white">
                                        {item.badge}
                                      </span>
                                    )}
                                  </Link>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </nav>
              </aside>
            </>
          )}

          {/* Slide-Over Shopping Cart Drawer */}
          {cartOpen && (
            <>
              <div
                onClick={() => setCartOpen(false)}
                className="fixed inset-0 bg-black/25 z-40"
                aria-hidden="true"
              />
              <aside
                aria-label="Shopping cart"
                className="fixed inset-y-0 right-0 z-50 w-full max-w-sm bg-white border-l border-surface-border shadow-2xl p-5 flex flex-col justify-between"
              >
                <div className="space-y-4 overflow-y-auto">
                  <div className="flex items-center justify-between pb-3 border-b border-surface-border">
                    <h2 className="font-bold text-base text-ebay-ink flex items-center gap-2">
                      <ShoppingCart className="h-4 w-4 text-[#198A00]" />
                      <span>Shopping Cart ({cartCount})</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => setCartOpen(false)}
                      className="p-1.5 rounded-full hover:bg-ebay-panel"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {cart.length === 0 ? (
                    <div className="py-12 text-center space-y-2">
                      <p className="text-sm font-semibold text-ebay-ink">Your cart is empty</p>
                      <p className="text-xs text-ebay-muted">Add verified local items from any listing page.</p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-surface-border">
                      {cart.map((item) => (
                        <li key={item.id} className="py-3 flex gap-3 items-start">
                          <div className="h-14 w-16 rounded-lg bg-ebay-panel overflow-hidden shrink-0 border border-surface-border">
                            {item.imageUrl ? (
                              <img src={item.imageUrl} alt={item.title} className="h-full w-full object-cover" />
                            ) : null}
                          </div>
                          <div className="flex-1 min-w-0">
                            <Link
                              href={`/listings/${item.slug}`}
                              onClick={() => setCartOpen(false)}
                              className="text-xs font-semibold text-ebay-ink hover:underline line-clamp-2"
                            >
                              {item.title}
                            </Link>
                            <p className="text-xs font-bold text-[#198A00] mt-1">
                              {formatZmwClient(item.priceNgwee)} × {item.quantity}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.id)}
                            aria-label="Remove item"
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {cart.length > 0 && (
                  <div className="pt-4 border-t border-surface-border space-y-3">
                    <div className="flex items-center justify-between text-sm font-bold text-ebay-ink">
                      <span>Subtotal</span>
                      <span>{formatZmwClient(cartSubtotalNgwee)}</span>
                    </div>
                    <Link
                      href="/checkout"
                      onClick={() => setCartOpen(false)}
                      className="w-full inline-flex items-center justify-center rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] py-3 text-sm font-bold text-white hover:from-[#157500] hover:to-[#0A4A00]"
                    >
                      Proceed to Checkout
                    </Link>
                  </div>
                )}
              </aside>
            </>
          )}

          <main className="flex-1 min-w-0 py-6" onClick={() => setActiveDropdown(null)}>
            {children}
          </main>
        </div>

        {/* Classic Clean eBay-Style Footer */}
        <footer className="bg-ebay-panel border-t border-surface-border mt-12">
          <div className="w-full max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 py-8 text-xs text-ebay-muted space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
              <div className="space-y-2">
                <p className="font-bold text-ebay-ink">Buy</p>
                <ul className="space-y-1.5">
                  <li><Link href="/browse" className="hover:underline">Browse Catalogue</Link></li>
                  <li><Link href="/browse?inspectionEligible=true" className="hover:underline">Inspectable Items</Link></li>
                  <li><Link href="/trust" className="hover:underline">SecureTrade Guarantee</Link></li>
                </ul>
              </div>
              <div className="space-y-2">
                <p className="font-bold text-ebay-ink">Sell</p>
                <ul className="space-y-1.5">
                  <li><Link href="/seller/listings" className="hover:underline">Seller Listing Studio</Link></li>
                  <li><Link href="/account/verification" className="hover:underline">Seller Verification</Link></li>
                </ul>
              </div>
              <div className="space-y-2">
                <p className="font-bold text-ebay-ink">Trust &amp; Governance</p>
                <ul className="space-y-1.5">
                  <li><Link href="/admin/users" className="hover:underline">User Management</Link></li>
                  <li><Link href="/ops/kyc" className="hover:underline">Operations Console</Link></li>
                </ul>
              </div>
              <div className="space-y-2">
                <ZamBidLogo
                  size="sm"
                  showTagline
                  brandPrimary={siteConfig.brandPrimaryWord}
                  brandAccent={siteConfig.brandAccentWord}
                  tagline={siteConfig.tagline}
                  primaryColor={siteConfig.primaryColorHex}
                  accentColor={siteConfig.accentColorHex}
                  highlightColor={siteConfig.highlightColorHex}
                />
                <p className="leading-relaxed">
                  Lamton Investments Limited · {siteConfig.collectionDeskName}. Support: {siteConfig.supportPhone} ·{' '}
                  {siteConfig.supportEmail}
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-surface-border text-[11px] text-ebay-muted leading-relaxed">
              {siteConfig.complianceNotice}
            </div>
            <div className="pt-3 border-t border-surface-border flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span>Copyright © 2026 {siteConfig.brandName} Marketplace. All rights reserved.</span>
              <span>Display Timezone: Africa/Lusaka (CAT)</span>
            </div>
          </div>
        </footer>

        {/* Native-Style iOS & Android Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile bottom navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-surface-border pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_12px_rgba(0,0,0,0.06)]"
        >
          <ul className="grid grid-cols-5 h-16">
            {[
              { href: '/', label: 'Home', icon: <Home className="h-5 w-5" /> },
              { href: '/browse', label: 'Browse', icon: <Search className="h-5 w-5" /> },
              { href: '/real-estate', label: 'Property', icon: <Building2 className="h-5 w-5" /> },
              { href: '/seller/listings', label: 'Sell', icon: <Store className="h-5 w-5" /> },
              { href: '/account/verification', label: 'Account', icon: <UserCheck className="h-5 w-5" /> },
            ].map((tab) => {
              const active = pathname === tab.href;
              return (
                <li key={tab.href} className="flex">
                  <Link
                    href={tab.href}
                    className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition min-h-[44px] ${
                      active ? 'text-[#198A00]' : 'text-ebay-muted hover:text-ebay-ink'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {/* Floating AI Shopping, Real Estate & Trades Concierge */}
        <AiChatWidget />
        {/* Self-Hosted Mobile OTA Update Prompt (Android APK / iOS) */}
        <MobileOtaUpdater />
      </div>
    </LowDataContext.Provider>
  );
}
