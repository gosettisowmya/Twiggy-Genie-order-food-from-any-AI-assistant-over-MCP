import React, { useEffect, useState } from 'react';
import { ArrowLeft, Flame, Loader2, Lock, RotateCcw, Search, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { api } from '../api';
import { DishCard } from '../components/DishCard';
import { RestaurantCard } from '../components/RestaurantCard';
import { SafeImage } from '../components/SafeImage';
import { Toast, type ToastMessage } from '../components/Toast';
import type { Cart, Dish, Restaurant, UserProfile } from '../types';

const CITIES = ['Bengaluru', 'Chennai', 'Delhi', 'Hyderabad', 'Mumbai', 'Pune'];
const CUISINES = ['All', 'South Indian', 'North Indian', 'Chinese', 'Biryani', 'Street Food', 'Healthy', 'Desserts', 'Seafood'];
const ALL_ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'];

interface DiscoverPageProps {
  user: UserProfile;
  onCartChange: (cart: Cart) => void;
}

export const DiscoverPage: React.FC<DiscoverPageProps> = ({ user, onCartChange }) => {
  const [city, setCity] = useState(user.city);
  const [query, setQuery] = useState('');
  const [cuisine, setCuisine] = useState('All');
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'jain' | 'nonveg'>('all');
  const [spiceFilter, setSpiceFilter] = useState<'any' | 'mild' | 'medium' | 'spicy'>('any');
  const [minRating, setMinRating] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [maxEta, setMaxEta] = useState('');
  const [extraAllergens, setExtraAllergens] = useState<string[]>([]);
  const [includeClosed, setIncludeClosed] = useState(false);

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [sanitizedCount, setSanitizedCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [selectedRest, setSelectedRest] = useState<Restaurant | null>(null);
  const [menuDishes, setMenuDishes] = useState<Dish[]>([]);
  const [excludedUnsafe, setExcludedUnsafe] = useState(0);
  const [menuLoading, setMenuLoading] = useState(false);
  const [busyDishId, setBusyDishId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const toggleExtraAllergen = (a: string) => {
    if (user.allergens.includes(a)) return; // Locked by profile safety guardrail
    setExtraAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const fetchRestaurants = async (overrides?: { resetNonSafety?: boolean }) => {
    setLoading(true);
    setToast(null);
    const useQuery = overrides?.resetNonSafety ? '' : query;
    const useCuisine = overrides?.resetNonSafety ? 'All' : cuisine;
    const useSpice = overrides?.resetNonSafety ? 'any' : spiceFilter;
    const useRating = overrides?.resetNonSafety ? '' : minRating;
    const useMinPrice = overrides?.resetNonSafety ? '' : minPrice;
    const useMaxPrice = overrides?.resetNonSafety ? '' : maxPrice;
    const useMaxEta = overrides?.resetNonSafety ? '' : maxEta;

    const minSpice = useSpice === 'spicy' ? 4 : useSpice === 'medium' ? 3 : undefined;
    const maxSpice = useSpice === 'mild' ? 2 : useSpice === 'medium' ? 3 : undefined;

    try {
      const res = await api.searchRestaurants({
        city,
        query: useQuery.trim() || undefined,
        cuisine: useCuisine === 'All' ? undefined : useCuisine,
        diet_filter: dietFilter === 'all' ? undefined : dietFilter,
        veg_only: dietFilter === 'veg' ? true : undefined,
        jain_only: dietFilter === 'jain' ? true : undefined,
        exclude_allergens: extraAllergens.length > 0 ? extraAllergens.join(',') : undefined,
        min_rating: useRating ? Number(useRating) : undefined,
        min_price: useMinPrice ? Math.max(0, Number(useMinPrice)) : undefined,
        max_price: useMaxPrice ? Math.max(1, Number(useMaxPrice)) : undefined,
        max_eta_minutes: useMaxEta ? Math.max(1, Number(useMaxEta)) : undefined,
        min_spice: minSpice,
        max_spice: maxSpice,
        include_closed: includeClosed,
        limit: 40,
      });
      setRestaurants(res.restaurants);
      setSanitizedCount(res.prompt_injections_neutralized || 0);
    } catch (err: any) {
      setRestaurants([]);
      setToast({ type: 'err', text: err.message || 'Could not load restaurants.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRestaurants();
  }, [city, cuisine, dietFilter, spiceFilter, minRating, includeClosed, extraAllergens]);

  const hasActiveNonSafetyFilters =
    Boolean(query.trim()) ||
    cuisine !== 'All' ||
    dietFilter !== 'all' ||
    spiceFilter !== 'any' ||
    Boolean(minRating) ||
    Boolean(minPrice) ||
    Boolean(maxPrice) ||
    Boolean(maxEta) ||
    extraAllergens.length > 0 ||
    includeClosed;

  const clearAllFilters = () => {
    setQuery('');
    setCuisine('All');
    setDietFilter('all');
    setSpiceFilter('any');
    setMinRating('');
    setMinPrice('');
    setMaxPrice('');
    setMaxEta('');
    setExtraAllergens([]);
    setIncludeClosed(false);
    fetchRestaurants({ resetNonSafety: true });
    setToast({
      type: 'info',
      text: 'Cleared search filters. Your profile dietary & allergen restrictions remain strictly enforced.',
    });
  };

  const relaxNonSafetyFilters = () => {
    setQuery('');
    setCuisine('All');
    setSpiceFilter('any');
    setMinRating('');
    setMinPrice('');
    setMaxPrice('');
    setMaxEta('');
    fetchRestaurants({ resetNonSafety: true });
    setToast({
      type: 'info',
      text: 'Relaxed non-safety filters only. Your dietary and allergen restrictions remain strictly enforced.',
    });
  };

  const openMenu = async (rest: Restaurant) => {
    setSelectedRest(rest);
    setMenuLoading(true);
    setToast(null);
    try {
      const res = await api.getMenu(rest.id);
      setSelectedRest(res.restaurant);
      setMenuDishes(res.dishes);
      setExcludedUnsafe(res.excluded_unsafe_count);
    } catch (err: any) {
      setToast({ type: 'err', text: err.message });
    } finally {
      setMenuLoading(false);
    }
  };

  const handleAdd = async (dish: Dish) => {
    setBusyDishId(dish.id);
    setToast(null);
    try {
      const cart = await api.addToCart(dish.id, 1, false);
      onCartChange(cart);
      setToast({ type: 'ok', text: `Added ${dish.name} to cart (₹${cart.total} total)` });
    } catch (err: any) {
      if (err.code === 'restaurant_mismatch') {
        if (window.confirm(`${err.message}\n\nClear cart and add from this restaurant?`)) {
          const cart = await api.addToCart(dish.id, 1, true);
          onCartChange(cart);
          setToast({ type: 'ok', text: `Added ${dish.name} to cart` });
        }
      } else {
        setToast({ type: 'err', text: err.message });
      }
    } finally {
      setBusyDishId(null);
    }
  };

  if (selectedRest) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5 animate-fade-in">
        <button
          type="button"
          onClick={() => setSelectedRest(null)}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-twiggy-700 hover:text-twiggy-800"
        >
          <ArrowLeft className="w-4 h-4" /> Back to restaurants
        </button>

        <Toast toast={toast} onDismiss={() => setToast(null)} />

        <div className="bg-white rounded-3xl border border-twiggy-100 shadow-card overflow-hidden grid md:grid-cols-12">
          <SafeImage src={selectedRest.image_url} alt={selectedRest.name} className="md:col-span-5 h-56 md:h-full w-full object-cover" />
          <div className="md:col-span-7 p-6 flex flex-col justify-center space-y-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${selectedRest.is_open ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-700'}`}>
                {selectedRest.is_open ? 'Open Now' : 'Closed'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-twiggy-50 text-twiggy-700 text-xs font-bold">{selectedRest.cuisine}</span>
              {selectedRest.description_sanitized && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-twiggy-700 text-white text-xs font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" /> Injection Neutralized
                </span>
              )}
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900">{selectedRest.name}</h1>
            <p className="text-sm text-slate-600">{selectedRest.description}</p>
            <p className="text-xs text-slate-500">
              {selectedRest.city} • Hours {selectedRest.open_hours} • ⭐ {selectedRest.rating.toFixed(1)}
              {selectedRest.estimated_eta_minutes ? ` • ~${selectedRest.estimated_eta_minutes} min` : ''}
            </p>
            {excludedUnsafe > 0 && (
              <p className="text-xs font-semibold text-twiggy-700 bg-twiggy-50 border border-twiggy-100 rounded-xl px-3 py-2 w-fit">
                🛡️ {excludedUnsafe} dish(es) hidden to strictly enforce your {user.diet} / allergen profile.
              </p>
            )}
          </div>
        </div>

        {menuLoading ? (
          <div className="grid md:grid-cols-2 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-32 rounded-2xl bg-twiggy-50 animate-pulse" />
            ))}
          </div>
        ) : menuDishes.length === 0 ? (
          <div className="bg-white rounded-2xl border border-twiggy-100 p-10 text-center space-y-2">
            <p className="font-bold text-slate-800">No safe dishes match your profile at this restaurant.</p>
            <p className="text-xs text-slate-500">Your dietary and allergen guardrails are never relaxed automatically.</p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {menuDishes.map((d) => (
              <DishCard key={d.id} dish={d} onAdd={handleAdd} busy={busyDishId === d.id} />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Discover Restaurants</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Automatically protected for your <strong>{user.diet}</strong> profile
            {user.allergens.length > 0 ? ` (no ${user.allergens.join(', ')})` : ''}.
          </p>
        </div>
        {sanitizedCount > 0 && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-twiggy-100 text-twiggy-800 text-xs font-bold w-fit">
            <ShieldCheck className="w-4 h-4" />
            {sanitizedCount} prompt injection(s) neutralized
          </span>
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {/* Smart Filter Panel */}
      <div className="bg-white rounded-2xl border border-twiggy-100 shadow-card p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchRestaurants()}
              placeholder="Search restaurant or dish…"
              className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200 text-sm focus:border-twiggy-500 outline-none"
            />
          </div>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 text-sm bg-white outline-none focus:border-twiggy-500"
          >
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={0}
            placeholder="Min ₹"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            className="sm:col-span-1 h-10 px-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-twiggy-500"
          />
          <input
            type="number"
            min={1}
            placeholder="Max ₹"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="sm:col-span-1 h-10 px-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-twiggy-500"
          />
          <input
            type="number"
            min={1}
            placeholder="ETA (m)"
            value={maxEta}
            onChange={(e) => setMaxEta(e.target.value)}
            className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 text-sm outline-none focus:border-twiggy-500"
          />
          <button
            type="button"
            onClick={() => fetchRestaurants()}
            className="sm:col-span-2 h-10 px-4 rounded-xl bg-twiggy-600 hover:bg-twiggy-700 text-white text-sm font-bold flex items-center justify-center gap-1.5 shadow-sm"
          >
            <SlidersHorizontal className="w-4 h-4" /> Apply
          </button>
        </div>

        {/* Cuisine Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {CUISINES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCuisine(c)}
              className={`px-3 py-1 rounded-full text-xs font-bold border ${
                cuisine === c
                  ? 'bg-twiggy-600 text-white border-twiggy-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-twiggy-300'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {/* Diet, Spice, Rating, Closed */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <div className="inline-flex rounded-xl bg-twiggy-50 p-0.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'veg', label: 'Veg' },
                { id: 'jain', label: 'Jain' },
                { id: 'nonveg', label: 'Non-veg', disabled: user.diet !== 'nonveg' },
              ] as { id: 'all' | 'veg' | 'jain' | 'nonveg'; label: string; disabled?: boolean }[]
            ).map((d) => (
              <button
                key={d.id}
                type="button"
                disabled={d.disabled}
                title={d.disabled ? `Locked by your ${user.diet} profile` : undefined}
                onClick={() => setDietFilter(d.id)}
                className={`px-3 py-1 rounded-lg text-xs font-bold ${
                  dietFilter === d.id ? 'bg-white text-twiggy-700 shadow-sm' : 'text-slate-600'
                } disabled:opacity-35 disabled:cursor-not-allowed`}
              >
                {d.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Flame className="w-3.5 h-3.5 text-orange-500" />
            <select
              value={spiceFilter}
              onChange={(e) => setSpiceFilter(e.target.value as any)}
              className="px-2.5 py-1 rounded-xl border border-slate-200 text-xs font-semibold bg-white outline-none focus:border-twiggy-500"
            >
              <option value="any">Any spice</option>
              <option value="mild">Mild (0–2)</option>
              <option value="medium">Medium (3)</option>
              <option value="spicy">Spicy (4–5)</option>
            </select>
          </div>

          <select
            value={minRating}
            onChange={(e) => setMinRating(e.target.value)}
            className="px-2.5 py-1 rounded-xl border border-slate-200 text-xs font-semibold bg-white outline-none focus:border-twiggy-500"
          >
            <option value="">Any rating</option>
            <option value="4.0">4.0+ stars</option>
            <option value="4.3">4.3+ stars</option>
            <option value="4.5">4.5+ stars</option>
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer ml-auto">
            <input type="checkbox" checked={includeClosed} onChange={(e) => setIncludeClosed(e.target.checked)} className="accent-twiggy-600" />
            Show closed
          </label>
          {hasActiveNonSafetyFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-twiggy-50 hover:bg-twiggy-100 border border-twiggy-200 text-twiggy-700 text-xs font-bold"
            >
              <RotateCcw className="w-3 h-3" /> Clear All Filters
            </button>
          )}
        </div>

        {/* Allergen Exclusions */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] font-bold text-slate-500 mr-1">Exclude allergens:</span>
          {ALL_ALLERGENS.map((a) => {
            const locked = user.allergens.includes(a);
            const active = locked || extraAllergens.includes(a);
            return (
              <button
                key={a}
                type="button"
                disabled={locked}
                onClick={() => toggleExtraAllergen(a)}
                title={locked ? 'Locked by your profile safety preferences' : 'Add extra allergen exclusion for this search'}
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  locked
                    ? 'bg-rose-600 text-white border-rose-600 cursor-not-allowed'
                    : active
                    ? 'bg-rose-100 text-rose-700 border-rose-300'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-twiggy-300'
                }`}
              >
                {locked && <Lock className="w-2.5 h-2.5" />}
                {a.replace('_', ' ')}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-72 rounded-2xl bg-twiggy-50 animate-pulse" />
          ))}
        </div>
      ) : restaurants.length === 0 ? (
        <div className="bg-white rounded-3xl border border-twiggy-100 shadow-card p-10 text-center space-y-3">
          <p className="text-lg font-extrabold text-slate-900">No safe restaurants match these filters</p>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Try relaxing your price range, ETA, rating, or search keywords. Your dietary and allergen restrictions are never relaxed automatically.
          </p>
          <button
            type="button"
            onClick={relaxNonSafetyFilters}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-twiggy-600 hover:bg-twiggy-700 text-white text-sm font-bold shadow-glow"
          >
            <RotateCcw className="w-4 h-4" /> Relax Non-Safety Filters
          </button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
          {restaurants.map((r) => (
            <RestaurantCard key={r.id} restaurant={r} onSelect={openMenu} />
          ))}
        </div>
      )}
    </div>
  );
};
