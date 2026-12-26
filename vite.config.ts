import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { localCatalog } from './scripts/local-catalog.mjs';

export default defineConfig({
  plugins: [react(),localCatalog()],
  server: { host:'127.0.0.1',port: 5174,proxy:{'/search-api':{target:'http://localhost:8787',changeOrigin:false,rewrite:path=>path.replace(/^\/search-api/,'')}} },
});
