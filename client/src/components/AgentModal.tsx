import { Bell, Bot, Loader2, Send, Trash2, X } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { useModalFocus } from '../hooks/useModalFocus';
import { api } from '../lib/api';
import { convert, formatPrice } from '../lib/format';
import type { AgentContextPayload, CoinView, Currency, PriceAlert } from '../types';
import { INSIGHT_QUESTIONS } from './ActionBar';

export type AgentTab = 'chat' | 'alerts';

interface AgentModalProps {
  initialTab: AgentTab;
  initialQuestion: string | null;
  initialContext?: AgentContextPayload;
  coins: CoinView[];
  alerts: PriceAlert[];
  currency: Currency;
  usdBrl: number | null;
  onAddAlert: (a: Omit<PriceAlert, 'id' | 'createdAt' | 'triggeredAt'>) => void;
  onRemoveAlert: (id: string) => void;
  onClose: () => void;
}

interface Message {
  id: number;
  role: 'user' | 'agent';
  text: string;
  error?: boolean;
}

/** Markdown mínimo: **negrito**, _itálico_ e linhas com "• " */
function renderInline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|_[^_]+_)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i} className="font-semibold text-text">{part.slice(2, -2)}</strong>;
    if (part.startsWith('_') && part.endsWith('_') && part.length > 2) return <em key={i} className="text-muted">{part.slice(1, -1)}</em>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

function AgentText({ text }: { text: string }) {
  return (
    <div className="space-y-1">
      {text.split('\n').map((line, i) =>
        line.trim() === '' ? (
          <div key={i} className="h-1.5" />
        ) : line.startsWith('• ') ? (
          <p key={i} className="flex gap-2 pl-1">
            <span className="text-accent">•</span>
            <span>{renderInline(line.slice(2))}</span>
          </p>
        ) : (
          <p key={i}>{renderInline(line)}</p>
        ),
      )}
    </div>
  );
}

let nextId = 1;

export function AgentModal({ initialTab, initialQuestion, initialContext, coins, alerts, currency, usdBrl, onAddAlert, onRemoveAlert, onClose }: AgentModalProps) {
  const [tab, setTab] = useState<AgentTab>(initialTab);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: nextId++,
      role: 'agent',
      text: 'Olá! Sou o **Agente Analista** do CriptoRadar. Respondo com os dados do painel neste momento: preços, RSI, médias, Medo & Ganância, futuros e notícias. Pergunte, por exemplo, "como está o bitcoin?".',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const askedInitial = useRef(false);

  // Formulário de alerta
  const [alertSymbol, setAlertSymbol] = useState(coins[0]?.symbol ?? 'BTCUSDT');
  const [condition, setCondition] = useState<'above' | 'below'>('above');
  const selected = coins.find((c) => c.symbol === alertSymbol);
  const liveUsd = selected?.ticker?.price ?? null;
  const liveDisplay = convert(liveUsd, currency, usdBrl);
  const [targetPrice, setTargetPrice] = useState('');
  const [alertError, setAlertError] = useState<string | null>(null);

  useModalFocus(dialogRef, onClose);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    setTab('chat');
    setMessages((m) => [...m, { id: nextId++, role: 'user', text: q }]);
    setInput('');
    setBusy(true);
    try {
      const reply = await api.agent(q, initialContext);
      setMessages((m) => [...m, { id: nextId++, role: 'agent', text: reply.answer }]);
    } catch (err) {
      setMessages((m) => [...m, { id: nextId++, role: 'agent', text: (err as Error).message, error: true }]);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (initialQuestion && !askedInitial.current) {
      askedInitial.current = true;
      ask(initialQuestion);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuestion]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy]);

  useEffect(() => {
    if (liveDisplay && targetPrice === '') setTargetPrice(String(Number(liveDisplay.toPrecision(6))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alertSymbol, liveDisplay != null, currency]);

  const submitAlert = () => {
    const raw = Number(targetPrice.replace(',', '.'));
    if (!selected || !Number.isFinite(raw) || raw <= 0) {
      setAlertError('Informe um preço-alvo válido maior que zero.');
      return;
    }
    const priceUsd = currency === 'BRL' ? (usdBrl && usdBrl > 0 ? raw / usdBrl : null) : raw;
    if (priceUsd == null || !Number.isFinite(priceUsd) || priceUsd <= 0) {
      setAlertError('Aguardando cotação USD/BRL para converter o alerta.');
      return;
    }
    setAlertError(null);
    onAddAlert({ symbol: selected.symbol, base: selected.base, condition, price: priceUsd });
    setTargetPrice('');
  };

  const pending = alerts.filter((a) => a.triggeredAt == null);
  const done = alerts.filter((a) => a.triggeredAt != null);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label="Agente Analista"
    >
      <div ref={dialogRef} className="flex h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-line bg-card shadow-2xl sm:h-[680px] sm:rounded-2xl">
        <header className="flex items-center gap-2.5 border-b border-line/70 px-4 py-3">
          <Bot size={18} className="text-accent" />
          <div className="flex-1">
            <h2 className="text-sm font-semibold">Agente Analista</h2>
            <p className="text-[11px] text-muted">Respostas com os dados ao vivo do painel</p>
          </div>
          <div className="flex rounded-lg border border-line/70 bg-bg p-0.5 text-xs font-semibold">
            <button type="button" onClick={() => setTab('chat')} className={`rounded-md px-3 py-1 ${tab === 'chat' ? 'bg-card-hover text-accent' : 'text-muted'}`}>
              Perguntar
            </button>
            <button type="button" onClick={() => setTab('alerts')} className={`flex items-center gap-1 rounded-md px-3 py-1 ${tab === 'alerts' ? 'bg-card-hover text-accent' : 'text-muted'}`}>
              <Bell size={12} /> Alertas {pending.length > 0 && `(${pending.length})`}
            </button>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-2 text-muted hover:bg-card-hover hover:text-text">
            <X size={18} />
          </button>
        </header>

        {tab === 'chat' ? (
          <>
            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
              {messages.map((m) => (
                <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      m.role === 'user' ? 'rounded-br-sm bg-accent text-bg' : m.error ? 'rounded-bl-sm bg-down/10 text-down' : 'rounded-bl-sm bg-bg/70 text-text/90'
                    }`}
                  >
                    {m.role === 'agent' && !m.error ? <AgentText text={m.text} /> : m.text}
                  </div>
                </div>
              ))}
              {busy && (
                <div className="flex items-center gap-2 text-xs text-muted">
                  <Loader2 size={14} className="animate-spin text-accent" /> Analisando os dados...
                </div>
              )}
            </div>

            <div className="flex gap-1.5 overflow-x-auto border-t border-line/70 px-4 py-2 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible">
              {INSIGHT_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={busy}
                  onClick={() => ask(q)}
                  className="shrink-0 rounded-md border border-line/80 bg-bg/40 px-2.5 py-1 text-[11px] text-muted transition-colors hover:border-accent/60 hover:text-text disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              className="flex gap-2 border-t border-line p-3"
              onSubmit={(e) => {
                e.preventDefault();
                ask(input);
              }}
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Pergunte sobre o mercado ou uma moeda (ex.: como está a solana?)"
                maxLength={500}
                className="flex-1 rounded-lg border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent/60"
              />
              <button type="submit" disabled={busy || !input.trim()} className="flex items-center gap-1 rounded-lg bg-accent px-4 text-sm font-semibold text-bg disabled:opacity-50">
                <Send size={15} />
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 space-y-5 overflow-y-auto p-4">
            <div className="rounded-xl border border-line bg-bg/40 p-4">
              <h3 className="mb-3 text-sm font-semibold">Novo alerta de preço</h3>
              <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr_auto]">
                <select
                  value={alertSymbol}
                  onChange={(e) => {
                    setAlertSymbol(e.target.value);
                    setTargetPrice('');
                  }}
                  className="rounded-lg border border-line bg-card px-3 py-2 text-sm outline-none focus:border-accent/60"
                >
                  {coins.map((c) => (
                    <option key={c.symbol} value={c.symbol}>
                      {c.base} — {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as 'above' | 'below')}
                  className="rounded-lg border border-line bg-card px-3 py-2 text-sm outline-none focus:border-accent/60"
                >
                  <option value="above">subir acima de</option>
                  <option value="below">cair abaixo de</option>
                </select>
                <label className="flex items-center gap-2 rounded-lg border border-line bg-card px-3 text-sm focus-within:border-accent/60">
                  <span className="text-muted">{currency === 'BRL' ? 'R$' : 'US$'}</span>
                  <input
                    value={targetPrice}
                    onChange={(e) => {
                      setTargetPrice(e.target.value);
                      if (alertError) setAlertError(null);
                    }}
                    inputMode="decimal"
                    className="w-full bg-transparent py-2 outline-none"
                    aria-label={currency === 'BRL' ? 'Preço-alvo em reais' : 'Preço-alvo em dólares'}
                  />
                </label>
                <button type="button" onClick={submitAlert} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-bg">
                  Criar
                </button>
              </div>
              {alertError && <p className="mt-2 text-xs text-down">{alertError}</p>}
              <p className="mt-2 text-xs text-muted">
                Preço agora: <span className="tabular text-text">{formatPrice(liveDisplay, currency)}</span>. O alerta fica salvo neste navegador e dispara com
                a página aberta (com aviso na tela e notificação do sistema, se você permitir).
              </p>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold">Ativos ({pending.length})</h3>
              {pending.length === 0 ? (
                <p className="text-xs text-muted">Nenhum alerta ativo.</p>
              ) : (
                <ul className="space-y-1.5">
                  {pending.map((a) => (
                    <li key={a.id} className="flex items-center gap-3 rounded-lg bg-bg/40 px-3 py-2 text-sm">
                      <Bell size={14} className="text-accent" />
                      <span className="flex-1">
                        <strong>{a.base}</strong> {a.condition === 'above' ? 'subir acima de' : 'cair abaixo de'}{' '}
                        <span className="tabular">{formatPrice(convert(a.price, currency, usdBrl), currency)}</span>
                      </span>
                      <button type="button" onClick={() => onRemoveAlert(a.id)} aria-label="Remover alerta" className="rounded p-1 text-muted hover:text-down">
                        <Trash2 size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {done.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-semibold text-muted">Disparados</h3>
                <ul className="space-y-1.5">
                  {done.slice(0, 10).map((a) => (
                    <li key={a.id} className="flex items-center gap-3 rounded-lg px-3 py-1.5 text-xs text-muted">
                      <span className="flex-1">
                        {a.base} {a.condition === 'above' ? '≥' : '≤'} {formatPrice(convert(a.price, currency, usdBrl), currency)} ·{' '}
                        {new Date(a.triggeredAt!).toLocaleString('pt-BR')}
                      </span>
                      <button type="button" onClick={() => onRemoveAlert(a.id)} aria-label="Apagar" className="rounded p-1 hover:text-down">
                        <Trash2 size={13} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
