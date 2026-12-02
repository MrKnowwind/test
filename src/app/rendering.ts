import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import type { WorldQueries } from '../contracts/demo.ts';
import { createSky, eveningSun } from './sky.ts';
import { buildFixtureLighting } from './fixtureLighting.ts';

export function createRendering(renderer: THREE.WebGLRenderer, world: THREE.Scene,
  camera: THREE.PerspectiveCamera, weapons: THREE.Scene) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, .04);
  room.dispose();
  pmrem.dispose();
  world.environment = weapons.environment = environment.texture;
  world.environmentIntensity = .17;
  weapons.environmentIntensity = .65;
  world.add(createSky());
  const sky = new THREE.HemisphereLight(0xcbd7ff, 0xaa827a, 1.05);
  const sun = new THREE.DirectionalLight(0xffad6a, 1.85);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -320;
  sun.shadow.camera.right = sun.shadow.camera.top = 320;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 930;
  sun.shadow.bias = -.00007;
  sun.shadow.normalBias = .045;
  sun.shadow.radius = 2;
  sun.target.position.set(-18, 0, -10);
  sun.position.copy(sun.target.position).addScaledVector(eveningSun, 460);
  world.add(sky, sun, sun.target);
  const toolCamera = new THREE.PerspectiveCamera();
  toolCamera.layers.set(1);
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 });
  const composer = new EffectComposer(renderer, target);
  const worldPass = new RenderPass(world, camera);
  composer.addPass(worldPass);
  const occlusion = new SSAOPass(world, camera, 1, 1);
  occlusion.enabled = false;
  occlusion.kernelRadius = .52;
  occlusion.minDistance = .001;
  occlusion.maxDistance = .065;
  composer.addPass(occlusion);
  const weaponPass = new RenderPass(weapons, toolCamera);
  weaponPass.clear = false;
  weaponPass.clearDepth = true;
  composer.addPass(weaponPass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .15, .3, 1.5);
  composer.addPass(bloom);
  const output = new OutputPass();
  composer.addPass(output);
  let quality = 'balanced';
  let fixtureVolume: THREE.Data3DTexture | undefined;
  let details:THREE.Object3D[]=[];
  const last=new THREE.Vector3(Infinity,0,0);
  function localScene(){
    if(camera.position.distanceToSquared(last)<2.25)return;
    last.copy(camera.position);
    const reach=quality==='high'?115:quality==='low'?38:65;
    for(const o of details){
      const distance=reach+o.userData.detailRadius;
      o.visible=camera.position.distanceToSquared(o.userData.detailCenter)<distance*distance;
    }
  }
  function render(sheltered = false) {
    toolCamera.copy(camera, false);
    toolCamera.layers.set(1);
    toolCamera.updateMatrixWorld();
    localScene();
    const updateSun = sun.shadow.autoUpdate;
    // The fixed sun already has a depth map from outside. Below the slab,
    // an outdoor shadow redraw cannot affect the player or the interior route.
    if (sheltered && sun.shadow.map) sun.shadow.autoUpdate=false;
    try {
      if(quality==='high')composer.render();
      else{
        renderer.setRenderTarget(null);renderer.clear();
        renderer.render(world,camera);
        renderer.clearDepth();renderer.render(weapons,toolCamera);
      }
    } finally {
      sun.shadow.autoUpdate=updateSun;
    }
  }
  return {
    bindMap(map:THREE.Group, blockedDistance: WorldQueries['blockedDistance']){
      fixtureVolume?.dispose();
      fixtureVolume=buildFixtureLighting(map,blockedDistance);
      details=[];
      map.traverse(o=>{
        if(o.userData.detailCenter)details.push(o);
      });
      last.x=Infinity;
    },
    resize(width: number, height: number) {
      const cap = quality === 'high' ? 1.5 : quality === 'low' ? .8 : 1.1;
      const ratio = Math.min(devicePixelRatio, cap);
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      composer.setPixelRatio(ratio);
      composer.setSize(width, height);
    },
    setQuality(next: string) {
      quality = next;last.x=Infinity;
      sun.shadow.mapSize.setScalar(next === 'low' ? 2048 : 4096);
      sun.shadow.needsUpdate = true;
      bloom.enabled = next === 'high';
      occlusion.enabled = next === 'high';
    },
    render,
    async primeViews(views: readonly { eye:THREE.Vector3; target:THREE.Vector3 }[],
      prepare:(eye:THREE.Vector3)=>void) {
      const position=camera.position.clone(), rotation=camera.quaternion.clone(), fov=camera.fov;
      const shadowAutoUpdate=sun.shadow.autoUpdate;
      try {
        camera.fov=Math.max(92,fov);
        camera.updateProjectionMatrix();
        // Shadow casters in the broad daylight view are uploaded once. The later
        // views exercise the actual color pipeline, including newly visible geometry.
        for (const {eye,target} of views) {
          camera.position.copy(eye);
          camera.lookAt(target);
          camera.updateMatrixWorld();
          localScene();
          prepare(eye);
          await renderer.compileAsync(world,camera);
          render();
          sun.shadow.autoUpdate=false;
        }
      } finally {
        camera.position.copy(position);
        camera.quaternion.copy(rotation);
        camera.fov=fov;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        sun.shadow.autoUpdate=shadowAutoUpdate;
        last.x=Infinity;
      }
    },
    dispose() { fixtureVolume?.dispose(); composer.dispose(); occlusion.dispose(); bloom.dispose(); output.dispose(); environment.dispose(); },
  };
}
