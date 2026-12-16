import { cp, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
const source=join(process.cwd(),'node_modules','katex');
const target=join(process.cwd(),'public','vendor','katex');
await mkdir(target,{recursive:true});
for(const [from,to] of [['dist/katex.min.js','katex.min.js'],['dist/katex.min.css','katex.min.css'],['dist/contrib/auto-render.min.js','auto-render.min.js'],['dist/fonts','fonts'],['LICENSE','LICENSE']])await cp(join(source,from),join(target,to),{recursive:true});
console.log('Offline math assets prepared.');
