'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { AdminFeedbackPanel } from '@/components/AdminFeedbackPanel';

export default function AdminFeedbackPage() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/admin/settings"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ebay-muted hover:text-[#198A00]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Site Configuration
        </Link>
        <Link
          href="/feedback"
          className="rounded-full border border-surface-border bg-white px-3.5 py-1.5 text-xs font-bold text-[#198A00] hover:bg-trust-50"
        >
          Open Public Tester Form (/feedback)
        </Link>
      </div>
      <AdminFeedbackPanel />
    </div>
  );
}
