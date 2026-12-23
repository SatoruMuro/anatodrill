import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  base: '/anatodrill/',
  define: {
    'import.meta.env.VITE_DATA_VERSION': JSON.stringify(loadEnv(mode, '.', 'GITHUB_SHA').GITHUB_SHA || 'local'),
  },
  plugins: [react()],
}));
