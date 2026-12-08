import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';

const mediaCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string>>();

export function primeMediaCache(mediaId: string, dataUrl: string): void {
  mediaCache.set(mediaId, dataUrl);
}

export async function resolveMediaUrl(url?: string): Promise<string> {
  if (!url) return '';
  if (!url.startsWith('/media/')) return url;

  const mediaId = url.slice('/media/'.length).trim();
  if (!mediaId) return '';

  const cached = mediaCache.get(mediaId);
  if (cached) return cached;

  const existingPromise = inflightRequests.get(mediaId);
  if (existingPromise) return existingPromise;

  const p = getDoc(doc(db, 'media', mediaId))
    .then((snap) => {
      if (snap.exists()) {
        const data = snap.data() as { dataUrl?: string };
        if (typeof data.dataUrl === 'string') {
          mediaCache.set(mediaId, data.dataUrl);
          return data.dataUrl;
        }
      }
      return '';
    })
    .catch(() => '')
    .finally(() => {
      inflightRequests.delete(mediaId);
    });

  inflightRequests.set(mediaId, p);
  return p;
}

export function useResolvedImageUrl(src?: string): string {
  const [resolved, setResolved] = useState<string>(() => {
    if (!src) return '';
    if (!src.startsWith('/media/')) return src;
    return mediaCache.get(src.slice('/media/'.length).trim()) || '';
  });

  useEffect(() => {
    if (!src) {
      setResolved('');
      return;
    }
    if (!src.startsWith('/media/')) {
      setResolved(src);
      return;
    }
    const mediaId = src.slice('/media/'.length).trim();
    const cached = mediaCache.get(mediaId);
    if (cached) {
      setResolved(cached);
      return;
    }

    let active = true;
    resolveMediaUrl(src).then((dataUrl) => {
      if (active) setResolved(dataUrl);
    });
    return () => {
      active = false;
    };
  }, [src]);

  return resolved;
}
