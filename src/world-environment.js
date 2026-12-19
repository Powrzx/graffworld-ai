export function createPrecipitation({THREE,world,camera,rainColor,shelterRoofBounds,findSceneObject,getWeatherMode,getRainIntensity}){
  const rainCount=1600,rainFieldSize=60,rainPositions=new Float32Array(rainCount*3);
  const rainLandingHeights=new Float32Array(rainCount),rainMoundHits=new Uint8Array(rainCount);
  const rainLandingChecks=new Float32Array(rainCount*2);
  const rainGeometry=new THREE.BufferGeometry();rainGeometry.setAttribute('position',new THREE.BufferAttribute(rainPositions,3));
  rainGeometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const rainMaterial=new THREE.PointsMaterial({color:rainColor,size:.045,transparent:true,opacity:.45,depthWrite:false});
  const rain=new THREE.Points(rainGeometry,rainMaterial);rain.visible=false;rain.frustumCulled=false;world.add(rain);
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
  let rainSplashCount=0,activeRainCount=rainCount;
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
    return !shelterRoofBounds.isEmpty()&&position.x>=shelterRoofBounds.min.x&&position.x<=shelterRoofBounds.max.x&&
      position.z>=shelterRoofBounds.min.z&&position.z<=shelterRoofBounds.max.z&&position.y<shelterRoofBounds.min.y;
  }
  function updateRainLanding(index){
    const j=index*3,x=rainPositions[j],z=rainPositions[j+2];
    let height=.1,mound=false;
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
    rainLandingHeights[index]=height;rainMoundHits[index]=mound?1:0;
    rainLandingChecks[index*2]=x;rainLandingChecks[index*2+1]=z;
  }
  function initializeRainParticles(){
    const bottom=Math.max(.1,camera.position.y-24),top=Math.max(18,camera.position.y+12);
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
    const bottom=Math.max(.1,camera.position.y-24),top=Math.max(18,camera.position.y+12);
    const snowing=getWeatherMode()==='snow';
    for(let i=0;i<activeRainCount;i++){
      const j=i*3;
      if(snowing){
        rainPositions[j]+=(.14+Math.sin(time*.7+i*1.73)*.35)*dt;
        rainPositions[j+2]+=Math.cos(time*.5+i*2.17)*.2*dt;
      }
      const x=rainPositions[j],z=rainPositions[j+2];
      const wrappedX=minX+THREE.MathUtils.euclideanModulo(x-minX,rainFieldSize);
      const wrappedZ=minZ+THREE.MathUtils.euclideanModulo(z-minZ,rainFieldSize);
      if(Math.abs(wrappedX-x)>.001||Math.abs(wrappedZ-z)>.001){
        rainPositions[j]=wrappedX;rainPositions[j+2]=wrappedZ;updateRainLanding(i);
        const base=Math.max(bottom,rainLandingHeights[i]+.02);
        rainPositions[j+1]=base+Math.random()*Math.max(.01,top-base);
      }
      const px=rainPositions[j],pz=rainPositions[j+2];
      if(snowing&&rainPositions[j+1]<rainMoundBounds.max.y+1&&
        (rainMoundHits[i]||(!rainMoundBounds.isEmpty()&&px>=rainMoundBounds.min.x&&px<=rainMoundBounds.max.x&&
          pz>=rainMoundBounds.min.z&&pz<=rainMoundBounds.max.z))&&
        Math.hypot(px-rainLandingChecks[i*2],pz-rainLandingChecks[i*2+1])>.12)updateRainLanding(i);
      let landing=rainLandingHeights[i];
      const overRoof=!shelterRoofBounds.isEmpty()&&px>=shelterRoofBounds.min.x&&px<=shelterRoofBounds.max.x&&
        pz>=shelterRoofBounds.min.z&&pz<=shelterRoofBounds.max.z;
      if(snowing&&overRoof)landing=Math.max(landing,shelterRoofBounds.max.y+.02);
      rainPositions[j+1]-=(snowing?1.15:4+getRainIntensity()*6)*dt;
      if(rainPositions[j+1]<=landing){
        if(rainMoundHits[i]||overRoof){
          if(snowing)settleSnowOnMound(px,landing,pz);
          else splashOnMound(px,landing,pz);
        }
        rainPositions[j+1]=Math.max(top,landing+1)+Math.random()*4;
      }else if((rainPositions[j+1]<bottom&&!rainMoundHits[i]&&!overRoof)||rainPositions[j+1]>top+4){
        rainPositions[j+1]=Math.max(top,landing+1)+Math.random()*4;
      }
    }
    rainGeometry.attributes.position.needsUpdate=true;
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
      if(!snowing){
        rainSplashVelocities[j+1]-=5*dt;
        for(let axis=0;axis<3;axis++)rainSplashPositions[j+axis]+=rainSplashVelocities[j+axis]*dt;
      }
    }
    rainSplashGeometry.setDrawRange(0,rainSplashCount);
    rainSplashGeometry.attributes.position.needsUpdate=true;
  }
  function setPrecipitation(value,intensity,environmentLoaded){
    activeRainCount=value==='drizzle'?700:value==='snow'?1100:rainCount;rainGeometry.setDrawRange(0,activeRainCount);
    rain.visible=(intensity>0||value==='snow')&&environmentLoaded;rainSplashes.visible=rain.visible;
    rainSplashCount=0;rainSplashGeometry.setDrawRange(0,0);
    if(rain.visible)initializeRainParticles();
    rainMaterial.color.set(value==='snow'?'#f0f8ff':rainColor);
    rainMaterial.size=value==='snow'?.1:.045;
    rainMaterial.opacity=value==='snow'?.8:value==='rain'?.55:.34;
    rainSplashes.material.color.set(value==='snow'?'#f0f8ff':rainColor);
    rainSplashes.material.size=value==='snow'?.08:.055;
  }
  return {rain,rainSplashes,configureRainShelter,isUnderSnowShelter,initializeRainParticles,updateRainParticles,setPrecipitation};
}

export function createSkySystem({THREE,scene,camera,state,timeModeDescriptions,sceneBrightness,localMinuteOfDay,
  getWinterShopLight,updateClockDisplay,updateClockSyncButton,updateTimeOfDayUI,applyHudTheme,setLightMode,updateNightGlowMaterials}){
  const winterFogColors=['#c7dce8','#b9afc5','#555d83'].map(color=>new THREE.Color(color));
  const winterAmbientColors=['#d8eaf3','#c8bed5','#858fb9'].map(color=>new THREE.Color(color));
  const winterGroundColors=['#b5cedd','#a9a4bb','#687398'].map(color=>new THREE.Color(color));
  const winterFogColor=new THREE.Color(),winterAmbientColor=new THREE.Color(),winterGroundColor=new THREE.Color();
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
    const snowTarget=state.weatherMode==='snow'?1:0;
    state.snowBlend=THREE.MathUtils.damp(state.snowBlend,snowTarget,1.3,dt);
    if(Math.abs(state.snowBlend-snowTarget)<.001)state.snowBlend=snowTarget;
    const winterPhase=Math.min(1,state.nightBlend/.42),winterNight=Math.max(0,(state.nightBlend-.42)/.58);
    winterFogColor.copy(winterFogColors[0]).lerp(winterFogColors[1],winterPhase).lerp(winterFogColors[2],winterNight);
    winterAmbientColor.copy(winterAmbientColors[0]).lerp(winterAmbientColors[1],winterPhase).lerp(winterAmbientColors[2],winterNight);
    winterGroundColor.copy(winterGroundColors[0]).lerp(winterGroundColors[1],winterPhase).lerp(winterGroundColors[2],winterNight);
    scene.background.copy(currentSkyPalette.zenith);
    scene.fog.color.copy(currentSkyPalette.fog).lerp(winterFogColor,state.snowBlend);
    scene.fog.density=currentSkyPalette.fogDensity*state.weatherFogFactor;
    hemisphereLight.color.copy(currentSkyPalette.ambient).lerp(winterAmbientColor,state.snowBlend);
    hemisphereLight.groundColor.copy(currentSkyPalette.ground).lerp(winterGroundColor,state.snowBlend);
    hemisphereLight.intensity=(currentSkyPalette.ambientIntensity+state.snowBlend*.18)*sceneBrightness();
    sunLight.color.copy(currentSkyPalette.sunColor);
    sunLight.intensity=currentSkyPalette.sunIntensity*sceneBrightness();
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
    skyUniforms.uZenith.value.copy(currentSkyPalette.zenith);
    skyUniforms.uHorizon.value.copy(currentSkyPalette.horizon);
    skyUniforms.uHorizonGlow.value.copy(currentSkyPalette.horizonGlow);
    skyUniforms.uGlowStrength.value=currentSkyPalette.glowStrength;
    skyUniforms.uSunColor.value.copy(currentSkyPalette.sunColor);
    skyUniforms.uSunStrength.value=currentSkyPalette.sunStrength;
    skyUniforms.uSunDirection.value.set(-.7,currentSkyPalette.sunElevation,.72).normalize();
    skyUniforms.uTime.value=time;
    starMaterial.uniforms.uTime.value=time;starMaterial.uniforms.uOpacity.value=currentSkyPalette.starOpacity;
    cloudMaterial.color.copy(currentSkyPalette.cloud);cloudMaterial.opacity=currentSkyPalette.cloudOpacity;
    skyDome.position.copy(camera.position);stars.position.copy(camera.position);
    cloudLayer.position.copy(camera.position);cloudLayer.quaternion.copy(camera.quaternion);
    updateClockDisplay();updateClockSyncButton();updateTimeOfDayUI(phaseName);
    applyHudTheme(phaseName);
    setLightMode(false);
    updateNightGlowMaterials();
  }
  return {applyTimeOfDay,cloudGroups,winterWarmLight};
}

export function setupSheffieldWeather({worldStore,weather,setWeather,log,thoughtBubble,showToast}){
  let realSheffieldWeather=false,realWeatherTimer=null;
  async function syncSheffieldWeather(){
    if(!realSheffieldWeather)return;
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
      log(`Real Sheffield Weather — ${value==='snow'?'snow':value==='rain'?'heavy rain':value==='drizzle'?'light drizzle':'clear skies'} outside.`);
      thoughtBubble.textContent=value==='snow'
        ?"Snow has reached Sheffield. Chip might want a warm corner."
        :value==='rain'
        ?"The Sheffield sky is pouring. I'll keep to the dry concrete."
        :value==='drizzle'
          ?"A little Sheffield drizzle has reached the estate."
          :"Sheffield is clear outside. The estate lights feel extra bright.";
      thoughtBubble.style.display='block';
    }catch(error){
      console.warn('Real Sheffield weather unavailable:',error);
      showToast('REAL WEATHER UNAVAILABLE · USING ESTATE WEATHER');
    }
  }
  function setRealSheffieldWeather(enabled){
    realSheffieldWeather=enabled;
    try{worldStore.setItem('underpassRealSheffieldWeather',String(enabled))}
    catch(error){console.warn('Real weather preference could not be saved:',error)}
    const button=document.querySelector('#realSheffieldWeather');
    if(button){button.classList.toggle('active',enabled);button.setAttribute('aria-pressed',String(enabled));button.textContent=enabled?'ON':'OFF'}
    if(realWeatherTimer){clearInterval(realWeatherTimer);realWeatherTimer=null}
    if(enabled){void syncSheffieldWeather();realWeatherTimer=setInterval(()=>void syncSheffieldWeather(),900000)}
  }
  try{realSheffieldWeather=worldStore.getItem('underpassRealSheffieldWeather')==='true'}
  catch(error){console.warn('Real weather preference could not be read:',error)}
  document.querySelector('#realSheffieldWeather')?.addEventListener('click',()=>{
    setRealSheffieldWeather(!realSheffieldWeather);
  });
  setRealSheffieldWeather(realSheffieldWeather);
}
