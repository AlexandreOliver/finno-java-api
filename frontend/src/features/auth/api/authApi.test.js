import { afterEach, expect, test, vi } from 'vitest';
import { authorizedFetch, login } from './authApi';

afterEach(() => {
  vi.unstubAllGlobals();
});

test('refreshes an expired JWT and retries the request', async () => {
  let refreshRequests = 0;
  let accountRequests = 0;
  const fetchMock = vi.fn(async (url, options) => {
    const path = String(url);
    if (path.endsWith('/api/v1/auth/login')) {
      return { ok: true, json: async () => ({ accessToken: 'expired-jwt', tokenType: 'Bearer', expiresIn: 900 }) };
    }
    if (path.endsWith('/api/v1/auth/refresh')) {
      refreshRequests += 1;
      return { ok: true, json: async () => ({ accessToken: 'refreshed-jwt', tokenType: 'Bearer', expiresIn: 900 }) };
    }
    if (path.endsWith('/api/v1/accounts')) {
      accountRequests += 1;
      if (accountRequests === 1) {
        expect(options.headers.get('Authorization')).toBe('Bearer expired-jwt');
        return { ok: false, status: 401, json: async () => ({}) };
      }
      expect(options.headers.get('Authorization')).toBe('Bearer refreshed-jwt');
      return { ok: true, status: 200, json: async () => [] };
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);

  await login('ana@example.com', 'senha-segura-123');
  const response = await authorizedFetch('/api/v1/accounts');

  expect(response.ok).toBe(true);
  expect(refreshRequests).toBe(1);
  expect(accountRequests).toBe(2);
});
