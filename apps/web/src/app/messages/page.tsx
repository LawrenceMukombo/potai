'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Flag, MessageSquare, Send, ShieldCheck } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface MessageItem {
  id: string;
  listingId: string | null;
  listingTitle: string | null;
  listingSlug: string | null;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  body: string;
  isFlagged: boolean;
  isMine: boolean;
  createdAt: string;
}

export default function MessagesPage() {
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [replyTo, setReplyTo] = useState<MessageItem | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ messages: MessageItem[] }>('/messages');
      setMessages(res.data.messages);
      setUnauthenticated(false);
    } catch {
      setUnauthenticated(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!replyTo) return;
    setFeedback(null);
    const recipientId = replyTo.isMine ? replyTo.recipientId : replyTo.senderId;
    try {
      const res = await apiFetch('/messages', {
        method: 'POST',
        body: JSON.stringify({
          recipientId,
          listingId: replyTo.listingId ?? undefined,
          body: replyBody,
        }),
      });
      setFeedback({ type: 'ok', text: res.message });
      setReplyBody('');
      setReplyTo(null);
      await loadMessages();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to send message.' });
    }
  }

  async function handleFlag(id: string) {
    setFeedback(null);
    try {
      const res = await apiFetch(`/messages/${id}/flag`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'User flagged message for moderator safety review.' }),
      });
      setFeedback({ type: 'ok', text: res.message });
      await loadMessages();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to flag message.' });
    }
  }

  if (unauthenticated) {
    return (
      <div className="max-w-lg rounded-2xl bg-white border border-surface-border p-6 space-y-4">
        <h1 className="text-xl font-bold text-ebay-ink">Sign in to view Messages</h1>
        <p className="text-sm text-ebay-muted">
          Communicate safely with verified buyers and sellers inside ZamBid without exposing private phone numbers.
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
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-extrabold text-ebay-ink flex items-center gap-2">
          <MessageSquare className="h-6 w-6 text-[#198A00]" />
          <span>SecureTrade Messages</span>
        </h1>
        <p className="text-xs text-ebay-muted mt-1 flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-[#198A00]" />
          Raw phone numbers are automatically masked to protect buyers and sellers from off-platform scams.
        </p>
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

      {replyTo && (
        <form onSubmit={handleSendReply} className="rounded-2xl bg-ebay-panel border border-surface-border p-4 space-y-3">
          <p className="text-xs font-bold text-ebay-ink">
            Replying to {replyTo.isMine ? replyTo.recipientName : replyTo.senderName}
            {replyTo.listingTitle ? ` about "${replyTo.listingTitle}"` : ''}
          </p>
          <textarea
            required
            rows={2}
            value={replyBody}
            onChange={(e) => setReplyBody(e.target.value)}
            placeholder="Write your reply..."
            className="w-full rounded-xl border border-surface-border bg-white px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#198A00] to-[#0D5E00] px-5 py-2 text-xs font-bold text-white"
            >
              <Send className="h-3.5 w-3.5" /> Send Reply
            </button>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="rounded-full border border-surface-border bg-white px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-ebay-muted">Loading messages...</p>
      ) : messages.length === 0 ? (
        <div className="rounded-2xl bg-white border border-surface-border p-8 text-center space-y-2">
          <p className="font-bold text-sm text-ebay-ink">No messages yet</p>
          <p className="text-xs text-ebay-muted">
            Open any listing and click &ldquo;Message Seller&rdquo; to start a protected conversation.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {messages.map((m) => (
            <div key={m.id} className="rounded-2xl bg-white border border-surface-border p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-ebay-ink">
                    {m.isMine ? `You → ${m.recipientName}` : `${m.senderName} → You`}
                  </span>
                  {m.listingSlug && m.listingTitle && (
                    <Link href={`/listings/${m.listingSlug}`} className="text-[#198A00] hover:underline">
                      ({m.listingTitle})
                    </Link>
                  )}
                </div>
                <span className="text-ebay-muted">{new Date(m.createdAt).toLocaleString('en-ZM')}</span>
              </div>
              <p className="text-sm text-ebay-ink">{m.body}</p>
              <div className="flex items-center gap-3 pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => setReplyTo(m)}
                  className="font-semibold text-[#198A00] hover:underline"
                >
                  Reply
                </button>
                {!m.isFlagged ? (
                  <button
                    type="button"
                    onClick={() => handleFlag(m.id)}
                    className="inline-flex items-center gap-1 text-ebay-muted hover:text-red-700"
                  >
                    <Flag className="h-3 w-3" /> Report
                  </button>
                ) : (
                  <span className="text-red-700 font-semibold">Flagged for moderation</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
