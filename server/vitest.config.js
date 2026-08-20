const { defineConfig } = require('vitest/config');

module.exports = defineConfig({
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['./test/setup.js'],
    globalSetup: ['./test/globalSetup.mjs'],
    testTimeout: 30000,
    // First run downloads a MongoDB binary for mongodb-memory-server, which can
    // take well over the default timeout on a cold cache (notably in CI).
    hookTimeout: 180000,
    coverage: {
      provider: 'v8',
      include: ['src/services/**/*.js'],
      reporter: ['text', 'json-summary'],
      thresholds: { statements: 70, lines: 70 },
    },
  },
});
