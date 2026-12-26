import React from 'react';
import { Bike, Check, ChefHat, Home, XCircle } from 'lucide-react';
import type { Order } from '../types';

const STAGES: { key: Order['status']; label: string }[] = [
  { key: 'PLACED', label: 'Placed' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'PREPARING', label: 'Preparing' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
  { key: 'DELIVERED', label: 'Delivered' },
];

function formatTime(iso?: string) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const OrderTimeline: React.FC<{ order: Order }> = ({ order }) => {
  const cancelled = order.status === 'CANCELLED';
  const currentIdx = STAGES.findIndex((s) => s.key === order.status);
  const progressPct = cancelled ? 0 : currentIdx <= 0 ? 10 : currentIdx === 1 ? 30 : currentIdx === 2 ? 52 : currentIdx === 3 ? 78 : 100;

  const eventMap = new Map(order.status_history.map((e) => [e.status, e]));
  const remainingEta =
    order.status === 'DELIVERED'
      ? 0
      : order.status === 'OUT_FOR_DELIVERY'
      ? Math.max(4, Math.round(order.travel_minutes * 0.6))
      : order.status === 'PREPARING'
      ? Math.max(8, Math.round(order.eta_minutes * 0.65))
      : order.eta_minutes;

  const bannerMessage = cancelled
    ? 'This order was cancelled.'
    : order.status === 'PLACED'
    ? 'Your order has been received! Waiting for restaurant confirmation.'
    : order.status === 'ACCEPTED'
    ? `${order.restaurant_name} accepted your order and is warming up the kitchen.`
    : order.status === 'PREPARING'
    ? 'Your order is being prepared in the kitchen.'
    : order.status === 'OUT_FOR_DELIVERY'
    ? 'Your delivery partner is on the way to your doorstep!'
    : 'Order delivered! Enjoy your delicious meal.';

  return (
    <div className="space-y-5">
      {/* Horizontal 5-stage stepper */}
      {cancelled ? (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 flex items-center gap-3 text-rose-700">
          <XCircle className="w-6 h-6 shrink-0" />
          <div>
            <p className="font-bold text-sm">Order Cancelled</p>
            <p className="text-xs opacity-90">{eventMap.get('CANCELLED')?.note || 'Cancelled by user'}</p>
          </div>
        </div>
      ) : (
        <div className="relative pt-2 pb-1">
          <div className="absolute top-6 left-[8%] right-[8%] h-1 bg-slate-200 rounded-full" />
          <div
            className="absolute top-6 left-[8%] h-1 bg-twiggy-600 rounded-full transition-all duration-500"
            style={{ width: `${Math.max(0, (currentIdx / (STAGES.length - 1)) * 84)}%` }}
          />
          <div className="relative grid grid-cols-5 gap-1">
            {STAGES.map((stage, idx) => {
              const completed = idx < currentIdx;
              const active = idx === currentIdx;
              const ev = eventMap.get(stage.key);
              return (
                <div key={stage.key} className="flex flex-col items-center text-center">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center border-2 transition-all z-10 ${
                      active
                        ? 'bg-twiggy-600 border-twiggy-200 text-white scale-110 shadow-glow'
                        : completed
                        ? 'bg-twiggy-600 border-twiggy-600 text-white'
                        : 'bg-white border-slate-200 text-slate-400'
                    }`}
                  >
                    {stage.key === 'PREPARING' && active ? (
                      <ChefHat className="w-4 h-4" />
                    ) : stage.key === 'OUT_FOR_DELIVERY' && !completed ? (
                      <Bike className="w-4 h-4" />
                    ) : (
                      <Check className="w-4 h-4" strokeWidth={2.5} />
                    )}
                  </div>
                  <p className={`mt-2 text-xs leading-tight ${active ? 'font-extrabold text-twiggy-800' : 'font-semibold text-slate-700'}`}>
                    {stage.label}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{ev ? formatTime(ev.timestamp) : '—'}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Status banner */}
      <div className="rounded-2xl bg-twiggy-50/90 border border-twiggy-100 p-4 flex items-center gap-3.5">
        <div className="w-10 h-10 rounded-xl bg-white text-twiggy-600 flex items-center justify-center shadow-sm shrink-0">
          <Bike className="w-5 h-5" />
        </div>
        <div className="text-sm">
          <p className="font-semibold text-slate-800">{bannerMessage}</p>
          {!cancelled && order.status !== 'DELIVERED' && (
            <p className="text-xs text-slate-500 mt-0.5">
              Estimated delivery in <strong className="text-twiggy-700">{remainingEta} min</strong> • Distance{' '}
              {order.distance_km} km ({order.prep_minutes}m prep + {order.travel_minutes}m travel)
            </p>
          )}
        </div>
      </div>

      {/* Stylized delivery route map */}
      {!cancelled && (
        <div className="relative rounded-2xl overflow-hidden border border-twiggy-100 bg-[#F3F1FA] h-44">
          <svg viewBox="0 0 600 180" className="w-full h-full" preserveAspectRatio="xMidYMid slice">
            {/* Subtle city map blocks */}
            <rect width="600" height="180" fill="#F1EFFA" />
            <g fill="#E6E2F5">
              <rect x="20" y="18" width="90" height="50" rx="8" />
              <rect x="130" y="14" width="120" height="44" rx="8" />
              <rect x="275" y="20" width="140" height="48" rx="8" />
              <rect x="435" y="14" width="145" height="60" rx="8" />
              <rect x="18" y="88" width="110" height="72" rx="8" />
              <rect x="152" y="86" width="108" height="76" rx="8" />
              <rect x="285" y="96" width="125" height="64" rx="8" />
              <rect x="438" y="98" width="142" height="62" rx="8" />
            </g>
            {/* Route line */}
            <path
              d="M 85 112 L 195 104 L 305 132 L 420 112 L 515 96"
              fill="none"
              stroke="#DDD6FE"
              strokeWidth="8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M 85 112 L 195 104 L 305 132 L 420 112 L 515 96"
              fill="none"
              stroke="#6D28D9"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="600"
              strokeDashoffset={600 - (progressPct / 100) * 600}
            />
            {/* Start dot */}
            <circle cx="85" cy="112" r="7" fill="#FFFFFF" stroke="#6D28D9" strokeWidth="3.5" />
            {/* Destination home pin */}
            <circle cx="515" cy="96" r="18" fill="#6D28D9" />
            <circle cx="515" cy="96" r="24" fill="#6D28D9" opacity="0.18" />
          </svg>
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-700"
            style={{
              left: `${14 + (progressPct / 100) * 72}%`,
              top: '62%',
            }}
          >
            <div className="w-10 h-10 rounded-full bg-white border-2 border-twiggy-600 shadow-glow flex items-center justify-center text-twiggy-700">
              <Bike className="w-5 h-5" />
            </div>
          </div>
          <div className="absolute right-[11.5%] top-[44%] text-white pointer-events-none">
            <Home className="w-4 h-4" />
          </div>
          <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-white shadow-card border border-twiggy-100 text-xs font-bold text-slate-800">
            {order.status === 'DELIVERED' ? 'Delivered 🎉' : `Arriving in ${remainingEta} min`}
          </div>
        </div>
      )}
    </div>
  );
};
