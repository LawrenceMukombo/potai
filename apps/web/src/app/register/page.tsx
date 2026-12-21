'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiFetch } from '@/lib/api';

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    legalName: '',
    displayName: '',
    dateOfBirth: '',
    phone: '',
    email: '',
    districtCode: 'SOLWEZI',
    password: '',
    acceptedTerms: false,
    confirmedAge18Plus: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      router.push('/account/verification');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-navy-900">Create ZamBid Applicant Account</h1>
        <p className="text-sm text-slate-600 mt-1">
          One verified identity lets you buy and sell. Trading remains locked until SecureTrade checks pass.
        </p>
      </div>

      <form onSubmit={onSubmit} className="rounded-2xl bg-white border border-surface-border p-6 space-y-4">
        {error && (
          <div role="alert" className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-800">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="legalName" className="block text-xs font-semibold text-navy-800 mb-1">
            Legal Full Name (as on NRC or Passport)
          </label>
          <input
            id="legalName"
            required
            value={form.legalName}
            onChange={(e) => setForm({ ...form, legalName: e.target.value })}
            className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="displayName" className="block text-xs font-semibold text-navy-800 mb-1">
            Public Display Name
          </label>
          <input
            id="displayName"
            required
            value={form.displayName}
            onChange={(e) => setForm({ ...form, displayName: e.target.value })}
            className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="dob" className="block text-xs font-semibold text-navy-800 mb-1">
              Date of Birth (18+ required)
            </label>
            <input
              id="dob"
              type="date"
              required
              value={form.dateOfBirth}
              onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="district" className="block text-xs font-semibold text-navy-800 mb-1">
              District
            </label>
            <select
              id="district"
              value={form.districtCode}
              onChange={(e) => setForm({ ...form, districtCode: e.target.value })}
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm bg-white"
            >
              <option value="SOLWEZI">Solwezi</option>
              <option value="MANYAMA">Manyama</option>
              <option value="KALUMBILA">Kalumbila</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="phone" className="block text-xs font-semibold text-navy-800 mb-1">
            Zambian Mobile Number (E.164 or 09x/07x)
          </label>
          <input
            id="phone"
            required
            placeholder="+260971234567"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            We never ask for your mobile-money PIN. SIM ownership is verified separately from OTP.
          </p>
        </div>

        <div>
          <label htmlFor="email" className="block text-xs font-semibold text-navy-800 mb-1">
            Email Address (optional)
          </label>
          <input
            id="email"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-xs font-semibold text-navy-800 mb-1">
            Password (min 10 chars, upper, lower, number)
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={10}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
          />
        </div>

        <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={form.confirmedAge18Plus}
            onChange={(e) => setForm({ ...form, confirmedAge18Plus: e.target.checked })}
            className="mt-0.5"
          />
          <span>I confirm I am at least 18 years old.</span>
        </label>

        <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={form.acceptedTerms}
            onChange={(e) => setForm({ ...form, acceptedTerms: e.target.checked })}
            className="mt-0.5"
          />
          <span>
            I acknowledge the ZamBid privacy notice and understand that trading is disabled until SecureTrade
            verification completes.
          </span>
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-navy-900 py-2.5 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
        >
          {submitting ? 'Creating account...' : 'Create Applicant Account'}
        </button>

        <p className="text-xs text-center text-slate-600">
          Already have an account?{' '}
          <Link href="/login" className="text-trust-700 font-semibold hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
