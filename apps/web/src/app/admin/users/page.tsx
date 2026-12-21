'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { KeyRound, Search, ShieldCheck, UserCheck, UserCog } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatAccountStatus, formatRole, formatVerificationStatus } from '@/lib/labels';

interface ManagedUser {
  id: string;
  email: string | null;
  phoneMasked: string;
  legalName: string;
  displayName: string;
  districtName: string;
  accountStatus: 'applicant' | 'active' | 'restricted' | 'suspended';
  verificationStatus: string;
  roles: string[];
  createdAt: string;
}

const ASSIGNABLE_ROLES = [
  'verified_buyer',
  'verified_individual_seller',
  'business_owner',
  'kyc_reviewer',
  'moderator',
  'risk_analyst',
  'dispute_officer',
  'appeals_officer',
  'config_admin',
  'superadmin',
] as const;

export default function AdminUsersPage() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);
  const [selectedRoleByUser, setSelectedRoleByUser] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadUsers = useCallback(async (search = '') => {
    setLoading(true);
    try {
      const qs = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
      const res = await apiFetch<{ users: ManagedUser[] }>(`/admin/users${qs}`);
      setUsers(res.data.users);
      setUnauthorized(false);
    } catch {
      setUnauthorized(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers(q);
  }, [loadUsers, q]);

  async function handleStatusChange(userId: string, accountStatus: ManagedUser['accountStatus']) {
    setFeedback(null);
    try {
      await apiFetch(`/admin/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          accountStatus,
          reason: `Administrator updated account status to ${accountStatus}.`,
        }),
      });
      setFeedback({ type: 'ok', text: `Account status updated to ${formatAccountStatus(accountStatus)}.` });
      await loadUsers(q);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Status update failed.' });
    }
  }

  async function handleRoleAction(userId: string, roleCode: string, action: 'grant' | 'revoke') {
    setFeedback(null);
    try {
      await apiFetch(`/admin/users/${userId}/roles`, {
        method: 'POST',
        body: JSON.stringify({
          roleCode,
          action,
          reason: `Administrator ${action}ed ${roleCode} role.`,
        }),
      });
      setFeedback({
        type: 'ok',
        text: `${formatRole(roleCode)} ${action === 'grant' ? 'granted' : 'revoked'}.`,
      });
      await loadUsers(q);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Role update failed.' });
    }
  }

  async function handleTriggerReset(userId: string, name: string) {
    setFeedback(null);
    try {
      const res = await apiFetch<{ devResetCodePreview?: string }>(`/admin/users/${userId}/trigger-password-reset`, {
        method: 'POST',
      });
      const codeNote = res.data.devResetCodePreview ? ` (Code: ${res.data.devResetCodePreview})` : '';
      setFeedback({
        type: 'ok',
        text: `Password reset issued for ${name} and active sessions signed out.${codeNote}`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to trigger reset.' });
    }
  }

  if (unauthorized) {
    return (
      <div className="max-w-lg rounded-2xl bg-white border border-surface-border p-6 space-y-4">
        <h1 className="text-xl font-bold text-ebay-ink">Administrator Access Required</h1>
        <p className="text-sm text-ebay-muted">
          Sign in with a Super Administrator or Configuration Admin account to manage Potai Users, roles, and password resets.
        </p>
        <Link
          href="/login"
          className="inline-flex rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] px-5 py-2.5 text-sm font-bold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ebay-ink flex items-center gap-2">
            <UserCog className="h-6 w-6 text-[#198A00]" />
            <span>User &amp; Role Management</span>
          </h1>
          <p className="text-xs text-ebay-muted mt-1">
            Manage account status, assign or revoke RBAC roles, and trigger audited password resets.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-ebay-muted absolute left-3 top-2.5" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, email, or phone..."
            className="w-full rounded-full border border-surface-border bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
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

      {loading ? (
        <p className="text-sm text-ebay-muted">Loading users...</p>
      ) : (
        <div className="space-y-3">
          {users.map((u) => {
            const nextRole = selectedRoleByUser[u.id] ?? 'verified_individual_seller';
            return (
              <div
                key={u.id}
                className="rounded-2xl bg-white border border-surface-border p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-bold text-base text-ebay-ink">{u.legalName}</h2>
                      <span className="text-xs text-ebay-muted">({u.displayName})</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          u.accountStatus === 'active'
                            ? 'bg-trust-50 text-trust-700'
                            : u.accountStatus === 'suspended'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {formatAccountStatus(u.accountStatus)}
                      </span>
                      <span className="rounded-full bg-surface-warm border border-surface-border px-2.5 py-0.5 text-[11px] font-medium text-ebay-ink">
                        <ShieldCheck className="inline h-3 w-3 mr-1 text-[#198A00]" />
                        {formatVerificationStatus(u.verificationStatus)}
                      </span>
                    </div>
                    <p className="text-xs text-ebay-muted">
                      {u.email || 'No email'} Â· {u.phoneMasked} Â· {u.districtName}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Account status for ${u.legalName}`}
                      value={u.accountStatus}
                      onChange={(e) =>
                        handleStatusChange(u.id, e.target.value as ManagedUser['accountStatus'])
                      }
                      className="rounded-full border border-surface-border bg-white px-3 py-1.5 text-xs font-semibold"
                    >
                      <option value="applicant">Applicant</option>
                      <option value="active">Active</option>
                      <option value="restricted">Restricted</option>
                      <option value="suspended">Suspended</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleTriggerReset(u.id, u.legalName)}
                      className="inline-flex items-center gap-1 rounded-full border border-surface-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-warm"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-[#EF7D00]" /> Reset Password
                    </button>
                  </div>
                </div>

                {/* Roles Row */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-surface-border">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-ebay-muted font-medium mr-1">Roles:</span>
                    {u.roles.map((r) => (
                      <span
                        key={r}
                        className="inline-flex items-center gap-1 rounded-full bg-surface-warm border border-surface-border px-2.5 py-0.5 text-[11px] font-semibold text-ebay-ink"
                      >
                        <UserCheck className="h-3 w-3 text-[#198A00]" />
                        {formatRole(r)}
                        <button
                          type="button"
                          onClick={() => handleRoleAction(u.id, r, 'revoke')}
                          title={`Revoke ${formatRole(r)}`}
                          className="ml-1 text-slate-400 hover:text-red-600 font-bold"
                        >
                          Ã—
                        </button>
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <select
                      value={nextRole}
                      onChange={(e) =>
                        setSelectedRoleByUser((prev) => ({ ...prev, [u.id]: e.target.value }))
                      }
                      className="rounded-full border border-surface-border bg-white px-2.5 py-1 text-xs"
                    >
                      {ASSIGNABLE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {formatRole(r)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleRoleAction(u.id, nextRole, 'grant')}
                      className="rounded-full bg-[#198A00] hover:bg-[#126B00] text-white px-3 py-1 text-xs font-semibold"
                    >
                      Grant Role
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
