import React, { useState } from 'react';
import {
  Compass,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  ShoppingCart,
  User as UserIcon,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { PageRoute, UserProfile } from '../types';

interface LayoutShellProps {
  route: PageRoute;
  onNavigate: (r: PageRoute) => void;
  user: UserProfile;
  cartCount: number;
  onLogout: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { route: PageRoute; label: string; icon: React.FC<any> }[] = [
  { route: 'chat', label: 'Chat with Genie', icon: MessageSquare },
  { route: 'discover', label: 'Restaurants', icon: Compass },
  { route: 'cart', label: 'Your Cart', icon: ShoppingCart },
  { route: 'orders', label: 'My Orders', icon: Package },
  { route: 'profile', label: 'Profile', icon: UserIcon },
];

export const LayoutShell: React.FC<LayoutShellProps> = ({
  route,
  onNavigate,
  user,
  cartCount,
  onLogout,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-twiggy-100 px-4 py-5">
      <div className="px-2 mb-7 flex items-center justify-between">
        <BrandLogo onClick={() => onNavigate('chat')} />
        <button
          type="button"
          className="lg:hidden p-1.5 rounded-lg hover:bg-twiggy-50 text-slate-600"
          onClick={() => setMobileOpen(false)}
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="space-y-1.5 flex-1">
        {NAV_ITEMS.map(({ route: r, label, icon: Icon }) => {
          const active = route === r;
          return (
            <button
              key={r}
              type="button"
              onClick={() => {
                onNavigate(r);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                active
                  ? 'bg-twiggy-100/90 text-twiggy-700 shadow-sm'
                  : 'text-slate-600 hover:bg-twiggy-50/70 hover:text-twiggy-700'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className={`w-4 h-4 ${active ? 'text-twiggy-700' : 'text-slate-500'}`} />
                {label}
              </span>
              {r === 'cart' && cartCount > 0 && (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-twiggy-600 text-white text-[11px] font-bold flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors mt-2"
        >
          <LogOut className="w-4 h-4" />
          Logout
        </button>
      </nav>

      {/* Bottom brand promo card matching mockup */}
      <div className="mt-4 rounded-2xl bg-gradient-to-br from-twiggy-50 via-white to-twiggy-100/70 border border-twiggy-100 p-3.5 text-center">
        <p className="text-xs font-bold text-slate-800 leading-snug mb-2">
          Delicious food,
          <br />
          smarter way!
        </p>
        <img
          src="https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=400&q=75"
          alt="Spicy noodles"
          className="w-full h-24 object-cover rounded-xl shadow-sm"
          loading="lazy"
        />
        <div className="mt-2.5 flex items-center justify-center gap-1.5 text-[11px] font-medium text-twiggy-700">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          {user.city} • {user.diet.toUpperCase()}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8F7FC]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile sidebar drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 max-w-[82vw] h-full shadow-2xl">{sidebarContent}</div>
          <div className="flex-1 bg-slate-900/35 backdrop-blur-[1px]" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile header */}
        <header className="lg:hidden sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-twiggy-100 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="p-2 rounded-xl hover:bg-twiggy-50 text-slate-700"
            >
              <Menu className="w-5 h-5" />
            </button>
            <BrandLogo compact onClick={() => onNavigate('chat')} />
          </div>
          <button
            type="button"
            onClick={() => onNavigate('cart')}
            className="relative p-2 rounded-xl bg-twiggy-50 text-twiggy-700"
          >
            <ShoppingCart className="w-5 h-5" />
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-twiggy-600 text-white text-[10px] font-bold flex items-center justify-center">
                {cartCount}
              </span>
            )}
          </button>
        </header>

        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </div>
  );
};
