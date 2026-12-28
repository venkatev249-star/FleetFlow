import Redis from "ioredis";

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

const globalForRedis = globalThis as unknown as {
  __redisClient?: Redis | null;
  __redisReady?: boolean;
  __redisFailed?: boolean;
  __memCache?: Map<string, MemoryEntry>;
};

const memCache = globalForRedis.__memCache ?? new Map<string, MemoryEntry>();
globalForRedis.__memCache = memCache;

function getRedisClient(): Redis | null {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  if (globalForRedis.__redisFailed) return null;
  if (globalForRedis.__redisClient) return globalForRedis.__redisClient;

  try {
    const client = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 2000,
      retryStrategy(times) {
        if (times > 2) {
          globalForRedis.__redisFailed = true;
          globalForRedis.__redisReady = false;
          return null;
        }
        return Math.min(times * 300, 1000);
      },
    });

    client.on("ready", () => {
      globalForRedis.__redisReady = true;
      globalForRedis.__redisFailed = false;
    });

    client.on("error", () => {
      globalForRedis.__redisReady = false;
    });

    client.on("close", () => {
      globalForRedis.__redisReady = false;
    });

    globalForRedis.__redisClient = client;
    client.connect().catch(() => {
      globalForRedis.__redisReady = false;
      globalForRedis.__redisFailed = true;
    });

    return client;
  } catch {
    globalForRedis.__redisFailed = true;
    return null;
  }
}

export function getRedisStatus(): { mode: "redis" | "memory-fallback"; connected: boolean } {
  const ready = Boolean(globalForRedis.__redisReady && globalForRedis.__redisClient?.status === "ready");
  return {
    mode: ready ? "redis" : "memory-fallback",
    connected: ready,
  };
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const client = getRedisClient();
  if (client && globalForRedis.__redisReady) {
    try {
      const raw = await client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      // Fall back to memory
    }
  }
  const entry = memCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memCache.delete(key);
    return null;
  }
  try {
    return JSON.parse(entry.value) as T;
  } catch {
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds = 30): Promise<void> {
  const serialized = JSON.stringify(value);
  const client = getRedisClient();
  if (client && globalForRedis.__redisReady) {
    try {
      await client.set(key, serialized, "EX", ttlSeconds);
      return;
    } catch {
      // Fall back to memory
    }
  }
  memCache.set(key, {
    value: serialized,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

export async function cacheDel(key: string): Promise<void> {
  memCache.delete(key);
  const client = getRedisClient();
  if (client && globalForRedis.__redisReady) {
    try {
      await client.del(key);
    } catch {
      // Ignore
    }
  }
}

export async function cacheDelPattern(prefix: string): Promise<void> {
  for (const key of Array.from(memCache.keys())) {
    if (key.startsWith(prefix)) {
      memCache.delete(key);
    }
  }
  const client = getRedisClient();
  if (client && globalForRedis.__redisReady) {
    try {
      const keys = await client.keys(`${prefix}*`);
      if (keys.length > 0) {
        await client.del(...keys);
      }
    } catch {
      // Ignore
    }
  }
}
