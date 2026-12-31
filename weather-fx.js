/* Irotomo public weather decoration (v2).
   Seoul/Gimpo observed weather (NOAA AWC METAR via api.irotomo.com/weather/seoul).
   - Snow: 6-point crystal sprites + subtle bottom snowbank accumulation.
   - Rain: falling streaks + window-clinging/trickling droplets + bottom water sheen & ripples.
   - Mixed: blended crystals, streaks, droplets, and light frosty water sheen.
   - Preview: append ?weather=snow | ?weather=rain | ?weather=mixed (&intensity=light|normal|heavy).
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
  let particles = [], droplets = [], ripples = [];
  let snowCols = 0, snowBins = null, snowTarget = null, snowMaxH = 22;
  let waterLevel = 0, waterMaxH = 11;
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
      // Soft ambient flake with gentle icy halo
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

    // Draw twice: subtle icy blue shadow outline first, crisp snow white on top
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
          // Classic 6-branch dendrite snowflake
          g.lineWidth = 2.0 + pass.addW;
          g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -18.5); g.stroke();
          // Outer chevrons
          g.lineWidth = 1.6 + pass.addW * 0.8;
          g.beginPath();
          g.moveTo(0, -12.5); g.lineTo(-4.8, -16.2);
          g.moveTo(0, -12.5); g.lineTo(4.8, -16.2);
          // Mid chevrons
          g.moveTo(0, -7.2); g.lineTo(-3.6, -10.2);
          g.moveTo(0, -7.2); g.lineTo(3.6, -10.2);
          g.stroke();
        } else {
          // Starburst faceted crystal
          g.lineWidth = 1.9 + pass.addW;
          g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -17); g.stroke();
          g.lineWidth = 1.4 + pass.addW * 0.8;
          g.beginPath();
          g.moveTo(0, -10.5); g.lineTo(-3.8, -13.5);
          g.moveTo(0, -10.5); g.lineTo(3.8, -13.5);
          g.stroke();
          // Tiny crystal tip dot
          g.beginPath(); g.arc(0, -17.5, 1.3 + pass.addW * 0.35, 0, Math.PI * 2); g.fill();
        }
        g.restore();
      }
      // Delicate hexagonal center ring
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

  /* ── Particle / Droplet / Ripple Constructors ──────────────────────── */
  function intensityMul(){
    return intensity === 'heavy' ? 1.3 : intensity === 'light' ? 0.65 : 1;
  }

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
    return {
      snow: false,
      x: Math.random() * (w + 120) - 40,
      y: initial ? Math.random() * h : -30 - Math.random() * 90,
      r: 0.75 + Math.random() * 0.85,
      v: 340 + Math.random() * 280,
      drift: 48 + Math.random() * 38,
      opacity: 0.16 + Math.random() * 0.24,
      len: 13 + Math.random() * 22
    };
  }

  function pickDropletX(){
    // Bias droplets softly toward side margins on wide screens to keep central text crisp
    if (!small.matches && Math.random() < 0.68) {
      return Math.random() < 0.5
        ? Math.random() * (w * 0.26)
        : w - Math.random() * (w * 0.26);
    }
    return Math.random() * w;
  }

  function newDroplet(initial){
    const r = small.matches ? (2.2 + Math.random() * 3.4) : (2.6 + Math.random() * 4.4);
    const maxLife = 6.5 + Math.random() * 9.5;
    return {
      x: pickDropletX(),
      y: initial ? Math.random() * (h * 0.82) : (16 + Math.random() * (h * 0.62)),
      r,
      age: initial ? Math.random() * maxLife : 0,
      maxLife,
      slideAt: 2.2 + Math.random() * 4.5,
      vy: 0,
      wobble: Math.random() * Math.PI * 2,
      trail: [],
      alpha: 0.42 + Math.random() * 0.34
    };
  }

  function spawnRipple(x){
    if (ripples.length > (small.matches ? 16 : 28)) return;
    ripples.push({
      x,
      y: h - Math.max(2, waterLevel * (0.25 + Math.random() * 0.55)),
      r: 2,
      maxR: (small.matches ? 12 : 18) + Math.random() * 18,
      a: 0.38 + Math.random() * 0.24
    });
  }

  /* ── Bottom Accumulation State ─────────────────────────────────────── */
  function initAccumulation(){
    const mul = intensityMul();
    snowMaxH = Math.round((small.matches ? 16 : 24) * (mode === 'mixed' ? 0.55 : 1) * Math.min(1.25, mul));
    waterMaxH = Math.round((small.matches ? 9 : 13) * Math.min(1.25, mul));
    snowCols = Math.max(28, Math.min(96, Math.round(w / 18)));
    snowBins = new Float32Array(snowCols);
    snowTarget = new Float32Array(snowCols);
    // Gentle organic starting drift so users immediately see a tasteful trace of snow
    for (let i = 0; i < snowCols; i++) {
      const u = i / Math.max(1, snowCols - 1);
      const wave = 0.55 + 0.25 * Math.sin(u * Math.PI * 3.1 + 0.4) + 0.2 * Math.cos(u * Math.PI * 6.7);
      snowBins[i] = Math.min(snowMaxH * 0.35, 3.2 * wave);
      snowTarget[i] = snowBins[i];
    }
    waterLevel = (mode === 'rain' || mode === 'mixed') ? Math.min(waterMaxH, 4.5) : 0;
  }

  function depositSnow(x, amount){
    if (!snowTarget || !snowCols) return;
    const idx = Math.max(0, Math.min(snowCols - 1, Math.floor((x / Math.max(1, w)) * snowCols)));
    const cap = snowMaxH * (0.8 + 0.25 * Math.sin(idx * 0.37));
    snowTarget[idx] = Math.min(cap, snowTarget[idx] + amount);
    if (idx > 0) snowTarget[idx - 1] = Math.min(cap, snowTarget[idx - 1] + amount * 0.55);
    if (idx < snowCols - 1) snowTarget[idx + 1] = Math.min(cap, snowTarget[idx + 1] + amount * 0.55);
  }

  function stepAccumulation(dt){
    if (mode === 'snow' || mode === 'mixed') {
      // Smoothly ease bins toward targets and diffuse softly between neighbors
      const ease = Math.min(1, dt * 1.8);
      for (let i = 0; i < snowCols; i++) {
        const left = i > 0 ? snowTarget[i - 1] : snowTarget[i];
        const right = i < snowCols - 1 ? snowTarget[i + 1] : snowTarget[i];
        const avg = (left + snowTarget[i] * 2 + right) * 0.25;
        snowTarget[i] += (avg - snowTarget[i]) * Math.min(1, dt * 0.55);
        snowBins[i] += (snowTarget[i] - snowBins[i]) * ease;
      }
    }
    if (mode === 'rain' || mode === 'mixed') {
      waterLevel = Math.min(waterMaxH, waterLevel + dt * 0.28 * intensityMul());
    }
  }

  function bottomOffset(){
    // Keep snow/water tasteful if mobile sticky bottom CTA is expanded
    const mcta = document.getElementById('mcta');
    if (small.matches && mcta && mcta.classList.contains('on') && getComputedStyle(mcta).display !== 'none') {
      return Math.min(6, 0); // stay anchored at very bottom edge beneath controls
    }
    return 0;
  }

  function drawSnowbank(t){
    if (!snowBins || !snowCols) return;
    const baseY = h - bottomOffset();
    const step = w / (snowCols - 1);

    // Build smooth quadratic snowbank path
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, baseY + 2);
    ctx.lineTo(0, baseY - snowBins[0]);
    for (let i = 0; i < snowCols - 1; i++) {
      const x0 = i * step, y0 = baseY - snowBins[i];
      const x1 = (i + 1) * step, y1 = baseY - snowBins[i + 1];
      const mx = (x0 + x1) * 0.5, my = (y0 + y1) * 0.5;
      ctx.quadraticCurveTo(x0, y0, mx, my);
    }
    ctx.lineTo(w, baseY - snowBins[snowCols - 1]);
    ctx.lineTo(w, baseY + 2);
    ctx.closePath();

    // Soft icy shadow rim so white snow reads cleanly on cream backgrounds
    ctx.shadowColor = 'rgba(72, 102, 140, 0.24)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = -2;

    const grad = ctx.createLinearGradient(0, baseY - snowMaxH - 4, 0, baseY);
    grad.addColorStop(0, 'rgba(255,255,255,0.92)');
    grad.addColorStop(0.6, 'rgba(244,248,254,0.96)');
    grad.addColorStop(1, 'rgba(230,239,250,0.98)');
    ctx.fillStyle = grad;
    ctx.fill();

    // Crisp frost crest line
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(130, 158, 192, 0.26)';
    ctx.stroke();

    // Subtle crystal sparkle glints along the drift
    const glintCount = small.matches ? 6 : 12;
    for (let i = 0; i < glintCount; i++) {
      const ci = Math.floor(((i + 0.5) / glintCount) * (snowCols - 1));
      const bh = snowBins[ci];
      if (bh < 6) continue;
      const pulse = 0.25 + 0.75 * Math.max(0, Math.sin(t / 700 + i * 2.1));
      const gx = ci * step;
      const gy = baseY - bh * 0.52;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.65 * pulse).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(gx, gy, 1.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWindowDroplets(dt, t){
    if (!droplets.length) return;
    ctx.save();
    for (let i = 0; i < droplets.length; i++) {
      let d = droplets[i];
      d.age += dt;
      // Fade in, cling, optionally trickle down like a glass window
      if (d.age > d.slideAt) {
        d.vy = Math.min(82, d.vy + (18 + d.r * 6) * dt);
        d.y += d.vy * dt;
        d.x += Math.sin(t / 320 + d.wobble) * 5 * dt;
        if (!d.trail.length || Math.hypot(d.x - d.trail[d.trail.length - 1].x, d.y - d.trail[d.trail.length - 1].y) > 5.5) {
          d.trail.push({ x: d.x, y: d.y, r: Math.max(0.9, d.r * 0.34), a: 0.42 });
          if (d.trail.length > 14) d.trail.shift();
        }
      }
      if (d.age >= d.maxLife || d.y > h - 6) {
        if (d.y > h - 10) spawnRipple(d.x);
        droplets[i] = newDroplet(false);
        continue;
      }

      const fadeIn = Math.min(1, d.age / 0.8);
      const fadeOut = Math.min(1, Math.max(0, (d.maxLife - d.age) / 1.4));
      const a = d.alpha * fadeIn * fadeOut;

      // Wet micro-trail behind sliding droplets
      for (let j = 0; j < d.trail.length; j++) {
        const tr = d.trail[j];
        tr.a *= Math.pow(0.45, dt);
        if (tr.a < 0.03) continue;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(170, 206, 238,' + (tr.a * fadeOut).toFixed(3) + ')';
        ctx.fill();
      }

      // Elongate slightly when sliding
      const stretch = d.vy > 4 ? Math.min(1.42, 1 + d.vy / 150) : 1.05;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.scale(1, stretch);

      // Soft glass shadow underneath droplet
      ctx.beginPath();
      ctx.arc(0.7, 1.3, d.r * 1.04, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(25, 37, 59,' + (a * 0.22).toFixed(3) + ')';
      ctx.fill();

      // Translucent water bead body
      const bodyGrad = ctx.createRadialGradient(-d.r * 0.3, -d.r * 0.35, d.r * 0.1, 0, 0, d.r);
      bodyGrad.addColorStop(0, 'rgba(255,255,255,' + (a * 0.78).toFixed(3) + ')');
      bodyGrad.addColorStop(0.5, 'rgba(196,224,248,' + (a * 0.34).toFixed(3) + ')');
      bodyGrad.addColorStop(1, 'rgba(105,152,202,' + (a * 0.36).toFixed(3) + ')');
      ctx.beginPath();
      ctx.arc(0, 0, d.r, 0, Math.PI * 2);
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      // Subtle rim + upper-left specular glint
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.45).toFixed(3) + ')';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(-d.r * 0.3, -d.r * 0.32, Math.max(0.7, d.r * 0.26), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,' + (a * 0.92).toFixed(3) + ')';
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawWaterPool(dt, t){
    if (waterLevel <= 0.5) return;
    const baseY = h - bottomOffset();
    ctx.save();

    // Subtle translucent puddle/water sheen band at bottom edge
    const g = ctx.createLinearGradient(0, baseY - waterLevel - 4, 0, baseY);
    g.addColorStop(0, 'rgba(130, 174, 218, 0)');
    g.addColorStop(0.35, 'rgba(126, 170, 216, 0.14)');
    g.addColorStop(1, 'rgba(92, 142, 196, 0.26)');
    ctx.fillStyle = g;
    ctx.fillRect(0, baseY - waterLevel - 4, w, waterLevel + 6);

    // Gentle shimmering waterline
    ctx.beginPath();
    ctx.moveTo(0, baseY - waterLevel);
    for (let x = 0; x <= w; x += 36) {
      const y = baseY - waterLevel + Math.sin(x / 65 + t / 520) * 1.1;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Expanding raindrop ripples on the bottom water surface
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += 26 * dt;
      const p = rp.r / rp.maxR;
      if (p >= 1) { ripples.splice(i, 1); continue; }
      const alpha = rp.a * (1 - p);
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.28, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(235, 246, 255,' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y + 0.6, rp.r, rp.r * 0.28, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(84, 134, 186,' + (alpha * 0.55).toFixed(3) + ')';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ── Lifecycle & Render Loop ───────────────────────────────────────── */
  function remove(){
    if (raf) cancelAnimationFrame(raf);
    raf = 0; last = 0;
    particles = []; droplets = []; ripples = [];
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
    const baseCount = small.matches ? 42 : 88;
    const count = Math.max(18, Math.round(baseCount * mul * (mode === 'rain' ? 1.25 : 1)));
    particles = Array.from({ length: count }, () => newParticle(true));

    if (mode === 'rain' || mode === 'mixed') {
      const dropBase = small.matches ? 11 : 22;
      const dropCount = Math.round(dropBase * mul * (mode === 'mixed' ? 0.5 : 1));
      droplets = Array.from({ length: dropCount }, () => newDroplet(true));
    } else {
      droplets = [];
    }
    ripples = [];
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

    // 1. Falling snowflakes / rain streaks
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
          // Gently soften opacity in the central text area below the dark hero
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
        if (p.y > h - 2 || p.x > w + 50 || p.x < -50) {
          if (p.y > h - 4 && p.x >= 0 && p.x <= w && Math.random() < 0.28) {
            spawnRipple(p.x);
          }
          p = particles[i] = newParticle(false);
        }
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.drift * 0.055, p.y - p.len);
        ctx.strokeStyle = 'rgba(92, 146, 202,' + p.opacity.toFixed(3) + ')';
        ctx.lineWidth = p.r;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }

    // 2. Window raindrops (rain & mixed modes)
    if (mode === 'rain' || mode === 'mixed') {
      drawWindowDroplets(dt, t);
    }

    // 3. Bottom accumulation (snowbank and/or puddle ripples)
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

  // Expose lightweight preview helper for testing (?weather=snow|rain|mixed|none)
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
