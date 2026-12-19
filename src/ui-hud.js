export function createLocationSubtitle({element,worldZones,tunnelBounds,moundBounds,landmarks=[]}){
  const labels={skatepark:'DIY SKATEPARK',chippy:'LATE-NIGHT CHIPPY',shop:"BOSSMAN'S 24/7",'graff-shop':'GRAFF SHOP',
    billboard:'THE BILLBOARD',ufo:'CRASH SITE',trees:'CRASH SITE'};
  let location='THE CUT-THROUGH',phase='DUSK',nextUpdate=0;
  function render(){
    const text=`${location} · ${phase}`;
    if(element.textContent!==text)element.textContent=text;
  }
  function distanceToBounds(position,bounds){
    return Math.hypot(Math.max(bounds.min.x-position.x,0,position.x-bounds.max.x),
      Math.max(bounds.min.z-position.z,0,position.z-bounds.max.z));
  }
  function update({time,mode,cameraPosition,focusPosition,eyeHeight}){
    if(time<nextUpdate)return;
    nextUpdate=time+.25;
    const source=mode==='follow'?focusPosition:cameraPosition;
    const position={x:source.x,y:source.y-eyeHeight,z:source.z};
    let bestDistance=Infinity,next='THE CUT-THROUGH';
    function consider(label,distance,radius){
      if(distance<=radius&&distance<bestDistance){bestDistance=distance;next=label}
    }
    const hasTunnel=!tunnelBounds.isEmpty(),hasMound=!moundBounds.isEmpty();
    const tunnelDistance=hasTunnel?distanceToBounds(position,tunnelBounds):Infinity;
    if(hasMound&&distanceToBounds(position,moundBounds)===0&&position.y>=1.2&&
      (tunnelDistance>1.5||position.y>=tunnelBounds.max.y-.5)){
      consider('THE MOUND',0,0);
    }
    if(hasTunnel&&position.y<tunnelBounds.max.y-.5)consider('THE UNDERPASS',tunnelDistance,2);
    for(const zone of [...worldZones.all(),...landmarks]){
      const label=Object.hasOwn(labels,zone.id)?labels[zone.id]:null,center=label&&zone.position();
      if(center)consider(label,Math.hypot(center.x-position.x,center.z-position.z),zone.radius);
    }
    location=next;render();
  }
  function setPhase(value){phase=value;render()}
  return{update,setPhase};
}

export function createFamiliarityModal({onOpen}){
  const trigger=document.querySelector('#familiarityOpen'),dialog=document.querySelector('#earthFamiliarityModal');
  const closeButton=document.querySelector('#familiarityClose');
  trigger.addEventListener('click',()=>{
    if(dialog.open)return;
    onOpen();dialog.showModal();trigger.setAttribute('aria-expanded','true');closeButton.focus();
  });
  closeButton.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});
  dialog.addEventListener('keydown',event=>event.stopPropagation());
  dialog.addEventListener('close',()=>{trigger.setAttribute('aria-expanded','false');trigger.focus()});
}

export function createBlipLearningRenderer({opinionsElement,memoriesElement,artElement=null}){
  if(!opinionsElement||!memoriesElement)throw new TypeError('Blip learning sections are unavailable');
  function render({opinions=[],memories=[],art=[]}={}){
    opinionsElement.replaceChildren();
    memoriesElement.replaceChildren();
    artElement?.replaceChildren();
    const addEmpty=(list,text)=>{
      const item=document.createElement('li');item.className='memory-empty';item.textContent=text;list.append(item);
    };
    if(opinions.length){
      for(const text of opinions){
        const item=document.createElement('li');item.textContent=text;opinionsElement.append(item);
      }
    }else addEmpty(opinionsElement,'Blip is still learning about the estate.');
    if(memories.length){
      for(const memory of memories){
        const item=document.createElement('li'),time=document.createElement('time'),text=document.createElement('span');
        time.textContent=memory.time||'';text.textContent=memory.text||'';
        item.append(time,text);memoriesElement.append(item);
      }
    }else addEmpty(memoriesElement,'No standout moments remembered yet.');
    if(artElement){
      if(art.length){
        for(const text of art){
          const item=document.createElement('li');item.textContent=text;artElement.append(item);
        }
      }else addEmpty(artElement,'Blip is still finding his artistic signature.');
    }
  }
  return {render};
}

export function createControlsGuide({canvas}){
  const button=document.querySelector('#controlsHelpButton'),panel=document.querySelector('#controlsHelpPanel');
  const banner=document.querySelector('#welcomeControls'),message=document.querySelector('#welcomeControlsText');
  const closeButton=document.querySelector('#controlsHelpClose');
  const sessionKey='graffworldControlsHintSeen';
  let welcomeShown=false,timer=null;
  function closePanel(restoreFocus=false){
    panel.hidden=true;button.setAttribute('aria-expanded','false');
    if(restoreFocus)button.focus();
  }
  button.addEventListener('click',()=>{
    panel.hidden=!panel.hidden;button.setAttribute('aria-expanded',String(!panel.hidden));
    if(!panel.hidden)closeButton.focus();
  });
  closeButton.addEventListener('click',()=>closePanel(true));
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!panel.hidden)closePanel(true);
  });
  document.addEventListener('pointerdown',event=>{
    if(!panel.hidden&&!panel.contains(event.target)&&!button.contains(event.target))closePanel();
  });
  function dismissWelcome(){
    banner.hidden=true;
    if(timer!==null){clearTimeout(timer);timer=null}
    document.removeEventListener('pointerdown',dismissOnCanvas,true);
  }
  function dismissOnCanvas(event){
    if(event.target===canvas)dismissWelcome();
  }
  document.querySelector('#welcomeControlsClose').addEventListener('click',dismissWelcome);
  function showWelcome(){
    if(welcomeShown)return;
    welcomeShown=true;
    try{
      if(window.sessionStorage.getItem(sessionKey))return;
      window.sessionStorage.setItem(sessionKey,'1');
    }catch(error){console.warn('Controls hint session preference is unavailable:',error)}
    const touch='ontouchstart' in window||navigator.maxTouchPoints>0||window.innerWidth<=900;
    message.textContent=touch
      ?'Left thumb to walk · Drag right side to look · Tap shops, ramps & Blip to explore'
      :'Click view to look around · TAB for cursor · WASD to move · P for Photo Mode';
    banner.hidden=false;
    document.addEventListener('pointerdown',dismissOnCanvas,true);
    timer=setTimeout(dismissWelcome,8000);
  }
  return{showWelcome};
}

export function createScrapbook({THREE,renderer,scene,camera,worldStore,postFileSave,showToast,getAlienName}){
  let photoModeActive=false,photoZoom=1,photoTilt=0,pendingPhotoCaptures=0;
  let scrapbookPhotos=[];
  try{
    const savedPhotos=JSON.parse(worldStore.getItem('underpassScrapbook')||'[]');
    if(Array.isArray(savedPhotos))scrapbookPhotos=savedPhotos.filter(photo=>photo&&typeof photo.dataUrl==='string').slice(-24);
  }catch(error){console.warn('Scrapbook could not be read:',error)}
  function saveScrapbook(photos){
    worldStore.setItem('underpassScrapbook',JSON.stringify(photos));
    scrapbookPhotos=photos;
    void postFileSave();
  }
  async function downloadPhoto(photo){
    try{
      let dataUrl=photo.dataUrl;
      if(!dataUrl.startsWith('data:image/png;')){
        const image=new Image();image.src=dataUrl;await image.decode();
        const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
        const context=canvas.getContext('2d');if(!context)throw new Error('Could not create download canvas');
        context.drawImage(image,0,0);dataUrl=canvas.toDataURL('image/png');
      }
      const anchor=document.createElement('a');
      anchor.href=dataUrl;anchor.download=`graffworld-polaroid-${photo.timestamp||Date.now()}.png`;
      document.body.append(anchor);anchor.click();anchor.remove();
    }catch(error){console.error('Polaroid download failed:',error);showToast('POLAROID DOWNLOAD FAILED')}
  }
  function renderScrapbook(){
    const grid=document.querySelector('#scrapbookGrid');grid.replaceChildren();
    if(!scrapbookPhotos.length){
      const empty=document.createElement('p');empty.textContent='No Polaroids yet. Enter Photo Mode and snap the crew.';empty.style.color='#a9aaa0';grid.append(empty);return;
    }
    for(const photo of [...scrapbookPhotos].reverse()){
      const card=document.createElement('article'),image=document.createElement('img'),caption=document.createElement('p'),time=document.createElement('time'),button=document.createElement('button');
      card.className='polaroid';image.src=photo.dataUrl;image.alt=[photo.caption||'Graffworld Polaroid',photo.time].filter(Boolean).join(' · ');
      caption.className='polaroid-caption';caption.textContent=photo.caption||'A little moment from the estate.';
      time.textContent=photo.time||'';button.type='button';button.textContent='SAVE PNG';
      button.addEventListener('click',()=>downloadPhoto(photo));
      if(photo.cardComposited){card.classList.add('polaroid-composited');card.append(image,button)}
      else card.append(image,caption,time,button);
      grid.append(card);
    }
  }
  function openScrapbook(){
    renderScrapbook();document.querySelector('#scrapbook').classList.add('open');
    if(document.pointerLockElement===renderer.domElement&&typeof document.exitPointerLock==='function')document.exitPointerLock();
  }
  function closeScrapbook(){document.querySelector('#scrapbook').classList.remove('open')}
  function applyPhotoView(){
    camera.zoom=photoZoom;camera.updateProjectionMatrix();
    camera.rotation.z=photoTilt;
  }
  function enterPhotoMode(){
    photoModeActive=true;photoZoom=1;photoTilt=0;
    document.body.classList.add('photo-active');
    document.querySelector('#photoMode').classList.add('active');
    document.querySelector('#photoMode').setAttribute('aria-hidden','false');
    if(document.pointerLockElement===renderer.domElement&&typeof document.exitPointerLock==='function')document.exitPointerLock();
    applyPhotoView();
  }
  function exitPhotoMode(){
    photoModeActive=false;
    document.body.classList.remove('photo-active');
    document.querySelector('#photoMode').classList.remove('active');
    document.querySelector('#photoMode').setAttribute('aria-hidden','true');
    photoZoom=1;photoTilt=0;applyPhotoView();
  }
  function snapPolaroid(){
    pendingPhotoCaptures++;
  }
  function capturePolaroid(){
    const size=renderer.getSize(new THREE.Vector2()),pixelRatio=renderer.getPixelRatio(),target=renderer.getRenderTarget();
    if(size.x<=0||size.y<=0)throw new Error('Renderer has no drawable size');
    const photoWidth=1776,photoHeight=Math.max(1,Math.round(photoWidth*size.y/size.x));
    const source=document.createElement('canvas');source.width=1920;source.height=photoHeight+372;
    const context=source.getContext('2d');if(!context)throw new Error('Could not create Polaroid canvas');
    context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';
    context.fillStyle='#eee9dc';context.fillRect(0,0,source.width,source.height);
    const gl=renderer.getContext(),viewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS),
      maxBuffer=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
    const requestedWidth=1920,requestedHeight=Math.round(requestedWidth*size.y/size.x);
    const limit=Math.min(1,viewport[0]/requestedWidth,viewport[1]/requestedHeight,
      maxBuffer/requestedWidth,maxBuffer/requestedHeight);
    if(limit<1)console.warn('Photo resolution reduced to fit this device.');
    const width=Math.max(1,Math.floor(requestedWidth*limit)),height=Math.max(1,Math.floor(requestedHeight*limit));
    try{
      renderer.setRenderTarget(null);renderer.setSize(width/2,height/2,false);renderer.setPixelRatio(2);
      if(gl.drawingBufferWidth!==width||gl.drawingBufferHeight!==height)throw new Error('High-resolution drawing buffer is unavailable');
      renderer.render(scene,camera);
      context.drawImage(renderer.domElement,72,72,photoWidth,photoHeight);
    }finally{
      renderer.setPixelRatio(pixelRatio);renderer.setSize(size.x,size.y,false);renderer.setRenderTarget(target);
    }
    const now=new Date(),caption=`Blip, Binx & Chip · ${getAlienName()||'Blip'} at ORBIT STRAY`;
    const time=now.toLocaleString();
    context.fillStyle='#252927';context.font='44px ui-monospace, monospace';
    context.fillText(caption,78,photoHeight+171,1764);
    context.fillStyle='#6f716d';context.font='32px ui-monospace, monospace';
    context.fillText(time,78,photoHeight+241,1764);
    const dataUrl=source.toDataURL('image/png');
    if(!dataUrl.startsWith('data:image/png;'))throw new Error('PNG encoding failed');
    saveScrapbook([...scrapbookPhotos,{dataUrl,caption,time,timestamp:now.getTime(),cardComposited:true}].slice(-24));
    showToast('POLAROID SAVED · SCRAPBOOK');
    renderScrapbook();
  }
  try{
    document.querySelector('#photoModeButton').addEventListener('click',enterPhotoMode);
    document.querySelector('#scrapbookButton').addEventListener('click',openScrapbook);
    document.querySelector('#scrapbookClose').addEventListener('click',closeScrapbook);
    document.querySelector('#photoExit').addEventListener('click',exitPhotoMode);
    document.querySelector('#photoSnap').addEventListener('click',snapPolaroid);
    document.querySelector('#photoZoomOut').addEventListener('click',()=>{photoZoom=THREE.MathUtils.clamp(photoZoom-.12,.72,1.6);applyPhotoView()});
    document.querySelector('#photoZoomIn').addEventListener('click',()=>{photoZoom=THREE.MathUtils.clamp(photoZoom+.12,.72,1.6);applyPhotoView()});
    document.addEventListener('keydown',event=>{
      if(document.querySelector('#blipDialog').open||
        (event.target instanceof HTMLElement&&event.target.matches('input,textarea,select,[contenteditable="true"]')))return;
      if(event.code==='KeyP'&&!event.repeat){
        event.preventDefault();photoModeActive?exitPhotoMode():enterPhotoMode();
      }else if(photoModeActive&&event.code==='Equal'){
        event.preventDefault();photoZoom=THREE.MathUtils.clamp(photoZoom+.12,.72,1.6);applyPhotoView();
      }else if(photoModeActive&&event.code==='Minus'){
        event.preventDefault();photoZoom=THREE.MathUtils.clamp(photoZoom-.12,.72,1.6);applyPhotoView();
      }else if(photoModeActive&&event.code==='KeyQ'){
        event.preventDefault();photoTilt=THREE.MathUtils.clamp(photoTilt-.035,-.18,.18);applyPhotoView();
      }else if(photoModeActive&&event.code==='KeyE'){
        event.preventDefault();photoTilt=THREE.MathUtils.clamp(photoTilt+.035,-.18,.18);applyPhotoView();
      }else if(photoModeActive&&event.code==='Escape'){
        event.preventDefault();exitPhotoMode();
      }
    });
    renderer.domElement.addEventListener('pointerdown',event=>{
      if(photoModeActive&&event.button===0){event.preventDefault();event.stopImmediatePropagation();snapPolaroid()}
    },{capture:true});
  }catch(error){console.error('Photo Mode initialization failed:',error)}

  function capturePending(){
    if(pendingPhotoCaptures<=0)return false;
    pendingPhotoCaptures--;
    try{capturePolaroid()}
    catch(error){console.error('Polaroid could not be captured:',error);showToast('POLAROID CAPTURE FAILED')}
    return true;
  }
  return {capturePending};
}

export function createDiary({worldStore,diaryList,diaryCount,getAlienIdentity}){
  let savedLogs=[];
  try{savedLogs=JSON.parse(worldStore.getItem('underpassDiary')||'[]');if(!Array.isArray(savedLogs))savedLogs=[];if(savedLogs.length>80)savedLogs.splice(0,savedLogs.length-80)}catch(error){console.warn('Diary storage could not be read:',error)}
  function renderLogs(){
    diaryList.replaceChildren();
    const entries=savedLogs.slice(-10).reverse();
    if(!entries.length){const li=document.createElement('li');li.className='diary-empty';li.style.gridColumn='1 / -1';li.textContent='A quiet cut-through. The evening is still young.';diaryList.append(li)}
    for(const entry of entries){const li=document.createElement('li'),time=document.createElement('time'),text=document.createElement('span');time.textContent=entry.time;text.textContent=entry.text;li.append(time,text);diaryList.append(li)}
    diaryCount.textContent=`TODAY · ${String(savedLogs.length).padStart(2,'0')}`;
  }
  function log(text){
    const alienIdentity=getAlienIdentity();
    const entryText=String(text);
    const namedEntry=alienIdentity.trueNameDiscovered&&
      !entryText.toLowerCase().startsWith(`${alienIdentity.displayName.toLowerCase()}:`)
      ?`${alienIdentity.displayName}: ${entryText}`:entryText;
    const now=new Date();savedLogs.push({time:now.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}),text:namedEntry});
    if(savedLogs.length>80)savedLogs.splice(0,savedLogs.length-80);
    worldStore.setItem('underpassDiary',JSON.stringify(savedLogs));renderLogs();
  }
  function replaceLogs(value){
    const entries=JSON.parse(value);
    if(!Array.isArray(entries)||!entries.every(entry=>entry&&typeof entry.time==='string'&&typeof entry.text==='string')){
      throw new TypeError('Invalid shared diary');
    }
    savedLogs.splice(0,savedLogs.length,...entries.slice(-80));renderLogs();
  }
  renderLogs();
  return {savedLogs,log,replaceLogs};
}
