import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const start=source.indexOf('    function orientBillboardDisplay(');
const end=source.indexOf('    function prepareBillboardScreen(',start);
const pixelStart=source.indexOf('    function graffitiPixel(');
const pixelEnd=source.indexOf('    function selectedPaintRgb(',pixelStart);
assert.ok(start>=0&&end>start&&pixelStart>=0&&pixelEnd>pixelStart);
const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
const context={THREE};
runInNewContext(`const graffitiWidth=2048,graffitiHeight=512;
  const graffitiSurfaces={billboard:{canvas:{width:graffitiWidth,height:graffitiHeight}}};
  ${source.slice(start,end)}
  ${source.slice(pixelStart,pixelEnd)}
  globalThis.orient=orientBillboardDisplay;globalThis.pixel=graffitiPixel;`,context);

test('billboard UVs and spray hits face outward and stay upright on both sides',()=>{
  for(const direction of [1,-1]){
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(8,4),new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
    mesh.rotation.y=direction===1?0:Math.PI;
    mesh.position.set(7,3,-4);mesh.updateMatrixWorld(true);
    const outward=new THREE.Vector3(0,0,direction);
    context.orient(mesh,new Set([0]),outward);
    const right=new THREE.Vector3(direction,0,0);
    for(const [u,v] of [[.25,.25],[.75,.25],[.25,.75],[.75,.75]]){
      const point=mesh.position.clone().addScaledVector(right,(u-.5)*8);
      point.y+=(v-.5)*4;
      const ray=new THREE.Raycaster(point.clone().addScaledVector(outward,5),outward.clone().negate());
      const hit=ray.intersectObject(mesh)[0];
      assert.ok(hit);
      assert.ok(Math.abs(hit.uv.x-u)<1e-6);
      assert.ok(Math.abs(hit.uv.y-v)<1e-6);
      const pixel=context.pixel('billboard',hit.uv);
      assert.ok(Math.abs(pixel.x-u*2048)<1e-3);
      assert.ok(Math.abs(pixel.y-(1-v)*512)<1e-3);
    }
  }
});

test('mapping a billboard face preserves UVs on other material groups',()=>{
  const geometry=new THREE.BoxGeometry(8,4,1);
  const original=geometry.toNonIndexed();
  const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial());
  mesh.updateMatrixWorld(true);
  context.orient(mesh,new Set([4]),new THREE.Vector3(0,0,1));
  const untouched=mesh.geometry.groups.find(group=>group.materialIndex===0);
  for(let i=untouched.start;i<untouched.start+untouched.count;i++){
    assert.equal(mesh.geometry.attributes.uv.getX(i),original.attributes.uv.getX(i));
    assert.equal(mesh.geometry.attributes.uv.getY(i),original.attributes.uv.getY(i));
  }
});
