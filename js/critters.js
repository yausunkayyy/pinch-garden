// 小蜜蜂和小虫子：张嘴时从嘴巴位置飞出来，在花园里游荡，偏爱围着开好的花打转。
// 同屏数量到达上限后，最老的一只会自己飞出屏幕让位——张嘴永远能放出新的。

const MAX_CRITTERS = 40;
const HARD_CAP = 60; // 含正在飞走的，防止极端情况堆积

function rand(a, b) {
  return a + Math.random() * (b - a);
}

export function createCritters() {
  const critters = [];

  function newTarget(c, W, H, flowerHeads) {
    // 六成概率去找一朵花，其余随机逛
    if (flowerHeads.length && Math.random() < 0.6) {
      const f = flowerHeads[(Math.random() * flowerHeads.length) | 0];
      c.tx = f.x + rand(-30, 30);
      c.ty = f.y + rand(-40, 10);
    } else {
      c.tx = rand(W * 0.1, W * 0.9);
      c.ty = rand(H * 0.15, H * 0.75);
    }
    c.retarget = rand(1.5, 3.5);
  }

  return {
    count() { return critters.length; },

    spawn(x, y) {
      if (critters.length >= HARD_CAP) return null;
      if (critters.filter((c) => !c.leaving).length >= MAX_CRITTERS) {
        // 请最老的一只飞出屏幕顶部
        const oldest = critters.find((c) => !c.leaving);
        if (oldest) {
          oldest.leaving = true;
          oldest.tx = oldest.x + (Math.random() < 0.5 ? -200 : 200);
          oldest.ty = -120;
          oldest.retarget = Infinity;
        }
      }
      const kind = Math.random() < 0.6 ? 'bee' : 'ladybug';
      const a = rand(-Math.PI * 0.9, -Math.PI * 0.1); // 向上扇形飞出
      const sp = rand(120, 240);
      const c = {
        kind, x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: kind === 'bee' ? rand(7, 10) : rand(6, 8),
        phase: rand(0, Math.PI * 2),
        tx: x, ty: y, retarget: 0.6,
      };
      critters.push(c);
      return c;
    },

    update(dt, W, H, flowerHeads) {
      for (let i = critters.length - 1; i >= 0; i--) {
        const c = critters[i];
        if (c.leaving && c.y < -60) { critters.splice(i, 1); continue; }
        c.retarget -= dt;
        if (c.retarget <= 0) newTarget(c, W, H, flowerHeads);

        const speed = c.kind === 'bee' ? 130 : 80;
        const dx = c.tx - c.x;
        const dy = c.ty - c.y;
        const d = Math.hypot(dx, dy) || 1;
        c.vx += (dx / d) * speed * 2.2 * dt;
        c.vy += (dy / d) * speed * 2.2 * dt;

        // 限速 + 飞行抖动
        const v = Math.hypot(c.vx, c.vy) || 1;
        const cap = speed * 1.6;
        if (v > cap) { c.vx = (c.vx / v) * cap; c.vy = (c.vy / v) * cap; }
        c.x += c.vx * dt + Math.sin(performance.now() / 90 + c.phase) * 0.8;
        c.y += c.vy * dt + Math.cos(performance.now() / 70 + c.phase) * 0.8;

        // 别飞出屏幕（正在离场的除外）
        if (!c.leaving) {
          if (c.x < 10) { c.x = 10; c.vx = Math.abs(c.vx); }
          if (c.x > W - 10) { c.x = W - 10; c.vx = -Math.abs(c.vx); }
          if (c.y < 10) { c.y = 10; c.vy = Math.abs(c.vy); }
          if (c.y > H - 20) { c.y = H - 20; c.vy = -Math.abs(c.vy); }
        }
      }
    },

    draw(ctx, theme, t) {
      for (const c of critters) {
        const ang = Math.atan2(c.vy, c.vx);
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(ang + (Math.cos(ang) < 0 ? Math.PI : 0)); // 保持不倒挂
        if (Math.cos(ang) < 0) ctx.scale(-1, 1);
        const s = c.size;

        if (theme === 'night') {
          ctx.shadowColor = c.kind === 'bee' ? '#ffd97a' : '#ff9d9d';
          ctx.shadowBlur = 12;
        }

        if (c.kind === 'bee') {
          // 翅膀（扇动）
          const flap = Math.sin(t * 40 + c.phase) * 0.5 + 0.7;
          ctx.fillStyle = theme === 'night' ? 'rgba(200, 230, 255, 0.6)' : 'rgba(255, 255, 255, 0.75)';
          ctx.beginPath();
          ctx.ellipse(-s * 0.1, -s * 0.7 * flap, s * 0.5, s * 0.85 * flap, -0.4, 0, Math.PI * 2);
          ctx.fill();
          // 身体：黄底黑条纹
          ctx.fillStyle = '#f4c94e';
          ctx.beginPath();
          ctx.ellipse(0, 0, s, s * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(0, 0, s, s * 0.62, 0, 0, Math.PI * 2);
          ctx.clip();
          ctx.fillStyle = '#2b2313';
          ctx.fillRect(-s * 0.35, -s, s * 0.28, s * 2);
          ctx.fillRect(s * 0.25, -s, s * 0.28, s * 2);
          ctx.restore();
          // 头
          ctx.fillStyle = '#2b2313';
          ctx.beginPath();
          ctx.arc(s * 0.95, -s * 0.05, s * 0.3, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // 瓢虫：红壳黑点
          ctx.fillStyle = '#e0483e';
          ctx.beginPath();
          ctx.ellipse(0, 0, s, s * 0.8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(43, 35, 19, 0.85)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-s * 0.2, -s * 0.8);
          ctx.lineTo(-s * 0.2, s * 0.8);
          ctx.stroke();
          ctx.fillStyle = '#2b2313';
          for (const [dx, dy] of [[-0.55, -0.3], [-0.5, 0.35], [0.15, -0.35], [0.2, 0.3]]) {
            ctx.beginPath();
            ctx.arc(dx * s, dy * s, s * 0.14, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.beginPath();
          ctx.arc(s * 0.9, 0, s * 0.32, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    },

    reset() {
      critters.length = 0;
    },
  };
}
