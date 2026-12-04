/** Register downloaded originals using the same document-store path as the app. */
import { readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { referencePapers } from '../src/lib/papers';
import { saveDocument, status } from '../src/lib/local-documents';

async function main() {
  const result: { imported: string[]; unavailable: string[]; errors: { id: string; error: string }[] } = { imported: [], unavailable: [], errors: [] };
  for (const paper of referencePapers) {
    const source = join(process.cwd(), 'data', 'local-documents', paper.id, 'pdf.pdf');
    try { await stat(source); } catch { result.unavailable.push(paper.id); continue; }
    try {
      await saveDocument(paper.id, 'pdf', 'pdf', new Uint8Array(await readFile(source)));
      if (!(await status(paper.id, 'pdf')).available) throw new Error('Document was not registered');
      result.imported.push(paper.id);
    } catch (error) { result.errors.push({ id: paper.id, error: String(error) }); }
  }
  const name = process.env.APP_DATA_DIR ? 'desktop' : 'web';
  await writeFile(join('data', 'reference-import', `import-${name}.json`), JSON.stringify(result, null, 2) + '\n');
  console.log(`${name}: ${result.imported.length} PDF originals registered, ${result.unavailable.length} unavailable, ${result.errors.length} errors`);
  if (result.errors.length) process.exitCode = 1;
}
void main();
