import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,cpSync,existsSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';

test('public Blob package versions assets without shipping admin, authentication or the API',()=>{
 const dir=mkdtempSync(join(tmpdir(),'catalog-split-'));
 const run=(sha)=>execFileSync(process.execPath,['tools/package-public.mjs',sha],{cwd:dir,stdio:'pipe'});
 try {
  for(const f of ['tools','games.json','template.html','public','api'])cpSync(f,join(dir,f),{recursive:true});
  execFileSync(process.execPath,['tools/build.mjs'],{cwd:dir});
  const games=JSON.parse(readFileSync(join(dir,'games.json')));
  const read=name=>readFileSync(join(dir,'catalog-blob',name),'utf8');
  assert.throws(()=>run('../not-a-sha'));
  for(const sha of ['a'.repeat(40),'b'.repeat(40)]) {
   run(sha);
   const prefix=`catalog-assets/${sha}/`;
   const html=read('index.html');
   assert.equal(read('build.txt').trim(),sha);
   assert.ok(html.includes(`src="/${prefix}arcade.js"`));
   for(const f of ['style.css','theme.js','pad.svg','library.js','arcade.js'])assert.ok(read(prefix+f).length);
   assert.ok(read('privacy/index.html').includes(`/${prefix}style.css`));
   for(const {id} of games){
    const page=read(id+'/index.html');
    for (const name of [`covers/${id}-480.webp`,`covers/${id}-768.webp`,`clips/${id}-small.mp4`]) {
      assert.ok(html.includes('/'+prefix+name));
      assert.deepEqual(readFileSync(join(dir,'catalog-blob',prefix,name)), readFileSync(join(dir,'public',name)));
    }
    for(const file of [`covers/${id}.webp`,`clips/${id}.mp4`]){
     assert.ok(page.includes('/'+prefix+file));assert.ok(html.includes('/'+prefix+file));
     assert.deepEqual(readFileSync(join(dir,'catalog-blob',prefix,file)),readFileSync(join(dir,'public',file)));
    }
    assert.ok(page.includes(`href="/${id}/play/"`));
   }
   for(const f of ['api','admin','staticwebapp.config.json','.auth','stats','builds.json','play-stats.js','catalog-assets/'+sha+'/admin'])assert.ok(!existsSync(join(dir,'catalog-blob',f)));
   assert.ok(existsSync(join(dir,'dist/admin/index.html')));
   // Older open tabs can still request unversioned assets, never with immutable caching.
   for (const alias of ['arcade.js','style.css','theme.js','library.js','pad.svg','clips/harrowtide.mp4','covers/harrowtide.webp']) {
     assert.deepEqual(readFileSync(join(dir,'catalog-blob',alias)),readFileSync(join(dir,'public',alias)));
   }
   for (const file of ['index.html','theme.js','style.css','pad.svg','play-stats.js','admin/index.html','admin/games.json','staticwebapp.config.json']) {
     assert.ok(existsSync(join(dir,'catalog-service',file)),file);
   }
   for (const file of ['clips','covers','catalog-assets',...games.map(g=>g.id)]) assert.ok(!existsSync(join(dir,'catalog-service',file)));
   assert.equal(readFileSync(join(dir,'catalog-service/build.txt'),'utf8').trim(),sha);
   const meta=JSON.parse(readFileSync(join(dir,'catalog-service/admin/games.json')));
   for (const g of meta) assert.equal(g.cover,`https://games.khoit.dev/${prefix}covers/${g.id}.webp`);
   assert.ok(JSON.parse(readFileSync(join(dir,'catalog-service/staticwebapp.config.json'))).globalHeaders['Content-Security-Policy'].includes("img-src 'self' https://games.khoit.dev"));
  }
 } finally {rmSync(dir,{recursive:true,force:true});}
});
