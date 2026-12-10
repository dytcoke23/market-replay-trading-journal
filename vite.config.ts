import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    license: { fileName: 'THIRD-PARTY-LICENSES.md' },
    rollupOptions: {
      output: { manualChunks: { charting: ['lightweight-charts'] } },
    },
  },
})
