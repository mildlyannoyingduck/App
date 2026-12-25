import { RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import kavindiAvatarImg from '../assets/images/kavindi_candid_portrait_1798211567319.jpg';
import {
  AriaAction,
  AriaAppSnapshot,
  AriaMessage,
  processAriaCommand,
} from '../utils/ariaAssistantEngine';
import { haptics } from '../utils/haptics';
import { useBodyScrollLock } from './FluidControls';

interface AriaAssistantSheetProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  snapshot: AriaAppSnapshot;
  onExecuteAction: (action: AriaAction) => string | null;
  hideLauncher?: boolean;
}

const INITIAL_ARIA_GREETING: AriaMessage = {
  id: 'aria-welcome',
  role: 'aria',
  title: "Ayubowan, I'm Kavindi",
  text: 'Ask me for your study hours, projected weekly grade, a quick briefing, or tell me to add sessions, create a multi-season series, or clear your week — 100% offline.',
  buttons: [
    {
      id: 'welcome-br',
      label: 'Daily Briefing',
      tone: 'primary',
      action: { type: 'send-prompt', prompt: 'briefing' },
    },
    {
      id: 'welcome-hr',
      label: 'Hours This Week',
      tone: 'neutral',
      action: { type: 'send-prompt', prompt: 'how many hours have i studied this week' },
    },
    {
      id: 'welcome-pr',
      label: 'Projected Results',
      tone: 'neutral',
      action: { type: 'send-prompt', prompt: 'projected weekly results' },
    },
  ],
  timestampMs: Date.now(),
};

const QUICK_CHIPS = [
  'Briefing',
  'Hours this week',
  'Projected weekly results',
  'Add Bio series 10 sessions 2 seasons auto schedule',
  'Add physics 2am to 4am Tuesday this week',
  'Remove all sessions this week',
  'Lock phone 45m',
];

const STAT_ACCENT_CLASS: Record<'blue' | 'emerald' | 'amber' | 'rose' | 'cyan', string> = {
  blue: 'text-blue-700 dark:text-sky-200',
  emerald: 'text-emerald-700 dark:text-emerald-300',
  amber: 'text-amber-700 dark:text-amber-300',
  rose: 'text-rose-700 dark:text-rose-300',
  cyan: 'text-cyan-700 dark:text-cyan-300',
};

export function AriaAssistantSheet({
  open,
  onOpen,
  onClose,
  snapshot,
  onExecuteAction,
  hideLauncher = false,
}: AriaAssistantSheetProps) {
  useBodyScrollLock(open);

  const [messages, setMessages] = useState<AriaMessage[]>([INITIAL_ARIA_GREETING]);
  const [input, setInput] = useState('');
  const [consumedButtons, setConsumedButtons] = useState<Record<string, boolean>>({});
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
    return () => window.clearTimeout(t);
  }, [open, messages.length]);

  const submitPrompt = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    haptics.tap();
    const userMsg: AriaMessage = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      role: 'user',
      text: trimmed,
      timestampMs: Date.now(),
    };
    const ariaReply = processAriaCommand(trimmed, snapshot, new Date());
    setMessages((prev) => [...prev, userMsg, ariaReply]);
    setInput('');
  };

  const handleSubmitForm = (e: FormEvent) => {
    e.preventDefault();
    submitPrompt(input);
  };

  const handleClickActionButton = (msgId: string, btnId: string, action: AriaAction) => {
    haptics.tap();
    if (action.type === 'send-prompt') {
      submitPrompt(action.prompt);
      return;
    }

    setConsumedButtons((prev) => ({ ...prev, [`${msgId}:${btnId}`]: true }));
    const confirmationText = onExecuteAction(action);
    if (confirmationText) {
      haptics.success();
      setMessages((prev) => [
        ...prev,
        {
          id: `aria-done-${Date.now()}`,
          role: 'aria',
          text: confirmationText,
          timestampMs: Date.now(),
        },
      ]);
    }
  };

  const handleResetChat = () => {
    haptics.tick();
    setMessages([INITIAL_ARIA_GREETING]);
    setConsumedButtons({});
  };

  return (
    <>
      {/* Floating Aria Pill / Sparkle Trigger Button */}
      {!open && !hideLauncher && (
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onOpen();
          }}
          aria-label="Open Kavindi Offline Assistant"
          className="kavindi-floating-launcher ios-glass-strong tactile-press fixed bottom-[max(5.35rem,calc(env(safe-area-inset-bottom)+4.6rem))] right-3.5 z-[39] flex items-center gap-2 rounded-full border border-cyan-400/55 bg-white/75 py-1.5 pl-1.5 pr-3.5 text-xs font-bold text-[#07142B] shadow-[0_12px_30px_rgba(6,182,212,0.28),inset_0_1.5px_0_rgba(255,255,255,0.8)] backdrop-blur-2xl transition-all duration-200 hover:scale-[1.03] active:scale-95 dark:border-cyan-300/45 dark:bg-[#07183B]/80 dark:text-white sm:right-6"
        >
          <span className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-emerald-500/20 to-amber-500/20 ring-2 ring-cyan-400/80">
            <img
              src={kavindiAvatarImg}
              alt="Kavindi"
              referrerPolicy="no-referrer"
              className="h-full w-full scale-[1.12] object-cover object-[50%_22%]"
            />
          </span>
          <span className="tracking-tight">Kavindi</span>
          <Sparkles className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
        </button>
      )}

      {/* Full Chat Drawer Portal */}
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Kavindi Offline Assistant"
            className="fixed inset-0 z-[72] flex items-end justify-center bg-black/45 p-0 backdrop-blur-md sm:items-center sm:p-4"
          >
            <div
              onClick={onClose}
              aria-hidden="true"
              className="absolute inset-0"
            />

            <div className="ios-glass-modal animate-water-bubble-in relative z-10 flex h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[32px] border border-white/40 shadow-2xl dark:border-cyan-300/20 sm:h-[82dvh] sm:rounded-[34px]">
              {/* Header with Kavindi's portrait & subtitle */}
              <header className="ios-glass-topbar flex items-center justify-between gap-3 border-b border-white/25 px-4 py-3 dark:border-white/10">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-emerald-500/20 to-amber-500/20 ring-2 ring-cyan-400/75 shadow-md">
                    <img
                      src={kavindiAvatarImg}
                      alt="Kavindi profile photo"
                      referrerPolicy="no-referrer"
                      className="h-full w-full scale-[1.12] object-cover object-[50%_22%]"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="font-brand truncate text-sm font-bold text-[#07142B] dark:text-white">
                        Kavindi
                      </h2>
                      <Sparkles className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
                    </div>
                    <p className="truncate text-[11px] font-medium text-[#0B234A]/65 dark:text-sky-200/75">
                      Offline Study Assistant
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleResetChat}
                    title="Clear conversation"
                    aria-label="Clear conversation"
                    className="ios-glass-control flex h-9 w-9 items-center justify-center rounded-full text-[#0B234A]/75 dark:text-sky-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      onClose();
                    }}
                    aria-label="Close Kavindi"
                    className="ios-glass-control flex h-9 w-9 items-center justify-center rounded-full text-[#07142B] dark:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </header>

              {/* Conversation stream */}
              <div className="sheet-scroll flex-1 space-y-3 overflow-y-auto px-4 py-4">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  if (isUser) {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[82%] rounded-[22px] rounded-br-md bg-gradient-to-br from-blue-600 to-cyan-600 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-white shadow-md">
                          {msg.text}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.id} className="flex items-start gap-2.5">
                      <img
                        src={kavindiAvatarImg}
                        alt="Kavindi"
                        referrerPolicy="no-referrer"
                        className="mt-1 h-7 w-7 shrink-0 rounded-full object-cover object-[50%_22%] ring-1 ring-cyan-400/50"
                      />
                      <div className="ios-glass-tile max-w-[86%] space-y-2.5 rounded-[22px] rounded-tl-md p-3.5 text-xs text-[#07142B] dark:text-white">
                        {msg.title && (
                          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-blue-700 dark:text-cyan-300">
                            {msg.title}
                          </p>
                        )}
                        <p className="leading-relaxed text-[#0B234A]/90 dark:text-sky-100/95">
                          {msg.text}
                        </p>

                        {msg.stats && msg.stats.length > 0 && (
                          <div className="grid grid-cols-2 gap-1.5">
                            {msg.stats.map((st, sIdx) => (
                              <div
                                key={`${msg.id}-st-${sIdx}`}
                                className="rounded-xl border border-white/35 bg-white/40 px-2.5 py-1.5 dark:border-white/10 dark:bg-white/5"
                              >
                                <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#0B234A]/60 dark:text-sky-200/65">
                                  {st.label}
                                </p>
                                <p
                                  className={`mt-0.5 text-[11.5px] font-bold tabular-nums ${
                                    STAT_ACCENT_CLASS[st.accent ?? 'blue']
                                  }`}
                                >
                                  {st.value}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}

                        {msg.bullets && msg.bullets.length > 0 && (
                          <ul className="space-y-1 text-[11px] text-[#0B234A]/80 dark:text-sky-200/85">
                            {msg.bullets.map((b, bIdx) => (
                              <li key={`${msg.id}-b-${bIdx}`} className="leading-snug">
                                • {b}
                              </li>
                            ))}
                          </ul>
                        )}

                        {msg.buttons && msg.buttons.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {msg.buttons.map((btn) => {
                              const alreadyUsed = Boolean(consumedButtons[`${msg.id}:${btn.id}`]);
                              return (
                                <button
                                  key={btn.id}
                                  type="button"
                                  disabled={alreadyUsed}
                                  onClick={() => handleClickActionButton(msg.id, btn.id, btn.action)}
                                  className={`tactile-press inline-flex min-h-[34px] items-center rounded-full px-3 py-1 text-[11px] font-semibold transition disabled:opacity-45 ${
                                    btn.tone === 'primary'
                                      ? 'bg-gradient-to-b from-blue-500 to-blue-700 text-white shadow-sm dark:from-cyan-400 dark:to-blue-600'
                                      : btn.tone === 'danger'
                                        ? 'border border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-200'
                                        : 'ios-glass-control text-[#07142B] dark:text-sky-100'
                                  }`}
                                >
                                  {alreadyUsed ? `${btn.label} ✓` : btn.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={scrollEndRef} />
              </div>

              {/* Suggestion chips + Prompt composer */}
              <div className="border-t border-white/25 bg-white/20 px-3.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-2.5 dark:border-white/10 dark:bg-black/25">
                <div className="no-scrollbar mb-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {QUICK_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => submitPrompt(chip)}
                      className="ios-glass-control shrink-0 rounded-full px-3 py-1 text-[10.5px] font-semibold text-[#0B234A]/85 transition hover:bg-white/60 dark:text-sky-100"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleSubmitForm} className="flex items-center gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask Kavindi anything or tell her what to schedule..."
                    className="ios-glass-input min-w-0 flex-1 rounded-full px-4 py-2.5 text-xs font-medium text-[#07142B] outline-none placeholder:text-[#0B234A]/45 dark:text-white dark:placeholder:text-sky-200/45"
                  />
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    aria-label="Send message to Kavindi"
                    className="tactile-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-cyan-400 to-blue-600 text-white shadow-md disabled:opacity-40"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
