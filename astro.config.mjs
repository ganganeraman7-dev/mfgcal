import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  site: 'https://mfgcal.com',
  trailingSlash: 'always',
  output: 'server',
  adapter: cloudflare({
    platformProxy: { enabled: true },
  }),
  integrations: [sitemap({
    filter: (page) => !['/403/', '/500/', '/maintenance/', '/workspace/'].some(p => page.includes(p)),
  })],
  vite: {
    plugins: [tailwindcss()],
  },
});
