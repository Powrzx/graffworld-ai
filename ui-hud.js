export function createScrapbook({THREE,renderer,camera,worldStore,postFileSave,showToast,getAlienName}){
  let photoModeActive=false,photoZoom=1,photoTilt=0,pendingPhotoCaptures=0;
  let scrapbookPhotos=[];
  try{
    const savedPhotos=JSON.parse(worldStore.getItem('underpassScrapbook')||'[]');
    if(Array.isArray(savedPhotos))scrapbookPhotos=savedPhotos.filter(photo=>photo&&typeof photo.dataUrl==='string').slice(-24);
  }catch(error){console.warn('Scrapbook could not be read:',error)}
  function saveScrapbook(){
    try{worldStore.setItem('underpassScrapbook',JSON.stringify(scrapbookPhotos))}
    catch(error){console.warn('Scrapbook could not be saved:',error);showToast('Scrapbook storage is full.')}
    void postFileSave();
  }
  async function downloadPhoto(photo){
    const image=new Image();image.src=photo.dataUrl;
    await image.decode();
    const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
    canvas.getContext('2d').drawImage(image,0,0);
    const anchor=document.createElement('a');
    anchor.href=canvas.toDataURL('image/png');anchor.download=`graffworld-polaroid-${photo.timestamp||Date.now()}.png`;
    document.body.append(anchor);anchor.click();anchor.remove();
  }
  function renderScrapbook(){
    const grid=document.querySelector('#scrapbookGrid');grid.replaceChildren();
    if(!scrapbookPhotos.length){
      const empty=document.createElement('p');empty.textContent='No Polaroids yet. Enter Photo Mode and snap the crew.';empty.style.color='#a9aaa0';grid.append(empty);return;
    }
    for(const photo of [...scrapbookPhotos].reverse()){
      const card=document.createElement('article'),image=document.createElement('img'),caption=document.createElement('p'),time=document.createElement('time'),button=document.createElement('button');
      card.className='polaroid';image.src=photo.dataUrl;image.alt=photo.caption||'Graffworld Polaroid';
      caption.className='polaroid-caption';caption.textContent=photo.caption||'A little moment from the estate.';
      time.textContent=photo.time||'';button.type='button';button.textContent='SAVE PNG';
      button.addEventListener('click',()=>downloadPhoto(photo));card.append(image,caption,time,button);grid.append(card);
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
    const source=document.createElement('canvas'),context=source.getContext('2d');
    source.width=1280;source.height=960;
    context.fillStyle='#e9e2d1';context.fillRect(0,0,source.width,source.height);
    context.drawImage(renderer.domElement,0,0,source.width,source.height);
    context.fillStyle='#e9e2d1';context.fillRect(0,source.height-115,source.width,115);
    const now=new Date(),caption=`Blip, Binx & Chip · ${getAlienName()||'Blip'} at the estate`;
    const dataUrl=source.toDataURL('image/jpeg',.82);
    scrapbookPhotos.push({dataUrl,caption,time:now.toLocaleString(),timestamp:now.getTime()});
    scrapbookPhotos=scrapbookPhotos.slice(-24);saveScrapbook();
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
    if(pendingPhotoCaptures<=0)return;
    pendingPhotoCaptures--;
    try{capturePolaroid()}
    catch(error){console.error('Polaroid could not be captured:',error);showToast('POLAROID CAPTURE FAILED')}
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
  renderLogs();
  return {savedLogs,log};
}
