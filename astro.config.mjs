import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://mfgcal.com',
  integrations: [sitemap({
    filter: (page) => !['/403/', '/500/', '/maintenance/'].some(p => page.includes(p)),
  })],
  vite: {
    plugins: [tailwindcss()],
  },
});
