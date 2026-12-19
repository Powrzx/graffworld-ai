export function registerWorldDressingInteractions(dressing,registerCollisionModel,worldZones){
  for(const collider of dressing.colliders)registerCollisionModel(collider);
  for(const target of dressing.curiosityTargets){
    worldZones.register({id:target.id,label:target.label,tags:target.tags,
      position:()=>target.position,radius:target.radius});
  }
}

export function createCharacterCollision(THREE,setDoubleSided,pathHeight){
  const collisionMeshes=[],collisionMeshSet=new WeakSet();
  const staticWalkableMeshes=[],groundMeshSet=new WeakSet(),groundHeightProviders=[];
  const collisionRaycaster=new THREE.Raycaster(),collisionIntersections=[];
  const collisionDown=new THREE.Vector3(0,-1,0),collisionDirection=new THREE.Vector3();
  const collisionOrigin=new THREE.Vector3(),collisionNormal=new THREE.Vector3();
  const collisionNormalMatrix=new THREE.Matrix3();
  const collisionWalkableThreshold=.65,collisionRadius=.45;
  const collisionHeightFractions=[.12,.5,.88];
  const radialCollisionDirections=[0,45,90,135,180,225,270,315].map(degrees=>THREE.MathUtils.degToRad(degrees));
  const radialCollisionHeights=[.15,.42];
  const radialWallNormal=new THREE.Vector3(),radialWallPush=new THREE.Vector3(),radialNearestNormal=new THREE.Vector3();
  const alienDesiredDirection=new THREE.Vector3(),alienSteeredDirection=new THREE.Vector3();
  const alienSmoothedDirection=new THREE.Vector3();
  let alienSteeringInitialized=false;
  function registerCollisionModel(model){
    model.updateMatrixWorld(true);
    setDoubleSided(model);
    model.traverse(object=>{
      if(!object.isMesh||!object.geometry||!object.visible||collisionMeshSet.has(object))return;
      collisionMeshSet.add(object);collisionMeshes.push(object);
    });
  }

  function unregisterCollisionModel(model){
    model.traverse(object=>{
      if(!collisionMeshSet.has(object))return;
      collisionMeshSet.delete(object);
      const index=collisionMeshes.indexOf(object);
      if(index>=0)collisionMeshes.splice(index,1);
    });
  }

  function registerGroundModel(model){
    model.updateMatrixWorld(true);
    model.traverse(object=>{
      if(!object.isMesh||!object.geometry||!object.visible||groundMeshSet.has(object))return;
      groundMeshSet.add(object);staticWalkableMeshes.push(object);
    });
  }
  function unregisterGroundModel(model){
    model.traverse(object=>{
      if(!groundMeshSet.has(object))return;
      groundMeshSet.delete(object);
      const index=staticWalkableMeshes.indexOf(object);
      if(index>=0)staticWalkableMeshes.splice(index,1);
    });
  }
  function registerGroundHeightProvider(provider){
    if(typeof provider!=='function')throw new TypeError('Ground height provider must be a function');
    groundHeightProviders.push(provider);
  }
  function collisionNormalY(hit){
    return collisionNormalForHit(hit).y;
  }
  function collisionNormalForHit(hit){
    if(!hit.face)return radialWallNormal.set(0,0,0);
    collisionNormalMatrix.getNormalMatrix(hit.object.matrixWorld);
    collisionNormal.copy(hit.face.normal).applyMatrix3(collisionNormalMatrix).normalize();
    return collisionNormal;
  }
  function radialWallCollision(x,z,groundY,radius){
    radialWallPush.set(0,0,0);
    let nearestDistance=Infinity,nearestNormal=null;
    for(const height of radialCollisionHeights){
      for(const angle of radialCollisionDirections){
        const directionX=Math.cos(angle),directionZ=Math.sin(angle);
        collisionOrigin.set(x,groundY+height,z);
        collisionDirection.set(directionX,0,directionZ);
        collisionRaycaster.near=0;collisionRaycaster.far=radius;
        collisionRaycaster.set(collisionOrigin,collisionDirection);
        collisionIntersections.length=0;
        collisionRaycaster.intersectObjects(collisionMeshes,false,collisionIntersections);
        for(const hit of collisionIntersections){
          if(hit.distance>radius)break;
          const normal=collisionNormalForHit(hit);
          if(normal.y>collisionWalkableThreshold)continue;
          radialWallNormal.copy(normal);radialWallNormal.y=0;
          if(radialWallNormal.lengthSq()<1e-6)continue;
          if(radialWallNormal.dot(collisionDirection)>0)radialWallNormal.multiplyScalar(-1);
          radialWallNormal.normalize();
          const penetration=radius-hit.distance;
          if(penetration>0){
            radialWallPush.addScaledVector(radialWallNormal,penetration);
            if(hit.distance<nearestDistance){
              nearestDistance=hit.distance;
              nearestNormal=radialNearestNormal.copy(radialWallNormal);
            }
          }
          break;
        }
      }
    }
    return{
      pushX:radialWallPush.x,pushZ:radialWallPush.z,
      nearestDistance,normal:nearestNormal
    };
  }
  function findWalkableGround(x,z,referenceY,originOffset=1.5,normalThreshold=collisionWalkableThreshold){
    if(!staticWalkableMeshes.length)return null;
    collisionOrigin.set(x,referenceY+.75,z);
    collisionRaycaster.near=0;collisionRaycaster.far=30;
    collisionRaycaster.set(collisionOrigin,collisionDown);
    collisionIntersections.length=0;
    collisionRaycaster.intersectObjects(staticWalkableMeshes,false,collisionIntersections);
    for(const hit of collisionIntersections){
      if(collisionNormalY(hit)>normalThreshold){
        let height=hit.point.y;
        for(const provider of groundHeightProviders){
          const offset=provider(x,z,hit);
          if(offset!==null){
            if(!Number.isFinite(offset))throw new TypeError('Ground height provider must return a finite offset or null');
            height=Math.max(height,hit.point.y+offset);
          }
        }
        return height;
      }
    }
    return null;
  }
  function walkableHeight(x,z,referenceY=pathHeight(z)){
    const groundY=findWalkableGround(x,z,referenceY);
    return groundY===null?pathHeight(z):groundY;
  }
  function alienGroundHeight(x,z,referenceY){
    const groundY=findWalkableGround(x,z,referenceY,2,.55);
    return groundY===null?pathHeight(z):groundY;
  }
  function hasSolidCollision(x,z,dx,dz,groundY,entityHeight,radius,ignoreRoot=null){
    const travelDistance=Math.hypot(dx,dz);
    if(travelDistance<1e-6||!collisionMeshes.length)return false;
    collisionDirection.set(dx/travelDistance,0,dz/travelDistance);
    collisionRaycaster.near=0;collisionRaycaster.far=radius+travelDistance;
    for(const fraction of collisionHeightFractions){
      collisionOrigin.set(x,groundY+Math.max(.15,entityHeight*fraction),z);
      collisionRaycaster.set(collisionOrigin,collisionDirection);
      collisionIntersections.length=0;
      collisionRaycaster.intersectObjects(collisionMeshes,false,collisionIntersections);
      for(const hit of collisionIntersections){
        if(hit.distance>collisionRaycaster.far)break;
        if(ignoreRoot){
          let object=hit.object;
          while(object&&object!==ignoreRoot)object=object.parent;
          if(object)continue;
        }
        if(collisionNormalY(hit)<=collisionWalkableThreshold)return true;
      }
    }
    return false;
  }
  function steerAlien(desiredX,desiredZ,dt,wall){
    const length=Math.hypot(desiredX,desiredZ);
    if(length<1e-6)return alienSteeringInitialized?alienSmoothedDirection.set(0,0,0):alienDesiredDirection.set(0,0,0);
    alienDesiredDirection.set(desiredX/length,0,desiredZ/length);
    if(wall){
      if(wall.normal&&wall.nearestDistance<.36){
        const tangentX=-wall.normal.z,tangentZ=wall.normal.x;
        if(alienDesiredDirection.x*tangentX+alienDesiredDirection.z*tangentZ<0){
          alienSteeredDirection.set(-tangentX,0,-tangentZ);
        }else{
          alienSteeredDirection.set(tangentX,0,tangentZ);
        }
        const strength=THREE.MathUtils.clamp((.36-wall.nearestDistance)/.36,0,1);
        alienDesiredDirection.lerp(alienSteeredDirection,.35+.65*strength).normalize();
      }
    }
    if(!alienSteeringInitialized){
      alienSmoothedDirection.copy(alienDesiredDirection);alienSteeringInitialized=true;
    }else{
      alienSmoothedDirection.lerp(alienDesiredDirection,1-Math.exp(-7*dt)).normalize();
    }
    return alienSmoothedDirection;
  }
  function moveWithSolidCollisions(position,dx,dz,groundY,entityHeight,radius=collisionRadius,initialRadial=null){
    let x=position.x,z=position.z;
    let radial=initialRadial||radialWallCollision(x,z,groundY,radius);
    x+=radial.pushX;z+=radial.pushZ;
    if(!hasSolidCollision(x,z,dx,dz,groundY,entityHeight,radius)){
      x+=dx;z+=dz;
      radial=radialWallCollision(x,z,groundY,radius);
      x+=radial.pushX;z+=radial.pushZ;
      return{x,z};
    }
    const moveX=()=>{if(Math.abs(dx)>1e-6&&!hasSolidCollision(x,z,dx,0,groundY,entityHeight,radius))x+=dx};
    const moveZ=()=>{if(Math.abs(dz)>1e-6&&!hasSolidCollision(x,z,0,dz,groundY,entityHeight,radius))z+=dz};
    if(Math.abs(dx)>=Math.abs(dz)){moveX();moveZ()}else{moveZ();moveX()}
    radial=radialWallCollision(x,z,groundY,radius);
    x+=radial.pushX;z+=radial.pushZ;
    return{x,z};
  }
  function resetAlienSteering(){alienSteeringInitialized=false}
  return {collisionMeshes,collisionMeshSet,staticWalkableMeshes,groundMeshSet,collisionRadius,
    registerCollisionModel,unregisterCollisionModel,registerGroundModel,unregisterGroundModel,
    registerGroundHeightProvider,radialWallCollision,findWalkableGround,walkableHeight,
    alienGroundHeight,hasSolidCollision,steerAlien,moveWithSolidCollisions,resetAlienSteering};
}

export function createPlayerPlacement({THREE,staticWalkableMeshes,collisionMeshes,getBounds,isWalkableSurface,isClear,getViewObstacles=()=>[]}){
  const raycaster=new THREE.Raycaster(),origin=new THREE.Vector3(),down=new THREE.Vector3(0,-1,0);
  const up=new THREE.Vector3(0,1,0),normal=new THREE.Vector3(),viewDirection=new THREE.Vector3(),normalMatrix=new THREE.Matrix3();
  function candidate(x,z,fromY){
    origin.set(x,fromY,z);raycaster.set(origin,down);raycaster.near=0;raycaster.far=Infinity;
    const hit=raycaster.intersectObjects(staticWalkableMeshes,false)[0];
    if(!hit||!hit.face||!isWalkableSurface(hit.object))return null;
    normalMatrix.getNormalMatrix(hit.object.matrixWorld);
    if(normal.copy(hit.face.normal).applyMatrix3(normalMatrix).normalize().y<=.55)return null;
    const y=hit.point.y;
    if(!isClear(x,z,y))return null;
    origin.set(x,y+.05,z);raycaster.set(origin,up);raycaster.far=1.65;
    if(raycaster.intersectObjects(collisionMeshes,false).length)return null;
    return {x,y,z};
  }
  function find(x,z,fromY,maxRadius=24){
    const bounds=getBounds();
    if(!bounds||![x,z,fromY].every(Number.isFinite))return null;
    x=THREE.MathUtils.clamp(x,bounds.min.x,bounds.max.x);
    z=THREE.MathUtils.clamp(z,bounds.min.z,bounds.max.z);
    const direct=candidate(x,z,fromY);
    if(direct)return direct;
    for(let radius=.75;radius<=maxRadius;radius+=.75){
      for(let i=0;i<24;i++){
        const angle=i*Math.PI/12,nx=x+Math.cos(angle)*radius,nz=z+Math.sin(angle)*radius;
        if(nx<bounds.min.x||nx>bounds.max.x||nz<bounds.min.z||nz>bounds.max.z)continue;
        const found=candidate(nx,nz,fromY);
        if(found)return found;
      }
    }
    return null;
  }
  function findClearView(position,eyeHeight,preferredYaw){
    const extra=getViewObstacles();
    origin.set(position.x,position.y+eyeHeight,position.z);
    for(let i=0;i<16;i++){
      const step=i===0?0:(i%2?Math.ceil(i/2):-i/2);
      const yaw=preferredYaw+step*Math.PI/8;
      let clear=true;
      for(const offset of [0,-.2,.2]){
        const angle=yaw+offset;
        viewDirection.set(-Math.sin(angle),0,-Math.cos(angle));
        raycaster.set(origin,viewDirection);raycaster.near=.01;raycaster.far=offset===0?6:3;
        if(raycaster.intersectObjects(collisionMeshes,false).length||
          raycaster.intersectObjects(extra,false).length){clear=false;break}
      }
      if(clear)return yaw;
    }
    return null;
  }
  return {find,findClearView};
}

export function interpolateWorldActor(actor,pose,dt){
  if(!actor||!pose||!Number.isFinite(dt)||dt<0||
    !['x','y','z','yaw'].every(key=>Number.isFinite(pose[key])))return false;
  const blend=1-Math.exp(-12*dt);
  actor.position.x+=(pose.x-actor.position.x)*blend;
  actor.position.y+=(pose.y-actor.position.y)*blend;
  actor.position.z+=(pose.z-actor.position.z)*blend;
  const angle=Math.atan2(Math.sin(pose.yaw-actor.rotation.y),Math.cos(pose.yaw-actor.rotation.y));
  actor.rotation.y+=angle*blend;
  return true;
}

export function findNearbyPaintCoin(coins,position,isBlocked,radius=22){
  let nearest=null,best=radius*radius;
  for(const coin of coins){
    const point=coin.group.position;
    const distance=(point.x-position.x)**2+(point.y-position.y)**2+(point.z-position.z)**2;
    if(distance<=best&&!isBlocked(point)){nearest=coin;best=distance}
  }
  return nearest;
}

const brainTraitNames=['curiousVsCautious','nocturnalVsDay','catBondedVsLone','boldVsMethodicalPainter'];
const brainDriveNames=['creativeUrge','socialBattery'];
const brainPlanSteps={
  paint:['travel_paint','paint'],
  restock:['scavenge','restock','travel_paint','paint'],
  forage_food:['scavenge_food','buy_food','find_cat','hang_out'],
  food:['buy_food','find_cat','hang_out'],
  social:['find_cat','hang_out'],
  explore:['travel_explore','inspect'],
  rest:['travel_rest','sleep']
};
const brainPlanLabels={
  paint:'Paint street art',restock:'Find paint and make a mural',forage_food:'Find a snack and chill',food:'Grab a snack and chill',
  social:'Hang out with the cats',explore:'Explore a curiosity',rest:'Rest and recharge'
};

export function validBlipBrain(value){
  if(!value||value.version!==1||!value.traits||!value.drives)return false;
  const validUnit=(record,key)=>Number.isFinite(record[key])&&record[key]>=0&&record[key]<=1;
  if(!brainTraitNames.every(key=>validUnit(value.traits,key))||!brainDriveNames.every(key=>validUnit(value.drives,key)))return false;
  const plan=value.activeGoalPlan;
  if(plan===null)return true;
  if(!plan||!Object.hasOwn(brainPlanSteps,plan.goal)||!Array.isArray(plan.steps)||
    !Number.isInteger(plan.index)||plan.index<0||plan.index>=plan.steps.length)return false;
  const expected=brainPlanSteps[plan.goal];
  return plan.steps.length===expected.length&&plan.steps.every((step,index)=>step===expected[index])&&
    (plan.goal!=='restock'||(plan.targetPence===250||plan.targetPence===450));
}

export function createBlipBrain(saved=null,random=Math.random){
  if(saved!==null){
    if(!validBlipBrain(saved))throw new TypeError('Invalid Blip brain state');
    return JSON.parse(JSON.stringify(saved));
  }
  const traits={};
  for(const key of brainTraitNames){
    const value=random();
    if(!Number.isFinite(value)||value<0||value>=1)throw new TypeError('Invalid brain random value');
    traits[key]=Math.round((.45+value*.1)*1000)/1000;
  }
  return {version:1,traits,drives:{creativeUrge:.5,socialBattery:.5},activeGoalPlan:null};
}

export function scoreBlipActions(brain,{needs,paintLevel,pocketChange,nightBlend,weather,canBuyFood,hasCats,canPaint,forceRest=false}){
  const unit=value=>Math.max(0,Math.min(1,value/100));
  const {creativeUrge,socialBattery}=brain.drives,traits=brain.traits;
  const energy=unit(needs.energy),fullness=unit(needs.fullness),wonder=unit(needs.wonder);
  const joy=unit(needs.joy),calm=unit(needs.calm),night=Math.max(0,Math.min(1,nightBlend));
  const nightAffinity=(traits.nocturnalVsDay-.5)*(night*2-1);
  const rain=weather==='rain'?.12:weather==='drizzle'?.04:0;
  return {
    paint:paintLevel>0&&canPaint ? .28+creativeUrge*.42+wonder*.2+traits.boldVsMethodicalPainter*.08+nightAffinity*.18 : -Infinity,
    restock:paintLevel<=0 ? (pocketChange>=250?1.55:1.45) : -Infinity,
    forage_food:fullness<.3&&pocketChange<25 ? (fullness<.15?1.65:1.35) : -Infinity,
    food:canBuyFood ? .25+(1-fullness)*.95 : -Infinity,
    social:hasCats ? .12+socialBattery*.45+(1-joy)*.2+traits.catBondedVsLone*.18 : -Infinity,
    explore:.16+wonder*.3+traits.curiousVsCautious*.24+nightAffinity*.12-rain,
    rest:.08+(1-energy)*.9+(1-calm)*.24-nightAffinity*.14+(energy<.22||forceRest?2:0)
  };
}

export function planBlipGoal(brain,input){
  const scores=scoreBlipActions(brain,input);
  const goal=Object.keys(scores).reduce((best,key)=>scores[key]>scores[best]?key:best);
  const plan={goal,steps:brainPlanSteps[goal].slice(),index:0};
  if(goal==='restock'){
    plan.targetPence=input.pocketChange<250&&brain.traits.boldVsMethodicalPainter>=.65&&brain.drives.creativeUrge>=.7?450:250;
    if(input.pocketChange>=plan.targetPence)plan.index=1;
  }
  brain.activeGoalPlan=plan;
  return plan;
}

export function advanceBlipGoal(brain,step,{nightBlend=0,boldPaint=false}={}){
  const plan=brain.activeGoalPlan;
  if(!plan||plan.steps[plan.index]!==step)return false;
  if(step==='paint'){
    brain.drives.creativeUrge=Math.max(0,brain.drives.creativeUrge-.45);
    brain.traits.boldVsMethodicalPainter=Math.max(0,Math.min(1,brain.traits.boldVsMethodicalPainter+(boldPaint?.015:-.01)));
  }else if(step==='hang_out'){
    brain.drives.socialBattery=Math.max(0,brain.drives.socialBattery-.45);
    brain.traits.catBondedVsLone=Math.min(1,brain.traits.catBondedVsLone+.015);
  }else if(step==='inspect'){
    brain.traits.curiousVsCautious=Math.min(1,brain.traits.curiousVsCautious+.01);
  }else if(step==='sleep'){
    brain.traits.nocturnalVsDay=Math.max(0,Math.min(1,brain.traits.nocturnalVsDay+(nightBlend>=.5?.01:-.01)));
  }
  plan.index++;
  if(plan.index>=plan.steps.length)brain.activeGoalPlan=null;
  return true;
}

export function blipGoalDescription(brain){
  const plan=brain.activeGoalPlan;
  if(!plan)return 'Choosing what to do next';
  const action={scavenge:`Find ${plan.targetPence===450?'£4.50':'£2.50'} for paint`,scavenge_food:'Find change for a snack',restock:'Restock at Graff Shop',
    travel_paint:'Find a wall',paint:'Paint a mural',buy_food:'Buy a snack',find_cat:'Find Binx or Chip',
    hang_out:'Chill with a cat',travel_explore:'Visit a curiosity',inspect:'Inspect a curiosity',
    travel_rest:'Find a Comfy Spot',sleep:'Recharge at a Comfy Spot'}[plan.steps[plan.index]];
  return `${brainPlanLabels[plan.goal]} · ${action}`;
}

export function createNoveltyEngine(){
  const memories=new Map();
  const vibes=[
    {id:'skater',label:'Skater Fixation',tags:['skate'],actions:['skate_approach','crate-approach']},
    {id:'art',label:'Art Grind',tags:['taggable'],actions:['paint_graffiti','graffiti-watch']},
    {id:'birds',label:'Birdwatching',tags:['pigeons','shade'],actions:['pigeon-stalk','pigeon-watch']},
    {id:'snacks',label:'Snack Hunt',tags:['food'],actions:['visit_chippy_van','shop-watch','chippy-approach']},
    {id:'signal',label:'Alien Signal Tuning',tags:['signal','highGround'],actions:['investigate_ufo_crash','inspect_billboard']}
  ];
  let vibeIndex=0;
  function memory(actor){
    if(!memories.has(actor))memories.set(actor,{actions:[],zones:[]});
    return memories.get(actor);
  }
  function remember(list,value,limit){
    if(!value)return;
    list.push(value);
    if(list.length>limit)list.splice(0,list.length-limit);
  }
  function recordAction(actor,action){remember(memory(actor).actions,action,5)}
  function recordVisit(actor,zone){remember(memory(actor).zones,zone,4)}
  function score(actor,action,zone,tags=[]){
    const history=memory(actor),vibe=vibes[vibeIndex];
    let value=1;
    if(action)value*=Math.pow(.22,history.actions.filter(item=>item===action).length);
    if(zone)value*=Math.pow(.2,history.zones.filter(item=>item===zone).length);
    if(vibe.actions.includes(action)||tags.some(tag=>vibe.tags.includes(tag)))value*=2.5;
    return value;
  }
  function update(time){
    const next=Math.floor(Math.max(0,time)/600)%vibes.length;
    if(next===vibeIndex)return null;
    vibeIndex=next;return vibes[vibeIndex];
  }
  function getMemory(actor){
    const history=memory(actor);return {actions:history.actions.slice(),zones:history.zones.slice()};
  }
  return {recordAction,recordVisit,score,update,getMemory,get vibe(){return vibes[vibeIndex]}};
}
