'use client';

import { useEffect, useState } from 'react';
import { detectInImage, loadImage, type Detection } from '../utils/autoFrame';
import { analyzeColors, type ColorAnalysis } from '../utils/colorAnalysis';

export interface ImageAnalysis {
  src: string;
  width: number;
  height: number;
  colors: ColorAnalysis | null;
  detection: Detection;
}

const cache = new Map<string, Promise<ImageAnalysis>>();

/** Analyses a photo once (face, colours, size) and caches the result per src. */
export function analyzeImage(src: string): Promise<ImageAnalysis> {
  let job = cache.get(src);
  if (!job) {
    job = (async () => {
      const img = await loadImage(src);
      const colors = analyzeColors(img);
      const detection = await detectInImage(img);
      return { src, width: img.naturalWidth, height: img.naturalHeight, colors, detection };
    })();
    job.catch(() => cache.delete(src));
    // Keep the cache small: data URLs of uploads can be large.
    if (cache.size > 12) cache.delete(cache.keys().next().value as string);
    cache.set(src, job);
  }
  return job;
}

/** Live analysis for the current photo; `analysis` is null while it runs. */
export function useImageAnalysis(src: string) {
  const [result, setResult] = useState<{ src: string; analysis: ImageAnalysis | null; error: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    analyzeImage(src).then(
      (analysis) => !cancelled && setResult({ src, analysis, error: false }),
      () => !cancelled && setResult({ src, analysis: null, error: true }),
    );
    return () => {
      cancelled = true;
    };
  }, [src]);

  const current = result?.src === src ? result : null;
  return {
    analysis: current?.analysis ?? null,
    isAnalyzing: !current,
    error: current?.error ?? false,
  };
}
