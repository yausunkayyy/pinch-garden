// 发光粒子 + 指尖拖尾。
// 日主题：彩色纸屑小点；夜主题：additive 光斑（萤火虫感）。

const DAY_COLORS = {
  grass: ['#3fae5a', '#67c97f', '#9bd977', '#2f8f4a'],
  flower: ['#f2699c', '#f7a25c', '#f4d35e', '#ef8fb4', '#e85d75'],
};
const NIGHT_COLORS = {
  grass: ['#58e88a', '#8ff7c0', '#3adfd0', '#c4ff7a'],
  flower: ['#ff7ab8', '#c98bff', '#7ad7ff', '#ffd97a', '#ff9de2'],
};

const MAX_PARTICLES = 600;
const TRAIL_MAX_AGE = 0.55; // 秒

function pick(arr) {
  return arr[(Math.random() * arr.length) | 0];
}

export function createParticles() {
  const parts = [];
  const trails = new Map(); // key: 'left' | 'right' | 'mouse' → [{x, y, t}]

  return {
    // kind: 'grass' | 'flower'；strength：捏住时每帧小量 1，破土瞬间给 8-12
    burst(x, y, kind, theme, strength = 1) {
      const colors = (theme === 'night' ? NIGHT_COLORS : DAY_COLORS)[kind];
      for (let i = 0; i < strength; i++) {
        if (parts.length >= MAX_PARTICLES) parts.shift();
        const a = Math.random() * Math.PI * 2;
        const sp = 40 + Math.random() * 160;
        parts.push({
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 60, // 微微向上飘
          life: 0,
          maxLife: 0.5 + Math.random() * 0.7,
          size: theme === 'night' ? 2.5 + Math.random() * 4 : 1.5 + Math.random() * 3,
          color: pick(colors),
          spin: Math.random() * Math.PI * 2,
        });
      }
    },

    trailPoint(id, x, y, now) {
      let list = trails.get(id);
      if (!list) { list = []; trails.set(id, list); }
      list.push({ x, y, t: now });
      while (list.length && now - list[0].t > TRAIL_MAX_AGE) list.shift();
    },

    dropTrail(id) {
      trails.delete(id);
    },

    update(dt) {
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life += dt;
        if (p.life >= p.maxLife) { parts.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 160 * dt;      // 重力
        p.vx *= 1 - 1.6 * dt;  // 空气阻尼
        p.spin += dt * 6;
      }
    },

    draw(ctx, theme, now) {
      // 指尖拖尾
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const list of trails.values()) {
        for (let i = 1; i < list.length; i++) {
          const age = (now - list[i].t) / TRAIL_MAX_AGE;
          ctx.strokeStyle = theme === 'night'
            ? `rgba(160, 220, 255, ${(1 - age) * 0.5})`
            : `rgba(255, 255, 255, ${(1 - age) * 0.55})`;
          ctx.lineWidth = (1 - age) * 3 + 0.5;
          ctx.beginPath();
          ctx.moveTo(list[i - 1].x, list[i - 1].y);
          ctx.lineTo(list[i].x, list[i].y);
          ctx.stroke();
        }
      }
      ctx.restore();

      // 粒子
      ctx.save();
      if (theme === 'night') ctx.globalCompositeOperation = 'lighter';
      for (const p of parts) {
        const k = 1 - p.life / p.maxLife;
        if (theme === 'night') {
          const r = p.size * (0.6 + k);
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3);
          grad.addColorStop(0, p.color);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = k * 0.9;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 3, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.globalAlpha = k;
          ctx.fillStyle = p.color;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.spin);
          ctx.fillRect(-p.size, -p.size * 0.6, p.size * 2, p.size * 1.2);
          ctx.restore();
        }
      }
      ctx.restore();
    },

    reset() {
      parts.length = 0;
      trails.clear();
    },
  };
}
