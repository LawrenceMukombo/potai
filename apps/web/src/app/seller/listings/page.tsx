'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  Gavel,
  Handshake,
  Image as ImageIcon,
  MapPin,
  Plus,
  Search,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';
import { formatCondition, formatListingStatus, formatSellingFormat } from '@/lib/labels';

interface MediaItem {
  url: string;
  altText?: string;
}

interface MyListing {
  id: string;
  slug: string;
  title: string;
  description: string;
  condition: 'new' | 'like_new' | 'used_good' | 'used_fair' | 'for_parts';
  listingType?: 'fixed_price' | 'offer_enabled' | 'auction_bid';
  status: 'draft' | 'submitted' | 'active' | 'out_of_stock' | 'removed';
  priceNgwee: number;
  startingBidNgwee?: number | null;
  currentBidNgwee?: number | null;
  bidIncrementNgwee?: number;
  minOfferNgwee?: number | null;
  quantityAvailable: number;
  inspectionEligible: boolean;
  categorySlug: string;
  categoryName: string;
  districtCode: string;
  districtName: string;
  primaryImageUrl: string | null;
  media?: Array<{ id: string; url: string; altText: string }>;
}

const MAX_IMAGES = 6;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export default function SellerListingsPage() {
  const [items, setItems] = useState<MyListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categorySlug, setCategorySlug] = useState('electronics');
  const [districtCode, setDistrictCode] = useState('SOLWEZI');
  const [condition, setCondition] = useState<MyListing['condition']>('new');
  const [listingType, setListingType] = useState<'fixed_price' | 'offer_enabled' | 'auction_bid'>('fixed_price');
  const [priceZmw, setPriceZmw] = useState('1500');
  const [startingBidZmw, setStartingBidZmw] = useState('1000');
  const [bidIncrementZmw, setBidIncrementZmw] = useState('50');
  const [auctionDurationHours, setAuctionDurationHours] = useState('72');
  const [minOfferZmw, setMinOfferZmw] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [incomingOffers, setIncomingOffers] = useState<
    Array<{
      id: string;
      listingTitle: string;
      buyerName: string;
      offerAmountNgwee: number;
      listingPriceNgwee: number;
      quantity: number;
      status: string;
      buyerMessage: string | null;
    }>
  >([]);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [inspectionEligible, setInspectionEligible] = useState(true);
  const [status, setStatus] = useState<MyListing['status']>('active');
  const [saving, setSaving] = useState(false);
  const [inventorySearch, setInventorySearch] = useState('');
  const [editingSlug, setEditingSlug] = useState<string | null>(null);

  const loadListings = useCallback(async (search = '') => {
    setLoading(true);
    try {
      const qs = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
      const [listRes, offerRes] = await Promise.allSettled([
        apiFetch<{ items: MyListing[] }>(`/listings/mine${qs}`),
        apiFetch<{ offers: typeof incomingOffers }>('/listings/offers/incoming'),
      ]);
      if (listRes.status === 'fulfilled') {
        setItems(listRes.value.data.items);
        setUnauthenticated(false);
      } else {
        setUnauthenticated(true);
      }
      if (offerRes.status === 'fulfilled') {
        setIncomingOffers(offerRes.value.data.offers);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadListings();
  }, [loadListings]);

  // Support deep-link /seller/listings?edit=<listingId> from item detail page
  useEffect(() => {
    if (typeof window === 'undefined' || items.length === 0) return;
    const editParam = new URLSearchParams(window.location.search).get('edit');
    if (editParam && editingId !== editParam) {
      const match = items.find((it) => it.id === editParam);
      if (match) startEdit(match);
    }
  }, [items, editingId]);

  function resetForm() {
    setEditingId(null);
    setEditingSlug(null);
    setTitle('');
    setDescription('');
    setCategorySlug('electronics');
    setDistrictCode('SOLWEZI');
    setCondition('new');
    setListingType('fixed_price');
    setPriceZmw('1500');
    setStartingBidZmw('1000');
    setBidIncrementZmw('50');
    setAuctionDurationHours('72');
    setMinOfferZmw('');
    setQuantity('1');
    setMedia([]);
    setInspectionEligible(true);
    setStatus('active');
  }

  function startEdit(item: MyListing) {
    setEditingId(item.id);
    setEditingSlug(item.slug);
    setTitle(item.title);
    setDescription(item.description);
    setCategorySlug(item.categorySlug);
    setDistrictCode(item.districtCode);
    setCondition(item.condition);
    setListingType(item.listingType ?? 'fixed_price');
    setPriceZmw(String(Math.round(item.priceNgwee / 100)));
    setStartingBidZmw(item.startingBidNgwee ? String(Math.round(item.startingBidNgwee / 100)) : '1000');
    setBidIncrementZmw(item.bidIncrementNgwee ? String(Math.round(item.bidIncrementNgwee / 100)) : '50');
    setMinOfferZmw(item.minOfferNgwee ? String(Math.round(item.minOfferNgwee / 100)) : '');
    setQuantity(String(item.quantityAvailable));
    const existingMedia =
      item.media && item.media.length > 0
        ? item.media.map((m) => ({ url: m.url, altText: m.altText }))
        : item.primaryImageUrl
          ? [{ url: item.primaryImageUrl, altText: item.title }]
          : [];
    setMedia(existingMedia);
    setInspectionEligible(item.inspectionEligible);
    setStatus(item.status);
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setFeedback(null);

    const remainingSlots = MAX_IMAGES - media.length;
    if (remainingSlots <= 0) {
      setFeedback({ type: 'err', text: `Maximum ${MAX_IMAGES} images allowed per listing.` });
      return;
    }

    const selected = Array.from(fileList).slice(0, remainingSlots);
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];

    for (const file of selected) {
      if (!validTypes.includes(file.type)) {
        setFeedback({ type: 'err', text: `${file.name}: only JPEG, PNG, or WebP images are supported.` });
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        setFeedback({ type: 'err', text: `${file.name} is larger than 5 MB.` });
        return;
      }
    }

    setUploading(true);
    try {
      const encoded = await Promise.all(
        selected.map(async (file) => ({
          filename: file.name,
          mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
          dataBase64: await readFileAsBase64(file),
        }))
      );

      const res = await apiFetch<{ files: Array<{ url: string; filename: string }> }>(
        '/uploads/listing-images',
        {
          method: 'POST',
          body: JSON.stringify({ files: encoded }),
        }
      );

      setMedia((prev) => [
        ...prev,
        ...res.data.files.map((f) => ({ url: f.url, altText: title || f.filename })),
      ]);
      setFeedback({ type: 'ok', text: `Uploaded ${res.data.files.length} image(s) with preview ready.` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Image upload failed.' });
    } finally {
      setUploading(false);
    }
  }

  function removeMediaAt(index: number) {
    setMedia((prev) => prev.filter((_, idx) => idx !== index));
  }

  function setCoverMediaAt(index: number) {
    setMedia((prev) => {
      const target = prev[index];
      if (!target) return prev;
      return [target, ...prev.filter((_, idx) => idx !== index)];
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    const priceNgwee = Math.round(Number(priceZmw) * 100);
    const quantityAvailable = Math.max(0, Math.round(Number(quantity)));

    try {
      const mediaPayload = media.map((m) => ({ url: m.url, altText: m.altText || title }));
      const formatFields = {
        listingType,
        ...(listingType === 'auction_bid'
          ? {
              startingBidNgwee: Math.round(Number(startingBidZmw || priceZmw) * 100),
              bidIncrementNgwee: Math.max(100, Math.round(Number(bidIncrementZmw || '50') * 100)),
              auctionDurationHours: Number(auctionDurationHours || '72'),
            }
          : {}),
        ...(listingType === 'offer_enabled' && minOfferZmw
          ? { minOfferNgwee: Math.round(Number(minOfferZmw) * 100) }
          : {}),
      };

      if (editingId) {
        await apiFetch(`/listings/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title,
            description,
            categorySlug,
            districtCode,
            condition,
            priceNgwee,
            quantityAvailable,
            inspectionEligible,
            status,
            media: mediaPayload,
            ...formatFields,
          }),
        });
        setFeedback({ type: 'ok', text: 'Listing updated successfully.' });
      } else {
        await apiFetch('/listings', {
          method: 'POST',
          body: JSON.stringify({
            title,
            description,
            categorySlug,
            districtCode,
            condition,
            priceNgwee,
            quantityAvailable: Math.max(1, quantityAvailable),
            inspectionEligible,
            media: mediaPayload,
            ...formatFields,
          }),
        });
        setFeedback({ type: 'ok', text: 'New listing created and submitted.' });
      }
      resetForm();
      await loadListings();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to save listing.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(id: string) {
    setFeedback(null);
    try {
      await apiFetch(`/listings/${id}`, { method: 'DELETE' });
      setFeedback({ type: 'ok', text: 'Listing archived and removed from public catalogue.' });
      await loadListings();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to archive listing.' });
    }
  }

  if (loading) return <p className="text-sm text-slate-500">Loading Seller Listing Studio...</p>;

  if (unauthenticated) {
    return (
      <div className="max-w-lg rounded-2xl bg-white border border-surface-border p-6 space-y-4">
        <h1 className="text-xl font-bold text-navy-900">Sign in to Manage Listings</h1>
        <p className="text-sm text-slate-600">
          Verified sellers can create, update, upload multiple product photos, and manage inventory in real time.
        </p>
        <Link href="/login" className="inline-flex rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] px-5 py-2.5 text-sm font-bold text-white">
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">Seller Listing Studio</h1>
          <p className="text-sm text-slate-600">Create, edit, upload product galleries, and manage your Potai listings.</p>
        </div>
        {editingId && (
          <button
            type="button"
            onClick={resetForm}
            className="rounded-full border border-surface-border bg-white px-4 py-1.5 text-xs font-semibold hover:bg-surface-warm"
          >
            Cancel Edit
          </button>
        )}
      </div>

      {feedback && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'bg-trust-50 border-trust-600 text-trust-700'
              : 'bg-red-50 border-red-300 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Create / Edit Form */}
      <form onSubmit={handleSubmit} className="rounded-2xl bg-white border border-surface-border p-6 space-y-5">
        <h2 className="font-bold text-navy-900 flex items-center gap-2">
          {editingId ? <Edit3 className="h-4 w-4 text-trust-600" /> : <Plus className="h-4 w-4 text-trust-600" />}
          <span>{editingId ? 'Update Listing' : 'Create New Listing'}</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-navy-800 mb-1">Listing Title</label>
            <input
              type="text"
              required
              minLength={5}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. HP EliteBook 840 G7 Core i5 16GB RAM"
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-navy-800 mb-1">Description</label>
            <textarea
              required
              minLength={20}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include specifications, included accessories, condition, and handover notes..."
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-navy-800 mb-1">Category</label>
            <select
              value={categorySlug}
              onChange={(e) => setCategorySlug(e.target.value)}
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm bg-white"
            >
              <option value="electronics">Electronics</option>
              <option value="home-living">Home &amp; Living</option>
              <option value="hardware-tools">Hardware &amp; Tools</option>
              <option value="solar-energy">Solar &amp; Energy</option>
              <option value="agriculture">Agriculture &amp; Farm Goods</option>
              <option value="education">Education &amp; Books</option>
              <option value="fashion">Fashion &amp; Apparel</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-navy-800 mb-1">District</label>
            <select
              value={districtCode}
              onChange={(e) => setDistrictCode(e.target.value)}
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm bg-white"
            >
              <option value="SOLWEZI">Solwezi</option>
              <option value="MANYAMA">Manyama</option>
              <option value="KALUMBILA">Kalumbila</option>
            </select>
          </div>

          {/* Selling Format Selector: Direct Sale vs Make an Offer vs Auction Bid */}
          <div className="md:col-span-2 space-y-2">
            <label className="block text-xs font-semibold text-navy-800">Selling Format</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  {
                    id: 'fixed_price',
                    title: 'Direct Sale (Buy It Now)',
                    desc: 'Fixed ZMW price for immediate purchase',
                    icon: <Tag className="h-4 w-4 text-[#198A00]" />,
                  },
                  {
                    id: 'offer_enabled',
                    title: 'Direct Sale + Make an Offer',
                    desc: 'Let buyers negotiate or buy instantly',
                    icon: <Handshake className="h-4 w-4 text-[#EF7D00]" />,
                  },
                  {
                    id: 'auction_bid',
                    title: 'Timed Auction (Place a Bid)',
                    desc: 'Competitive bidding with anti-sniping',
                    icon: <Gavel className="h-4 w-4 text-[#DE2010]" />,
                  },
                ] as const
              ).map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setListingType(fmt.id)}
                  className={`rounded-xl border-2 p-3 text-left transition ${
                    listingType === fmt.id
                      ? 'border-[#198A00] bg-trust-50'
                      : 'border-surface-border bg-white hover:bg-surface-warm'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-xs text-navy-900">
                    {fmt.icon}
                    <span>{fmt.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">{fmt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-navy-800 mb-1">
              {listingType === 'auction_bid' ? 'Buy It Now / Target Value (ZMW)' : 'Price (ZMW)'}
            </label>
            <input
              type="number"
              min={1}
              required
              value={priceZmw}
              onChange={(e) => setPriceZmw(e.target.value)}
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </div>

          {listingType === 'offer_enabled' && (
            <div>
              <label className="block text-xs font-semibold text-navy-800 mb-1">
                Minimum Acceptable Offer (ZMW, optional)
              </label>
              <input
                type="number"
                min={1}
                value={minOfferZmw}
                onChange={(e) => setMinOfferZmw(e.target.value)}
                placeholder="Leave blank to review all offers"
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
          )}

          {listingType === 'auction_bid' && (
            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-amber-50/70 border border-amber-200 p-3.5">
              <div>
                <label className="block text-xs font-semibold text-navy-800 mb-1">Starting Bid (ZMW)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={startingBidZmw}
                  onChange={(e) => setStartingBidZmw(e.target.value)}
                  className="w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-navy-800 mb-1">Min Bid Increment (ZMW)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={bidIncrementZmw}
                  onChange={(e) => setBidIncrementZmw(e.target.value)}
                  className="w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-navy-800 mb-1">Auction Duration</label>
                <select
                  value={auctionDurationHours}
                  onChange={(e) => setAuctionDurationHours(e.target.value)}
                  className="w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm"
                >
                  <option value="24">24 Hours</option>
                  <option value="48">48 Hours</option>
                  <option value="72">3 Days (72 Hours)</option>
                  <option value="168">7 Days</option>
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-navy-800 mb-1">Quantity</label>
              <input
                type="number"
                min={0}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-navy-800 mb-1">Condition</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as MyListing['condition'])}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm bg-white"
              >
                <option value="new">Brand New</option>
                <option value="like_new">Like New</option>
                <option value="used_good">Used â€” Good</option>
                <option value="used_fair">Used â€” Fair</option>
                <option value="for_parts">For Parts</option>
              </select>
            </div>
          </div>

          {/* Multi-Image Upload with Live Previews */}
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-navy-800 flex items-center gap-1.5">
                <ImageIcon className="h-4 w-4 text-trust-600" />
                <span>Product Photos ({media.length} / {MAX_IMAGES})</span>
              </label>
              <span className="text-[11px] text-slate-500">JPEG, PNG, or WebP Â· Max 5 MB each</span>
            </div>

            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleFilesSelected(e.dataTransfer.files);
              }}
              className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-surface-border bg-surface-warm hover:border-trust-600 hover:bg-trust-50/40 px-4 py-6 cursor-pointer transition text-center"
            >
              <Upload className="h-6 w-6 text-trust-600 mb-1.5" />
              <span className="text-sm font-semibold text-navy-900">
                {uploading ? 'Uploading photos...' : 'Click to select photos or drag & drop here'}
              </span>
              <span className="text-xs text-slate-500 mt-0.5">
                Upload multiple angles. The first photo is shown as the main cover image.
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                disabled={uploading || media.length >= MAX_IMAGES}
                onChange={(e) => {
                  void handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
                className="sr-only"
              />
            </label>

            {media.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                {media.map((img, idx) => (
                  <div
                    key={`${img.url}-${idx}`}
                    className="group relative rounded-xl overflow-hidden border border-surface-border bg-surface-warm aspect-square"
                  >
                    <img
                      src={img.url}
                      alt={img.altText || `Photo ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    {idx === 0 ? (
                      <span className="absolute top-1.5 left-1.5 rounded-full bg-[#198A00] text-white text-[10px] font-bold px-2 py-0.5">
                        Cover
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setCoverMediaAt(idx)}
                        title="Set as cover photo"
                        className="absolute top-1.5 left-1.5 rounded-full bg-white/90 text-navy-900 hover:bg-white text-[10px] font-semibold px-2 py-0.5 inline-flex items-center gap-0.5 shadow"
                      >
                        <Star className="h-2.5 w-2.5 text-[#EF7D00]" /> Cover
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeMediaAt(idx)}
                      aria-label={`Remove photo ${idx + 1}`}
                      className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/70 text-white hover:bg-red-600 flex items-center justify-center transition"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-navy-800 cursor-pointer">
              <input
                type="checkbox"
                checked={inspectionEligible}
                onChange={(e) => setInspectionEligible(e.target.checked)}
                className="accent-[#198A00]"
              />
              <span>Eligible for supervised SecureTrade inspection</span>
            </label>

            {editingId && (
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-navy-800">Status:</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as MyListing['status'])}
                  className="rounded-lg border border-surface-border px-3 py-1.5 text-xs font-semibold bg-white"
                >
                  <option value="active">Live in Catalogue</option>
                  <option value="submitted">Pending Review</option>
                  <option value="draft">Draft</option>
                  <option value="out_of_stock">Out of Stock</option>
                </select>
              </div>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || uploading}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] px-6 py-2.5 text-sm font-bold text-white hover:from-[#157500] hover:to-[#0A4A00] disabled:opacity-60 shadow-sm transition"
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>{saving ? 'Saving...' : editingId ? 'Save Changes' : 'Publish Listing'}</span>
        </button>
      </form>

      {/* Live Buyer Preview Panel (Shows real-time preview of the item being created or edited) */}
      <section className="rounded-3xl border border-[#198A00]/25 bg-gradient-to-br from-trust-50/40 via-white to-ebay-panel/40 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#198A00] flex items-center gap-1.5">
            <Eye className="h-4 w-4" /> Live Buyer Preview
          </p>
          {editingSlug && (
            <Link
              href={`/listings/${editingSlug}`}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#198A00] hover:underline"
            >
              Open Full Item Page <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center bg-white rounded-2xl border border-surface-border p-4">
          <div className="md:col-span-5 aspect-[4/3] rounded-2xl bg-ebay-panel overflow-hidden border border-surface-border flex items-center justify-center">
            {media[0]?.url ? (
              <img src={media[0].url} alt={title || 'Item preview'} className="w-full h-full object-cover" />
            ) : (
              <span className="text-xs text-ebay-muted flex flex-col items-center gap-1">
                <ImageIcon className="h-6 w-6" /> Upload photos to preview
              </span>
            )}
          </div>
          <div className="md:col-span-7 space-y-2">
            <div className="flex flex-wrap gap-1.5">
              <span className="rounded-full bg-[#198A00] text-white text-[10px] font-bold px-2.5 py-0.5">
                {formatSellingFormat(listingType)}
              </span>
              <span className="rounded-full bg-ebay-panel text-ebay-ink text-[10px] font-semibold px-2.5 py-0.5">
                {formatCondition(condition)}
              </span>
              <span className="rounded-full bg-ebay-panel text-ebay-ink text-[10px] font-semibold px-2.5 py-0.5">
                {formatListingStatus(status)}
              </span>
            </div>
            <h3 className="text-lg font-extrabold text-ebay-ink line-clamp-2">
              {title.trim() || 'Your listing headline will appear here'}
            </h3>
            <p className="text-2xl font-black text-[#198A00]">
              {formatZmwClient(Math.round(Number(priceZmw || 0) * 100))}
              {listingType === 'offer_enabled' && (
                <span className="text-xs font-semibold text-[#EF7D00] ml-2">or Best Offer</span>
              )}
            </p>
            <p className="text-xs text-ebay-muted line-clamp-2">
              {description.trim() || 'Item description, specs, and handover notes preview...'}
            </p>
            <p className="text-[11px] text-ebay-muted inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-[#EF7D00]" />
              {districtCode} · Qty {quantity || 1} · {media.length} photo(s) attached
            </p>
          </div>
        </div>
      </section>

      {/* Inventory Grid with Live Search */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-bold text-navy-900">Your Listings ({items.length})</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadListings(inventorySearch);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-ebay-muted absolute left-3 top-2.5" />
              <input
                value={inventorySearch}
                onChange={(e) => setInventorySearch(e.target.value)}
                placeholder="Search any listing to edit..."
                className="rounded-full border border-surface-border bg-white pl-8 pr-3 py-1.5 text-xs w-60"
              />
            </div>
            <button
              type="submit"
              className="rounded-full bg-[#198A00] text-white text-xs font-bold px-3.5 py-1.5"
            >
              Filter
            </button>
          </form>
        </div>
        {items.length === 0 ? (
          <div className="rounded-xl bg-white border border-surface-border p-6 text-sm text-slate-500">
            No listings match. Create your first item above or clear your search filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {items.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl bg-white border border-surface-border p-4 flex gap-4 items-start hover:border-[#198A00]/40 transition"
              >
                <Link
                  href={`/listings/${item.slug}`}
                  className="h-20 w-24 shrink-0 rounded-xl bg-surface-warm overflow-hidden border border-surface-border block"
                >
                  {item.primaryImageUrl ? (
                    <img src={item.primaryImageUrl} alt={item.title} className="h-full w-full object-cover" />
                  ) : null}
                </Link>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/listings/${item.slug}`}
                      className="font-bold text-sm text-navy-900 hover:text-[#198A00] hover:underline truncate"
                    >
                      {item.title}
                    </Link>
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-surface-warm text-navy-800 shrink-0">
                      {formatListingStatus(item.status)}
                    </span>
                  </div>
                  <p className="text-sm font-extrabold text-trust-700">{formatZmwClient(item.priceNgwee)}</p>
                  <p className="text-xs text-slate-500">
                    {formatSellingFormat(item.listingType ?? 'fixed_price')} · {item.categoryName} · {item.districtName} · Qty {item.quantityAvailable}
                    {item.media && item.media.length > 1 ? ` · ${item.media.length} photos` : ''}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#198A00]/40 text-[#198A00] bg-trust-50/60 px-2.5 py-1 text-xs font-bold hover:bg-trust-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </button>
                    <Link
                      href={`/listings/${item.slug}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-surface-border px-2.5 py-1 text-xs font-semibold hover:bg-surface-warm"
                    >
                      <Eye className="h-3.5 w-3.5" /> Preview
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleArchive(item.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 text-red-700 px-2.5 py-1 text-xs font-semibold hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Archive
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Incoming Make-an-Offer Negotiations */}
      {incomingOffers.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-bold text-navy-900 flex items-center gap-2">
            <Handshake className="h-5 w-5 text-[#EF7D00]" />
            <span>Incoming Buyer Offers ({incomingOffers.length})</span>
          </h2>
          <div className="space-y-2.5">
            {incomingOffers.map((off) => (
              <div
                key={off.id}
                className="rounded-2xl bg-white border border-surface-border p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-bold text-sm text-navy-900">{off.listingTitle}</p>
                  <p className="text-slate-600">
                    Buyer: <strong>{off.buyerName}</strong> Â· Offered{' '}
                    <strong className="text-[#198A00]">{formatZmwClient(off.offerAmountNgwee)}</strong> (Listed{' '}
                    {formatZmwClient(off.listingPriceNgwee)}) Â· Qty {off.quantity}
                  </p>
                  {off.buyerMessage && <p className="text-slate-500 italic">&ldquo;{off.buyerMessage}&rdquo;</p>}
                </div>
                <div className="flex items-center gap-2">
                  {off.status === 'pending' ? (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          setFeedback(null);
                          try {
                            const res = await apiFetch(`/listings/offers/${off.id}/respond`, {
                              method: 'POST',
                              body: JSON.stringify({ action: 'accept' }),
                            });
                            setFeedback({ type: 'ok', text: res.message });
                            await loadListings();
                          } catch (err) {
                            setFeedback({
                              type: 'err',
                              text: err instanceof Error ? err.message : 'Failed to accept offer.',
                            });
                          }
                        }}
                        className="rounded-full bg-[#198A00] text-white px-4 py-1.5 font-bold hover:bg-[#126B00]"
                      >
                        Accept Offer
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setFeedback(null);
                          try {
                            const res = await apiFetch(`/listings/offers/${off.id}/respond`, {
                              method: 'POST',
                              body: JSON.stringify({ action: 'decline' }),
                            });
                            setFeedback({ type: 'ok', text: res.message });
                            await loadListings();
                          } catch (err) {
                            setFeedback({
                              type: 'err',
                              text: err instanceof Error ? err.message : 'Failed to decline offer.',
                            });
                          }
                        }}
                        className="rounded-full border border-red-200 text-red-700 px-3.5 py-1.5 font-semibold hover:bg-red-50"
                      >
                        Decline
                      </button>
                    </>
                  ) : (
                    <span className="rounded-full bg-surface-warm px-3 py-1 font-semibold capitalize">
                      {off.status}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
