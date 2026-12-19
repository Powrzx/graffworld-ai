export function createFollowCamera({THREE,camera,controls,findWalkableGround}){
  const pivot=new THREE.Vector3(),target=new THREE.Vector3(),offset=new THREE.Vector3(),goal=new THREE.Vector3();
  let followYaw=0,followPitch=.3,followDistance=5,desiredDistance=5,activeTarget=null;
  const minPitch=.08,maxPitch=1.35;

  function characterTarget(){
    activeTarget.actor.getWorldPosition(target);
    target.y+=activeTarget.height;
    return target;
  }
  function setTarget(nextTarget){
    activeTarget=nextTarget;
    desiredDistance=nextTarget.distance;
  }
  function start(nextTarget){
    setTarget(nextTarget);
    pivot.copy(characterTarget());
    offset.subVectors(camera.position,pivot);
    followDistance=offset.length();
    if(followDistance<.001){
      camera.getWorldDirection(offset).negate();
      followDistance=3.5;
    }
    followYaw=Math.atan2(offset.x,offset.z);
    followPitch=THREE.MathUtils.clamp(Math.atan2(offset.y,Math.hypot(offset.x,offset.z)),minPitch,maxPitch);
    controls.target.copy(pivot);
  }
  function look(dx,dy){
    followYaw-=dx*.003;
    followPitch=THREE.MathUtils.clamp(followPitch+dy*.003,minPitch,maxPitch);
  }
  function zoom(delta){
    desiredDistance=THREE.MathUtils.clamp(desiredDistance*Math.exp(delta*.001),1.5,18);
  }
  function update(dt){
    const blend=1-Math.exp(-6*dt);
    pivot.lerp(characterTarget(),blend);
    followDistance=THREE.MathUtils.lerp(followDistance,desiredDistance,blend);
    const horizontal=Math.cos(followPitch)*followDistance;
    goal.set(pivot.x+Math.sin(followYaw)*horizontal,pivot.y+Math.sin(followPitch)*followDistance,
      pivot.z+Math.cos(followYaw)*horizontal);
    const ground=findWalkableGround(goal.x,goal.z,goal.y);
    if(ground!==null)goal.y=Math.max(goal.y,ground+.2);
    camera.position.lerp(goal,blend);
    const currentGround=findWalkableGround(camera.position.x,camera.position.z,camera.position.y);
    if(currentGround!==null)camera.position.y=Math.max(camera.position.y,currentGround+.2);
    controls.target.copy(pivot);
    camera.lookAt(pivot);
  }
  return{start,setTarget,look,zoom,update};
}
