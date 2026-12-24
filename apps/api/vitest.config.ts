import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: {
    fs: {
      allow: ['..', '../..'],
    },
  },
  test: {
    globals: true,
    environment: 'node',
    // Placeholders so that the suite runs without a local .env file
    env: {
      NODE_ENV: 'test',
      MONGODB_URI: 'mongodb://127.0.0.1/unused',
      FIREBASE_PROJECT_ID: 'test',
      FIREBASE_CLIENT_EMAIL: 'test@example.com',
      FIREBASE_PRIVATE_KEY: 'test',
    },
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
    },
  },
});
