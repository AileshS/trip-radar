import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';

// Pages are pre-rendered from the JSON in /data at build time.
// Only src/pages/api/* (prerender = false) run as Vercel Functions.
export default defineConfig({
  output: 'static',
  adapter: vercel(),
});
