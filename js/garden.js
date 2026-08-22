// 花园：草与花的生长、摇摆、进度统计，以及种满后的天空庆祝层。
// 日主题 = 扁平插画风（参考视频）；夜主题 = 发光描边 + 星空萤火虫。

const GRASS_TARGET = 110;
const FLOWER_TARGET = 26;
const GRASS_INTERVAL = 130;   // 捏住时的破土间隔 ms
const FLOWER_INTERVAL = 260;
const MAX_EXTRA = 1.6;        // 超过目标数 1.6 倍后不再新增，避免无限堆积

const DAY = {
  grassStem: ['#2f9e4f', '#3fae5a', '#57bd6b', '#27824a'],
  flowerPetal: ['#f2699c', '#f7a25c', '#ef8fb4', '#e85d75', '#f4a9c0'],
  flowerCore: '#f4d35e',
  stem: '#3fae5a',
  sky: ['#9ed8f5', '#cfeaf8'],
  cloud: 'rgba(255,255,255,0.92)',
  bird: '#2a3140',
};
const NIGHT = {
  grassStem: ['#58e88a', '#3adfd0', '#8ff7c0', '#46c97a'],
  flowerPetal: ['#ff7ab8', '#c98bff', '#7ad7ff', '#ff9de2', '#ffd97a'],
  flowerCore: '#fff3b0',
  stem: '#46c97a',
  sky: ['#0a1030', '#1a2a55'],
  star: 'rgba(240, 246, 255, 0.9)',
  firefly: '#ffe08a',
};

function rand(a, b) {
  return a + Math.random() * (b - a);
}
function pick(arr) {
  return arr[(Math.random() * arr.length) | 0];
}
function easeOutBack(t) {
  const c = 1.70158;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
}

export function createGarden() {
  let plants = [];
  let lastSpawn = { left: 0, right: 0, 'mouse-left': 0, 'mouse-right': 0 };
  let counts = { grass: 0, flower: 0 };
  let skyAlpha = 0;
  let celebrated = false;
  let clouds = null;
  let stars = null;
  let fireflies = null;

  function makePlant(type, x) {
    const grow = type === 'grass'
      ? { h: rand(70, 210), w: rand(3, 5) }
      : { h: rand(110, 250), w: rand(4, 6), petals: (6 + Math.random() * 3) | 0, r: rand(22, 42) };
    return {
      type, x,
      ...grow,
      growth: 0,
      phase: rand(0, Math.PI * 2),
      swayAmp: rand(0.5, 1),
      stemIdx: (Math.random() * 4) | 0,
      petalIdx: (Math.random() * 5) | 0,
      lean: rand(-0.25, 0.25),
    };
  }

  function ensureSkyProps(w, h) {
    if (!clouds) {
      clouds = Array.from({ length: 6 }, () => ({
        x: rand(0, 1), y: rand(0.06, 0.4), s: rand(0.6, 1.4), v: rand(0.004, 0.012),
      }));
      stars = Array.from({ length: 90 }, () => ({
        x: rand(0, 1), y: rand(0, 0.75), r: rand(0.5, 1.8), tw: rand(0, Math.PI * 2),
      }));
      fireflies = Array.from({ length: 22 }, () => ({
        x: rand(0, 1), y: rand(0.3, 0.9), p: rand(0, Math.PI * 2), v: rand(0.01, 0.03),
      }));
      // 天上的鸟群（日主题）
      clouds.birds = Array.from({ length: 12 }, () => ({
        x: rand(0, 1), y: rand(0.05, 0.35), v: rand(0.015, 0.04), f: rand(0, Math.PI * 2),
      }));
    }
  }

  function drawGrass(ctx, p, groundY, t, theme, palette) {
    const g = Math.min(1, p.growth);
    const h = p.h * (g < 1 ? easeOutBack(g) : 1);
    const sway = Math.sin(t * 1.4 + p.phase) * p.swayAmp * 8 * g;
    const tipX = p.x + p.lean * h + sway;
    const tipY = groundY - h;
    const color = palette.grassStem[p.stemIdx];

    ctx.strokeStyle = color;
    ctx.lineWidth = p.w * (0.6 + 0.4 * g);
    ctx.lineCap = 'round';
    if (theme === 'night') {
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
    }
    ctx.beginPath();
    ctx.moveTo(p.x, groundY);
    ctx.quadraticCurveTo(p.x + sway * 0.3, groundY - h * 0.55, tipX, tipY);
    ctx.stroke();

    // 一片侧叶
    if (g > 0.5) {
      const leafG = (g - 0.5) / 0.5;
      const ly = groundY - h * 0.45;
      ctx.lineWidth = p.w * 0.7;
      ctx.beginPath();
      ctx.moveTo(p.x + sway * 0.15, ly);
      ctx.quadraticCurveTo(
        p.x + 14 * p.swayAmp * leafG + sway * 0.2, ly - 6,
        p.x + 22 * p.swayAmp * leafG + sway * 0.25, ly - 18 * leafG
      );
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }

  function drawFlower(ctx, p, groundY, t, theme, palette) {
    const g = Math.min(1, p.growth);
    const stemG = Math.min(1, g / 0.6);            // 前 60% 长茎
    const headG = g < 0.6 ? 0 : (g - 0.6) / 0.4;   // 后 40% 开花
    const h = p.h * stemG;
    const sway = Math.sin(t * 1.1 + p.phase) * p.swayAmp * 6 * stemG;
    const headX = p.x + p.lean * h + sway;
    const headY = groundY - h;

    // 茎
    ctx.strokeStyle = palette.stem;
    ctx.lineWidth = p.w;
    ctx.lineCap = 'round';
    if (theme === 'night') {
      ctx.shadowColor = palette.stem;
      ctx.shadowBlur = 6;
    }
    ctx.beginPath();
    ctx.moveTo(p.x, groundY);
    ctx.quadraticCurveTo(p.x + sway * 0.4, groundY - h * 0.5, headX, headY);
    ctx.stroke();

    // 两片叶子
    if (stemG > 0.4) {
      const ly = groundY - h * 0.35;
      ctx.beginPath();
      ctx.ellipse(p.x - 10, ly, 11 * stemG, 4.5 * stemG, -0.6, 0, Math.PI * 2);
      ctx.ellipse(p.x + 10, ly - 12, 11 * stemG, 4.5 * stemG, 0.6, 0, Math.PI * 2);
      ctx.fillStyle = palette.stem;
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    // 花头
    if (headG > 0) {
      const scale = easeOutBack(Math.min(1, headG));
      const r = p.r * scale;
      const petal = palette.flowerPetal[p.petalIdx];
      ctx.save();
      ctx.translate(headX, headY);
      ctx.rotate(Math.sin(t * 0.9 + p.phase) * 0.06);
      if (theme === 'night') {
        ctx.shadowColor = petal;
        ctx.shadowBlur = 16;
      }
      ctx.fillStyle = petal;
      for (let i = 0; i < p.petals; i++) {
        const a = (i / p.petals) * Math.PI * 2 + p.phase;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.5, r * 0.26, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.fillStyle = palette.flowerCore;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  return {
    // 捏住期间反复调用；到间隔才真正破土，返回新植物（供触发音符/粒子），否则返回 null
    tryGrow(hand, x, nowMs) {
      const type = hand === 'left' ? 'grass' : 'flower';
      const interval = type === 'grass' ? GRASS_INTERVAL : FLOWER_INTERVAL;
      const target = type === 'grass' ? GRASS_TARGET : FLOWER_TARGET;
      if (nowMs - (lastSpawn[hand] || 0) < interval) return null;
      if (counts[type] >= target * MAX_EXTRA) return null;
      lastSpawn[hand] = nowMs;

      const jitter = type === 'grass' ? 46 : 70;
      const plant = makePlant(type, x + rand(-jitter, jitter));
      plants.push(plant);
      counts[type]++;
      return plant;
    },

    // 直接种一株（跳过破土间隔），用于 ?demo 预览
    seed(type, x) {
      plants.push(makePlant(type, x));
      counts[type]++;
    },

    // 已开好的花头位置（给小蜜蜂当目标）
    flowerHeads(canvasH) {
      const groundY = canvasH - 6;
      return plants
        .filter((p) => p.type === 'flower' && p.growth > 0.75)
        .map((p) => ({ x: p.x + p.lean * p.h, y: groundY - p.h }));
    },

    progress() {
      return {
        grass: Math.min(1, counts.grass / GRASS_TARGET),
        flower: Math.min(1, counts.flower / FLOWER_TARGET),
      };
    },

    // 双双种满且尚未庆祝时返回 true（只返回一次，用于触发庆祝音）
    checkCelebration() {
      const p = this.progress();
      if (!celebrated && p.grass >= 1 && p.flower >= 1) {
        celebrated = true;
        return true;
      }
      return false;
    },

    update(dt) {
      for (const p of plants) {
        if (p.growth < 1) p.growth = Math.min(1, p.growth + dt / 0.9);
      }
      const target = celebrated ? 1 : 0;
      skyAlpha += (target - skyAlpha) * Math.min(1, dt * 1.2);
    },

    drawSky(ctx, w, h, t, theme) {
      if (skyAlpha < 0.01) return;
      ensureSkyProps(w, h);
      const palette = theme === 'night' ? NIGHT : DAY;
      ctx.save();
      ctx.globalAlpha = skyAlpha * (theme === 'night' ? 0.88 : 0.82);
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, palette.sky[0]);
      grad.addColorStop(1, palette.sky[1]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = skyAlpha;

      if (theme === 'night') {
        for (const s of stars) {
          ctx.globalAlpha = skyAlpha * (0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + s.tw)));
          ctx.fillStyle = NIGHT.star;
          ctx.beginPath();
          ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'lighter';
        for (const f of fireflies) {
          f.x = (f.x + f.v * 0.016) % 1;
          const fy = f.y + Math.sin(t * 0.8 + f.p) * 0.03;
          const glow = 0.35 + 0.65 * Math.abs(Math.sin(t * 2 + f.p));
          ctx.globalAlpha = skyAlpha * glow;
          const g2 = ctx.createRadialGradient(f.x * w, fy * h, 0, f.x * w, fy * h, 14);
          g2.addColorStop(0, NIGHT.firefly);
          g2.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g2;
          ctx.beginPath();
          ctx.arc(f.x * w, fy * h, 14, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        for (const c of clouds) {
          c.x = (c.x + c.v * 0.016) % 1.3;
          const cx = c.x * w - w * 0.15;
          const cy = c.y * h;
          ctx.fillStyle = DAY.cloud;
          for (const [dx, dy, r] of [[0, 0, 34], [28, 6, 26], [-30, 8, 24], [8, -14, 24]]) {
            ctx.beginPath();
            ctx.arc(cx + dx * c.s, cy + dy * c.s, r * c.s, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.strokeStyle = DAY.bird;
        ctx.lineWidth = 1.6;
        for (const b of clouds.birds) {
          b.x = (b.x + b.v * 0.016) % 1.1;
          const bx = b.x * w;
          const by = b.y * h + Math.sin(t * 2 + b.f) * 4;
          const flap = Math.sin(t * 8 + b.f) * 4;
          ctx.beginPath();
          ctx.moveTo(bx - 7, by + flap * 0.4);
          ctx.quadraticCurveTo(bx - 3, by - 4 - flap, bx, by);
          ctx.quadraticCurveTo(bx + 3, by - 4 - flap, bx + 7, by + flap * 0.4);
          ctx.stroke();
        }
      }
      ctx.restore();
    },

    drawPlants(ctx, w, h, t, theme) {
      const palette = theme === 'night' ? NIGHT : DAY;
      const groundY = h - 6;
      for (const p of plants) {
        if (p.type === 'grass') drawGrass(ctx, p, groundY, t, theme, palette);
      }
      for (const p of plants) {
        if (p.type === 'flower') drawFlower(ctx, p, groundY, t, theme, palette);
      }
    },

    reset() {
      plants = [];
      counts = { grass: 0, flower: 0 };
      lastSpawn = { left: 0, right: 0, 'mouse-left': 0, 'mouse-right': 0 };
      skyAlpha = 0;
      celebrated = false;
    },
  };
}
