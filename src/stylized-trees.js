import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

export function createStylizedTrees(scene, options = {}) {
  const {
    count = 12,
    areaRadius = 20,
    clearCenterRadius = 6,
    minDistance = 3.5,
    center = { x: 0, y: 0, z: 0 },
    getGroundHeight,
    placements: fixedPlacements
  } = options;

  if (!scene?.isObject3D) throw new TypeError('scene must be a Three.js Object3D');
  if (fixedPlacements !== undefined && (!Array.isArray(fixedPlacements) || !fixedPlacements.length)) {
    throw new TypeError('placements must be a non-empty array');
  }
  const treeCount = fixedPlacements === undefined ? count : fixedPlacements.length;
  if (!Number.isInteger(treeCount) || treeCount < 1) throw new RangeError('count must be a positive integer');
  if (!Number.isFinite(areaRadius) || areaRadius <= 0 ||
      !Number.isFinite(clearCenterRadius) || clearCenterRadius < 0 || clearCenterRadius >= areaRadius ||
      !Number.isFinite(minDistance) || minDistance < 0) {
    throw new RangeError('Invalid tree placement radii or minimum distance');
  }
  if (!center || ![center.x, center.y, center.z].every(Number.isFinite)) {
    throw new TypeError('center must have finite x, y and z coordinates');
  }
  if (getGroundHeight !== undefined && typeof getGroundHeight !== 'function') {
    throw new TypeError('getGroundHeight must be a function');
  }

  const placements = [];
  if (fixedPlacements) {
    for (const placement of fixedPlacements) {
      if (!placement || ![placement.x, placement.z, placement.scale, placement.rotation].every(Number.isFinite) ||
          placement.scale <= 0) throw new TypeError('Invalid fixed tree placement');
      if (placements.some(other => Math.hypot(placement.x - other.x, placement.z - other.z) <
          Math.max(minDistance, 1.05 * (placement.scale + other.scale)))) {
        throw new RangeError('Fixed tree placements are too close');
      }
      const y = getGroundHeight ? getGroundHeight(placement.x, placement.z) : center.y;
      if (!Number.isFinite(y)) throw new TypeError('Fixed tree ground height must be finite');
      placements.push({ x: placement.x, y, z: placement.z, scale: placement.scale, rotation: placement.rotation });
    }
  }
  const attempts = fixedPlacements ? 0 : Math.max(500, treeCount * 100);
  for (let attempt = 0; attempt < attempts && placements.length < treeCount; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(clearCenterRadius ** 2 + Math.random() * (areaRadius ** 2 - clearCenterRadius ** 2));
    const x = center.x + Math.cos(angle) * radius;
    const z = center.z + Math.sin(angle) * radius;
    const scale = 0.85 + Math.random() * 0.3;
    if (placements.some(other => Math.hypot(x - other.x, z - other.z) < Math.max(minDistance, 1.05 * (scale + other.scale)))) continue;
    const y = getGroundHeight ? getGroundHeight(x, z) : center.y;
    if (y === null) continue;
    if (!Number.isFinite(y)) throw new TypeError('getGroundHeight must return a finite height or null');
    placements.push({ x, y, z, scale, rotation: Math.random() * Math.PI * 2 });
  }
  if (placements.length !== treeCount) {
    throw new RangeError(`Could place only ${placements.length} of ${treeCount} trees; increase areaRadius or reduce count or minDistance`);
  }

  const trunkGeometry = new THREE.CylinderGeometry(0.18, 0.25, 1.55, 6);
  trunkGeometry.translate(0, 0.775, 0);
  const tiers = [
    new THREE.ConeGeometry(1.05, 1.9, 6).translate(0, 2.05, 0),
    new THREE.ConeGeometry(0.84, 1.7, 6).translate(0, 2.85, 0),
    new THREE.ConeGeometry(0.6, 1.45, 6).translate(0, 3.55, 0)
  ];
  const foliageGeometry = mergeGeometries(tiers);
  tiers.forEach(geometry => geometry.dispose());
  if (!foliageGeometry) {
    trunkGeometry.dispose();
    throw new Error('Could not merge tree foliage geometry');
  }

  const time = { value: 0 };
  function addWind(material) {
    material.onBeforeCompile = shader => {
      shader.uniforms.uTime = time;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float windHeight = pow(max(0.0, position.y), 1.4);
          vec3 windInstance = instanceMatrix[3].xyz;
          float windPhase = dot(windInstance.xz, vec2(0.19, 0.27));
          transformed.x += sin(uTime * 1.1 + windPhase) * 0.014 * windHeight;
          transformed.z += cos(uTime * 0.8 + windPhase) * 0.009 * windHeight;`);
    };
    material.customProgramCacheKey = () => 'stylized-tree-wind-v1';
    return material;
  }

  const trunkMaterial = addWind(new THREE.MeshStandardMaterial({ color: '#77513a', flatShading: true }));
  const foliageMaterial = addWind(new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true }));
  const depthMaterial = addWind(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
  const distanceMaterial = addWind(new THREE.MeshDistanceMaterial());
  const trunkMesh = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, treeCount);
  const foliageMesh = new THREE.InstancedMesh(foliageGeometry, foliageMaterial, treeCount);
  const transform = new THREE.Object3D();
  const color = new THREE.Color();
  placements.forEach((placement, index) => {
    transform.position.set(placement.x, placement.y, placement.z);
    transform.rotation.set(0, placement.rotation, 0);
    transform.scale.setScalar(placement.scale);
    transform.updateMatrix();
    trunkMesh.setMatrixAt(index, transform.matrix);
    foliageMesh.setMatrixAt(index, transform.matrix);
    color.setHSL(0.29 + Math.random() * 0.06, 0.48, 0.23 + Math.random() * 0.1);
    foliageMesh.setColorAt(index, color);
  });
  for (const mesh of [trunkMesh, foliageMesh]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.customDepthMaterial = depthMaterial;
    mesh.customDistanceMaterial = distanceMaterial;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.boundingSphere.radius += 0.25;
  }
  foliageMesh.instanceColor.needsUpdate = true;
  scene.add(trunkMesh, foliageMesh);

  return {
    update(elapsedTime) {
      if (!Number.isFinite(elapsedTime)) throw new TypeError('elapsedTime must be finite');
      time.value = elapsedTime;
    },
    placements,
    trunkMesh,
    foliageMesh
  };
}
