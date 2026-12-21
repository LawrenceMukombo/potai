'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, ClipboardCheck, Landmark, Scale, ShieldCheck } from 'lucide-react';
import { apiFetch, formatZmwClient } from '@/lib/api';
import { formatOrderStatus, formatPaymentStatus, humanizeCode } from '@/lib/labels';

interface SalesOrder {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  totalNgwee: number;
  sellerProceedsNgwee: number;
  handoverCode: string | null;
  buyerName: string;
  firstItemTitle: string;
}

interface DisputeItem {
  id: string;
  orderNumber: string;
  category: string;
  description: string;
  status: string;
  resolutionNote: string | null;
  openerName: string;
}

interface SettlementProposal {
  id: string;
  orderNumber: string;
  proposalType: string;
  amountNgwee: number;
  status: string;
  proposerName: string;
  isSelfProposed: boolean;
  proposerNote: string;
  approverNote: string | null;
}

export default function OperationsHubPage() {
  const [tab, setTab] = useState<'desk' | 'disputes' | 'finance'>('desk');
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [proposals, setProposals] = useState<SettlementProposal[]>([]);
  const [handoverCodeInput, setHandoverCodeInput] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [oRes, dRes, fRes] = await Promise.allSettled([
      apiFetch<{ orders: SalesOrder[] }>('/orders/sales'),
      apiFetch<{ disputes: DisputeItem[] }>('/orders/disputes'),
      apiFetch<{ proposals: SettlementProposal[] }>('/orders/finance/settlements'),
    ]);
    if (oRes.status === 'fulfilled') setOrders(oRes.value.data.orders);
    if (dRes.status === 'fulfilled') setDisputes(dRes.value.data.disputes);
    if (fRes.status === 'fulfilled') setProposals(fRes.value.data.proposals);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleDeskVerify(orderId: string, outcome: 'passed' | 'failed_mismatch') {
    setFeedback(null);
    try {
      const res = await apiFetch(`/orders/${orderId}/desk-handover`, {
        method: 'POST',
        body: JSON.stringify({
          handoverCode: handoverCodeInput[orderId] ?? '',
          inspectionOutcome: outcome,
          notes:
            outcome === 'passed'
              ? 'Item physically inspected at Zachi Computer Centre desk and matched listing.'
              : 'Physical item did not match listing disclosures during desk inspection.',
        }),
      });
      setFeedback({ type: 'ok', text: res.message });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Desk handover verification failed.' });
    }
  }

  async function handleProposeSettlement(orderId: string, proposalType: 'seller_settlement' | 'buyer_refund') {
    setFeedback(null);
    try {
      const res = await apiFetch(`/orders/${orderId}/settlement-proposal`, {
        method: 'POST',
        body: JSON.stringify({
          proposalType,
          proposerNote: `Reconciled sandbox ledger for ${proposalType.replace('_', ' ')}.`,
        }),
      });
      setFeedback({ type: 'ok', text: res.message });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Proposal failed.' });
    }
  }

  async function handleApproveProposal(proposalId: string, decision: 'approve' | 'reject') {
    setFeedback(null);
    try {
      const res = await apiFetch(`/orders/finance/settlements/${proposalId}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          approverNote: `Checker ${decision}d settlement release after verifying order completion.`,
        }),
      });
      setFeedback({ type: 'ok', text: res.message });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Approval denied by maker-checker rule.' });
    }
  }

  async function handleResolveDispute(disputeId: string, status: 'resolved_buyer_refund' | 'resolved_seller_release') {
    setFeedback(null);
    try {
      const res = await apiFetch(`/orders/disputes/${disputeId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          resolutionNote: `Evidence reviewed by Dispute Officer; resolved as ${status.replaceAll('_', ' ')}.`,
        }),
      });
      setFeedback({ type: 'ok', text: res.message });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Dispute resolution failed.' });
    }
  }

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ebay-ink flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-[#198A00]" />
            <span>M4 / M5 Operations Hub</span>
          </h1>
          <p className="text-xs text-ebay-muted mt-1">
            Collection Desk Handover (Zachi Computer Centre), Evidence-Led Disputes, and Finance Maker-Checker Controls.
          </p>
        </div>
        <Link href="/ops/kyc" className="rounded-full border border-surface-border px-4 py-1.5 text-xs font-semibold hover:bg-ebay-panel">
          Open KYC &amp; Risk Console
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

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'desk', label: `Collection Desk (${orders.length})`, icon: <ClipboardCheck className="h-4 w-4" /> },
          { id: 'disputes', label: `Disputes & Appeals (${disputes.length})`, icon: <Scale className="h-4 w-4" /> },
          { id: 'finance', label: `Finance Maker-Checker (${proposals.length})`, icon: <Landmark className="h-4 w-4" /> },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
              tab === t.id
                ? 'bg-gradient-to-r from-[#198A00] to-[#0D5E00] text-white shadow-sm'
                : 'bg-white border border-surface-border text-ebay-ink hover:bg-ebay-panel'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {loading && <p className="text-sm text-ebay-muted">Loading operations queues...</p>}

      {!loading && tab === 'desk' && (
        <div className="space-y-3">
          {orders.map((ord) => (
            <div key={ord.id} className="rounded-2xl bg-white border border-surface-border p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="space-y-1">
                <p className="font-bold text-sm text-ebay-ink">
                  {ord.orderNumber} · {ord.firstItemTitle}
                </p>
                <p className="text-ebay-muted">
                  Buyer: <strong>{ord.buyerName}</strong> · Total {formatZmwClient(ord.totalNgwee)} · Status:{' '}
                  <strong>{formatOrderStatus(ord.status)}</strong> · Payment:{' '}
                  <strong>{formatPaymentStatus(ord.paymentStatus)}</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  placeholder="Enter Handover Code"
                  value={handoverCodeInput[ord.id] ?? ''}
                  onChange={(e) => setHandoverCodeInput((p) => ({ ...p, [ord.id]: e.target.value }))}
                  className="rounded-full border border-surface-border px-3 py-1.5 text-xs font-mono w-40"
                />
                <button
                  type="button"
                  onClick={() => handleDeskVerify(ord.id, 'passed')}
                  className="inline-flex items-center gap-1 rounded-full bg-[#198A00] text-white px-3.5 py-1.5 font-bold"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Pass Handover
                </button>
                <button
                  type="button"
                  onClick={() => handleProposeSettlement(ord.id, 'seller_settlement')}
                  className="rounded-full border border-surface-border px-3 py-1.5 font-semibold hover:bg-ebay-panel"
                >
                  Propose Settlement
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === 'disputes' && (
        <div className="space-y-3">
          {disputes.length === 0 ? (
            <div className="rounded-2xl bg-white border border-surface-border p-8 text-center text-sm text-ebay-muted">
              No active disputes in queue.
            </div>
          ) : (
            disputes.map((d) => (
              <div key={d.id} className="rounded-2xl bg-white border border-surface-border p-4 flex flex-wrap justify-between gap-4 text-xs">
                <div className="space-y-1">
                  <p className="font-bold text-sm text-ebay-ink">
                    {d.orderNumber} · {humanizeCode(d.category)}
                  </p>
                  <p className="text-ebay-ink">{d.description}</p>
                  <p className="text-ebay-muted">
                    Opened by {d.openerName} · Status: <strong>{humanizeCode(d.status)}</strong>
                  </p>
                </div>
                {d.status === 'open' && (
                  <div className="flex gap-2 items-center">
                    <button
                      type="button"
                      onClick={() => handleResolveDispute(d.id, 'resolved_buyer_refund')}
                      className="rounded-full bg-[#DE2010] text-white px-3.5 py-1.5 font-bold"
                    >
                      Award Buyer Refund
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveDispute(d.id, 'resolved_seller_release')}
                      className="rounded-full bg-[#198A00] text-white px-3.5 py-1.5 font-bold"
                    >
                      Release to Seller
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {!loading && tab === 'finance' && (
        <div className="space-y-3">
          {proposals.length === 0 ? (
            <div className="rounded-2xl bg-white border border-surface-border p-8 text-center text-sm text-ebay-muted">
              No settlement or refund proposals yet. Propose one from the Collection Desk tab.
            </div>
          ) : (
            proposals.map((p) => (
              <div key={p.id} className="rounded-2xl bg-white border border-surface-border p-4 flex flex-wrap justify-between gap-4 text-xs">
                <div className="space-y-1">
                  <p className="font-bold text-sm text-ebay-ink">
                    {p.orderNumber} · {humanizeCode(p.proposalType)} ({formatZmwClient(p.amountNgwee)})
                  </p>
                  <p className="text-ebay-muted">
                    Maker: <strong>{p.proposerName}</strong> · Status: <strong>{humanizeCode(p.status)}</strong>
                  </p>
                  <p className="text-ebay-ink">{p.proposerNote}</p>
                </div>
                {p.status === 'pending_approval' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={p.isSelfProposed}
                      onClick={() => handleApproveProposal(p.id, 'approve')}
                      className="rounded-full bg-[#198A00] text-white px-4 py-1.5 font-bold disabled:opacity-40"
                    >
                      {p.isSelfProposed ? 'Requires 2nd Checker' : 'Approve Release'}
                    </button>
                    <button
                      type="button"
                      disabled={p.isSelfProposed}
                      onClick={() => handleApproveProposal(p.id, 'reject')}
                      className="rounded-full border border-red-200 text-red-700 px-3.5 py-1.5 font-semibold disabled:opacity-40"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
