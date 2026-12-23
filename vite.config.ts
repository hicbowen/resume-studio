import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Even the smallest unicode ranges should remain independently cacheable.
  build: { assetsInlineLimit: (path) => path.endsWith('.woff2') ? false : undefined },
})
