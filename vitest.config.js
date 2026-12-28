import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'happy-dom',
    globals: true,
    setupFiles: ['tests/helpers/dom-standards.js'],
    include: ['tests/**/*.test.{js,ts,tsx}'],
  },
});
