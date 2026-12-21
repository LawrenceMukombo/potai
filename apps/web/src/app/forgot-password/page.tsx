'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, KeyRound, ShieldCheck } from 'lucide-react';
import { apiFetch } from '@/lib/api';

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [identifier, setIdentifier] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [devCodePreview, setDevCodePreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{ devResetCodePreview?: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ identifier }),
      });
      setDevCodePreview(res.data.devResetCodePreview ?? null);
      setStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request password reset.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCompleteReset(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ identifier, code, newPassword }),
      });
      setStep('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-md mx-auto space-y-6">
      <Link href="/login" className="inline-flex items-center gap-1.5 text-xs font-semibold text-ebay-blue hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
      </Link>

      <div>
        <h1 className="text-2xl font-extrabold text-ebay-ink">Reset Your Password</h1>
        <p className="text-sm text-ebay-muted mt-1">
          Verify your identity with a time-limited 6-digit code. All existing sessions will be signed out for your protection.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-800">
          {error}
        </div>
      )}

      {step === 'request' && (
        <form onSubmit={handleRequestReset} className="rounded-2xl bg-white border border-surface-border p-6 space-y-4">
          <div>
            <label htmlFor="reset-identifier" className="block text-xs font-semibold text-ebay-ink mb-1">
              Registered Mobile Number or Email
            </label>
            <input
              id="reset-identifier"
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="+260 97 123 4567 or you@example.com"
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] py-3 text-sm font-bold text-white hover:from-[#157500] hover:to-[#0A4A00] disabled:opacity-60 transition"
          >
            <KeyRound className="h-4 w-4" />
            <span>{submitting ? 'Sending code...' : 'Send 6-Digit Reset Code'}</span>
          </button>
        </form>
      )}

      {step === 'reset' && (
        <form onSubmit={handleCompleteReset} className="rounded-2xl bg-white border border-surface-border p-6 space-y-4">
          <div className="rounded-xl bg-trust-50 border border-trust-100 p-3 text-xs text-trust-700 flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              If an account matches <strong>{identifier}</strong>, a 6-digit reset code valid for 15 minutes has been issued.
            </span>
          </div>

          {devCodePreview && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950">
              Local testing reset code: <strong className="font-mono text-sm">{devCodePreview}</strong>
            </div>
          )}

          <div>
            <label htmlFor="reset-code" className="block text-xs font-semibold text-ebay-ink mb-1">
              6-Digit Verification Code
            </label>
            <input
              id="reset-code"
              type="text"
              required
              maxLength={6}
              pattern="\d{6}"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm font-mono tracking-widest"
            />
          </div>

          <div>
            <label htmlFor="new-password" className="block text-xs font-semibold text-ebay-ink mb-1">
              New Password (min 10 chars, uppercase, lowercase &amp; number)
            </label>
            <input
              id="new-password"
              type="password"
              required
              minLength={10}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="confirm-password" className="block text-xs font-semibold text-ebay-ink mb-1">
              Confirm New Password
            </label>
            <input
              id="confirm-password"
              type="password"
              required
              minLength={10}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] py-3 text-sm font-bold text-white hover:from-[#157500] hover:to-[#0A4A00] disabled:opacity-60 transition"
          >
            {submitting ? 'Updating password...' : 'Reset Password'}
          </button>
        </form>
      )}

      {step === 'done' && (
        <div className="rounded-2xl bg-trust-50 border border-trust-600 p-6 text-center space-y-4">
          <CheckCircle2 className="h-10 w-10 text-trust-600 mx-auto" />
          <h2 className="text-lg font-bold text-ebay-ink">Password Updated Successfully</h2>
          <p className="text-xs text-ebay-muted">
            Your password has been securely updated and all previous sessions have been signed out.
          </p>
          <Link
            href="/login"
            className="inline-flex rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] px-6 py-2.5 text-sm font-bold text-white"
          >
            Sign in with New Password
          </Link>
        </div>
      )}
    </div>
  );
}
