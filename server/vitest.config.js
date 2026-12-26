import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    testTimeout: 30000, // the analysis tools (eslint, pylint) can take a few seconds
    env: {
      // Roomy limits so the normal tests never hit them. The rate limit tests set their own small ones.
      RATE_LIMIT_API: '100000',
      RATE_LIMIT_CREATE: '100000',
      RATE_LIMIT_AI: '100000',
    },
  },
})
