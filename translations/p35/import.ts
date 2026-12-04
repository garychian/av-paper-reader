/** Run separately for each destination; APP_DATA_DIR selects the desktop store. */
import { readFile } from 'node:fs/promises';
import { saveDocument, status } from '../../src/lib/local-documents';
async function main() {
 const bytes=await readFile('output/pdf/Perceiving the Near, Reasoning the Distant-中文正文译文.pdf');
 await saveDocument('p35','translation','pdf',bytes);
 console.log(process.env.APP_DATA_DIR || 'browser',await status('p35','translation'));
}
main().catch(error=>{console.error(error);process.exitCode=1});
