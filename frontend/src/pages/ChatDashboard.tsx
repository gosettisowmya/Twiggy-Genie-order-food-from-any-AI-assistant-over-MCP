import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Leaf,
  Loader2,
  Plus,
  Send,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api';
import { DishCard } from '../components/DishCard';
import { GenieAvatar } from '../components/GenieAvatar';
import { LiveCartPanel } from '../components/LiveCartPanel';
import { ToolTracePanel } from '../components/ToolTracePanel';
import { Toast, type ToastMessage } from '../components/Toast';
import type {
  Cart,
  ChatMessage,
  ChatSession,
  Dish,
  Order,
  PageRoute,
  ToolTraceItem,
  UserProfile,
} from '../types';

const SUGGESTED_PROMPTS = [
  'Find spicy vegetarian food under ₹300',
  'Suggest something from my previous orders',
  'Light Jain lunch',
  'Show my cart',
  'Track my last order',
];

interface ChatDashboardProps {
  user: UserProfile;
  cart: Cart | null;
  onCartChange: (cart: Cart) => void;
  onNavigate: (r: PageRoute) => void;
  onOpenOrder: (orderId: string) => void;
}

function renderBoldMarkdown(text: string) {
  // Simple safe markdown for **bold** and `code`
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((p, idx) => {
    if (p.startsWith('**') && p.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold text-slate-900">
          {p.slice(2, -2)}
        </strong>
      );
    }
    if (p.startsWith('`') && p.endsWith('`')) {
      return (
        <code key={idx} className="px-1.5 py-0.5 rounded bg-twiggy-100 text-twiggy-800 font-mono text-xs">
          {p.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{p}</React.Fragment>;
  });
}

export const ChatDashboard: React.FC<ChatDashboardProps> = ({
  user,
  cart,
  onCartChange,
  onNavigate,
  onOpenOrder,
}) => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState('');
  const [streamTrace, setStreamTrace] = useState<ToolTraceItem[]>([]);
  const [engineMode, setEngineMode] = useState<string>('local_nlu_fallback');
  const [engineWarning, setEngineWarning] = useState<string | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [busyDishId, setBusyDishId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .chatEngine()
      .then((e) => {
        setEngineMode(e.mode);
        setEngineWarning(e.warning || null);
      })
      .catch(() => {});
    api.listSessions().then((list) => {
      setSessions(list);
      if (list.length > 0 && !activeSessionId) {
        setActiveSessionId(list[0].id);
        api.getSessionMessages(list[0].id).then(setMessages).catch(() => {});
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, streamText, streaming]);

  const startNewChat = () => {
    setActiveSessionId(null);
    setMessages([]);
    setStreamText('');
    setStreamTrace([]);
    setToast(null);
  };

  const selectSession = async (id: string) => {
    setActiveSessionId(id);
    setToast(null);
    try {
      const msgs = await api.getSessionMessages(id);
      setMessages(msgs);
    } catch {
      setMessages([]);
    }
  };

  const removeSession = async (id: string) => {
    await api.deleteSession(id).catch(() => {});
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) startNewChat();
  };

  const sendMessage = async (textOverride?: string) => {
    const msgText = (textOverride ?? input).trim();
    if (!msgText || streaming) return;
    setInput('');
    setToast(null);

    const tempUserMsg: ChatMessage = {
      id: `tmp-${Date.now()}`,
      session_id: activeSessionId || 'new',
      role: 'user',
      content: msgText,
      tool_trace: [],
      cards: [],
      quick_replies: [],
      meta: {},
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMsg]);
    setStreaming(true);
    setStreamText('');
    setStreamTrace([]);

    try {
      let sid = activeSessionId;
      await api.streamChat(msgText, sid, {
        onSession: (newSid) => {
          sid = newSid;
          setActiveSessionId(newSid);
        },
        onToolTrace: (trace) => {
          setStreamTrace((prev) => [...prev, trace]);
        },
        onToken: (piece) => {
          setStreamText((prev) => prev + piece);
        },
        onDone: (payload) => {
          setMessages((prev) => [...prev, payload.message]);
          onCartChange(payload.cart);
          setActiveSessionId(payload.session_id);
          api.listSessions().then(setSessions).catch(() => {});
        },
      });
    } catch (err: any) {
      setToast({ type: 'err', text: err.message || 'Could not reach Twiggy Genie.' });
    } finally {
      setStreaming(false);
      setStreamText('');
      setStreamTrace([]);
    }
  };

  const handleAddDish = async (dish: Dish) => {
    setBusyDishId(dish.id);
    setToast(null);
    try {
      const updated = await api.addToCart(dish.id, 1, false);
      onCartChange(updated);
      setToast({ type: 'ok', text: `Added ${dish.name} to cart (₹${updated.total} total)` });
    } catch (err: any) {
      if (err.code === 'restaurant_mismatch') {
        const confirmed = window.confirm(`${err.message}\n\nReplace cart with ${dish.restaurant_name}?`);
        if (confirmed) {
          const updated = await api.addToCart(dish.id, 1, true);
          onCartChange(updated);
          setToast({ type: 'ok', text: `Added ${dish.name} to cart (₹${updated.total} total)` });
        }
      } else {
        setToast({ type: 'err', text: err.message || 'Could not add dish.' });
      }
    } finally {
      setBusyDishId(null);
    }
  };

  const handleUpdateQty = async (dishId: string, qty: number) => {
    try {
      const updated = await api.updateCartItem(dishId, qty);
      onCartChange(updated);
    } catch (err: any) {
      setToast({ type: 'err', text: err.message });
    }
  };

  const handleRemove = async (dishId: string) => {
    try {
      const updated = await api.removeCartItem(dishId);
      onCartChange(updated);
    } catch (err: any) {
      setToast({ type: 'err', text: err.message });
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] lg:h-screen flex flex-col">
      {/* Top Chat Header */}
      <header className="bg-white border-b border-twiggy-100 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <GenieAvatar size="md" />
          <div className="min-w-0">
            <h1 className="font-extrabold text-slate-900 text-base leading-tight">Twiggy Genie</h1>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                <span className="w-2 h-2 rounded-full bg-emerald-500" /> Online
              </span>
              <span className="hidden sm:inline text-slate-300">•</span>
              <span className="hidden sm:inline truncate">
                {engineMode === 'gemini' ? 'Gemini Tool-Calling' : 'MCP Local NLU Agent'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
            <Leaf className="w-3.5 h-3.5" />
            {user.diet === 'veg' ? 'Veg' : user.diet === 'jain' ? 'Jain' : user.diet === 'egg' ? 'Egg' : 'Non-Veg'}
          </span>
          {user.allergens.length > 0 && (
            <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              No {user.allergens.join(', ')}
            </span>
          )}
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="lg:hidden relative inline-flex items-center justify-center w-9 h-9 rounded-xl bg-twiggy-50 text-twiggy-700"
            aria-label="Open live cart"
          >
            <ShoppingCart className="w-4 h-4" />
            {(cart?.item_count || 0) > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-twiggy-600 text-white text-[10px] font-bold flex items-center justify-center">
                {cart?.item_count}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={startNewChat}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-twiggy-50 hover:bg-twiggy-100 text-twiggy-700 text-xs font-bold transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> New Chat
          </button>
        </div>
      </header>

      {engineWarning && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-1.5 flex items-center justify-center gap-2 text-[11px] font-semibold text-amber-800 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{engineWarning}</span>
        </div>
      )}

      {/* Main 3-column desktop grid: Chat + Right Live Cart */}
      <div className="flex-1 min-h-0 grid lg:grid-cols-12 gap-4 p-4 max-w-[1440px] w-full mx-auto">
        {/* Chat Column */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col min-h-0 bg-white rounded-2xl border border-twiggy-100 shadow-card overflow-hidden">
          {/* Session pills bar */}
          {sessions.length > 0 && (
            <div className="px-4 py-2 border-b border-slate-100 flex items-center gap-2 overflow-x-auto bg-[#FAF9FE] shrink-0">
              {sessions.slice(0, 6).map((s) => (
                <div
                  key={s.id}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 border transition-colors ${
                    activeSessionId === s.id
                      ? 'bg-twiggy-600 text-white border-twiggy-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-twiggy-300'
                  }`}
                >
                  <button type="button" onClick={() => selectSession(s.id)} className="max-w-[130px] truncate">
                    {s.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSession(s.id)}
                    className="opacity-70 hover:opacity-100"
                    title="Delete chat"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Messages Scroll Area */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {messages.length === 0 && !streaming && (
              <div className="max-w-lg mx-auto text-center py-8 space-y-4">
                <div className="flex justify-center">
                  <GenieAvatar size="hero" className="max-w-[140px]" />
                </div>
                <h2 className="text-xl font-extrabold text-slate-900">
                  Hi {user.full_name.split(' ')[0]}! What are you craving in {user.city}?
                </h2>
                <p className="text-sm text-slate-500">
                  I automatically enforce your <strong>{user.diet}</strong> preference
                  {user.allergens.length > 0 ? `, exclude ${user.allergens.join(', ')}` : ''}, and keep your default budget of{' '}
                  <strong>₹{user.default_budget}</strong> in mind.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {SUGGESTED_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt)}
                      className="px-3.5 py-2 rounded-full bg-twiggy-50 hover:bg-twiggy-100 border border-twiggy-200 text-twiggy-700 text-xs font-semibold transition-colors"
                    >
                      <Sparkles className="w-3 h-3 inline mr-1" />
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start items-start gap-2.5'}`}>
                {m.role === 'assistant' && <GenieAvatar size="sm" className="mt-1" />}
                <div className={`max-w-[88%] sm:max-w-[78%] ${m.role === 'user' ? '' : 'w-full'}`}>
                  <div
                    className={`px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-line ${
                      m.role === 'user'
                        ? 'bg-gradient-to-br from-twiggy-600 to-twiggy-700 text-white rounded-br-sm shadow-glow'
                        : 'bg-[#F4F2FA] text-slate-800 rounded-tl-sm border border-twiggy-100'
                    }`}
                  >
                    {m.role === 'user' ? m.content : renderBoldMarkdown(m.content)}
                  </div>

                  {/* Inline Cards */}
                  {m.cards && m.cards.length > 0 && (
                    <div className="mt-2.5 space-y-2.5">
                      {m.cards.map((card, cIdx) => {
                        if (card.type === 'dish') {
                          return (
                            <DishCard
                              key={cIdx}
                              dish={card.data}
                              compact
                              busy={busyDishId === card.data.id}
                              onAdd={handleAddDish}
                            />
                          );
                        }
                        if (card.type === 'preview') {
                          const p = card.data;
                          return (
                            <div
                              key={cIdx}
                              className="rounded-2xl bg-white border-2 border-twiggy-200 p-4 shadow-card space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <h4 className="font-extrabold text-sm text-slate-900">Order Preview • {p.restaurant_name}</h4>
                                <span className="px-2 py-0.5 rounded bg-twiggy-100 text-twiggy-800 font-mono text-[11px] font-bold">
                                  {p.confirmation_id}
                                </span>
                              </div>
                              <div className="text-xs text-slate-600 space-y-1">
                                {p.items?.map((i: any) => (
                                  <div key={i.dish_id} className="flex justify-between">
                                    <span>
                                      {i.quantity} × {i.name}
                                    </span>
                                    <span className="font-semibold">₹{i.line_total}</span>
                                  </div>
                                ))}
                                <div className="pt-1.5 border-t border-slate-100 flex justify-between font-extrabold text-slate-900 text-sm">
                                  <span>Total (incl. delivery & GST)</span>
                                  <span>₹{p.total}</span>
                                </div>
                              </div>
                              {p.requires_high_value_confirm && (
                                <p className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                                  Order exceeds ₹2,000 — explicit extra confirmation required.
                                </p>
                              )}
                            </div>
                          );
                        }
                        if (card.type === 'order') {
                          const o = card.data;
                          return (
                            <div
                              key={cIdx}
                              className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3">
                                <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
                                <div className="text-xs">
                                  <p className="font-extrabold text-emerald-900 text-sm">
                                    Order #{o.order_id} • {o.status.replace('_', ' ')}
                                  </p>
                                  <p className="text-emerald-700">
                                    {o.restaurant_name} • ₹{o.total} • ETA {o.eta_minutes} min
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => onOpenOrder(o.order_id)}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0"
                              >
                                Track Live
                              </button>
                            </div>
                          );
                        }
                        return null;
                      })}
                    </div>
                  )}

                  {/* Quick reply chips */}
                  {m.role === 'assistant' && m.quick_replies && m.quick_replies.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {m.quick_replies.map((qr) => (
                        <button
                          key={qr}
                          type="button"
                          disabled={streaming}
                          onClick={() => sendMessage(qr)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all disabled:opacity-50 ${
                            qr.toLowerCase().includes('yes') || qr.toLowerCase().includes('confirm')
                              ? 'bg-twiggy-600 hover:bg-twiggy-700 text-white shadow-sm'
                              : 'bg-white border border-twiggy-200 text-twiggy-700 hover:bg-twiggy-50'
                          }`}
                        >
                          {qr}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* MCP Tool Trace */}
                  {m.role === 'assistant' && <ToolTracePanel traces={m.tool_trace} />}
                </div>
              </div>
            ))}

            {streaming && (
              <div className="flex items-start gap-2.5">
                <GenieAvatar size="sm" className="mt-1" />
                <div className="max-w-[78%] w-full">
                  <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-[#F4F2FA] border border-twiggy-100 text-sm text-slate-800 whitespace-pre-line">
                    {streamText ? (
                      <>
                        {renderBoldMarkdown(streamText)}
                        <span className="inline-block w-1.5 h-4 ml-1 bg-twiggy-600 align-middle rounded-sm animate-pulse" />
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-2 text-twiggy-600 font-semibold">
                        <Loader2 className="w-4 h-4 animate-spin" /> Genie is checking menus &amp; guardrails…
                      </span>
                    )}
                  </div>
                  <ToolTracePanel traces={streamTrace} />
                </div>
              </div>
            )}

            {toast && <Toast toast={toast} onDismiss={() => setToast(null)} />}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-3 sm:p-4 border-t border-twiggy-100 bg-white flex items-center gap-2.5 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Genie… e.g. spicy veg noodles under ₹300, no peanuts"
              className="flex-1 px-4 py-3 rounded-2xl bg-[#F8F7FC] border border-twiggy-100 focus:border-twiggy-400 focus:bg-white outline-none text-sm"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              className="w-11 h-11 rounded-2xl bg-twiggy-600 hover:bg-twiggy-700 text-white flex items-center justify-center shadow-glow transition-all disabled:opacity-45 shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Live Cart Right Column (Desktop) */}
        <div className="hidden lg:block lg:col-span-4 xl:col-span-3 min-h-0">
          <LiveCartPanel
            cart={cart}
            onUpdateQty={handleUpdateQty}
            onRemove={handleRemove}
            onCartChange={onCartChange}
            onCheckout={() => onNavigate('cart')}
            onOrderPlaced={(order: Order) => onOpenOrder(order.order_id)}
          />
        </div>
      </div>

      {/* Responsive Mobile/Tablet Live Cart Drawer */}
      {mobileCartOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <div className="flex-1 bg-slate-900/35 backdrop-blur-[1px]" onClick={() => setMobileCartOpen(false)} />
          <div className="w-[340px] max-w-[90vw] h-full bg-[#F8F7FC] p-3 flex flex-col shadow-2xl animate-fade-in">
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-600"
                aria-label="Close cart"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0">
              <LiveCartPanel
                cart={cart}
                onUpdateQty={handleUpdateQty}
                onRemove={handleRemove}
                onCartChange={onCartChange}
                onCheckout={() => {
                  setMobileCartOpen(false);
                  onNavigate('cart');
                }}
                onOrderPlaced={(order: Order) => {
                  setMobileCartOpen(false);
                  onOpenOrder(order.order_id);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
