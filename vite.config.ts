import { defineConfig } from 'vite'
import { resolve } from 'node:path'

// The planner is a self-contained Vite app that lives at /planner/.
// The existing static marketing site (root index.html, style.css, script.js, *.png)
// is intentionally NOT part of the Vite build — it is left byte-for-byte untouched
// and continues to be served exactly as before by your existing host (Apache/.htaccess).
//
//   npm run dev      -> dev server, opens the planner at /planner/
//   npm run build    -> generates the furniture catalog, type-checks, then builds the
//                       planner into /dist (deploy /dist under "/planner/" on your host)
export default defineConfig({
  root: '.',
  base: './',
  publicDir: 'public',
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  server: {
    open: '/planner/',
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Only the planner page is built. The marketing site is never processed by Vite.
    rollupOptions: {
      input: {
        planner: resolve(__dirname, 'planner/index.html'),
      },
    },
  },
})
