import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.js'

export default mergeConfig(viteConfig, defineConfig({
  test: {
    environment: 'jsdom',
    // CI has no front-end/.env. Page tests parse absolute request URLs.
    env: {
      VITE_API_URL: 'http://localhost:3000',
    },
  },
}))
