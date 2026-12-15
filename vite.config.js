import { defineConfig } from 'vite';

// "./" makes every link relative, so the site works at
// impriyansh.github.io/Android-TV-Debloater/ and on your own computer alike.
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  test: { include: ['test/**/*.test.js'] },
});
