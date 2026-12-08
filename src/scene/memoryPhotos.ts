/// <reference types="vite/client" />

// Ship a small print of each photograph with the scene so the first reveal
// works even while the larger JPEG is still crossing a slow connection.
const thumbnails = import.meta.glob<string>('../assets/photo-previews/*.webp', {
  eager: true, import: 'default', query: '?inline',
});
const previews = new Map<string, HTMLImageElement>();
const originals = new Map<string, HTMLImageElement>();
const requests = new Map<string, Promise<HTMLImageElement | null>>();

for (const [path, data] of Object.entries(thumbnails)) {
  const name = path.slice(path.lastIndexOf('/') + 1).replace(/\.webp$/, '.jpg');
  const img = new Image();
  img.src = data;
  previews.set('./photos/' + name, img);
  void img.decode().catch(() => {});
}

export function currentPhoto(url: string) {
  const img = originals.get(url) ?? previews.get(url);
  return img?.complete && img.naturalWidth ? img : null;
}

export function loadPhoto(url: string): Promise<HTMLImageElement | null> {
  const cached = originals.get(url);
  if (cached) return Promise.resolve(cached);
  const pending = requests.get(url);
  if (pending) return pending;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  img.src = url;
  const request = img.decode().then(() => {
    originals.set(url, img);
    return img;
  }).catch(() => null).finally(() => requests.delete(url));
  requests.set(url, request);
  return request;
}
