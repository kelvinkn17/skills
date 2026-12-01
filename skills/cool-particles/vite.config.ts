import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Served at skills.klvn.dev/cool-particles, so it builds into that folder and links under it
export default defineConfig({
  base: '/cool-particles/',
  build: { outDir: 'dist/cool-particles' },
  plugins: [react()],
})
