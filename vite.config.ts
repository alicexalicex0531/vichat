import { defineConfig, type Plugin, type ViteDevServer } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// 開發用 CORS 代理：把 /__cors_proxy__?url=<target> 的請求在 Node 端（無 CORS 限制）
// 轉發到目標 API，再把回應傳回瀏覽器。只在 `npm run dev` 生效，讓桌面版也能連
// 不開放跨域的 API（例如 Nvidia）。API Key 只經過使用者自己的 localhost。
function corsProxyPlugin(): Plugin {
  return {
    name: 'vichat-cors-proxy-dev',
    configureServer(server: ViteDevServer) {
      server.middlewares.use('/__cors_proxy__', async (req, res) => {
        try {
          const u = new URL(req.url || '', 'http://localhost')
          const target = u.searchParams.get('url')
          if (!target) {
            res.statusCode = 400
            res.end(JSON.stringify({ error: { message: 'missing url param' } }))
            return
          }

          // 收集 request body（POST 用）
          const chunks: Buffer[] = []
          for await (const chunk of req) chunks.push(chunk as Buffer)
          const body = chunks.length ? Buffer.concat(chunks) : undefined

          // 轉發 headers（排除會干擾的 hop-by-hop / host 類）
          const skip = new Set([
            'host', 'connection', 'content-length', 'origin', 'referer', 'accept-encoding',
          ])
          const headers: Record<string, string> = {}
          for (const [k, v] of Object.entries(req.headers)) {
            if (skip.has(k)) continue
            if (typeof v === 'string') headers[k] = v
          }

          const upstream = await fetch(target, {
            method: req.method,
            headers,
            body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
          })

          res.statusCode = upstream.status
          res.setHeader(
            'content-type',
            upstream.headers.get('content-type') || 'application/json',
          )
          const buf = Buffer.from(await upstream.arrayBuffer())
          res.end(buf)
        } catch (err) {
          res.statusCode = 502
          res.end(JSON.stringify({ error: { message: 'proxy error: ' + String(err) } }))
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), corsProxyPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
})
