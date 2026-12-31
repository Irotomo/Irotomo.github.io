/* Irotomo public weather decoration (v3).
   Seoul/Gimpo observed weather (NOAA AWC METAR via api.irotomo.com/weather/seoul).
   - Snow: 6-point crystal sprites + subtle bottom snowbank accumulation.
   - Rain: layered falling streaks + realistic 3D window-glass raindrops (lens caustic,
     micro-condensation beads, stop-and-go gravity trickles with wet streaks)
     + bottom water sheen, dual-ring ripples, and micro-splashes.
   - Mobile-aware edge framing keeps central text crisp and readable on narrow screens.
   - Preview: ?weather=snow | ?weather=rain | ?weather=mixed (&intensity=light|normal|heavy).
   No location permission, no account/DB data, no interaction capture. */
(function(){
  'use strict';

  const API = 'https://api.irotomo.com/weather/seoul';
  const OBS_MAX_AGE = 90 * 60 * 1000;
  const REFRESH = 10 * 60 * 1000;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const small = matchMedia('(max-width: 767px)');

  const params = new URLSearchParams(location.search);
  const rawPreview = (params.get('weather') || '').toLowerCase();
  const rawIntensity = (params.get('intensity') || 'normal').toLowerCase();
  let previewMode = ['none', 'snow', 'rain', 'mixed'].includes(rawPreview) ? rawPreview : '';
  let previewIntensity = ['light', 'normal', 'heavy'].includes(rawIntensity) ? rawIntensity : 'normal';

  let canvas = null, ctx = null;
  let w = 0, h = 0, dpr = 1;
  let particles = [], droplets = [], microDrops = [], ripples = [], splashes = [];
  let snowCols = 0, snowBins = null, snowTarget = null, snowMaxH = 22;
  let waterLevel = 0, waterMaxH = 12;
  let sprites = null;
  let raf = 0, last = 0;
  let weather = null, request = null;
  let mode = 'none', intensity = 'normal';

  const isAdmin = () =>
    document.body.classList.contains('admin-on') ||
    /^#irotomo-(admin|checkin)(?:$|[/?])/i.test(location.hash);

  const valid = (data) =>
    data &&
    data.ok === true &&
    data.station === 'RKSS' &&
    ['none', 'rain', 'snow', 'mixed'].includes(data.mode) &&
    Number.isFinite(Date.parse(data.observed_at)) &&
    Date.now() - Date.parse(data.observed_at) <= OBS_MAX_AGE &&
    Date.parse(data.observed_at) <= Date.now() + 5 * 60 * 1000;

  function activeState(){
    if (previewMode) return { mode: previewMode, intensity: previewIntensity, source: 'preview' };
    if (valid(weather)) return { mode: weather.mode, intensity: weather.intensity || 'normal', source: 'NOAA AWC METAR RKSS' };
    return { mode: 'none', intensity: 'normal', source: '' };
  }

  /* ── Offscreen Snowflake Crystal Sprites (3 distinct shapes) ───────── */
  function makeCrystalSprite(kind){
    const sz = 48;
    const c = document.createElement('canvas');
    c.width = sz; c.height = sz;
    const g = c.getContext('2d');
    if (!g) return null;
    const cx = sz / 2, cy = sz / 2;

    if (kind === 2) {
      const gr = g.createRadialGradient(cx, cy, 1, cx, cy, 16);
      gr.addColorStop(0, 'rgba(255,255,255,0.98)');
      gr.addColorStop(0.45, 'rgba(235,244,255,0.72)');
      gr.addColorStop(1, 'rgba(210,228,248,0)');
      g.fillStyle = gr;
      g.beginPath(); g.arc(cx, cy, 16, 0, Math.PI * 2); g.fill();
      return c;
    }

    g.translate(cx, cy);
    g.lineCap = 'round';
    g.lineJoin = 'round';

    const passes = [
      { color: 'rgba(84,114,154,0.42)', addW: 1.5 },
      { color: 'rgba(255,255,255,0.98)', addW: 0 }
    ];

    for (const pass of passes) {
      g.strokeStyle = pass.color;
      g.fillStyle = pass.color;
      for (let i = 0; i < 6; i++) {
        g.save();
        g.rotate((Math.PI / 3) * i);
        if (kind === 0) {
          g.lineWidth = 2.0 + pass.addW;
          g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -18.5); g.stroke();
          g.lineWidth = 1.6 + pass.addW * 0.8;
          g.beginPath();
          g.moveTo(0, -12.5); g.lineTo(-4.8, -16.2);
          g.moveTo(0, -12.5); g.lineTo(4.8, -16.2);
          g.moveTo(0, -7.2); g.lineTo(-3.6, -10.2);
          g.moveTo(0, -7.2); g.lineTo(3.6, -10.2);
          g.stroke();
        } else {
          g.lineWidth = 1.9 + pass.addW;
          g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -17); g.stroke();
          g.lineWidth = 1.4 + pass.addW * 0.8;
          g.beginPath();
          g.moveTo(0, -10.5); g.lineTo(-3.8, -13.5);
          g.moveTo(0, -10.5); g.lineTo(3.8, -13.5);
          g.stroke();
          g.beginPath(); g.arc(0, -17.5, 1.3 + pass.addW * 0.35, 0, Math.PI * 2); g.fill();
        }
        g.restore();
      }
      g.lineWidth = 1.3 + pass.addW * 0.6;
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const r = kind === 0 ? 4.4 : 5.2;
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath(); g.stroke();
    }
    return c;
  }

  function ensureSprites(){
    if (!sprites) sprites = [makeCrystalSprite(0), makeCrystalSprite(1), makeCrystalSprite(2)];
  }

  function intensityMul(){
    return intensity === 'heavy' ? 1.3 : intensity === 'light' ? 0.65 : 1;
  }

  /* ── Falling Snow / Rain Particles ─────────────────────────────────── */
  function newParticle(initial){
    const isSnow = mode === 'snow' || (mode === 'mixed' && Math.random() < 0.58);
    if (isSnow) {
      const spriteIdx = Math.random() < 0.42 ? 0 : (Math.random() < 0.72 ? 1 : 2);
      const isSoft = spriteIdx === 2;
      const baseSize = small.matches
        ? (isSoft ? 5 + Math.random() * 5 : 8 + Math.random() * 9)
        : (isSoft ? 6 + Math.random() * 6 : 9 + Math.random() * 12);
      return {
        snow: true,
        sprite: spriteIdx,
        x: Math.random() * w,
        y: initial ? Math.random() * h : -24 - Math.random() * 60,
        size: baseSize,
        v: 24 + (baseSize / 20) * 44 + Math.random() * 22,
        drift: 9 + Math.random() * 20,
        phase: Math.random() * Math.PI * 2,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.15,
        opacity: isSoft ? (0.34 + Math.random() * 0.32) : (0.50 + Math.random() * 0.36)
      };
    }
    // Two depth planes for atmospheric falling rain
    const fg = Math.random() < 0.34;
    return {
      snow: false,
      fg,
      x: Math.random() * (w + 140) - 50,
      y: initial ? Math.random() * h : -36 - Math.random() * 100,
      r: fg ? (1.05 + Math.random() * 0.65) : (0.55 + Math.random() * 0.45),
      v: fg ? (520 + Math.random() * 260) : (320 + Math.random() * 200),
      drift: fg ? (64 + Math.random() * 34) : (42 + Math.random() * 26),
      opacity: fg ? (0.24 + Math.random() * 0.22) : (0.11 + Math.random() * 0.14),
      len: fg ? (20 + Math.random() * 22) : (11 + Math.random() * 14)
    };
  }

  /* ── Window Glass Raindrops (Edge-Framed for Readability) ──────────── */
  function pickWindowCoord(isMicro){
    // Mobile: keep drops near top hero or left/right bezel margins so central text stays crystal clear
    if (small.matches) {
      const roll = Math.random();
      if (roll < 0.46) {
        // Left or right 17% side bezel
        const left = Math.random() < 0.5;
        return {
          x: left ? (4 + Math.random() * (w * 0.16)) : (w - 4 - Math.random() * (w * 0.16)),
          y: 12 + Math.random() * (h * 0.80)
        };
      }
      if (roll < 0.84) {
        // Upper dark navy hero glass zone (looks awesome on dark navy)
        return {
          x: 8 + Math.random() * (w - 16),
          y: 56 + Math.random() * Math.min(230, h * 0.28)
        };
      }
      // Subtle occasional lower-edge bead
      return {
        x: Math.random() < 0.5 ? (8 + Math.random() * (w * 0.22)) : (w - 8 - Math.random() * (w * 0.22)),
        y: h * 0.55 + Math.random() * (h * 0.34)
      };
    }

    // Desktop: bias strongly toward left/right 24% margins + upper hero band
    const roll = Math.random();
    if (roll < 0.58) {
      const left = Math.random() < 0.5;
      return {
        x: left ? (8 + Math.random() * (w * 0.22)) : (w - 8 - Math.random() * (w * 0.22)),
        y: 16 + Math.random() * (h * 0.82)
      };
    }
    if (roll < 0.88) {
      return {
        x: 20 + Math.random() * (w - 40),
        y: 66 + Math.random() * Math.min(340, h * 0.38)
      };
    }
    return {
      x: isMicro ? (Math.random() * w) : (w * 0.24 + Math.random() * (w * 0.52)),
      y: 24 + Math.random() * (h * 0.72)
    };
  }

  function newMicroDrop(){
    const pos = pickWindowCoord(true);
    return {
      x: pos.x,
      y: pos.y,
      r: small.matches ? (0.9 + Math.random() * 1.45) : (1.1 + Math.random() * 1.9),
      a: 0.32 + Math.random() * 0.36,
      phase: Math.random() * Math.PI * 2,
      alive: true,
      respawnAt: 0
    };
  }

  function newDroplet(initial){
    const pos = pickWindowCoord(false);
    const r = small.matches ? (2.1 + Math.random() * 2.5) : (2.6 + Math.random() * 3.4);
    const maxLife = 9.0 + Math.random() * 11.0;
    const willSlide = r > (small.matches ? 3.2 : 4.0) && Math.random() < 0.62;
    return {
      x: pos.x,
      y: initial ? pos.y : Math.min(pos.y, h * 0.55),
      r,
      targetR: r * (1.04 + Math.random() * 0.10),
      age: initial ? Math.random() * (maxLife * 0.65) : 0,
      maxLife,
      willSlide,
      slideAt: 2.0 + Math.random() * 4.2,
      vy: 0,
      vx: 0,
      pauseTimer: 0,
      streak: [],   // subtle short evaporating wet film behind drop
      beads: [],    // tiny micro-droplets left behind by surface tension
      alpha: 0.56 + Math.random() * 0.26
    };
  }

  function spawnRipple(x, big){
    const maxCount = small.matches ? 18 : 34;
    if (ripples.length >= maxCount) ripples.shift();
    const baseY = h - bottomOffset();
    const y = baseY - Math.max(1.5, waterLevel * (0.22 + Math.random() * 0.62));
    ripples.push({
      x,
      y,
      r: 1.5,
      maxR: (big ? 24 : (small.matches ? 13 : 19)) + Math.random() * 16,
      a: (big ? 0.58 : 0.42) + Math.random() * 0.2,
      dual: big || Math.random() < 0.45
    });
    // Tiny upward splash micro-droplets on bigger impacts
    if ((big || Math.random() < 0.42) && splashes.length < (small.matches ? 14 : 26)) {
      const n = big ? 3 : 2;
      for (let i = 0; i < n; i++) {
        splashes.push({
          x: x + (Math.random() - 0.5) * 3,
          y: y - 1,
          vx: (Math.random() - 0.5) * 58,
          vy: -(36 + Math.random() * (big ? 44 : 28)),
          r: 0.9 + Math.random() * 0.9,
          life: 0,
          maxLife: 0.26 + Math.random() * 0.22
        });
      }
    }
  }

  /* ── Bottom Accumulation State ─────────────────────────────────────── */
  function initAccumulation(){
    const mul = intensityMul();
    snowMaxH = Math.round((small.matches ? 16 : 18) * (mode === 'mixed' ? 0.65 : 1) * Math.min(1.25, mul));
    waterMaxH = Math.round((small.matches ? 20 : 18) * Math.min(1.25, mul));
    // Higher horizontal resolution for fine, natural bumpy snow ridge (Antigravity style)
    snowCols = Math.max(72, Math.min(200, Math.round(w / 7)));
    snowBins = new Float32Array(snowCols);
    snowTarget = new Float32Array(snowCols);
    // Taper left & right ends smoothly down to 0 + fine multi-frequency organic micro-bumps
    for (let i = 0; i < snowCols; i++) {
      const u = i / Math.max(1, snowCols - 1);
      const edgeTaper = Math.min(1, u / 0.045) * Math.min(1, (1 - u) / 0.045);
      const taper = edgeTaper * edgeTaper * (3 - 2 * edgeTaper); // smoothstep ends
      const bumps =
        0.74 +
        0.13 * Math.sin(u * Math.PI * 11.3 + 0.5) +
        0.09 * Math.cos(u * Math.PI * 23.7 + 1.2) +
        0.07 * Math.sin(u * Math.PI * 41.1 + 2.4) +
        (Math.random() - 0.5) * 0.08;
      const base = (small.matches ? 9.5 : 10.5) * bumps * taper;
      snowBins[i] = Math.max(0, Math.min(snowMaxH * 0.65, base));
      snowTarget[i] = snowBins[i];
    }
    waterLevel = (mode === 'rain' || mode === 'mixed') ? Math.min(waterMaxH, small.matches ? 12.0 : 11.0) : 0;
  }

  function depositSnow(x, amount){
    if (!snowTarget || !snowCols) return;
    const idx = Math.max(1, Math.min(snowCols - 2, Math.floor((x / Math.max(1, w)) * snowCols)));
    const u = idx / Math.max(1, snowCols - 1);
    const edgeTaper = Math.min(1, u / 0.045) * Math.min(1, (1 - u) / 0.045);
    const taper = edgeTaper * edgeTaper * (3 - 2 * edgeTaper);
    const cap = snowMaxH * taper * (0.86 + 0.14 * Math.sin(idx * 0.65));
    const add = amount * 0.65 * taper;
    snowTarget[idx] = Math.min(cap, snowTarget[idx] + add);
    if (idx > 1) snowTarget[idx - 1] = Math.min(cap, snowTarget[idx - 1] + add * 0.45);
    if (idx < snowCols - 2) snowTarget[idx + 1] = Math.min(cap, snowTarget[idx + 1] + add * 0.45);
  }

  function stepAccumulation(dt){
    if (mode === 'snow' || mode === 'mixed') {
      const ease = Math.min(1, dt * 1.9);
      for (let i = 1; i < snowCols - 1; i++) {
        const left = snowTarget[i - 1];
        const right = snowTarget[i + 1];
        // Light local diffusion preserves fine bumpy snow texture without flattening it
        const avg = (left + snowTarget[i] * 4 + right) / 6;
        snowTarget[i] += (avg - snowTarget[i]) * Math.min(1, dt * 0.28);
        snowBins[i] += (snowTarget[i] - snowBins[i]) * ease;
      }
      snowBins[0] = 0;
      snowBins[snowCols - 1] = 0;
    }
    if (mode === 'rain' || mode === 'mixed') {
      waterLevel = Math.min(waterMaxH, waterLevel + dt * 0.55 * intensityMul());
    }
  }

  function bottomOffset(){
    return 0;
  }

  /* ── Render: Bottom Snowbank (Antigravity-style tapered granular drift) ── */
  function drawSnowbank(){
    if (!snowBins || !snowCols) return;
    const baseY = h - bottomOffset();
    const padX = small.matches ? 4 : 10;
    const spanW = Math.max(1, w - padX * 2);
    const step = spanW / (snowCols - 1);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(padX, baseY + 1);
    for (let i = 0; i < snowCols - 1; i++) {
      const x0 = padX + i * step, y0 = baseY - snowBins[i];
      const x1 = padX + (i + 1) * step, y1 = baseY - snowBins[i + 1];
      const mx = (x0 + x1) * 0.5, my = (y0 + y1) * 0.5;
      if (i === 0) ctx.lineTo(x0, y0);
      ctx.quadraticCurveTo(x0, y0, mx, my);
    }
    ctx.lineTo(padX + spanW, baseY + 1);
    ctx.closePath();

    // Crisp icy-white snow fill with soft cool-blue underside (reads cleanly on cream & dark)
    ctx.shadowColor = 'rgba(72, 102, 140, 0.22)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = -1;

    const grad = ctx.createLinearGradient(0, baseY - snowMaxH - 2, 0, baseY);
    grad.addColorStop(0, 'rgba(248,252,255,0.98)');
    grad.addColorStop(0.55, 'rgba(225,236,249,0.97)');
    grad.addColorStop(1, 'rgba(202,218,238,0.98)');
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle crisp icy ridge outline
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = 'rgba(138, 166, 200, 0.42)';
    ctx.stroke();

    // Thin bright snow crust highlight right along top ridge
    ctx.beginPath();
    for (let i = 1; i < snowCols - 2; i++) {
      const x0 = padX + i * step, y0 = baseY - snowBins[i] + 0.9;
      const x1 = padX + (i + 1) * step, y1 = baseY - snowBins[i + 1] + 0.9;
      if (i === 1) ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.restore();
  }

  /* ── Render: Realistic Rounded Glass Raindrop (No Pointy Tip) ──────── */
  function drawGlassBead(x, y, r, stretch, alpha){
    ctx.save();
    ctx.translate(x, y);

    // Real water drops on glass stay smoothly rounded top & bottom (oval/lentil, never a sharp cone)
    const rx = r * (1.0 / Math.sqrt(Math.max(1, stretch * 0.96)));
    const ry = r * stretch;

    // 1. Soft diffused contact shadow underneath (radial gradient, no hard dark shape)
    const shGrad = ctx.createRadialGradient(0.4, ry * 0.35, rx * 0.15, 0.5, ry * 0.38, rx * 1.25);
    shGrad.addColorStop(0, 'rgba(20, 34, 56,' + (alpha * 0.20).toFixed(3) + ')');
    shGrad.addColorStop(0.65, 'rgba(20, 34, 56,' + (alpha * 0.08).toFixed(3) + ')');
    shGrad.addColorStop(1, 'rgba(20, 34, 56, 0)');
    ctx.save();
    ctx.scale(1, ry / Math.max(0.1, rx));
    ctx.beginPath();
    ctx.arc(0.4, rx * 0.35, rx * 1.25, 0, Math.PI * 2);
    ctx.fillStyle = shGrad;
    ctx.fill();
    ctx.restore();

    // 2. Smooth translucent liquid lens body
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    const lens = ctx.createLinearGradient(0, -ry, 0, ry);
    lens.addColorStop(0, 'rgba(84, 122, 166,' + (alpha * 0.24).toFixed(3) + ')');
    lens.addColorStop(0.38, 'rgba(190, 220, 246,' + (alpha * 0.12).toFixed(3) + ')');
    lens.addColorStop(0.75, 'rgba(235, 246, 255,' + (alpha * 0.36).toFixed(3) + ')');
    lens.addColorStop(1, 'rgba(255, 255, 255,' + (alpha * 0.66).toFixed(3) + ')');
    ctx.fillStyle = lens;
    ctx.fill();

    // 3. Whisper-thin refractive meniscus (no heavy cartoon outline)
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = 'rgba(116, 152, 192,' + (alpha * 0.24).toFixed(3) + ')';
    ctx.stroke();

    // 4. Soft lower internal caustic glow (lens focusing light at bottom belly)
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.44, rx * 0.50, ry * 0.24, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255,' + (alpha * 0.52).toFixed(3) + ')';
    ctx.fill();

    // 5. Crisp tiny upper-left window specular glint
    ctx.beginPath();
    ctx.ellipse(-rx * 0.32, -ry * 0.30, Math.max(0.55, rx * 0.21), Math.max(0.65, ry * 0.23), -0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255,' + (alpha * 0.90).toFixed(3) + ')';
    ctx.fill();

    ctx.restore();
  }

  /* ── Render: Window Condensation & Natural Vertical Raindrops ──────── */
  function drawWindowRain(dt, t){
    // 1. Subtle micro-condensation mist beads
    if (microDrops.length) {
      ctx.save();
      for (let i = 0; i < microDrops.length; i++) {
        const m = microDrops[i];
        if (!m.alive) {
          if (t >= m.respawnAt) {
            microDrops[i] = newMicroDrop();
          }
          continue;
        }
        const shimmer = 0.85 + 0.15 * Math.sin(t / 1200 + m.phase);
        const a = m.a * shimmer;
        ctx.beginPath();
        ctx.arc(m.x + 0.3, m.y + 0.55, m.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(22, 36, 58,' + (a * 0.18).toFixed(3) + ')';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(218, 236, 252,' + (a * 0.36).toFixed(3) + ')';
        ctx.fill();
        ctx.lineWidth = 0.4;
        ctx.strokeStyle = 'rgba(110, 148, 188,' + (a * 0.22).toFixed(3) + ')';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(m.x - m.r * 0.28, m.y - m.r * 0.28, Math.max(0.4, m.r * 0.30), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255,' + (a * 0.84).toFixed(3) + ')';
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Hero window droplets with near-vertical gravity glide & disappearing wet micro-beads
    if (!droplets.length) return;
    ctx.save();
    for (let i = 0; i < droplets.length; i++) {
      let d = droplets[i];
      d.age += dt;
      if (d.r < d.targetR) d.r += dt * 0.10;

      if (d.willSlide && d.age > d.slideAt) {
        if (d.pauseTimer > 0) {
          d.pauseTimer -= dt;
          d.vy *= Math.pow(0.05, dt);
          d.vx *= Math.pow(0.05, dt);
        } else {
          // Gravity pulls almost straight down with tiny irregular glass-friction micro-jitters
          const accel = 18 + d.r * 9;
          d.vy = Math.min(92, d.vy + accel * dt);
          d.y += d.vy * dt;

          // Subtle damped random walk (stays straight vertically, no artificial sine zigzag)
          if (Math.random() < dt * 2.5) {
            d.vx += (Math.random() - 0.5) * 8;
          }
          d.vx *= Math.pow(0.18, dt);
          d.vx = Math.max(-5, Math.min(5, d.vx));
          d.x += d.vx * dt;

          // Occasional brief surface-tension pause
          if (d.vy > 28 && Math.random() < dt * 0.7) {
            d.pauseTimer = 0.35 + Math.random() * 0.85;
          }

          // Absorb nearby micro-droplets along path
          for (let k = 0; k < microDrops.length; k++) {
            const m = microDrops[k];
            if (m.alive && Math.abs(m.x - d.x) < d.r + 2.5 && Math.abs(m.y - d.y) < d.r + 2.5) {
              m.alive = false;
              m.respawnAt = t + 4000 + Math.random() * 5000;
              d.r = Math.min(small.matches ? 5.2 : 6.8, d.r + 0.16);
            }
          }

          // Short, whisper-thin wet film behind drop + tiny scattered residual beads
          const prev = d.streak.length ? d.streak[d.streak.length - 1] : null;
          if (!prev || Math.hypot(d.x - prev.x, d.y - prev.y) > 4.5) {
            d.streak.push({ x: d.x, y: d.y - d.r * 0.85, a: 0.20 });
            if (d.streak.length > 14) d.streak.shift();
            if (Math.random() < 0.28) {
              d.beads.push({
                x: d.x + (Math.random() - 0.5) * 0.9,
                y: d.y - d.r * 1.05,
                r: Math.max(0.65, d.r * (0.16 + Math.random() * 0.13)),
                a: 0.52
              });
              if (d.beads.length > 10) d.beads.shift();
            }
          }
        }
      }

      if (d.age >= d.maxLife || d.y > h - 6) {
        if (d.y > h - 10) spawnRipple(d.x, true);
        droplets[i] = newDroplet(false);
        continue;
      }

      const fadeIn = Math.min(1, d.age / 0.85);
      const fadeOut = Math.min(1, Math.max(0, (d.maxLife - d.age) / 1.6));
      const a = d.alpha * fadeIn * fadeOut;

      // Ultra-subtle tapered wet sheen right behind the moving drop (evaporates quickly)
      if (d.streak.length > 1) {
        for (let j = 1; j < d.streak.length; j++) {
          const p0 = d.streak[j - 1], p1 = d.streak[j];
          p0.a *= Math.pow(0.45, dt);
          if (p0.a < 0.015) continue;
          const tFrac = j / d.streak.length; // tapers thin toward tail
          const sa = p0.a * tFrac * fadeOut;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = 'rgba(206, 228, 248,' + sa.toFixed(3) + ')';
          ctx.lineWidth = Math.max(0.55, d.r * 0.24 * tFrac);
          ctx.lineCap = 'round';
          ctx.stroke();
        }
      }

      // Tiny sparkling residual water beads along the vertical path
      for (let j = 0; j < d.beads.length; j++) {
        const b = d.beads[j];
        b.a *= Math.pow(0.68, dt);
        if (b.a < 0.03) continue;
        const ba = b.a * fadeOut;
        ctx.beginPath();
        ctx.arc(b.x + 0.2, b.y + 0.4, b.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(20, 34, 56,' + (ba * 0.16).toFixed(3) + ')';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(218, 236, 252,' + (ba * 0.36).toFixed(3) + ')';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(b.x - b.r * 0.25, b.y - b.r * 0.25, Math.max(0.35, b.r * 0.32), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255,' + (ba * 0.85).toFixed(3) + ')';
        ctx.fill();
      }

      // Smooth rounded glass bead (only slightly oval when gliding — never pointy)
      const stretch = d.vy > 8 ? Math.min(1.24, 1.03 + d.vy / 380) : 1.03;
      drawGlassBead(d.x, d.y, d.r, stretch, a);
    }
    ctx.restore();
  }

  /* ── Render: Bottom Puddle Pool, Dual Ripples & Micro-Splashes ─────── */
  function drawWaterPool(dt, t){
    if (waterLevel <= 0.5) return;
    const baseY = h - bottomOffset();
    ctx.save();

    // Translucent layered water sheen band
    const g = ctx.createLinearGradient(0, baseY - waterLevel - 6, 0, baseY);
    g.addColorStop(0, 'rgba(130, 174, 218, 0)');
    g.addColorStop(0.28, 'rgba(136, 182, 224, 0.16)');
    g.addColorStop(0.72, 'rgba(98, 150, 204, 0.24)');
    g.addColorStop(1, 'rgba(72, 124, 182, 0.34)');
    ctx.fillStyle = g;
    ctx.fillRect(0, baseY - waterLevel - 6, w, waterLevel + 8);

    // Subtle undulating reflective waterline
    ctx.beginPath();
    ctx.moveTo(0, baseY - waterLevel);
    for (let x = 0; x <= w; x += 28) {
      const y = baseY - waterLevel + Math.sin(x / 58 + t / 480) * 1.15 + Math.cos(x / 115 - t / 700) * 0.6;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.lineWidth = 1.15;
    ctx.stroke();

    // Expanding elliptical water ripples (single or concentric dual rings)
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += 29 * dt;
      const p = rp.r / rp.maxR;
      if (p >= 1) { ripples.splice(i, 1); continue; }
      const alpha = rp.a * (1 - p);

      // Outer ring
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.26, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(240, 249, 255,' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 1.15;
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y + 0.7, rp.r, rp.r * 0.26, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(66, 118, 174,' + (alpha * 0.6).toFixed(3) + ')';
      ctx.lineWidth = 0.75;
      ctx.stroke();

      // Inner trailing ring for realism
      if (rp.dual && rp.r > 6) {
        const ir = rp.r * 0.58;
        ctx.beginPath();
        ctx.ellipse(rp.x, rp.y, ir, ir * 0.26, 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(240, 249, 255,' + (alpha * 0.65).toFixed(3) + ')';
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }
    }

    // Tiny bouncing micro-splashes
    for (let i = splashes.length - 1; i >= 0; i--) {
      const s = splashes[i];
      s.life += dt;
      if (s.life >= s.maxLife) { splashes.splice(i, 1); continue; }
      s.vy += 260 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const a = 0.7 * (1 - s.life / s.maxLife);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(236, 247, 255,' + a.toFixed(3) + ')';
      ctx.fill();
    }

    ctx.restore();
  }

  /* ── Lifecycle & Render Loop ───────────────────────────────────────── */
  function remove(){
    if (raf) cancelAnimationFrame(raf);
    raf = 0; last = 0;
    particles = []; droplets = []; microDrops = []; ripples = []; splashes = [];
    snowBins = null; snowTarget = null;
    if (canvas) canvas.remove();
    canvas = null; ctx = null;
  }

  function resize(){
    if (!canvas) return;
    w = window.innerWidth;
    h = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const mul = intensityMul();
    const baseCount = small.matches ? 42 : 90;
    const count = Math.max(18, Math.round(baseCount * mul * (mode === 'rain' ? 1.25 : 1)));
    particles = Array.from({ length: count }, () => newParticle(true));

    if (mode === 'rain' || mode === 'mixed') {
      const dropBase = small.matches ? 11 : 22;
      const microBase = small.matches ? 18 : 36;
      const factor = mode === 'mixed' ? 0.5 : 1;
      droplets = Array.from({ length: Math.round(dropBase * mul * factor) }, () => newDroplet(true));
      microDrops = Array.from({ length: Math.round(microBase * mul * factor) }, () => newMicroDrop());
    } else {
      droplets = [];
      microDrops = [];
    }
    ripples = [];
    splashes = [];
    initAccumulation();
  }

  function frame(t){
    raf = 0;
    const st = activeState();
    if (document.hidden || reduce.matches || isAdmin() || st.mode === 'none') {
      remove();
      return;
    }
    if (last && t - last < 27) {
      raf = requestAnimationFrame(frame);
      return;
    }
    const dt = last ? Math.min((t - last) / 1000, 0.06) : 0.03;
    last = t;

    ctx.clearRect(0, 0, w, h);
    stepAccumulation(dt);

    // 1. Falling snowflakes / layered rain streaks
    for (let i = 0; i < particles.length; i++) {
      let p = particles[i];
      p.y += p.v * dt;
      p.x += (p.snow ? Math.sin(t / 1150 + p.phase) * p.drift : p.drift) * dt;

      if (p.snow) {
        p.angle += p.spin * dt;
        const groundY = h - (snowBins ? snowBins[Math.max(0, Math.min(snowCols - 1, Math.floor((p.x / Math.max(1, w)) * snowCols)))] : 0);
        if (p.y > groundY + 4 || p.x > w + 40 || p.x < -40) {
          if (p.y > groundY && p.x >= 0 && p.x <= w) depositSnow(p.x, (p.size / 18) * 0.55);
          p = particles[i] = newParticle(false);
        }
        const sp = sprites && sprites[p.sprite];
        if (sp) {
          let alpha = p.opacity;
          if (!small.matches && p.y > 420 && p.x > w * 0.22 && p.x < w * 0.78) {
            alpha *= 0.72;
          }
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          const half = p.size * 0.5;
          ctx.drawImage(sp, -half, -half, p.size, p.size);
          ctx.restore();
        }
      } else {
        if (p.y > h - 2 || p.x > w + 60 || p.x < -60) {
          if (p.y > h - 4 && p.x >= 0 && p.x <= w && Math.random() < (p.fg ? 0.45 : 0.16)) {
            spawnRipple(p.x, false);
          }
          p = particles[i] = newParticle(false);
        }
        const dx = p.drift * 0.048;
        const grad = ctx.createLinearGradient(p.x - dx, p.y - p.len, p.x, p.y);
        grad.addColorStop(0, 'rgba(140, 186, 232, 0)');
        grad.addColorStop(1, (p.fg ? 'rgba(110, 166, 224,' : 'rgba(92, 146, 202,') + p.opacity.toFixed(3) + ')');
        ctx.beginPath();
        ctx.moveTo(p.x - dx, p.y - p.len);
        ctx.lineTo(p.x, p.y);
        ctx.strokeStyle = grad;
        ctx.lineWidth = p.r;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }

    // 2. Window condensation & sliding 3D glass raindrops
    if (mode === 'rain' || mode === 'mixed') {
      drawWindowRain(dt, t);
    }

    // 3. Bottom accumulation (puddle ripples / snowbank)
    if (mode === 'rain' || mode === 'mixed') {
      drawWaterPool(dt, t);
    }
    if (mode === 'snow' || mode === 'mixed') {
      drawSnowbank(t);
    }

    raf = requestAnimationFrame(frame);
  }

  function apply(){
    const st = activeState();
    if (reduce.matches || document.hidden || isAdmin() || st.mode === 'none') {
      remove();
      mode = st.mode;
      return;
    }
    if (canvas && mode === st.mode && intensity === st.intensity) {
      if (!raf) raf = requestAnimationFrame(frame);
      return;
    }
    remove();
    mode = st.mode;
    intensity = st.intensity;
    ensureSprites();

    canvas = document.createElement('canvas');
    canvas.id = 'iro-weather-effect';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.dataset.weather = mode;
    canvas.dataset.intensity = intensity;
    canvas.dataset.source = st.source;
    if (weather && weather.observed_at) canvas.dataset.observedAt = weather.observed_at;

    Object.assign(canvas.style, {
      position: 'fixed',
      inset: '0',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
      zIndex: '48',
      display: 'block',
      contain: 'strict'
    });
    ctx = canvas.getContext('2d');
    if (!ctx) { canvas = null; return; }
    document.body.appendChild(canvas);
    resize();
    raf = requestAnimationFrame(frame);
  }

  async function refresh(){
    if (previewMode || request || document.hidden || isAdmin() || reduce.matches) return;
    request = new AbortController();
    const signal = request.signal;
    const timer = setTimeout(() => request.abort(), 9000);
    try {
      const r = await fetch(API, { credentials: 'omit', referrerPolicy: 'no-referrer', signal, cache: 'default' });
      if (!r.ok) throw Error('weather');
      const data = await r.json();
      if (valid(data)) {
        weather = data;
        try { localStorage.setItem('iro-weather-v1', JSON.stringify(data)); } catch (_) {}
      }
    } catch (_) {}
    finally {
      clearTimeout(timer);
      request = null;
      apply();
    }
  }

  function resume(){
    if (!document.hidden && !isAdmin() && !reduce.matches) {
      apply();
      refresh();
    } else {
      remove();
    }
  }

  window.iroWeatherPreview = function(nextMode, nextIntensity){
    previewMode = ['none', 'snow', 'rain', 'mixed'].includes(nextMode) ? nextMode : '';
    if (['light', 'normal', 'heavy'].includes(nextIntensity)) previewIntensity = nextIntensity;
    apply();
  };

  try {
    const cached = JSON.parse(localStorage.getItem('iro-weather-v1') || 'null');
    if (valid(cached)) weather = cached;
  } catch (_) {}

  apply();
  refresh();

  addEventListener('resize', resize, { passive: true });
  addEventListener('hashchange', resume);
  document.addEventListener('visibilitychange', resume);
  if (reduce.addEventListener) reduce.addEventListener('change', resume);
  else if (reduce.addListener) reduce.addListener(resume);

  new MutationObserver(() => {
    if (isAdmin()) remove();
    else if (!canvas) apply();
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  setInterval(() => { apply(); refresh(); }, REFRESH);
})();
