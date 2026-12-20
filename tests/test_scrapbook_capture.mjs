import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../src/ui-hud.js',import.meta.url));
const {createScrapbook}=await import(`data:text/javascript;base64,${source.toString('base64')}`);

function setup({saved=[],renderFails=false,storageFails=false,getZoneCaption=()=>null,getTimeOfDay=()=>null,onSnap=()=>{}}={}){
  const previous={document:globalThis.document,Image:globalThis.Image};
  const nodes=new Map(),canvases=[],anchors=[],toasts=[],calls=[],values=new Map(),photoModeTransitions=[];
  if(saved.length)values.set('underpassScrapbook',JSON.stringify(saved));
  function element(tag='div'){
    const listeners={},classes=new Set(),attributes={};
    return {tag,listeners,attributes,children:[],style:{},classList:{add:name=>classes.add(name),remove:name=>classes.delete(name)},
      addEventListener:(name,fn)=>{listeners[name]=fn},setAttribute:(name,value)=>{attributes[name]=String(value)},
      append(...children){this.children.push(...children)},replaceChildren(){this.children=[]},remove(){},
      click(){if(tag==='a')anchors.push(this);else return listeners.click?.({})}};
  }
  const document={body:element('body'),pointerLockElement:null,
    querySelector(selector){if(!nodes.has(selector))nodes.set(selector,element());return nodes.get(selector)},
    addEventListener(){},
    createElement(tag){
      if(tag!=='canvas')return element(tag);
      const canvas=element('canvas'),context={draws:[],texts:[],fills:[],
        fillRect(...args){this.fills.push({color:this.fillStyle,args})},
        drawImage(...args){this.draws.push(args)},fillText(...args){this.texts.push(args)}};
      canvas.getContext=()=>context;
      canvas.toDataURL=type=>{assert.equal(type,'image/png');return 'data:image/png;base64,cG5n'};
      canvas.context=context;canvases.push(canvas);return canvas;
    },createElementNS(_namespace,tag){return element(tag)}};
  globalThis.document=document;
  globalThis.Image=class{constructor(){this.naturalWidth=1280;this.naturalHeight=960}async decode(){}};
  class Vector2{constructor(){this.x=0;this.y=0}}
  const gl={MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,drawingBufferWidth:1200,drawingBufferHeight:900,
    getParameter:key=>key===1?[8192,8192]:8192};
  const scene={},camera={zoom:1,rotation:{z:0},updateProjectionMatrix(){}};
  const renderer={domElement:element('canvas'),width:800,height:600,ratio:1.5,target:{name:'previous'},
    getSize(vector){vector.x=this.width;vector.y=this.height;return vector},
    getPixelRatio(){return this.ratio},getRenderTarget(){return this.target},getContext(){return gl},
    setSize(width,height){this.width=width;this.height=height;gl.drawingBufferWidth=Math.floor(width*this.ratio);gl.drawingBufferHeight=Math.floor(height*this.ratio)},
    setPixelRatio(ratio){this.ratio=ratio;this.setSize(this.width,this.height)},
    setRenderTarget(target){this.target=target},
    render(actualScene,actualCamera){
      calls.push({scene:actualScene,camera:actualCamera,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,ratio:this.ratio});
      if(renderFails)throw new Error('render failed');
    }};
  let fileSaves=0;
  const worldStore={getItem:key=>values.get(key)||null,setItem:(key,value)=>{
    if(storageFails)throw new Error('storage failed');values.set(key,value);
  }};
  const scrapbook=createScrapbook({THREE:{Vector2,MathUtils:{clamp:(v,a,b)=>Math.max(a,Math.min(b,v))}},
    renderer,scene,camera,worldStore,postFileSave:()=>{fileSaves++},showToast:value=>toasts.push(value),getAlienName:()=> 'Blip',
    getZoneCaption,getTimeOfDay,onSnap,onPhotoModeChange:active=>photoModeTransitions.push(active)});
  return {scrapbook,nodes,canvases,anchors,toasts,calls,values,renderer,scene,camera,
    photoModeTransitions,fileSaves:()=>fileSaves,cleanup(){globalThis.document=previous.document;globalThis.Image=previous.Image}};
}

test('photo mode reports entry and exit for camera effects',()=>{
  const s=setup();
  try{
    s.nodes.get('#photoModeButton').click();
    s.nodes.get('#photoExit').click();
    assert.deepEqual(s.photoModeTransitions,[true,false]);
  }finally{s.cleanup()}
});

test('vision notes attach to the right photo after later snaps and sticker edits',()=>{
  const snaps=[],s=setup({onSnap:photo=>snaps.push(photo)});
  try{
    s.nodes.get('#photoSnap').click();s.scrapbook.capturePending();
    s.nodes.get('#photoSnap').click();s.scrapbook.capturePending();
    assert.deepEqual(snaps[0].region,{x:72,y:72,width:1776,height:1332});
    s.nodes.get('#scrapbookGrid').children[0].children[1].children[2].click();
    assert.equal(snaps[0].setVisionNote('The sky looks curious.'),true);
    assert.equal(snaps[1].setVisionNote('A bright little corner.'),true);
    const photos=JSON.parse(s.values.get('underpassScrapbook'));
    assert.equal(photos[0].visionNote,'The sky looks curious.');
    assert.equal(photos[1].visionNote,'A bright little corner.');
    assert.deepEqual(photos[1].stickers,['cat-paw']);
    const cards=s.nodes.get('#scrapbookGrid').children;
    assert.equal(cards[0].children[1].textContent,'Blip: A bright little corner.');
    assert.equal(cards[1].children[1].textContent,'Blip: The sky looks curious.');
    assert.throws(()=>snaps[0].setVisionNote(''),/Invalid photo vision note/);
  }finally{s.cleanup()}
});

test('capture renders once at high resolution, saves a captioned PNG, and restores renderer state',async()=>{
  const s=setup();
  try{
    const previousTarget=s.renderer.target;
    assert.equal(s.scrapbook.capturePending(),false);
    s.nodes.get('#photoSnap').click();
    assert.equal(s.scrapbook.capturePending(),true);
    assert.deepEqual(s.calls,[{scene:s.scene,camera:s.camera,width:1920,height:1440,ratio:2}]);
    assert.equal(s.renderer.width,800);assert.equal(s.renderer.height,600);assert.equal(s.renderer.ratio,1.5);
    assert.equal(s.renderer.target,previousTarget);
    const card=s.canvases[0];
    assert.equal(card.width,1920);assert.equal(card.height,1704);
    assert.equal(card.context.imageSmoothingQuality,'high');
    assert.deepEqual(card.context.draws[0],[s.renderer.domElement,72,72,1776,1332]);
    assert.equal(card.context.texts[0][0],'Blip, Binx & Chip · Blip at ORBIT STRAY');
    assert.ok(card.context.texts[1][0]);
    const photos=JSON.parse(s.values.get('underpassScrapbook'));
    assert.equal(photos[0].dataUrl,'data:image/png;base64,cG5n');
    assert.equal(photos[0].caption,'Blip, Binx & Chip · Blip at ORBIT STRAY');
    assert.equal(photos[0].cardComposited,true);assert.equal(s.fileSaves(),1);
    assert.ok(s.toasts.includes('POLAROID SAVED · SCRAPBOOK'));
    const button=s.nodes.get('#scrapbookGrid').children[0].children.at(-1);
    await button.click();
    assert.equal(s.anchors[0].href,photos[0].dataUrl);
  }finally{s.cleanup()}
});

test('portrait photos retain the full frame at high resolution',()=>{
  const s=setup();
  try{
    s.renderer.setSize(400,800);
    s.nodes.get('#photoSnap').click();s.scrapbook.capturePending();
    assert.equal(s.calls[0].width,1920);assert.equal(s.calls[0].height,3840);
    assert.equal(s.canvases[0].width,1920);assert.equal(s.canvases[0].height,3924);
    assert.deepEqual(s.canvases[0].context.draws[0],[s.renderer.domElement,72,72,1776,3552]);
    assert.equal(s.renderer.width,400);assert.equal(s.renderer.height,800);
  }finally{s.cleanup()}
});

test("capture stamps Blip's live discovered zone name and current scene phase",()=>{
  let knownName='Spinning-Window Box',phase='DUSK';
  const s=setup({getZoneCaption:()=>knownName,getTimeOfDay:()=>phase});
  try{
    s.nodes.get('#photoSnap').click();s.scrapbook.capturePending();
    let photo=JSON.parse(s.values.get('underpassScrapbook'))[0];
    assert.match(photo.caption,/Spinning-Window Box · Dusk$/);
    knownName='24-Hour Launderette';phase='NIGHT';
    s.nodes.get('#photoSnap').click();s.scrapbook.capturePending();
    photo=JSON.parse(s.values.get('underpassScrapbook'))[1];
    assert.match(photo.caption,/24-Hour Launderette · Night$/);
  }finally{s.cleanup()}
});

test('scrapbook sticker toggles persist and are composited into saved PNGs',async()=>{
  const s=setup({saved:[{dataUrl:'data:image/png;base64,cG5n',caption:'A cozy moment',timestamp:42,cardComposited:true}]});
  try{
    s.nodes.get('#scrapbookButton').click();
    let card=s.nodes.get('#scrapbookGrid').children[0],controls=card.children[1];
    assert.equal(controls.children.length,5);
    assert.deepEqual(controls.children.map(button=>button.attributes['aria-label']),
      ['UFO Badge','Spray Can','Cat Paw','Snowflake','Cassette Tape']);
    for(const toggle of controls.children){
      assert.equal(toggle.children[0].attributes.viewBox,'0 0 8 8');
      assert.ok(toggle.children[0].children.length>0);
    }
    const paw=controls.children[2];
    assert.equal(paw.attributes['aria-label'],'Cat Paw');
    assert.equal(paw.attributes['aria-pressed'],'false');
    paw.click();
    assert.deepEqual(JSON.parse(s.values.get('underpassScrapbook'))[0].stickers,['cat-paw']);
    card=s.nodes.get('#scrapbookGrid').children[0];controls=card.children[1];
    assert.equal(controls.children[2].attributes['aria-pressed'],'true');
    assert.equal(card.children[0].children[1].children.length,1);
    await card.children[2].click();
    assert.equal(s.anchors[0].href,'data:image/png;base64,cG5n');
    assert.ok(s.canvases[0].context.fills.length>0);
    assert.ok(s.canvases[0].context.fills.every(fill=>fill.color));
  }finally{s.cleanup()}
});

test('renderer state is restored and failure is reported when high-resolution rendering fails',()=>{
  const s=setup({renderFails:true}),originalError=console.error;
  try{
    console.error=()=>{};
    const previousTarget=s.renderer.target;
    s.nodes.get('#photoSnap').click();s.scrapbook.capturePending();
    assert.equal(s.renderer.width,800);assert.equal(s.renderer.height,600);assert.equal(s.renderer.ratio,1.5);
    assert.equal(s.renderer.target,previousTarget);
    assert.equal(s.values.has('underpassScrapbook'),false);assert.equal(s.fileSaves(),0);
    assert.deepEqual(s.toasts,['POLAROID CAPTURE FAILED']);
  }finally{console.error=originalError;s.cleanup()}
});

test('existing JPEG photos retain their caption and can still be downloaded as PNG',async()=>{
  const s=setup({saved:[{dataUrl:'data:image/jpeg;base64,b2xk',caption:'Old photo',time:'Yesterday',timestamp:1}]});
  try{
    s.nodes.get('#scrapbookButton').click();
    const card=s.nodes.get('#scrapbookGrid').children[0];
    assert.equal(card.children[1].textContent,'Old photo');assert.equal(card.children[2].textContent,'Yesterday');
    await card.children.at(-1).click();
    assert.equal(s.anchors[0].href,'data:image/png;base64,cG5n');
  }finally{s.cleanup()}
});

test('a storage failure is not reported as a successful capture',()=>{
  const s=setup({storageFails:true}),originalError=console.error;
  try{
    console.error=()=>{};
    s.nodes.get('#photoSnap').click();s.scrapbook.capturePending();
    assert.equal(s.fileSaves(),0);assert.deepEqual(s.toasts,['POLAROID CAPTURE FAILED']);
  }finally{console.error=originalError;s.cleanup()}
});
