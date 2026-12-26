import React from 'react';
import { Clock, MapPin, ShieldCheck, Star, Utensils } from 'lucide-react';
import { SafeImage } from './SafeImage';
import type { Restaurant } from '../types';

interface RestaurantCardProps {
  restaurant: Restaurant;
  onSelect?: (r: Restaurant) => void;
}

export const RestaurantCard: React.FC<RestaurantCardProps> = ({ restaurant, onSelect }) => (
  <button
    type="button"
    onClick={() => onSelect && onSelect(restaurant)}
    className="animate-fade-in text-left w-full h-full bg-white rounded-2xl border border-twiggy-100/90 shadow-card overflow-hidden hover:shadow-soft hover:-translate-y-0.5 hover:border-twiggy-200 group flex flex-col"
  >
    <div className="relative aspect-[16/10] w-full bg-twiggy-50 overflow-hidden shrink-0">
      <SafeImage
        src={restaurant.image_url}
        alt={restaurant.name}
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
      />
      <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
        <span
          className={`px-2.5 py-1 rounded-full text-[11px] font-bold shadow-sm ${
            restaurant.is_open ? 'bg-emerald-500 text-white' : 'bg-slate-800 text-white'
          }`}
        >
          {restaurant.is_open ? 'Open' : 'Closed'}
        </span>
        {restaurant.description_sanitized && (
          <span
            className="px-2 py-1 rounded-full bg-twiggy-700/95 text-white text-[10px] font-semibold inline-flex items-center gap-1 shadow-sm"
            title="Prompt injection detected in restaurant description and neutralized safely."
          >
            <ShieldCheck className="w-3 h-3" /> Safe Filtered
          </span>
        )}
      </div>
      <div className="absolute bottom-3 right-3 px-2 py-1 rounded-lg bg-white/95 backdrop-blur text-xs font-bold text-slate-900 inline-flex items-center gap-1 shadow-sm">
        <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
        {restaurant.rating.toFixed(1)}
      </div>
    </div>

    <div className="p-4 flex-1 flex flex-col w-full">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-bold text-slate-900 text-base leading-snug group-hover:text-twiggy-700 truncate">
          {restaurant.name}
        </h3>
        <span className="text-xs font-semibold text-slate-400 shrink-0">{'₹'.repeat(restaurant.price_band || 2)}</span>
      </div>
      <div className="flex items-center justify-between gap-2 mt-0.5">
        <p className="text-xs font-semibold text-twiggy-600">{restaurant.cuisine}</p>
        {restaurant.matching_dish_count != null && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
            <Utensils className="w-3 h-3" /> {restaurant.matching_dish_count} safe
          </span>
        )}
      </div>
      <p className="text-xs text-slate-500 mt-1.5 min-h-[2.25rem] line-clamp-2">{restaurant.description}</p>

      <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 gap-2">
        <span className="inline-flex items-center gap-1 truncate">
          <MapPin className="w-3.5 h-3.5 text-twiggy-500 shrink-0" />
          <span className="truncate">
            {restaurant.city}
            {restaurant.distance_km != null ? ` • ${restaurant.distance_km} km` : ''}
          </span>
        </span>
        {restaurant.estimated_eta_minutes != null && (
          <span className="inline-flex items-center gap-1 font-semibold text-slate-800 shrink-0">
            <Clock className="w-3.5 h-3.5 text-twiggy-500" />
            {restaurant.estimated_eta_minutes} min
          </span>
        )}
      </div>
    </div>
  </button>
);
