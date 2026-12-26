import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import { SafeImage } from './SafeImage';
import type { Cart, Order, OrderPreview } from '../types';

interface LiveCartPanelProps {
  cart: Cart | null;
  onUpdateQty: (dishId: string, qty: number) => void;
  onRemove: (dishId: string) => void;
  onCartChange: (cart: Cart) => void;
  onCheckout: () => void;
  onOrderPlaced?: (order: Order) => void;
}

export const LiveCartPanel: React.FC<LiveCartPanelProps> = ({
  cart,
  onUpdateQty,
  onRemove,
  onCartChange,
  onCheckout,
  onOrderPlaced,
}) => {
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [hvAck, setHvAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasItems = !!cart && cart.items.length > 0;

  // Automatically clear stale preview whenever cart items or totals change
  useEffect(() => {
    setPreview(null);
    setHvAck(false);
  }, [cart?.total, cart?.item_count, cart?.restaurant_id]);

  const handlePreview = async () => {
    setBusy(true);
    setError(null);
    try {
      const p = await api.previewOrder();
      setPreview(p);
      setHvAck(false);
    } catch (err: any) {
      setError(err.message || 'Could not preview order.');
    } finally {
      setBusy(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      const order = await api.placeOrder(preview.confirmation_id, hvAck);
      setPreview(null);
      setHvAck(false);
      onCartChange(await api.getCart());
      if (onOrderPlaced) onOrderPlaced(order);
    } catch (err: any) {
      setError(err.message || 'Could not place order.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-twiggy-100 shadow-card p-4 flex flex-col h-full">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-twiggy-100 text-twiggy-700 flex items-center justify-center shrink-0">
            <ShoppingCart className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-slate-900">Live Cart</h3>
            {hasItems && <p className="text-[11px] font-semibold text-twiggy-600 truncate">{cart.restaurant_name}</p>}
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-twiggy-50 text-twiggy-700 text-xs font-bold shrink-0">
          {cart?.item_count || 0} item{(cart?.item_count || 0) === 1 ? '' : 's'}
        </span>
      </div>

      {error && (
        <div className="mt-2.5 p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold">
          {error}
        </div>
      )}

      {!hasItems ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4">
          <div className="w-14 h-14 rounded-2xl bg-twiggy-50 text-twiggy-400 flex items-center justify-center mb-3">
            <ShoppingCart className="w-7 h-7" />
          </div>
          <p className="text-sm font-semibold text-slate-700">Your cart is empty</p>
          <p className="text-xs text-slate-400 mt-1">Ask Genie for a meal or tap “Add to Cart” on any safe dish.</p>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto py-3 space-y-2.5">
            {cart.items.map((item) => (
              <div key={item.id} className="flex items-center gap-2.5 p-2 rounded-xl bg-[#F8F7FC] border border-twiggy-100/70">
                <SafeImage src={item.image_url} alt={item.name} className="w-11 h-11 rounded-lg object-cover shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-slate-800 truncate">{item.name}</p>
                  <p className="text-[11px] text-slate-500">
                    ₹{item.unit_price} each • <strong className="text-slate-700">₹{item.line_total}</strong>
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Decrease quantity of ${item.name}`}
                    onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                    className="w-6 h-6 rounded-md bg-white border border-slate-200 flex items-center justify-center hover:border-twiggy-400"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-5 text-center text-xs font-bold">{item.quantity}</span>
                  <button
                    type="button"
                    aria-label={`Increase quantity of ${item.name}`}
                    onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                    className="w-6 h-6 rounded-md bg-white border border-slate-200 flex items-center justify-center hover:border-twiggy-400"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => onRemove(item.dish_id)}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-500">
              <span>Subtotal</span>
              <span>₹{cart.subtotal}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Delivery Fee</span>
              <span>₹{cart.delivery_fee}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Taxes (5% GST)</span>
              <span>₹{cart.taxes}</span>
            </div>
            <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-1.5 border-t border-slate-100">
              <span>Grand Total</span>
              <span>₹{cart.total}</span>
            </div>
            {cart.eta_minutes != null && (
              <p className="text-[11px] text-twiggy-700 font-semibold inline-flex items-center gap-1 pt-0.5">
                <Clock className="w-3 h-3" /> Estimated delivery: {cart.eta_minutes} min
              </p>
            )}
            {cart.exceeds_budget && (
              <div className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1.5 flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>Exceeds your ₹{cart.budget} budget.</span>
              </div>
            )}

            {!preview ? (
              <div className="pt-2 space-y-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handlePreview}
                  className="w-full h-9 rounded-xl bg-twiggy-600 hover:bg-twiggy-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-glow disabled:opacity-50"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                  Preview Order
                </button>
                <button
                  type="button"
                  onClick={onCheckout}
                  className="w-full h-8 rounded-xl bg-twiggy-50 hover:bg-twiggy-100 text-twiggy-700 font-bold text-[11px] flex items-center justify-center gap-1"
                >
                  Open Full Cart <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <div className="pt-2 space-y-2 animate-fade-in">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-[11px] text-emerald-900 space-y-1">
                  <p className="font-bold flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Preview Verified
                  </p>
                  <p>
                    Conf ID: <strong className="font-mono">{preview.confirmation_id}</strong>
                  </p>
                  <p className="text-emerald-700">Total ₹{preview.total} • ETA {preview.eta_minutes} min</p>
                </div>

                {preview.requires_high_value_confirm && (
                  <label className="flex items-start gap-1.5 p-2 rounded-lg bg-amber-50 border border-amber-300 text-[11px] text-amber-900 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hvAck}
                      onChange={(e) => setHvAck(e.target.checked)}
                      className="mt-0.5 accent-amber-600"
                    />
                    <span>Confirm high-value order (&gt; ₹2,000)</span>
                  </label>
                )}

                <button
                  type="button"
                  disabled={busy || (preview.requires_high_value_confirm && !hvAck)}
                  onClick={handlePlaceOrder}
                  className="w-full h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-45"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  Confirm & Place Order • ₹{preview.total}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
