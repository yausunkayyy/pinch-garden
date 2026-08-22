// 雪：展开手掌时漫天飘落。强度 0..1 平滑渐入渐出（单手半雪，双手全雪），
// 雪花有大小层次和左右摇摆，夜主题带发光。

const MAX_FLAKES = 320;

function rand(a, b) {
  return a + Math.random() * (b - a);
}

export function createSnow() {
  const flakes = [];
  let intensity = 0;   // 平滑后的实际强度
  let target = 0;
  let spawnAcc = 0;

  return {
    intensity() { return intensity; },

    // 每帧设置目标强度（0 / 0.5 / 1）
    setTarget(v) {
      target = v;
    },

    update(dt, W, H) {
      intensity += (target - intensity) * Math.min(1, dt * (target > intensity ? 3 : 1.2));

      // 按强度生成新雪花
      if (intensity > 0.02 && flakes.length < MAX_FLAKES) {
        spawnAcc += dt * intensity * 150;
        while (spawnAcc >= 1) {
          spawnAcc -= 1;
          const depth = Math.random(); // 0 远 1 近：近的大、快、清晰
          flakes.push({
            x: rand(-40, W + 40),
            y: rand(-30, -6),
            r: 1 + depth * 2.8,
            vy: 34 + depth * 66,
            drift: rand(-14, 14),
            phase: rand(0, Math.PI * 2),
            swayAmp: rand(8, 26),
            alpha: 0.45 + depth * 0.5,
          });
        }
      }

      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        f.y += f.vy * dt;
        f.x += f.drift * dt;
        if (f.y > H + 10) flakes.splice(i, 1);
      }
    },

    draw(ctx, theme, t, H) {
      if (!flakes.length) return;
      ctx.save();
      if (theme === 'night') {
        ctx.shadowColor = 'rgba(210, 235, 255, 0.9)';
        ctx.shadowBlur = 6;
      }
      for (const f of flakes) {
        const sway = Math.sin(t * 1.3 + f.phase) * f.swayAmp;
        // 落到底部前渐渐化掉
        const melt = f.y > H - 60 ? Math.max(0, (H - f.y) / 60) : 1;
        ctx.globalAlpha = f.alpha * melt;
        ctx.fillStyle = theme === 'night' ? '#e8f4ff' : '#ffffff';
        ctx.beginPath();
        ctx.arc(f.x + sway, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },

    reset() {
      flakes.length = 0;
      intensity = 0;
      target = 0;
    },
  };
}
