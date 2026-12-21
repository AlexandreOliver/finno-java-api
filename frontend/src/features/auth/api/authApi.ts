import { ApiError, throwResponseError } from '../../../shared/api/ApiError';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') ?? '';
let accessToken: string | null = null;
let refreshRequest: Promise<string | null> | null = null;
let onAuthenticationLost: () => void = () => {};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function tokenFrom(value: unknown): string {
  if (!isRecord(value) || typeof value.accessToken !== 'string' || value.tokenType !== 'Bearer') {
    throw new ApiError('A API retornou uma resposta de autenticação inválida.');
  }
  return value.accessToken;
}

function setAccessToken(token: string | null) {
  accessToken = token;
}

export function setAuthenticationLostHandler(handler: () => void): () => void {
  onAuthenticationLost = handler;
  return () => {
    if (onAuthenticationLost === handler) {
      onAuthenticationLost = () => {};
    }
  };
}

async function readTokenResponse(response: Response, fallback: string): Promise<string> {
  if (!response.ok) {
    return throwResponseError(response, fallback);
  }
  return tokenFrom(await response.json());
}

export async function login(email: string, password: string): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/api/v1/auth/login`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  setAccessToken(await readTokenResponse(response, 'Não foi possível entrar. Verifique suas credenciais.'));
}

export function refreshAccessToken(): Promise<string | null> {
  if (refreshRequest) {
    return refreshRequest;
  }

  refreshRequest = (async () => {
    const response = await fetch(`${apiBaseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });

    if (response.status === 401) {
      setAccessToken(null);
      return null;
    }
    setAccessToken(await readTokenResponse(response, 'Não foi possível renovar sua autenticação.'));
    return accessToken;
  })().finally(() => {
    refreshRequest = null;
  });

  return refreshRequest;
}

export async function logout(): Promise<void> {
  try {
    const response = await fetch(`${apiBaseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!response.ok) {
      await throwResponseError(response, 'Não foi possível encerrar a sessão no servidor.');
    }
  } finally {
    setAccessToken(null);
  }
}

export async function authorizedFetch(path: string, init?: RequestInit): Promise<Response> {
  if (!accessToken) {
    const token = await refreshAccessToken();
    if (!token) {
      onAuthenticationLost();
      throw new ApiError('Sua autenticação expirou. Entre novamente.');
    }
  }

  const send = () => {
    const headers = new Headers(init?.headers);
    headers.set('Authorization', `Bearer ${accessToken}`);
    return fetch(`${apiBaseUrl}${path}`, {
      ...init,
      credentials: 'include',
      headers,
    });
  };

  const response = await send();
  if (response.status !== 401) {
    return response;
  }

  const token = await refreshAccessToken();
  if (!token) {
    onAuthenticationLost();
    throw new ApiError('Sua autenticação expirou. Entre novamente.');
  }
  return send();
}

export async function registerAccount(request: {
  name: string;
  email: string;
  password: string;
}): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/api/v1/auth/register`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    await throwResponseError(response, 'Não foi possível criar sua conta. Tente novamente.');
  }
}
