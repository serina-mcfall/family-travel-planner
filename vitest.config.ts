import { defineConfig } from 'vitest/config'

// Without this, Vitest would read vite.config.ts and only look inside
// src/client, silently missing every existing test.
export default defineConfig({
  test: { include: ['src/**/*.test.ts'] },
})
