// 摄像头 + MediaPipe HandLandmarker 封装。
// 输入给模型的是未镜像的原始帧，页面上视频用 CSS scaleX(-1) 镜像显示，
// 所以：坐标在 main.js 里做镜像换算；handedness 标签需要左右互换才是用户的真实左右手。

const MP_VERSION = '0.10.14';
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`;
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// 捏合迟滞阈值（拇指尖-食指尖距离 / 手掌尺寸）：小于 ON 进入捏合，大于 OFF 退出
const PINCH_ON = 0.38;
const PINCH_OFF = 0.52;

export async function openCamera(video) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false,
  });
  console.log('[pinch-garden] 摄像头流已获取');
  video.srcObject = stream;
  await new Promise((resolve) => {
    if (video.readyState >= 2) resolve();
    else video.addEventListener('loadeddata', resolve, { once: true });
  });
  await video.play();
  console.log('[pinch-garden] 摄像头画面就绪', video.videoWidth, video.videoHeight);
}

export async function createHandTracker() {
  const { FilesetResolver, HandLandmarker } = await import(
    `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`
  );
  const vision = await FilesetResolver.forVisionTasks(WASM_URL);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    numHands: 2,
    runningMode: 'VIDEO',
    minHandDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  let landmarker;
  try {
    landmarker = await HandLandmarker.createFromOptions(vision, options('GPU'));
  } catch {
    landmarker = await HandLandmarker.createFromOptions(vision, options('CPU'));
  }

  // 每只手的捏合/开掌状态机（带迟滞），key: 'left' | 'right'
  const pinchState = { left: false, right: false };
  const palmState = { left: false, right: false };
  let lastVideoTime = -1;
  let lastHands = [];

  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  // 数伸直的手指（拇指除外）：指尖到手腕的距离明显大于第二关节到手腕
  function countExtended(lm) {
    const wrist = lm[0];
    let n = 0;
    for (const [pip, tip] of [[6, 8], [10, 12], [14, 16], [18, 20]]) {
      if (dist(lm[tip], wrist) > dist(lm[pip], wrist) * 1.22) n++;
    }
    return n;
  }

  return {
    // 返回 [{ hand, pinching, pinchX, pinchY, ratio, indexTip, landmarks }]，坐标为归一化未镜像值
    detect(video, nowMs) {
      if (video.currentTime === lastVideoTime) return lastHands;
      lastVideoTime = video.currentTime;

      const res = landmarker.detectForVideo(video, nowMs);
      const categories = res.handednesses ?? res.handedness ?? [];
      const seen = new Set();
      const hands = [];

      (res.landmarks ?? []).forEach((lm, i) => {
        const label = categories[i]?.[0]?.categoryName;
        if (!label) return;
        // 未镜像输入 → 标签与真实左右手相反
        const hand = label === 'Left' ? 'right' : 'left';
        if (seen.has(hand)) return;
        seen.add(hand);

        const thumb = lm[4];
        const index = lm[8];
        const palm = dist(lm[0], lm[9]) || 1e-6; // 手腕到中指根，作为手掌尺寸基准
        const ratio = dist(thumb, index) / palm;

        if (pinchState[hand]) {
          if (ratio > PINCH_OFF) pinchState[hand] = false;
        } else if (ratio < PINCH_ON) {
          pinchState[hand] = true;
        }

        // 开掌：四指全部伸直进入，收到两指以下退出（迟滞防抖）；捏合时不算开掌
        const extended = countExtended(lm);
        if (palmState[hand]) {
          if (extended <= 2 || pinchState[hand]) palmState[hand] = false;
        } else if (extended >= 4 && !pinchState[hand]) {
          palmState[hand] = true;
        }

        hands.push({
          hand,
          pinching: pinchState[hand],
          palmOpen: palmState[hand],
          pinchX: (thumb.x + index.x) / 2,
          pinchY: (thumb.y + index.y) / 2,
          palmX: lm[9].x,
          palmY: lm[9].y,
          ratio,
          indexTip: { x: index.x, y: index.y },
          landmarks: lm,
        });
      });

      for (const hand of ['left', 'right']) {
        if (!seen.has(hand)) {
          pinchState[hand] = false;
          palmState[hand] = false;
        }
      }

      lastHands = hands;
      return hands;
    },
  };
}
