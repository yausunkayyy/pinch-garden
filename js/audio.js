// 五声音阶实时合成器：日主题 = 木琴拨弦，夜主题 = 玻璃铃 + 延迟回声。
// 全部用振荡器现场合成，不加载任何音频文件。

const PENTATONIC = [0, 2, 4, 7, 9]; // C 大调五声音阶（宫商角徵羽）
const BASE_MIDI = 60;               // C4
const OCTAVES = 3;

function midiToFreq(m) {
  return 440 * 2 ** ((m - 69) / 12);
}

export function createAudio() {
  let ctx = null;
  let master = null;
  let wet = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();

      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(ctx.destination);

      // 简易回声：delay + 反馈 + 低通，夜主题加大湿声让铃音有空灵尾巴
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.27;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.34;
      const damp = ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 2200;

      wet = ctx.createGain();
      wet.gain.value = 0.12;
      wet.connect(delay);
      delay.connect(damp);
      damp.connect(feedback);
      feedback.connect(delay);
      damp.connect(master);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  // height01：0 = 屏幕底部，1 = 顶部；手举得越高音越高
  function noteFor(height01) {
    const steps = PENTATONIC.length * OCTAVES;
    const idx = Math.max(0, Math.min(steps - 1, Math.round(height01 * (steps - 1))));
    const oct = Math.floor(idx / PENTATONIC.length);
    return BASE_MIDI + oct * 12 + PENTATONIC[idx % PENTATONIC.length];
  }

  function pluck(freq, pan, brightness) {
    const t = ctx.currentTime;
    const out = ctx.createGain();
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    out.connect(panner);
    panner.connect(master);
    panner.connect(wet);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = freq * 2;

    const g2 = ctx.createGain();
    g2.gain.value = brightness * 0.35;
    osc2.connect(g2);
    g2.connect(out);
    osc.connect(out);

    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.5, t + 0.008);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);

    osc.start(t); osc2.start(t);
    osc.stop(t + 0.4); osc2.stop(t + 0.4);
  }

  function bell(freq, pan) {
    const t = ctx.currentTime;
    const out = ctx.createGain();
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    out.connect(panner);
    panner.connect(master);
    panner.connect(wet);

    // 玻璃铃：基音 + 非整数泛音（2.76x）营造金属/玻璃质感
    const partials = [
      [1, 0.5],
      [2.76, 0.22],
      [5.4, 0.08],
    ];
    for (const [ratio, amp] of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq * ratio;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(amp, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4 / ratio);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 1.6);
    }
    out.gain.value = 0.55;
  }

  return {
    // 需要在用户手势里调用一次以解锁 AudioContext
    unlock() { ensure(); },

    setMuted(v) {
      muted = v;
      if (master) master.gain.value = v ? 0 : 0.85;
    },

    setTheme(theme) {
      if (!wet) return;
      wet.gain.value = theme === 'night' ? 0.34 : 0.12;
    },

    // hand: 'left' | 'right'；x01 用于声像左右
    playNote({ height01, x01, hand, theme }) {
      if (muted) return;
      ensure();
      const freq = midiToFreq(noteFor(height01));
      const pan = (x01 - 0.5) * 1.2;
      if (theme === 'night') {
        bell(freq, pan);
      } else {
        pluck(freq, pan, hand === 'right' ? 1 : 0.4);
      }
    },

    // 飘雪时偶尔叮一下的风铃：很轻的高音正弦长尾
    playChime() {
      if (muted) return;
      ensure();
      const deg = PENTATONIC[(Math.random() * PENTATONIC.length) | 0];
      const freq = midiToFreq(BASE_MIDI + 24 + deg);
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.06, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      osc.connect(g);
      g.connect(master);
      g.connect(wet);
      osc.start(t);
      osc.stop(t + 1.7);
    },

    // 小蜜蜂飞出时的嗡嗡声：锯齿波 + 带通滤波 + 下滑音，音量压得很低
    playBuzz(x01 = 0.5) {
      if (muted) return;
      ensure();
      const t = ctx.currentTime;
      const out = ctx.createGain();
      const panner = ctx.createStereoPanner();
      panner.pan.value = (x01 - 0.5) * 1.2;
      out.connect(panner);
      panner.connect(master);

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150 + Math.random() * 70, t);
      osc.frequency.exponentialRampToValueAtTime(90, t + 0.35);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 320;
      bp.Q.value = 2;
      osc.connect(bp);
      bp.connect(out);

      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(0.12, t + 0.03);
      out.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      osc.start(t);
      osc.stop(t + 0.45);
    },

    // 种满花园时的上行琶音庆祝
    playCelebration(theme) {
      if (muted) return;
      ensure();
      const steps = [0, 1, 2, 3, 4, 5, 7, 9];
      steps.forEach((s, i) => {
        setTimeout(() => {
          if (muted) return;
          const midi = BASE_MIDI + 12 + PENTATONIC[s % 5] + Math.floor(s / 5) * 12;
          const freq = midiToFreq(midi);
          if (theme === 'night') bell(freq, (i / steps.length) - 0.5);
          else pluck(freq, (i / steps.length) - 0.5, 1);
        }, i * 110);
      });
    },
  };
}
