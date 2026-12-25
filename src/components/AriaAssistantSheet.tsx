import { ArrowUpRight, RotateCcw, Send, User, X } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
const kavindiAvatarImg = '/assets/aistudio/file_00000000501c9211b13d855d14c510b8_e7cd02f7.png';
import { ExchangeRateState, KavindiProfileState, WealthState } from '../types';
import {
  AriaAction,
  AriaAppSnapshot,
  AriaConversationContext,
  AriaMessage,
  processAriaCommand,
} from '../utils/ariaAssistantEngine';
import { getTodayISO } from '../utils/dateUtils';
import { formatCurrency, useCurrencySync } from '../utils/exchangeRate';
import { haptics } from '../utils/haptics';
import { computeNetWorthUsd, createDefaultKavindiProfileState } from '../utils/wealthEngine';
import { useBodyScrollLock } from './FluidControls';
import { KavindiProfileSheet } from './KavindiProfileSheet';

interface AriaAssistantSheetProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  snapshot: AriaAppSnapshot;
  onExecuteAction: (action: AriaAction) => string | null;
  hideLauncher?: boolean;
  kavindiProfile?: KavindiProfileState;
  wealth?: WealthState;
  fxRate?: ExchangeRateState;
  todayISO?: string;
  onUpdateKavindiSalary?: (usd: number) => void;
  onToggleKavindiAutoPay?: () => void;
  onPayKavindiSalary?: () => { ok: boolean; message: string };
  onGiveKavindiBonus?: (amountUsd: number) => { ok: boolean; message: string };
}

const INITIAL_ARIA_GREETING: AriaMessage = {
  id: 'aria-welcome',
  role: 'aria',
  title: "Ayubowan, I'm Kavindi",
  text: 'I control your entire app 100% offline — classes, 4-day revise loops, timetable, tasks, papers, goals, tutors, Wealth Hub, shop, abilities, cosmetics, currency, appearance, and factory reset. I remember our conversation, catch typos, check overlaps, and execute multi-action sentences in one tap.',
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
  'When am I free today?',
  'Create class Bio Revision with Kasun Mon and Fri 4pm to 6pm',
  'Generate 4-day revise loop for Bio',
  'What if I skip Friday Bio?',
  'Fix my overloaded week',
  'Buy Honda Fit',
  'Switch to LKR',
  'Delete all classes',
  'Make Friday Bio biweekly',
  'My Net Worth',
  'Open Forbes list',
  'Pay Kavindi salary',
  'Lock phone 45m',
  'Factory reset',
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
  kavindiProfile,
  wealth,
  fxRate,
  todayISO,
  onUpdateKavindiSalary,
  onToggleKavindiAutoPay,
  onPayKavindiSalary,
  onGiveKavindiBonus,
}: AriaAssistantSheetProps) {
  useCurrencySync();
  useBodyScrollLock(open);

  const [messages, setMessages] = useState<AriaMessage[]>([INITIAL_ARIA_GREETING]);
  const [input, setInput] = useState('');
  const [consumedButtons, setConsumedButtons] = useState<Record<string, boolean>>({});
  const [profileOpen, setProfileOpen] = useState(false);
  const [chatContext, setChatContext] = useState<AriaConversationContext | undefined>(undefined);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const resolvedKavindi = kavindiProfile ?? createDefaultKavindiProfileState(todayISO);
  const resolvedTodayISO = todayISO ?? getTodayISO();
  const userNetWorthUsd = wealth ? computeNetWorthUsd(wealth) : 0;

  useEffect(() => {
    if (!open) {
      setProfileOpen(false);
      return;
    }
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
    const ariaReply = processAriaCommand(trimmed, snapshot, new Date(), chatContext);
    if (ariaReply.nextContext) {
      setChatContext(ariaReply.nextContext);
    }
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
    setChatContext(undefined);
  };

  return (
    <>
      {/* Sculpted Arctic Liquid-Glass Floating Assistant Capsule */}
      {!open && !hideLauncher && (
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onOpen();
          }}
          aria-label="Open Kavindi Offline Assistant"
          className="kavindi-floating-launcher ios-glass-strong group fixed bottom-[max(5.35rem,calc(env(safe-area-inset-bottom)+4.6rem))] right-3.5 z-[39] flex min-h-[50px] items-center gap-2.5 overflow-hidden rounded-full border border-white/70 bg-white/80 py-1.5 pl-1.5 pr-2 text-left text-[#07142B] shadow-[0_14px_34px_rgba(7,20,43,0.14),0_2px_10px_rgba(37,99,235,0.12),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-2xl transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-blue-400/50 hover:shadow-[0_18px_40px_rgba(7,20,43,0.18),0_4px_16px_rgba(14,165,233,0.18),inset_0_1px_0_rgba(255,255,255,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 active:translate-y-0 active:scale-[0.97] dark:border-sky-300/25 dark:bg-[#07183B]/84 dark:text-white dark:shadow-[0_16px_40px_rgba(0,0,0,0.52),0_2px_16px_rgba(56,189,248,0.14),inset_0_1px_0_rgba(255,255,255,0.14)] dark:hover:border-cyan-300/45 sm:right-6"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent dark:via-cyan-300/55"
          />
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-blue-500/20 to-cyan-400/20 ring-1 ring-blue-500/35 shadow-sm transition-transform duration-300 group-hover:scale-[1.04] dark:ring-cyan-300/45">
            <img
              src={kavindiAvatarImg}
              alt="Kavindi"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-[50%_22%]"
            />
          </span>
          <span className="flex flex-col pr-0.5 leading-none">
            <span className="font-brand text-[12.5px] font-bold tracking-[-0.015em] text-[#07142B] dark:text-white">
              Kavindi
            </span>
            <span className="mt-[3px] text-[9.5px] font-medium tracking-[0.04em] text-[#0B234A]/65 dark:text-sky-200/75">
              Assistant
            </span>
          </span>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600/[0.08] text-blue-700 transition-all duration-300 group-hover:bg-blue-600/15 dark:bg-white/[0.1] dark:text-cyan-300 dark:group-hover:bg-cyan-400/20">
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-[1px] group-hover:-translate-y-[1px]" />
          </span>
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

            <div className="ios-glass-modal animate-water-bubble-in relative z-10 flex h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[30px] border border-white/45 shadow-2xl dark:border-sky-300/20 sm:h-[82dvh] sm:rounded-[32px]">
              {/* Header with Kavindi's portrait, Profile tap target & subtitle */}
              <header className="ios-glass-topbar flex items-center justify-between gap-3 border-b border-white/30 px-4 py-3 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setProfileOpen(true);
                  }}
                  className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 rounded-2xl py-0.5 text-left transition hover:opacity-85"
                  aria-label="Open Kavindi profile and salary settings"
                >
                  <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-blue-500/20 to-cyan-400/20 ring-1 ring-blue-500/40 shadow-sm dark:ring-cyan-300/45">
                    <img
                      src={kavindiAvatarImg}
                      alt="Kavindi profile photo"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-[50%_22%]"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-brand truncate text-sm font-bold text-[#07142B] dark:text-white">
                      {resolvedKavindi.fullName}
                    </h2>
                    <p className="truncate text-[11px] font-medium tabular-nums text-[#0B234A]/68 dark:text-sky-200/78">
                      {formatCurrency(resolvedKavindi.dailySalaryUsd, {
                        mode: wealth?.currencyMode,
                        rate: fxRate?.usdToLkr,
                      })}
                      /day · View profile
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      setProfileOpen(true);
                    }}
                    title="Kavindi Profile & Salary"
                    aria-label="View Kavindi profile"
                    className="ios-glass-control tactile-press flex h-10 w-10 items-center justify-center rounded-full text-blue-700 dark:text-cyan-300"
                  >
                    <User className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleResetChat}
                    title="Clear conversation"
                    aria-label="Clear conversation"
                    className="ios-glass-control flex h-10 w-10 items-center justify-center rounded-full text-[#0B234A]/80 dark:text-sky-100"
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
                    className="ios-glass-control flex h-10 w-10 items-center justify-center rounded-full text-[#07142B] dark:text-white"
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
                        className="mt-1 h-7 w-7 shrink-0 rounded-full object-cover object-[50%_22%] ring-1 ring-blue-400/40 dark:ring-cyan-300/40"
                      />
                      <div className="ios-glass-tile max-w-[86%] space-y-2.5 rounded-[22px] rounded-tl-md p-3.5 text-xs text-[#07142B] dark:text-white">
                        {msg.title && (
                          <p className="text-[11px] font-bold tracking-[0.04em] text-blue-700 dark:text-cyan-300">
                            {msg.title}
                          </p>
                        )}
                        <p className="whitespace-pre-line leading-relaxed text-[#0B234A]/90 dark:text-sky-100/95">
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

              {/* Suggestion chips + Active Memory Indicator + Prompt composer */}
              <div className="border-t border-white/25 bg-white/20 px-3.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-2.5 dark:border-white/10 dark:bg-black/25">
                {chatContext?.lastActionLabel && (
                  <div className="mb-1.5 flex items-center justify-between gap-2 rounded-full border border-blue-400/25 bg-blue-500/[0.08] px-2.5 py-1 text-[10px] font-medium text-blue-800 dark:border-cyan-300/20 dark:bg-cyan-400/[0.08] dark:text-cyan-200">
                    <span className="truncate">Remembering: {chatContext.lastActionLabel}</span>
                    <button
                      type="button"
                      onClick={() => setChatContext(undefined)}
                      aria-label="Clear conversation memory"
                      className="shrink-0 font-bold opacity-70 hover:opacity-100"
                    >
                      ×
                    </button>
                  </div>
                )}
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
                    className="tactile-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-cyan-400 via-blue-500 to-blue-700 text-white shadow-md transition disabled:opacity-40"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            </div>
          </div>,
          document.body,
        )}

      <KavindiProfileSheet
        open={open && profileOpen}
        onClose={() => setProfileOpen(false)}
        onFocusChat={() => {
          window.setTimeout(() => inputRef.current?.focus(), 100);
        }}
        avatarSrc={kavindiAvatarImg}
        kavindi={resolvedKavindi}
        userLiquidCashUsd={wealth?.liquidCashUsd ?? 0}
        userNetWorthUsd={userNetWorthUsd}
        currencyMode={wealth?.currencyMode ?? 'usd'}
        usdToLkr={fxRate?.usdToLkr ?? null}
        todayISO={resolvedTodayISO}
        onUpdateDailySalary={onUpdateKavindiSalary ?? (() => {})}
        onToggleAutoPay={onToggleKavindiAutoPay ?? (() => {})}
        onPaySalaryToday={
          onPayKavindiSalary ?? (() => ({ ok: false, message: 'Payroll unavailable' }))
        }
        onGiveBonus={
          onGiveKavindiBonus ?? (() => ({ ok: false, message: 'Bonus unavailable' }))
        }
      />
    </>
  );
}
