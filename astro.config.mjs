import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://o2at.net',
  output: 'static',
  trailingSlash: 'always',
  // The content security policy blocks inline styles.
  build: { inlineStylesheets: 'never' },
});
