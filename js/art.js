/* Emberhold, drawn with a fixed 3D camera. Logical view is 1600×900. */
window.Art = (() => {
  const W = 1600;
  const H = 900;
  const FOCAL = 820;

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rnd = mulberry32(412);
  const HOUSES = [];
  const FAR = [];
  (function buildCity() {
    let x = -280;
    while (x < 4600) {
      if (x > 1680 && x < 2680) { x = 2680; continue; }
      const w = 70 + rnd() * 120;
      const h = 160 + rnd() * 280;
      HOUSES.push({ x, w, h, depth: 0.08 + rnd() * 0.08, burn: rnd(), ruin: rnd() > 0.55, seed: rnd() * 20 });
      x += w + 16 + rnd() * 28;
    }
    x = -200;
    while (x < 4600) {
      if (x > 1500 && x < 2900) { x = 2900; continue; }
      const w = 50 + rnd() * 70;
      HOUSES.push({ x, w, h: 36 + rnd() * 54, depth: 0.96, burn: rnd() * 0.4, ruin: true, seed: rnd() * 10, near: true });
      x += w + 80 + rnd() * 120;
    }
    x = -500;
    while (x < 5000) {
      FAR.push({ x, w: 80 + rnd() * 150, h: 70 + rnd() * 160 });
      x += 140 + rnd() * 80;
    }
  })();

  let cam = null;
  const faces = [];

  function norm(v) {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }

  function depthZ(depth) {
    return 70 + (1 - depth) * 560;
  }

  function frameCamera(S) {
    const anchor = (S.camX || 0) + (S.scene === "cellar" ? 420 : 512);
    const eye = S.scene === "cellar"
      ? [anchor + 20, 210, 40]
      : [anchor - 36, 390, 20];
    const target = S.scene === "cellar"
      ? [anchor + 180, 18, 220]
      : [anchor + 150, 36, 300];
    const zaxis = norm(sub(eye, target));
    const xaxis = norm(cross([0, 1, 0], zaxis));
    const yaxis = cross(zaxis, xaxis);
    cam = { eye, xaxis, yaxis, zaxis, anchor };
  }

  function viewOf(x, y, z) {
    const d = [x - cam.eye[0], y - cam.eye[1], z - cam.eye[2]];
    return {
      x: d[0] * cam.xaxis[0] + d[1] * cam.xaxis[1] + d[2] * cam.xaxis[2],
      y: d[0] * cam.yaxis[0] + d[1] * cam.yaxis[1] + d[2] * cam.yaxis[2],
      z: -(d[0] * cam.zaxis[0] + d[1] * cam.zaxis[1] + d[2] * cam.zaxis[2]),
    };
  }

  function toScreen(v) {
    if (!v || v.z < 16) return null;
    return {
      sx: W * 0.5 + (v.x / v.z) * FOCAL,
      sy: H * 0.56 - (v.y / v.z) * FOCAL,
      scale: FOCAL / v.z,
      cz: v.z,
    };
  }

  function project(x, depth, camX) {
    if (!cam) frameCamera({ camX: camX || 0, scene: "street" });
    const p = toScreen(viewOf(x, 6, depthZ(depth)));
    return p || { sx: -9999, sy: -9999, scale: 0.2, cz: 1 };
  }

  function hexRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(hex, toward, t) {
    const a = hexRgb(hex);
    const b = hexRgb(toward);
    const c = a.map((v, i) => Math.max(0, Math.min(255, v + (b[i] - v) * t)) | 0);
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  function shade(hex, k, cz) {
    const fog = Math.max(0, Math.min(0.72, (cz - 520) / 1100));
    const night = [18, 14, 31];
    const rgb = hexRgb(hex).map((v, i) => {
      const lit = Math.max(0, Math.min(255, v * k));
      return (lit + (night[i] - lit) * fog) | 0;
    });
    return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  }

  function addFace(pts, hex, light, force) {
    const views = pts.map((p) => viewOf(p[0], p[1], p[2]));
    if (views.some((v) => v.z < 14)) return;
    const cz = views.reduce((s, v) => s + v.z, 0) / views.length;
    const screen = views.map(toScreen);
    if (screen.some((p) => !p)) return;
    const n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
    const mid = [(pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2, (pts[0][2] + pts[2][2]) / 2];
    if (!force && dot(n, sub(cam.eye, mid)) <= 0) return;
    const sun = dot(n, norm([-0.35, 0.82, -0.45]));
    const rim = Math.max(0, dot(n, norm([0.2, 0.15, -0.9])));
    const k = force ? (light || 1) * 0.95 : (light || 1) * (0.48 + Math.max(0, sun) * 0.55 + rim * 0.28);
    faces.push({ pts: screen, color: shade(hex, k, cz), cz });
  }

  function addBox(x, y, z, hw, hh, hd, hex, yaw, light) {
    const c = Math.cos(yaw || 0);
    const s = Math.sin(yaw || 0);
    const corner = (sx, sy, sz) => [x + sx * c - sz * s, y + sy, z + sx * s + sz * c];
    const p = [];
    for (const sx of [-hw, hw]) {
      for (const sy of [-hh, hh]) {
        for (const sz of [-hd, hd]) p.push(corner(sx, sy, sz));
      }
    }
    const face = (ids) => addFace(ids.map((i) => p[i]), hex, light);
    face([1, 3, 7, 5]);
    face([0, 4, 6, 2]);
    face([2, 6, 7, 3]);
    face([0, 1, 5, 4]);
    face([4, 5, 7, 6]);
    face([0, 2, 3, 1]);
  }

  function sky(ctx, S) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#07060f");
    g.addColorStop(0.42, "#120e1f");
    g.addColorStop(0.72, "#241428");
    g.addColorStop(1, "#1a0e12");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    for (let i = 0; i < 48; i++) {
      const x = (i * 137) % W;
      const y = (i * 53) % 260;
      ctx.globalAlpha = 0.25 + Math.sin(S.t * 1.4 + i) * 0.2;
      ctx.fillRect(x, y, i % 6 === 0 ? 2 : 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  function worldCity(S) {
    const span0 = cam.anchor - 900;
    const span1 = cam.anchor + 1600;
    for (let x = span0; x < span1; x += 220) {
      for (let z = -40; z < 980; z += 180) {
        addFace([
          [x, 0, z], [x + 220, 0, z], [x + 220, 0, z + 180], [x, 0, z + 180],
        ], (Math.floor(x / 220) + Math.floor(z / 180)) % 2 ? "#3a2848" : "#2a1c32", 1, true);
      }
    }
    for (let x = Math.floor(span0 / 90) * 90; x < span1; x += 90) {
      addBox(x, 0.6, 360, 0.8, 0.5, 300, "#2a2030", 0, 0.7);
    }
    FAR.forEach((b) => {
      if (b.x + b.w < span0 - 200 || b.x > span1 + 200) return;
      addBox(b.x + b.w / 2, b.h / 2, 820, b.w / 2, b.h / 2, 18, "#161222", 0, 0.55);
    });
    HOUSES.forEach((b) => {
      if (b.x + b.w < span0 - 80 || b.x > span1 + 80) return;
      const z = depthZ(b.depth);
      const h = b.ruin ? b.h * 0.62 : b.h;
      const hex = b.near ? "#3a2834" : "#3a3050";
      addBox(b.x + b.w / 2, h / 2, z, b.w / 2, h / 2, b.near ? 16 : 28, hex, 0, 1);
      if (!b.near && b.burn > 0.45) {
        addBox(b.x + b.w * 0.3, 6, z - 20, 10, 3, 6, "#ff7a3c", 0, 1.8);
      }
      const floors = 2 + (b.seed % 4 | 0);
      for (let i = 0; i < floors; i++) {
        const wy = 28 + i * 34;
        if (wy > h - 16) break;
        addBox(b.x + b.w * 0.5, wy, z - 30, 5, 4, 1.2, b.burn > 0.5 ? "#ffb15a" : "#3a2a22", 0, b.burn > 0.5 ? 1.7 : 0.6);
      }
    });
    gate(S);
    cathedral(S);
    rift(S);
  }

  function gate(S) {
    if (cam.anchor > 900) return;
    addBox(70, 150, depthZ(0.16), 26, 150, 22, "#2c2434", 0, 1);
    addBox(290, 140, depthZ(0.16), 24, 140, 20, "#2c2434", 0, 1);
    addBox(180, 250, depthZ(0.16), 90, 10, 16, "#4a3428", 0, 1.05);
    addBox(180, 8, depthZ(0.22), 34, 4, 14, "#ff7a3c", 0, 1.8);
  }

  function cathedral(S) {
    if (cam.anchor < 1400 || cam.anchor > 3200) return;
    const z = depthZ(0.1);
    addBox(2100, 170, z, 220, 170, 70, "#241c2e", 0, 1);
    addBox(1780, 240, z, 40, 240, 36, "#2a2236", 0, 1);
    addBox(2420, 220, z, 36, 220, 32, "#2a2236", 0, 1);
    const pulse = 1.3 + Math.sin(S.t * 2) * 0.25;
    addBox(2100, 250, z - 72, 28, 28, 4, "#ffc861", 0, pulse);
    addBox(2100, 20, depthZ(0.2), 80, 8, 30, "#3a2418", 0, 1);
  }

  function rift(S) {
    const x = cam.anchor + 620;
    const wob = Math.sin(S.t * 1.2) * 18;
    for (let i = 0; i < 8; i++) {
      const y = 180 + i * 48;
      addBox(x + Math.sin(S.t + i) * 16 + wob * (i / 8), y, 640, 6, 26, 4, i % 2 ? "#d8c4ff" : "#a35cff", 0, 1.8);
    }
  }

  function cellarWorld(S) {
    addFace([
      [cam.anchor - 500, 0, 20], [cam.anchor + 700, 0, 20],
      [cam.anchor + 700, 0, 520], [cam.anchor - 500, 0, 520],
    ], "#100c14", 0.8, true);
    for (let i = 0; i < 6; i++) {
      addBox(cam.anchor - 80 + i * 90, 90, depthZ(0.2), 8, 90, 10, "#1c1622", 0, 0.7);
      addBox(cam.anchor - 80 + i * 90, 90, depthZ(0.82), 8, 90, 10, "#1c1622", 0, 0.7);
    }
    addBox(cam.anchor + 200, 150, depthZ(0.5), 260, 8, 8, "#1a1420", 0, 0.6);
    const ringX = 460;
    const z = depthZ(0.62);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + S.t * 0.4;
      addBox(ringX + Math.cos(a) * 54, 3, z + Math.sin(a) * 22, 4, 2, 4, i % 2 ? "#ffc861" : "#a35cff", 0, 1.6);
    }
  }

  function ring(x, depth, radius, hex, light) {
    const z = depthZ(depth);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      addBox(x + Math.cos(a) * radius, 2, z + Math.sin(a) * radius * 0.42, 2.2, 1.2, 2.2, hex, 0, light || 1.3);
    }
  }

  function figure(e, S) {
    if (!e || e.state === "wait") return;
    if (e.state === "dead" && e.fade > 0.85) return;
    const z = depthZ(e.depth);
    const sink = e.state === "dead" ? e.fade * 18 : 0;
    const y0 = -sink;
    const face = e.facing || 1;
    const step = e.moving ? Math.sin(S.t * 10 + (e.phase || 0)) : 0;
    const tall = e.kind === "ashmaw" ? 1.45 : e.kind === "brute" ? 1.28 : e.kind === "vex" ? 1.14 : 1;
    const flash = e.hurtT > 0.02 ? "#fff1df" : null;
    const cloth = flash || (e.kind === "vex" ? "#141018" : e.kind === "husk" || e.kind === "caster" ? "#5a534c" : e.kind === "brute" ? "#4a3428" : e.kind === "ashmaw" ? "#24141c" : e.kind === "borin" ? "#3a2428" : e.kind === "civil" ? "#1c1622" : "#3a3148");
    const skin = flash || (e.kind === "vex" ? "#f4efe6" : e.kind === "husk" ? "#6e675f" : "#e2b89a");
    const trim = e.kind === "vex" ? "#a35cff" : e.kind === "husk" || e.kind === "caster" || e.kind === "brute" ? "#ff7a3c" : "#f2b84a";
    const h = 78 * tall;
    const yaw = face > 0 ? 0.15 : Math.PI - 0.15;
    addBox(e.x, 1.2, z, 10 * tall, 1, 6, "#0c0a10", 0, 0.45);
    if (e.kind !== "borin") {
      addBox(e.x - 4, y0 + 10, z, 3, 10, 3, cloth, yaw, 0.9);
      addBox(e.x + 4 + step * 2, y0 + 10, z, 3, 10, 3, cloth, yaw, 0.9);
    } else {
      addBox(e.x, y0 + 8, z, 8, 6, 7, cloth, yaw, 0.9);
    }
    addBox(e.x, y0 + 16 + h * 0.28, z, 11 * tall, h * 0.2, 7 * tall, cloth, yaw, 1);
    addBox(e.x, y0 + 16 + h * 0.46, z, 9 * tall, 1.4, 6 * tall, trim, yaw, 1.15);
    const headY = y0 + 16 + h * 0.62;
    addBox(e.x, headY, z, 8 * tall, 8 * tall, 7 * tall, e.kind === "vex" ? "#f3eee6" : skin, yaw, 1.05);
    if (e.kind === "vex") {
      const eye = S.eyeFlash > 0 ? 2.4 : 1.2;
      addBox(e.x + face * 4, headY + 1, z - 2, 1.1, 0.7, 0.6, "#a35cff", 0, eye);
      if (e.showDevice) addBox(e.x + face * 8, y0 + 28, z, 3, 3, 2, "#1a1020", 0, 1);
      if (e.showDevice) addBox(e.x + face * 8, y0 + 28, z, 1.2, 1.2, 1.2, "#a35cff", 0, 1.8);
    }
    if (e.kind === "kael") {
      addBox(e.x, headY + 6, z, 5.4, 1.6, 5.2, "#16110e", yaw, 1);
      addBox(e.x - 6, y0 + h * 0.55, z, 2, 5, 2, "#f2b84a", yaw, 1.2);
    }
    if (e.kind === "ashmaw") {
      addBox(e.x - face * 6, y0 + h * 0.7, z + 2, 3, h * 0.35, 1.4, "#4a1020", yaw, 0.8);
      addBox(e.x + face * 10, y0 + h * 0.42, z, 4, 4, 4, "#ffb15a", 0, 1.9);
    }
    if (e.kind === "brute") addBox(e.x, y0 + h * 0.4, z + 4, 4, 4, 2, "#ff4d6a", 0, 1.5);
    const swing = e.swinging ? e.swingT : (e.skillT > 0 ? 1 - e.skillT / 0.34 : 0);
    const arm = e.swinging || e.skillT > 0 ? -0.4 + swing * 1.3 : 0.2 + step * 0.15;
    const sx = e.x + face * (12 + Math.cos(arm) * 16);
    const sy = y0 + h * 0.55 + Math.sin(arm) * 10;
    if (e.kind === "kael" || e.kind === "vex" || e.kind === "ashmaw" || e.kind === "borin") {
      const blade = e.kind === "vex" ? "#b794ff" : e.kind === "ashmaw" ? "#c8b8a4" : "#e7ebf2";
      addBox(sx, sy, z, 2.2, 2.2, 2.2, cloth, 0, 1);
      addBox(sx + face * 14, sy + 6, z, 12, 1.3, 1.3, flash || blade, 0, e.kind === "vex" ? 1.5 : 1.15);
    }
    if (e.kind === "kael" && !e.ghost && S.flags && S.flags.ember) ring(e.x, e.depth, 18, "#ffc861", 1.4);
    else if (e.kind === "kael" && !e.ghost) ring(e.x, e.depth, 16, "#ffc861", 0.7);
    if (e.magicT > 0) ring(e.x, e.depth, 26 + (0.45 - e.magicT) * 30, "#a35cff", 1.7);
  }

  function spells(S) {
    (S.arcs || []).forEach((a) => {
      const z = depthZ(a.depth);
      for (let i = -3; i <= 3; i++) {
        const ang = i * 0.28;
        addBox(a.x + a.facing * Math.cos(ang) * 16, 32, z + Math.sin(ang) * 26, 3, 12, 3, "#ffc861", 0, 1.7);
      }
    });
    (S.bolts || []).forEach((b) => {
      const z = depthZ(b.depth);
      const hex = b.magic ? (b.empowered ? "#ffc861" : "#c9a6ff") : "#ffb15a";
      addBox(b.x, b.magic ? 28 : 18, z, b.magic ? 6 : 4, b.magic ? 6 : 3, b.magic ? 6 : 3, hex, S.t * 4, 1.8);
    });
    (S.enemies || []).forEach((e) => {
      if (!e.tele) return;
      if (e.tele.kind === "circle") ring(e.tele.x, e.tele.depth, e.tele.r * 0.55, "#ff4d6a", 1.2);
      else {
        const z = depthZ(e.tele.depth);
        const mid = (e.tele.x + e.tele.x2) / 2;
        addBox(mid, 2, z, Math.abs(e.tele.x2 - e.tele.x) / 2, 1.4, 7, "#ff4d6a", 0, 1.3);
      }
    });
  }

  function paint(ctx) {
    faces.sort((a, b) => b.cz - a.cz);
    faces.forEach((f) => {
      ctx.beginPath();
      ctx.moveTo(f.pts[0].sx, f.pts[0].sy);
      for (let i = 1; i < f.pts.length; i++) ctx.lineTo(f.pts[i].sx, f.pts[i].sy);
      ctx.closePath();
      ctx.fillStyle = f.color;
      ctx.fill();
    });
  }

  function overlays(ctx, S) {
    (S.parts || []).forEach((p) => {
      const pos = p.world ? project(p.x, p.y, S.camX) : { sx: p.x, sy: p.y, scale: 1 };
      const a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(pos.sx, pos.sy, p.r * (p.world ? pos.scale : 1), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    (S.nums || []).forEach((n) => {
      const p = project(n.x, n.y, S.camX);
      const k = n.t / n.max;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = n.crit ? "#ffc861" : "#fff1df";
      ctx.font = n.crit ? "700 22px Outfit, sans-serif" : "600 16px Outfit, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(n.text, p.sx, p.sy - 46 * p.scale - k * 28);
    });
    ctx.globalAlpha = 1;
  }

  function vignette(ctx, S) {
    const g = ctx.createRadialGradient(W * 0.45, H * 0.5, H * 0.2, W * 0.5, H * 0.5, H * 0.78);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const hp = S.player ? S.player.hp / S.player.maxHp : 1;
    if (hp < 0.3 && S.mode === "play") {
      ctx.fillStyle = `rgba(255, 40, 60, ${0.08 + Math.sin(S.t * 6) * 0.04})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function draw(ctx, S) {
    faces.length = 0;
    frameCamera(S);
    sky(ctx, S);
    if (S.scene === "cellar") cellarWorld(S);
    else worldCity(S);
    const actors = [];
    if (S.player) actors.push(S.player);
    if (S.vex && S.vex.on) actors.push(S.vex);
    if (S.borin && S.borin.on) actors.push(S.borin);
    (S.enemies || []).forEach((e) => actors.push(e));
    (S.crowd || []).forEach((c) => { if (S.player && S.player.x < 900) actors.push(c); });
    (S.ghosts || []).forEach((g) => actors.push(g));
    actors.forEach((e) => figure(e, S));
    spells(S);
    paint(ctx);
    overlays(ctx, S);
    vignette(ctx, S);
  }

  function minimap(ctx, S) {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(10, 8, 16, 0.2)";
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
    ctx.fill();
    const span = S.scene === "cellar" ? 800 : 3900;
    const to = (x, depth) => {
      const u = x / span;
      const ang = u * Math.PI * 1.55 - Math.PI * 0.95;
      const rad = 28 + depth * 48;
      return [w / 2 + Math.cos(ang) * rad, h / 2 + Math.sin(ang) * rad * 0.72];
    };
    ctx.strokeStyle = "rgba(255,200,97,0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    const a = to(0, 0.5);
    const b = to(span, 0.5);
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    (S.enemies || []).forEach((e) => {
      if (e.state !== "live") return;
      const p = to(e.x, e.depth);
      ctx.fillStyle = e.kind === "ashmaw" || e.kind === "brute" ? "#ff4d6a" : "#ffb15a";
      ctx.fillRect(p[0], p[1], 4, 4);
    });
    if (S.player) {
      const p = to(S.player.x, S.player.depth);
      ctx.fillStyle = "#ffc861";
      ctx.beginPath();
      ctx.arc(p[0], p[1], 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return { draw, minimap, project, W, H };
})();
