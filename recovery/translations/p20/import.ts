/** Run separately for each destination; APP_DATA_DIR selects the desktop store. */
import { readFile } from 'node:fs/promises';
import { saveDocument, status } from '../../src/lib/local-documents';
async function main() {
 const bytes=await readFile('output/pdf/Diffusion Forcing Planner-中文正文译文.pdf');
 await saveDocument('p20','translation','pdf',bytes);
 console.log(process.env.APP_DATA_DIR || 'browser',await status('p20','translation'));
}
main().catch(error=>{console.error(error);process.exitCode=1});
