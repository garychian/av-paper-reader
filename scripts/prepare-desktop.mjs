import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.cwd();
const output = join(root, '.desktop-build', 'server');
const standalone = join(root, '.next', 'standalone');
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
// Copy only runtime files, never the project source, Git history, or user data.
for (const item of ['server.js', 'package.json', 'node_modules', '.next']) {
  // Keep Next's relative external-module aliases relative after relocation.
  await cp(join(standalone, item), join(output, item), { recursive: true, verbatimSymlinks: true });
}
await cp(join(root, '.next', 'static'), join(output, '.next', 'static'), { recursive: true });
await cp(join(root, 'public'), join(output, 'public'), { recursive: true });
await cp(join(root, 'data', 'citation-maps'), join(output, 'data', 'citation-maps'), { recursive: true });
for (const asset of ['sql.js/package.json', 'sql.js/dist/sql-wasm.js', 'sql.js/dist/sql-wasm.wasm', 'pdfjs-dist/build/pdf.worker.min.mjs']) {
  const target = join(output, 'node_modules', asset);
  await mkdir(join(target, '..'), { recursive: true });
  await cp(join(root, 'node_modules', asset), target);
}
// Route runtimes can be loaded dynamically and omitted from Next's trace.
const runtimes = join('node_modules', 'next', 'dist', 'compiled', 'next-server');
for (const file of await readdir(join(root, runtimes))) {
  if (file.endsWith('.runtime.prod.js')) await cp(join(root, runtimes, file), join(output, runtimes, file));
}
console.log('Desktop server prepared.');
