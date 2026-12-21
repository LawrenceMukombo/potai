'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      router.push('/account/verification');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-md mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-navy-900">Sign in to Potai</h1>
        <p className="text-sm text-slate-600 mt-1">Use your registered Zambian mobile number or email.</p>
      </div>

      <form onSubmit={onSubmit} className="rounded-2xl bg-white border border-surface-border p-6 space-y-4">
        {error && (
          <div role="alert" className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-800">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="identifier" className="block text-xs font-semibold text-navy-800 mb-1">
            Mobile Number or Email
          </label>
          <input
            id="identifier"
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="+260 97 123 4567 or you@example.com"
            className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="password" className="block text-xs font-semibold text-navy-800">
              Password
            </label>
            <Link href="/forgot-password" className="text-xs font-semibold text-trust-700 hover:underline">
              Forgot password?
            </Link>
          </div>
          <input
            id="password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] py-3 text-sm font-bold text-white hover:from-[#157500] hover:to-[#0A4A00] disabled:opacity-60 shadow-sm transition"
        >
          {submitting ? 'Signing in...' : 'Sign in'}
        </button>

        <p className="text-xs text-center text-slate-600">
          New to Potai?{' '}
          <Link href="/register" className="text-trust-700 font-semibold hover:underline">
            Register as an applicant
          </Link>
        </p>
      </form>
    </div>
  );
}
