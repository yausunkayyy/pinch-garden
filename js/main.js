// 捏指花园 · Pinch Garden
// 摄像头手势（捏合指尖）驱动花草生长：左手长草、右手开花，
// 每株破土配一个五声音阶音符 + 一簇发光粒子。支持鼠标兜底模式。

import { openCamera, createHandTracker } from './hands.js';
import { createFaceTracker } from './face.js';
import { createGarden } from './garden.js';
import { createParticles } from './particles.js';
import { createCritters } from './critters.js';
import { createSnow } from './snow.js';
import { createAudio } from './audio.js';

const video = document.getElementById('camera');
const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');

const overlay = document.getElementById('overlay');
const overlayStatus = document.getElementById('overlay-status');
const hud = document.querySelector('.hud');
const hint = document.getElementById('hint');

const grassBar = document.getElementById('grass-bar');
const flowerBar = document.getElementById('flower-bar');
const grassPct = document.getElementById('grass-pct');
const flowerPct = document.getElementById('flower-pct');

const garden = createGarden();
const particles = createParticles();
const critters = createCritters();
const snow = createSnow();
const audio = createAudio();

const HAND_NAME = { left: '左手 · 草', right: '右手 · 花' };
const HAND_COLOR = { left: '#3fae5a', right: '#f2699c' };

let theme = 'day';
let mode = null;          // 'camera' | 'mouse'
let tracker = null;
let faceTracker = null;   // 后台加载，加载好后张嘴功能自动生效
let running = false;
let lastFrame = 0;
let pointer = null;       // 鼠标模式：{ x, y, hand }
let spaceDown = false;    // 鼠标模式：空格 = 张嘴
let sKeyDown = false;     // 鼠标模式：S = 摊掌下雪
let demoSnow = false;
let lastCritter = 0;
let nextChime = 0;

// ---------- 画布尺寸 ----------

let W = 0;
let H = 0;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// 视频以 object-fit: cover + 镜像铺满窗口，把归一化 landmark 坐标换算到同一屏幕空间
function mapNorm(nx, ny) {
  const vw = video.videoWidth || 1280;
  const vh = video.videoHeight || 720;
  const scale = Math.max(W / vw, H / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  const offX = (W - dw) / 2;
  const offY = (H - dh) / 2;
  return {
    x: W - (offX + nx * dw), // 镜像
    y: offY + ny * dh,
  };
}

// ---------- 生长触发（摄像头与鼠标共用） ----------

function growAt(hand, x, y, nowMs) {
  particles.burst(x, y, hand === 'left' ? 'grass' : 'flower', theme, 2);
  const plant = garden.tryGrow(hand, x, nowMs);
  if (plant) {
    audio.playNote({
      height01: Math.min(1, Math.max(0, 1 - y / H)),
      x01: x / W,
      hand,
      theme,
    });
    particles.burst(x, y, plant.type, theme, 10);
  }
  if (garden.checkCelebration()) {
    audio.playCelebration(theme);
  }
}

// 张嘴期间反复调用：按间隔放出一只小蜜蜂/小虫子
function emitCritter(x, y, nowMs) {
  if (nowMs - lastCritter < 170) return;
  lastCritter = nowMs;
  if (critters.spawn(x, y)) {
    particles.burst(x, y, 'flower', theme, 4);
    audio.playBuzz(x / W);
  }
}

function drawCursor(hand, x, y, pinching) {
  ctx.save();
  ctx.strokeStyle = HAND_COLOR[hand];
  ctx.fillStyle = HAND_COLOR[hand];
  ctx.lineWidth = 2;
  ctx.globalAlpha = pinching ? 0.95 : 0.55;
  ctx.beginPath();
  ctx.arc(x, y, pinching ? 10 : 14, 0, Math.PI * 2);
  if (pinching) ctx.fill();
  else ctx.stroke();
  ctx.globalAlpha = 0.85;
  ctx.font = '12px -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(HAND_NAME[hand], x, y - 20);
  ctx.restore();
}

// 开掌时手心画一圈柔光 + 小雪花标记，提示「正在下雪」
function drawPalmHalo(x, y, t) {
  ctx.save();
  const pulse = 1 + Math.sin(t * 3) * 0.08;
  const r = 34 * pulse;
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, 'rgba(210, 235, 255, 0.35)');
  grad.addColorStop(1, 'rgba(210, 235, 255, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(230, 245, 255, 0.8)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + t * 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * 10, y + Math.sin(a) * 10);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------- 主循环 ----------

function loop(nowMs) {
  if (!running) return;
  requestAnimationFrame(loop);

  const dt = Math.min(0.05, (nowMs - lastFrame) / 1000 || 0.016);
  lastFrame = nowMs;
  const t = nowMs / 1000;

  ctx.clearRect(0, 0, W, H);
  garden.drawSky(ctx, W, H, t, theme);

  if (mode === 'camera' && tracker && video.readyState >= 2) {
    const hands = tracker.detect(video, nowMs);
    const seen = new Set();
    let palmCount = 0;
    for (const h of hands) {
      seen.add(h.hand);
      const tip = mapNorm(h.indexTip.x, h.indexTip.y);
      particles.trailPoint(h.hand, tip.x, tip.y, t);
      const p = mapNorm(h.pinchX, h.pinchY);
      if (h.pinching) growAt(h.hand, p.x, p.y, nowMs);
      if (h.palmOpen) {
        palmCount++;
        const palm = mapNorm(h.palmX, h.palmY);
        drawPalmHalo(palm.x, palm.y, t);
      } else {
        drawCursor(h.hand, p.x, p.y, h.pinching);
      }
    }
    snow.setTarget(palmCount * 0.5);
    for (const hand of ['left', 'right']) {
      if (!seen.has(hand)) particles.dropTrail(hand);
    }
    if (faceTracker) {
      const face = faceTracker.detect(video, nowMs);
      if (face.open) {
        const m = mapNorm(face.mouthX, face.mouthY);
        emitCritter(m.x, m.y, nowMs);
      }
    }
  } else if (mode === 'mouse') {
    if (pointer) {
      particles.trailPoint('mouse', pointer.x, pointer.y, t);
      growAt(pointer.hand, pointer.x, pointer.y, nowMs);
      drawCursor(pointer.hand, pointer.x, pointer.y, true);
    }
    if (spaceDown) emitCritter(W / 2, H * 0.3, nowMs);
    snow.setTarget(sKeyDown ? 1 : demoSnow ? 0.7 : 0);
  }

  // 飘雪时偶尔叮一声风铃
  if (snow.intensity() > 0.1 && nowMs > nextChime) {
    nextChime = nowMs + 500 + Math.random() * 700;
    audio.playChime();
  }

  garden.update(dt);
  particles.update(dt);
  critters.update(dt, W, H, garden.flowerHeads(H));
  snow.update(dt, W, H);
  garden.drawPlants(ctx, W, H, t, theme);
  critters.draw(ctx, theme, t);
  particles.draw(ctx, theme, t);
  snow.draw(ctx, theme, t, H);

  const prog = garden.progress();
  grassBar.style.width = `${Math.round(prog.grass * 100)}%`;
  flowerBar.style.width = `${Math.round(prog.flower * 100)}%`;
  grassPct.textContent = `${Math.round(prog.grass * 100)}%`;
  flowerPct.textContent = `${Math.round(prog.flower * 100)}%`;
}

function start(selectedMode) {
  mode = selectedMode;
  overlay.classList.add('hidden');
  hud.hidden = false;
  hint.hidden = false;
  hint.textContent = mode === 'camera'
    ? '🤏 左手捏长草 · 右手捏开花 · 😮 张嘴放小蜜蜂 · ✋ 摊开手掌下雪'
    : '🖱️ 按住拖动开花 · Shift 拖动长草 · 空格放小蜜蜂 · S 键下雪';
  setTimeout(() => hint.classList.add('fade'), 7000);
  running = true;
  lastFrame = performance.now();

  // ?demo：预种一片花草，用于预览效果和渲染冒烟测试
  if (new URLSearchParams(location.search).has('demo')) {
    demoSnow = true;
    for (let i = 0; i < 60; i++) garden.seed('grass', Math.random() * W);
    for (let i = 0; i < 14; i++) garden.seed('flower', Math.random() * W);
    for (let i = 0; i < 6; i++) critters.spawn(W / 2, H * 0.3);
    for (let i = 0; i < 40; i++) garden.update(0.05); // 直接长满，方便截图对比
    snow.setTarget(0.7);
    for (let i = 0; i < 200; i++) snow.update(1 / 30, W, H); // 雪快进到漫天
  }

  requestAnimationFrame(loop);
  console.log('[pinch-garden] ready:', mode);
}

// ---------- 启动流程 ----------

document.getElementById('btn-start').addEventListener('click', async () => {
  audio.unlock();
  try {
    overlayStatus.textContent = '正在开启摄像头…';
    await openCamera(video);
    overlayStatus.textContent = '正在加载手势模型…（首次需要几秒）';
    tracker = await createHandTracker();
    start('camera');
    // 脸部模型后台加载，好了之后张嘴就会飞出小蜜蜂；加载失败不影响捏合玩法
    createFaceTracker()
      .then((f) => { faceTracker = f; })
      .catch((err) => console.warn('[pinch-garden] 脸部模型加载失败，张嘴功能不可用', err));
  } catch (err) {
    console.error('[pinch-garden] 启动失败', err);
    overlayStatus.textContent =
      err?.name === 'NotAllowedError'
        ? '摄像头权限被拒绝了——可以改用鼠标模式，或在浏览器设置里允许摄像头后刷新。'
        : `启动失败：${err?.message || err}（可以先用鼠标模式）`;
  }
});

document.getElementById('btn-mouse').addEventListener('click', () => {
  audio.unlock();
  document.body.classList.add('mouse-mode');
  start('mouse');
});

// ---------- 鼠标兜底 ----------

canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'mouse') return;
  canvas.setPointerCapture(e.pointerId);
  pointer = { x: e.clientX, y: e.clientY, hand: e.shiftKey ? 'left' : 'right' };
});
canvas.addEventListener('pointermove', (e) => {
  if (mode !== 'mouse' || !pointer) return;
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.hand = e.shiftKey ? 'left' : 'right';
});
window.addEventListener('pointerup', () => {
  pointer = null;
  particles.dropTrail('mouse');
});
window.addEventListener('keydown', (e) => {
  if (mode === 'mouse' && e.code === 'Space') {
    e.preventDefault();
    spaceDown = true;
  }
  if (mode === 'mouse' && e.code === 'KeyS') sKeyDown = true;
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') spaceDown = false;
  if (e.code === 'KeyS') sKeyDown = false;
});

// ---------- HUD 按钮 ----------

const btnTheme = document.getElementById('btn-theme');
btnTheme.addEventListener('click', () => {
  theme = theme === 'day' ? 'night' : 'day';
  document.body.classList.toggle('theme-night', theme === 'night');
  document.body.classList.toggle('theme-day', theme === 'day');
  btnTheme.textContent = theme === 'day' ? '🌙 夜光' : '☀️ 白天';
  audio.setTheme(theme);
});

const btnMute = document.getElementById('btn-mute');
let muted = false;
btnMute.addEventListener('click', () => {
  muted = !muted;
  audio.setMuted(muted);
  btnMute.textContent = muted ? '🔇' : '🔊';
});

document.getElementById('btn-reset').addEventListener('click', () => {
  garden.reset();
  particles.reset();
  critters.reset();
  snow.reset();
});

// 直达入口（也用于冒烟测试）：?autostart=camera | mouse 跳过开始页，?theme=night 直接进夜光
const params = new URLSearchParams(location.search);
if (params.get('theme') === 'night') btnTheme.click();
const auto = params.get('autostart');
if (auto === 'mouse') document.getElementById('btn-mouse').click();
else if (auto) document.getElementById('btn-start').click();
