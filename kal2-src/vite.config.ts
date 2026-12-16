import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const named = (folder: string) => (chunk: { name: string }) => `${folder}/${chunk.name.replace(/^[_.]+/, '') || 'chunk'}-[hash].js`;

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: '../kal2',
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      output: {
        entryFileNames: named('assets'),
        chunkFileNames: named('assets'),
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
  server: { port: 5174 },
});
