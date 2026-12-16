import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` writes one self-contained dist/index.html that opens straight from disk.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  server: { open: true },
});
