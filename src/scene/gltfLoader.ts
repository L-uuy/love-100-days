import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Shared GLTFLoader pre-configured with Three.js's built-in inline MeshoptDecoder
 * (zero external WASM fetches, instant mobile Safari decode, 4x-12x smaller over gzip).
 */
export function createOptimizedGLTFLoader(): GLTFLoader {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}
