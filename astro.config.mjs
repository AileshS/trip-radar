import { defineConfig } from 'astro/config';

// Static site: every page is pre-rendered from the JSON in /data at build time.
export default defineConfig({
  output: 'static',
});
