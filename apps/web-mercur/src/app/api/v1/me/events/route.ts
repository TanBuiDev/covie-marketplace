import type { NextRequest } from 'next/server';

const api = process.env.COVIE_API_INTERNAL_URL || process.env.API_INTERNAL_BASE_URL || 'http://127.0.0.1:8081';

export async function GET(request: NextRequest) {
  // Compression can buffer small SSE frames until the next heartbeat.
  const headers = new Headers({ Accept: 'text/event-stream', 'Accept-Encoding': 'identity' });
  for (const name of ['cookie', 'authorization', 'last-event-id']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const response = await fetch(api + '/api/v1/me/events', {
    headers, cache: 'no-store', signal: request.signal, redirect: 'error',
  });
  const outgoing = new Headers(response.headers);
  outgoing.set('Cache-Control', 'no-store, private, no-transform');
  outgoing.set('X-Accel-Buffering', 'no');
  for (const name of ['connection', 'transfer-encoding', 'content-encoding', 'content-length']) {
    outgoing.delete(name);
  }
  return new Response(response.body, { status: response.status, headers: outgoing });
}
