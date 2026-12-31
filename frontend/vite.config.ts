import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // First versions with light-dark(). For older targets the build rewrites it to variables that need
  // `color-scheme` in the CSS, but theme.ts sets that from JavaScript: colours would be transparent.
  build: { cssTarget: ['chrome123', 'edge123', 'firefox120', 'safari17.5'] },
  server: { proxy: { '/api': 'http://127.0.0.1:8010' } },
})
