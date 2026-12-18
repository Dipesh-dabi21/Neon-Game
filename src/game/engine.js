// Neon Dash engine: pure canvas, no assets (everything is drawn / synthesised),
// so the build stays tiny and loads instantly.

const W = 400;   // logical width
const H = 700;   // logical height
const PLAYER_Y = 590;
const PLAYER_R = 15;

const rand = (a, b) => a + Math.random() * (b - a);

export class Game {
  constructor(canvas, hooks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hooks = hooks; // onScore, onCombo, onPower, onGameOver
    this.state = 'idle'; // idle | playing | over
    this.muted = false;
    this.audio = null;
    this.keys = { left: false, right: false };
    this.stars = Array.from({ length: 60 }, () => ({
      x: rand(0, W), y: rand(0, H), z: rand(0.3, 1),
    }));
    this.last = 0;
    this.raf = 0;
    this.scale = 1;
    this.offX = 0;
    this.offY = 0;
    this.reset();
    this._bind();
    this.resize();
    this.raf = requestAnimationFrame(this._loop);
  }

  reset() {
    this.px = W / 2;
    this.tx = W / 2;
    this.time = 0;
    this.dist = 0;
    this.bonus = 0;
    this.coins = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.shield = 0;   // seconds left
    this.magnet = 0;   // seconds left
    this.hazards = [];
    this.pickups = [];
    this.particles = [];
    this.texts = [];
    this.spawnT = 0.6;
    this.coinT = 1.2;
    this.powerT = 12;
    this.shake = 0;
    this.lastScore = -1;
    this.trail = [];
  }

  // ---------- lifecycle ----------
  start() {
    this._audioInit();
    this.reset();
    this.state = 'playing';
    this._emitScore(true);
    this.hooks.onCombo?.(1);
    this.hooks.onPower?.({ shield: 0, magnet: 0 });
  }

  /** Continue after a rewarded ad: wipe the screen, grant a shield. */
  revive() {
    this.hazards = [];
    this.shield = 4;
    this.shake = 0;
    this.state = 'playing';
    this._burst(this.px, PLAYER_Y, '#46f0ff', 30, 220);
    this._sfx('power');
  }

  pause() { if (this.state === 'playing') this._paused = true; }
  resume() { this._paused = false; this.last = performance.now(); }

  setMuted(m) {
    this.muted = m;
    if (this.audio) this.audio.master.gain.value = m ? 0 : 0.5;
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this._unbind();
  }

  get score() { return Math.floor(this.dist / 12) + this.bonus; }

  // ---------- input ----------
  _bind() {
    this._onMove = (e) => {
      const r = this.canvas.getBoundingClientRect();
      const x = ((e.clientX - r.left) - this.offX) / this.scale;
      this.tx = Math.max(PLAYER_R, Math.min(W - PLAYER_R, x));
    };
    this._onKeyDown = (e) => {
      if (['ArrowLeft', 'a', 'A'].includes(e.key)) this.keys.left = true;
      if (['ArrowRight', 'd', 'D'].includes(e.key)) this.keys.right = true;
      if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault();
    };
    this._onKeyUp = (e) => {
      if (['ArrowLeft', 'a', 'A'].includes(e.key)) this.keys.left = false;
      if (['ArrowRight', 'd', 'D'].includes(e.key)) this.keys.right = false;
    };
    this._onResize = () => this.resize();
    this.canvas.addEventListener('pointermove', this._onMove);
    this.canvas.addEventListener('pointerdown', this._onMove);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('resize', this._onResize);
  }

  _unbind() {
    this.canvas.removeEventListener('pointermove', this._onMove);
    this.canvas.removeEventListener('pointerdown', this._onMove);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('resize', this._onResize);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = this.canvas.clientWidth || 400;
    const ch = this.canvas.clientHeight || 700;
    this.canvas.width = Math.floor(cw * dpr);
    this.canvas.height = Math.floor(ch * dpr);
    this.dpr = dpr;
    this.scale = Math.min(cw / W, ch / H);
    this.offX = (cw - W * this.scale) / 2;
    this.offY = (ch - H * this.scale) / 2;
  }

  // ---------- audio (tiny synth, no files) ----------
  _audioInit() {
    if (this.audio) {
      if (this.audio.ctx.state === 'suspended') this.audio.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.5;
      master.connect(ctx.destination);
      this.audio = { ctx, master };
    } catch {}
  }

  _sfx(kind) {
    if (!this.audio || this.muted) return;
    const { ctx, master } = this.audio;
    const t = ctx.currentTime;
    const tone = (type, f0, f1, dur, vol = 0.18) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + dur + 0.02);
    };
    if (kind === 'coin') tone('sine', 700 + this.combo * 90, 1400 + this.combo * 120, 0.12);
    else if (kind === 'near') tone('triangle', 500, 900, 0.1, 0.12);
    else if (kind === 'power') { tone('square', 300, 900, 0.25, 0.12); }
    else if (kind === 'shield') tone('sawtooth', 400, 100, 0.3, 0.15);
    else if (kind === 'die') { tone('sawtooth', 300, 40, 0.6, 0.25); tone('square', 120, 30, 0.5, 0.15); }
  }

  // ---------- effects ----------
  _burst(x, y, color, n = 14, speed = 160) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = rand(speed * 0.3, speed);
      this.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: rand(0.35, 0.8), max: 0.8, color, r: rand(1.5, 3.5),
      });
    }
  }

  _float(text, x, y, color = '#fff') {
    this.texts.push({ text, x, y, life: 0.9, color });
  }

  _emitScore(force) {
    const s = this.score;
    if (force || s !== this.lastScore) {
      this.lastScore = s;
      this.hooks.onScore?.(s, this.coins);
    }
  }

  // ---------- spawning ----------
  _difficulty() {
    // 0 at start, ramps to 1 around 2 minutes
    return Math.min(1, this.time / 120);
  }

  _spawnHazard() {
    const d = this._difficulty();
    const roll = Math.random();
    if (roll < 0.62) {
      const w = rand(40, 70 + d * 50);
      this.hazards.push({
        kind: 'block', x: rand(w / 2, W - w / 2), y: -30, w, h: rand(22, 34), vy: 0, seen: false,
      });
    } else if (roll < 0.88) {
      this.hazards.push({
        kind: 'saw', x: rand(40, W - 40), y: -30, r: rand(16, 24), base: 0,
        phase: rand(0, 6.28), amp: rand(30, 90), spin: 0, seen: false,
      });
      this.hazards[this.hazards.length - 1].base = this.hazards[this.hazards.length - 1].x;
    } else {
      // gate: a wall with a gap you must thread
      const gap = 110 - d * 25;
      const gx = rand(gap / 2 + 10, W - gap / 2 - 10);
      this.hazards.push({ kind: 'block', x: (gx - gap / 2) / 2, y: -30, w: gx - gap / 2, h: 22, seen: false });
      this.hazards.push({
        kind: 'block', x: (gx + gap / 2 + W) / 2, y: -30, w: W - (gx + gap / 2), h: 22, seen: false,
      });
    }
  }

  _spawnCoins() {
    const pattern = Math.random();
    const cx = rand(60, W - 60);
    const n = 5;
    for (let i = 0; i < n; i++) {
      let x = cx;
      if (pattern < 0.4) x = cx + Math.sin(i * 0.9) * 40;
      else if (pattern < 0.7) x = cx + (i - 2) * 22;
      this.pickups.push({ kind: 'coin', x: Math.max(20, Math.min(W - 20, x)), y: -20 - i * 34, r: 8 });
    }
  }

  _spawnPower() {
    const kind = Math.random() < 0.5 ? 'shield' : 'magnet';
    this.pickups.push({ kind, x: rand(40, W - 40), y: -30, r: 13 });
  }

  // ---------- update ----------
  _update(dt) {
    this.time += dt;
    const d = this._difficulty();
    const speed = 230 + d * 330; // px/s fall speed
    this.dist += speed * dt;

    // movement: pointer target + keyboard
    const kx = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
    if (kx) this.tx = Math.max(PLAYER_R, Math.min(W - PLAYER_R, this.tx + kx * 520 * dt));
    this.px += (this.tx - this.px) * Math.min(1, dt * 16);
    this.trail.push({ x: this.px, y: PLAYER_Y });
    if (this.trail.length > 10) this.trail.shift();

    // timers
    this.comboTimer -= dt;
    if (this.comboTimer <= 0 && this.combo > 1) {
      this.combo = 1;
      this.hooks.onCombo?.(1);
    }
    if (this.shield > 0) this.shield = Math.max(0, this.shield - dt);
    if (this.magnet > 0) this.magnet = Math.max(0, this.magnet - dt);
    this.hooks.onPower?.({ shield: this.shield, magnet: this.magnet });

    // spawning
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this._spawnHazard();
      this.spawnT = Math.max(0.32, 0.95 - d * 0.6) * rand(0.8, 1.2);
    }
    this.coinT -= dt;
    if (this.coinT <= 0) { this._spawnCoins(); this.coinT = rand(2.2, 3.6); }
    this.powerT -= dt;
    if (this.powerT <= 0) { this._spawnPower(); this.powerT = rand(14, 22); }

    // hazards
    for (const h of this.hazards) {
      h.y += speed * dt;
      if (h.kind === 'saw') {
        h.phase += dt * 2.2;
        h.x = h.base + Math.sin(h.phase) * h.amp;
        h.x = Math.max(h.r, Math.min(W - h.r, h.x));
        h.spin += dt * 9;
      }
    }

    // pickups
    for (const p of this.pickups) {
      p.y += speed * dt;
      if (this.magnet > 0 && p.kind === 'coin') {
        const dx = this.px - p.x, dy = PLAYER_Y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 190) { p.x += (dx / dist) * 520 * dt; p.y += (dy / dist) * 520 * dt; }
      }
    }

    // collisions: hazards
    for (const h of this.hazards) {
      let hit = false;
      let gap = 999; // distance to hazard edge for near-miss
      if (h.kind === 'block') {
        const cx = Math.max(h.x - h.w / 2, Math.min(this.px, h.x + h.w / 2));
        const cy = Math.max(h.y - h.h / 2, Math.min(PLAYER_Y, h.y + h.h / 2));
        gap = Math.hypot(this.px - cx, PLAYER_Y - cy) - PLAYER_R;
      } else {
        gap = Math.hypot(this.px - h.x, PLAYER_Y - h.y) - PLAYER_R - h.r * 0.85;
      }
      hit = gap < 0;
      if (hit) {
        if (this.shield > 0) {
          this.shield = 0;
          h.dead = true;
          this.shake = 10;
          this._burst(h.x, h.y, '#46f0ff', 24, 260);
          this._float('SHIELD!', this.px, PLAYER_Y - 30, '#46f0ff');
          this._sfx('shield');
        } else {
          this._die();
          return;
        }
      } else if (!h.seen && h.y > PLAYER_Y - 6) {
        h.seen = true;
        // near miss when we threaded past very close to the hazard
        if (gap < 14 && Math.abs(h.y - PLAYER_Y) < 60) {
          const pts = 25 * this.combo;
          this.bonus += pts;
          this._float('CLOSE! +' + pts, this.px, PLAYER_Y - 40, '#ffd84a');
          this._burst(this.px, PLAYER_Y, '#ffd84a', 8, 120);
          this._sfx('near');
          this._bumpCombo(0.6);
        }
      }
    }

    // collisions: pickups
    for (const p of this.pickups) {
      if (Math.hypot(this.px - p.x, PLAYER_Y - p.y) < PLAYER_R + p.r) {
        p.dead = true;
        if (p.kind === 'coin') {
          this.coins++;
          const pts = 10 * this.combo;
          this.bonus += pts;
          this._bumpCombo(1);
          this._float('+' + pts, p.x, p.y - 10, '#ffd84a');
          this._burst(p.x, p.y, '#ffd84a', 6, 110);
          this._sfx('coin');
        } else if (p.kind === 'shield') {
          this.shield = 8;
          this._float('SHIELD', p.x, p.y - 10, '#46f0ff');
          this._burst(p.x, p.y, '#46f0ff', 18, 180);
          this._sfx('power');
        } else {
          this.magnet = 8;
          this._float('MAGNET', p.x, p.y - 10, '#ff5cf0');
          this._burst(p.x, p.y, '#ff5cf0', 18, 180);
          this._sfx('power');
        }
      }
    }

    this.hazards = this.hazards.filter((h) => !h.dead && h.y < H + 80);
    this.pickups = this.pickups.filter((p) => !p.dead && p.y < H + 40);
    this._emitScore();
  }

  _bumpCombo(amount) {
    this._comboProgress = (this._comboProgress || 0) + amount;
    this.comboTimer = 2.0;
    if (this._comboProgress >= 3 && this.combo < 8) {
      this._comboProgress = 0;
      this.combo++;
      this.hooks.onCombo?.(this.combo);
    }
  }

  _die() {
    this.state = 'over';
    this.shake = 22;
    this._burst(this.px, PLAYER_Y, '#ff4d6d', 40, 340);
    this._burst(this.px, PLAYER_Y, '#ffffff', 16, 200);
    this._sfx('die');
    this._comboProgress = 0;
    this.hooks.onGameOver?.({ score: this.score, coins: this.coins, time: this.time });
  }

  // ---------- render ----------
  _loop = (now) => {
    this.raf = requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;
    if (this.state === 'playing' && !this._paused) this._update(dt);
    this._updateFx(dt);
    this._draw();
  };

  _updateFx(dt) {
    const sp = this.state === 'playing' ? 1 : 0.25;
    for (const s of this.stars) {
      s.y += (60 + this.time * 2) * s.z * dt * sp;
      if (s.y > H) { s.y = 0; s.x = rand(0, W); }
    }
    for (const p of this.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.96; p.vy *= 0.96; p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const t of this.texts) { t.y -= 40 * dt; t.life -= dt; }
    this.texts = this.texts.filter((t) => t.life > 0);
    this.shake = Math.max(0, this.shake - dt * 40);
  }

  _draw() {
    const { ctx } = this;
    const cw = this.canvas.width, ch = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#07061a';
    ctx.fillRect(0, 0, cw, ch);

    const k = this.scale * this.dpr;
    const sx = this.shake ? rand(-this.shake, this.shake) : 0;
    const sy = this.shake ? rand(-this.shake, this.shake) : 0;
    ctx.setTransform(k, 0, 0, k, this.offX * this.dpr + sx, this.offY * this.dpr + sy);

    // playfield background
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#120a35');
    g.addColorStop(1, '#0a1a3a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // scrolling grid
    ctx.strokeStyle = 'rgba(90,120,255,0.12)';
    ctx.lineWidth = 1;
    const off = (this.dist * 0.5) % 50;
    ctx.beginPath();
    for (let y = -50 + off; y < H; y += 50) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    for (let x = 0; x <= W; x += 50) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    ctx.stroke();

    // stars
    for (const s of this.stars) {
      ctx.fillStyle = `rgba(255,255,255,${0.25 + s.z * 0.5})`;
      ctx.fillRect(s.x, s.y, 1.5 * s.z + 0.5, 3 * s.z + 1);
    }

    // pickups
    for (const p of this.pickups) {
      if (p.kind === 'coin') {
        this._glow('#ffd84a', 12);
        ctx.fillStyle = '#ffd84a';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath(); ctx.arc(p.x - 2, p.y - 2, p.r * 0.35, 0, 6.283); ctx.fill();
      } else {
        const c = p.kind === 'shield' ? '#46f0ff' : '#ff5cf0';
        this._glow(c, 18);
        ctx.strokeStyle = c; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.stroke();
        ctx.fillStyle = c;
        ctx.font = 'bold 14px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(p.kind === 'shield' ? 'S' : 'M', p.x, p.y + 1);
      }
    }
    this._glow(null);

    // hazards
    for (const h of this.hazards) {
      if (h.kind === 'block') {
        this._glow('#ff4d6d', 16);
        ctx.fillStyle = '#ff4d6d';
        ctx.fillRect(h.x - h.w / 2, h.y - h.h / 2, h.w, h.h);
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(h.x - h.w / 2, h.y - h.h / 2, h.w, 4);
      } else {
        this._glow('#ff9f1c', 16);
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(h.spin);
        ctx.fillStyle = '#ff9f1c';
        ctx.beginPath();
        const teeth = 8;
        for (let i = 0; i < teeth * 2; i++) {
          const a = (i / (teeth * 2)) * 6.283;
          const rr = i % 2 ? h.r * 0.72 : h.r;
          ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#07061a';
        ctx.beginPath(); ctx.arc(0, 0, h.r * 0.25, 0, 6.283); ctx.fill();
        ctx.restore();
      }
    }
    this._glow(null);

    // player
    if (this.state !== 'over') {
      for (let i = 0; i < this.trail.length; i++) {
        const t = this.trail[i];
        ctx.fillStyle = `rgba(70,240,255,${(i / this.trail.length) * 0.25})`;
        ctx.beginPath(); ctx.arc(t.x, t.y + (this.trail.length - i) * 2, PLAYER_R * (i / this.trail.length), 0, 6.283); ctx.fill();
      }
      this._glow('#46f0ff', 22);
      ctx.fillStyle = '#46f0ff';
      ctx.beginPath();
      ctx.moveTo(this.px, PLAYER_Y - PLAYER_R - 4);
      ctx.lineTo(this.px + PLAYER_R, PLAYER_Y + PLAYER_R * 0.8);
      ctx.lineTo(this.px, PLAYER_Y + PLAYER_R * 0.3);
      ctx.lineTo(this.px - PLAYER_R, PLAYER_Y + PLAYER_R * 0.8);
      ctx.closePath(); ctx.fill();
      if (this.shield > 0) {
        const pulse = this.shield < 2 && Math.floor(this.time * 8) % 2 ? 0.3 : 1;
        ctx.strokeStyle = `rgba(70,240,255,${0.9 * pulse})`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(this.px, PLAYER_Y, PLAYER_R + 9, 0, 6.283); ctx.stroke();
      }
      if (this.magnet > 0) {
        ctx.strokeStyle = 'rgba(255,92,240,0.35)';
        ctx.lineWidth = 2; ctx.setLineDash([6, 8]);
        ctx.beginPath(); ctx.arc(this.px, PLAYER_Y, 120 + Math.sin(this.time * 6) * 6, 0, 6.283); ctx.stroke();
        ctx.setLineDash([]);
      }
      this._glow(null);
    }

    // particles
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // floating text
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const t of this.texts) {
      ctx.globalAlpha = Math.min(1, t.life * 2);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  _glow(color, blur = 0) {
    this.ctx.shadowColor = color || 'transparent';
    this.ctx.shadowBlur = color ? blur : 0;
  }
}
