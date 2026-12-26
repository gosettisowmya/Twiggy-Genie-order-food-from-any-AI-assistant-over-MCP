import React, { useEffect, useState } from 'react';
import { ArrowRight, MapPin, ShieldCheck, Sparkles, Star, Zap } from 'lucide-react';
import { api } from '../api';
import { BrandLogo } from '../components/BrandLogo';
import { GenieAvatar } from '../components/GenieAvatar';
import { RestaurantCard } from '../components/RestaurantCard';
import type { PageRoute, Restaurant } from '../types';

interface LandingPageProps {
  onNavigate: (r: PageRoute) => void;
  isAuthenticated: boolean;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate, isAuthenticated }) => {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .publicRestaurants(undefined, 8)
      .then((res) => setRestaurants(res.restaurants))
      .catch(() => setRestaurants([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-white">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur border-b border-twiggy-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <BrandLogo onClick={() => onNavigate('landing')} />
          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-slate-600">
            <a href="#features" className="hover:text-twiggy-700 transition-colors">
              Features
            </a>
            <a href="#restaurants" className="hover:text-twiggy-700 transition-colors">
              Restaurants
            </a>
            <a href="#mcp" className="hover:text-twiggy-700 transition-colors">
              MCP Server
            </a>
          </nav>
          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => onNavigate('chat')}
                className="px-4 py-2 rounded-xl bg-twiggy-600 hover:bg-twiggy-700 text-white text-sm font-bold shadow-glow transition-all"
              >
                Open Genie
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-twiggy-50 transition-colors"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('signup')}
                  className="px-4 py-2 rounded-xl bg-twiggy-600 hover:bg-twiggy-700 text-white text-sm font-bold shadow-glow transition-all"
                >
                  Start Ordering
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-hero-lavender border-b border-twiggy-100/70 overflow-hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 lg:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-twiggy-100 text-twiggy-700 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              Natural Language Ordering • Powered by MCP
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08] text-slate-900">
              Twiggy <span className="text-twiggy-600">Genie</span>
            </h1>

            <p className="text-xl sm:text-2xl font-bold text-slate-800 max-w-xl leading-snug">
              Order food from any AI assistant, over MCP ✨
            </p>

            <p className="text-base text-slate-600 max-w-xl leading-relaxed">
              Tell Genie what you’re craving — like <em>“Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I’m vegetarian.”</em> Genie filters menus, enforces your allergens and budget on the server, and places orders only after explicit confirmation.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate(isAuthenticated ? 'chat' : 'signup')}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-twiggy-600 hover:bg-twiggy-700 text-white font-bold text-base shadow-glow transition-all"
              >
                Start Chat <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate(isAuthenticated ? 'discover' : 'login')}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-white border border-twiggy-200 hover:border-twiggy-400 text-twiggy-700 font-bold text-base transition-all"
              >
                Browse Restaurants
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 flex justify-center">
            <GenieAvatar size="hero" />
          </div>
        </div>

        {/* 4-item trust strip matching mockup */}
        <div id="features" className="max-w-5xl mx-auto px-4 sm:px-6 pb-10">
          <div className="bg-white rounded-2xl border border-twiggy-100 shadow-soft p-4 sm:p-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="flex items-center gap-2.5 justify-center">
              <ShieldCheck className="w-5 h-5 text-twiggy-600 shrink-0" />
              <span className="text-sm font-bold text-slate-800">Safe & Secure</span>
            </div>
            <div className="flex items-center gap-2.5 justify-center">
              <Zap className="w-5 h-5 text-twiggy-600 shrink-0" />
              <span className="text-sm font-bold text-slate-800">Fast Delivery</span>
            </div>
            <div className="flex items-center gap-2.5 justify-center">
              <Star className="w-5 h-5 text-amber-400 fill-amber-400 shrink-0" />
              <span className="text-sm font-bold text-slate-800">Smart Filters</span>
            </div>
            <div className="flex items-center gap-2.5 justify-center">
              <MapPin className="w-5 h-5 text-twiggy-600 shrink-0" />
              <span className="text-sm font-bold text-slate-800">Across 6 Cities</span>
            </div>
          </div>
        </div>
      </section>

      {/* Popular Restaurants */}
      <section id="restaurants" className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-twiggy-600">Real Dataset • 120 Restaurants • 3,000 Dishes</p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">Popular Restaurants</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(isAuthenticated ? 'discover' : 'login')}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-twiggy-700 hover:text-twiggy-800"
          >
            Explore all restaurants <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-72 rounded-2xl bg-twiggy-50 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {restaurants.map((r) => (
              <RestaurantCard
                key={r.id}
                restaurant={r}
                onSelect={() => onNavigate(isAuthenticated ? 'discover' : 'login')}
              />
            ))}
          </div>
        )}
      </section>

      {/* MCP Compatibility Strip */}
      <section id="mcp" className="max-w-6xl mx-auto px-4 sm:px-6 pb-20">
        <div className="rounded-3xl bg-gradient-to-br from-twiggy-700 via-twiggy-800 to-slate-900 text-white p-8 sm:p-10 grid lg:grid-cols-12 gap-8 items-center shadow-soft">
          <div className="lg:col-span-7 space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
              Official MCP SDK • Streamable HTTP
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold">Connect Claude Desktop, Cursor, or MCP Inspector</h2>
            <p className="text-twiggy-100 text-sm leading-relaxed max-w-xl">
              Authenticated endpoint at <code className="px-1.5 py-0.5 rounded bg-white/15">/mcp</code> with all 8 typed tools, single-use confirmation IDs, fail-closed allergen enforcement, and prompt-injection defense.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              {['search_restaurants', 'get_menu', 'add_to_cart', 'view_cart', 'preview_order', 'place_order', 'track_order', 'cancel_order'].map((t) => (
                <span key={t} className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 font-mono text-[11px]">
                  {t}
                </span>
              ))}
            </div>
          </div>
          <div className="lg:col-span-5 bg-slate-950/70 border border-white/10 rounded-2xl p-4 font-mono text-xs text-emerald-300 overflow-x-auto">
            <pre>{`POST /mcp
Authorization: Bearer <token>

{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/list"
}`}</pre>
          </div>
        </div>
      </section>
    </div>
  );
};
