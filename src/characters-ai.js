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
  let playableBounds=null,playableInset=0;
  let alienSteeringInitialized=false;
  function setPlayableBounds(bounds,inset=.5){
    if(!bounds?.min||!bounds?.max||
      ![bounds.min.x,bounds.max.x,bounds.min.z,bounds.max.z,inset].every(Number.isFinite)||
      bounds.min.x>=bounds.max.x||bounds.min.z>=bounds.max.z||inset<0||
      bounds.max.x-bounds.min.x<=2*(inset+collisionRadius)||
      bounds.max.z-bounds.min.z<=2*(inset+collisionRadius)){
      throw new RangeError('Playable bounds must contain a safe horizontal area');
    }
    playableBounds=bounds.clone();playableInset=inset;
  }
  function clampPlayablePosition(position,margin=collisionRadius){
    if(!playableBounds)return false;
    if(!position||!Number.isFinite(position.x)||!Number.isFinite(position.z)||
      !Number.isFinite(margin)||margin<0)throw new TypeError('Playable position and margin must be finite');
    const minX=playableBounds.min.x+playableInset+margin,maxX=playableBounds.max.x-playableInset-margin;
    const minZ=playableBounds.min.z+playableInset+margin,maxZ=playableBounds.max.z-playableInset-margin;
    if(minX>maxX||minZ>maxZ)throw new RangeError('Playable position margin exceeds the estate bounds');
    const x=THREE.MathUtils.clamp(position.x,minX,maxX),z=THREE.MathUtils.clamp(position.z,minZ,maxZ);
    const changed=x!==position.x||z!==position.z;
    position.x=x;position.z=z;
    return changed;
  }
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
    clampPlayablePosition(position,radius);
    let x=position.x,z=position.z;
    let radial=initialRadial||radialWallCollision(x,z,groundY,radius);
    x+=radial.pushX;z+=radial.pushZ;
    const bounded=(nextX,nextZ)=>{
      const next={x:nextX,z:nextZ};clampPlayablePosition(next,radius);return next;
    };
    if(!hasSolidCollision(x,z,dx,dz,groundY,entityHeight,radius)){
      x+=dx;z+=dz;
      radial=radialWallCollision(x,z,groundY,radius);
      x+=radial.pushX;z+=radial.pushZ;
      return bounded(x,z);
    }
    const moveX=()=>{if(Math.abs(dx)>1e-6&&!hasSolidCollision(x,z,dx,0,groundY,entityHeight,radius))x+=dx};
    const moveZ=()=>{if(Math.abs(dz)>1e-6&&!hasSolidCollision(x,z,0,dz,groundY,entityHeight,radius))z+=dz};
    if(Math.abs(dx)>=Math.abs(dz)){moveX();moveZ()}else{moveZ();moveX()}
    radial=radialWallCollision(x,z,groundY,radius);
    x+=radial.pushX;z+=radial.pushZ;
    return bounded(x,z);
  }
  function resetAlienSteering(){alienSteeringInitialized=false}
  return {collisionMeshes,collisionMeshSet,staticWalkableMeshes,groundMeshSet,collisionRadius,
    registerCollisionModel,unregisterCollisionModel,registerGroundModel,unregisterGroundModel,
    registerGroundHeightProvider,radialWallCollision,findWalkableGround,walkableHeight,
    alienGroundHeight,hasSolidCollision,steerAlien,moveWithSolidCollisions,resetAlienSteering,
    setPlayableBounds,clampPlayablePosition};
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
export const BLIP_MEMORY_ZONES={
  'graff-shop':'Graff Shop',flats:'Flats',underpass:'Underpass','cut-through':'Cut-Through',
  skatepark:'Skatepark',bossman:"Bossman's 24/7 Counter",chippy:'Late-Night Chippy',
  'bus-stop':'Bus Stop','central-oval':'Central Oval'
};
const musicMoods=['curious','cozy','inspired','playful','overwhelmed','nostalgic'];
const episodeTypes=['rare-coin','cosmic-can','graffiti-rank','comfy-company','ship-beacon','graffiti-piece'];
const artStyles=['bubble','blockbuster','wildstyle'];
const artMotifs=['ufo','cats','boombox','skate','cosmic'];
const artWords=['ORBIT','STRAY','BLIP','VOID','NEBULA','MEOW','COSMIC','DRIFT'];
const artPalettes={
  cosmic:['#52d9b8','#a88bff','#75cfff','#c8ffb5'],
  cozy:['#ffbd70','#f47f72','#ffe1a0','#a95b80'],
  joy:['#b5ff56','#fc77b6','#75cfff','#ffdb72'],
  steady:['#75cfff','#a8ffcb','#7668d8','#fff4af']
};
const emptyArtCounts=keys=>Object.fromEntries(keys.map(key=>[key,0]));
function emptyArtMemory(){
  return {favoriteMotif:null,favoritePalette:null,totalMurals:0,signatureStyle:null,
    motifCounts:emptyArtCounts(artMotifs),paletteCounts:emptyArtCounts(Object.keys(artPalettes)),
    styleCounts:emptyArtCounts(artStyles)};
}
function validArtConcept(concept){
  return concept&&typeof concept==='object'&&!Array.isArray(concept)&&
    Object.keys(concept).length===7&&artStyles.includes(concept.style)&&artWords.includes(concept.word)&&
    Array.isArray(concept.palette)&&concept.palette.length>=2&&concept.palette.length<=4&&
    concept.palette.every(color=>typeof color==='string'&&/^#[\da-f]{6}$/i.test(color))&&
    artMotifs.includes(concept.motif)&&Number.isInteger(concept.complexity)&&concept.complexity>=1&&
    concept.complexity<=3&&typeof concept.glowAccent==='boolean'&&
    typeof concept.inspirationNote==='string'&&concept.inspirationNote.length>0&&concept.inspirationNote.length<=160;
}
function validArtCounts(counts,keys){
  return counts&&typeof counts==='object'&&!Array.isArray(counts)&&
    Object.keys(counts).length===keys.length&&keys.every(key=>
      Number.isSafeInteger(counts[key])&&counts[key]>=0&&counts[key]<=1000000);
}
function validArtMemory(memory){
  return memory&&typeof memory==='object'&&!Array.isArray(memory)&&
    Object.keys(memory).length===7&&
    Number.isSafeInteger(memory.totalMurals)&&memory.totalMurals>=0&&memory.totalMurals<=1000000&&
    (memory.favoriteMotif===null||artMotifs.includes(memory.favoriteMotif))&&
    (memory.favoritePalette===null||Object.hasOwn(artPalettes,memory.favoritePalette))&&
    (memory.signatureStyle===null||artStyles.includes(memory.signatureStyle))&&
    validArtCounts(memory.motifCounts,artMotifs)&&
    validArtCounts(memory.paletteCounts,Object.keys(artPalettes))&&
    validArtCounts(memory.styleCounts,artStyles);
}
function favoriteCount(counts){
  return Object.entries(counts).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0];
}
function paletteKeyForConcept(concept){
  const first=concept.palette[0].toLowerCase();
  return Object.entries(artPalettes).find(([,colors])=>colors[0]===first)?.[0]||'steady';
}
export function blipMusicMemoryKey(id){
  if(typeof id!=='string')return '';
  if(id.length<=120)return id;
  let hash=2166136261;
  for(let index=0;index<id.length;index++)hash=Math.imul(hash^id.charCodeAt(index),16777619);
  return `${id.slice(0,100)}-${(hash>>>0).toString(16)}`;
}
function emptySpatialMemory(){
  return Object.fromEntries(Object.keys(BLIP_MEMORY_ZONES).map(id=>[id,{visits:0,fondness:.5,coinsFound:0,totalPenceFound:0}]));
}
function emptySprayMemory(){return {starter:0,budget:0,pro:0,cosmic:0}}
function validBrainPlan(plan){
  if(plan===null)return true;
  if(!plan||!Object.hasOwn(brainPlanSteps,plan.goal)||!Array.isArray(plan.steps)||
    !Number.isInteger(plan.index)||plan.index<0||plan.index>=plan.steps.length)return false;
  const expected=brainPlanSteps[plan.goal];
  return plan.steps.length===expected.length&&plan.steps.every((step,index)=>step===expected[index])&&
    (plan.goal!=='restock'||(plan.targetPence===250||plan.targetPence===450));
}

export function validBlipBrain(value){
  if(!value||![1,2,3].includes(value.version)||!value.traits||!value.drives)return false;
  const validUnit=(record,key)=>Number.isFinite(record[key])&&record[key]>=0&&record[key]<=1;
  if(!brainTraitNames.every(key=>validUnit(value.traits,key))||!brainDriveNames.every(key=>validUnit(value.drives,key)))return false;
  if(!validBrainPlan(value.activeGoalPlan))return false;
  if(value.version===1)return true;
  const spatial=value.spatialMemory,music=value.musicMemory,episodes=value.episodicMemories,
    cooldowns=value.episodeCooldowns,sprays=value.sprayMemory;
  if(!spatial||typeof spatial!=='object'||Array.isArray(spatial)||!music||typeof music!=='object'||Array.isArray(music)||
    !Array.isArray(episodes)||episodes.length>16||!cooldowns||typeof cooldowns!=='object'||Array.isArray(cooldowns)||
    !sprays||typeof sprays!=='object'||Array.isArray(sprays)||
    !['starter','budget','pro','cosmic'].every(tier=>Number.isSafeInteger(sprays[tier])&&sprays[tier]>=0&&sprays[tier]<=1000000)||
    Object.keys(sprays).some(tier=>!['starter','budget','pro','cosmic'].includes(tier)))return false;
  if(!Object.keys(BLIP_MEMORY_ZONES).every(id=>{
    const zone=spatial[id];
    return zone&&Number.isSafeInteger(zone.visits)&&zone.visits>=0&&zone.visits<=1000000&&
      validUnit(zone,'fondness')&&Number.isSafeInteger(zone.coinsFound)&&zone.coinsFound>=0&&zone.coinsFound<=1000000&&
      Number.isSafeInteger(zone.totalPenceFound)&&zone.totalPenceFound>=0&&zone.totalPenceFound<=1000000000;
  })||Object.keys(spatial).some(id=>!Object.hasOwn(BLIP_MEMORY_ZONES,id)))return false;
  if(Object.keys(music).length>32||!Object.entries(music).every(([id,track])=>
    typeof id==='string'&&id.length>0&&id.length<=120&&track&&track.id===id&&typeof track.label==='string'&&track.label.length<=120&&
    Number.isSafeInteger(track.listens)&&track.listens>=0&&track.listens<=1000000&&validUnit(track,'affinity')&&
    (track.lastMood===null||musicMoods.includes(track.lastMood))&&Number.isSafeInteger(track.positiveMoments)&&
    track.positiveMoments>=0&&track.positiveMoments<=1000000))return false;
  if(!episodes.every(entry=>entry&&episodeTypes.includes(entry.type)&&typeof entry.text==='string'&&entry.text.length>0&&
    entry.text.length<=240&&Number.isFinite(entry.at)&&entry.at>=0))return false;
  if(Object.entries(cooldowns).length>16||!Object.entries(cooldowns).every(([type,at])=>
    episodeTypes.includes(type)&&Number.isFinite(at)&&at>=0))return false;
  return value.version<3||(validArtMemory(value.artMemory)&&
    (value.activeArtConcept===null||validArtConcept(value.activeArtConcept)));
}

export function createBlipBrain(saved=null,random=Math.random){
  if(saved!==null){
    if(!validBlipBrain(saved))throw new TypeError('Invalid Blip brain state');
    const restored=JSON.parse(JSON.stringify(saved));
    if(restored.version===1){
      restored.version=2;restored.spatialMemory=emptySpatialMemory();restored.musicMemory={};
      restored.episodicMemories=[];restored.episodeCooldowns={};restored.sprayMemory=emptySprayMemory();
    }
    if(restored.version===2){
      restored.version=3;restored.artMemory=emptyArtMemory();restored.activeArtConcept=null;
    }
    return restored;
  }
  const traits={};
  for(const key of brainTraitNames){
    const value=random();
    if(!Number.isFinite(value)||value<0||value>=1)throw new TypeError('Invalid brain random value');
    traits[key]=Math.round((.45+value*.1)*1000)/1000;
  }
  return {version:3,traits,drives:{creativeUrge:.5,socialBattery:.5},activeGoalPlan:null,
    spatialMemory:emptySpatialMemory(),musicMemory:{},episodicMemories:[],episodeCooldowns:{},sprayMemory:emptySprayMemory(),
    artMemory:emptyArtMemory(),activeArtConcept:null};
}

export function chooseGraffitiConcept(brain,{rank='Toy',mood='curious',wonder=0,joy=0,calm=50,
  canTier='starter',zoneId=null,favoriteTrackPlaying=false,now=Date.now()}={}){
  const rankName=String(rank).toLowerCase(),rankTier=rankName==='king'?2:rankName==='bomber'?1:0;
  const traits=brain.traits,spatial=brain.spatialMemory,memories=brain.episodicMemories;
  const recent=memories.filter(entry=>entry.at<=now&&now-entry.at<=7*24*60*60*1000);
  const recentCat=recent.some(entry=>entry.type==='comfy-company'&&/\b(binx|chip|cat|cats)\b/i.test(entry.text));
  const recentUfo=recent.some(entry=>entry.type==='ship-beacon'||/\b(ufo|crash site|crater|beacon)\b/i.test(entry.text));
  const skateFondness=spatial.skatepark?.fondness||.5;
  const flatMood=String(mood).toLowerCase();
  const energy=Math.max(0,Math.min(1,joy/100)),curiosity=Math.max(0,Math.min(1,wonder/100));
  const art=brain.artMemory||emptyArtMemory(),muralCount=art.totalMurals||0;
  const signatureBias=art.signatureStyle==='wildstyle'?.08:art.signatureStyle==='blockbuster'?.035:
    art.signatureStyle==='bubble'?-.025:0;
  const boldness=Math.max(0,Math.min(1,traits.boldVsMethodicalPainter*.6+energy*.18+
    curiosity*.14+(['inspired','playful'].includes(flatMood)?.12:flatMood==='cozy'?-.14:0)+
    (calm<35?.08:0)+signatureBias));
  const style=rankTier===2&&boldness>=.78?'wildstyle':
    rankTier>0&&boldness>=.86?'wildstyle':boldness>=.57?'blockbuster':'bubble';
  const scores={
    cats:.2+traits.catBondedVsLone*.65+(recentCat?.5:0)+(zoneId==='flats'?.1:0),
    ufo:.2+curiosity*.65+(recentUfo?.6:0)+(zoneId==='central-oval'?.1:0),
    boombox:.1+(favoriteTrackPlaying?1.3:0),
    skate:.1+skateFondness*.9+(zoneId==='skatepark'?.1:0),
    cosmic:.35+curiosity*.55
  };
  for(const key of artMotifs)if(art.favoriteMotif===key)scores[key]+=.18;
  const motif=recentCat||traits.catBondedVsLone>=.78?'cats':
    recentUfo?'ufo':favoriteTrackPlaying?'boombox':
      curiosity>=.75?(zoneId==='central-oval'?'ufo':'cosmic'):
        skateFondness>=.8?'skate':artMotifs.reduce((best,key)=>scores[key]>scores[best]?key:best,'cosmic');
  const paletteKey=flatMood==='cozy'||flatMood==='overwhelmed'?'cozy':
    Number(joy)>=75||flatMood==='playful'?'joy':Number(wonder)>=65||['inspired','nostalgic'].includes(flatMood)?'cosmic':
      art.favoritePalette||'steady';
  let word;
  if(rankTier===0)word=motif==='cats'?'MEOW':wonder>=65?(muralCount%2?'BLIP':'VOID'):muralCount%2?'VOID':'BLIP';
  else if(rankTier===1)word=motif==='cats'?'MEOW':paletteKey==='cozy'?'STRAY':
    paletteKey==='joy'?'DRIFT':muralCount%2?'DRIFT':'ORBIT';
  else word=motif==='cats'?(muralCount%2?'MEOW':'NEBULA'):paletteKey==='cozy'?'STRAY':
    paletteKey==='joy'?'COSMIC':['NEBULA','COSMIC','ORBIT','DRIFT'][muralCount%4];
  const reason=recentCat&&motif==='cats'?'A recent quiet moment with Binx and Chip':
    recentUfo&&motif==='ufo'?'A ship beacon still hums in memory':
      favoriteTrackPlaying&&motif==='boombox'?'A favourite boombox track is playing nearby':
        motif==='skate'?'The Skatepark has become a favourite place':
          paletteKey==='cozy'?'A warm, gentle mood is guiding this piece':
            motif==='cosmic'?'Wonder is pulling the colours toward the crash site':'A new Orbit Stray tag is taking shape';
  const complexity=rankTier+1;
  return {style,word,palette:artPalettes[paletteKey].slice(),motif,complexity,
    glowAccent:canTier==='cosmic',inspirationNote:reason};
}

export function recordBlipArtCompletion(brain,concept){
  if(!validArtConcept(concept))throw new TypeError('Invalid graffiti art concept');
  const art=brain.artMemory,palette=paletteKeyForConcept(concept);
  art.totalMurals=Math.min(1000000,art.totalMurals+1);
  art.styleCounts[concept.style]=Math.min(1000000,art.styleCounts[concept.style]+1);
  art.motifCounts[concept.motif]=Math.min(1000000,art.motifCounts[concept.motif]+1);
  art.paletteCounts[palette]=Math.min(1000000,art.paletteCounts[palette]+1);
  art.signatureStyle=favoriteCount(art.styleCounts)[0];
  art.favoriteMotif=favoriteCount(art.motifCounts)[0];
  art.favoritePalette=favoriteCount(art.paletteCounts)[0];
  brain.activeArtConcept=null;
  return {palette,totalMurals:art.totalMurals,signatureStyle:art.signatureStyle,favoriteMotif:art.favoriteMotif};
}

export function recordBlipZoneVisit(brain,zoneId,joy,calm){
  const zone=brain.spatialMemory[zoneId];
  if(!zone)return 0;
  zone.visits=Math.min(1000000,zone.visits+1);
  const mood=Math.max(0,Math.min(1,((joy||0)+(calm||0))/200));
  zone.fondness=Math.max(0,Math.min(1,zone.fondness+.002+mood*.009));
  return .08;
}

export function boostBlipZoneFondness(brain,zoneId,amount=.04){
  const zone=brain.spatialMemory[zoneId];
  if(!zone||!Number.isFinite(amount)||amount<=0)return false;
  zone.fondness=Math.max(0,Math.min(1,zone.fondness+amount));
  return true;
}

export function recordBlipCoinFind(brain,zoneId,pence){
  const zone=brain.spatialMemory[zoneId];
  if(!zone||!Number.isSafeInteger(pence)||pence<=0)return 0;
  zone.coinsFound=Math.min(1000000,zone.coinsFound+1);
  zone.totalPenceFound=Math.min(1000000000,zone.totalPenceFound+pence);
  return .18+(pence>=500?.16:pence>=200?.08:0);
}

export function chooseLuckyCoinZone(spatialMemory,random=Math.random){
  const ids=Object.keys(BLIP_MEMORY_ZONES);
  const weights=ids.map(id=>{
    const zone=spatialMemory[id];
    return zone.coinsFound?1+zone.coinsFound*2+zone.totalPenceFound/100:1;
  });
  const total=weights.reduce((sum,value)=>sum+value,0);
  let choice=random()*total;
  for(let index=0;index<ids.length;index++){
    choice-=weights[index];
    if(choice<=0)return ids[index];
  }
  return ids[ids.length-1];
}

export function recordBlipMusicExposure(brain,{id,label,mood='curious',positive=false,boost=0}){
  const key=blipMusicMemoryKey(id);
  if(!key||typeof label!=='string'||!label)return 0;
  if(!brain.musicMemory[key]&&Object.keys(brain.musicMemory).length>=32){
    const leastFavorite=Object.values(brain.musicMemory).sort((a,b)=>a.affinity-b.affinity||a.listens-b.listens)[0];
    if(leastFavorite)delete brain.musicMemory[leastFavorite.id];
  }
  const track=brain.musicMemory[key]||(brain.musicMemory[key]={id:key,label:label.slice(0,120),listens:0,affinity:.5,lastMood:null,positiveMoments:0});
  track.label=label.slice(0,120);track.listens=Math.min(1000000,track.listens+1);
  track.lastMood=musicMoods.includes(mood)?mood:'curious';
  let familiarity=.05;
  if(positive){
    track.positiveMoments=Math.min(1000000,track.positiveMoments+1);
    track.affinity=Math.min(1,track.affinity+.035+Math.max(0,Math.min(.1,Number.isFinite(boost)?boost:0)));
    familiarity+=.12;
  }else track.affinity=Math.max(0,Math.min(1,track.affinity+(track.lastMood==='cozy'?.002:.001)));
  return familiarity;
}

export function recordBlipSprayUse(brain,tier){
  if(!Object.hasOwn(brain.sprayMemory,tier))return false;
  brain.sprayMemory[tier]=Math.min(1000000,brain.sprayMemory[tier]+1);
  return true;
}

export function recordBlipEpisode(brain,type,text,at=Date.now(),cooldownMs=60000){
  if(!episodeTypes.includes(type)||typeof text!=='string'||!text.trim()||text.length>240||
    !Number.isFinite(at)||!Number.isFinite(cooldownMs)||cooldownMs<0)return false;
  if(Object.hasOwn(brain.episodeCooldowns,type)&&at-brain.episodeCooldowns[type]<cooldownMs)return false;
  brain.episodeCooldowns[type]=at;
  brain.episodicMemories.push({type,text:text.trim(),at});
  brain.episodicMemories=brain.episodicMemories.slice(-16);
  return true;
}

export function summarizeBlipLearning(brain,{sprayTier='starter'}={}){
  const spatial=Object.entries(brain.spatialMemory);
  const visited=spatial.filter(([,entry])=>entry.visits>0).sort((a,b)=>
    (b[1].fondness+b[1].visits*.01)-(a[1].fondness+a[1].visits*.01))[0];
  const lucky=spatial.filter(([,entry])=>entry.coinsFound>0).sort((a,b)=>
    (b[1].totalPenceFound+Math.max(0,b[1].coinsFound-1)*25)/b[1].coinsFound-
    (a[1].totalPenceFound+Math.max(0,a[1].coinsFound-1)*25)/a[1].coinsFound)[0];
  const favorite=Object.values(brain.musicMemory).filter(track=>track.listens>0).sort((a,b)=>
    b.affinity-a.affinity||b.listens-a.listens)[0];
  const preferredTier=Object.entries(brain.sprayMemory).sort((a,b)=>b[1]-a[1])[0];
  const tier=preferredTier?.[1]?preferredTier[0]:sprayTier;
  const tierNames={starter:'Starter Can',budget:'Budget Matte Can',pro:'Pro Bomber Can',cosmic:'Cosmic Glow Can'};
  const art=brain.artMemory||emptyArtMemory();
  const styleNames={bubble:'Bubble',blockbuster:'Blockbuster',wildstyle:'Wildstyle'};
  const motifNames={ufo:'Crashed UFO',cats:'Binx & Chip',boombox:'Boombox',skate:'Skateboard',cosmic:'Cosmic glyphs'};
  const signature=art.signatureStyle?styleNames[art.signatureStyle]:'Still experimenting';
  const favoriteMotif=art.favoriteMotif?motifNames[art.favoriteMotif]:'Still discovering motifs';
  return {
    opinions:[
      `Favorite hangout: ${visited?BLIP_MEMORY_ZONES[visited[0]]:'Still exploring'}`,
      `Luckiest coin spot: ${lucky?`${BLIP_MEMORY_ZONES[lucky[0]]} · ${lucky[1].coinsFound} found`:'No lucky spot yet'}`,
      `Favorite tune: ${favorite?`${favorite.label} · ${Math.round(favorite.affinity*100)}% fondness`:'Still listening'}`,
      `Favorite spray: ${tierNames[tier]||tierNames.starter}`,
      `Signature style: ${signature}`,
      `Favorite art motif: ${favoriteMotif}`
    ],
    art:[
      `Signature style: ${signature}`,
      `Favorite motif: ${favoriteMotif}`,
      `Murals completed: ${art.totalMurals}`
    ],
    memories:brain.episodicMemories.slice().reverse().map(entry=>({
      text:entry.text,time:new Date(entry.at).toLocaleString()
    }))
  };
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
