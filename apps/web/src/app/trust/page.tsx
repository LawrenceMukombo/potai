import React from 'react';
import Link from 'next/link';
import { ShieldCheck, Lock, Scale, MapPin } from 'lucide-react';

export default function TrustPage() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900">Potai SecureTrade Trust Framework</h1>
        <p className="text-sm text-slate-600 mt-1">
          Verified people. Traceable orders. Protected payments only where explicitly backed by a Bank of
          Zambia-authorised partner.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl bg-white border border-surface-border p-5 space-y-2">
          <h2 className="font-bold text-navy-900 flex items-center gap-2">
            <Lock className="h-5 w-5 text-trust-600" /> 1. Strict Fail-Closed Verification
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Browsing is public, but no user may buy, sell, bid, message traders, or receive payouts until all mandatory
            verification checks pass on the server: 18+ age check, mobile OTP control, authorised SIM ownership match,
            official NRC/passport verification, and lawful liveness or supervised in-person review.
          </p>
        </div>

        <div className="rounded-xl bg-white border border-surface-border p-5 space-y-2">
          <h2 className="font-bold text-navy-900 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-trust-600" /> 2. BoZ-Authorised Protected Escrow
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Potai operates with Bank of Zambia (BoZ) authorised live protected payments across MTN Mobile Money, Airtel
            Money, Zamtel Kwacha, Visa/Mastercard, and Zambian Bank EFT — with safeguarded escrow holds, signed
            webhooks, balanced double-entry ledger reconciliation, and conditional release on confirmed delivery.
          </p>
        </div>

        <div className="rounded-xl bg-white border border-surface-border p-5 space-y-2">
          <h2 className="font-bold text-navy-900 flex items-center gap-2">
            <MapPin className="h-5 w-5 text-trust-600" /> 3. Supervised Inspection &amp; Handover
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Proposed pilot collection and inspection desk at Zachi Computer Centre in Solwezi (subject to agreement and
            insurance). Handovers use order-specific single-use verification codes and recorded condition checks.
          </p>
        </div>

        <div className="rounded-xl bg-white border border-surface-border p-5 space-y-2">
          <h2 className="font-bold text-navy-900 flex items-center gap-2">
            <Scale className="h-5 w-5 text-trust-600" /> 4. Evidence-Led Disputes &amp; Appeals
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Proposed operational targets: 24-hour acknowledgement, 2 business days for evidence submission, 5â€“10
            business days for resolution, and 5 business days for independent second-level appeal. Statutory consumer
            and regulator rights remain unaffected.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/register"
          className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800"
        >
          Start Applicant Registration
        </Link>
        <Link
          href="/account/verification"
          className="rounded-lg border border-surface-border bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-surface-warm"
        >
          Check My Verification Status
        </Link>
      </div>
    </div>
  );
}
