import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5174,proxy:{'/search-api':{target:'http://localhost:8787',changeOrigin:false,rewrite:path=>path.replace(/^\/search-api/,'')}} },
});
