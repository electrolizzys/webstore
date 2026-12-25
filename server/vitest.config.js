import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: './tests/globalSetup.js',
    // Test files share one database, so run them one after another.
    fileParallelism: false,
  },
});
