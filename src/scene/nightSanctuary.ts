import * as THREE from 'three';
import { bakeMeshWorldGeometry, loadGLTFWithRetry } from './gltfLoader';

export function twilightEnvironment(renderer: THREE.WebGLRenderer) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x2e4d6e);
  const cards: THREE.Mesh[] = [];
  function card(color: number, intensity: number, x: number, y: number, z: number, w: number, h: number) {
    const material = new THREE.MeshBasicMaterial({color: new THREE.Color(color).multiplyScalar(intensity)});
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w,h), material);
    mesh.position.set(x,y,z);
    mesh.lookAt(0,0,0);
    cards.push(mesh);
    studio.add(mesh);
  }
  card(0x81b4e9,1.9,-3,5,-3,6,4);
  card(0xa3c8eb,1.05,0,1,-7,9,2);
  card(0xffbb76,2.6,4,.6,3,1.2,2);
  card(0xf8ac59,1.7,-4,.2,0,1,1.5);
  card(0x193328,.7,0,-3,0,14,14);
  const generator = new THREE.PMREMGenerator(renderer);
  const result = generator.fromScene(studio,.038);
  generator.dispose();
  for (const mesh of cards) {
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  }
  return result;
}

export function sanctuaryCastings(root: THREE.Group) {
  const matrices = new Map<string,THREE.Matrix4[]>();
  function place(name: string,x: number,y: number,z: number,angle=0,sx=1,sy=sx,sz=sx) {
    const m = new THREE.Matrix4().makeRotationY(angle).scale(new THREE.Vector3(sx,sy,sz));
    m.setPosition(x,y,z);
    const list = matrices.get(name) ?? [];
    list.push(m);
    matrices.set(name,list);
  }
  const glass: THREE.MeshStandardMaterial[] = [];
  function load(
    props: Record<string, THREE.Group>,
    signal: AbortSignal,
    onLoaded?: () => void,
    onProgress?: (ratio: number) => void,
  ) {
    loadGLTFWithRetry(
      './models/night_sanctuary.opt.glb',
      signal,
      ({scene}) => {
        if (signal.aborted) return;
        scene.updateMatrixWorld(true);
        for (const [name,parent] of Object.entries(props)) {
          const piece=scene.getObjectByName("sanctuary__"+name);
          if(piece) parent.add(piece);
        }
        for (const [name,list] of matrices) {
          scene.getObjectByName('sanctuary__'+name)?.traverse(obj => {
            if (!(obj instanceof THREE.Mesh)) return;
            const bakedGeo = bakeMeshWorldGeometry(obj);
            const batch = new THREE.InstancedMesh(bakedGeo, obj.material, list.length);
            batch.name = name+' '+obj.name;
            list.forEach((m,i)=>batch.setMatrixAt(i,m));
            batch.instanceMatrix.needsUpdate = true;
            batch.computeBoundingSphere();
            batch.castShadow = name !== 'stepping_stone';
            batch.receiveShadow = true;
            if (obj.material.name === 'Moonlit conservatory glass') {
              obj.material.transparent = true;
              obj.material.depthWrite = false;
              obj.material.opacity = .22;
              obj.material.roughness = .16;
              obj.material.metalness = .08;
              obj.material.envMapIntensity = 1.6;
              batch.castShadow = false;
            }
            if (obj.material.name === 'Frosted honey glass') glass.push(obj.material);
            root.add(batch);
          });
        }
        onProgress?.(1);
        onLoaded?.();
      },
      (evt) => {
        if (signal.aborted) return;
        const total = evt.total || 1224380;
        onProgress?.(Math.min(0.99, evt.loaded / total));
      },
      () => {
        if (!signal.aborted) onProgress?.(1);
      },
    );
  }
  return {place,load,glass};
}

