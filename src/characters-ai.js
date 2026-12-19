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
