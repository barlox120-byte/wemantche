import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'preload-critical-webp-images',
        apply: 'build',
        transformIndexHtml(html, ctx) {
          if (!ctx.bundle) return html;
          const tags: Array<{ tag: string; attrs: Record<string, string>; injectTo: 'head' }> = [];
          for (const fileName of Object.keys(ctx.bundle)) {
            if (/assets\/hero_wemantche_student_.*\.webp$/i.test(fileName)) {
              tags.push({
                tag: 'link',
                attrs: {
                  rel: 'preload',
                  as: 'image',
                  href: '/' + fileName,
                  type: 'image/webp',
                  fetchpriority: 'high',
                },
                injectTo: 'head',
              });
            } else if (/assets\/contact_blue_handset_.*\.webp$/i.test(fileName)) {
              tags.push({
                tag: 'link',
                attrs: {
                  rel: 'prefetch',
                  as: 'image',
                  href: '/' + fileName,
                  type: 'image/webp',
                },
                injectTo: 'head',
              });
            }
          }
          return { html, tags };
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('chart.js')) return 'vendor-charts';
            if (id.includes('/motion/') || id.includes('framer-motion')) return 'vendor-motion';
            if (id.includes('react-router')) return 'vendor-router';
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('scheduler')) return 'vendor-react';
            if (id.includes('lucide-react')) return 'vendor-icons';
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
