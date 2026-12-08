import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Shared GLTFLoader pre-configured with Three.js's built-in inline MeshoptDecoder
 * (zero external WASM fetches, fast mobile decode, 4x-6x smaller over gzip).
 */
export function createOptimizedGLTFLoader(): GLTFLoader {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

const _tmpVec = new THREE.Vector3();
const _tmpNormalMat = new THREE.Matrix3();

/**
 * Safely bakes a mesh's `matrixWorld` (including KHR_mesh_quantization node scale/translation)
 * into a cloned BufferGeometry with Float32 positions & normals so InstancedMesh placement,
 * bounding spheres, and vertex-height wind shaders match the original unquantized GLB 1:1.
 */
export function bakeMeshWorldGeometry(mesh: THREE.Mesh): THREE.BufferGeometry {
  const geo = mesh.geometry.clone();
  const pos = geo.attributes.position;
  if (pos) {
    const outPos = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      _tmpVec.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      outPos[i * 3] = _tmpVec.x;
      outPos[i * 3 + 1] = _tmpVec.y;
      outPos[i * 3 + 2] = _tmpVec.z;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  }

  const norm = geo.attributes.normal;
  if (norm) {
    _tmpNormalMat.getNormalMatrix(mesh.matrixWorld);
    const outNorm = new Float32Array(norm.count * 3);
    for (let i = 0; i < norm.count; i++) {
      _tmpVec.fromBufferAttribute(norm, i).applyMatrix3(_tmpNormalMat).normalize();
      outNorm[i * 3] = _tmpVec.x;
      outNorm[i * 3 + 1] = _tmpVec.y;
      outNorm[i * 3 + 2] = _tmpVec.z;
    }
    geo.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
  }

  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Loads a GLB with automatic retry & exponential backoff so transient mobile 5G drops
 * never dismiss the loading veil with missing architecture, flora, trees, or bouquet.
 */
export function loadGLTFWithRetry(
  url: string,
  signal: AbortSignal | undefined,
  onLoad: (gltf: GLTF) => void,
  onProgress?: (evt: ProgressEvent) => void,
  onFail?: (err: unknown) => void,
  maxAttempts = 3,
): void {
  let attempt = 0;
  const run = () => {
    if (signal?.aborted) return;
    attempt++;
    const loader = createOptimizedGLTFLoader();
    const targetUrl = attempt === 1 ? url : `${url}${url.includes('?') ? '&' : '?'}r=${attempt}`;
    loader.load(
      targetUrl,
      (gltf) => {
        if (!signal?.aborted) onLoad(gltf);
      },
      (evt) => {
        if (!signal?.aborted) onProgress?.(evt);
      },
      (err) => {
        if (signal?.aborted) return;
        if (attempt < maxAttempts) {
          const delay = attempt * 700;
          console.warn(`[GLTF] Retry ${attempt}/${maxAttempts - 1} for ${url} in ${delay}ms`, err);
          window.setTimeout(run, delay);
        } else {
          console.error(`[GLTF] Failed after ${maxAttempts} attempts: ${url}`, err);
          onFail?.(err);
        }
      },
    );
  };
  run();
}
