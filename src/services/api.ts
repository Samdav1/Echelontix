import {
  EventCategory,
  EventItem,
  PendingSignupData,
  PurchasedTicket,
  TicketTier,
  UserProfile,
} from '../types';
import { BANK_CODE_MAPPING } from '../utils/banks';
import { getProcessedImageUrl } from '../utils/imageUtils';
import {
  CREATOR_DATA_TTL,
  EVENT_DETAIL_TTL,
  EVENTS_ALL_TTL,
  USER_INTERESTS_TTL,
  USER_PROFILE_TTL,
  USER_TICKETS_TTL,
  invalidateAllEventCaches,
  invalidateCache,
  invalidateCreatorCaches,
  invalidateUserCaches,
  readCache,
  writeCache,
} from '../utils/apiCache';

export const TOKEN_STORAGE_KEY = 'token';
export const USER_STORAGE_KEY = 'echelontix_user';

export class ApiError extends Error {
  status: number;
  data?: unknown;

  constructor(message: string, status = 500, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '');
}

export function isApiConfigured(): boolean {
  return Boolean(getApiBaseUrl());
}

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setAuthToken(token: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function clearAuthToken(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  invalidateUserCaches();
  invalidateCreatorCaches();
}

function extractErrorMessage(data: unknown, fallback: string): string {
  if (!data) return fallback;
  if (typeof data === 'string') return data || fallback;

  if (typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    if (typeof obj.detail === 'string' && obj.detail.trim()) {
      return obj.detail;
    }
    if (Array.isArray(obj.detail) && obj.detail.length > 0) {
      const messages = obj.detail
        .map((item) => {
          if (typeof item === 'string') return item;
          if (item && typeof item === 'object' && 'msg' in item) {
            return String((item as { msg: unknown }).msg);
          }
          return JSON.stringify(item);
        })
        .filter(Boolean);
      if (messages.length > 0) return messages.join(', ');
    }
    if (typeof obj.message === 'string' && obj.message.trim()) {
      return obj.message;
    }
    if (typeof obj.error === 'string' && obj.error.trim()) {
      return obj.error;
    }
  }

  return fallback;
}

interface ApiFetchOptions extends Omit<RequestInit, 'body'> {
  body?: BodyInit | Record<string, unknown> | null;
  tokenOverride?: string | null;
  absoluteUrl?: boolean;
  skipAuth?: boolean;
  retryGet?: boolean;
  bustCache?: boolean;
}

function shouldUseSameOriginProxy(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.location?.origin) &&
    /^https?:/.test(window.location.origin)
  );
}

function appendCacheBuster(url: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_nocache=1&_t=${Date.now()}`;
}

export async function apiFetch<T = any>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const {
    body,
    tokenOverride,
    absoluteUrl,
    skipAuth,
    retryGet,
    bustCache,
    headers: customHeaders,
    ...rest
  } = options;

  const baseUrl = getApiBaseUrl();
  if (!absoluteUrl && !baseUrl) {
    throw new ApiError('Service is temporarily unavailable. Please try again shortly.', 500);
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const useProxy = !absoluteUrl && shouldUseSameOriginProxy();
  let targetUrl = absoluteUrl
    ? path
    : useProxy
    ? `/api/backend${normalizedPath}`
    : `${baseUrl}${normalizedPath}`;

  if (bustCache && !absoluteUrl) {
    targetUrl = appendCacheBuster(targetUrl);
  }

  const headers = new Headers(customHeaders);
  const token = skipAuth ? null : tokenOverride !== undefined ? tokenOverride : getAuthToken();

  // Attach Bearer token only when needed and only to our own API calls
  if (
    !skipAuth &&
    token &&
    (absoluteUrl ? targetUrl.startsWith(baseUrl) : true) &&
    !headers.has('Authorization')
  ) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let preparedBody: BodyInit | undefined;
  if (body instanceof FormData || body instanceof URLSearchParams || typeof body === 'string') {
    preparedBody = body;
    if (body instanceof URLSearchParams && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/x-www-form-urlencoded');
    }
  } else if (body && typeof body === 'object') {
    preparedBody = JSON.stringify(body);
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
  }

  const method = (rest.method || 'GET').toUpperCase();
  const maxAttempts = retryGet && method === 'GET' ? 2 : 1;
  let response: Response | null = null;
  let lastFetchError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      response = await fetch(targetUrl, {
        ...rest,
        cache: bustCache ? 'no-store' : rest.cache,
        headers,
        body: preparedBody,
      });

      if (retryGet && method === 'GET' && attempt < maxAttempts && [502, 503, 504].includes(response.status)) {
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
      break;
    } catch (err) {
      lastFetchError = err;
      if (retryGet && method === 'GET' && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
      throw err;
    }
  }

  if (!response) {
    throw lastFetchError instanceof Error
      ? lastFetchError
      : new ApiError('Unable to reach service. Please try again.', 503);
  }

  const contentType = response.headers.get('content-type') || '';
  let parsed: unknown = null;
  if (contentType.includes('application/json')) {
    parsed = await response.json().catch(() => null);
  } else {
    const text = await response.text().catch(() => '');
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text || null;
    }
  }

  if (!response.ok) {
    throw new ApiError(
      extractErrorMessage(parsed, `Request failed with status ${response.status}`),
      response.status,
      parsed
    );
  }

  return parsed as T;
}

export function mapBackendProfileToUserProfile(
  raw: Record<string, any>,
  fallbackUserId?: string
): UserProfile {
  const brand = String(raw.brandname || raw.brand_name || '').trim();
  const hasBrand = brand !== '';
  const id = String(raw.user_id || raw.id || fallbackUserId || `usr_${Date.now()}`);
  const name = String(raw.name || raw.username || raw.email?.split('@')[0] || 'Echelon User');
  const email = String(raw.email || '');
  const phone = String(raw.phone_no || raw.phoneno || raw.phoneNo || '');
  const address = String(raw.address || '');

  return {
    id,
    name,
    email,
    phone,
    address,
    brandname: brand || undefined,
    organizationName: hasBrand ? brand : undefined,
    role: hasBrand ? 'organizer' : 'attendee',
    avatar:
      raw.avatar ||
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=200&auto=format&fit=crop',
    savedEventIds: Array.isArray(raw.savedEventIds) ? raw.savedEventIds : [],
    tickets: [],
  };
}

function normalizeCategory(rawCategory?: string): EventCategory {
  const val = (rawCategory || '').trim().toLowerCase();
  if (val === 'music' || val === 'concert' || val.includes('music')) return 'Music';
  if (val === 'nightlife' || val === 'party' || val === 'rave') return 'Nightlife';
  if (val === 'comedy') return 'Comedy';
  if (val === 'campus') return 'Campus';
  if (val === 'tech' || val === 'technology') return 'Tech';
  if (val === 'business' || val === 'conference') return 'Business';
  if (val === 'gaming') return 'Gaming';
  if (val === 'masterclass') return 'Masterclass';
  if (val.includes('vip') || val.includes('luxury')) return 'VIP & Luxury';
  return (rawCategory?.trim() as EventCategory) || 'Music';
}

export interface BackendTable {
  id: number;
  name: string;
  capacity: number;
  available_tables?: number;
  price: string | number;
}

export interface BackendEvent {
  id: number | string;
  brand_name?: string;
  event_name: string;
  event_address?: string;
  time_in?: string;
  time_out?: string;
  summary?: string;
  picture?: string | null;
  price?: string | number;
  vip_price?: string | number;
  vvip_price?: string | number;
  vvvip_price?: string | number;
  table_price?: string | number;
  category?: string;
  date: string;
  account_name?: string;
  account_number?: string;
  bank?: string;
  attendees?: number;
  purchase_count?: number;
  attendees_count?: number;
  tickets_sold?: number;
  total_tickets_sold?: number;
  total_attendees?: number;
  maxAttendees?: number;
  revenue?: number;
  table_categories?: BackendTable[];
}

export function getTicketPurchaseCount(
  event?: {
    purchaseCount?: number;
    ticketsSold?: number;
    attendeesCount?: number;
    purchase_count?: number;
    tickets_sold?: number;
    attendees_count?: number;
  } | null
): number {
  if (!event) return 0;
  const val =
    event.purchaseCount ??
    event.ticketsSold ??
    event.attendeesCount ??
    event.purchase_count ??
    event.tickets_sold ??
    event.attendees_count ??
    0;
  return Number.isFinite(Number(val)) ? Math.max(0, Number(val)) : 0;
}

export function mapBackendEventToEventItem(
  rawEvent: BackendEvent,
  tables: BackendTable[] = []
): EventItem {
  const eventId = String(rawEvent.id);
  const rawTablesFromEvent = Array.isArray(rawEvent.table_categories)
    ? rawEvent.table_categories
    : [];
  const effectiveTables = tables.length > 0 ? tables : rawTablesFromEvent;

  const regularPrice = parseFloat(String(rawEvent.price ?? '0')) || 0;
  const vipPrice = parseFloat(String(rawEvent.vip_price ?? '0')) || 0;
  const vvipPrice = parseFloat(String(rawEvent.vvip_price ?? '0')) || 0;
  const vvvipPrice = parseFloat(String(rawEvent.vvvip_price ?? '0')) || 0;

  const tiers: TicketTier[] = [];
  const tableNames = new Set(effectiveTables.map((t) => String(t.name || '').toLowerCase().trim()));
  const hasRegularTable = Array.from(tableNames).some(
    (name) =>
      name === 'regular' ||
      name.startsWith('regular ') ||
      name.startsWith('regular(') ||
      name === 'free entry'
  );

  if (regularPrice >= 0 && !hasRegularTable) {
    tiers.push({
      id: `tier-regular-${eventId}`,
      name: regularPrice === 0 && effectiveTables.length === 0 ? 'Free Entry' : 'Regular',
      price: regularPrice,
      description: 'Standard event admission pass with digital QR verification.',
      available: 100,
      total: 100,
      perks: ['Fast-track QR entry', 'General floor access'],
      isPopular: true,
      backendType: 'regular',
    });
  }

  if (vipPrice > 0 && !tableNames.has('vip')) {
    tiers.push({
      id: `tier-vip-${eventId}`,
      name: 'VIP',
      price: vipPrice,
      description: 'VIP access with priority gate entry and lounge privileges.',
      available: 50,
      total: 50,
      perks: ['Priority VIP queue', 'VIP lounge access'],
      backendType: 'vip',
    });
  }

  if (vvipPrice > 0 && !tableNames.has('vvip')) {
    tiers.push({
      id: `tier-vvip-${eventId}`,
      name: 'VVIP',
      price: vvipPrice,
      description: 'Ultra-exclusive VVIP hospitality & front-stage access.',
      available: 25,
      total: 25,
      perks: ['VVIP deck access', 'Dedicated concierge'],
      backendType: 'vvip',
    });
  }

  if (vvvipPrice > 0 && !tableNames.has('vvvip')) {
    tiers.push({
      id: `tier-vvvip-${eventId}`,
      name: 'VVVIP',
      price: vvvipPrice,
      description: 'Top-tier VVVIP experience with backstage hospitality.',
      available: 10,
      total: 10,
      perks: ['All-access backstage', 'Private table hospitality'],
      backendType: 'vvvip',
    });
  }

  effectiveTables.forEach((table) => {
    const tablePrice = parseFloat(String(table.price ?? '0')) || 0;
    const capacity = Number(table.capacity ?? 100) || 100;
    const available = Number(table.available_tables ?? capacity);
    tiers.push({
      id: `table-${table.id}`,
      tableId: table.id,
      name: table.name,
      price: tablePrice,
      description: `${table.name} (${capacity} capacity)`,
      available,
      total: capacity,
      perks: ['Instant QR pass', 'Verified Echelontix admission'],
      isSoldOut: available <= 0,
      backendType: table.name.replace(/\s+/g, '_'),
    });
  });

  if (tiers.length === 0) {
    tiers.push({
      id: `tier-regular-${eventId}`,
      name: 'Regular',
      price: regularPrice,
      description: 'General admission pass.',
      available: 100,
      total: 100,
      perks: ['Digital QR entry'],
      backendType: 'regular',
    });
  }

  const validPrices = tiers.map((t) => t.price).filter((p) => !Number.isNaN(p));
  const startingPrice = validPrices.length > 0 ? Math.min(...validPrices) : regularPrice;
  const address = rawEvent.event_address || 'Lagos, Nigeria';
  const addressParts = address.split(',').map((s) => s.trim()).filter(Boolean);
  const city = addressParts.length > 1 ? addressParts[addressParts.length - 1] : addressParts[0] || 'Lagos';
  const venue = addressParts[0] || address;
  const imageUrl = getProcessedImageUrl(rawEvent.picture);
  const brandName = rawEvent.brand_name || 'Echelontix Organizer';

  const totalCapacityFromTiers = tiers.reduce((sum, t) => sum + (t.total || 0), 0);
  const soldFromTables = effectiveTables.reduce((sum, table) => {
    const capacity = Number(table.capacity ?? 0) || 0;
    const available = Number(table.available_tables ?? capacity);
    return sum + Math.max(0, capacity - available);
  }, 0);
  const explicitAttendees = Number(
    rawEvent.purchase_count ??
      rawEvent.tickets_sold ??
      rawEvent.attendees_count ??
      rawEvent.attendees ??
      rawEvent.total_tickets_sold ??
      rawEvent.total_attendees ??
      0
  );
  const attendeesCount = Math.max(
    Number.isFinite(explicitAttendees) ? explicitAttendees : 0,
    soldFromTables
  );

  return {
    id: eventId,
    slug: `${rawEvent.event_name.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-')}-${eventId}`,
    title: rawEvent.event_name,
    tagline: rawEvent.summary ? rawEvent.summary.slice(0, 120) : 'Live experience powered by Echelontix.',
    description: rawEvent.summary || 'Experience curated live entertainment with instant QR pass delivery.',
    category: normalizeCategory(rawEvent.category),
    image: imageUrl,
    galleryImages: [imageUrl],
    date: rawEvent.date,
    time: rawEvent.time_in || '08:00 PM',
    timeOut: rawEvent.time_out || '',
    location: {
      venue,
      city,
      state: city,
      country: 'Nigeria',
      address,
    },
    startingPrice,
    ticketTiers: tiers,
    organizer: {
      id: brandName,
      name: brandName,
      avatar:
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=200&auto=format&fit=crop',
      verified: true,
      rating: 4.9,
      followersCount: 1200,
      eventsHosted: 1,
    },
    rating: 4.9,
    reviewsCount: 0,
    attendeesCount,
    purchaseCount: attendeesCount,
    ticketsSold: attendeesCount,
    maxCapacity: Number(rawEvent.maxAttendees || totalCapacityFromTiers || 100),
    revenue: rawEvent.revenue !== undefined ? Number(rawEvent.revenue) : undefined,
    isFeatured: true,
    isTrending: true,
    tags: [rawEvent.category || 'Event', city].filter(Boolean),
    payout:
      rawEvent.bank || rawEvent.account_name || rawEvent.account_number
        ? {
            bank: rawEvent.bank || '',
            accountName: rawEvent.account_name || '',
            accountNumber: rawEvent.account_number || '',
          }
        : undefined,
    backendPrices: {
      price: String(rawEvent.price ?? '0'),
      vip_price: String(rawEvent.vip_price ?? '0'),
      vvip_price: String(rawEvent.vvip_price ?? '0'),
      vvvip_price: String(rawEvent.vvvip_price ?? '0'),
      table_price: String(rawEvent.table_price ?? '0'),
    },
  };
}

// ============================================================================
// AUTH & PROFILE APIs
// ============================================================================

export async function loginUser(
  email: string,
  password: string
): Promise<{ token: string; user: UserProfile }> {
  const loginRes = await apiFetch<{ access_token?: string; token?: string; user_id?: string }>(
    '/auth/login',
    {
      method: 'POST',
      body: { email, password },
    }
  );

  const token = loginRes.access_token || loginRes.token;
  if (!token) {
    throw new ApiError('Authentication succeeded but no access token was returned.', 500);
  }

  setAuthToken(token);

  const profileRes = await apiFetch<Record<string, any>>('/profile/getProfile', {
    method: 'GET',
    tokenOverride: token,
  });

  const user = mapBackendProfileToUserProfile(profileRes, loginRes.user_id);
  return { token, user };
}

export function getCachedProfile(): UserProfile | null {
  return readCache<UserProfile>('profile:me', true)?.data ?? null;
}

export async function getCurrentProfile(forceRefresh = false): Promise<UserProfile> {
  if (!forceRefresh) {
    const cached = readCache<UserProfile>('profile:me', false);
    if (cached?.data) {
      return cached.data;
    }
  }

  const profileRes = await apiFetch<Record<string, any>>('/profile/getProfile', {
    method: 'GET',
    bustCache: forceRefresh,
    retryGet: true,
  });
  const mapped = mapBackendProfileToUserProfile(profileRes);
  writeCache('profile:me', mapped, USER_PROFILE_TTL);
  return mapped;
}

export async function signupUser(pending: PendingSignupData): Promise<void> {
  const payload: Record<string, unknown> = {
    username: pending.name,
    email: pending.email,
    password: pending.password,
    phoneNo: pending.phone,
    address: pending.address,
  };

  if (pending.role === 'organizer' && pending.organizationName) {
    payload.brandName = pending.organizationName;
  }

  await apiFetch('/auth/signup', {
    method: 'POST',
    body: payload,
  });
}

export interface ResendCodePayload {
  email: string;
  username?: string;
  password?: string;
}

export async function resendVerificationCode(
  payload: ResendCodePayload
): Promise<{ message: string }> {
  const body: Record<string, string> = {
    email: payload.email.trim(),
  };

  if (payload.username && payload.username.trim().length >= 3) {
    body.username = payload.username.trim();
  }
  if (payload.password && payload.password.length >= 8) {
    body.password = payload.password;
  }

  const data = await apiFetch<{ message?: string }>('/auth/resend-verification-code', {
    method: 'POST',
    body,
  });

  return {
    message: data?.message || 'A new verification code has been sent to your email',
  };
}

export async function verifyEmailAndCreateProfile(
  pending: PendingSignupData,
  code: string
): Promise<{ token: string; user: UserProfile }> {
  const verifyRes = await apiFetch<{
    access_token?: string;
    token?: string;
    user_id?: string;
    profile?: Record<string, any>;
  }>('/auth/verify-code', {
    method: 'POST',
    body: {
      email: pending.email,
      code,
    },
  });

  let token = verifyRes?.access_token || verifyRes?.token;
  let userId =
    verifyRes?.user_id ||
    (verifyRes?.profile?.user_id ? String(verifyRes.profile.user_id) : undefined) ||
    (verifyRes?.profile?.id ? String(verifyRes.profile.id) : undefined);

  if (!token) {
    const loginRes = await apiFetch<{ access_token?: string; token?: string; user_id?: string }>(
      '/auth/login',
      {
        method: 'POST',
        body: {
          email: pending.email,
          password: pending.password,
        },
      }
    );
    token = loginRes.access_token || loginRes.token;
    userId = userId || loginRes.user_id;
  }

  if (!token) {
    throw new ApiError(
      'Verification succeeded, but no authentication token was returned to create profile.',
      500
    );
  }

  setAuthToken(token);

  const profileEndpoint =
    pending.role === 'organizer' ? '/profile/creatorProfile' : '/profile/userProfile';

  const profileParams = new URLSearchParams({
    name: pending.name,
    email: pending.email,
    phone_no: pending.phone,
    address: pending.address,
  });

  if (pending.role === 'organizer' && pending.organizationName) {
    profileParams.set('brand_name', pending.organizationName);
  }

  await apiFetch(profileEndpoint, {
    method: 'POST',
    body: profileParams,
    tokenOverride: token,
  });

  try {
    const profileRes = await apiFetch<Record<string, any>>('/profile/getProfile', {
      method: 'GET',
      tokenOverride: token,
    });
    return {
      token,
      user: mapBackendProfileToUserProfile(profileRes, userId),
    };
  } catch {
    return {
      token,
      user: {
        id: userId || `usr_${Date.now()}`,
        name: pending.name,
        email: pending.email,
        phone: pending.phone,
        address: pending.address,
        role: pending.role === 'organizer' ? 'organizer' : 'attendee',
        brandname: pending.role === 'organizer' ? pending.organizationName : undefined,
        organizationName: pending.role === 'organizer' ? pending.organizationName : undefined,
        campus: pending.campus,
        avatar:
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=200&auto=format&fit=crop',
        savedEventIds: [],
        tickets: [],
      },
    };
  }
}

export async function requestPasswordReset(email: string, newPassword: string): Promise<void> {
  await apiFetch('/auth/reset-password', {
    method: 'POST',
    body: { email, newPassword },
  });
}

export async function confirmPasswordReset(
  email: string,
  code: string,
  newPassword: string
): Promise<void> {
  await apiFetch('/auth/verify-code', {
    method: 'POST',
    body: { email, code, newPassword },
  });
}

export async function updateUserProfile(profile: {
  name: string;
  email: string;
  phone: string;
  address: string;
  brandName?: string;
  isOrganizer: boolean;
}): Promise<void> {
  const endpoint = profile.isOrganizer ? '/profile/updatecreator' : '/profile/updateuser';
  const payload = new URLSearchParams({
    name: profile.name,
    email: profile.email,
    phone_no: profile.phone,
    address: profile.address,
  });

  if (profile.isOrganizer && profile.brandName) {
    payload.set('brand_name', profile.brandName);
  }

  await apiFetch(endpoint, {
    method: 'PUT',
    body: payload,
  });

  invalidateCreatorCaches();
  invalidateUserCaches();
}

// ============================================================================
// EVENT & PAYOUT APIs
// ============================================================================

let inFlightAllEvents: Promise<EventItem[]> | null = null;

export function getCachedAllEvents(): EventItem[] | null {
  return readCache<EventItem[]>('events:all', true)?.data ?? null;
}

export function getCachedEventById(eventId: string): EventItem | null {
  return readCache<EventItem>(`event:${eventId}`, true)?.data ?? null;
}

export async function getAllEvents(forceRefresh = false): Promise<EventItem[]> {
  if (!forceRefresh && inFlightAllEvents) {
    return inFlightAllEvents;
  }

  const requestPromise = (async () => {
    const data = await apiFetch<{ event?: BackendEvent[]; events?: BackendEvent[] } | BackendEvent[]>(
      '/event/getAllEvent',
      {
        method: 'GET',
        skipAuth: true,
        retryGet: true,
        bustCache: forceRefresh,
      }
    );

    const list = Array.isArray(data)
      ? data
      : Array.isArray(data?.event)
      ? data.event
      : Array.isArray(data?.events)
      ? data.events
      : [];

    const mapped = list.map((ev) => mapBackendEventToEventItem(ev));
    writeCache('events:all', mapped, EVENTS_ALL_TTL);
    return mapped;
  })();

  if (!forceRefresh) {
    inFlightAllEvents = requestPromise;
  }

  try {
    return await requestPromise;
  } finally {
    if (!forceRefresh) {
      inFlightAllEvents = null;
    }
  }
}

export async function getEventById(eventId: string, forceRefresh = false): Promise<EventItem> {
  const data = await apiFetch<Record<string, any>>(
    `/event/getEvent?eventId=${encodeURIComponent(eventId)}`,
    {
      method: 'GET',
      skipAuth: true,
      retryGet: true,
      bustCache: forceRefresh,
    }
  );

  let rawEvent: BackendEvent | null = null;
  let tables: BackendTable[] = [];

  if (data && data.events && !Array.isArray(data.events)) {
    rawEvent = data.events;
    tables = data.table || data.tables || [];
  } else if (data && data.event) {
    rawEvent = Array.isArray(data.event) ? data.event[0] : data.event;
    tables = data.table || data.tables || [];
  } else if (data && typeof data === 'object' && 'event_name' in data) {
    rawEvent = data as BackendEvent;
    tables = data.table || data.tables || [];
  }

  if (!rawEvent) {
    throw new ApiError('Event data format invalid or event not found.', 404);
  }

  const mapped = mapBackendEventToEventItem(rawEvent, tables);
  writeCache(`event:${eventId}`, mapped, EVENT_DETAIL_TTL);
  return mapped;
}

export async function setupPaystackSubaccount(params: {
  business_name: string;
  bank_name: string;
  account_number: string;
  percentage_charge?: number;
}): Promise<void> {
  const subaccountUrl = process.env.NEXT_PUBLIC_SETUP_SUBACCOUNT_URL;
  if (!subaccountUrl) return;

  const bankCode = BANK_CODE_MAPPING[params.bank_name.toUpperCase()];
  if (!bankCode) {
    throw new ApiError('Selected bank is not valid for Paystack payout setup.', 400);
  }

  await apiFetch(subaccountUrl, {
    method: 'POST',
    absoluteUrl: true,
    body: {
      business_name: params.business_name,
      settlement_bank: bankCode,
      account_number: params.account_number,
      percentage_charge: params.percentage_charge ?? 20,
    },
  });
}

export interface CreateEventApiParams {
  brandName: string;
  eventName: string;
  date: string;
  timeIn: string;
  timeOut: string;
  eventAddress: string;
  summary: string;
  category: string;
  accountName: string;
  accountNumber: string;
  bank: string;
  isFree: boolean;
  imageFile: File | null;
  tiers: TicketTier[];
}

export async function createEventWithTiers(
  params: CreateEventApiParams
): Promise<{ eventId: string; raw: unknown }> {
  const isPaid = !params.isFree && params.tiers.some((t) => t.price > 0);
  if (isPaid && process.env.NEXT_PUBLIC_SETUP_SUBACCOUNT_URL) {
    await setupPaystackSubaccount({
      business_name: params.accountName,
      bank_name: params.bank,
      account_number: params.accountNumber,
      percentage_charge: 20,
    });
  }

  const mainPrice = params.tiers.length > 0 ? String(params.tiers[0].price || 0) : '0';
  const formData = new FormData();
  formData.append('brand_name', params.brandName);
  formData.append('event_name', params.eventName);
  formData.append('date', params.date);
  formData.append('time_in', params.timeIn);
  formData.append('time_out', params.timeOut);
  formData.append('event_address', params.eventAddress);
  formData.append('summary', params.summary);
  formData.append('category', params.category);
  formData.append('account_name', params.isFree ? '' : params.accountName);
  formData.append('account_number', params.isFree ? '' : params.accountNumber);
  formData.append('bank', params.isFree ? '' : params.bank);
  formData.append('price', mainPrice);
  formData.append('vip_price', '0');
  formData.append('vvip_price', '0');
  formData.append('vvvip_price', '0');

  if (params.imageFile) {
    formData.append('file', params.imageFile);
  }

  const eventRes = await apiFetch<Record<string, any>>('/event/event', {
    method: 'POST',
    body: formData,
  });

  const eventId = String(
    eventRes?.userInfo?.id || eventRes?.id || eventRes?.event_id || ''
  );

  if (params.tiers.length > 0 && eventId) {
    const tablesPayload = params.tiers.map((tier) => ({
      tableName: tier.name,
      tablePrice: Number(tier.price) || 0,
      tableCapacity: Number(tier.total) || 100,
      available_tables: Number(tier.available ?? tier.total) || 100,
    }));

    try {
      await apiFetch('/event/tableCreation', {
        method: 'POST',
        body: {
          event_id: Number(eventId) || eventId,
          tables: tablesPayload,
        },
      });
    } catch (tableErr) {
      // Mirror v2: don't fail the whole event creation if secondary table creation fails
      console.error('Failed to create ticket tables:', tableErr);
    }
  }

  invalidateAllEventCaches(eventId || undefined);
  invalidateCreatorCaches();

  return { eventId, raw: eventRes };
}

export async function getCreatorEvents(
  brandName: string,
  forceRefresh = false
): Promise<EventItem[]> {
  const trimmedBrand = brandName.trim();
  const cacheKey = `creator:events:${trimmedBrand.toLowerCase()}`;

  try {
    const data = await apiFetch<BackendEvent[]>(
      `/event/getEventCreated?brand=${encodeURIComponent(trimmedBrand)}`,
      {
        method: 'GET',
        bustCache: forceRefresh,
        retryGet: true,
      }
    );
    const mapped = Array.isArray(data) ? data.map((ev) => mapBackendEventToEventItem(ev)) : [];
    writeCache(cacheKey, mapped, CREATOR_DATA_TTL);
    return mapped;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return [];
    }
    throw err;
  }
}

export interface CreatorDashboardData {
  totalRevenue: number;
  totalTickets: number;
  events: EventItem[];
}

export async function getCreatorDashboard(
  brandName: string,
  forceRefresh = false
): Promise<CreatorDashboardData> {
  const trimmedBrand = brandName.trim();
  const cacheKey = `creator:dashboard:${trimmedBrand.toLowerCase()}`;

  try {
    const data = await apiFetch<{
      totalRevenue?: number;
      totalTickets?: number;
      totalTicket?: number;
      events?: BackendEvent[];
    }>(`/event/getDashboard?brand=${encodeURIComponent(trimmedBrand)}`, {
      method: 'GET',
      bustCache: forceRefresh,
      retryGet: true,
    });

    const eventsList = Array.isArray(data?.events)
      ? data.events.map((ev) => mapBackendEventToEventItem(ev))
      : [];

    const result: CreatorDashboardData = {
      totalRevenue: Number(data?.totalRevenue || 0),
      totalTickets: Number(data?.totalTickets ?? data?.totalTicket ?? 0),
      events: eventsList,
    };
    writeCache(cacheKey, result, CREATOR_DATA_TTL);
    return result;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return { totalRevenue: 0, totalTickets: 0, events: [] };
    }
    throw err;
  }
}

export async function updateEventWithTables(params: {
  event: EventItem;
  brandName: string;
  imageFile?: File | null;
}): Promise<EventItem | null> {
  const { event, brandName, imageFile } = params;

  const editableTables = event.ticketTiers.filter((t) => t.tableId !== undefined);
  if (editableTables.length > 0) {
    await apiFetch('/event/updateTableCreation', {
      method: 'PUT',
      body: {
        tables: editableTables.map((t) => ({
          id: t.tableId,
          tableName: t.name.trim(),
          tablePrice: Number(t.price) || 0,
          tableCapacity: Number(t.total) || 0,
          available_tables: Number(t.available ?? t.total) || 0,
        })),
      },
    });
  }

  const primaryPrice =
    event.ticketTiers.length > 0
      ? String(event.ticketTiers[0].price ?? 0)
      : event.backendPrices?.price ?? String(event.startingPrice || 0);

  const formData = new FormData();
  formData.append('event_id', event.id);
  formData.append('brand_name', (brandName || event.organizer.name || '').trim());
  formData.append('event_name', event.title.trim());
  formData.append('event_address', (event.location.address || event.location.venue).trim());
  formData.append('time_in', event.time || '');
  formData.append('time_out', event.timeOut || '');
  formData.append('summary', event.description || '');
  formData.append('price', primaryPrice);
  formData.append('category', event.category || '');
  formData.append('date', event.date.slice(0, 10));
  formData.append('account_name', (event.payout?.accountName || '').trim());
  formData.append('account_number', (event.payout?.accountNumber || '').trim());
  formData.append('bank', (event.payout?.bank || '').trim());
  formData.append('vip_price', event.backendPrices?.vip_price ?? '0');
  formData.append('vvip_price', event.backendPrices?.vvip_price ?? '0');
  formData.append('table_price', event.backendPrices?.table_price ?? '0');
  formData.append('vvvip_price', event.backendPrices?.vvvip_price ?? '0');

  if (imageFile) {
    formData.append('file', imageFile);
  }

  const updateRes = await apiFetch<{
    updatedEvent?: BackendEvent;
    event?: BackendEvent;
  }>('/event/updateEvent', {
    method: 'PUT',
    body: formData,
  });

  invalidateAllEventCaches(event.id);
  invalidateCreatorCaches();
  invalidateCache('tickets:user');
  invalidateCache('interests:');

  const rawUpdated = updateRes?.updatedEvent || updateRes?.event;
  if (rawUpdated && typeof rawUpdated === 'object' && 'event_name' in rawUpdated) {
    const mapped = mapBackendEventToEventItem(rawUpdated);
    return {
      ...mapped,
      ticketTiers:
        rawUpdated.table_categories && rawUpdated.table_categories.length > 0
          ? mapped.ticketTiers
          : event.ticketTiers,
      attendeesCount: Math.max(mapped.attendeesCount, event.attendeesCount || 0),
      purchaseCount: Math.max(mapped.attendeesCount, event.attendeesCount || 0),
      ticketsSold: Math.max(mapped.attendeesCount, event.attendeesCount || 0),
    };
  }

  return null;
}

export async function deleteEvent(eventId: string): Promise<void> {
  const payload = new URLSearchParams({ event_id: eventId });
  await apiFetch('/event/deleteEvent', {
    method: 'DELETE',
    body: payload,
  });

  invalidateAllEventCaches(eventId);
  invalidateCreatorCaches();
  invalidateCache('tickets:user');
  invalidateCache('interests:');
}

// ============================================================================
// TICKET CHECKOUT & GATE SCANNER APIs
// ============================================================================

export interface BackendAttendedTicket {
  id: number | string;
  user_id?: number | string;
  event_id?: number | string;
  attended_at?: string | null;
  email?: string | null;
  qrcode_url?: string | null;
  token?: string | null;
  ticket_code?: string | null;
  ticket_type?: string | null;
  isVerified?: boolean;
  verified_at?: string | null;
  created_at?: string | null;
  event_name?: string | null;
  event_address?: string | null;
  date?: string | null;
  time_in?: string | null;
  time_out?: string | null;
  picture?: string | null;
  category?: string | null;
  summary?: string | null;
  price?: number | string | null;
  event?: {
    id?: number | string;
    event_name?: string | null;
    event_address?: string | null;
    date?: string | null;
    time_in?: string | null;
    time_out?: string | null;
    picture?: string | null;
    category?: string | null;
    summary?: string | null;
    price?: number | string | null;
  } | null;
}

export function mapBackendTicketToPurchasedTicket(
  raw: BackendAttendedTicket,
  user?: UserProfile | null
): PurchasedTicket {
  const ticketId = String(raw.ticket_code || raw.token || raw.id);
  const orderId = raw.id ? `ORD-${raw.id}` : `ORD-${ticketId}`;
  const eventId = String(raw.event_id ?? raw.event?.id ?? '');
  const eventTitle = String(raw.event?.event_name || raw.event_name || 'Echelontix Event');
  const eventImage = getProcessedImageUrl(raw.event?.picture || raw.picture);
  const eventDate = String(
    raw.event?.date || raw.date || new Date().toISOString().slice(0, 10)
  );
  const eventTime = String(raw.event?.time_in || raw.time_in || '08:00 PM');
  const address = String(raw.event?.event_address || raw.event_address || '');
  const addressParts = address
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const venue = addressParts[0] || address || 'Lagos Venue';
  const city =
    addressParts.length > 1 ? addressParts[addressParts.length - 1] : addressParts[0] || 'Lagos';
  const rawPrice = raw.event?.price ?? raw.price ?? 0;
  const pricePaid = Number(rawPrice) || 0;
  const email = String(raw.email || user?.email || '');

  return {
    ticketId,
    orderId,
    eventId,
    eventTitle,
    eventImage,
    eventDate,
    eventTime,
    venue,
    city,
    tierName: String(raw.ticket_type || 'Regular'),
    pricePaid,
    quantity: 1,
    holderName: user?.name || (email ? email.split('@')[0] : 'VIP Guest'),
    holderEmail: email,
    holderPhone: String(user?.phone || ''),
    qrCodeValue: String(raw.token || raw.ticket_code || ticketId),
    purchaseDate: String(raw.attended_at || raw.created_at || new Date().toISOString()),
    status: raw.isVerified ? 'used' : 'valid',
  };
}

export function getCachedAttendedEvents(): PurchasedTicket[] | null {
  return readCache<PurchasedTicket[]>('tickets:user', true)?.data ?? null;
}

export async function getAttendedEvents(
  forceRefresh = false,
  user?: UserProfile | null
): Promise<PurchasedTicket[]> {
  if (!forceRefresh) {
    const cached = readCache<PurchasedTicket[]>('tickets:user', false);
    if (cached?.data) {
      return cached.data;
    }
  }

  try {
    const data = await apiFetch<
      | BackendAttendedTicket[]
      | {
          event?: BackendAttendedTicket[];
          events?: BackendAttendedTicket[];
          tickets?: BackendAttendedTicket[];
        }
    >('/event/getAttendedEvents', {
      method: 'GET',
      bustCache: forceRefresh,
      retryGet: true,
    });

    const list = Array.isArray(data)
      ? data
      : Array.isArray(data?.event)
      ? data.event
      : Array.isArray(data?.events)
      ? data.events
      : Array.isArray(data?.tickets)
      ? data.tickets
      : [];

    const mapped = list
      .map((item) => mapBackendTicketToPurchasedTicket(item, user))
      .sort((a, b) => {
        const tsA = Date.parse(a.purchaseDate) || 0;
        const tsB = Date.parse(b.purchaseDate) || 0;
        return tsB - tsA;
      });

    writeCache('tickets:user', mapped, USER_TICKETS_TTL);
    return mapped;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return [];
    }
    throw err;
  }
}

export async function attendEvent(params: {
  event_id: string;
  email: string;
  ticket_type: string;
}): Promise<{ token: string; ticketCode: string; raw: Record<string, any> }> {
  const payload = new URLSearchParams({
    event_id: params.event_id,
    email: params.email,
    ticket_type: params.ticket_type,
  });

  const data = await apiFetch<Record<string, any>>('/event/attendEvent', {
    method: 'POST',
    body: payload,
  });

  const ticketObj = data?.ticket || data || {};
  const token = String(
    ticketObj.token || ticketObj.ticket_code || `ETX-${Date.now().toString().slice(-6)}`
  );
  const ticketCode = String(ticketObj.ticket_code || token);

  invalidateAllEventCaches(params.event_id);
  invalidateCreatorCaches();
  invalidateCache('tickets:user');

  return { token, ticketCode, raw: data };
}

export interface VerifiedTicketResponse {
  ticket?: Record<string, any>;
  event?: Record<string, any>;
  user?: Record<string, any>;
  message?: string;
}

export async function verifyTicketToken(token: string): Promise<VerifiedTicketResponse> {
  const payload = new URLSearchParams({ token });
  const res = await apiFetch<VerifiedTicketResponse>('/event/verifyToken', {
    method: 'POST',
    body: payload,
  });
  invalidateCache('tickets:user');
  invalidateCreatorCaches();
  return res;
}

// ============================================================================
// USER INTERESTS APIs
// ============================================================================

export async function getInterestedEvents(forceRefresh = false): Promise<{
  interests: string[];
  events: EventItem[];
}> {
  if (!forceRefresh) {
    const cached = readCache<{ interests: string[]; events: EventItem[] }>(
      'interests:events',
      false
    );
    if (cached?.data) {
      return cached.data;
    }
  }

  const data = await apiFetch<Record<string, any>>('/user/interestedEvents', {
    method: 'GET',
    bustCache: forceRefresh,
    retryGet: true,
  });

  let interests: string[] = [];
  let events: EventItem[] = [];

  if (Array.isArray(data)) {
    events = data.map((ev) => mapBackendEventToEventItem(ev));
    interests = Array.from(new Set(data.map((r) => r.category).filter(Boolean)));
  } else if (data && typeof data === 'object') {
    const rawInterests = data.interests;
    if (typeof rawInterests === 'string') {
      try {
        const parsed = JSON.parse(rawInterests);
        interests = Array.isArray(parsed) ? parsed : [];
      } catch {
        interests = rawInterests.split(',').map((s) => s.trim()).filter(Boolean);
      }
    } else if (Array.isArray(rawInterests)) {
      interests = rawInterests;
    }

    const rawEvents = data.events || data.data;
    if (Array.isArray(rawEvents)) {
      events = rawEvents.map((ev) => mapBackendEventToEventItem(ev));
    }
  }

  const result = { interests, events };
  writeCache('interests:events', result, USER_INTERESTS_TTL);
  return result;
}

export async function addUserInterests(interests: string[]): Promise<void> {
  const params = new URLSearchParams();
  interests.forEach((interest) => params.append('interests', interest));

  await apiFetch('/user/addInterests', {
    method: 'POST',
    body: params,
  });
  invalidateCache('interests:');
}
