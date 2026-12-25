'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bot, Maximize2, MessageSquare, Minimize2, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface ChatSuggestion {
  title: string;
  href: string;
  priceLabel: string;
  tag?: string;
  subtitle?: string;
  imageUrl?: string | null;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  intentSummary?: string;
  suggestions?: ChatSuggestion[];
  followUps?: string[];
}

const INITIAL_PROMPTS = [
  'Average rent in Solwezi suburbs',
  '2-bed house in Mushitala under K6000',
  'Solar backup for ZESCO load shedding',
  'Hire a carpenter or welder',
];

const INITIAL_MESSAGE: ChatMessage = {
  role: 'assistant',
  content:
    'Muli shani! I am your Potai AI Shopping, Property & Trades Concierge. Ask me to compare Solwezi/Manyama rents, size a solar setup, find items by budget, or follow up like "show cheaper ones" — I remember our conversation!',
  followUps: INITIAL_PROMPTS,
};

export function AiChatWidget() {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sending, open]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    const nextHistory: ChatMessage[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setSending(true);
    try {
      const res = await apiFetch<{
        reply: string;
        intentSummary?: string;
        suggestions?: ChatSuggestion[];
        followUps?: string[];
      }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.data.reply,
          intentSummary: res.data.intentSummary,
          suggestions: res.data.suggestions ?? [],
          followUps: res.data.followUps ?? [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'Sorry, I could not reach the AI Concierge right now. Please try again in a moment.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const resetChat = () => {
    setMessages([INITIAL_MESSAGE]);
    setInput('');
  };

  const latestFollowUps =
    messages[messages.length - 1]?.role === 'assistant' && messages[messages.length - 1]?.followUps?.length
      ? messages[messages.length - 1]!.followUps!
      : INITIAL_PROMPTS;

  return (
    <div className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open AI Shopping Assistant"
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#198A00] via-[#0F6B00] to-[#EF7D00] hover:opacity-95 text-white font-bold text-xs sm:text-sm px-4 py-3 shadow-xl transition"
        >
          <Sparkles className="h-4 w-4" />
          <span>AI Assistant</span>
        </button>
      ) : (
        <div
          className={`${
            expanded ? 'w-[360px] sm:w-[480px] h-[640px]' : 'w-[350px] sm:w-[410px] h-[550px]'
          } max-h-[82vh] rounded-3xl bg-white border border-surface-border shadow-2xl flex flex-col overflow-hidden transition-all`}
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-[#111111] via-[#198A00] to-[#EF7D00] text-white px-4 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5 shrink-0" />
              <div>
                <p className="text-xs font-extrabold leading-tight">AI Shopping &amp; Property Concierge</p>
                <p className="text-[10px] text-white/85">Multi-turn memory · Live Solwezi, Manyama &amp; Kalumbila data</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={resetChat}
                title="Start new conversation"
                aria-label="New conversation"
                className="p-1.5 rounded-full hover:bg-white/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                title={expanded ? 'Compact view' : 'Expand chat'}
                aria-label="Toggle size"
                className="p-1.5 rounded-full hover:bg-white/20 hidden sm:inline-flex"
              >
                {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI Assistant"
                className="p-1.5 rounded-full hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-ebay-panel/40">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                {m.role === 'assistant' && m.intentSummary && (
                  <span className="mb-1 text-[10px] font-bold text-[#198A00] bg-trust-50 border border-[#198A00]/20 rounded-full px-2 py-0.5">
                    {m.intentSummary}
                  </span>
                )}
                <div
                  className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed max-w-[90%] ${
                    m.role === 'user'
                      ? 'bg-[#198A00] text-white font-medium'
                      : 'bg-white border border-surface-border text-ebay-ink shadow-xs'
                  }`}
                >
                  {m.content}
                </div>
                {m.suggestions && m.suggestions.length > 0 && (
                  <div className="mt-2 space-y-1.5 w-full">
                    {m.suggestions.map((s) => (
                      <Link
                        key={s.href + s.title}
                        href={s.href}
                        onClick={() => setOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl bg-white border border-surface-border hover:border-[#198A00] p-2 transition shadow-xs"
                      >
                        {s.imageUrl ? (
                          <img
                            src={s.imageUrl}
                            alt={s.title}
                            className="h-11 w-14 rounded-lg object-cover shrink-0 bg-ebay-panel border border-surface-border"
                          />
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-ebay-ink line-clamp-1">{s.title}</span>
                            <span className="text-[11px] font-extrabold text-[#198A00] shrink-0">{s.priceLabel}</span>
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-ebay-muted">
                            {s.tag && (
                              <span className="rounded bg-ebay-panel px-1.5 py-0.5 font-semibold text-ebay-ink">
                                {s.tag}
                              </span>
                            )}
                            {s.subtitle && <span className="truncate">{s.subtitle}</span>}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {sending && (
              <div className="text-[11px] text-ebay-muted italic flex items-center gap-1.5">
                <MessageSquare className="h-3.5 w-3.5 animate-pulse text-[#198A00]" />
                Analysing live Solwezi, Manyama &amp; Kalumbila inventory...
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>

          {/* Smart Dynamic Follow-Up Chips (clean wrapped layout, no clunky scrollbar) */}
          <div className="px-3 py-2 bg-white border-t border-surface-border flex flex-wrap gap-1.5 shrink-0">
            {latestFollowUps.map((q) => (
              <button
                key={q}
                type="button"
                disabled={sending}
                onClick={() => void sendMessage(q)}
                className="rounded-full bg-ebay-panel hover:bg-trust-50 hover:text-[#198A00] border border-transparent hover:border-[#198A00]/30 px-2.5 py-1 text-[10px] font-semibold text-ebay-ink transition disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="p-2.5 bg-white border-t border-surface-border flex items-center gap-2 shrink-0"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask AI to compare rents, size solar, or refine..."
              className="flex-1 rounded-full border border-surface-border px-3.5 py-2 text-xs focus:outline-none focus:border-[#198A00]"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="rounded-full bg-[#198A00] hover:bg-[#147000] text-white p-2 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
