// Vercel's entry point. It loads the bundled build because Vercel does not bundle the
// workspace packages, which are TypeScript. Vercel only recognises a file that imports express.
import 'express';

export { default } from './dist/vercel.js';
