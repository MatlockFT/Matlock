import {createRequire} from 'node:module';
const require = createRequire(new URL('../../_writer/package.json', import.meta.url));
const {build} = require('esbuild');
import {mkdir,readFile} from 'node:fs/promises';
import {gzipSync,brotliCompressSync} from 'node:zlib';
const outdir=process.argv[2]||'assets/writer-crepe';
await mkdir(outdir,{recursive:true});
const result=await build({entryPoints:{editor:'_writer/crepe-editor.mjs'},outdir,bundle:true,minify:true,platform:'browser',format:'esm',splitting:true,target:'es2022',metafile:true,assetNames:'media/[name]-[hash]',chunkNames:'chunks/[name]-[hash]',loader:{'.woff':'file','.woff2':'file','.ttf':'file','.eot':'file','.svg':'file','.png':'file'}});
console.log('CREPE_BUILD',JSON.stringify(Object.entries(result.metafile.outputs).map(([file,info])=>({file,bytes:info.bytes}))));

const outputs=Object.entries(result.metafile.outputs);
const totals={files:outputs.length,bytes:0,gzipBytes:0,brotliBytes:0};
for(const [file,info] of outputs){const bytes=await readFile(file);totals.bytes+=info.bytes;totals.gzipBytes+=gzipSync(bytes).length;totals.brotliBytes+=brotliCompressSync(bytes).length;}
console.log('CREPE_TOTALS',JSON.stringify(totals));
