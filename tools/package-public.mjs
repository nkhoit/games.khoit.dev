// Build a separate, allowlisted public catalog. Never publish the entire SWA tree to Blob.
import {cpSync, copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync, lstatSync} from 'node:fs';
import {dirname, join} from 'node:path';
const sha=process.argv[2];
if(!/^[0-9a-f]{40}$/.test(sha))throw Error('Expected full catalog revision');
const games=JSON.parse(readFileSync('games.json'));
const pages=['index.html','privacy/index.html'];
const files=['arcade.js','library.js','theme.js','style.css','pad.svg'];
for(const {id} of games){
  if(!/^[a-z][a-z0-9-]*$/.test(id)||['api','admin','privacy','catalog-assets','stats'].includes(id)) throw Error('Invalid catalog id');
  files.push(`covers/${id}.webp`,`clips/${id}.mp4`,`covers/${id}-480.webp`,`covers/${id}-768.webp`,`clips/${id}-small.mp4`);
  pages.push(`${id}/index.html`);
}
const output='catalog-blob',prefix=`catalog-assets/${sha}/`;
rmSync(output,{recursive:true,force:true});
for(const f of files){
  if(!lstatSync(join('dist',f)).isFile())throw Error(f);
  const dest=join(output,prefix,f);
  mkdirSync(dirname(dest),{recursive:true});copyFileSync(join('dist',f), dest);
  const legacy=join(output,f);
  mkdirSync(dirname(legacy),{recursive:true});copyFileSync(dest,legacy);
}
for(const page of pages){
  const dest=join(output,page);mkdirSync(dirname(dest),{recursive:true});
  const version = path => files.includes(path) ? `/${prefix}${path}` : `/${path}`;
  const html=readFileSync(join('dist',page),'utf8')
    .replace(/(src|data-small|poster|href)="\/([^"?#]+)"/g, (_,attr,path)=>`${attr}="${version(path)}"`)
    .replace(/srcset="[^"]+"/g, value=>value.replace(/\/(covers\/[\w-]+\.webp)\s/g, (_,path)=>version(path)+' '));
  writeFileSync(dest,html);
}
writeFileSync(join(output,'build.txt'),sha+'\n');
// Static Web Apps keeps its direct sign-in origin and the files needed by the dashboard.
const service='catalog-service';
rmSync(service,{recursive:true,force:true});
mkdirSync(service);
for(const f of ['admin','theme.js','style.css','pad.svg','play-stats.js'])cpSync(join('dist',f),join(service,f),{recursive:true});
writeFileSync(join(service,'index.html'),'<!doctype html><title>Arcade services</title><a href="https://games.khoit.dev/">Open the arcade</a>');
writeFileSync(join(service,'build.txt'),sha+'\n');
const config=JSON.parse(readFileSync('dist/staticwebapp.config.json'));
config.globalHeaders['Content-Security-Policy'] += "; img-src 'self' https://games.khoit.dev";
writeFileSync(join(service,'staticwebapp.config.json'),JSON.stringify(config));
writeFileSync(join(service,'admin/games.json'),JSON.stringify(games.map(({id,title})=>({
  id,title,cover:`https://games.khoit.dev/${prefix}covers/${id}.webp`
}))));
