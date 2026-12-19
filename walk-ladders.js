export function createWalkLadders({THREE,world,findSceneObject,findWalkableGround,registerCollisionModel,registerGroundModel,onRung}){
  const walkableLadders=[];
  let active=null,cooldown=0,mustRelease=false;
  const result={kind:'climb',outward:null};
  const steel=new THREE.MeshStandardMaterial({color:'#6e7779',roughness:.72,metalness:.65});

  function box(parent,width,height,depth,x,y,z){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),steel);
    mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  function makeLadder(group,baseY,topY,width){
    const length=topY-baseY;
    for(const z of [-width/2,width/2])box(group,.085,length,.085,0,baseY+length/2,z);
    for(let y=baseY+.25;y<topY;y+=.4)box(group,.08,.07,width,0,y,0);
  }
  function install(model){
    const billboard=findSceneObject(model,'billboard');
    if(!billboard)throw new Error('Billboard missing for ladder');
    billboard.updateWorldMatrix(true,true);
    // The exported billboard merges its ladder into one mesh; these are points on its original rails.
    const anchor=billboard.localToWorld(new THREE.Vector3(.462160831936,.000066753139,-.266898697952));
    const inside=billboard.localToWorld(new THREE.Vector3(.398481025779,.000272288808,-.266898698014));
    const existingBase=billboard.localToWorld(new THREE.Vector3(.462160831936,.000066791577,-.140016152688));
    const outward=anchor.clone().sub(inside).setY(0).normalize();
    const baseProbe=anchor.clone().addScaledVector(outward,.8);
    const baseY=findWalkableGround(baseProbe.x,baseProbe.z,2,2,.55);
    if(baseY===null)throw new Error('Billboard ladder ground could not be located');

    const rotation=Math.atan2(-outward.z,outward.x);
    const gantry=new THREE.Group();gantry.name='Billboard ladder landing and edge stops';
    gantry.position.set(anchor.x,0,anchor.z);gantry.rotation.y=rotation;world.add(gantry);
    const deck=box(gantry,1.6,.12,4.6,.25,anchor.y-.06,0);
    for(const side of [-1,1]){
      box(gantry,15.8,.35,.13,-8,anchor.y+.175,side*2.52);
      box(gantry,1.6,.35,.13,.25,anchor.y+.175,side*2.3);
      box(gantry,.13,.35,1.55,1.05,anchor.y+.175,side*1.525);
    }
    box(gantry,.13,.35,5,-15.9,anchor.y+.175,0);
    makeLadder(gantry,baseY,existingBase.y,1.08);
    gantry.updateMatrixWorld(true);
    registerCollisionModel(gantry);registerGroundModel(deck);
    const billboardAxis=anchor.clone().addScaledVector(outward,.55);
    walkableLadders.push({name:'Billboard',axis:billboardAxis,baseY,topY:anchor.y,
      top:billboardAxis.clone(),outward});
  }
  function reset(){
    active=null;cooldown=0;mustRelease=false;
  }
  function moveToward(position,target,step){
    const dx=target.x-position.x,dz=target.z-position.z,distance=Math.hypot(dx,dz);
    if(distance<=step){position.x=target.x;position.z=target.z;return true}
    position.x+=dx/distance*step;position.z+=dz/distance*step;return false;
  }
  function update({position,feetY,eyeHeight,forward,facingX,facingZ,grounded,jump,dt}){
    forward=THREE.MathUtils.clamp(forward,-1,1);
    cooldown=Math.max(0,cooldown-dt);
    if(forward<=.1)mustRelease=false;
    if(!active&&grounded&&!jump&&!mustRelease&&cooldown===0&&forward>.1){
      for(const ladder of walkableLadders){
        const facing=facingX*ladder.outward.x+facingZ*ladder.outward.z;
        const baseDistance=Math.hypot(position.x-ladder.axis.x,position.z-ladder.axis.z);
        const topDistance=Math.hypot(position.x-ladder.top.x,position.z-ladder.top.z);
        if(Math.abs(feetY-ladder.baseY)<.6&&baseDistance<1.1&&facing<-.2){
          active={ladder,direction:1,phase:'climb',height:THREE.MathUtils.clamp(feetY,ladder.baseY,ladder.topY),rung:-1};break;
        }
        if(Math.abs(feetY-ladder.topY)<.25&&topDistance<1.1&&facing>.2){
          active={ladder,direction:-1,phase:'approach',height:ladder.topY,rung:-1};break;
        }
      }
    }
    if(!active)return null;
    const {ladder}=active;
    result.outward=ladder.outward;
    if(jump){
      active=null;cooldown=.8;mustRelease=true;result.kind='jump';return result;
    }
    if(active.phase==='approach'){
      if(forward>.1&&moveToward(position,ladder.axis,1.8*dt))active.phase='climb';
    }else if(active.phase==='exit'){
      const target=active.height===ladder.topY?ladder.top:ladder.axis;
      if(moveToward(position,target,1.8*dt)){
        active=null;cooldown=.8;mustRelease=true;result.kind='land';
        position.y=target===ladder.top?ladder.topY+eyeHeight:ladder.baseY+eyeHeight;
        return result;
      }
    }else{
      moveToward(position,ladder.axis,2.5*dt);
      const next=THREE.MathUtils.clamp(active.height+forward*active.direction*1.5*dt,ladder.baseY,ladder.topY);
      if(next!==active.height){
        const rung=Math.floor((next-ladder.baseY)/.4);
        if(active.rung!==-1&&rung!==active.rung)onRung();
        active.rung=rung;active.height=next;
      }
      if((active.height===ladder.topY&&forward*active.direction>0)||
        (active.height===ladder.baseY&&forward*active.direction<0))active.phase='exit';
    }
    position.y=active.height+eyeHeight;
    result.kind='climb';return result;
  }
  return {walkableLadders,install,update,reset};
}
