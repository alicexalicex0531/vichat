import { Capacitor, CapacitorHttp } from '@capacitor/core';

/**
 * Cross-platform HTTP wrapper that mimics the parts of `fetch()` we use.
 *
 * On native (Android/iOS) it uses CapacitorHttp which makes the request from
 * the native layer — bypassing WebView CORS restrictions. This allows us to
 * call APIs that don't whitelist our origin (e.g. Pioneer, OpenAI direct).
 *
 * On web it falls back to the standard browser fetch — so CORS rules still
 * apply in browsers (which is why Pioneer won't work on desktop).
 */

interface HttpFetchOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers?: Record<string, string>;
  body?: string;
}

interface HttpFetchResponse {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
  text: () => Promise<string>;
}

function tryParseJson(s: string): unknown {
  try { return JSON.parse(s); } catch { return s; }
}

export async function httpFetch(
  url: string,
  options: HttpFetchOptions = {},
): Promise<HttpFetchResponse> {
  if (Capacitor.isNativePlatform()) {
    // Native HTTP — bypasses WebView CORS
    const data =
      typeof options.body === 'string' ? tryParseJson(options.body) : options.body;

    const response = await CapacitorHttp.request({
      url,
      method: options.method || 'GET',
      headers: options.headers,
      data: data as Record<string, unknown> | undefined,
    });

    return {
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      json: async () =>
        typeof response.data === 'string'
          ? JSON.parse(response.data)
          : response.data,
      text: async () =>
        typeof response.data === 'string'
          ? response.data
          : JSON.stringify(response.data),
    };
  }

  // Web — standard browser fetch (CORS rules apply)
  const doFetch = async (target: string): Promise<HttpFetchResponse> => {
    const res = await fetch(target, {
      method: options.method,
      headers: options.headers,
      body: options.body,
    });
    return {
      ok: res.ok,
      status: res.status,
      json: () => res.json(),
      text: () => res.text(),
    };
  };

  try {
    return await doFetch(url);
  } catch (err) {
    // 直連失敗（多半是 CORS 被擋，fetch 會 reject）→ 改走同源的 CORS 代理再試一次。
    // 開發時：Vite dev server 的 corsProxyPlugin；部署後：Netlify Function（同路徑）。
    try {
      return await doFetch(`/__cors_proxy__?url=${encodeURIComponent(url)}`);
    } catch {
      throw err; // 代理也失敗，丟回原始錯誤（比較好懂）
    }
  }
}
