import { controlYardRoofDecks } from './poi-interactions.js?v=20261221-3';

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
  function registerPondPerimeter(points,groundAt,wallHeight=.58){
    if(!Array.isArray(points)||points.length<3||typeof groundAt!=='function'||
      !Number.isFinite(wallHeight)||wallHeight<=0||typeof registerCollisionModel!=='function'){
      throw new TypeError('Pond perimeter requires points, ground sampling, and collision registration');
    }
    const positions=[],indices=[];
    for(let index=0;index<points.length;index++){
      const start=points[index],end=points[(index+1)%points.length];
      if(!start||!end||![start.x,start.z,end.x,end.z].every(Number.isFinite)){
        throw new TypeError('Pond perimeter points must be finite');
      }
      const startY=groundAt(start.x,start.z),endY=groundAt(end.x,end.z);
      if(!Number.isFinite(startY)||!Number.isFinite(endY))throw new Error('Pond shoreline ground could not be located');
      const offset=positions.length/3;
      positions.push(start.x,startY,start.z,end.x,endY,end.z,
        start.x,startY+wallHeight,start.z,end.x,endY+wallHeight,end.z);
      indices.push(offset,offset+2,offset+1,offset+1,offset+2,offset+3);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    const material=new THREE.MeshBasicMaterial({colorWrite:false,transparent:true,opacity:0,
      depthWrite:false,side:THREE.DoubleSide});
    const boundary=new THREE.Mesh(geometry,material);
    boundary.name='Estate Pond shoreline collision boundary';world.add(boundary);
    boundary.updateMatrixWorld(true);registerCollisionModel(boundary);
    return boundary;
  }
  function installControlYardLadders(site){
    if(!site?.root?.isObject3D||!site.bounds?.isBox3)return;
    const decks=controlYardRoofDecks(site);
    if(!decks)return;
    const {lower:lowerRoof,upper:upperRoof}=decks;
    if(upperRoof.y-lowerRoof.y<.8)return;
    registerGroundModel(site.root);
    site.root.updateWorldMatrix(true,true);
    const outwardHint=new THREE.Vector3(-1,0,0).transformDirection(site.root.matrixWorld).setY(0).normalize();
    const raycaster=new THREE.Raycaster(),normalMatrix=new THREE.Matrix3();
    function wallAt(localPoint,height,sideOffset=0){
      const target=site.root.localToWorld(new THREE.Vector3(...localPoint));
      const side=new THREE.Vector3(-outwardHint.z,0,outwardHint.x);
      const origin=target.clone().addScaledVector(side,sideOffset).addScaledVector(outwardHint,2);
      origin.y=height;
      raycaster.set(origin,outwardHint.clone().negate());raycaster.far=4;
      const hit=raycaster.intersectObject(site.root,true).find(entry=>entry.face);
      if(!hit)throw new Error('Control Yard ladder wall could not be located');
      const normal=hit.face.normal.clone().applyMatrix3(normalMatrix.getNormalMatrix(hit.object.matrixWorld));
      normal.setY(0).normalize();
      if(normal.dot(outwardHint)<0)normal.negate();
      if(normal.dot(outwardHint)<.9)throw new Error('Control Yard ladder wall is not exterior-facing');
      return {point:hit.point.clone().addScaledVector(side,-sideOffset),outward:normal};
    }
    // Local anchors identify the blank brick pillar and the existing upper ladder in the merged export.
    const lowerMount=wallAt([-.3265,0,.027],site.bounds.min.y+2.5);
    const lowerWall=lowerMount.point,lowerOutward=lowerMount.outward;
    const baseProbe=lowerWall.clone().addScaledVector(lowerOutward,.8);
    const groundY=findWalkableGround(baseProbe.x,baseProbe.z,site.bounds.min.y+.55,2,.55);
    if(groundY===null)throw new Error('Control Yard ground ladder base could not be located');
    const lowerGroup=new THREE.Group();
    lowerGroup.name='Substation2 ground-to-lower-roof steel ladder';
    lowerGroup.position.copy(lowerWall).addScaledVector(lowerOutward,.18);
    lowerGroup.position.y=0;
    lowerGroup.rotation.y=Math.atan2(-lowerOutward.z,lowerOutward.x);
    world.add(lowerGroup);
    makeLadder(lowerGroup,groundY,lowerRoof.y,.7);
    lowerGroup.updateMatrixWorld(true);registerCollisionModel(lowerGroup);
    walkableLadders.push({
      name:'Control Yard Ground to Lower Roof',
      axis:lowerWall.clone().addScaledVector(lowerOutward,.18),
      baseY:groundY,topY:lowerRoof.y,
      top:lowerWall.clone().addScaledVector(lowerOutward,-.9),outward:lowerOutward
    });

    const upperMount=wallAt([.0561,0,-.3175],lowerRoof.y+(upperRoof.y-lowerRoof.y)*.45,-.6);
    const upperWall=upperMount.point,upperOutward=upperMount.outward;
    const upperGroup=new THREE.Group();
    upperGroup.name='Substation2 lower-to-upper rooftop steel ladder';
    upperGroup.position.copy(upperWall).addScaledVector(upperOutward,.14);
    upperGroup.position.y=0;
    upperGroup.rotation.y=Math.atan2(-upperOutward.z,upperOutward.x);
    makeLadder(upperGroup,lowerRoof.y,upperRoof.y,.7);
    world.add(upperGroup);upperGroup.updateMatrixWorld(true);registerCollisionModel(upperGroup);
    walkableLadders.push({
      name:'Control Yard Lower to Upper Roof',axis:upperWall.clone().addScaledVector(upperOutward,.14),
      baseY:lowerRoof.y,topY:upperRoof.y,
      top:upperWall.clone().addScaledVector(upperOutward,-.9),outward:upperOutward
    });
  }
  function install(model,neighborhoodBuildings=null){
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
    installControlYardLadders(neighborhoodBuildings?.['control-yard']?.[0]);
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
  return {walkableLadders,install,registerPondPerimeter,update,reset};
}
