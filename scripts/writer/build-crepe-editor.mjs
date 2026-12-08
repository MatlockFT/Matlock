import {build} from 'esbuild';
import {mkdir} from 'node:fs/promises';
const outdir=process.argv[2]||'assets/writer-crepe';
await mkdir(outdir,{recursive:true});
const result=await build({entryPoints:{editor:'_writer/crepe-editor.mjs'},outdir,bundle:true,minify:true,platform:'browser',format:'esm',splitting:true,target:'es2022',metafile:true,assetNames:'media/[name]-[hash]',chunkNames:'chunks/[name]-[hash]',loader:{'.woff':'file','.woff2':'file','.ttf':'file','.eot':'file','.svg':'file','.png':'file'}});
console.log('CREPE_BUILD',JSON.stringify(Object.entries(result.metafile.outputs).map(([file,info])=>({file,bytes:info.bytes}))));
