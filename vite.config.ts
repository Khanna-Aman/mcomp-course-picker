import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * GitHub Pages cannot set custom response headers, so the content security policy
 * ships as a meta tag. It is added to production builds only: the dev server
 * injects inline styles and scripts that the policy would (rightly) block.
 * The site loads nothing from any other origin.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml() {
      return [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
      ];
    },
  };
}

// Relative base: the site is served from a project path on GitHub Pages
// (/mcomp-course-picker/), and every view is a hash route.
export default defineConfig({
  base: './',
  plugins: [react(), contentSecurityPolicy()],
  server: { port: 3000, open: false },
  build: { outDir: 'dist', sourcemap: false },
});
