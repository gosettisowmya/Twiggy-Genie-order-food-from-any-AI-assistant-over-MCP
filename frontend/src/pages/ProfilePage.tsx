import React, { useEffect, useState } from 'react';
import { Copy, KeyRound, Loader2, MapPin, Plus, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { api } from '../api';
import { Toast, type ToastMessage } from '../components/Toast';
import type { UserProfile } from '../types';

const CITIES = ['Bengaluru', 'Chennai', 'Delhi', 'Hyderabad', 'Mumbai', 'Pune'];
const ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'];

interface ProfilePageProps {
  user: UserProfile;
  onUserChange: (u: UserProfile) => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({ user, onUserChange }) => {
  const [fullName, setFullName] = useState(user.full_name);
  const [diet, setDiet] = useState<UserProfile['diet']>(user.diet);
  const [allergens, setAllergens] = useState<string[]>(user.allergens);
  const [city, setCity] = useState(user.city);
  const [budget, setBudget] = useState(user.default_budget);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    setFullName(user.full_name);
    setDiet(user.diet);
    setAllergens(user.allergens);
    setCity(user.city);
    setBudget(user.default_budget);
  }, [user.id, user.full_name, user.diet, user.allergens, user.city, user.default_budget]);

  const [label, setLabel] = useState('Work');
  const [line1, setLine1] = useState('');
  const [area, setArea] = useState('');
  const [addrCity, setAddrCity] = useState(user.city);
  const [pincode, setPincode] = useState('560001');

  const [evalToken, setEvalToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      const updated = await api.updateProfile({
        full_name: fullName,
        diet,
        allergens,
        city,
        default_budget: Number(budget),
      });
      onUserChange(updated);
      setToast({ type: 'ok', text: 'Preferences saved! Genie and MCP guardrails now enforce these settings.' });
    } catch (err: any) {
      setToast({ type: 'err', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!line1.trim()) return;
    try {
      await api.createAddress({ label, line1, area, city: addrCity, pincode, is_default: true });
      const fresh = await api.getProfile();
      onUserChange(fresh);
      setLine1('');
      setArea('');
      setToast({ type: 'ok', text: 'Delivery address added.' });
    } catch (err: any) {
      setToast({ type: 'err', text: err.message });
    }
  };

  const handleSetDefault = async (id: string) => {
    await api.setDefaultAddress(id);
    onUserChange(await api.getProfile());
  };

  const handleDeleteAddr = async (id: string) => {
    await api.deleteAddress(id);
    onUserChange(await api.getProfile());
  };

  const generateEvalToken = async () => {
    const res = await api.createEvalToken({
      diet,
      allergens,
      city,
      budget: Number(budget),
    });
    setEvalToken(res.token);
    setCopied(false);
  };

  const mcpUrl = `${api.getApiBase()}/mcp`;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Your Profile & Guardrails</h1>
        <p className="text-sm text-slate-500 mt-0.5">{user.email} • Strictly enforced server-side on REST & MCP</p>
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {/* Dietary & Allergen Preferences */}
      <form onSubmit={handleSave} className="bg-white rounded-3xl border border-twiggy-100 shadow-card p-6 space-y-5">
        <div className="flex items-center gap-2 text-twiggy-700 font-extrabold">
          <ShieldCheck className="w-5 h-5" /> Food Preferences & Safety
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-twiggy-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Default City</label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white outline-none focus:border-twiggy-500"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Dietary Preference</label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { val: 'veg', label: 'Vegetarian' },
                { val: 'jain', label: 'Jain' },
                { val: 'egg', label: 'Eggetarian' },
                { val: 'nonveg', label: 'Non-veg' },
              ].map((d) => (
                <button
                  key={d.val}
                  type="button"
                  onClick={() => setDiet(d.val as UserProfile['diet'])}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                    diet === d.val
                      ? 'bg-twiggy-600 text-white border-twiggy-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-twiggy-300'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Default Budget (₹)</label>
            <input
              type="number"
              min={50}
              max={50000}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-twiggy-500"
            />
            <p className="text-[11px] text-slate-400 mt-1">Orders over ₹2,000 always require a second explicit confirmation.</p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-2">Allergens (hard-blocked in backend)</label>
          <div className="flex flex-wrap gap-2">
            {ALLERGENS.map((a) => {
              const active = allergens.includes(a);
              return (
                <button
                  key={a}
                  type="button"
                  onClick={() => toggleAllergen(a)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all ${
                    active ? 'bg-rose-600 text-white border-rose-600' : 'bg-white text-slate-600 border-slate-200 hover:border-twiggy-300'
                  }`}
                >
                  {a.replace('_', ' ')}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-twiggy-600 hover:bg-twiggy-700 text-white text-sm font-bold shadow-glow"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Preferences
        </button>
      </form>

      {/* Delivery Addresses */}
      <div className="bg-white rounded-3xl border border-twiggy-100 shadow-card p-6 space-y-5">
        <div className="flex items-center gap-2 text-twiggy-700 font-extrabold">
          <MapPin className="w-5 h-5" /> Delivery Addresses
        </div>

        <div className="space-y-2.5">
          {user.addresses.map((a) => (
            <div
              key={a.id}
              className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 bg-[#FAF9FE]"
            >
              <div className="text-sm">
                <p className="font-bold text-slate-900">
                  {a.label}{' '}
                  {a.is_default && (
                    <span className="ml-1.5 px-2 py-0.5 rounded-full bg-twiggy-100 text-twiggy-700 text-[10px] font-bold">
                      Default
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-600">
                  {a.line1}
                  {a.area ? `, ${a.area}` : ''}, {a.city} – {a.pincode}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!a.is_default && (
                  <button
                    type="button"
                    onClick={() => handleSetDefault(a.id)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-twiggy-200 text-twiggy-700 text-xs font-bold"
                  >
                    Set Default
                  </button>
                )}
                {user.addresses.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteAddr(a.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddAddress} className="grid sm:grid-cols-12 gap-3 pt-2 border-t border-slate-100">
          <input
            type="text"
            placeholder="Label (Home/Work)"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs"
          />
          <input
            type="text"
            placeholder="Street address"
            required
            value={line1}
            onChange={(e) => setLine1(e.target.value)}
            className="sm:col-span-4 px-3 py-2 rounded-xl border border-slate-200 text-xs"
          />
          <input
            type="text"
            placeholder="Area"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs"
          />
          <select
            value={addrCity}
            onChange={(e) => setAddrCity(e.target.value)}
            className="sm:col-span-2 px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white"
          >
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="sm:col-span-2 px-3 py-2 rounded-xl bg-twiggy-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </form>
      </div>

      {/* MCP Integration & Eval Token Helper */}
      <div className="bg-white rounded-3xl border border-twiggy-100 shadow-card p-6 space-y-4">
        <div className="flex items-center gap-2 text-twiggy-700 font-extrabold">
          <KeyRound className="w-5 h-5" /> MCP Server & Eval Token
        </div>
        <p className="text-xs text-slate-600">
          Connect MCP Inspector, Claude Desktop, or Cursor to{' '}
          <code className="px-1.5 py-0.5 rounded bg-twiggy-50 text-twiggy-700 font-mono">{mcpUrl}</code>{' '}
          with a Bearer token. Generate an isolated evaluation user token below:
        </p>
        <button
          type="button"
          onClick={generateEvalToken}
          className="px-4 py-2 rounded-xl bg-twiggy-50 hover:bg-twiggy-100 border border-twiggy-200 text-twiggy-700 text-xs font-bold"
        >
          Generate Fresh Eval Token (POST /api/eval/token)
        </button>

        {evalToken && (
          <div className="rounded-2xl bg-slate-900 text-emerald-300 p-4 font-mono text-xs flex items-center justify-between gap-3">
            <span className="truncate">{evalToken}</span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(evalToken);
                setCopied(true);
              }}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white inline-flex items-center gap-1 shrink-0"
            >
              <Copy className="w-3.5 h-3.5" /> {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
