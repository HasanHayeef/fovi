import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

/** Tells browsers to run only fovi's own code, so a script smuggled into the page does nothing. */
const contentPolicy = (api) => ({
  name: 'content-policy',
  apply: 'build', // the dev server needs scripts this blocks
  transformIndexHtml: () => [{
    tag: 'meta',
    injectTo: 'head-prepend',
    attrs: {
      'http-equiv': 'Content-Security-Policy',
      content: [
        "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "font-src 'self' data:",
        `img-src 'self' data: blob: ${api}`, `connect-src 'self' ${api}`,
        "object-src 'none'", "base-uri 'none'", "form-action 'self'",
      ].join('; ').replaceAll(' ;', ';'),
    },
  }],
})

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), contentPolicy(loadEnv(mode, process.cwd()).VITE_API_ROOT ?? 'http://127.0.0.1:8000')],
}))
