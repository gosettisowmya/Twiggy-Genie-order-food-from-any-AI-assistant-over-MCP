import React from 'react';
import { Clock, Flame, ShoppingCart, Star, ShieldAlert } from 'lucide-react';
import { SafeImage } from './SafeImage';
import type { Dish } from '../types';

interface DishCardProps {
  dish: Dish;
  onAdd?: (dish: Dish) => void;
  busy?: boolean;
  compact?: boolean;
}

export const DishCard: React.FC<DishCardProps> = ({ dish, onAdd, busy = false, compact = false }) => {
  const isVeg = dish.veg_type === 'veg';
  const isEgg = dish.veg_type === 'egg';
  const badgeStyle = isVeg
    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : isEgg
    ? 'bg-amber-50 text-amber-700 border-amber-200'
    : 'bg-rose-50 text-rose-700 border-rose-200';
  const badgeLabel = dish.jain_friendly ? 'Jain' : isVeg ? 'Veg' : isEgg ? 'Egg' : 'Non-Veg';

  return (
    <div
      className={`animate-fade-in bg-white rounded-2xl border border-twiggy-100/90 shadow-card overflow-hidden hover:shadow-soft hover:border-twiggy-200 ${
        compact ? 'p-3' : 'p-4'
      }`}
    >
      <div className="flex gap-3.5">
        <div className={`${compact ? 'w-20 h-20' : 'w-24 h-24'} rounded-xl overflow-hidden shrink-0 bg-twiggy-50`}>
          <SafeImage src={dish.image_url} alt={dish.name} className="w-full h-full object-cover" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {dish.restaurant_name && (
                <p className="text-xs font-semibold text-twiggy-600 truncate">{dish.restaurant_name}</p>
              )}
              <h4 className="font-bold text-slate-900 text-sm leading-snug truncate">{dish.name}</h4>
            </div>
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${badgeStyle}`}>
              {badgeLabel}
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
              <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
              {dish.rating.toFixed(1)}
            </span>
            <span className="inline-flex items-center gap-1" title="Kitchen preparation time">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              {dish.prep_minutes}m prep
            </span>
            {dish.eta_minutes != null && (
              <span className="inline-flex items-center gap-1 font-semibold text-twiggy-700" title="Total delivery ETA (prep + travel)">
                {dish.eta_minutes}m ETA
              </span>
            )}
            <span className="inline-flex items-center gap-0.5 text-orange-500" title={`Spice level ${dish.spice_level}/5`}>
              {dish.spice_level === 0 ? (
                <span className="text-slate-400">No spice</span>
              ) : (
                Array.from({ length: Math.min(dish.spice_level, 5) }).map((_, i) => (
                  <Flame key={i} className="w-3 h-3 fill-orange-400 text-orange-500" />
                ))
              )}
            </span>
          </div>

          {dish.allergens && dish.allergens.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {dish.allergens.map((a) => (
                <span key={a} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                  contains {a.replace('_', ' ')}
                </span>
              ))}
            </div>
          )}

          {dish.recommendation_reason && (
            <div className="mt-1.5 px-2 py-0.5 rounded-lg bg-twiggy-50 border border-twiggy-100 text-twiggy-700 text-[11px] font-semibold w-fit">
              ✨ {dish.recommendation_reason}
            </div>
          )}

          {dish.safe_for_user === false && dish.safety_reason && (
            <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-rose-600">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>{dish.safety_reason}</span>
            </div>
          )}

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-base font-extrabold text-slate-900">₹{dish.price}</span>
            {onAdd && (
              <button
                type="button"
                disabled={busy || dish.safe_for_user === false || dish.restaurant_is_open === false}
                onClick={() => onAdd(dish)}
                className="inline-flex items-center gap-1.5 px-3.5 h-8 rounded-xl border border-twiggy-300 bg-white text-twiggy-700 text-xs font-bold hover:bg-twiggy-600 hover:text-white hover:border-twiggy-600 disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                {dish.restaurant_is_open === false ? 'Closed' : busy ? 'Adding…' : 'Add to Cart'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
