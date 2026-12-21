'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Eye, Scale, ShieldCheck, XCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  formatAlertStatus,
  formatAlertType,
  formatCaseType,
  formatDocumentType,
  formatVerificationStatus,
  humanizeCode,
} from '@/lib/labels';

interface ReviewQueueItem {
  caseId: string;
  userId: string;
  caseType: string;
  status: string;
  legalName: string;
  displayName: string;
  isSelf: boolean;
  vaultRecords: Array<{ id: string; documentType: string; documentNumberMasked: string | null }>;
}

interface AppealItem {
  appealId: string;
  caseId: string;
  applicantName: string;
  appealReason: string;
  status: string;
}

interface RiskAlertItem {
  alertId: string;
  alertType: string;
  severity: string;
  status: string;
  details: Record<string, unknown>;
}

export default function OpsKycConsolePage() {
  const [reviewItems, setReviewItems] = useState<ReviewQueueItem[]>([]);
  const [appeals, setAppeals] = useState<AppealItem[]>([]);
  const [alerts, setAlerts] = useState<RiskAlertItem[]>([]);
  const [jitPreview, setJitPreview] = useState<Record<string, unknown> | null>(null);
  const [decisionNote, setDecisionNote] = useState('Verified identity document and MNO subscriber match.');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadQueues = useCallback(async () => {
    setLoading(true);
    const [rev, app, rsk] = await Promise.allSettled([
      apiFetch<{ items: ReviewQueueItem[] }>('/verification/review-queue'),
      apiFetch<{ items: AppealItem[] }>('/verification/appeals/queue'),
      apiFetch<{ items: RiskAlertItem[] }>('/verification/risk-alerts'),
    ]);
    if (rev.status === 'fulfilled') setReviewItems(rev.value.data.items);
    if (app.status === 'fulfilled') setAppeals(app.value.data.items);
    if (rsk.status === 'fulfilled') setAlerts(rsk.value.data.items);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadQueues();
  }, [loadQueues]);

  async function handleJitInspect(recordId: string) {
    setFeedback(null);
    try {
      const res = await apiFetch<{ decryptedPayload: Record<string, unknown> }>(
        `/verification/vault/${recordId}/jit-access`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: 'Supervised KYC verification audit of submitted identity document' }),
        }
      );
      setJitPreview(res.data.decryptedPayload);
      setFeedback({ type: 'ok', text: 'JIT Vault access granted and recorded in immutable audit trail.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'JIT vault access denied.' });
    }
  }

  async function handleDecision(caseId: string, decision: 'approve' | 'reject', grantSellerRole = false) {
    setFeedback(null);
    try {
      const res = await apiFetch(`/verification/cases/${caseId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, reason: decisionNote, grantSellerRole }),
      });
      setFeedback({ type: 'ok', text: res.message });
      await loadQueues();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Decision failed.' });
    }
  }

  async function handleAppealDecision(appealId: string, decision: 'upheld' | 'overturned') {
    setFeedback(null);
    try {
      const res = await apiFetch(`/verification/appeals/${appealId}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          reason: `Independent appeals adjudication (${decision}).`,
        }),
      });
      setFeedback({ type: 'ok', text: res.message });
      await loadQueues();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Appeal decision failed.' });
    }
  }

  async function handleResolveAlert(alertId: string, status: 'cleared' | 'hold_placed') {
    setFeedback(null);
    try {
      const res = await apiFetch(`/verification/risk-alerts/${alertId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          resolutionNote: `Risk analyst updated alert status to ${status}.`,
        }),
      });
      setFeedback({ type: 'ok', text: res.message });
      await loadQueues();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Risk update failed.' });
    }
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">SecureTrade Operations Console</h1>
          <p className="text-xs text-slate-600 mt-1">
            Role-scoped KYC review, independent appeals, and risk alert queues with strict segregation of duties.
          </p>
        </div>
        <Link href="/login" className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white">
          Switch Staff Account
        </Link>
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

      {loading && <p className="text-sm text-slate-500">Loading role-scoped operations queues...</p>}

      {jitPreview && (
        <div className="rounded-2xl bg-navy-950 text-white p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-trust-500">AUDITED JIT IDENTITY VAULT DECRYPTION</span>
            <button
              type="button"
              onClick={() => setJitPreview(null)}
              className="text-xs underline text-slate-300"
            >
              Close
            </button>
          </div>
          <pre className="text-xs overflow-x-auto bg-navy-900 p-3 rounded-lg">
            {JSON.stringify(jitPreview, null, 2)}
          </pre>
        </div>
      )}

      {/* KYC Reviewer Queue */}
      <section className="rounded-2xl bg-white border border-surface-border p-5 space-y-4">
        <div className="flex items-center gap-2 font-bold text-navy-900">
          <ShieldCheck className="h-5 w-5 text-trust-600" />
          <h2>Supervised KYC Review Queue ({reviewItems.length})</h2>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Reviewer Decision Note</label>
          <input
            type="text"
            value={decisionNote}
            onChange={(e) => setDecisionNote(e.target.value)}
            className="w-full rounded-lg border border-surface-border px-3 py-1.5 text-sm"
          />
        </div>
        {reviewItems.length === 0 ? (
          <p className="text-xs text-slate-500">No pending cases visible for your current role.</p>
        ) : (
          <div className="space-y-3">
            {reviewItems.map((item) => (
              <div key={item.caseId} className="rounded-xl border border-surface-border p-4 space-y-2">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm text-navy-900">
                      {item.legalName}{' '}
                      <span className="text-xs font-normal text-slate-500">({formatCaseType(item.caseType)})</span>
                    </p>
                    <p className="text-xs text-slate-500">Status: {formatVerificationStatus(item.status)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={item.isSelf}
                      onClick={() => handleDecision(item.caseId, 'approve', true)}
                      className="inline-flex items-center gap-1 rounded-lg bg-trust-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve Seller
                    </button>
                    <button
                      type="button"
                      disabled={item.isSelf}
                      onClick={() => handleDecision(item.caseId, 'reject', false)}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                </div>
                {item.vaultRecords.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {item.vaultRecords.map((vr) => (
                      <button
                        key={vr.id}
                        type="button"
                        onClick={() => handleJitInspect(vr.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface-warm px-2.5 py-1 text-xs font-medium hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" /> Inspect {formatDocumentType(vr.documentType)} ({vr.documentNumberMasked})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Independent Appeals Queue */}
      <section className="rounded-2xl bg-white border border-surface-border p-5 space-y-3">
        <div className="flex items-center gap-2 font-bold text-navy-900">
          <Scale className="h-5 w-5 text-navy-800" />
          <h2>Independent Appeals Queue ({appeals.length})</h2>
        </div>
        {appeals.length === 0 ? (
          <p className="text-xs text-slate-500">No open appeals visible for your current role.</p>
        ) : (
          <div className="space-y-3">
            {appeals.map((a) => (
              <div key={a.appealId} className="rounded-xl border border-surface-border p-4 flex flex-wrap justify-between gap-3">
                <div>
                  <p className="font-bold text-sm text-navy-900">{a.applicantName}</p>
                  <p className="text-xs text-slate-600">{a.appealReason}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleAppealDecision(a.appealId, 'overturned')}
                    className="rounded-lg bg-trust-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Overturn (Reopen)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAppealDecision(a.appealId, 'upheld')}
                    className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Uphold
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Risk Alerts Queue */}
      <section className="rounded-2xl bg-white border border-surface-border p-5 space-y-3">
        <div className="flex items-center gap-2 font-bold text-navy-900">
          <AlertTriangle className="h-5 w-5 text-amber-600" />
          <h2>Risk &amp; Duplicate Identity Alerts ({alerts.length})</h2>
        </div>
        {alerts.length === 0 ? (
          <p className="text-xs text-slate-500">No risk alerts visible for your current role.</p>
        ) : (
          <div className="space-y-2">
            {alerts.map((al) => (
              <div key={al.alertId} className="rounded-xl border border-surface-border p-3 flex flex-wrap justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-amber-900">{formatAlertType(al.alertType)}</span>{' '}
                  <span className="text-slate-500">
                    · Severity: {humanizeCode(al.severity)} · Status: {formatAlertStatus(al.status)}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleResolveAlert(al.alertId, 'cleared')}
                    className="rounded bg-trust-600 px-2.5 py-1 text-white font-semibold"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolveAlert(al.alertId, 'hold_placed')}
                    className="rounded bg-red-600 px-2.5 py-1 text-white font-semibold"
                  >
                    Place Hold
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
