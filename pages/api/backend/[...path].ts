import type { NextApiRequest, NextApiResponse } from 'next';

export const config = {
  api: {
    bodyParser: false,
    responseLimit: false,
  },
};

const UPSTREAM_TIMEOUT_MS = 28_000;
const PUBLIC_CACHEABLE_GET_PATHS = new Set(['/event/getAllEvent', '/event/getEvent']);

function readRawBody(req: NextApiRequest): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = UPSTREAM_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const backendBase = (
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    ''
  ).replace(/\/$/, '');

  if (!backendBase) {
    return res.status(500).json({ detail: 'Backend API URL is not configured.' });
  }

  const rawSegments = req.query.path;
  const segments = Array.isArray(rawSegments)
    ? rawSegments
    : rawSegments
    ? [rawSegments]
    : [];
  const upstreamPath = `/${segments.join('/')}`;

  const searchParams = new URLSearchParams();
  let bypassCache = false;
  for (const [key, value] of Object.entries(req.query)) {
    if (key === 'path') continue;
    if (key === '_nocache' || key === '_t') {
      bypassCache = true;
      continue;
    }
    if (Array.isArray(value)) {
      value.forEach((v) => searchParams.append(key, v));
    } else if (typeof value === 'string') {
      searchParams.append(key, value);
    }
  }

  const queryString = searchParams.toString();
  const targetUrl = `${backendBase}${upstreamPath}${queryString ? `?${queryString}` : ''}`;

  const method = (req.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {};

  if (typeof req.headers['content-type'] === 'string' && req.headers['content-type']) {
    headers['Content-Type'] = req.headers['content-type'];
  }
  if (typeof req.headers['authorization'] === 'string' && req.headers['authorization']) {
    headers['Authorization'] = req.headers['authorization'];
  }
  if (typeof req.headers['accept'] === 'string' && req.headers['accept']) {
    headers['Accept'] = req.headers['accept'];
  }

  let bodyBuffer: Buffer | undefined;
  if (method !== 'GET' && method !== 'HEAD') {
    bodyBuffer = await readRawBody(req);
  }

  const isIdempotentGet = method === 'GET';
  const maxAttempts = isIdempotentGet ? 2 : 1;
  let upstreamRes: Response | null = null;
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      upstreamRes = await fetchWithTimeout(targetUrl, {
        method,
        headers,
        body: bodyBuffer && bodyBuffer.length > 0 ? new Uint8Array(bodyBuffer) : undefined,
      });

      if (
        isIdempotentGet &&
        attempt < maxAttempts &&
        [502, 503, 504].includes(upstreamRes.status)
      ) {
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
      break;
    } catch (err) {
      lastError = err;
      if (isIdempotentGet && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
    }
  }

  if (!upstreamRes) {
    const isTimeout =
      lastError instanceof Error && lastError.name === 'AbortError';
    return res.status(504).json({
      detail: isTimeout
        ? 'The event server took too long to wake up. Please tap Retry.'
        : 'Unable to reach the backend service right now. Please try again.',
    });
  }

  const responseContentType =
    upstreamRes.headers.get('content-type') || 'application/json; charset=utf-8';
  res.setHeader('Content-Type', responseContentType);

  if (
    isIdempotentGet &&
    upstreamRes.ok &&
    !bypassCache &&
    PUBLIC_CACHEABLE_GET_PATHS.has(upstreamPath)
  ) {
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=15, stale-while-revalidate=60');
  } else {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  }

  const arrayBuffer = await upstreamRes.arrayBuffer();
  return res.status(upstreamRes.status).send(Buffer.from(arrayBuffer));
}
