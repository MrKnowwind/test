import * as THREE from 'three';
import type { WorldQueries } from '../contracts/demo.ts';

const fixtureUniforms = new WeakMap<THREE.MeshStandardMaterial, {
  volume: { value: THREE.Data3DTexture }; origin: { value: THREE.Vector3 }; size: { value: THREE.Vector3 };
}>();

// A world-space irradiance volume keeps fixture light independent of the active camera
// and uses the same walls and floors that the player collides with.
export function buildFixtureLighting(map: THREE.Group, blockedDistance: WorldQueries['blockedDistance']) {
  const fixtures: THREE.PointLight[] = [];
  map.traverse(object => {
    if (object instanceof THREE.PointLight) {
      object.visible = false;
      if (object.intensity > 0) fixtures.push(object);
    }
  });
  const step = new THREE.Vector3(1.5, .85, 1.5);
  const bounds = new THREE.Box3(new THREE.Vector3(), new THREE.Vector3());
  const lamps = fixtures.map(light => {
    const position = light.getWorldPosition(new THREE.Vector3());
    const range = Math.min(light.distance || 11, 12);
    const extent = new THREE.Vector3(range, range, range);
    bounds.expandByPoint(position.clone().sub(extent)).expandByPoint(position.clone().add(extent));
    return { position, range, light };
  });
  const min = bounds.min.clone().divide(step).floor().multiply(step);
  const cells = bounds.max.clone().sub(min).divide(step).ceil().addScalar(1);
  const { x: width, y: height, z: depth } = cells;
  const size = cells.clone().multiply(step);
  const data = new Uint8Array(width * height * depth * 4);
  for (const { position, range, light } of lamps) {
    const source = position.toArray();
    const cell = position.clone().sub(min).divide(step);
    const radius = new THREE.Vector3(range, range, range).divide(step);
    const start = cell.clone().sub(radius).ceil().max(new THREE.Vector3());
    const end = cell.clone().add(radius).floor();
    for (let z = start.z; z <= end.z; z++)
      for (let y = start.y; y <= end.y; y++)
        for (let x = start.x; x <= end.x; x++) {
          const dx = (x - cell.x) * step.x, dy = (y - cell.y) * step.y, dz = (z - cell.z) * step.z;
          const distance = Math.hypot(dx, dy, dz);
          if (distance >= range || distance < .03) continue;
          const edge = 1 - THREE.MathUtils.smoothstep(distance, range * .55, range);
          const up = 1 - .74 * THREE.MathUtils.smoothstep(dy, -.25, .95);
          const energy = Math.min(light.intensity, 92) * .42 * edge * up / (6 + distance ** 2);
          if (energy < .023 || blockedDistance(source,
            [dx / distance, dy / distance, dz / distance], distance - .025) !== null) continue;
          const index = 4 * (x + width * (y + height * z));
          data[index] = Math.min(255, data[index] + Math.round(light.color.r * energy * 78));
          data[index + 1] = Math.min(255, data[index + 1] + Math.round(light.color.g * energy * 78));
          data[index + 2] = Math.min(255, data[index + 2] + Math.round(light.color.b * energy * 78));
        }
  }
  const volume = new THREE.Data3DTexture(data, width, height, depth);
  volume.minFilter = volume.magFilter = THREE.LinearFilter;
  volume.needsUpdate = true;
  const origin = min.sub(step.multiplyScalar(.5));
  const materials = new Set<THREE.MeshStandardMaterial>();
  map.traverse(object => {
    if (object instanceof THREE.Mesh)
      for (const material of Array.isArray(object.material) ? object.material : [object.material])
        if (material instanceof THREE.MeshStandardMaterial) materials.add(material);
  });
  for (const material of materials) {
    const existing = fixtureUniforms.get(material);
    if (existing) {
      existing.volume.value = volume;
      existing.origin.value = origin;
      existing.size.value = size;
      continue;
    }
    const uniforms = { volume: { value: volume }, origin: { value: origin }, size: { value: size } };
    fixtureUniforms.set(material, uniforms);
    const compile = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer);
      shader.uniforms.fixtureVolume = uniforms.volume;
      shader.uniforms.fixtureOrigin = uniforms.origin;
      shader.uniforms.fixtureSize = uniforms.size;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>
          uniform highp sampler3D fixtureVolume;
          uniform vec3 fixtureOrigin;
          uniform vec3 fixtureSize;`)
        .replace('#include <lights_fragment_end>', `
          vec3 worldPoint = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition;
          worldPoint += transpose(mat3(viewMatrix)) * geometryNormal * .23;
          vec3 fixtureUV = (worldPoint - fixtureOrigin) / fixtureSize;
          irradiance += texture(fixtureVolume, fixtureUV).rgb * 3.27;
          #include <lights_fragment_end>`);
    };
    material.customProgramCacheKey = () => key + '/static-fixture-volume';
    material.needsUpdate = true;
  }
  return volume;
}
