import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': { target: 'http://localhost:3000', changeOrigin: true },
        '/health': { target: 'http://localhost:3000', changeOrigin: true },
      },
      // 👇 Allow Lightning AI hosts (exact or wildcard)
      allowedHosts: [
        '3000-01ks292gqdr6n23ase99psnac8.cloudspaces.litng.ai',
        '3000-01ks292gqdr6n23ase99psnac8-app.studios.litng.ai',
        // Or use '.litng.ai' to allow all Lightning AI subdomains
      ],
    },
  };
});