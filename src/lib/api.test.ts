import test from 'node:test';
import assert from 'node:assert/strict';
import { API } from './api';

function mockFetch(handler: (url: string, init?: RequestInit) => Promise<Response> | Response) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  }) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

test('API.list caches responses in memory, deduplicates concurrent calls, and invalidates on mutation', async () => {
  API.invalidate();
  let getCount = 0;
  const restore = mockFetch(async (url, init) => {
    const method = (init?.method || 'GET').toUpperCase();
    if (method === 'GET') {
      getCount++;
      return new Response(JSON.stringify({ data: [{ id: 'p1', title: `Version ${getCount}` }], total: 1 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return new Response(JSON.stringify({ id: 'p2', title: 'Created' }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' }
    });
  });

  try {
    // Two simultaneous identical requests coalesce into a single fetch
    const [a, b] = await Promise.all([
      API.list('products', { status: 'publié' }),
      API.list('products', { status: 'publié' })
    ]);
    assert.equal(getCount, 1);
    assert.equal(a.data[0].title, 'Version 1');
    assert.equal(b.data[0].title, 'Version 1');

    // Subsequent call within staleTime hits cache with 0 network calls
    const c = await API.list('products', { status: 'publié' });
    assert.equal(getCount, 1);
    assert.equal(c.data[0].title, 'Version 1');

    // Mutation on same table invalidates cache
    await API.create('products', { title: 'Created' });
    const d = await API.list('products', { status: 'publié' });
    assert.equal(getCount, 2);
    assert.equal(d.data[0].title, 'Version 2');
  } finally {
    API.invalidate();
    restore();
  }
});

test('API.list triggers silent SWR background revalidation when cached entry is stale', async () => {
  API.invalidate();
  let getCount = 0;
  const restore = mockFetch(async () => {
    getCount++;
    return new Response(JSON.stringify({ data: [{ id: 'p1', count: getCount }], total: 1 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  });

  try {
    const first = await API.list('categories');
    assert.equal(first.data[0].count, 1);

    let revalidatedCount: number | null = null;
    const staleHit = await API.list(
      'categories',
      {},
      {
        staleTime: 0,
        onRevalidate: res => {
          revalidatedCount = res.data[0].count;
        }
      }
    );

    // Returns cached version immediately
    assert.equal(staleHit.data[0].count, 1);

    // Wait briefly for silent background revalidation to resolve
    await new Promise(resolve => setTimeout(resolve, 25));
    assert.equal(getCount, 2);
    assert.equal(revalidatedCount, 2);
  } finally {
    API.invalidate();
    restore();
  }
});
