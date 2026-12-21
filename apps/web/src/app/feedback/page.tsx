'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  MessageSquareHeart,
  Send,
  Smartphone,
  Sparkles,
  Star,
  ThumbsUp,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface FeedbackSummary {
  totalReviews: number;
  averageOverallRating: number;
  averageEaseOfUse: number;
  averageSpeed: number;
  averageDesign: number;
  averageNps: number;
  recentReviews: Array<{
    id: string;
    testerName: string;
    deviceType: string;
    overallRating: number;
    expectationsMet: string;
    favoriteFeature: string;
    mostWantedFeature: string;
    additionalComments: string;
    appVersion: string;
    createdAt: string;
  }>;
}

const DEVICE_LABELS: Record<string, string> = {
  android_apk: 'Android APK App',
  ios_mobile: 'iOS / iPhone',
  mobile_web: 'Mobile Browser',
  desktop_web: 'Desktop / Laptop',
};

const EXPECTATION_LABELS: Record<string, string> = {
  exceeded: 'Exceeded my expectations',
  fully_met: 'Fully met what I expected',
  mostly_met: 'Mostly met — needs minor polish',
  needs_work: 'Needs significant improvement',
};

function StarPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-bold text-ebay-ink">{label}</span>
        <span className="font-semibold text-[#198A00]">{value} / 5</span>
      </div>
      <div className="flex items-center gap-1.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            aria-label={`${label}: ${star} out of 5 stars`}
            className="p-1.5 rounded-xl hover:bg-amber-50 transition"
          >
            <Star
              className={`h-6 w-6 transition ${
                star <= value ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
              }`}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

export default function TesterFeedbackPage() {
  const [summary, setSummary] = useState<FeedbackSummary | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [testerName, setTesterName] = useState('');
  const [testerContact, setTesterContact] = useState('');
  const [deviceType, setDeviceType] = useState<'android_apk' | 'ios_mobile' | 'mobile_web' | 'desktop_web'>('android_apk');
  const [overallRating, setOverallRating] = useState(5);
  const [easeOfUseRating, setEaseOfUseRating] = useState(5);
  const [speedRating, setSpeedRating] = useState(4);
  const [designRating, setDesignRating] = useState(5);
  const [npsScore, setNpsScore] = useState(9);
  const [expectationsMet, setExpectationsMet] = useState<'exceeded' | 'fully_met' | 'mostly_met' | 'needs_work'>('fully_met');
  const [favoriteFeature, setFavoriteFeature] = useState('');
  const [mostWantedFeature, setMostWantedFeature] = useState('');
  const [issuesEncountered, setIssuesEncountered] = useState('');
  const [additionalComments, setAdditionalComments] = useState('');

  const loadSummary = useCallback(async () => {
    try {
      const res = await apiFetch<FeedbackSummary>('/feedback/summary');
      setSummary(res.data);
    } catch {
      // ignore initial load error
    }
  }, []);

  useEffect(() => {
    void loadSummary();
    if (typeof window !== 'undefined') {
      if (/PotaiAndroid/i.test(navigator.userAgent)) setDeviceType('android_apk');
      else if (/iPhone|iPad/i.test(navigator.userAgent)) setDeviceType('ios_mobile');
      else if (/Android|Mobile/i.test(navigator.userAgent)) setDeviceType('mobile_web');
      else setDeviceType('desktop_web');
    }
  }, [loadSummary]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/feedback', {
        method: 'POST',
        body: JSON.stringify({
          testerName: testerName.trim(),
          testerContact: testerContact.trim() || null,
          deviceType,
          overallRating,
          easeOfUseRating,
          speedRating,
          designRating,
          npsScore,
          expectationsMet,
          favoriteFeature: favoriteFeature.trim(),
          mostWantedFeature: mostWantedFeature.trim(),
          issuesEncountered: issuesEncountered.trim(),
          additionalComments: additionalComments.trim(),
          appVersion: '1.0.0',
        }),
      });
      setSubmitted(true);
      setFavoriteFeature('');
      setMostWantedFeature('');
      setIssuesEncountered('');
      setAdditionalComments('');
      await loadSummary();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit feedback right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
      {/* Hero Banner */}
      <section className="rounded-3xl bg-gradient-to-r from-[#198A00] via-[#0F6B00] to-[#EF7D00] p-6 sm:p-8 text-white shadow-sm">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold mb-3">
          <MessageSquareHeart className="h-4 w-4" />
          Potai Beta &amp; Pilot Tester Feedback
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          Help Us Make Potai Zambia&apos;s Best Marketplace
        </h1>
        <p className="text-sm text-white/90 mt-2 max-w-2xl leading-relaxed">
          Thank you for testing Potai on Android, iOS, or Web! Rate your experience and tell us what you loved, what
          needs fixing, and which features you expect next.
        </p>

        {summary && summary.totalReviews > 0 && (
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-3">
              <p className="text-[11px] text-white/80">Overall Rating</p>
              <p className="text-xl font-extrabold">★ {summary.averageOverallRating.toFixed(1)} / 5</p>
            </div>
            <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-3">
              <p className="text-[11px] text-white/80">Ease of Use</p>
              <p className="text-xl font-extrabold">{summary.averageEaseOfUse.toFixed(1)} / 5</p>
            </div>
            <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-3">
              <p className="text-[11px] text-white/80">Recommend Score</p>
              <p className="text-xl font-extrabold">{summary.averageNps.toFixed(1)} / 10</p>
            </div>
            <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-3">
              <p className="text-[11px] text-white/80">Tester Reviews</p>
              <p className="text-xl font-extrabold">{summary.totalReviews}</p>
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Feedback Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-2 rounded-3xl border border-surface-border bg-white p-6 space-y-6 shadow-sm"
        >
          <div className="border-b border-surface-border pb-3">
            <h2 className="text-lg font-extrabold text-ebay-ink">Share Your Review &amp; Suggestions</h2>
            <p className="text-xs text-ebay-muted mt-0.5">
              Takes less than 60 seconds — every response goes straight to the Potai product team.
            </p>
          </div>

          {error && (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          {submitted && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3 text-emerald-900">
              <CheckCircle2 className="h-5 w-5 text-[#198A00] shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-extrabold text-sm">Thank you for your feedback!</p>
                <p>Your rating and suggestions have been saved and will guide our next OTA update.</p>
              </div>
            </div>
          )}

          {/* Tester Details */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="space-y-1 text-xs">
              <span className="font-bold text-ebay-ink">Your Name *</span>
              <input
                type="text"
                required
                value={testerName}
                onChange={(e) => setTesterName(e.target.value)}
                placeholder="e.g. Chanda M."
                className="w-full rounded-xl border border-surface-border px-3.5 py-2.5 text-sm text-ebay-ink"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-ebay-ink">Phone or Email (Optional, Private)</span>
              <input
                type="text"
                value={testerContact}
                onChange={(e) => setTesterContact(e.target.value)}
                placeholder="For follow-up on bugs"
                className="w-full rounded-xl border border-surface-border px-3.5 py-2.5 text-sm text-ebay-ink"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-bold text-ebay-ink">Device You Tested On</span>
              <select
                value={deviceType}
                onChange={(e) => setDeviceType(e.target.value as typeof deviceType)}
                className="w-full rounded-xl border border-surface-border px-3.5 py-2.5 text-sm text-ebay-ink bg-white"
              >
                <option value="android_apk">Android APK App</option>
                <option value="ios_mobile">iOS / iPhone</option>
                <option value="mobile_web">Mobile Web Browser</option>
                <option value="desktop_web">Desktop / Laptop</option>
              </select>
            </label>
          </div>

          {/* 4-Dimension Star Ratings */}
          <div className="rounded-2xl bg-ebay-panel/70 border border-surface-border p-4 grid grid-cols-1 sm:grid-cols-2 gap-5">
            <StarPicker label="1. Overall Experience" value={overallRating} onChange={setOverallRating} />
            <StarPicker label="2. Ease of Navigation & Search" value={easeOfUseRating} onChange={setEaseOfUseRating} />
            <StarPicker label="3. App Speed & Responsiveness" value={speedRating} onChange={setSpeedRating} />
            <StarPicker label="4. Look, Feel & Product Photos" value={designRating} onChange={setDesignRating} />
          </div>

          {/* Expectations & Recommendation (NPS) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 text-xs">
              <span className="font-bold text-ebay-ink">5. Did Potai meet what you expect from a Zambian marketplace?</span>
              <select
                value={expectationsMet}
                onChange={(e) => setExpectationsMet(e.target.value as typeof expectationsMet)}
                className="w-full rounded-xl border border-surface-border px-3.5 py-2.5 text-sm text-ebay-ink bg-white"
              >
                <option value="exceeded">Exceeded my expectations</option>
                <option value="fully_met">Fully met what I expected</option>
                <option value="mostly_met">Mostly met — needs minor polish</option>
                <option value="needs_work">Needs significant improvement</option>
              </select>
            </label>

            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-ebay-ink">6. How likely are you to recommend Potai? (0–10)</span>
                <span className="font-extrabold text-[#198A00]">{npsScore} / 10</span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                value={npsScore}
                onChange={(e) => setNpsScore(Number(e.target.value))}
                className="w-full accent-[#198A00]"
              />
              <div className="flex justify-between text-[10px] text-ebay-muted">
                <span>0 (Not likely)</span>
                <span>10 (Definitely!)</span>
              </div>
            </div>
          </div>

          {/* Open Product Discovery Questions */}
          <div className="space-y-4">
            <label className="block space-y-1 text-xs">
              <span className="font-bold text-ebay-ink">
                7. Which feature did you like most? (e.g. Real Estate, AI Search, Services, Auctions, Seller Studio)
              </span>
              <input
                type="text"
                value={favoriteFeature}
                onChange={(e) => setFavoriteFeature(e.target.value)}
                placeholder="Tell us what stood out to you..."
                className="w-full rounded-xl border border-surface-border px-3.5 py-2.5 text-sm text-ebay-ink"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-ebay-ink">
                8. What feature or category do you wish Potai had next? (e.g. Mobile Money checkout, Car sales, Delivery tracking)
              </span>
              <input
                type="text"
                value={mostWantedFeature}
                onChange={(e) => setMostWantedFeature(e.target.value)}
                placeholder="What are you expecting to see next on Potai?"
                className="w-full rounded-xl border border-surface-border px-3.5 py-2.5 text-sm text-ebay-ink"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-ebay-ink">
                9. Did you spot any bugs, broken photos, or confusing screens?
              </span>
              <textarea
                rows={3}
                value={issuesEncountered}
                onChange={(e) => setIssuesEncountered(e.target.value)}
                placeholder="Mention the page, button, or category if anything did not work smoothly..."
                className="w-full rounded-xl border border-surface-border px-3.5 py-2.5 text-sm text-ebay-ink"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-bold text-ebay-ink">10. Any other comments or advice for the Potai team?</span>
              <textarea
                rows={3}
                value={additionalComments}
                onChange={(e) => setAdditionalComments(e.target.value)}
                placeholder="Share any extra thoughts..."
                className="w-full rounded-xl border border-surface-border px-3.5 py-2.5 text-sm text-ebay-ink"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#198A00] to-[#0F6B00] hover:from-[#147000] hover:to-[#0A4D00] text-white font-bold text-sm px-8 py-3 shadow-sm disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            {submitting ? 'Submitting Review...' : 'Submit Feedback & Rating'}
          </button>
        </form>

        {/* Recent Community Tester Reviews Sidebar */}
        <aside className="space-y-4">
          <div className="rounded-3xl border border-surface-border bg-white p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-surface-border pb-3">
              <Sparkles className="h-4 w-4 text-[#EF7D00]" />
              <h2 className="text-sm font-extrabold text-ebay-ink">Recent Tester Reviews</h2>
            </div>

            {!summary || summary.recentReviews.length === 0 ? (
              <div className="text-center py-6 space-y-2">
                <ThumbsUp className="h-8 w-8 text-[#198A00]/40 mx-auto" />
                <p className="text-xs font-semibold text-ebay-ink">Be the first tester to leave a review!</p>
                <p className="text-[11px] text-ebay-muted">
                  Your feedback directly shapes Potai&apos;s next Over-The-Air update.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {summary.recentReviews.map((rev) => (
                  <li key={rev.id} className="rounded-2xl bg-ebay-panel/60 border border-surface-border p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-ebay-ink">{rev.testerName}</span>
                      <span className="text-xs font-bold text-amber-500">
                        {'★'.repeat(rev.overallRating)}
                        {'☆'.repeat(5 - rev.overallRating)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-ebay-muted">
                      <span className="inline-flex items-center gap-1">
                        <Smartphone className="h-3 w-3" />
                        {DEVICE_LABELS[rev.deviceType] ?? rev.deviceType}
                      </span>
                      <span>·</span>
                      <span>{EXPECTATION_LABELS[rev.expectationsMet] ?? rev.expectationsMet}</span>
                    </div>
                    {rev.favoriteFeature && (
                      <p className="text-[11px] text-ebay-ink">
                        <strong className="text-[#198A00]">Loved:</strong> {rev.favoriteFeature}
                      </p>
                    )}
                    {rev.mostWantedFeature && (
                      <p className="text-[11px] text-ebay-ink">
                        <strong className="text-[#EF7D00]">Wants next:</strong> {rev.mostWantedFeature}
                      </p>
                    )}
                    {rev.additionalComments && (
                      <p className="text-[11px] text-ebay-muted italic">&ldquo;{rev.additionalComments}&rdquo;</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
