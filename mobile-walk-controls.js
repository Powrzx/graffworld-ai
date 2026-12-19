export function createMobileWalkControls({canvas,joystick,nub,jump,action,onLook,onJump,onActionStart,onActionEnd}){
  const movement={x:0,y:0};
  let enabled=false,stickId=null,lookId=null,actionId=null,lastLookX=0,lastLookY=0;
  function resetStick(){
    stickId=null;movement.x=0;movement.y=0;
    joystick.classList.remove('dragging');
    nub.style.transform='translate(0px,0px)';
  }
  function reset(){
    resetStick();lookId=null;
    if(actionId!==null){actionId=null;onActionEnd()}
  }
  function updateStick(touch){
    const rect=joystick.getBoundingClientRect();
    const radius=(rect.width-nub.offsetWidth)/2;
    const dx=touch.clientX-(rect.left+rect.width/2),dy=touch.clientY-(rect.top+rect.height/2);
    const distance=Math.hypot(dx,dy),factor=distance>radius?radius/distance:1;
    const x=dx*factor,y=dy*factor;
    nub.style.transform=`translate(${x}px,${y}px)`;
    const magnitude=Math.min(1,distance/radius);
    const strength=Math.max(0,(magnitude-.1)/.9);
    movement.x=distance?dx/distance*strength:0;
    movement.y=distance?-dy/distance*strength:0;
  }
  joystick.addEventListener('touchstart',event=>{
    if(!enabled||stickId!==null)return;
    const touch=event.changedTouches[0];if(!touch)return;
    stickId=touch.identifier;joystick.classList.add('dragging');updateStick(touch);
    event.preventDefault();
  },{passive:false});
  canvas.addEventListener('touchstart',event=>{
    if(!enabled||lookId!==null)return;
    const rect=canvas.getBoundingClientRect();
    for(const touch of event.changedTouches){
      if(touch.clientX<rect.left+rect.width/2)continue;
      lookId=touch.identifier;lastLookX=touch.clientX;lastLookY=touch.clientY;
      event.preventDefault();break;
    }
  },{passive:false});
  action.addEventListener('touchstart',event=>{
    if(!enabled||actionId!==null)return;
    const touch=event.changedTouches[0];if(!touch)return;
    actionId=touch.identifier;onActionStart();event.preventDefault();
  },{passive:false});
  jump.addEventListener('touchstart',event=>{
    if(!enabled)return;
    onJump();event.preventDefault();
  },{passive:false});
  jump.addEventListener('click',()=>{if(enabled)onJump()});
  action.addEventListener('click',()=>{if(enabled){onActionStart();onActionEnd()}});
  window.addEventListener('touchmove',event=>{
    if(!enabled)return;
    let handled=false;
    for(const touch of event.changedTouches){
      if(touch.identifier===stickId){updateStick(touch);handled=true}
      else if(touch.identifier===lookId){
        onLook(touch.clientX-lastLookX,touch.clientY-lastLookY);
        lastLookX=touch.clientX;lastLookY=touch.clientY;handled=true;
      }else if(touch.identifier===actionId)handled=true;
    }
    if(handled)event.preventDefault();
  },{passive:false});
  function endTouches(event){
    let handled=false;
    for(const touch of event.changedTouches){
      if(touch.identifier===stickId){resetStick();handled=true}
      if(touch.identifier===lookId){lookId=null;handled=true}
      if(touch.identifier===actionId){actionId=null;onActionEnd();handled=true}
    }
    if(handled)event.preventDefault();
  }
  window.addEventListener('touchend',endTouches,{passive:false});
  window.addEventListener('touchcancel',endTouches,{passive:false});
  return {
    movement,
    setEnabled(value){enabled=value;if(!enabled)reset()},
    reset
  };
}
