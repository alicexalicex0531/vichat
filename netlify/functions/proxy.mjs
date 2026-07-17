// Netlify Function：正式版的 CORS 代理
// 對應開發時 vite.config.ts 裡的 corsProxyPlugin。
// 讓部署到網頁後，瀏覽器也能連「不開放 CORS」的 API（如 Nvidia、Pioneer）。
//
// 安全性說明：
// - 使用者的 API Key 只是「即時轉發」通過這個函式，不會被儲存、記錄或寫進任何檔案。
// - 開放 CORS 的來源（OpenRouter、Cerebras）在瀏覽器直連即可，根本不會經過這裡。
// - 只有直連被 CORS 擋下時，前端才會 fallback 到這個代理。

// 只轉發這些必要 headers（避免把 Netlify 自身的 header 洩漏給上游 API）
const FORWARD_HEADERS = [
  'authorization',
  'content-type',
  'x-api-key',
  'api-key',
  'http-referer',
  'x-title',
  'anthropic-version',
  'accept',
];

export default async (req) => {
  try {
    const u = new URL(req.url);
    const target = u.searchParams.get('url');
    if (!target) {
      return new Response(
        JSON.stringify({ error: { message: 'missing url param' } }),
        { status: 400, headers: { 'content-type': 'application/json' } },
      );
    }

    const headers = {};
    for (const name of FORWARD_HEADERS) {
      const v = req.headers.get(name);
      if (v) headers[name] = v;
    }

    const method = req.method;
    const body =
      method === 'GET' || method === 'HEAD' ? undefined : await req.arrayBuffer();

    const upstream = await fetch(target, { method, headers, body });
    const buf = await upstream.arrayBuffer();

    return new Response(buf, {
      status: upstream.status,
      headers: {
        'content-type': upstream.headers.get('content-type') || 'application/json',
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: { message: 'proxy error: ' + String(err) } }),
      { status: 502, headers: { 'content-type': 'application/json' } },
    );
  }
};

// 讓這個函式直接回應 /__cors_proxy__ 路徑（跟開發版同路徑，前端不用改）
export const config = { path: '/__cors_proxy__' };
