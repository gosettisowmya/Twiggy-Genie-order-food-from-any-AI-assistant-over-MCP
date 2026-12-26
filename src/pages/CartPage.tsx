import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import { SafeImage } from '../components/SafeImage';
import { Toast, type ToastMessage } from '../components/Toast';
import type { Cart, Order, OrderPreview, PageRoute } from '../types';

interface CartPageProps {
  cart: Cart | null;
  onCartChange: (cart: Cart) => void;
  onNavigate: (r: PageRoute) => void;
  onOrderPlaced: (order: Order) => void;
}

export const CartPage: React.FC<CartPageProps> = ({ cart, onCartChange, onNavigate, onOrderPlaced }) => {
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [highValueAck, setHighValueAck] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const updateQty = async (dishId: string, qty: number) => {
    setToast(null);
    setPreview(null);
    setHighValueAck(false);
    try {
      const updated = await api.updateCartItem(dishId, qty);
      onCartChange(updated);
    } catch (err: any) {
      setToast({ type: 'err', text: err.message });
    }
  };

  const removeItem = async (dishId: string) => {
    setToast(null);
    setPreview(null);
    setHighValueAck(false);
    try {
      const updated = await api.removeCartItem(dishId);
      onCartChange(updated);
    } catch (err: any) {
      setToast({ type: 'err', text: err.message });
    }
  };

  const handlePreview = async () => {
    setBusy(true);
    setToast(null);
    try {
      const p = await api.previewOrder();
      setPreview(p);
      setHighValueAck(false);
    } catch (err: any) {
      setToast({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!preview) return;
    setBusy(true);
    setToast(null);
    try {
      const order = await api.placeOrder(preview.confirmation_id, highValueAck);
      setPlacedOrder(order);
      setPreview(null);
      const freshCart = await api.getCart();
      onCartChange(freshCart);
      onOrderPlaced(order);
    } catch (err: any) {
      setToast({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  if (placedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white rounded-3xl border border-twiggy-100 shadow-soft p-8 text-center space-y-5">
          <div className="mx-auto w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">Order placed successfully!</h1>
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 space-y-1">
            <p className="font-bold">Order ID: #{placedOrder.order_id}</p>
            <p>Confirmation ID: <span className="font-mono">{placedOrder.confirmation_id}</span></p>
            <p>{placedOrder.restaurant_name} • Total ₹{placedOrder.total} • ETA {placedOrder.eta_minutes} min</p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="px-6 py-3 rounded-xl bg-twiggy-600 hover:bg-twiggy-700 text-white font-bold text-sm shadow-glow"
            >
              Track Order Live
            </button>
            <button
              type="button"
              onClick={() => onNavigate('chat')}
              className="px-6 py-3 rounded-xl bg-twiggy-50 hover:bg-twiggy-100 text-twiggy-700 font-bold text-sm"
            >
              Back to Genie
            </button>
          </div>
        </div>
      </div>
    );
  }

  const hasItems = !!cart && cart.items.length > 0;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-twiggy-100 text-twiggy-700 flex items-center justify-center">
          <ShoppingCart className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Your Cart</h1>
          {hasItems && <p className="text-sm text-slate-500">From <strong>{cart.restaurant_name}</strong></p>}
        </div>
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {!hasItems ? (
        <div className="bg-white rounded-3xl border border-twiggy-100 shadow-card p-12 text-center space-y-4">
          <ShoppingCart className="w-12 h-12 text-twiggy-300 mx-auto" />
          <p className="text-lg font-bold text-slate-800">Your cart is empty</p>
          <p className="text-sm text-slate-500">Discover restaurants or ask Genie to build your meal safely.</p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('chat')}
              className="px-5 py-2.5 rounded-xl bg-twiggy-600 text-white font-bold text-sm shadow-glow"
            >
              Chat with Genie
            </button>
            <button
              type="button"
              onClick={() => onNavigate('discover')}
              className="px-5 py-2.5 rounded-xl bg-twiggy-50 text-twiggy-700 font-bold text-sm"
            >
              Browse Restaurants
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-twiggy-100 shadow-soft p-5 sm:p-7 space-y-6">
          {/* Items */}
          <div className="divide-y divide-slate-100">
            {cart.items.map((item) => (
              <div key={item.id} className="py-4 first:pt-0 flex items-center gap-4">
                <SafeImage src={item.image_url} alt={item.name} className="w-20 h-20 rounded-2xl object-cover shrink-0 bg-twiggy-50" />
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-slate-900 text-base truncate">{item.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">₹{item.unit_price} each • {item.prep_minutes}m prep</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-extrabold text-slate-900 text-base">₹{item.line_total}</span>
                  <div className="inline-flex items-center rounded-xl border border-slate-200 bg-[#F8F7FC]">
                    <button
                      type="button"
                      onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                      className="p-2 hover:text-twiggy-700"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-7 text-center text-sm font-bold">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                      className="p-2 hover:text-twiggy-700"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(item.dish_id)}
                    className="p-2 text-slate-400 hover:text-rose-600 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Delivery details */}
          <div className="rounded-2xl bg-[#F8F7FC] border border-twiggy-100 p-4 space-y-3 text-sm">
            <div className="flex items-center gap-3 text-slate-700">
              <Clock className="w-4 h-4 text-twiggy-600 shrink-0" />
              <span>
                Delivery Time: <strong>{cart.eta_minutes} min</strong> ({cart.prep_minutes}m prep + {cart.travel_minutes}m travel • {cart.distance_km} km)
              </span>
            </div>
            {cart.delivery_address && (
              <div className="flex items-start gap-3 text-slate-700">
                <MapPin className="w-4 h-4 text-twiggy-600 shrink-0 mt-0.5" />
                <span>
                  Delivery Address: <strong>{cart.delivery_address.label}</strong> — {cart.delivery_address.line1}, {cart.delivery_address.city}
                </span>
              </div>
            )}
          </div>

          {/* Totals */}
          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Item Subtotal</span>
              <span>₹{cart.subtotal}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Delivery Fee</span>
              <span>₹{cart.delivery_fee}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Taxes (5% GST)</span>
              <span>₹{cart.taxes}</span>
            </div>
            <div className="pt-3 border-t border-slate-200 flex justify-between items-center">
              <span className="text-lg font-extrabold text-slate-900">Total Amount</span>
              <span className="text-2xl font-extrabold text-slate-900">₹{cart.total}</span>
            </div>
          </div>

          {cart.exceeds_budget && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 flex items-center gap-2.5 text-xs font-semibold text-amber-800">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Total (₹{cart.total}) exceeds your default budget of ₹{cart.budget}.
            </div>
          )}

          {/* Confirmation Preview Step */}
          {!preview ? (
            <button
              type="button"
              disabled={busy}
              onClick={handlePreview}
              className="w-full py-3.5 rounded-2xl bg-twiggy-600 hover:bg-twiggy-700 text-white font-bold text-base shadow-glow transition-all flex items-center justify-center gap-2"
            >
              {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <ShieldCheck className="w-5 h-5" />}
              Preview Order & Generate Confirmation ID
            </button>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900 space-y-1">
                <p className="font-extrabold inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Server Verification Complete
                </p>
                <p className="text-xs">
                  Confirmation ID: <strong className="font-mono">{preview.confirmation_id}</strong> (single-use, expires shortly, invalidated if cart changes)
                </p>
              </div>

              {preview.requires_high_value_confirm && (
                <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={highValueAck}
                    onChange={(e) => setHighValueAck(e.target.checked)}
                    className="mt-0.5 accent-amber-600 w-4 h-4"
                  />
                  <span>
                    I explicitly confirm placing this high-value order totaling <strong>₹{preview.total}</strong> (exceeds ₹2,000 safety threshold).
                  </span>
                </label>
              )}

              <button
                type="button"
                disabled={busy || (preview.requires_high_value_confirm && !highValueAck)}
                onClick={handlePlaceOrder}
                className="w-full py-3.5 rounded-2xl bg-twiggy-600 hover:bg-twiggy-700 text-white font-bold text-base shadow-glow transition-all flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                Place Order • ₹{preview.total}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
