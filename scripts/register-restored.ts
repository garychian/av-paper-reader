/** Register validated originals without replacing existing documents or import audits. */
import { readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { referencePapers } from "../src/lib/papers";
import { status, saveDocument } from "../src/lib/local-documents";

async function register() {
  let available = 0;
  for (const paper of referencePapers) {
    const file = join("data","local-documents",paper.id,"pdf.pdf");
    try { await stat(file); } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw e;
    }
    if (!await status(paper.id,"pdf").then(s=>s.available)) {
      if (process.env.APP_DATA_DIR && resolve(process.env.APP_DATA_DIR) !== resolve("data","local-documents")) {
        try {
          await stat(join(process.env.APP_DATA_DIR,paper.id,"pdf.pdf"));
          console.warn(paper.id,"unregistered desktop PDF retained");
          continue;
        } catch(e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
      }
      await saveDocument(paper.id,"pdf","pdf",await readFile(file));
      if (!(await status(paper.id,"pdf")).available) throw Error("Import failed for "+paper.id);
    }
    available++;
  }
  console.log("Registered reference originals:",available);
}
void register();
