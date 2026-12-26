import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // relative paths, so the same build works on any web host and inside the iPhone app
  base: './',
  plugins: [react(), tailwindcss()],
});
