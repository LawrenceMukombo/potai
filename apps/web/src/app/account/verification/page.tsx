'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  CheckCircle2,
  Clock,
  FileLock2,
  KeyRound,
  Lock,
  LogOut,
  Send,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  formatAccountStatus,
  formatCheckMethod,
  formatCheckStatus,
  formatCheckType,
  formatDocumentType,
  formatRole,
  formatVerificationStatus,
} from '@/lib/labels';

interface VerificationStatusData {
  accountStatus: string;
  verificationStatus: string;
  roles: string[];
  activeCase: {
    id: string;
    caseType: string;
    status: string;
    decisionReason: string | null;
  } | null;
  sandboxMode: boolean;
  tradingEligibility: {
    buy: { allowed: boolean; reasons: string[]; missingOrFailedChecks: string[] };
    sell: { allowed: boolean; reasons: string[]; missingOrFailedChecks: string[] };
  };
  checks: Array<{
    checkType: string;
    status: string;
    method: string;
    isSandbox: boolean;
    reviewReason: string | null;
  }>;
  vaultDocuments: Array<{
    id: string;
    documentType: string;
    documentNumberMasked: string | null;
    createdAt: string;
  }>;
  appeals: Array<{
    id: string;
    caseId: string;
    status: string;
    appealReason: string;
    decisionReason: string | null;
  }>;
  organisations: Array<{
    id: string;
    legalName: string;
    tradingName: string;
    businessType: string;
    kybStatus: string;
  }>;
}

export default function VerificationStatusPage() {
  const [data, setData] = useState<VerificationStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // OTP state
  const [otpPhone, setOtpPhone] = useState('+260963328807');
  const [challengeId, setChallengeId] = useState('');
  const [sandboxOtpPreview, setSandboxOtpPreview] = useState('');
  const [otpCode, setOtpCode] = useState('');

  // MNO SIM match state
  const [mnoNetwork, setMnoNetwork] = useState<'AIRTEL' | 'MTN' | 'ZAMTEL'>('AIRTEL');
  const [subscriberName, setSubscriberName] = useState('');

  // Vault doc state
  const [docType, setDocType] = useState<'nrc_front' | 'selfie_supervised' | 'payout_account_proof' | 'passport'>('nrc_front');
  const [docNumber, setDocNumber] = useState('');
  const [holderName, setHolderName] = useState('');

  // Appeal state
  const [appealReason, setAppealReason] = useState('');

  // KYB state
  const [orgLegalName, setOrgLegalName] = useState('');
  const [orgTradingName, setOrgTradingName] = useState('');
  const [orgRegNum, setOrgRegNum] = useState('');
  const [orgDistrict, setOrgDistrict] = useState('SOLWEZI');

  // Password Change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await apiFetch<VerificationStatusData>('/verification/status');
      setData(res.data);
      setUnauthenticated(false);
    } catch {
      setUnauthenticated(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleLogout() {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setData(null);
    setUnauthenticated(true);
  }

  async function handleStartCase(caseType: 'individual_kyc' | 'individual_seller' | 'business_kyb') {
    setFeedback(null);
    try {
      const res = await apiFetch<{ caseId: string }>('/verification/case/start', {
        method: 'POST',
        body: JSON.stringify({ caseType }),
      });
      setFeedback({ type: 'ok', text: `Verification case ready (${res.data.caseId.slice(0, 8)}...).` });
      await refresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to start case.' });
    }
  }

  async function handleRequestOtp() {
    setFeedback(null);
    try {
      const res = await apiFetch<{ challengeId: string; sandboxOtpPreview?: string }>(
        '/verification/otp/request',
        {
          method: 'POST',
          body: JSON.stringify({
            caseId: data?.activeCase?.id,
            ...(otpPhone.trim() ? { phone: otpPhone.trim() } : {}),
          }),
        }
      );
      setChallengeId(res.data.challengeId);
      setSandboxOtpPreview(res.data.sandboxOtpPreview ?? '');
      setFeedback({ type: 'ok', text: res.message });
      await refresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to request OTP.' });
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiFetch('/verification/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ challengeId, code: otpCode }),
      });
      setFeedback({ type: 'ok', text: res.message });
      setOtpCode('');
      await refresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'OTP verification failed.' });
    }
  }

  async function handleSimMatch(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiFetch('/verification/sim-match', {
        method: 'POST',
        body: JSON.stringify({
          caseId: data?.activeCase?.id,
          declaredSubscriberName: subscriberName,
          mnoNetwork,
        }),
      });
      setFeedback({ type: 'ok', text: res.message });
      await refresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'SIM match failed.' });
    }
  }

  async function handleVaultUpload(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiFetch('/verification/vault/documents', {
        method: 'POST',
        body: JSON.stringify({
          caseId: data?.activeCase?.id,
          documentType: docType,
          documentNumber: docNumber,
          holderLegalName: holderName,
          syntheticPayloadNote: 'Submitted via SecureTrade onboarding portal',
        }),
      });
      setFeedback({ type: 'ok', text: res.message });
      setDocNumber('');
      await refresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Vault submission failed.' });
    }
  }

  async function handleSubmitForReview() {
    setFeedback(null);
    try {
      const res = await apiFetch('/verification/case/submit', {
        method: 'POST',
        body: JSON.stringify({ caseId: data?.activeCase?.id }),
      });
      setFeedback({ type: 'ok', text: res.message });
      await refresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Submission failed.' });
    }
  }

  async function handleSubmitAppeal(e: React.FormEvent) {
    e.preventDefault();
    if (!data?.activeCase) return;
    setFeedback(null);
    try {
      const res = await apiFetch('/verification/appeals', {
        method: 'POST',
        body: JSON.stringify({ caseId: data.activeCase.id, appealReason }),
      });
      setFeedback({ type: 'ok', text: res.message });
      setAppealReason('');
      await refresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Appeal submission failed.' });
    }
  }

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiFetch('/verification/kyb/organisation', {
        method: 'POST',
        body: JSON.stringify({
          legalName: orgLegalName,
          tradingName: orgTradingName,
          registrationNumber: orgRegNum,
          businessType: 'limited_company',
          districtCode: orgDistrict,
        }),
      });
      setFeedback({ type: 'ok', text: res.message });
      setOrgLegalName('');
      setOrgTradingName('');
      setOrgRegNum('');
      await refresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'KYB submission failed.' });
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmNewPassword) {
      setFeedback({ type: 'err', text: 'New password and confirmation do not match.' });
      return;
    }
    setChangingPassword(true);
    setFeedback(null);
    try {
      const res = await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setFeedback({ type: 'ok', text: res.message });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to change password.' });
    } finally {
      setChangingPassword(false);
    }
  }

  if (loading) return <p className="text-sm text-slate-500">Checking SecureTrade verification status...</p>;

  if (unauthenticated || !data) {
    return (
      <div className="max-w-lg rounded-2xl bg-white border border-surface-border p-6 space-y-4">
        <h1 className="text-xl font-bold text-navy-900">Sign in to complete SecureTrade onboarding</h1>
        <p className="text-sm text-slate-600">
          Your personal verification status and encrypted vault submissions are private and never cached offline.
        </p>
        <div className="flex gap-3">
          <Link href="/login" className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white">
            Sign In
          </Link>
          <Link href="/register" className="rounded-lg border border-surface-border px-4 py-2 text-sm font-semibold">
            Register
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold text-navy-900">SecureTrade Onboarding &amp; Verification</h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-warm border border-surface-border px-2.5 py-0.5">
              Account: <strong className="text-navy-900">{formatAccountStatus(data.accountStatus)}</strong>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-trust-50 border border-trust-100 px-2.5 py-0.5 text-trust-700">
              Verification: <strong>{formatVerificationStatus(data.verificationStatus)}</strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-xs text-slate-500 font-medium mr-1">Assigned Roles:</span>
            {data.roles.map((r) => (
              <span
                key={r}
                className="rounded-full bg-white border border-surface-border px-2.5 py-0.5 text-[11px] font-semibold text-navy-900"
              >
                {formatRole(r)}
              </span>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-white px-3 py-1.5 text-xs font-semibold hover:bg-surface-warm"
        >
          <LogOut className="h-4 w-4" /> Sign Out
        </button>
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

      {/* Visual 5-Step SecureTrade Verification Workflow Stepper */}
      {(() => {
        const checkMap = new Map(data.checks.map((c) => [c.checkType, c.status]));
        const steps = [
          {
            num: 1,
            title: 'Account & Age 18+',
            desc: 'Registered profile',
            done: checkMap.get('age_18_plus') === 'passed',
          },
          {
            num: 2,
            title: 'Phone OTP Control',
            desc: 'Confirm SIM possession',
            done: checkMap.get('phone_control_otp') === 'passed',
          },
          {
            num: 3,
            title: 'Carrier SIM Match',
            desc: 'Airtel / MTN / Zamtel',
            done: checkMap.get('sim_ownership_match') === 'passed',
          },
          {
            num: 4,
            title: 'Encrypted ID Vault',
            desc: 'NRC / Passport & Selfie',
            done:
              checkMap.get('identity_document') === 'passed' ||
              checkMap.get('identity_document') === 'in_progress' ||
              data.vaultDocuments.length > 0,
          },
          {
            num: 5,
            title: 'Supervised Approval',
            desc: 'Active trading unlocked',
            done: data.verificationStatus === 'verified_active',
          },
        ];
        const firstPendingIdx = steps.findIndex((s) => !s.done);
        return (
          <div className="rounded-2xl bg-white border border-surface-border p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm text-navy-900">Verification Workflow Progress</h2>
              <span className="text-xs font-semibold text-trust-700">
                {steps.filter((s) => s.done).length} of {steps.length} steps completed
              </span>
            </div>
            <ol className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              {steps.map((s, idx) => {
                const isCurrent = idx === firstPendingIdx;
                return (
                  <li
                    key={s.num}
                    className={`rounded-xl border p-3 text-xs transition ${
                      s.done
                        ? 'bg-trust-50 border-trust-600 text-trust-700'
                        : isCurrent
                          ? 'bg-amber-50 border-[#EF7D00] text-navy-900'
                          : 'bg-surface-warm border-surface-border text-slate-500'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold">
                      {s.done ? (
                        <CheckCircle2 className="h-4 w-4 text-trust-600 shrink-0" />
                      ) : (
                        <span
                          className={`h-4 w-4 rounded-full text-[10px] inline-flex items-center justify-center shrink-0 ${
                            isCurrent ? 'bg-[#EF7D00] text-white' : 'bg-slate-300 text-slate-700'
                          }`}
                        >
                          {s.num}
                        </span>
                      )}
                      <span>{s.title}</span>
                    </div>
                    <p className="text-[11px] opacity-80 mt-1">{s.desc}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        );
      })()}

      {/* Fail-Closed Gate Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div
          className={`rounded-xl border p-4 ${
            data.tradingEligibility.buy.allowed
              ? 'bg-trust-50 border-trust-600 text-trust-700'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-2 font-bold text-sm">
            {data.tradingEligibility.buy.allowed ? <CheckCircle2 className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            <span>Buyer Privileges: {data.tradingEligibility.buy.allowed ? 'ACTIVE' : 'LOCKED'}</span>
          </div>
          {!data.tradingEligibility.buy.allowed && (
            <p className="text-xs mt-1">
              Missing:{' '}
              {data.tradingEligibility.buy.missingOrFailedChecks.map(formatCheckType).join(', ') ||
                'Supervised approval'}
              .
            </p>
          )}
        </div>

        <div
          className={`rounded-xl border p-4 ${
            data.tradingEligibility.sell.allowed
              ? 'bg-trust-50 border-trust-600 text-trust-700'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-2 font-bold text-sm">
            {data.tradingEligibility.sell.allowed ? <CheckCircle2 className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            <span>Seller Privileges: {data.tradingEligibility.sell.allowed ? 'ACTIVE' : 'LOCKED'}</span>
          </div>
          {!data.tradingEligibility.sell.allowed && (
            <p className="text-xs mt-1">
              Missing:{' '}
              {data.tradingEligibility.sell.missingOrFailedChecks.map(formatCheckType).join(', ') ||
                'Seller approval'}
              .
            </p>
          )}
        </div>
      </div>

      {/* Step 0: Start or Select Case Type */}
      {!data.activeCase && (
        <div className="rounded-2xl bg-white border border-surface-border p-5 space-y-3">
          <h2 className="font-bold text-sm text-navy-900">Start Your SecureTrade Verification Case</h2>
          <p className="text-xs text-slate-600">
            Choose whether you are verifying as an individual buyer, individual seller, or business organisation.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleStartCase('individual_kyc')}
              className="rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800"
            >
              Start Buyer KYC
            </button>
            <button
              type="button"
              onClick={() => handleStartCase('individual_seller')}
              className="rounded-lg bg-trust-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-trust-700"
            >
              Start Seller KYC
            </button>
            <button
              type="button"
              onClick={() => handleStartCase('business_kyb')}
              className="rounded-lg border border-navy-900 px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-surface-warm"
            >
              Start Business KYB
            </button>
          </div>
        </div>
      )}

      {/* Interactive M2 Onboarding Steps */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Step 1: OTP Phone Control */}
        <div className="rounded-2xl bg-white border border-surface-border p-5 space-y-3">
          <div className="flex items-center gap-2 font-bold text-sm text-navy-900">
            <KeyRound className="h-4 w-4 text-trust-600" />
            <span>1. Phone Control OTP</span>
          </div>
          <p className="text-xs text-slate-600">
            Confirms SIM possession only. Never unlocks trading by itself.
          </p>
          <div className="space-y-2">
            <input
              type="tel"
              value={otpPhone}
              onChange={(e) => setOtpPhone(e.target.value)}
              placeholder="+260963328807"
              className="w-full rounded-lg border border-surface-border px-3 py-1.5 text-sm"
            />
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setOtpPhone('+260963328807')}
                className="rounded-full border border-surface-border px-2.5 py-0.5 text-[11px] font-semibold hover:bg-surface-warm"
              >
                MTN +260963328807
              </button>
              <button
                type="button"
                onClick={() => setOtpPhone('+260573506598')}
                className="rounded-full border border-surface-border px-2.5 py-0.5 text-[11px] font-semibold hover:bg-surface-warm"
              >
                Airtel +260573506598
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRequestOtp}
            className="rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] px-4 py-1.5 text-xs font-bold text-white hover:from-[#157500] hover:to-[#0A4A00]"
          >
            Issue OTP Code
          </button>
          {sandboxOtpPreview && (
            <p className="text-xs bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-amber-950">
              <strong>[SANDBOX PREVIEW]</strong> OTP Code: <code>{sandboxOtpPreview}</code>
            </p>
          )}
          {challengeId && (
            <form onSubmit={handleVerifyOtp} className="flex gap-2">
              <input
                type="text"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="6-digit OTP"
                maxLength={6}
                className="flex-1 rounded-lg border border-surface-border px-3 py-1.5 text-sm"
                required
              />
              <button
                type="submit"
                className="rounded-lg bg-trust-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Verify OTP
              </button>
            </form>
          )}
        </div>

        {/* Step 2: MNO SIM Ownership Match */}
        <form onSubmit={handleSimMatch} className="rounded-2xl bg-white border border-surface-border p-5 space-y-3">
          <div className="flex items-center gap-2 font-bold text-sm text-navy-900">
            <Smartphone className="h-4 w-4 text-trust-600" />
            <span>2. MNO SIM Ownership Match</span>
          </div>
          <p className="text-xs text-slate-600">
            Verifies carrier subscriber name against your registered legal name (Airtel 097/077, MTN 096/076, Zamtel 095/075).
          </p>
          <div className="grid grid-cols-1 gap-2">
            <select
              value={mnoNetwork}
              onChange={(e) => setMnoNetwork(e.target.value as 'AIRTEL' | 'MTN' | 'ZAMTEL')}
              className="rounded-lg border border-surface-border px-3 py-1.5 text-sm"
            >
              <option value="AIRTEL">Airtel Zambia (097 / 077)</option>
              <option value="MTN">MTN Zambia (096 / 076)</option>
              <option value="ZAMTEL">Zamtel (095 / 075)</option>
            </select>
            <input
              type="text"
              value={subscriberName}
              onChange={(e) => setSubscriberName(e.target.value)}
              placeholder="Registered SIM Subscriber Legal Name"
              className="rounded-lg border border-surface-border px-3 py-1.5 text-sm"
              required
            />
            <button
              type="submit"
              className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
            >
              Verify SIM Ownership
            </button>
          </div>
        </form>

        {/* Step 3: Encrypted Identity Vault Submission */}
        <form onSubmit={handleVaultUpload} className="rounded-2xl bg-white border border-surface-border p-5 space-y-3">
          <div className="flex items-center gap-2 font-bold text-sm text-navy-900">
            <FileLock2 className="h-4 w-4 text-trust-600" />
            <span>3. Encrypted Identity Vault (AES-256-GCM)</span>
          </div>
          <p className="text-xs text-slate-600">
            Encrypted at rest with AES-256-GCM and checked for duplicate identity fingerprints.
          </p>
          <select
            value={docType}
            onChange={(e) => setDocType(e.target.value as typeof docType)}
            className="w-full rounded-lg border border-surface-border px-3 py-1.5 text-sm"
          >
            <option value="nrc_front">Zambian NRC (Front)</option>
            <option value="passport">Passport Bio Page</option>
            <option value="selfie_supervised">Supervised Review Selfie</option>
            <option value="payout_account_proof">Payout Account Ownership Proof</option>
          </select>
          <input
            type="text"
            value={docNumber}
            onChange={(e) => setDocNumber(e.target.value)}
            placeholder="Document / Account Reference (e.g. 201995/11/1)"
            className="w-full rounded-lg border border-surface-border px-3 py-1.5 text-sm"
            required
          />
          <input
            type="text"
            value={holderName}
            onChange={(e) => setHolderName(e.target.value)}
            placeholder="Document Holder Legal Name"
            className="w-full rounded-lg border border-surface-border px-3 py-1.5 text-sm"
            required
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
            >
              Encrypt &amp; Store in Vault
            </button>
            <button
              type="button"
              onClick={handleSubmitForReview}
              className="inline-flex items-center gap-1 rounded-lg bg-trust-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-trust-700"
            >
              <Send className="h-3.5 w-3.5" /> Submit for Review
            </button>
          </div>
        </form>

        {/* Step 4: Business KYB Profile */}
        <form onSubmit={handleCreateOrg} className="rounded-2xl bg-white border border-surface-border p-5 space-y-3">
          <div className="flex items-center gap-2 font-bold text-sm text-navy-900">
            <Building2 className="h-4 w-4 text-trust-600" />
            <span>4. Business KYB Registration (Optional)</span>
          </div>
          <p className="text-xs text-slate-600">
            Link a registered local store or SME in Solwezi, Manyama, or Kalumbila.
          </p>
          <input
            type="text"
            value={orgLegalName}
            onChange={(e) => setOrgLegalName(e.target.value)}
            placeholder="Legal Business Name (PACRA)"
            className="w-full rounded-lg border border-surface-border px-3 py-1.5 text-sm"
            required
          />
          <input
            type="text"
            value={orgTradingName}
            onChange={(e) => setOrgTradingName(e.target.value)}
            placeholder="Public Trading / Storefront Name"
            className="w-full rounded-lg border border-surface-border px-3 py-1.5 text-sm"
            required
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={orgRegNum}
              onChange={(e) => setOrgRegNum(e.target.value)}
              placeholder="PACRA Registration Number"
              className="flex-1 rounded-lg border border-surface-border px-3 py-1.5 text-sm"
              required
            />
            <select
              value={orgDistrict}
              onChange={(e) => setOrgDistrict(e.target.value)}
              className="rounded-lg border border-surface-border px-2 py-1.5 text-sm"
            >
              <option value="SOLWEZI">Solwezi</option>
              <option value="MANYAMA">Manyama</option>
              <option value="KALUMBILA">Kalumbila</option>
            </select>
          </div>
          <button
            type="submit"
            className="rounded-lg border border-navy-900 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-surface-warm"
          >
            Submit Business KYB
          </button>
        </form>
      </div>

      {/* Appeal Form (when rejected/suspended) */}
      {data.activeCase && ['rejected', 'suspended', 'reverification_required'].includes(data.activeCase.status) && (
        <form onSubmit={handleSubmitAppeal} className="rounded-2xl bg-red-50 border border-red-200 p-5 space-y-3">
          <h2 className="font-bold text-sm text-red-900">Submit Independent Verification Appeal</h2>
          {data.activeCase.decisionReason && (
            <p className="text-xs text-red-800">Reviewer note: {data.activeCase.decisionReason}</p>
          )}
          <textarea
            value={appealReason}
            onChange={(e) => setAppealReason(e.target.value)}
            placeholder="Explain why the decision should be reviewed by an independent Appeals Officer..."
            rows={3}
            className="w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-sm"
            required
          />
          <button
            type="submit"
            className="rounded-lg bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800"
          >
            Submit Appeal
          </button>
        </form>
      )}

      {/* Independent Checks Table */}
      <div className="rounded-2xl bg-white border border-surface-border overflow-hidden">
        <div className="px-5 py-3 border-b border-surface-border flex items-center justify-between">
          <h2 className="font-bold text-sm text-navy-900">Independent Verification Checks</h2>
          <span className="text-[11px] font-semibold bg-trust-50 text-trust-700 px-2.5 py-0.5 rounded-full">
            SecureTrade Active
          </span>
        </div>
        <ul className="divide-y divide-surface-border">
          {data.checks.map((c) => (
            <li key={c.checkType} className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm">
              <div>
                <p className="font-semibold text-navy-900">{formatCheckType(c.checkType)}</p>
                <p className="text-xs text-slate-500">
                  Method: {formatCheckMethod(c.method)}
                  {c.reviewReason ? ` · ${c.reviewReason}` : ''}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  c.status === 'passed'
                    ? 'bg-trust-100 text-trust-700'
                    : c.status === 'failed'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-slate-100 text-slate-700'
                }`}
              >
                {c.status === 'passed' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : c.status === 'failed' ? (
                  <ShieldAlert className="h-3.5 w-3.5" />
                ) : (
                  <Clock className="h-3.5 w-3.5" />
                )}
                {formatCheckStatus(c.status)}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Vault Documents Summary */}
      {data.vaultDocuments.length > 0 && (
        <div className="rounded-2xl bg-white border border-surface-border p-5 space-y-2">
          <h2 className="font-bold text-sm text-navy-900">Encrypted Vault Submissions (Masked)</h2>
          <ul className="text-xs text-slate-700 space-y-1">
            {data.vaultDocuments.map((d) => (
              <li key={d.id} className="flex justify-between">
                <span>{formatDocumentType(d.documentType)}</span>
                <span className="font-mono text-slate-500">{d.documentNumberMasked ?? '****'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {/* Account Security: Change Password or Request Verified Reset */}
      <div className="rounded-2xl bg-white border border-surface-border p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-sm text-navy-900 flex items-center gap-1.5">
              <KeyRound className="h-4 w-4 text-trust-600" /> Account Password &amp; Security
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Change your password directly or request a 6-digit reset code after verification.
            </p>
          </div>
          <Link
            href="/forgot-password"
            className="rounded-full border border-surface-border px-3.5 py-1.5 text-xs font-semibold text-navy-900 hover:bg-surface-warm"
          >
            Request 6-Digit Reset Code
          </Link>
        </div>

        <form onSubmit={handleChangePassword} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current Password"
            className="rounded-lg border border-surface-border px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            minLength={10}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New Password (10+ chars)"
            className="rounded-lg border border-surface-border px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            minLength={10}
            value={confirmNewPassword}
            onChange={(e) => setConfirmNewPassword(e.target.value)}
            placeholder="Confirm New Password"
            className="rounded-lg border border-surface-border px-3 py-2 text-sm"
          />
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={changingPassword}
              className="rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] px-5 py-2 text-xs font-bold text-white hover:from-[#157500] hover:to-[#0A4A00] disabled:opacity-60"
            >
              {changingPassword ? 'Updating password...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
