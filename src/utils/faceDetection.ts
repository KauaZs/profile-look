/**
 * Face detection with a small neural network (TinyFaceDetector + 68-point
 * landmarks from @vladmandic/face-api). The library (~1.3 MB) and the models
 * (~270 KB, served from /models) are only downloaded the first time a photo
 * is analysed, and everything runs locally in the browser.
 */

export interface Point {
  x: number;
  y: number;
}

export interface FaceResult {
  /** Head box (hair to chin) in normalized image coordinates. */
  head: { x: number; y: number; w: number; h: number };
  /** Eye centres, normalized. */
  leftEye: Point;
  rightEye: Point;
  chin: Point;
  /** Head tilt in degrees (positive = clockwise in the image). */
  roll: number;
  score: number;
  faceCount: number;
}

type FaceApi = typeof import('@vladmandic/face-api');

let loader: Promise<FaceApi> | null = null;

function loadFaceApi(): Promise<FaceApi> {
  if (!loader) {
    loader = (async () => {
      const faceapi = await import('@vladmandic/face-api');
      // The bundled TF.js types omit ready(); it picks and initialises a backend (WebGL, else CPU).
      await (faceapi.tf as unknown as { ready: () => Promise<void> }).ready();
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri('/models'),
        faceapi.nets.faceLandmark68TinyNet.loadFromUri('/models'),
      ]);
      return faceapi;
    })().catch((err) => {
      loader = null;
      throw err;
    });
  }
  return loader;
}

/** Starts downloading the models in the background. */
export function preloadFaceDetection() {
  loadFaceApi().catch(() => {});
}

const mean = (pts: { x: number; y: number }[]) => ({
  x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
  y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
});

export async function detectFaceML(img: HTMLImageElement): Promise<FaceResult | null> {
  const faceapi = await loadFaceApi();
  const W = img.naturalWidth;
  const H = img.naturalHeight;

  // Try a mid input size first (fast), then larger ones for small faces.
  let detections: Awaited<ReturnType<typeof runDetection>> = [];
  for (const inputSize of [416, 640, 960]) {
    detections = await runDetection(faceapi, img, inputSize);
    if (detections.some((d) => d.detection.score >= 0.55 && looksHuman(d.landmarks.positions))) break;
  }
  // Drop weak or non-human-looking detections (pets, patterns, drawings).
  detections = detections.filter((d) => d.detection.score >= 0.55 && looksHuman(d.landmarks.positions));
  if (!detections.length) return null;

  // Main face: big, confident and reasonably central.
  const scored = detections.map((d) => {
    const b = d.detection.box;
    const cx = (b.x + b.width / 2) / W;
    const area = (b.width * b.height) / (W * H);
    return { d, s: d.detection.score * Math.sqrt(area) * (1.2 - Math.abs(cx - 0.5)) };
  });
  scored.sort((a, b) => b.s - a.s);
  const best = scored[0].d;

  const pts = best.landmarks.positions;
  const jaw = pts.slice(0, 17);
  const leftEye = mean(pts.slice(36, 42));
  const rightEye = mean(pts.slice(42, 48));
  const chin = pts[8];

  const roll = (Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * 180) / Math.PI;

  // Measure the face along its own axis (eyes → chin) so tilted heads keep
  // the right size. Average head proportions: the top of the head (with some
  // hair) sits about 0.95× the eye→chin distance above the eyes.
  const eyeMid = { x: (leftEye.x + rightEye.x) / 2, y: (leftEye.y + rightEye.y) / 2 };
  const eyeToChin = Math.max(1, Math.hypot(chin.x - eyeMid.x, chin.y - eyeMid.y));
  const down = { x: (chin.x - eyeMid.x) / eyeToChin, y: (chin.y - eyeMid.y) / eyeToChin };
  const topPt = { x: eyeMid.x - down.x * eyeToChin * 0.95, y: eyeMid.y - down.y * eyeToChin * 0.95 };
  const bottomPt = { x: chin.x + down.x * eyeToChin * 0.12, y: chin.y + down.y * eyeToChin * 0.12 };
  const headHeight = eyeToChin * 2.07;
  const jawWidth = Math.hypot(jaw[16].x - jaw[0].x, jaw[16].y - jaw[0].y);
  const headWidth = Math.max(jawWidth * 1.1, eyeToChin * 1.55);
  const center = { x: (topPt.x + bottomPt.x) / 2, y: (topPt.y + bottomPt.y) / 2 };

  return {
    // Box in the face's own (upright) frame, centred on the head.
    head: {
      x: (center.x - headWidth / 2) / W,
      y: (center.y - headHeight / 2) / H,
      w: headWidth / W,
      h: headHeight / H,
    },
    leftEye: { x: leftEye.x / W, y: leftEye.y / H },
    rightEye: { x: rightEye.x / W, y: rightEye.y / H },
    chin: { x: chin.x / W, y: chin.y / H },
    roll,
    score: best.detection.score,
    faceCount: detections.length,
  };
}

/**
 * Sanity check on the 68 landmarks, measured along the face's own axes in
 * units of the eye distance. Human faces: nose ≈0.5–0.7 below the eyes,
 * mouth ≈0.3–0.45 below the nose; animals and false positives drift away.
 */
function looksHuman(pts: { x: number; y: number }[]) {
  const le = mean(pts.slice(36, 42));
  const re = mean(pts.slice(42, 48));
  const iod = Math.hypot(re.x - le.x, re.y - le.y);
  if (iod < 1) return false;
  const ex = { x: (re.x - le.x) / iod, y: (re.y - le.y) / iod };
  const down = { x: -ex.y, y: ex.x };
  const eyeMid = { x: (le.x + re.x) / 2, y: (le.y + re.y) / 2 };
  const along = (p: { x: number; y: number }) => ((p.x - eyeMid.x) * down.x + (p.y - eyeMid.y) * down.y) / iod;
  const noseBelow = along(pts[30]);
  const mouthBelow = along(mean(pts.slice(48, 68)));
  const chinBelow = along(pts[8]);
  return (
    noseBelow > 0.42 &&
    noseBelow < 0.9 &&
    mouthBelow - noseBelow > 0.2 &&
    mouthBelow - noseBelow < 0.45 &&
    chinBelow > mouthBelow + 0.3
  );
}

function runDetection(faceapi: FaceApi, img: HTMLImageElement, inputSize: number) {
  return faceapi
    .detectAllFaces(img, new faceapi.TinyFaceDetectorOptions({ inputSize, scoreThreshold: 0.5 }))
    .withFaceLandmarks(true);
}

