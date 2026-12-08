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

// These GLBs are self-contained. Track transfer progress independently of
// parsing, and bound both a stalled connection and a stalled decoder.
function requestGLB(url: string, signal?: AbortSignal, onProgress?: (evt: ProgressEvent) => void): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let timer = 0;
    let settled = false;
    const cleanUp = () => {
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    };
    const fail = (reason: unknown) => {
      if (settled) return;
      cleanUp();
      xhr.abort();
      reject(reason);
    };
    const abort = () => fail(new DOMException('Scene closed', 'AbortError'));
    const armTimeout = (ms: number) => {
      clearTimeout(timer);
      timer = window.setTimeout(() => fail(new Error('Timed out loading ' + url)), ms);
    };
    if (signal?.aborted) { abort(); return; }
    signal?.addEventListener('abort', abort, { once: true });
    xhr.open('GET', url);
    xhr.responseType = 'arraybuffer';
    xhr.onprogress = (evt) => {
      armTimeout(15000);
      onProgress?.(evt);
    };
    xhr.onerror = () => fail(new Error('Network error loading ' + url));
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) { fail(new Error('HTTP ' + xhr.status + ' loading ' + url)); return; }
      armTimeout(20000);
      const directory = new URL('.', new URL(url, document.baseURI)).href;
      void createOptimizedGLTFLoader().parseAsync(xhr.response, directory).then(gltf => {
        if (settled) return;
        cleanUp();
        resolve(gltf);
      }, fail);
    };
    armTimeout(15000);
    xhr.send();
  });
}

export function loadGLTFWithRetry(
  url: string,
  signal: AbortSignal | undefined,
  onLoad: (gltf: GLTF) => void,
  onProgress?: (evt: ProgressEvent) => void,
  onFail?: (err: unknown) => void,
  maxAttempts = 3,
): void {
  const run = async (attempt: number) => {
    if (signal?.aborted) return;
    const target = attempt === 1 ? url : url + (url.includes('?') ? '&' : '?') + 'r=' + attempt;
    let gltf: GLTF;
    try {
      gltf = await requestGLB(target, signal, onProgress);
    } catch (error) {
      if (signal?.aborted) return;
      if (attempt < maxAttempts) window.setTimeout(() => void run(attempt + 1), attempt * 700);
      else {
        console.error('[GLTF] Could not load', url, error);
        onFail?.(error);
      }
      return;
    }
    if (!signal?.aborted) {
      try { onLoad(gltf); }
      catch (error) { console.error('[GLTF] Could not prepare', url, error); onFail?.(error); }
    }
  };
  void run(1);
}
