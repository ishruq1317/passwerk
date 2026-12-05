/// <reference types="vitest/config" />
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/** Content Security Policy as a meta tag, built from the env: only this site, Supabase and (if set) Plausible. */
function csp(env: Record<string, string>): Plugin {
  const supabase = env.VITE_SUPABASE_URL ? new URL(env.VITE_SUPABASE_URL).origin : ''
  const plausible = env.VITE_PLAUSIBLE_DOMAIN ? 'https://plausible.io' : ''
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'wasm-unsafe-eval' ${plausible}`,
    "style-src 'self' 'unsafe-inline'", // React style attributes and the card's inline SVG styles
    `img-src 'self' data: blob: ${supabase}`,
    "font-src 'self' data:",
    `connect-src 'self' ${supabase} ${supabase.replace('https://', 'wss://')} ${plausible}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].map((d) => d.replace(/\s+/g, ' ').trim()).join('; ')
  return {
    name: 'passwerk-csp',
    apply: 'build', // the dev server needs inline scripts for hot reload
    transformIndexHtml: (html) => html.replace('<!--csp-->', `<meta http-equiv="Content-Security-Policy" content="${policy}" />`),
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    plugins: [react(), tailwindcss(), csp(env)],
    resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
    test: { include: ['src/**/*.test.ts', 'supabase/functions/_shared/**/*.test.ts'] },
  }
})
