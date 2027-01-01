import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { keepNoteSession } from './development/keep-note-session.js';

export default defineConfig({
  plugins: [react(), keepNoteSession()],
  test: {
    environment: 'happy-dom',
    globals: true,
    setupFiles: ['tests/helpers/dom-standards.js'],
    include: ['tests/**/*.test.{js,ts,tsx}'],
  },
});
