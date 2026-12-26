import React, { useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from './api';
import { LayoutShell } from './components/LayoutShell';
import { AuthPage } from './pages/AuthPage';
import { CartPage } from './pages/CartPage';
import { ChatDashboard } from './pages/ChatDashboard';
import { DiscoverPage } from './pages/DiscoverPage';
import { LandingPage } from './pages/LandingPage';
import { OrdersPage } from './pages/OrdersPage';
import { ProfilePage } from './pages/ProfilePage';
import type { Cart, Order, PageRoute, UserProfile } from './types';

export default function App() {
  const [route, setRoute] = useState<PageRoute>('landing');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setBooting(false);
      return;
    }
    Promise.all([api.getProfile(), api.getCart()])
      .then(([prof, c]) => {
        setUser(prof);
        setCart(c);
        setRoute('chat');
      })
      .catch(() => {
        setStoredToken(null);
      })
      .finally(() => setBooting(false));
  }, []);

  const handleAuthSuccess = async (profile: UserProfile) => {
    setUser(profile);
    try {
      setCart(await api.getCart());
    } catch {
      setCart(null);
    }
    setRoute('chat');
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setStoredToken(null);
    setUser(null);
    setCart(null);
    setSelectedOrderId(null);
    setRoute('landing');
  };

  const navigate = (r: PageRoute) => {
    if (!user && ['chat', 'discover', 'cart', 'orders', 'profile'].includes(r)) {
      setRoute('login');
      return;
    }
    setRoute(r);
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7FC]">
        <div className="w-10 h-10 rounded-full border-4 border-twiggy-200 border-t-twiggy-600 animate-spin" />
      </div>
    );
  }

  if (route === 'landing') {
    return <LandingPage onNavigate={navigate} isAuthenticated={!!user} />;
  }

  if (route === 'login' || route === 'signup') {
    return <AuthPage mode={route} onNavigate={navigate} onAuthSuccess={handleAuthSuccess} />;
  }

  if (!user) {
    return <AuthPage mode="login" onNavigate={navigate} onAuthSuccess={handleAuthSuccess} />;
  }

  return (
    <LayoutShell
      route={route}
      onNavigate={navigate}
      user={user}
      cartCount={cart?.item_count || 0}
      onLogout={handleLogout}
    >
      {route === 'chat' && (
        <ChatDashboard
          user={user}
          cart={cart}
          onCartChange={setCart}
          onNavigate={navigate}
          onOpenOrder={(oid) => {
            setSelectedOrderId(oid);
            setRoute('orders');
          }}
        />
      )}
      {route === 'discover' && <DiscoverPage user={user} onCartChange={setCart} />}
      {route === 'cart' && (
        <CartPage
          cart={cart}
          onCartChange={setCart}
          onNavigate={navigate}
          onOrderPlaced={(o: Order) => setSelectedOrderId(o.order_id)}
        />
      )}
      {route === 'orders' && (
        <OrdersPage
          selectedOrderId={selectedOrderId}
          onSelectOrder={setSelectedOrderId}
          onNavigate={navigate}
        />
      )}
      {route === 'profile' && <ProfilePage user={user} onUserChange={setUser} />}
    </LayoutShell>
  );
}
