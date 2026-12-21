import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import test from 'node:test';

const root=new URL('../',import.meta.url);
const sourceFiles=readdirSync(new URL('../src/',import.meta.url))
  .filter(name=>name.endsWith('.js')).map(name=>new URL(`../src/${name}`,import.meta.url));

test('all imports of the shared POI module use the same versioned URL',()=>{
  const files=[new URL('../index.html',import.meta.url),...sourceFiles];
  const urls=files.flatMap(file=>{
    const source=readFileSync(file,'utf8');
    return [...source.matchAll(/from\s*['"]([^'"]*poi-interactions\.js(?:\?[^'"]*)?)['"]/g)]
      .map(match=>new URL(match[1],file).href);
  });
  assert.ok(urls.length>=2);
  assert.equal(new Set(urls).size,1,'POI imports must resolve to one module instance');
  assert.ok(new URL(urls[0]).searchParams.get('v'),'POI module must have a cache version');
});

test('the browser entry point and every source module link their named imports',()=>{
  const script=String.raw`
    import {readFileSync,readdirSync} from 'node:fs';
    import {SourceTextModule} from 'node:vm';
    import {pathToFileURL,fileURLToPath} from 'node:url';
    import {resolve} from 'node:path';
    import assert from 'node:assert/strict';

    const base=pathToFileURL(resolve('index.html')).href;
    const html=readFileSync(fileURLToPath(base),'utf8');
    const scripts=[...html.matchAll(/<script\s+type=["']module["'][^>]*>([\s\S]*?)<\/script>/gi)];
    assert.ok(scripts.length,'No inline module scripts found');
    const cache=new Map();
    function load(url){
      if(!cache.has(url)){
        cache.set(url,new SourceTextModule(readFileSync(fileURLToPath(url),'utf8'),{identifier:url}));
      }
      return cache.get(url);
    }
    function link(specifier,referencingModule){
      const url=specifier==='three'?new URL('./vendor/three.module.js',base).href:
        new URL(specifier,referencingModule.identifier).href;
      if(!url.startsWith('file:'))throw new Error('Unsupported static import: '+specifier);
      return load(url);
    }
    for(const [index,match] of scripts.entries()){
      const entry=new SourceTextModule(match[1],{identifier:base+'#module-'+index});
      await entry.link(link);
    }
    for(const name of readdirSync('src').filter(name=>name.endsWith('.js'))){
      const module=load(pathToFileURL(resolve('src',name)).href);
      if(module.status==='unlinked')await module.link(link);
    }
    const missing=new SourceTextModule("import { missingAudioExport } from './src/poi-interactions.js';",{identifier:base});
    await assert.rejects(missing.link(link),/missingAudioExport/);
  `;
  const result=spawnSync(process.execPath,['--no-warnings','--experimental-vm-modules','--input-type=module','-e',script],
    {cwd:fileURLToPath(root),encoding:'utf8'});
  assert.equal(result.status,0,result.stderr||result.error?.message);
});
