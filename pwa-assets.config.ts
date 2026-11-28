import { defineConfig, minimal2023Preset as preset } from '@vite-pwa/assets-generator/config';

// `npm run icons` turns public/favicon.svg into the PNG icons the manifest lists.
// Maskable and Apple icons sit on a forest field, so the rounded corners disappear when
// Android or iOS apply their own mask.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...preset,
    transparent: { ...preset.transparent, padding: 0 },
    maskable: { ...preset.maskable, padding: 0.2, resizeOptions: { background: '#2F5D50' } },
    apple: { ...preset.apple, padding: 0.15, resizeOptions: { background: '#2F5D50' } },
  },
  images: ['public/favicon.svg'],
});
