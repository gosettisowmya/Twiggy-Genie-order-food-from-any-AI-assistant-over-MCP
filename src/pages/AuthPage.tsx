import React, { useState } from 'react';
import { ArrowLeft, Loader2, ShieldCheck } from 'lucide-react';
import { api, setStoredToken } from '../api';
import { BrandLogo } from '../components/BrandLogo';
import { GenieAvatar } from '../components/GenieAvatar';
import type { PageRoute, UserProfile } from '../types';

const CITIES = ['Bengaluru', 'Chennai', 'Delhi', 'Hyderabad', 'Mumbai', 'Pune'];
const ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'];

interface AuthPageProps {
  mode: 'login' | 'signup';
  onNavigate: (r: PageRoute) => void;
  onAuthSuccess: (user: UserProfile) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({ mode, onNavigate, onAuthSuccess }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [diet, setDiet] = useState('veg');
  const [city, setCity] = useState('Bengaluru');
  const [budget, setBudget] = useState(500);
  const [allergens, setAllergens] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const fillDemo = () => {
    setEmail('demo@twiggygenie.app');
    setPassword('TwiggyDemo123!');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login(email, password)
          : await api.signup({
              email,
              password,
              full_name: fullName || 'Food Lover',
              diet,
              allergens,
              city,
              default_budget: budget,
            });
      setStoredToken(res.token);
      onAuthSuccess(res.user);
    } catch (err: any) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-hero-lavender flex flex-col">
      <header className="max-w-6xl w-full mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <BrandLogo onClick={() => onNavigate('landing')} />
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-twiggy-700"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Home
        </button>
      </header>

      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-4xl bg-white rounded-3xl border border-twiggy-100 shadow-soft overflow-hidden grid md:grid-cols-12">
          {/* Left visual panel */}
          <div className="hidden md:flex md:col-span-5 bg-gradient-to-br from-twiggy-700 to-twiggy-900 text-white p-8 flex-col justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold mb-5">
                <ShieldCheck className="w-3.5 h-3.5" /> Guardrail-First AI
              </span>
              <h2 className="text-2xl font-extrabold leading-snug">Your personal food Genie awaits.</h2>
              <p className="text-twiggy-100 text-sm mt-3 leading-relaxed">
                Your diet, allergens, budget, and delivery addresses stay strictly isolated to your authenticated account — across web chat and MCP.
              </p>
            </div>
            <div className="flex justify-center mt-6">
              <GenieAvatar size="hero" className="max-w-[210px]" />
            </div>
          </div>

          {/* Right form panel */}
          <div className="md:col-span-7 p-6 sm:p-8">
            <div className="flex items-center gap-2 p-1 rounded-xl bg-twiggy-50 mb-6 w-fit">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  onNavigate('login');
                }}
                className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-all ${
                  mode === 'login' ? 'bg-white text-twiggy-700 shadow-sm' : 'text-slate-500'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  onNavigate('signup');
                }}
                className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-all ${
                  mode === 'signup' ? 'bg-white text-twiggy-700 shadow-sm' : 'text-slate-500'
                }`}
              >
                Sign Up
              </button>
            </div>

            <h1 className="text-2xl font-extrabold text-slate-900">
              {mode === 'login' ? 'Welcome back!' : 'Create your Twiggy Genie account'}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {mode === 'login'
                ? 'Sign in to continue chatting with Genie and tracking orders.'
                : 'Tell us your food preferences once — Genie enforces them automatically.'}
            </p>

            {mode === 'login' && (
              <button
                type="button"
                onClick={fillDemo}
                className="mt-4 w-full py-2 px-3 rounded-xl bg-twiggy-50 hover:bg-twiggy-100 border border-twiggy-200 text-twiggy-700 text-xs font-bold transition-colors"
              >
                Use Demo Account (demo@twiggygenie.app)
              </button>
            )}

            {error && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Priya Nair"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-twiggy-500 focus:ring-2 focus:ring-twiggy-100 outline-none text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-twiggy-500 focus:ring-2 focus:ring-twiggy-100 outline-none text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-twiggy-500 focus:ring-2 focus:ring-twiggy-100 outline-none text-sm"
                />
              </div>

              {mode === 'signup' && (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Diet</label>
                      <select
                        value={diet}
                        onChange={(e) => setDiet(e.target.value)}
                        className="w-full px-2.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white outline-none focus:border-twiggy-500"
                      >
                        <option value="veg">Vegetarian</option>
                        <option value="jain">Jain</option>
                        <option value="egg">Eggetarian</option>
                        <option value="nonveg">Non-veg</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">City</label>
                      <select
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full px-2.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white outline-none focus:border-twiggy-500"
                      >
                        {CITIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Budget (₹)</label>
                      <input
                        type="number"
                        min={50}
                        max={20000}
                        value={budget}
                        onChange={(e) => setBudget(Number(e.target.value))}
                        className="w-full px-2.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-twiggy-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Allergens to strictly exclude</label>
                    <div className="flex flex-wrap gap-1.5">
                      {ALLERGENS.map((a) => {
                        const active = allergens.includes(a);
                        return (
                          <button
                            key={a}
                            type="button"
                            onClick={() => toggleAllergen(a)}
                            className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all ${
                              active
                                ? 'bg-rose-600 text-white border-rose-600'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-twiggy-400'
                            }`}
                          >
                            {a.replace('_', ' ')}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-twiggy-600 hover:bg-twiggy-700 text-white font-bold text-sm shadow-glow transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {mode === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
