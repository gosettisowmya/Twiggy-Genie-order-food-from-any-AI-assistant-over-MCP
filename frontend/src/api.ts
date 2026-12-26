import type {
  Address,
  Cart,
  ChatMessage,
  ChatSession,
  Dish,
  Order,
  OrderPreview,
  Restaurant,
  ToolTraceItem,
  UserProfile,
} from './types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'twiggy_genie_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    let code: string | undefined;
    try {
      const err = await res.json();
      if (typeof err.detail === 'string') {
        msg = err.detail;
      } else if (err.detail && typeof err.detail === 'object') {
        msg = err.detail.message || msg;
        code = err.detail.code;
      } else if (err.message) {
        msg = err.message;
      }
    } catch {
      // ignore non-json error body
    }
    throw new ApiError(msg, res.status, code);
  }
  return res.json();
}

export const api = {
  getApiBase: () => API_BASE || window.location.origin,

  health: () => request<{ status: string; restaurants: number; dishes: number; agent_mode: string }>('/api/health'),

  filterMeta: () =>
    request<{
      cities: string[];
      cuisines: string[];
      diets: { value: string; label: string }[];
      allergens: string[];
    }>('/api/meta/filters'),

  publicRestaurants: (city?: string, limit = 8) =>
    request<{ restaurants: Restaurant[] }>(
      `/api/public/restaurants?limit=${limit}${city ? `&city=${encodeURIComponent(city)}` : ''}`,
    ),

  signup: (payload: {
    email: string;
    password: string;
    full_name: string;
    diet: string;
    allergens: string[];
    city: string;
    default_budget: number;
  }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (email: string, password: string) =>
    request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  createEvalToken: (payload: { diet: string; allergens: string[]; city: string; budget: number }) =>
    request<{ token: string }>('/api/eval/token', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getProfile: () => request<UserProfile>('/api/profile'),

  updateProfile: (payload: Partial<{ full_name: string; diet: string; allergens: string[]; city: string; default_budget: number }>) =>
    request<UserProfile>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  createAddress: (payload: { label: string; line1: string; area: string; city: string; pincode: string; is_default?: boolean }) =>
    request<Address>('/api/addresses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  setDefaultAddress: (id: string) => request<Address>(`/api/addresses/${id}/default`, { method: 'POST' }),

  deleteAddress: (id: string) => request<{ ok: boolean }>(`/api/addresses/${id}`, { method: 'DELETE' }),

  searchRestaurants: (params: Record<string, string | number | boolean | undefined>) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== null) qs.set(k, String(v));
    });
    return request<{ city: string; count: number; restaurants: Restaurant[]; prompt_injections_neutralized: number }>(
      `/api/restaurants?${qs.toString()}`,
    );
  },

  getMenu: (restaurantId: string, params: Record<string, string | number | boolean | undefined> = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== null) qs.set(k, String(v));
    });
    return request<{
      restaurant: Restaurant;
      dishes: Dish[];
      total_menu_items: number;
      returned_count: number;
      excluded_unsafe_count: number;
    }>(`/api/restaurants/${encodeURIComponent(restaurantId)}/menu?${qs.toString()}`);
  },

  getCart: () => request<Cart>('/api/cart'),

  addToCart: (dishId: string, quantity = 1, allowReplaceRestaurant = false) =>
    request<Cart>('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify({ dish_id: dishId, quantity, allow_replace_restaurant: allowReplaceRestaurant }),
    }),

  updateCartItem: (dishId: string, quantity: number) =>
    request<Cart>(`/api/cart/items/${encodeURIComponent(dishId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    }),

  removeCartItem: (dishId: string) =>
    request<Cart>(`/api/cart/items/${encodeURIComponent(dishId)}`, { method: 'DELETE' }),

  clearCart: () => request<Cart>('/api/cart', { method: 'DELETE' }),

  previewOrder: () => request<OrderPreview>('/api/orders/preview', { method: 'POST' }),

  placeOrder: (confirmationId: string, confirmHighValue = false, notes = '') =>
    request<Order>('/api/orders', {
      method: 'POST',
      body: JSON.stringify({ confirmation_id: confirmationId, confirm_high_value: confirmHighValue, notes }),
    }),

  listOrders: () => request<Order[]>('/api/orders'),

  trackOrder: (orderId: string) => request<Order>(`/api/orders/${encodeURIComponent(orderId)}`),

  cancelOrder: (orderId: string, reason = 'Cancelled by user') =>
    request<Order>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  simulateAdvance: (orderId: string) =>
    request<Order>(`/api/orders/${encodeURIComponent(orderId)}/simulate`, { method: 'POST' }),

  chatEngine: () =>
    request<{ mode: string; model: string; gemini_configured: boolean; warning: string | null; mcp_endpoint: string }>(
      '/api/chat/engine',
    ),

  listSessions: () => request<ChatSession[]>('/api/chat/sessions'),

  getSessionMessages: (sessionId: string) => request<ChatMessage[]>(`/api/chat/sessions/${sessionId}/messages`),

  deleteSession: (sessionId: string) => request<{ ok: boolean }>(`/api/chat/sessions/${sessionId}`, { method: 'DELETE' }),

  async streamChat(
    message: string,
    sessionId: string | null,
    handlers: {
      onSession?: (id: string) => void;
      onToolTrace?: (trace: ToolTraceItem) => void;
      onToken?: (text: string) => void;
      onDone?: (payload: { session_id: string; message: ChatMessage; cart: Cart }) => void;
    },
  ): Promise<void> {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE}/api/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ message, session_id: sessionId }),
    });
    if (!res.ok || !res.body) {
      throw new ApiError(`Streaming chat failed (${res.status})`, res.status);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const chunks = buffer.split('\n\n');
      buffer = chunks.pop() || '';

      for (const chunk of chunks) {
        const lines = chunk.split('\n');
        let eventName = 'message';
        let dataLine = '';
        for (const line of lines) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          if (line.startsWith('data:')) dataLine += line.slice(5).trim();
        }
        if (!dataLine) continue;
        try {
          const parsed = JSON.parse(dataLine);
          if (eventName === 'session' && handlers.onSession) handlers.onSession(parsed.session_id);
          else if (eventName === 'tool_trace' && handlers.onToolTrace) handlers.onToolTrace(parsed);
          else if (eventName === 'token' && handlers.onToken) handlers.onToken(parsed.text);
          else if (eventName === 'done' && handlers.onDone) handlers.onDone(parsed);
        } catch {
          // ignore malformed event chunk
        }
      }
    }
  },
};
