'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Bot, MessageSquare, Send, Sparkles, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface ChatSuggestion {
  title: string;
  href: string;
  priceLabel: string;
  tag?: string;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  suggestions?: ChatSuggestion[];
}

const QUICK_PROMPTS = [
  '2-bed house in Mushitala under K6000',
  '5kVA solar inverter in Solwezi',
  'Hire a carpenter or welder',
  'How does SecureTrade verification work?',
];

export function AiChatWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Muli shani! I am your AI Shopping, Property & Trades Assistant. Ask me to find items, Solwezi/Manyama rentals, or local artisans — in plain English!',
    },
  ]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    const nextHistory: ChatMessage[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setSending(true);
    try {
      const res = await apiFetch<{ reply: string; suggestions?: ChatSuggestion[] }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.data.reply,
          suggestions: res.data.suggestions ?? [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'Sorry, I could not reach the AI assistant right now. Please try again in a moment.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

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
        <div className="w-[340px] sm:w-[390px] max-h-[540px] rounded-3xl bg-white border border-surface-border shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-r from-[#111111] via-[#198A00] to-[#EF7D00] text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5" />
              <div>
                <p className="text-xs font-extrabold leading-tight">AI Shopping &amp; Property Concierge</p>
                <p className="text-[10px] text-white/85">Grounded in live Solwezi, Manyama &amp; Kalumbila data</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI Assistant"
              className="p-1 rounded-full hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-ebay-panel/40 max-h-[340px]">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`rounded-2xl px-3.5 py-2 text-xs leading-relaxed max-w-[88%] ${
                    m.role === 'user'
                      ? 'bg-[#198A00] text-white font-medium'
                      : 'bg-white border border-surface-border text-ebay-ink shadow-sm'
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
                        className="block rounded-xl bg-white border border-surface-border hover:border-[#198A00] px-3 py-2 transition shadow-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-ebay-ink line-clamp-1">{s.title}</span>
                          <span className="text-[11px] font-extrabold text-[#198A00] shrink-0">{s.priceLabel}</span>
                        </div>
                        {s.tag && <span className="text-[10px] text-ebay-muted">{s.tag}</span>}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {sending && (
              <div className="text-[11px] text-ebay-muted italic flex items-center gap-1">
                <MessageSquare className="h-3 w-3 animate-pulse" /> Searching live Zambian listings...
              </div>
            )}
          </div>

          {/* Quick Prompts */}
          <div className="px-3 py-2 bg-white border-t border-surface-border flex gap-1.5 overflow-x-auto">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendMessage(q)}
                className="shrink-0 rounded-full bg-ebay-panel hover:bg-trust-50 hover:text-[#198A00] px-2.5 py-1 text-[10px] font-semibold text-ebay-ink transition"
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
            className="p-2.5 bg-white border-t border-surface-border flex items-center gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask AI for products, houses, or trades..."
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
