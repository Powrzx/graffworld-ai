export function createEstatePigeons({THREE,world,homes,findWalkableGround,isOpenGroundSpot,
  onFlutter,onBlipObservation,random=Math.random}){
  const birds=[];
  const grey=new THREE.MeshStandardMaterial({color:'#899196',roughness:.9,flatShading:true});
  const wing=new THREE.MeshStandardMaterial({color:'#626c74',roughness:.88,flatShading:true});
  const neck=new THREE.MeshStandardMaterial({color:'#3d786b',metalness:.45,roughness:.4,flatShading:true});
  const violet=new THREE.MeshStandardMaterial({color:'#705b80',metalness:.4,roughness:.42,flatShading:true});
  const beak=new THREE.MeshStandardMaterial({color:'#35383b',roughness:.8,flatShading:true});
  const feet=new THREE.MeshStandardMaterial({color:'#a65d64',roughness:.9,flatShading:true});
  const bodyGeometry=new THREE.IcosahedronGeometry(1,1),wingGeometry=new THREE.BoxGeometry(1,1,1);
  const legGeometry=new THREE.CylinderGeometry(.012,.012,.07,5);
  const headGeometry=new THREE.IcosahedronGeometry(.068,1),beakGeometry=new THREE.ConeGeometry(.025,.075,4);
  let nextStalkAt=22,nextObservationAt=30,nextCoordinatedStalkCheck=0,stalk=null;

  function part(parent,geometry,material,x,y,z,sx,sy,sz){
    const mesh=new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);parent.add(mesh);return mesh;
  }
  function buildBird(index,home,position){
    const group=new THREE.Group();group.name=`Estate pigeon ${index+1}`;group.position.copy(position);world.add(group);
    const body=part(group,bodyGeometry,grey,0,.15,0,.115,.105,.2);
    part(group,bodyGeometry,wing,0,.13,-.19,.095,.045,.12);
    part(group,bodyGeometry,neck,0,.23,.095,.073,.105,.08);
    part(group,bodyGeometry,violet,0,.215,.12,.068,.065,.065);
    const head=new THREE.Group();head.position.set(0,.27,.11);group.add(head);
    part(head,headGeometry,grey,0,.02,.025,1,1,1);
    const bill=part(head,beakGeometry,beak,0,.015,.11,1,1,1);bill.rotation.x=Math.PI/2;
    for(const x of [-.055,.055])part(group,legGeometry,feet,x,.035,0,1,1,1);
    const wings=[];
    for(const side of [-1,1]){
      const pivot=new THREE.Group();pivot.position.set(side*.09,.18,0);group.add(pivot);
      part(pivot,wingGeometry,wing,side*.055,0,-.015,.13,.035,.25);
      part(pivot,wingGeometry,beak,side*.065,.02,-.04,.105,.008,.035);
      wings.push(pivot);
    }
    return {group,body,head,wings,home,roost:home.roosts[index%home.roosts.length],
      perch:home.perches[index%home.perches.length],state:'ground',nextMove:3+index,groundTarget:null,
      flight:null,restUntil:0,nextPerchScatter:0,phase:index*1.7,stalkedBy:null};
  }
  function groundNear(center,referenceY,seed){
    for(let i=0;i<16;i++){
      const angle=(seed+i*2.399963)+random()*.25,radius=1.5+(i%5)*.6;
      const x=center.x+Math.cos(angle)*radius,z=center.z+Math.sin(angle)*radius;
      const y=findWalkableGround(x,z,referenceY,2,.55);
      if(y!==null&&Math.abs(y-referenceY)<1&&isOpenGroundSpot(x,z,y))return new THREE.Vector3(x,y,z);
    }
    return null;
  }
  function initialize(){
    const placements=[];
    for(let i=0;i<5;i++){
      const home=homes[i<3?0:1];
      const position=groundNear(home.center,home.center.y,i*2.1);
      if(!position)throw new Error(`No clear ground for pigeon near ${home.name}`);
      placements.push({home,position});
    }
    placements.forEach(({home,position},index)=>birds.push(buildBird(index,home,position)));
  }
  function fly(bird,destination,kind,time){
    const start=bird.group.position.clone(),distance=start.distanceTo(destination);
    bird.flight={start,destination:destination.clone(),kind,elapsed:0,
      duration:THREE.MathUtils.clamp(1.1+distance/7,1.4,9),arc:Math.max(.9,Math.abs(destination.y-start.y)*.45),
      turn:random()<.5?-1:1};
    bird.state='flight';bird.groundTarget=null;
    onFlutter(start,time);
  }
  function scatter(bird,time,perch=false){
    const destination=perch?bird.perch:
      groundNear(bird.group.position,bird.group.position.y,bird.phase+time);
    if(destination)fly(bird,destination,perch?'perch':'ground',time);
    else fly(bird,bird.perch,'perch',time);
  }
  function scatterNear(position,time,radius=12){
    if(!position||![position.x,position.y,position.z,time,radius].every(Number.isFinite)||radius<=0){
      throw new TypeError('Pigeon scatter requires a finite point, time, and radius');
    }
    let count=0;
    for(const bird of birds){
      if(Math.hypot(bird.group.position.x-position.x,bird.group.position.z-position.z)>radius)continue;
      scatter(bird,time,true);count++;
    }
    return count;
  }
  function distanceTo(bird,point){
    if(!point||Math.abs(bird.group.position.y-point.y)>1.8)return Infinity;
    return Math.hypot(bird.group.position.x-point.x,bird.group.position.z-point.z);
  }
  function clearGroundPath(start,end){
    const steps=Math.ceil(Math.hypot(end.x-start.x,end.z-start.z)/.5);
    for(let i=1;i<=steps;i++){
      const t=i/steps,x=THREE.MathUtils.lerp(start.x,end.x,t),z=THREE.MathUtils.lerp(start.z,end.z,t);
      const y=findWalkableGround(x,z,start.y,2,.55);
      if(y===null||Math.abs(y-start.y)>.5||!isOpenGroundSpot(x,z,y))return false;
    }
    return true;
  }
  function updateBird(bird,dt,time,night,player,blip,football,cats){
    const p=bird.group.position;
    if(bird.state==='flight'){
      const flight=bird.flight;flight.elapsed=Math.min(flight.duration,flight.elapsed+dt);
      const t=flight.elapsed/flight.duration,arc=Math.sin(Math.PI*t);
      p.lerpVectors(flight.start,flight.destination,t);
      p.y+=arc*flight.arc;
      const swirl=Math.sin(t*Math.PI*2)*arc*.65*flight.turn;
      const dx=flight.destination.x-flight.start.x,dz=flight.destination.z-flight.start.z,length=Math.hypot(dx,dz)||1;
      p.x+=-dz/length*swirl;p.z+=dx/length*swirl;
      if(length>.01)bird.group.rotation.y=Math.atan2(dx,dz);
      const flap=Math.sin(time*22+bird.phase)*1.05;
      bird.wings[0].rotation.z=-flap;bird.wings[1].rotation.z=flap;
      bird.head.rotation.x=0;bird.body.rotation.x=-.12;
      if(t>=1){
        bird.state=flight.kind;bird.flight=null;bird.restUntil=time+(bird.state==='perch'?8:2);
        bird.wings[0].rotation.z=0;bird.wings[1].rotation.z=0;
      }
      return;
    }
    if(night&&bird.state!=='roost'){fly(bird,bird.roost,'roost',time);return}
    if(!night&&bird.state==='roost'){
      const target=groundNear(bird.home.center,bird.home.center.y,bird.phase+time);
      if(target)fly(bird,target,'ground',time);
      return;
    }
    if(bird.state!=='ground'&&time>=bird.nextPerchScatter){
      const cat=cats.find(candidate=>candidate.loaded&&distanceTo(bird,candidate.actor.position)<1.15);
      const threat=distanceTo(bird,player)<1.55?player:distanceTo(bird,blip)<1.3?blip:
        distanceTo(bird,football)<1.25?football:cat?.actor.position;
      if(threat){
        const perches=night?bird.home.roosts:bird.home.perches;
        const destination=perches.reduce((best,point)=>point.distanceToSquared(threat)>best.distanceToSquared(threat)?point:best);
        bird.nextPerchScatter=time+5;fly(bird,destination,night?'roost':'perch',time);return;
      }
    }
    if(bird.state==='ground'){
      const cat=cats.find(candidate=>candidate.loaded&&distanceTo(bird,candidate.actor.position)<1.15);
      if(distanceTo(bird,player)<1.55||distanceTo(bird,blip)<1.3||
        distanceTo(bird,football)<1.25||cat){
        scatter(bird,time,Boolean(cat));return;
      }
      if(!bird.stalkedBy&&time>=bird.nextMove){
        bird.nextMove=time+4+random()*5;
        const target=groundNear(p,p.y,bird.phase+time);
        bird.groundTarget=target&&Math.hypot(target.x-bird.home.center.x,target.z-bird.home.center.z)<7&&
          clearGroundPath(p,target)?target:null;
      }
      if(bird.groundTarget&&!bird.stalkedBy){
        const dx=bird.groundTarget.x-p.x,dz=bird.groundTarget.z-p.z,distance=Math.hypot(dx,dz);
        if(distance<.03)bird.groundTarget=null;
        else{
          const step=Math.min(distance,dt*.22);p.x+=dx/distance*step;p.z+=dz/distance*step;
          p.y=THREE.MathUtils.damp(p.y,bird.groundTarget.y,5,dt);
          bird.group.rotation.y=Math.atan2(dx,dz);
        }
      }
      const peck=Math.pow(Math.max(0,Math.sin(time*5+bird.phase)),5);
      bird.head.rotation.x=.8*peck;bird.head.position.z=.11+.025*Math.sin(time*5+bird.phase);
      bird.body.rotation.x=.06*Math.sin(time*5+bird.phase);
    }else{
      bird.head.rotation.x=.08*Math.sin(time*1.6+bird.phase);
      bird.body.rotation.x=0;
      if(!night&&bird.state==='perch'&&time>=bird.restUntil){
        const target=groundNear(bird.home.center,bird.home.center.y,bird.phase+time);
        if(target)fly(bird,target,'ground',time);
      }
    }
  }
  function update(dt,time,{night,player,blip,football,cats,canStalk,coordinatedCat,blipAvailable,chooseCatTarget,startStalk,finishStalk}){
    for(const bird of birds)updateBird(bird,dt,time,night,player,blip,football,cats);
    if(stalk){
      const {cat,bird}=stalk;
      if(cat.mode!=='pigeon-stalk'){
        bird.stalkedBy=null;stalk=null;
      }else if(!canStalk){
        bird.stalkedBy=null;stalk=null;finishStalk(cat,bird.group.position,false,time);
      }else if(bird.state!=='ground'){
        bird.stalkedBy=null;stalk=null;
        finishStalk(cat,bird.group.position,distanceTo(bird,cat.actor.position)<3,time);
      }else if(time>=stalk.until||!cat.target){
        bird.stalkedBy=null;stalk=null;finishStalk(cat,bird.group.position,false,time);
      }
    }
    if(coordinatedCat&&!night&&canStalk&&!stalk&&time>=nextCoordinatedStalkCheck){
      nextCoordinatedStalkCheck=time+5;
      if(coordinatedCat.loaded&&coordinatedCat.mode==='wander'&&birds.some(bird=>bird.state==='ground'&&
        distanceTo(bird,coordinatedCat.actor.position)>1.5&&distanceTo(bird,coordinatedCat.actor.position)<10)){
        nextStalkAt=Math.min(nextStalkAt,time);
      }
    }
    if(!night&&canStalk&&!stalk&&time>=nextStalkAt){
      nextStalkAt=time+15+random()*12;
      for(const cat of coordinatedCat?[coordinatedCat,...cats.filter(candidate=>candidate!==coordinatedCat)]:cats){
        if(!cat.loaded||cat.mode!=='wander'||cat.shopRun||cat.escortUfo||cat.foodOfferingId||
          cat.isNapping||cat.boxNapState||cat.ledgeVisit)continue;
        const bird=birds.find(candidate=>candidate.state==='ground'&&
          distanceTo(candidate,cat.actor.position)>1.5&&distanceTo(candidate,cat.actor.position)<10);
        if(!bird)continue;
        const target=chooseCatTarget(cat,bird.group.position);
        if(!target)continue;
        bird.stalkedBy=cat;bird.groundTarget=null;
        stalk={cat,bird,until:time+18};startStalk(cat,target);
        if(cat===coordinatedCat)nextCoordinatedStalkCheck=time+60;
        break;
      }
    }
    if(!night&&blipAvailable&&time>=nextObservationAt){
      const bird=birds.find(candidate=>candidate.state==='ground'&&
        distanceTo(candidate,blip)>1.4&&distanceTo(candidate,blip)<3.5);
      if(bird){nextObservationAt=time+90+random()*60;onBlipObservation(bird.group.position,time)}
    }
  }
  return {birds,initialize,update,scatterNear};
}
