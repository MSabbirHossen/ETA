import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts', 'src/vercel.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  sourcemap: true,
  clean: true,
  // The workspace packages export TypeScript source, which Node cannot load, so bundle them.
  noExternal: [/^@eta\//],
});
