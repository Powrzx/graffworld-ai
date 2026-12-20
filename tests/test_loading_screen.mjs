import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const load=async path=>import(`data:text/javascript;base64,${readFileSync(new URL(path,import.meta.url)).toString('base64')}`);
const {createOrbitLoader}=await load('../src/ui-hud.js');
const page=readFileSync(new URL('../index.html',import.meta.url),'utf8');

function createLoaderDom(){
  const createClassList=()=>({
    values:new Set(),
    toggle(name,enabled){if(enabled)this.values.add(name);else this.values.delete(name)},
    add(name){this.values.add(name)}
  });
  const segments=Array.from({length:18},()=>({classList:createClassList()}));
  const progress={attributes:{},setAttribute(name,value){this.attributes[name]=value},
    querySelectorAll:()=>segments};
  const overlay={attributes:{},style:{},hidden:false,classList:createClassList(),handlers:{},
    setAttribute(name,value){this.attributes[name]=value},
    addEventListener(name,handler){this.handlers[name]=handler}};
  const percentage={textContent:''},status={textContent:'',dataset:{}};
  const elements={'#orbit-loader':overlay,'#orbit-loader-progress':progress,
    '#orbit-loader-percent':percentage,'#orbit-loader-status':status};
  return{root:{querySelector:selector=>elements[selector]},overlay,progress,percentage,status,segments};
}

test('pixel loader reports bounded, monotonic progress and the requested stages',()=>{
  const dom=createLoaderDom(),loader=createOrbitLoader({root:dom.root,setTimeoutFn:()=>{}});
  for(const [value,label] of [
    [35,'TUNING ORBITAL FREQUENCY...'],
    [36,'MATERIALIZING NEIGHBORHOOD BLOCKS...'],
    [75,'MATERIALIZING NEIGHBORHOOD BLOCKS...'],
    [76,'WAKING BLIP, BINX & CHIP...'],
    [94,'WAKING BLIP, BINX & CHIP...'],
    [95,'SYNCING COSMIC ATMOSPHERE...'],
    [100,'SYNCING COSMIC ATMOSPHERE...']
  ]){
    loader.setProgress(value);
    assert.equal(dom.status.textContent,label);
    assert.equal(dom.progress.attributes['aria-valuenow'],String(value));
    assert.equal(dom.percentage.textContent,`${String(value).padStart(2,'0')}%`);
  }
  assert.equal(dom.segments.filter(segment=>segment.classList.values.has('is-lit')).length,18);
  assert.equal(loader.setProgress(20),100);
  assert.throws(()=>loader.setProgress(Number.NaN),/finite number/);

  const earlyDom=createLoaderDom(),earlyLoader=createOrbitLoader({root:earlyDom.root,initialProgress:24});
  assert.equal(earlyLoader.progress,24);
  assert.equal(earlyDom.percentage.textContent,'24%');
});

test('loader errors stay visible and successful loading fades without blocking input',()=>{
  const failedDom=createLoaderDom(),failedLoader=createOrbitLoader({root:failedDom.root,setTimeoutFn:()=>{}});
  assert.equal(failedLoader.showError('NEIGHBORHOOD MODEL FAILED.'),true);
  failedLoader.setProgress(50);
  assert.equal(failedDom.status.textContent,'NEIGHBORHOOD MODEL FAILED.');
  assert.equal(failedLoader.finish(),false);
  assert.equal(failedDom.overlay.hidden,false);
  assert.equal(failedLoader.finish(true),true);
  assert.equal(failedDom.overlay.classList.values.has('is-fading'),true);

  const dom=createLoaderDom();
  let hideAfterMs=0,hide;
  const loader=createOrbitLoader({root:dom.root,setTimeoutFn:(callback,delay)=>{hide=callback;hideAfterMs=delay}});
  assert.equal(loader.finish(),true);
  assert.equal(dom.overlay.classList.values.has('is-fading'),true);
  assert.equal(dom.overlay.style.pointerEvents,'none');
  assert.equal(dom.overlay.attributes['aria-hidden'],'true');
  assert.equal(hideAfterMs,500);
  assert.equal(dom.overlay.hidden,false);
  hide();
  assert.equal(dom.overlay.hidden,true);
  assert.equal(dom.overlay.style.display,'none');
  assert.equal(loader.finish(),false);
});

test('page wires model byte progress, shared loading events, and ready-frame dismissal',()=>{
  assert.match(page,/new THREE\.LoadingManager\(\)/);
  assert.match(page,/loadingManager\.onProgress=/);
  assert.match(page,/loadingManager\.onLoad=/);
  assert.match(page,/import \* as uiHud from '\.\/src\/ui-hud\.js\?v=20261220'/);
  assert.doesNotMatch(page,/import \{[^}]*createOrbitLoader[^}]*\} from '\.\/src\/ui-hud\.js/);
  assert.match(page,/uiHud\.createOrbitLoader\|\|createInlineOrbitLoader/);
  assert.match(page,/window\.__orbitLoaderBootstrap=\{/);
  assert.match(page,/import\('three\/addons\/loaders\/DRACOLoader\.js'\)/);
  assert.match(page,/setDecoderPath\('https:\/\/www\.gstatic\.com\/draco\/versioned\/decoders\/1\.5\.7\/'\)/);
  assert.match(page,/gltfLoader\.setDRACOLoader\(dracoLoader\)/);
  assert.match(page,/onProgress:event=>\{/);
  assert.match(page,/event\.loaded\/event\.total/);
  assert.match(page,/graffworld_neighborhood\.glb\?v=20261220/);
  assert.match(page,/75-fallbackProgress\)\*\.025/);
  assert.match(page,/},30000\)/);
  assert.match(page,/environmentLoaded&&navigationReady&&characterAssetsReady&&!orbitLoaderDismissed/);
  assert.match(page,/transition:opacity 450ms ease/);
  assert.equal((page.match(/class="orbit-loader-segment"/g)||[]).length,18);
});
