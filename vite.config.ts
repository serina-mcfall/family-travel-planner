import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: 'src/client',
  plugins: [react()],
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
  },
  server: {
    // wrangler dev runs the Worker on 8787; Vite forwards API calls to it.
    // '^/api/' (with the slash) so the code file /api.ts isn't forwarded too.
    proxy: { '^/api/': 'http://localhost:8787' },
  },
})
