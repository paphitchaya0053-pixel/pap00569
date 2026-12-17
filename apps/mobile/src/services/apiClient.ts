import { mobileEnv, requireApiBaseUrl } from '../config/env';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  saveTokens,
} from '../storage/tokenStorage';
import type { ApiResponse } from '../types/api';

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly requestId: string;

  constructor(code: string, message: string, status: number, requestId = 'unknown') {
    super(message);
    this.code = code;
    this.status = status;
    this.requestId = requestId;
  }
}

type SessionExpiredListener = () => void;
let sessionExpiredListener: SessionExpiredListener | null = null;

export function setSessionExpiredListener(listener: SessionExpiredListener | null): void {
  sessionExpiredListener = listener;
}

let inFlightRefresh: Promise<string | null> | null = null;
const DEFAULT_TIMEOUT_MS = 15_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiClientError('REQUEST_TIMEOUT', 'Request timed out', 408);
    }
    throw new ApiClientError('NETWORK_OFFLINE', 'Unable to reach server', 0);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Single-flight lock ensures concurrent 401 responses share one refresh request
 * instead of triggering Refresh Token Reuse Detection on the backend.
 */
async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    try {
      if (!mobileEnv.apiBaseUrl) {
        return null;
      }

      const refreshToken = await getRefreshToken();
      if (!refreshToken) {
        return null;
      }

      const response = await fetchWithTimeout(`${mobileEnv.apiBaseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      const payload = (await response.json()) as ApiResponse<{
        accessToken: string;
        refreshToken: string;
      }>;

      if (!response.ok || !payload.success) {
        await clearTokens();
        sessionExpiredListener?.();
        return null;
      }

      await saveTokens(payload.data.accessToken, payload.data.refreshToken);
      return payload.data.accessToken;
    } catch {
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    formData?: FormData;
    headers?: Record<string, string>;
    authenticated?: boolean;
  } = {}
): Promise<T> {
  let baseUrl: string;
  try {
    baseUrl = requireApiBaseUrl();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'API URL is not configured';
    throw new ApiClientError('CONFIG_MISSING', msg, 0);
  }

  const { method = 'GET', body, formData, headers: extraHeaders = {}, authenticated = false } = options;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...extraHeaders,
  };

  if (body !== undefined && !formData) {
    headers['Content-Type'] = 'application/json';
  }

  if (authenticated) {
    const token = await getAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const buildInit = (reqHeaders: Record<string, string>): RequestInit => ({
    method,
    headers: reqHeaders,
    body: formData ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });

  let response = await fetchWithTimeout(`${baseUrl}${path}`, buildInit(headers));

  if (authenticated && response.status === 401) {
    const newAccessToken = await refreshAccessTokenSingleFlight();
    if (newAccessToken) {
      response = await fetchWithTimeout(
        `${baseUrl}${path}`,
        buildInit({
          ...headers,
          Authorization: `Bearer ${newAccessToken}`,
        })
      );
    }
  }

  const payload = (await response.json()) as ApiResponse<T>;
  if (!response.ok || !payload.success) {
    const err = payload.success
      ? { code: 'HTTP_ERROR', message: 'Request failed' }
      : payload.error;
    throw new ApiClientError(err.code, err.message, response.status, payload.requestId);
  }

  return payload.data;
}
