export const WEATHER_MODES=['clear','drizzle','rain','snow'];
const WEATHER_MODE_SET=new Set(WEATHER_MODES);
const WEATHER_MINUTES=60*1000;
const WEATHER_BLEND_KEYS=['clear','drizzle','rain','snow'];

export function dayNightLightingBlend(nightBlend){
  if(!Number.isFinite(nightBlend))throw new TypeError('Night lighting blend must be finite');
  const progress=Math.max(0,Math.min(1,nightBlend/.42));
  return progress*progress*(3-2*progress);
}

export function classifyWalkSurface({zoneId=null,weatherMode='clear',snowActive=false,
  insideUnderpass=false}={}){
  if((zoneId!==null&&typeof zoneId!=='string')||!WEATHER_MODE_SET.has(weatherMode)||
    typeof snowActive!=='boolean'||typeof insideUnderpass!=='boolean'){
    throw new TypeError('Walk surface inputs are invalid');
  }
  if(insideUnderpass)return 'concrete';
  if(weatherMode==='snow'&&snowActive)return 'snow';
  if(zoneId==='community-garden'||zoneId==='shedplot'||zoneId==='estate-pond')return 'grass';
  if(zoneId==='ufo')return 'gravel';
  if(weatherMode==='rain')return 'puddle';
  return 'concrete';
}

export function seasonalWeatherWeights(month=new Date().getMonth()){
  if(!Number.isInteger(month)||month<0||month>11)throw new RangeError('Calendar month must be in [0, 11]');
  return month===11||month===0
    ?{snow:.42,clear:.38,drizzle:.14,rain:.06}
    :{clear:.4,drizzle:.3,rain:.2,snow:.1};
}

export function chooseNaturalWeather(random=Math.random,month=new Date().getMonth()){
  if(typeof random!=='function')throw new TypeError('Weather random source must be a function');
  const roll=Number(random());
  if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Weather random value must be in [0, 1)');
  const weights=seasonalWeatherWeights(month);
  let remaining=roll;
  for(const [mode,weight] of Object.entries(weights)){
    if(remaining<weight)return mode;
    remaining-=weight;
  }
  return 'snow';
}

export function weatherFrontDurationMs(random=Math.random){
  const roll=Number(random());
  if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Weather random value must be in [0, 1)');
  return 12*WEATHER_MINUTES+Math.floor(roll*10*WEATHER_MINUTES);
}

export function manualWeatherHoldMs(random=Math.random){
  const roll=Number(random());
  if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Weather random value must be in [0, 1)');
  return 15*WEATHER_MINUTES+Math.floor(roll*5*WEATHER_MINUTES);
}

export function weatherTransitionDurationMs(random=Math.random){
  const roll=Number(random());
  if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Weather random value must be in [0, 1)');
  return 25000+Math.floor(roll*10000);
}

function oneHotWeather(mode){
  return Object.fromEntries(WEATHER_BLEND_KEYS.map(key=>[key,key===mode?1:0]));
}

export function validWeatherState(state){
  if(!state||typeof state!=='object'||Array.isArray(state)||
    Object.keys(state).sort().join(',')!=='fromMix,manualUntil,mode,nextFrontAt,transitionDurationMs,transitionStartedAt,version'||
    state.version!==1||!WEATHER_MODE_SET.has(state.mode)||
    !Number.isFinite(state.transitionStartedAt)||state.transitionStartedAt<0||
    !Number.isFinite(state.transitionDurationMs)||state.transitionDurationMs<0||state.transitionDurationMs>35000||
    !Number.isFinite(state.nextFrontAt)||state.nextFrontAt<0||
    !Number.isFinite(state.manualUntil)||state.manualUntil<0||
    !state.fromMix||typeof state.fromMix!=='object'||Array.isArray(state.fromMix)||
    Object.keys(state.fromMix).sort().join(',')!==WEATHER_BLEND_KEYS.slice().sort().join(','))return false;
  const values=WEATHER_BLEND_KEYS.map(key=>state.fromMix[key]);
  return values.every(value=>Number.isFinite(value)&&value>=0&&value<=1)&&
    Math.abs(values.reduce((sum,value)=>sum+value,0)-1)<.001;
}

export function createDynamicWeatherController({now=()=>Date.now(),random=Math.random,
  month=()=>new Date().getMonth(),initialState=null,onStateChange=()=>{}}={}){
  if(typeof now!=='function'||typeof random!=='function'||typeof month!=='function'||
    typeof onStateChange!=='function')throw new TypeError('Weather controller dependencies are invalid');
  const initialTime=Number(now());
  if(!Number.isFinite(initialTime)||initialTime<0)throw new RangeError('Weather clock must be non-negative');
  let state;
  if(validWeatherState(initialState)){
    state={...initialState,fromMix:{...initialState.fromMix}};
  }else{
    const mode=chooseNaturalWeather(random,month());
    state={version:1,mode,fromMix:oneHotWeather(mode),transitionStartedAt:initialTime,
      transitionDurationMs:0,nextFrontAt:initialTime+weatherFrontDurationMs(random),manualUntil:0};
  }
  function snapshot(at=Number(now())){
    if(!Number.isFinite(at)||at<0)throw new RangeError('Weather time must be non-negative');
    const raw=state.transitionDurationMs===0?1:
      Math.max(0,Math.min(1,(at-state.transitionStartedAt)/state.transitionDurationMs));
    const progress=raw*raw*(3-2*raw),target=oneHotWeather(state.mode);
    const mix=Object.fromEntries(WEATHER_BLEND_KEYS.map(key=>
      [key,state.fromMix[key]+(target[key]-state.fromMix[key])*progress]));
    const calendarMonth=month();
    return {mode:state.mode,mix,progress,manualUntil:state.manualUntil,nextFrontAt:state.nextFrontAt,
      winterSeason:calendarMonth===11||calendarMonth===0};
  }
  function transition(mode,at,manualUntil,reason,transitionMs=weatherTransitionDurationMs(random)){
    if(!WEATHER_MODE_SET.has(mode))throw new RangeError(`Unknown weather mode: ${mode}`);
    const previous={...state,fromMix:{...state.fromMix}};
    const fromMix=snapshot(at).mix,transitionDurationMs=transitionMs;
    const holdUntil=manualUntil||0;
    state={version:1,mode,fromMix,transitionStartedAt:at,transitionDurationMs,
      nextFrontAt:holdUntil||at+weatherFrontDurationMs(random),manualUntil:holdUntil};
    onStateChange({...state,fromMix:{...state.fromMix}},previous,reason);
    return snapshot(at);
  }
  function setManualPreset(mode,at=Number(now())){
    if(!WEATHER_MODE_SET.has(mode))throw new RangeError(`Unknown weather mode: ${mode}`);
    if(!Number.isFinite(at)||at<0)throw new RangeError('Weather time must be non-negative');
    const duration=weatherTransitionDurationMs(random),holdUntil=at+duration+manualWeatherHoldMs(random);
    return transition(mode,at,holdUntil,'manual',duration);
  }
  function update(at=Number(now()),authoritative=true){
    if(!Number.isFinite(at)||at<0)throw new RangeError('Weather time must be non-negative');
    if(authoritative){
      if(state.manualUntil>0&&at>=state.manualUntil){
        const mode=chooseNaturalWeather(random,month());
        transition(mode,at,0,'resume');
      }else if(state.manualUntil===0&&at>=state.nextFrontAt){
        const mode=chooseNaturalWeather(random,month());
        transition(mode,at,0,'front');
      }
    }
    return snapshot(at);
  }
  function applySyncedState(next){
    if(!validWeatherState(next))throw new TypeError('Invalid synchronized weather state');
    state={...next,fromMix:{...next.fromMix}};
    return snapshot(Number(now()));
  }
  return {update,setManualPreset,applySyncedState,getState:()=>({...state,fromMix:{...state.fromMix}}),snapshot};
}

export function createPrecipitation({THREE,world,camera,rainColor,shelterRoofBounds,findSceneObject,
  getWeatherMode,getRainIntensity,getSnowIntensity=()=>getWeatherMode()==='snow'?1:0,additionalShelters=[]}){
  const rainCount=3600,rainFieldSize=110,rainPositions=new Float32Array(rainCount*3);
  const rainLandingHeights=new Float32Array(rainCount),rainMoundHits=new Uint8Array(rainCount);
  const rainLandingChecks=new Float32Array(rainCount*2);
  const rainGeometry=new THREE.BufferGeometry();rainGeometry.setAttribute('position',new THREE.BufferAttribute(rainPositions,3));
  rainGeometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const rainMaterial=new THREE.PointsMaterial({color:rainColor,size:.045,transparent:true,opacity:.45,depthWrite:false});
  const rain=new THREE.Points(rainGeometry,rainMaterial);rain.visible=false;rain.frustumCulled=false;world.add(rain);
  const rainStreakPositions=new Float32Array(rainCount*6),rainStreakGeometry=new THREE.BufferGeometry();
  rainStreakGeometry.setAttribute('position',new THREE.BufferAttribute(rainStreakPositions,3));
  rainStreakGeometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const rainStreakMaterial=new THREE.LineBasicMaterial({color:rainColor,transparent:true,opacity:.55,depthWrite:false});
  const rainStreaks=new THREE.LineSegments(rainStreakGeometry,rainStreakMaterial);
  rainStreaks.visible=false;rainStreaks.frustumCulled=false;world.add(rainStreaks);
  const rainMoundBounds=new THREE.Box3(),rainMoundMeshes=[],rainRaycaster=new THREE.Raycaster();
  const rainRayOrigin=new THREE.Vector3(),rainRayDown=new THREE.Vector3(0,-1,0),rainRayHits=[];
  const rainSplashLimit=120,rainSplashPositions=new Float32Array(rainSplashLimit*3);
  const rainSplashVelocities=new Float32Array(rainSplashLimit*3),rainSplashLifetimes=new Float32Array(rainSplashLimit);
  const rainSplashGeometry=new THREE.BufferGeometry();
  rainSplashGeometry.setAttribute('position',new THREE.BufferAttribute(rainSplashPositions,3).setUsage(THREE.DynamicDrawUsage));
  rainSplashGeometry.setDrawRange(0,0);
  const rainSplashes=new THREE.Points(rainSplashGeometry,new THREE.PointsMaterial({
    color:rainColor,size:.055,transparent:true,opacity:.55,depthWrite:false
  }));
  rainSplashes.visible=false;rainSplashes.frustumCulled=false;world.add(rainSplashes);
  let rainSplashCount=0,activeRainCount=0;
  const snowColor=new THREE.Color('#f0f8ff'),baseRainColor=new THREE.Color(rainColor);
  let environmentReady=false;
  function additionalShelterAt(x,z){
    return additionalShelters.find(shelter=>shelter?.bounds&&shelter.roofY>=0&&
      x>=shelter.bounds.min.x&&x<=shelter.bounds.max.x&&z>=shelter.bounds.min.z&&z<=shelter.bounds.max.z)||null;
  }
  function configureRainShelter(model){
    rainMoundBounds.makeEmpty();rainMoundMeshes.length=0;
    for(const name of ['Grass cap | flat over tunnel roof','Grass bank | left slope','Grass bank | right slope']){
      const object=findSceneObject(model,name);
      if(!object)continue;
      object.traverse(mesh=>{if(mesh.isMesh)rainMoundMeshes.push(mesh)});
      rainMoundBounds.expandByObject(object);
    }
    if(shelterRoofBounds.isEmpty())console.warn('Rain shelter roof not found in the underpass model.');
    if(!rainMoundMeshes.length)console.warn('Rain mound meshes not found in the underpass model.');
  }
  function isUnderSnowShelter(position){
    const underTunnel=!shelterRoofBounds.isEmpty()&&position.x>=shelterRoofBounds.min.x&&position.x<=shelterRoofBounds.max.x&&
      position.z>=shelterRoofBounds.min.z&&position.z<=shelterRoofBounds.max.z&&position.y<shelterRoofBounds.min.y;
    const shelter=additionalShelterAt(position.x,position.z);
    return underTunnel||Boolean(shelter&&position.y<shelter.roofY);
  }
  function updateRainLanding(index){
    const j=index*3,x=rainPositions[j],z=rainPositions[j+2];
    let height=0,mound=false;
    if(!rainMoundBounds.isEmpty()&&x>=rainMoundBounds.min.x&&x<=rainMoundBounds.max.x&&
      z>=rainMoundBounds.min.z&&z<=rainMoundBounds.max.z){
      rainRayOrigin.set(x,rainMoundBounds.max.y+1,z);
      rainRaycaster.set(rainRayOrigin,rainRayDown);rainRaycaster.near=0;rainRaycaster.far=rainMoundBounds.max.y-rainMoundBounds.min.y+2;
      rainRayHits.length=0;rainRaycaster.intersectObjects(rainMoundMeshes,false,rainRayHits);
      if(rainRayHits.length){height=Math.max(height,rainRayHits[0].point.y+.02);mound=true}
    }
    if(!shelterRoofBounds.isEmpty()&&x>=shelterRoofBounds.min.x&&x<=shelterRoofBounds.max.x&&
      z>=shelterRoofBounds.min.z&&z<=shelterRoofBounds.max.z){
      height=Math.max(height,shelterRoofBounds.max.y+.02);mound=true;
    }
    const shelter=additionalShelterAt(x,z);
    if(shelter){height=Math.max(height,shelter.roofY+.02);mound=true}
    rainLandingHeights[index]=height;rainMoundHits[index]=mound?1:0;
    rainLandingChecks[index*2]=x;rainLandingChecks[index*2+1]=z;
  }
  function initializeRainParticles(){
    const bottom=0,top=32;
    for(let i=0;i<activeRainCount;i++){
      const j=i*3;
      rainPositions[j]=camera.position.x+(Math.random()-.5)*rainFieldSize;
      rainPositions[j+2]=camera.position.z+(Math.random()-.5)*rainFieldSize;
      updateRainLanding(i);
      const base=Math.max(bottom,rainLandingHeights[i]+.02);
      rainPositions[j+1]=base+Math.random()*Math.max(.01,top-base);
    }
    rainGeometry.attributes.position.needsUpdate=true;
  }
  function initializeRainRange(start,end){
    const bottom=0,top=32;
    for(let i=start;i<end;i++){
      const j=i*3;
      rainPositions[j]=camera.position.x+(Math.random()-.5)*rainFieldSize;
      rainPositions[j+2]=camera.position.z+(Math.random()-.5)*rainFieldSize;
      updateRainLanding(i);
      const base=Math.max(bottom,rainLandingHeights[i]+.02);
      rainPositions[j+1]=base+Math.random()*Math.max(.01,top-base);
    }
  }
  function splashOnMound(x,y,z){
    for(let i=0;i<3&&rainSplashCount<rainSplashLimit;i++){
      const index=rainSplashCount++,j=index*3,angle=Math.random()*Math.PI*2,speed=.18+Math.random()*.32;
      rainSplashPositions[j]=x;rainSplashPositions[j+1]=y;rainSplashPositions[j+2]=z;
      rainSplashVelocities[j]=Math.cos(angle)*speed;rainSplashVelocities[j+1]=.55+Math.random()*.3;
      rainSplashVelocities[j+2]=Math.sin(angle)*speed;rainSplashLifetimes[index]=.16+Math.random()*.08;
    }
  }
  function settleSnowOnMound(x,y,z){
    if(rainSplashCount>=rainSplashLimit)return;
    const index=rainSplashCount++,j=index*3;
    rainSplashPositions[j]=x;rainSplashPositions[j+1]=y;rainSplashPositions[j+2]=z;
    rainSplashVelocities[j]=0;rainSplashVelocities[j+1]=0;rainSplashVelocities[j+2]=0;
    rainSplashLifetimes[index]=1.4+Math.random();
  }
  function updateRainParticles(dt,time){
    const half=rainFieldSize/2,minX=camera.position.x-half,minZ=camera.position.z-half;
    const bottom=0,top=32;
    const rainIntensity=Math.max(0,Math.min(1,getRainIntensity()));
    const snowIntensity=Math.max(0,Math.min(1,getSnowIntensity()));
    const desiredCount=Math.round(rainCount*Math.max(rainIntensity,snowIntensity));
    if(desiredCount>activeRainCount){
      initializeRainRange(activeRainCount,desiredCount);
      activeRainCount=desiredCount;
    }else if(desiredCount<activeRainCount)activeRainCount=desiredCount;
    rainGeometry.setDrawRange(0,activeRainCount);
    rain.visible=environmentReady&&activeRainCount>0;
    rainSplashes.visible=environmentReady&&(rainIntensity>.01||snowIntensity>.01);
    rainMaterial.color.copy(baseRainColor).lerp(snowColor,snowIntensity);
    rainMaterial.size=THREE.MathUtils.lerp(.075,.12,snowIntensity);
    rainMaterial.opacity=Math.min(1,rainIntensity*.58+snowIntensity*.78);
    rainSplashes.material.opacity=.55*rainIntensity+.8*snowIntensity;
    rainStreaks.visible=environmentReady&&rainIntensity>.01;
    rainStreakMaterial.color.copy(baseRainColor).lerp(snowColor,snowIntensity*.35);
    rainStreakMaterial.opacity=.64*rainIntensity;
    rainStreakGeometry.setDrawRange(0,activeRainCount*2);
    for(let i=0;i<activeRainCount;i++){
      const j=i*3;
      rainPositions[j]+=(.14+Math.sin(time*.7+i*1.73)*.35)*snowIntensity*dt;
      rainPositions[j+2]+=Math.cos(time*.5+i*2.17)*.2*snowIntensity*dt;
      const x=rainPositions[j],z=rainPositions[j+2];
      const wrappedX=minX+THREE.MathUtils.euclideanModulo(x-minX,rainFieldSize);
      const wrappedZ=minZ+THREE.MathUtils.euclideanModulo(z-minZ,rainFieldSize);
      if(Math.abs(wrappedX-x)>.001||Math.abs(wrappedZ-z)>.001){
        rainPositions[j]=wrappedX;rainPositions[j+2]=wrappedZ;updateRainLanding(i);
        const base=Math.max(bottom,rainLandingHeights[i]+.02);
        rainPositions[j+1]=base+Math.random()*Math.max(.01,top-base);
      }
      const px=rainPositions[j],pz=rainPositions[j+2];
      if(snowIntensity>.05&&rainPositions[j+1]<rainMoundBounds.max.y+1&&
        (rainMoundHits[i]||(!rainMoundBounds.isEmpty()&&px>=rainMoundBounds.min.x&&px<=rainMoundBounds.max.x&&
          pz>=rainMoundBounds.min.z&&pz<=rainMoundBounds.max.z)||additionalShelterAt(px,pz))&&
        Math.hypot(px-rainLandingChecks[i*2],pz-rainLandingChecks[i*2+1])>.12)updateRainLanding(i);
      let landing=rainLandingHeights[i];
      let overRoof=!shelterRoofBounds.isEmpty()&&px>=shelterRoofBounds.min.x&&px<=shelterRoofBounds.max.x&&
        pz>=shelterRoofBounds.min.z&&pz<=shelterRoofBounds.max.z;
      if(snowIntensity>.05&&overRoof)landing=Math.max(landing,shelterRoofBounds.max.y+.02);
      const additionalShelter=additionalShelterAt(px,pz);
      if(additionalShelter){landing=Math.max(landing,additionalShelter.roofY+.02);overRoof=true}
      rainPositions[j+1]-=THREE.MathUtils.lerp(4+rainIntensity*6,1.15,snowIntensity)*dt;
      if(rainPositions[j+1]<=landing){
        if(rainMoundHits[i]||overRoof){
          if(snowIntensity>.5)settleSnowOnMound(px,landing,pz);
          else splashOnMound(px,landing,pz);
        }
        const base=Math.min(top,landing+.02);
        rainPositions[j+1]=base+Math.random()*Math.max(.01,top-base);
      }else if((rainPositions[j+1]<bottom&&!rainMoundHits[i]&&!overRoof)||rainPositions[j+1]>top+4){
        const base=Math.min(top,landing+.02);
        rainPositions[j+1]=base+Math.random()*Math.max(.01,top-base);
      }
      const streakIndex=i*6;
      rainStreakPositions[streakIndex]=rainPositions[j];
      rainStreakPositions[streakIndex+1]=rainPositions[j+1]+.42;
      rainStreakPositions[streakIndex+2]=rainPositions[j+2];
      rainStreakPositions[streakIndex+3]=rainPositions[j]-.04;
      rainStreakPositions[streakIndex+4]=rainPositions[j+1]-.3;
      rainStreakPositions[streakIndex+5]=rainPositions[j+2];
    }
    rainGeometry.attributes.position.needsUpdate=true;
    rainStreakGeometry.attributes.position.needsUpdate=true;
    for(let i=rainSplashCount-1;i>=0;i--){
      const j=i*3;
      rainSplashLifetimes[i]-=dt;
      if(rainSplashLifetimes[i]<=0){
        const last=--rainSplashCount,k=last*3;
        rainSplashLifetimes[i]=rainSplashLifetimes[last];
        for(let axis=0;axis<3;axis++){
          rainSplashPositions[j+axis]=rainSplashPositions[k+axis];
          rainSplashVelocities[j+axis]=rainSplashVelocities[k+axis];
        }
        continue;
      }
      if(snowIntensity<.5){
        rainSplashVelocities[j+1]-=5*dt;
        for(let axis=0;axis<3;axis++)rainSplashPositions[j+axis]+=rainSplashVelocities[j+axis]*dt;
      }
    }
    rainSplashGeometry.setDrawRange(0,rainSplashCount);
    rainSplashGeometry.attributes.position.needsUpdate=true;
  }
  function setPrecipitation(value,intensity,environmentLoaded,snowIntensity=value==='snow'?1:0){
    if(!WEATHER_MODE_SET.has(value)||![intensity,snowIntensity].every(Number.isFinite)){
      throw new TypeError('Precipitation state is invalid');
    }
    environmentReady=environmentLoaded;
    const total=Math.max(0,Math.min(1,Math.max(intensity,snowIntensity)));
    const nextCount=Math.round(rainCount*total);
    if(nextCount>activeRainCount)initializeRainRange(activeRainCount,nextCount);
    activeRainCount=nextCount;rainGeometry.setDrawRange(0,activeRainCount);
    rain.visible=environmentReady&&activeRainCount>0;
    rainSplashes.visible=environmentReady&&(intensity>.01||snowIntensity>.01);
    rainStreaks.visible=environmentReady&&intensity>.01;
    rainMaterial.color.copy(baseRainColor).lerp(snowColor,Math.max(0,Math.min(1,snowIntensity)));
    rainMaterial.size=THREE.MathUtils.lerp(.075,.12,Math.max(0,Math.min(1,snowIntensity)));
    rainMaterial.opacity=Math.min(1,intensity*.58+snowIntensity*.78);
    rainSplashes.material.color.copy(baseRainColor).lerp(snowColor,Math.max(0,Math.min(1,snowIntensity)));
    rainSplashes.material.size=THREE.MathUtils.lerp(.055,.08,snowIntensity);
    rainSplashes.material.opacity=.55*intensity+.8*snowIntensity;
    rainStreakMaterial.color.copy(baseRainColor).lerp(snowColor,Math.max(0,Math.min(1,snowIntensity))*.35);
    rainStreakMaterial.opacity=.64*intensity;
    rainStreakGeometry.setDrawRange(0,activeRainCount*2);
  }
  return {rain,rainStreaks,rainSplashes,configureRainShelter,isUnderSnowShelter,initializeRainParticles,
    updateRainParticles,setPrecipitation};
}

export function createSkySystem({THREE,scene,camera,state,timeModeDescriptions,sceneBrightness,localMinuteOfDay,
  getWinterShopLight,updateClockDisplay,updateClockSyncButton,updateTimeOfDayUI,applyHudTheme,updateTunnelLighting,updateNightGlowMaterials}){
  const winterFogColors=['#c7dce8','#b9afc5','#555d83'].map(color=>new THREE.Color(color));
  const winterAmbientColors=['#d8eaf3','#c8bed5','#858fb9'].map(color=>new THREE.Color(color));
  const winterGroundColors=['#b5cedd','#a9a4bb','#687398'].map(color=>new THREE.Color(color));
  const winterFogColor=new THREE.Color(),winterAmbientColor=new THREE.Color(),winterGroundColor=new THREE.Color();
  const rainSkyTint=new THREE.Color('#68768a'),rainHorizonTint=new THREE.Color('#8895a4');
  const rainFogTint=new THREE.Color('#7b8998'),rainAmbientTint=new THREE.Color('#9aa8b2');
  const rainGroundTint=new THREE.Color('#3b424d'),rainSunTint=new THREE.Color('#b6c1ca');
  const drizzleSkyTint=new THREE.Color('#8a97a8'),drizzleHorizonTint=new THREE.Color('#a8b2bd');
  const crispWinterSky=new THREE.Color('#8099b1'),crispWinterHorizon=new THREE.Color('#c2d1d9');
  const weatherZenith=new THREE.Color(),weatherHorizon=new THREE.Color();
  const winterWarmLight=new THREE.Color('#ffe1ac'),tunnelBlueLight=new THREE.Color('#5ce1ff');
  const makeSkyPalette=(values)=>({
    zenith:new THREE.Color(values.zenith),horizon:new THREE.Color(values.horizon),
    horizonGlow:new THREE.Color(values.horizonGlow),ambient:new THREE.Color(values.ambient),
    ground:new THREE.Color(values.ground),sunColor:new THREE.Color(values.sunColor),
    moonColor:new THREE.Color(values.moonColor),fog:new THREE.Color(values.fog),
    cloud:new THREE.Color(values.cloud),glowStrength:values.glowStrength,
    sunStrength:values.sunStrength,sunIntensity:values.sunIntensity,
    moonIntensity:values.moonIntensity,ambientIntensity:values.ambientIntensity,
    fogDensity:values.fogDensity,starOpacity:values.starOpacity,
    nightGlow:values.nightGlow,cloudOpacity:values.cloudOpacity,sunElevation:values.sunElevation,
    tunnelLightIntensity:values.tunnelLightIntensity
  });
  const skyPalettes={
    day:makeSkyPalette({
      zenith:'#8FAEC9',horizon:'#BBC9CF',horizonGlow:'#D2D1C9',ambient:'#C6D9E5',
      ground:'#535B60',sunColor:'#FFF5E4',moonColor:'#6B7CFF',fog:'#99B2C3',
      cloud:'#C5CFD2',glowStrength:.04,sunStrength:.025,sunIntensity:.92,
      moonIntensity:0,ambientIntensity:1.08,fogDensity:.0014,starOpacity:0,
      nightGlow:0,cloudOpacity:.19,sunElevation:.62,tunnelLightIntensity:.3
    }),
    dusk:makeSkyPalette({
      zenith:'#2E354B',horizon:'#C87D55',horizonGlow:'#F0A46D',ambient:'#8790AD',
      ground:'#343445',sunColor:'#FFD1A0',moonColor:'#6B7CFF',fog:'#776F83',
      cloud:'#D7A18D',glowStrength:.78,sunStrength:.92,sunIntensity:.48,
      moonIntensity:.08,ambientIntensity:.94,fogDensity:.00225,starOpacity:.12,
      nightGlow:.42,cloudOpacity:.24,sunElevation:.055,tunnelLightIntensity:1.4
    }),
    night:makeSkyPalette({
      zenith:'#121029',horizon:'#2B1E4A',horizonGlow:'#514382',ambient:'#3D3270',
      ground:'#24203A',sunColor:'#FFF0D8',moonColor:'#6B7CFF',fog:'#332B55',
      cloud:'#5A557D',glowStrength:.12,sunStrength:0,sunIntensity:.015,
      moonIntensity:.88,ambientIntensity:1,fogDensity:.002,starOpacity:1,
      nightGlow:1,cloudOpacity:.16,sunElevation:-.08,tunnelLightIntensity:2.2
    }),
    dawn:makeSkyPalette({
      zenith:'#687B9B',horizon:'#D0A18B',horizonGlow:'#E9B18F',ambient:'#AAB7CA',
      ground:'#49525C',sunColor:'#FFE1B7',moonColor:'#6B7CFF',fog:'#899AA9',
      cloud:'#C4AEB0',glowStrength:.5,sunStrength:.42,sunIntensity:.42,
      moonIntensity:.06,ambientIntensity:1,fogDensity:.00175,starOpacity:.18,
      nightGlow:.2,cloudOpacity:.2,sunElevation:.075,tunnelLightIntensity:.8
    })
  };
  const skyColorKeys=['zenith','horizon','horizonGlow','ambient','ground','sunColor','moonColor','fog','cloud'];
  const skyScalarKeys=['glowStrength','sunStrength','sunIntensity','moonIntensity','ambientIntensity','fogDensity','starOpacity','nightGlow','cloudOpacity','sunElevation','tunnelLightIntensity'];
  const currentSkyPalette=makeSkyPalette({
    zenith:'#2E354B',horizon:'#C87D55',horizonGlow:'#F0A46D',ambient:'#8790AD',
    ground:'#343445',sunColor:'#FFD1A0',moonColor:'#6B7CFF',fog:'#776F83',
    cloud:'#D7A18D',glowStrength:.78,sunStrength:.92,sunIntensity:.48,
    moonIntensity:.08,ambientIntensity:.94,fogDensity:.00225,starOpacity:.12,
    nightGlow:.42,cloudOpacity:.24,sunElevation:.055,tunnelLightIntensity:1.4
  });
  const dayCycle=[
    {minute:0,palette:skyPalettes.night},{minute:270,palette:skyPalettes.dawn},
    {minute:390,palette:skyPalettes.day},{minute:1020,palette:skyPalettes.day},
    {minute:1080,palette:skyPalettes.dusk},{minute:1230,palette:skyPalettes.night},
    {minute:1440,palette:skyPalettes.night}
  ];
  const hemisphereLight=new THREE.HemisphereLight('#8790AD','#343445',.94);scene.add(hemisphereLight);
  const sunLight=new THREE.DirectionalLight('#FFD1A0',.48);sunLight.position.set(-8,4.9,12);sunLight.castShadow=false;scene.add(sunLight);
  const moonLight=new THREE.DirectionalLight('#6B7CFF',.08);moonLight.position.set(8,14,-10);moonLight.castShadow=false;scene.add(moonLight);
  const tunnelInteriorLights=[-10,0,10].map(z=>{
    const light=new THREE.PointLight('#5CE1FF',.3,9,2);
    light.position.set(0,3.45,z);light.castShadow=false;scene.add(light);
    return light;
  });
  const skyUniforms={
    uZenith:{value:currentSkyPalette.zenith.clone()},uHorizon:{value:currentSkyPalette.horizon.clone()},
    uHorizonGlow:{value:currentSkyPalette.horizonGlow.clone()},uGlowStrength:{value:currentSkyPalette.glowStrength},
    uSunColor:{value:currentSkyPalette.sunColor.clone()},uSunDirection:{value:new THREE.Vector3(-.7,.055,.72)},
    uSunStrength:{value:currentSkyPalette.sunStrength},uTime:{value:0}
  };
  const skyRadius=600;
  const skyDome=new THREE.Mesh(new THREE.SphereGeometry(skyRadius,48,32),new THREE.ShaderMaterial({
    uniforms:skyUniforms,
    vertexShader:`varying vec3 vDirection;void main(){vDirection=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`
      varying vec3 vDirection;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uHorizonGlow;
      uniform float uGlowStrength;
      uniform vec3 uSunColor;
      uniform vec3 uSunDirection;
      uniform float uSunStrength;
      uniform float uTime;
      void main(){
        vec3 direction=normalize(vDirection);
        float height=direction.y;
        float gradient=smoothstep(-.08,.72,height);
        vec3 color=mix(uHorizon,uZenith,gradient);
        float horizonDistance=(height-.055)*4.2;
        float horizonBand=exp(-(horizonDistance*horizonDistance));
        color=mix(color,uHorizonGlow,clamp(horizonBand*uGlowStrength,0.0,1.0));
        float sunDot=max(dot(direction,normalize(uSunDirection)),0.0);
        float sunDisk=smoothstep(.99945,.99982,sunDot)*uSunStrength;
        float sunHalo=pow(sunDot,22.0)*uSunStrength*.4;
        color=mix(color,uSunColor,sunDisk);
        color+=uSunColor*sunHalo;
        gl_FragColor=vec4(color,1.0);
      }`,
    side:THREE.BackSide,depthWrite:false,depthTest:false,fog:false,toneMapped:false
  }));
  skyDome.renderOrder=-1000;skyDome.frustumCulled=false;scene.add(skyDome);
  const starRandom=(()=>{let seed=3917;return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}})();
  const starCount=720,starPositions=new Float32Array(starCount*3),starPhases=new Float32Array(starCount);
  for(let i=0;i<starCount;i++){
    const y=-.24+starRandom()*1.2,angle=starRandom()*Math.PI*2,radius=Math.sqrt(1-y*y)*(skyRadius-1),index=i*3;
    starPositions[index]=Math.cos(angle)*radius;starPositions[index+1]=y*(skyRadius-1);starPositions[index+2]=Math.sin(angle)*radius;
    starPhases[i]=starRandom()*Math.PI*2;
  }
  const starGeometry=new THREE.BufferGeometry();
  starGeometry.setAttribute('position',new THREE.BufferAttribute(starPositions,3));
  starGeometry.setAttribute('aPhase',new THREE.BufferAttribute(starPhases,1));
  const starMaterial=new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0},uOpacity:{value:0}},
    vertexShader:`attribute float aPhase;uniform float uTime;varying float vTwinkle;void main(){vTwinkle=.45+.55*(.5+.5*sin(uTime*2.1+aPhase));vec4 mvPosition=modelViewMatrix*vec4(position,1.0);gl_PointSize=1.2+1.5*vTwinkle;gl_Position=projectionMatrix*mvPosition;}`,
    fragmentShader:`uniform float uOpacity;varying float vTwinkle;
      void main(){
        gl_FragColor=vec4(vec3(.72,.78,1.0),vTwinkle*uOpacity);
      }`,
    transparent:true,depthWrite:false,depthTest:true,toneMapped:false
  });
  const stars=new THREE.Points(starGeometry,starMaterial);stars.renderOrder=-999;scene.add(stars);
  const cloudGeometry=new THREE.IcosahedronGeometry(1,0);
  const cloudMaterial=new THREE.MeshBasicMaterial({color:'#D7A18D',transparent:true,opacity:.24,depthWrite:false});
  const cloudLayer=new THREE.Group();scene.add(cloudLayer);
  const cloudGroups=[];
  const cloudSeeds=[[-34,31,-115,.16],[0,35,-128,-.12],[34,31,-115,.14]];
  for(let i=0;i<cloudSeeds.length;i++){
    const [x,y,z,drift]=cloudSeeds[i],group=new THREE.Group();
    group.position.set(x,y,z);group.userData.drift=drift;group.userData.phase=i*1.7;
    for(let puff=0;puff<4;puff++){
      const mesh=new THREE.Mesh(cloudGeometry,cloudMaterial);
      mesh.position.set((puff-1.5)*4.5,(puff%2)*.5,Math.sin(puff*2.1)*1.6);
      mesh.scale.set(5.5+(puff%2)*1.3,1.1+(puff%3)*.25,2.8+(puff%2)*.8);
      group.add(mesh);
    }
    cloudGroups.push(group);cloudLayer.add(group);
  }
  function sampleAutoSkyPalette(){
    const minute=((state.simulationMinutes%1440)+1440)%1440;
    for(let i=0;i<dayCycle.length-1;i++){
      const start=dayCycle[i],end=dayCycle[i+1];
      if(minute<start.minute||minute>end.minute)continue;
      let t=(minute-start.minute)/(end.minute-start.minute);t=t*t*(3-2*t);
      for(const key of skyColorKeys)currentSkyPalette[key].copy(start.palette[key]).lerp(end.palette[key],t);
      for(const key of skyScalarKeys)currentSkyPalette[key]=THREE.MathUtils.lerp(start.palette[key],end.palette[key],t);
      return minute<270||minute>=1230?'RETRO NIGHT':minute<390?'DAWN':minute<1080?'DAY':'DUSK';
    }
    return 'DAY';
  }
  function applyTimeOfDay(time,dt=0){
    if(state.syncRealClock)state.simulationMinutes=localMinuteOfDay();
    else if(dt>0)state.simulationMinutes=(state.simulationMinutes+dt*2)%1440;
    let phaseName;
    if(state.timeOfDayMode==='auto'){
      phaseName=sampleAutoSkyPalette();
    }else{
      const preset=skyPalettes[state.timeOfDayMode];
      for(const key of skyColorKeys)currentSkyPalette[key].copy(preset[key]);
      for(const key of skyScalarKeys)currentSkyPalette[key]=preset[key];
      phaseName=timeModeDescriptions[state.timeOfDayMode].toUpperCase();
    }
    state.nightBlend=currentSkyPalette.nightGlow;
    const snowTarget=THREE.MathUtils.clamp(state.weatherSnowIntensity??(state.weatherMode==='snow'?1:0),0,1);
    state.snowBlend=THREE.MathUtils.damp(state.snowBlend,snowTarget,1.3,dt);
    if(Math.abs(state.snowBlend-snowTarget)<.001)state.snowBlend=snowTarget;
    const rainIntensity=THREE.MathUtils.clamp(state.weatherRainIntensity||0,0,1);
    const drizzleIntensity=THREE.MathUtils.clamp(state.weatherDrizzleIntensity||0,0,1);
    const wetIntensity=Math.max(rainIntensity,drizzleIntensity*.55);
    const winterClearBlend=state.weatherWinterSeason ? .22*(1-state.snowBlend) : 0;
    const winterPhase=Math.min(1,state.nightBlend/.42),winterNight=Math.max(0,(state.nightBlend-.42)/.58);
    winterFogColor.copy(winterFogColors[0]).lerp(winterFogColors[1],winterPhase).lerp(winterFogColors[2],winterNight);
    winterAmbientColor.copy(winterAmbientColors[0]).lerp(winterAmbientColors[1],winterPhase).lerp(winterAmbientColors[2],winterNight);
    winterGroundColor.copy(winterGroundColors[0]).lerp(winterGroundColors[1],winterPhase).lerp(winterGroundColors[2],winterNight);
    const zenith=weatherZenith.copy(currentSkyPalette.zenith).lerp(drizzleSkyTint,drizzleIntensity*.3)
      .lerp(rainSkyTint,rainIntensity*.55).lerp(crispWinterSky,winterClearBlend).lerp(winterFogColors[0],state.snowBlend*.2);
    const horizon=weatherHorizon.copy(currentSkyPalette.horizon).lerp(drizzleHorizonTint,drizzleIntensity*.28)
      .lerp(rainHorizonTint,rainIntensity*.4).lerp(crispWinterHorizon,winterClearBlend).lerp(winterFogColors[0],state.snowBlend*.18);
    scene.background.copy(zenith);
    scene.fog.color.copy(currentSkyPalette.fog).lerp(rainFogTint,wetIntensity*.5)
      .lerp(winterFogColor,state.snowBlend);
    scene.fog.density=currentSkyPalette.fogDensity*state.weatherFogFactor;
    hemisphereLight.color.copy(currentSkyPalette.ambient).lerp(rainAmbientTint,wetIntensity*.36)
      .lerp(winterAmbientColor,state.snowBlend);
    hemisphereLight.groundColor.copy(currentSkyPalette.ground).lerp(rainGroundTint,wetIntensity*.3)
      .lerp(winterGroundColor,state.snowBlend);
    hemisphereLight.intensity=(currentSkyPalette.ambientIntensity+state.snowBlend*.18-wetIntensity*.08)*sceneBrightness();
    sunLight.color.copy(currentSkyPalette.sunColor).lerp(rainSunTint,wetIntensity*.3);
    sunLight.intensity=currentSkyPalette.sunIntensity*(1-wetIntensity*.12)*sceneBrightness();
    sunLight.position.set(-8,4+currentSkyPalette.sunElevation*16,12);
    moonLight.color.copy(currentSkyPalette.moonColor);
    moonLight.intensity=currentSkyPalette.moonIntensity*sceneBrightness();
    for(const light of tunnelInteriorLights){
      light.intensity=THREE.MathUtils.damp(light.intensity,currentSkyPalette.tunnelLightIntensity*sceneBrightness(),5,dt);
      light.color.copy(tunnelBlueLight).lerp(winterWarmLight,state.snowBlend*.28);
    }
    const winterShopLight=getWinterShopLight();
    winterShopLight.intensity=state.snowBlend*.9;
    winterShopLight.visible=state.snowBlend>0;
    skyUniforms.uZenith.value.copy(zenith);
    skyUniforms.uHorizon.value.copy(horizon);
    skyUniforms.uHorizonGlow.value.copy(currentSkyPalette.horizonGlow);
    skyUniforms.uGlowStrength.value=currentSkyPalette.glowStrength;
    skyUniforms.uSunColor.value.copy(currentSkyPalette.sunColor);
    skyUniforms.uSunStrength.value=currentSkyPalette.sunStrength;
    skyUniforms.uSunDirection.value.set(-.7,currentSkyPalette.sunElevation,.72).normalize();
    skyUniforms.uTime.value=time;
    starMaterial.uniforms.uTime.value=time;starMaterial.uniforms.uOpacity.value=currentSkyPalette.starOpacity;
    cloudMaterial.color.copy(currentSkyPalette.cloud).lerp(rainSkyTint,wetIntensity*.32);
    cloudMaterial.opacity=Math.min(.48,currentSkyPalette.cloudOpacity+wetIntensity*.12);
    skyDome.position.copy(camera.position);stars.position.copy(camera.position);
    cloudLayer.position.copy(camera.position);cloudLayer.quaternion.copy(camera.quaternion);
    updateClockDisplay();updateClockSyncButton();updateTimeOfDayUI(phaseName);
    applyHudTheme(phaseName);
    updateTunnelLighting();
    updateNightGlowMaterials();
  }
  return {applyTimeOfDay,cloudGroups,winterWarmLight};
}

export function setupOrbitWeather({worldStore,weather,setWeather,log,thoughtBubble,showToast}){
  let realOrbitWeather=false,realWeatherTimer=null;
  async function syncOrbitWeather(){
    if(!realOrbitWeather)return;
    try{
      const url='https://api.open-meteo.com/v1/forecast?latitude=53.34&longitude=-1.47&current=temperature_2m,precipitation,rain,snowfall,weather_code';
      const response=await fetch(url,{mode:'cors'});
      if(!response.ok)throw new Error(`Open-Meteo returned ${response.status}`);
      const data=await response.json(),current=data.current||{};
      const rain=Number(current.rain??current.precipitation??0),code=Number(current.weather_code),temperature=Number(current.temperature_2m);
      if(current.weather_code==null||current.temperature_2m==null||!Number.isFinite(code)||!Number.isFinite(temperature)||!Number.isFinite(rain)){
        throw new Error('Real weather response is missing valid weather or temperature data.');
      }
      const snowfall=Number(current.snowfall??0);
      if(!Number.isFinite(snowfall))throw new Error('Real weather response has invalid snowfall data.');
      const snow=temperature<=0||snowfall>0||(code>=71&&code<=77)||code===85||code===86;
      const value=snow?'snow':rain>.8||[61,63,65,66,67,80,81,82,95,96,99].includes(code)
        ?'rain':rain>.05||[51,53,55,56,57].includes(code)?'drizzle':'clear';
      weather.value=value;setWeather(value);
      log(`Real UK weather — ${value==='snow'?'snow':value==='rain'?'heavy rain':value==='drizzle'?'light drizzle':'clear skies'} outside.`);
      thoughtBubble.textContent=value==='snow'
        ?"Snow has reached the estate. Chip might want a warm corner."
        :value==='rain'
        ?"The sky is pouring. I'll keep to the dry concrete."
        :value==='drizzle'
          ?"A little drizzle has reached the estate."
          :"The sky is clear outside. The estate lights feel extra bright.";
      thoughtBubble.style.display='block';
    }catch(error){
      console.warn('Real UK weather unavailable:',error);
      showToast('REAL WEATHER UNAVAILABLE · USING ESTATE WEATHER');
    }
  }
  function setRealOrbitWeather(enabled){
    realOrbitWeather=enabled;
    try{worldStore.setItem('underpassRealOrbitWeather',String(enabled))}
    catch(error){console.warn('Real weather preference could not be saved:',error)}
    const button=document.querySelector('#realOrbitWeather');
    if(button){button.classList.toggle('active',enabled);button.setAttribute('aria-pressed',String(enabled));button.textContent=enabled?'ON':'OFF'}
    if(realWeatherTimer){clearInterval(realWeatherTimer);realWeatherTimer=null}
    if(enabled){void syncOrbitWeather();realWeatherTimer=setInterval(()=>void syncOrbitWeather(),900000)}
  }
  try{realOrbitWeather=worldStore.getItem('underpassRealOrbitWeather')==='true'}
  catch(error){console.warn('Real weather preference could not be read:',error)}
  document.querySelector('#realOrbitWeather')?.addEventListener('click',()=>{
    setRealOrbitWeather(!realOrbitWeather);
  });
  setRealOrbitWeather(realOrbitWeather);
}
