export type PageRoute =
  | 'landing'
  | 'login'
  | 'signup'
  | 'chat'
  | 'discover'
  | 'cart'
  | 'orders'
  | 'profile';

export interface Address {
  id: string;
  label: string;
  line1: string;
  area: string;
  city: string;
  pincode: string;
  lat: number;
  lng: number;
  is_default: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  diet: 'veg' | 'nonveg' | 'jain' | 'egg';
  allergens: string[];
  city: string;
  default_budget: number;
  is_eval: boolean;
  addresses: Address[];
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  description_sanitized?: boolean;
  lat?: number;
  lng?: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  image_url: string;
  distance_km?: number | null;
  estimated_eta_minutes?: number | null;
  delivery_fee?: number | null;
  matching_dish_count?: number | null;
}

export interface Dish {
  id: string;
  restaurant_id: string;
  restaurant_name?: string | null;
  restaurant_is_open?: boolean | null;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg' | null;
  jain_friendly: boolean | null;
  spice_level: number;
  allergens: string[] | null;
  price: number;
  prep_minutes: number;
  rating: number;
  image_url: string;
  distance_km?: number | null;
  travel_minutes?: number | null;
  eta_minutes?: number | null;
  safe_for_user?: boolean;
  safety_reason?: string | null;
  recommendation_reason?: string | null;
}

export interface CartItem {
  id: string;
  dish_id: string;
  name: string;
  veg_type: string | null;
  jain_friendly: boolean | null;
  spice_level: number;
  allergens: string[] | null;
  unit_price: number;
  quantity: number;
  line_total: number;
  prep_minutes: number;
  image_url: string;
}

export interface Cart {
  cart_id: string;
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_is_open: boolean | null;
  restaurant_city: string | null;
  items: CartItem[];
  item_count: number;
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  eta_minutes: number | null;
  prep_minutes: number | null;
  travel_minutes: number | null;
  distance_km: number | null;
  budget: number;
  exceeds_budget: boolean;
  requires_high_value_confirm: boolean;
  delivery_address: Address | null;
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_is_open: boolean;
  items: CartItem[];
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  eta_minutes: number;
  prep_minutes: number;
  travel_minutes: number;
  distance_km: number;
  delivery_address: Address;
  budget: number;
  exceeds_budget: boolean;
  requires_high_value_confirm: boolean;
  high_value_warning: string | null;
  safety_verified: boolean;
  message: string;
}

export interface StatusEvent {
  status: string;
  timestamp: string;
  note: string;
}

export interface OrderItem {
  dish_id: string;
  dish_name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  unit_price: number;
  quantity: number;
  line_total: number;
  image_url: string;
}

export interface Order {
  order_id: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_cuisine: string;
  restaurant_city: string;
  restaurant_image_url: string;
  confirmation_id: string;
  status: 'PLACED' | 'ACCEPTED' | 'PREPARING' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELLED';
  status_history: StatusEvent[];
  items: OrderItem[];
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  eta_minutes: number;
  prep_minutes: number;
  travel_minutes: number;
  distance_km: number;
  delivery_address: Partial<Address>;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ToolTraceItem {
  tool: string;
  arguments: Record<string, unknown>;
  result_summary: unknown;
  ok: boolean;
  latency_ms: number;
  error?: string | null;
}

export interface ChatCard {
  type: 'dish' | 'cart' | 'preview' | 'order';
  data: any;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  role: 'user' | 'assistant';
  content: string;
  tool_trace: ToolTraceItem[];
  cards: ChatCard[];
  quick_replies: string[];
  meta: Record<string, any>;
  created_at: string;
}

export interface ChatSession {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}
