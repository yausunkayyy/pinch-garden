// MediaPipe FaceLandmarker 封装：识别「张嘴」动作（jawOpen blendshape + 迟滞阈值），
// 返回嘴巴中心位置（归一化未镜像坐标，镜像换算在 main.js 统一做）。

const MP_VERSION = '0.10.14';
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`;
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const OPEN_ON = 0.32;  // jawOpen 分数超过则算张嘴
const OPEN_OFF = 0.18; // 低于则算闭上（迟滞防抖）

export async function createFaceTracker() {
  const { FilesetResolver, FaceLandmarker } = await import(
    `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`
  );
  const vision = await FilesetResolver.forVisionTasks(WASM_URL);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    numFaces: 1,
    runningMode: 'VIDEO',
    outputFaceBlendshapes: true,
  });
  let landmarker;
  try {
    landmarker = await FaceLandmarker.createFromOptions(vision, options('GPU'));
  } catch {
    landmarker = await FaceLandmarker.createFromOptions(vision, options('CPU'));
  }

  let open = false;
  let lastVideoTime = -1;
  let lastResult = { present: false, open: false, mouthX: 0.5, mouthY: 0.5 };

  return {
    detect(video, nowMs) {
      if (video.currentTime === lastVideoTime) return lastResult;
      lastVideoTime = video.currentTime;

      const res = landmarker.detectForVideo(video, nowMs);
      const lm = res.faceLandmarks?.[0];
      if (!lm) {
        open = false;
        lastResult = { present: false, open: false, mouthX: 0.5, mouthY: 0.5 };
        return lastResult;
      }

      const shapes = res.faceBlendshapes?.[0]?.categories ?? [];
      const jawOpen = shapes.find((s) => s.categoryName === 'jawOpen')?.score ?? 0;
      if (open) {
        if (jawOpen < OPEN_OFF) open = false;
      } else if (jawOpen > OPEN_ON) {
        open = true;
      }

      // 13 = 上唇内缘，14 = 下唇内缘
      lastResult = {
        present: true,
        open,
        mouthX: (lm[13].x + lm[14].x) / 2,
        mouthY: (lm[13].y + lm[14].y) / 2,
      };
      return lastResult;
    },
  };
}
