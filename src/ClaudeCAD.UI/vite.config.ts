import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Single-file output for easy embedding
    rollupOptions: {
      output: {
        manualChunks: undefined
      }
    }
  },
  // WebView2 loads via file:// — no server required in production
  base: './'
})
