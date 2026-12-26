import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom', // a fake browser, so components can be tested without opening one
    include: ['tests/**/*.test.jsx'],
    testTimeout: 30000, // the first test that draws the whole report page can be slow on a normal laptop
    hookTimeout: 30000,
  },
})
