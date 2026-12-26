import React, { useEffect, useState } from 'react';
import { FastForward, Loader2, Package, RefreshCw, Truck, XCircle } from 'lucide-react';
import { api } from '../api';
import { OrderTimeline } from '../components/OrderTimeline';
import { SafeImage } from '../components/SafeImage';
import { Toast, type ToastMessage } from '../components/Toast';
import type { Order, PageRoute } from '../types';

interface OrdersPageProps {
  selectedOrderId: string | null;
  onSelectOrder: (id: string) => void;
  onNavigate: (r: PageRoute) => void;
}

export const OrdersPage: React.FC<OrdersPageProps> = ({ selectedOrderId, onSelectOrder, onNavigate }) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const list = await api.listOrders();
      setOrders(list);
      if (list.length > 0 && !selectedOrderId) {
        onSelectOrder(list[0].order_id);
      }
    } catch (err: any) {
      setToast({ type: 'err', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const activeOrder = orders.find((o) => o.order_id === selectedOrderId) || orders[0] || null;

  const handleSimulate = async (oid: string) => {
    setBusy(true);
    setToast(null);
    try {
      const updated = await api.simulateAdvance(oid);
      setOrders((prev) => prev.map((o) => (o.order_id === oid ? updated : o)));
      setToast({ type: 'ok', text: `Order #${oid} updated to ${updated.status.replace('_', ' ')}` });
    } catch (err: any) {
      setToast({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (oid: string) => {
    if (!window.confirm(`Cancel order #${oid}?`)) return;
    setBusy(true);
    setToast(null);
    try {
      const updated = await api.cancelOrder(oid, 'Cancelled by user from Orders page');
      setOrders((prev) => prev.map((o) => (o.order_id === oid ? updated : o)));
      setToast({ type: 'info', text: `Order #${oid} cancelled.` });
    } catch (err: any) {
      setToast({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-twiggy-100 text-twiggy-700 flex items-center justify-center">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Track Your Order</h1>
            <p className="text-sm text-slate-500">Live lifecycle status & simulator</p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchOrders}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-twiggy-200 text-twiggy-700 text-xs font-bold hover:bg-twiggy-50"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-twiggy-600" />
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-3xl border border-twiggy-100 shadow-card p-12 text-center space-y-3">
          <Package className="w-12 h-12 text-twiggy-300 mx-auto" />
          <p className="text-lg font-bold text-slate-800">No orders placed yet</p>
          <p className="text-sm text-slate-500">Start a chat with Genie to place your first verified order.</p>
          <button
            type="button"
            onClick={() => onNavigate('chat')}
            className="mt-2 px-5 py-2.5 rounded-xl bg-twiggy-600 text-white font-bold text-sm shadow-glow"
          >
            Order with Genie
          </button>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-5">
          {/* Order selector list */}
          <div className="lg:col-span-4 space-y-2.5">
            {orders.map((o) => {
              const selected = activeOrder?.order_id === o.order_id;
              return (
                <button
                  key={o.order_id}
                  type="button"
                  onClick={() => onSelectOrder(o.order_id)}
                  className={`w-full text-left p-4 rounded-2xl border transition-all ${
                    selected
                      ? 'bg-white border-twiggy-500 shadow-soft'
                      : 'bg-white/80 border-twiggy-100 hover:border-twiggy-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-extrabold text-twiggy-700">#{o.order_id}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        o.status === 'DELIVERED'
                          ? 'bg-emerald-100 text-emerald-700'
                          : o.status === 'CANCELLED'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-twiggy-100 text-twiggy-700'
                      }`}
                    >
                      {o.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="font-bold text-slate-900 text-sm mt-1 truncate">{o.restaurant_name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {o.items.reduce((s, i) => s + i.quantity, 0)} item(s) • ₹{o.total}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Selected order detail */}
          {activeOrder && (
            <div className="lg:col-span-8 bg-white rounded-3xl border border-twiggy-100 shadow-soft p-5 sm:p-7 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <p className="text-xs font-mono font-bold text-twiggy-600">
                    ORDER #{activeOrder.order_id} • CONF {activeOrder.confirmation_id}
                  </p>
                  <h2 className="text-xl font-extrabold text-slate-900 mt-0.5">{activeOrder.restaurant_name}</h2>
                  <p className="text-xs text-slate-500">
                    {activeOrder.restaurant_cuisine} • {activeOrder.restaurant_city} • Last updated{' '}
                    {new Date(activeOrder.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {activeOrder.status !== 'DELIVERED' && activeOrder.status !== 'CANCELLED' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSimulate(activeOrder.order_id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-twiggy-600 hover:bg-twiggy-700 text-white text-xs font-bold shadow-sm disabled:opacity-50"
                    >
                      <FastForward className="w-3.5 h-3.5" /> Simulate Next Stage
                    </button>
                  )}
                  {['PLACED', 'ACCEPTED', 'PREPARING'].includes(activeOrder.status) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleCancel(activeOrder.order_id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Cancel
                    </button>
                  )}
                </div>
              </div>

              <OrderTimeline order={activeOrder} />

              <div className="pt-4 border-t border-slate-100 space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Items</h3>
                {activeOrder.items.map((item) => (
                  <div key={item.dish_id} className="flex items-center justify-between gap-3 text-sm">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SafeImage src={item.image_url} alt={item.dish_name} className="w-9 h-9 rounded-lg object-cover shrink-0" />
                      <span className="text-slate-700 font-medium truncate">
                        {item.quantity} × {item.dish_name}
                      </span>
                    </div>
                    <span className="font-bold text-slate-900 shrink-0">₹{item.line_total}</span>
                  </div>
                ))}
                <div className="pt-2 border-t border-slate-100 flex justify-between text-base font-extrabold text-slate-900">
                  <span>Total Paid</span>
                  <span>₹{activeOrder.total}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
