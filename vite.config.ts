import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const githubPages =
  (globalThis as { process?: { env?: { GITHUB_PAGES?: string } } }).process?.env?.GITHUB_PAGES === '1';

export default defineConfig(() => ({
  plugins: [react()],
  base: githubPages ? '/logoped/' : '/',
  server: {
    port: 5174,
  },
}));
