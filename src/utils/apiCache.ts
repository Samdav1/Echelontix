const CACHE_PREFIX = 'echelontix_cache_v1:';

export const EVENTS_ALL_TTL = 5 * 60 * 1000;
export const EVENT_DETAIL_TTL = 2 * 60 * 1000;
export const CREATOR_DATA_TTL = 60 * 1000;
export const USER_TICKETS_TTL = 2 * 60 * 1000;
export const USER_PROFILE_TTL = 5 * 60 * 1000;
export const USER_INTERESTS_TTL = 2 * 60 * 1000;

interface CacheEnvelope<T> {
  data: T;
  storedAt: number;
  ttlMs: number;
}

const memoryCache = new Map<string, CacheEnvelope<unknown>>();

export function readCache<T>(
  key: string,
  allowStale = false
): { data: T; isFresh: boolean } | null {
  const fullKey = `${CACHE_PREFIX}${key}`;
  const now = Date.now();

  let entry = memoryCache.get(fullKey) as CacheEnvelope<T> | undefined;

  if (!entry && typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(fullKey);
      if (raw) {
        const parsed = JSON.parse(raw) as CacheEnvelope<T>;
        if (parsed && 'data' in parsed && typeof parsed.storedAt === 'number') {
          entry = parsed;
          memoryCache.set(fullKey, parsed);
        }
      }
    } catch {
      // Ignore corrupt cache entries
    }
  }

  if (!entry) return null;

  const isFresh = now - entry.storedAt < entry.ttlMs;
  if (!isFresh && !allowStale) return null;

  return { data: entry.data, isFresh };
}

export function writeCache<T>(key: string, data: T, ttlMs: number): void {
  const fullKey = `${CACHE_PREFIX}${key}`;
  const envelope: CacheEnvelope<T> = {
    data,
    storedAt: Date.now(),
    ttlMs,
  };
  memoryCache.set(fullKey, envelope);

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(fullKey, JSON.stringify(envelope));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export function invalidateCache(keyOrPrefix: string): void {
  const fullPrefix = `${CACHE_PREFIX}${keyOrPrefix}`;

  for (const key of Array.from(memoryCache.keys())) {
    if (key.startsWith(fullPrefix)) {
      memoryCache.delete(key);
    }
  }

  if (typeof window !== 'undefined') {
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && key.startsWith(fullPrefix)) {
          localStorage.removeItem(key);
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }
}

export function invalidateAllEventCaches(eventId?: string): void {
  invalidateCache('events:all');
  if (eventId) {
    invalidateCache(`event:${eventId}`);
  } else {
    invalidateCache('event:');
  }
}

export function invalidateCreatorCaches(): void {
  invalidateCache('creator:');
}

export function invalidateUserCaches(): void {
  invalidateCache('tickets:user');
  invalidateCache('profile:');
  invalidateCache('interests:');
}
