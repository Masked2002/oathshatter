/* Oathshatter — Emberhold, the first night. */
(() => {
  const canvas = document.getElementById("view");
  const ctx = canvas.getContext("2d");
  const mapCtx = document.getElementById("map").getContext("2d");
  const app = document.getElementById("app");
  const STATS = {
    husk: { hp: 42, dmg: 9, speed: 78, wind: 0.72, range: 56, gold: 5, xp: 8 },
    caster: { hp: 36, dmg: 11, speed: 52, wind: 0.62, range: 230, gold: 5, xp: 10 },
    brute: { hp: 260, dmg: 16, speed: 50, wind: 0.86, range: 84, gold: 15, xp: 26 },
    ashmaw: { hp: 980, dmg: 22, speed: 64, wind: 0.8, range: 96, gold: 50, xp: 80 },
  };
  const SPAWNS = [
    ["g1", "gate", 1, "husk", 500, 0.48],
    ["g2", "gate", 1, "husk", 560, 0.72],
    ["g3", "gate", 1, "husk", 640, 0.42],
    ["g4", "gate", 1, "husk", 700, 0.64],
    ["s1", "street", 1, "husk", 1020, 0.5],
    ["s2", "street", 1, "husk", 1100, 0.74],
    ["s3", "street", 1, "caster", 1200, 0.4],
    ["s4", "street", 2, "husk", 1340, 0.58],
    ["s5", "street", 2, "husk", 1420, 0.78],
    ["p1", "pack", 1, "husk", 2520, 0.46],
    ["p2", "pack", 1, "husk", 2600, 0.7],
    ["p3", "pack", 1, "husk", 2680, 0.52],
    ["p4", "pack", 1, "brute", 2780, 0.62],
    ["b1", "boss", 1, "ashmaw", 3320, 0.58],
  ];

  const Input = { keys: {}, jx: 0, jy: 0, joy: false, attack: false, skill: false, dash: false, heal: false, advance: false, lastTap: 0 };
  const S = {
    t: 0, playT: 0, mode: "opening", scene: "street", camX: 80, shake: 0, hitstop: 0,
    openStep: 0, openTick: 0, blockX: 760, flags: {}, barks: [], toast: 0,
    player: null, vex: null, borin: null, enemies: [], bolts: [], arcs: [], parts: [], nums: [], ghosts: [], crowd: [],
    gold: 0, eyeFlash: 0, dpr: 1, deathT: 0,
  };
  window.Oath = S;

  const Sound = {
    ctx: null, gain: null, muted: false,
    ready() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0.015;
      this.gain.connect(this.ctx.destination);
      const a = this.ctx.createOscillator();
      const b = this.ctx.createOscillator();
      a.type = "sine"; b.type = "triangle";
      a.frequency.value = 55; b.frequency.value = 82;
      a.connect(this.gain); b.connect(this.gain);
      a.start(); b.start();
      this.applyMute();
    },
    applyMute() {
      if (this.gain) this.gain.gain.value = this.muted ? 0 : 0.015;
      document.getElementById("btn-mute").classList.toggle("on", !this.muted);
    },
    blip(freq, dur, type, vol, slide) {
      if (!this.ctx || this.muted) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || "sine";
      o.frequency.value = freq;
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), this.ctx.currentTime + dur);
      g.gain.value = vol;
      g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(); o.stop(this.ctx.currentTime + dur + 0.02);
    },
    noise(dur, vol, freq) {
      if (!this.ctx || this.muted) return;
      const n = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.value = vol;
      src.connect(filter); filter.connect(g); g.connect(this.ctx.destination);
      src.start();
    },
    play(kind) {
      if (kind === "swing") { this.noise(0.08, 0.08, 900); this.blip(220, 0.06, "triangle", 0.03, -80); }
      else if (kind === "hit") { this.noise(0.07, 0.12, 1400); this.blip(540, 0.08, "square", 0.02, -200); }
      else if (kind === "hurt") { this.noise(0.12, 0.16, 200); this.blip(90, 0.2, "sawtooth", 0.04, -40); }
      else if (kind === "dash") { this.noise(0.12, 0.06, 1600); this.blip(420, 0.12, "sine", 0.03, 300); }
      else if (kind === "skill") { this.noise(0.16, 0.1, 700); this.blip(660, 0.18, "triangle", 0.04, -240); }
      else if (kind === "heal") { this.blip(520, 0.12, "sine", 0.04, 80); this.blip(780, 0.18, "sine", 0.03, 40); }
      else if (kind === "magic") { this.blip(640, 0.14, "sine", 0.05, 220); this.blip(980, 0.2, "triangle", 0.035, -80); }
      else if (kind === "die") { this.blip(140, 0.4, "sawtooth", 0.05, -90); }
      else if (kind === "roar") { this.blip(70, 0.45, "sawtooth", 0.06, -30); this.noise(0.3, 0.08, 120); }
      else if (kind === "ui") this.blip(480, 0.05, "sine", 0.03, 0);
    },
  };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function xpNeed(level) { return Math.floor(40 * Math.pow(level, 1.7)); }
  function dist2(x, d, x2, d2) {
    const dx = x - x2;
    const dy = (d - d2) * 210;
    return dx * dx + dy * dy;
  }

  function makeEnemy(row) {
    const [id, zone, wave, kind, x, depth] = row;
    const st = STATS[kind];
    return {
      id, zone, wave, kind, x, depth, facing: -1, state: "wait", armed: zone === "gate" && wave === 1,
      hp: st.hp, maxHp: st.hp, wind: 0, tele: null, cool: 0.4, hurtT: 0, fade: 0,
      pattern: 0, marked: false, phase: x, gold: st.gold, xp: st.xp, on: true, moving: false,
      swinging: false, swingT: 0, skillT: 0,
    };
  }

  function makePlayer() {
    return {
      kind: "kael", x: 190, depth: 0.62, facing: 1, on: true, state: "live", fade: 0,
      hp: 100, maxHp: 100, energy: 16, dashes: 2, dashCd: 0, dashing: 0, dashVx: 0, dashVd: 0,
      iframes: 0, swinging: false, swingT: 0, combo: 0, comboTimer: 0, buffer: false, hitDone: false,
      didCombo3: false, skillT: 0, skillCd: 0, hurtT: 0, stun: 0, moving: false, magicCd: 0, magicT: 0,
      level: 1, xp: 0, phase: 0, ghostT: 0,
    };
  }

  function fresh() {
    S.t = 0; S.playT = 0; S.mode = "opening"; S.scene = "street"; S.camX = 80; S.shake = 0; S.hitstop = 0;
    S.openStep = 0; S.openTick = 0; S.flags = {}; S.barks = []; S.toast = 0; S.gold = 0; S.eyeFlash = 0;
    S.deathT = 0; S.borin = null; S.vex = null;
    S.player = makePlayer();
    S.enemies = SPAWNS.map(makeEnemy);
    S.bolts = []; S.arcs = []; S.parts = []; S.nums = []; S.ghosts = [];
    S.crowd = [0, 1, 2, 3, 4, 5].map((i) => ({
      kind: "civil", x: 360 + i * 90, depth: 0.2 + (i % 3) * 0.03, facing: -1,
      state: "live", fade: 0, moving: true, on: true, phase: i, hurtT: 0,
    }));
    app.className = "opening";
    hide(document.getElementById("panel"));
    hide(document.getElementById("sub"));
    hide(document.getElementById("banner"));
    document.getElementById("begin").hidden = true;
    document.getElementById("open-loc").hidden = true;
    document.getElementById("open-line").hidden = false;
    setOpenLine();
    syncHud();
  }

  function hide(el) { el.classList.add("hidden"); }
  function show(el) { el.classList.remove("hidden"); }

  const OPEN_LINES = [
    "412 years ago, six lands swore the Oath of Embers.",
    "Three nights ago, the sky split open.",
    "Emberhold is the last wall.",
  ];

  function setOpenLine() {
    const line = document.getElementById("open-line");
    const loc = document.getElementById("open-loc");
    const begin = document.getElementById("begin");
    if (S.openStep < 3) {
      line.hidden = false;
      loc.hidden = true;
      begin.hidden = true;
      line.textContent = OPEN_LINES[S.openStep];
    } else if (S.openStep === 3) {
      line.hidden = true;
      loc.hidden = false;
      begin.hidden = true;
    } else {
      line.hidden = true;
      loc.hidden = false;
      begin.hidden = false;
    }
  }

  function advanceOpen() {
    if (S.openStep >= 4) { startPlay(); return; }
    S.openStep++;
    S.openTick = 0;
    setOpenLine();
    Sound.play("ui");
  }

  function startPlay() {
    Sound.ready();
    S.mode = "play";
    app.className = "play";
    S.camX = S.player.x - 512;
    S.player.iframes = 2.4;
    bark("BORIN", "Hold the line!");
    bark("TAMSIN", "They keep coming!");
    bark("KAEL", "Then we keep holding.");
  }

  function bark(who, text, time) {
    if (S.barks.length > 4) return;
    S.barks.push({ who, text, time: time || 1.55 });
  }

  function zoneClear(zone) {
    const list = S.enemies.filter((e) => e.zone === zone);
    return list.length > 0 && list.every((e) => e.state === "dead");
  }
  function waveDead(zone, wave) {
    const list = S.enemies.filter((e) => e.zone === zone && e.wave === wave);
    return list.length > 0 && list.every((e) => e.state === "dead");
  }
  function arm(zone, wave) {
    S.enemies.forEach((e) => {
      if (e.zone === zone && e.wave === wave && e.state !== "dead") e.armed = true;
    });
  }
  function reviveZone(zone) {
    S.enemies.forEach((e) => {
      if (e.zone !== zone) return;
      const st = STATS[e.kind];
      e.state = "wait";
      e.armed = e.wave === 1 || zone === "boss";
      e.hp = st.hp;
      e.wind = 0;
      e.tele = null;
      e.fade = 0;
      e.hurtT = 0;
      e.cool = 0.6;
    });
    if (zone === "boss") S.flags.half = false;
  }

  function lockX() {
    if (S.scene === "cellar") return 560;
    if (!zoneClear("gate")) return 760;
    if (!S.flags.vexJoined) return 820;
    if (!zoneClear("street")) return 1560;
    if (!S.flags.borinDone) return 2260;
    if (!zoneClear("pack")) return 3000;
    if (!S.flags.bossDead) return 3560;
    return 3780;
  }
  function minX() {
    if (S.scene === "cellar") return 40;
    if (S.flags.bossLive && !S.flags.bossDead) return 3040;
    return 70;
  }
  function checkpoint() {
    if (S.scene === "cellar") return { x: 140, depth: 0.62, scene: "cellar" };
    if (S.flags.bossLive && !S.flags.bossDead) return { x: 3080, depth: 0.62, scene: "street" };
    if (zoneClear("pack")) return { x: 3040, depth: 0.6, scene: "street" };
    if (S.flags.borinDone) return { x: 2320, depth: 0.62, scene: "street" };
    if (zoneClear("street")) return { x: 1620, depth: 0.6, scene: "street" };
    if (S.flags.vexJoined) return { x: 880, depth: 0.62, scene: "street" };
    return { x: 200, depth: 0.62, scene: "street" };
  }

  function objective() {
    if (S.scene === "cellar") return "The Waystone";
    if (!zoneClear("gate")) return "Hold the gate";
    if (!S.flags.vexJoined) return "A violet blade";
    if (!S.player.didCombo3 && !zoneClear("street")) return "One. Two. Three.";
    if (!zoneClear("street")) return "Cross Ember Street";
    if (!S.flags.borinDone) return "Reach the cathedral";
    if (!zoneClear("pack")) return "Break the loud one first";
    if (!S.flags.bossDead) return "The Flame goes out tonight";
    return "The cellar is open";
  }
  function regionName() {
    if (S.scene === "cellar") return "Waystone Hall";
    const x = S.player.x;
    if (x < 820) return "The Last Gate";
    if (x < 1600) return "Ember Street";
    if (x < 2400) return "Cathedral Steps";
    if (x < 3100) return "The Stair";
    return "The Nave";
  }

  function puff(x, y, color, n, world) {
    for (let i = 0; i < n; i++) {
      if (S.parts.length > 340) return;
      S.parts.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * (world ? 0.05 : 16),
        vx: (Math.random() - 0.5) * (world ? 40 : 30),
        vy: world ? -0.05 - Math.random() * 0.1 : -20 - Math.random() * 50,
        life: 0.4 + Math.random() * 0.5,
        max: 0.9,
        color,
        r: 1.5 + Math.random() * 2.4,
        world: !!world,
      });
    }
  }
  function numeral(x, y, text, crit) {
    S.nums.push({ x, y, text: String(text), crit: !!crit, t: 0, max: 0.7 });
  }

  function nearest(from, maxX, maxD) {
    let best = null;
    let score = 1e9;
    S.enemies.forEach((e) => {
      if (e.state !== "live") return;
      const dx = Math.abs(e.x - from.x);
      const dd = Math.abs(e.depth - from.depth);
      if (dx < maxX && dd < maxD) {
        const s = dx + dd * 200;
        if (s < score) { score = s; best = e; }
      }
    });
    return best;
  }

  function hurtEnemy(e, dmg, crit, kb) {
    if (!e || e.state !== "live") return;
    e.hp -= dmg;
    e.hurtT = 0.14;
    e.x += kb || 0;
    numeral(e.x, e.depth, Math.round(dmg), crit);
    puff(e.x, e.depth, crit ? "#ffc861" : "#ffd8a8", 8, true);
    if (e.hp <= 0) killEnemy(e);
    else Sound.play("hit");
  }
  function killEnemy(e) {
    e.state = "dead";
    e.tele = null;
    e.hp = 0;
    e.fade = 0;
    S.gold += e.gold;
    numeral(e.x, e.depth, "+" + e.gold, true);
    gainXp(e.xp);
    puff(e.x, e.depth, "#c8beb0", 16, true);
    Sound.play("hit");
    if (e.kind === "brute") {
      S.player.magicCd = 0;
      bark("KAEL", "Cast again.");
    }
    if (e.kind === "ashmaw") {
      S.flags.bossDead = true;
      S.flags.bossLive = false;
      bark("VEX", "Not tonight.");
      Sound.play("roar");
    } else if (S.flags.ember && Math.random() < 0.25 && S.barks.length < 2) {
      bark("KAEL", "For Borin!");
    }
  }
  function gainXp(amount) {
    const p = S.player;
    p.xp += amount;
    let need = xpNeed(p.level);
    while (p.xp >= need) {
      p.xp -= need;
      p.level++;
      p.maxHp += 8;
      p.hp = Math.min(p.maxHp, p.hp + 8);
      need = xpNeed(p.level);
      toast("Level " + p.level);
      Sound.play("heal");
    }
  }
  function hurtPlayer(dmg) {
    const p = S.player;
    if (p.iframes > 0 || S.mode !== "play") return;
    p.hp -= dmg;
    p.hurtT = 0.28;
    p.iframes = 0.48;
    p.stun = 0.16;
    S.shake = Math.max(S.shake, 9);
    numeral(p.x, p.depth, Math.round(dmg), false);
    Sound.play("hurt");
    if (p.hp <= 0) {
      p.hp = 0;
      die();
    } else if (p.hp / p.maxHp < 0.3 && !S.flags.lowBark) {
      S.flags.lowBark = true;
      bark("KAEL", "Hold on!");
    }
  }
  function die() {
    S.mode = "dead";
    S.deathT = 0;
    S.enemies.forEach((e) => {
      if (e.state === "live") e.x += Math.sign(e.x - S.player.x || 1) * 70;
    });
    app.className = "dead";
    Sound.play("die");
    openPanel("The line broke", "Rise", "Gold stays in your hand. The street takes you back.", "Rise", null);
  }

  function strike(dmg, crit, kb) {
    const p = S.player;
    const reach = crit ? 128 : 112;
    let hit = false;
    S.enemies.forEach((e) => {
      if (e.state !== "live") return;
      const dx = (e.x - p.x) * p.facing;
      if (dx > -36 && dx < reach && Math.abs(e.depth - p.depth) < 0.28) {
        hurtEnemy(e, dmg, crit, p.facing * kb);
        hit = true;
      }
    });
    if (hit) {
      p.energy = clamp(p.energy + (crit ? 22 : 14), 0, 100);
      if (crit) { S.hitstop = 0.045; S.shake = Math.max(S.shake, 6); }
    }
  }

  function crescent() {
    const p = S.player;
    if (p.energy < 40 || p.skillCd > 0 || p.stun > 0) {
      Sound.play("ui");
      if (p.energy < 40) numeral(p.x, p.depth, "Low", false);
      return;
    }
    const target = nearest(p, 240, 0.4);
    if (target) p.facing = target.x < p.x ? -1 : 1;
    p.energy -= 40;
    p.skillCd = 1.15;
    p.skillT = 0.34;
    p.swinging = false;
    Sound.play("skill");
    S.hitstop = 0.03;
    S.shake = Math.max(S.shake, 7);
    S.arcs.push({
      x: p.x + p.facing * 28,
      depth: p.depth,
      vx: p.facing * 460,
      life: 0.4,
      max: 0.4,
      facing: p.facing,
      hit: {},
    });
    puff(p.x + p.facing * 36, p.depth, "#ffc861", 16, true);
  }

  function updateArcs(dt) {
    S.arcs.forEach((a) => {
      a.x += a.vx * dt;
      a.life -= dt;
      S.enemies.forEach((e) => {
        if (e.state !== "live" || a.hit[e.id]) return;
        const along = (e.x - a.x) * a.facing;
        if (along > -40 && along < 54 && Math.abs(e.depth - a.depth) < 0.34) {
          a.hit[e.id] = true;
          hurtEnemy(e, 48, true, a.facing * 46);
        }
      });
    });
    S.arcs = S.arcs.filter((a) => a.life > 0);
  }

  function tryDash() {
    const p = S.player;
    if (S.mode !== "play" || p.dashes <= 0 || p.dashing > 0) return;
    let dx = Input.jx || 0;
    let dy = Input.jy || 0;
    if (Input.keys.KeyA || Input.keys.ArrowLeft) dx -= 1;
    if (Input.keys.KeyD || Input.keys.ArrowRight) dx += 1;
    if (Input.keys.KeyW || Input.keys.ArrowUp) dy -= 1;
    if (Input.keys.KeyS || Input.keys.ArrowDown) dy += 1;
    if (Math.hypot(dx, dy) < 0.25) {
      const threat = nearest(p, 180, 0.4);
      if (threat) {
        dx = p.x - threat.x;
        dy = (p.depth - threat.depth) * 3;
        if (Math.hypot(dx, dy) < 10) dx = -(p.facing || 1);
      } else {
        dx = p.facing || 1;
        dy = 0;
      }
    }
    const len = Math.hypot(dx, dy) || 1;
    p.dashes--;
    if (p.dashCd <= 0) p.dashCd = 2.5;
    p.dashing = 0.16;
    p.dashVx = (dx / len) * 820;
    p.dashVd = (dy / len) * 1.05;
    p.facing = dx < 0 ? -1 : 1;
    p.iframes = Math.max(p.iframes, 0.24);
    p.swinging = false;
    p.ghostT = 0;
    S.enemies.forEach((e) => { e.marked = false; });
    Sound.play("dash");
  }

  function tryMagic() {
    const p = S.player;
    if (p.magicCd > 0 || p.stun > 0) {
      Sound.play("ui");
      return;
    }
    const target = nearest(p, 360, 0.55);
    const empowered = !!S.flags.ember;
    if (target) p.facing = target.x < p.x ? -1 : 1;
    p.magicCd = empowered ? 2.4 : 3.2;
    p.magicT = 0.45;
    Sound.play("magic");
    S.bolts.push({
      x: p.x + p.facing * 20,
      depth: p.depth,
      vx: 0,
      dmg: empowered ? 46 : 32,
      life: 1.15,
      magic: true,
      empowered,
      target,
    });
    puff(p.x, p.depth, empowered ? "#ffc861" : "#a35cff", 12, true);
  }

  function beginWind(e) {
    const p = S.player;
    e.facing = p.x < e.x ? -1 : 1;
    const half = e.kind === "ashmaw" && e.hp < e.maxHp * 0.5;
    e.wind = (STATS[e.kind].wind) * (half ? 0.72 : 1);
    if (e.kind === "husk" && bruteNear(e)) e.wind *= 0.85;
    const line = e.kind === "caster" || (e.kind === "ashmaw" && e.pattern % 2 === 1);
    e.pattern++;
    if (line) {
      const dir = e.facing;
      e.tele = { kind: "line", x: e.x, depth: p.depth, x2: e.x + dir * 300, depth2: p.depth, t: 0, dur: e.wind, r: 18 };
    } else {
      const r = e.kind === "ashmaw" ? 78 : e.kind === "brute" ? 66 : 42;
      e.tele = { kind: "circle", x: p.x, depth: p.depth, t: 0, dur: e.wind, r };
    }
  }
  function bruteNear(e) {
    return S.enemies.some((b) => b.kind === "brute" && b.state === "live" && Math.abs(b.x - e.x) < 170 && Math.abs(b.depth - e.depth) < 0.25);
  }
  function resolveWind(e) {
    const tele = e.tele;
    e.tele = null;
    e.wind = 0;
    e.cool = e.kind === "caster" ? 1.7 : e.kind === "ashmaw" ? 0.95 : 0.9;
    if (!tele || S.mode !== "play") return;
    if (e.kind === "caster") {
      S.bolts.push({ x: e.x + e.facing * 18, depth: tele.depth, vx: e.facing * 320, dmg: STATS.caster.dmg, life: 2 });
      Sound.play("swing");
      return;
    }
    if (S.player.iframes > 0) return;
    let hit = false;
    if (tele.kind === "circle") hit = dist2(S.player.x, S.player.depth, tele.x, tele.depth) < tele.r * tele.r;
    else {
      const a = Math.min(tele.x, tele.x2) - 16;
      const b = Math.max(tele.x, tele.x2) + 16;
      hit = S.player.x > a && S.player.x < b && Math.abs(S.player.depth - tele.depth) < 0.12;
    }
    if (hit) hurtPlayer(STATS[e.kind].dmg);
  }

  function updateEnemy(e, dt) {
    if (e.state === "dead") { e.fade = Math.min(1, e.fade + dt * 0.7); return; }
    if (e.state !== "live") return;
    e.hurtT = Math.max(0, e.hurtT - dt);
    e.cool -= dt;
    const p = S.player;
    e.facing = p.x < e.x ? -1 : 1;
    if (e.wind > 0) {
      e.moving = false;
      e.wind -= dt;
      if (e.tele) e.tele.t += dt;
      if (e.tele && e.tele.t > e.tele.dur * 0.72 && e.kind !== "caster") {
        const gap = e.tele.x - e.x;
        if (Math.abs(gap) > 72) e.x += Math.sign(gap) * 90 * dt;
      }
      if (e.wind <= 0) resolveWind(e);
      return;
    }
    const dx = p.x - e.x;
    const dd = p.depth - e.depth;
    let speed = STATS[e.kind].speed;
    if (e.kind === "husk" && bruteNear(e)) speed *= 1.18;
    const flank = (e.id.charCodeAt(1) + e.id.charCodeAt(0)) % 2 === 0 ? 0.14 : -0.14;
    const hold = e.kind === "brute" ? 96 : e.kind === "ashmaw" ? 110 : 78;
    if (e.kind === "caster") {
      const adx = Math.abs(dx);
      const dir = adx < 170 ? -Math.sign(dx || 1) : adx > 250 ? Math.sign(dx) : 0;
      e.x += dir * speed * dt;
      e.depth += clamp(p.depth + flank - e.depth, -1, 1) * 0.35 * dt;
      e.moving = dir !== 0;
    } else {
      if (Math.abs(dx) > hold) e.x += Math.sign(dx) * speed * dt;
      else if (Math.abs(dx) < hold * 0.72) e.x -= Math.sign(dx || 1) * speed * 0.7 * dt;
      e.depth += clamp(p.depth + flank - e.depth, -1, 1) * 0.4 * dt;
      e.moving = Math.abs(dx) > hold * 0.85 && Math.abs(dx) < hold * 1.15 ? false : Math.abs(dx) > 8;
    }
    e.depth = clamp(e.depth, 0.36, 0.9);
    const huskBusy = e.kind === "husk" && S.enemies.some((o) => o !== e && o.kind === "husk" && o.wind > 0);
    const melee = e.kind === "brute" ? 108 : e.kind === "ashmaw" ? 124 : 96;
    const inRange = e.kind === "caster" ? Math.abs(dx) < 260 && Math.abs(dx) > 80 : Math.abs(dx) > hold * 0.7 && Math.abs(dx) < melee && Math.abs(dd) < 0.28;
    if (!huskBusy && inRange && e.cool <= 0) beginWind(e);
    if (e.kind === "ashmaw" && e.hp < e.maxHp * 0.5 && !S.flags.half) {
      S.flags.half = true;
      bark("ASHMAW", "Rian sends his regards!");
      bark("KAEL", "Rian?");
      bark("VEX", "Later.");
      S.shake = 8;
    }
  }

  function updateVex(dt) {
    const v = S.vex;
    if (!v || !v.on) return;
    v.hurtT = 0;
    v.skillT = Math.max(0, (v.skillT || 0) - dt);
    if (v.swinging) {
      v.swingT += dt / 0.24;
      if (v.swingT >= 1) v.swinging = false;
    }
    if (S.mode !== "play") { v.moving = false; return; }
    const p = S.player;
    const goalX = p.x - 72 * (p.facing || 1);
    const goalD = clamp(p.depth + 0.05, 0.36, 0.9);
    v.x += clamp(goalX - v.x, -260 * dt, 260 * dt);
    v.depth += clamp(goalD - v.depth, -0.8 * dt, 0.8 * dt);
    v.moving = Math.abs(goalX - v.x) > 6;
    v.facing = p.facing || 1;
    v.cool = (v.cool || 0) - dt;
    v.shadow = (v.shadow || 0) - dt;
    const target = nearest(v, 110, 0.26);
    if (target && v.shadow <= 0) {
      v.shadow = 5.4;
      v.swinging = true;
      v.swingT = 0;
      v.skillT = 0.2;
      hurtEnemy(target, 24, true, v.facing * 28);
      puff(target.x, target.depth, "#a35cff", 12, true);
      Sound.play("skill");
    } else if (target && v.cool <= 0) {
      v.cool = 0.62;
      v.swinging = true;
      v.swingT = 0;
      v.combo = ((v.combo || 0) % 3) + 1;
      hurtEnemy(target, 11, false, v.facing * 8);
    }
  }

  function updatePlayer(dt) {
    const p = S.player;
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.iframes = Math.max(0, p.iframes - dt);
    p.stun = Math.max(0, p.stun - dt);
    p.skillT = Math.max(0, p.skillT - dt);
    p.skillCd = Math.max(0, p.skillCd - dt);
    p.magicCd = Math.max(0, (p.magicCd || 0) - dt);
    p.magicT = Math.max(0, (p.magicT || 0) - dt);
    p.comboTimer = Math.max(0, p.comboTimer - dt);
    if (p.dashes < 2) {
      p.dashCd -= dt;
      if (p.dashCd <= 0) {
        p.dashes++;
        p.dashCd = p.dashes >= 2 ? 0 : 2.5;
      }
    }
    if (S.mode !== "play") { p.moving = false; p.dashing = 0; return; }

    if (Input.attack && p.stun <= 0) {
      Input.attack = false;
      if (p.swinging) p.buffer = true;
      else beginSwing(p);
    }
    if (Input.skill) { Input.skill = false; crescent(); }
    if (Input.dash) { Input.dash = false; tryDash(); }
    if (Input.heal) { Input.heal = false; tryMagic(); }

    if (p.swinging) {
      p.swingT += dt / 0.22;
      if (!p.hitDone && p.swingT >= 0.34) {
        p.hitDone = true;
        const dmg = [16, 19, 34][p.combo - 1] || 16;
        strike(dmg, p.combo === 3, p.combo === 3 ? 34 : 12);
        if (p.combo === 3) p.didCombo3 = true;
      }
      if (p.swingT >= 1) {
        p.swinging = false;
        if (p.buffer && p.combo < 3 && p.comboTimer > 0) {
          p.buffer = false;
          beginSwing(p);
        } else p.buffer = false;
      }
    }

    if (p.dashing > 0) {
      p.dashing -= dt;
      p.x += p.dashVx * dt;
      p.depth += p.dashVd * dt;
      p.moving = true;
      p.ghostT -= dt;
      if (p.ghostT <= 0) {
        p.ghostT = 0.035;
        S.ghosts.push({ kind: "kael", x: p.x, depth: p.depth, facing: p.facing, state: "live", fade: 0, life: 1, hurtT: 0, phase: p.phase, ghost: true });
      }
      S.enemies.forEach((e) => {
        if (e.state === "live" && !e.marked && dist2(p.x, p.depth, e.x, e.depth) < 46 * 46) {
          e.marked = true;
          hurtEnemy(e, 18, true, Math.sign(p.dashVx || p.facing) * 16);
          p.energy = clamp(p.energy + 8, 0, 100);
        }
      });
    } else if (p.stun <= 0 && !p.swinging) {
      let mx = Input.jx || 0;
      let my = Input.jy || 0;
      if (!Input.joy) {
        mx = 0; my = 0;
        if (Input.keys.KeyA || Input.keys.ArrowLeft) mx -= 1;
        if (Input.keys.KeyD || Input.keys.ArrowRight) mx += 1;
        if (Input.keys.KeyW || Input.keys.ArrowUp) my -= 1;
        if (Input.keys.KeyS || Input.keys.ArrowDown) my += 1;
      }
      const len = Math.hypot(mx, my);
      if (len > 1) { mx /= len; my /= len; }
      p.moving = len > 0.12;
      if (p.moving) {
        p.x += mx * 215 * dt;
        p.depth += my * 0.72 * dt;
        if (Math.abs(mx) > 0.2) p.facing = mx < 0 ? -1 : 1;
      }
    } else p.moving = false;

    p.depth = clamp(p.depth, 0.36, 0.9);
    p.x = clamp(p.x, minX(), lockX());
  }

  function beginSwing(p) {
    const target = nearest(p, 170, 0.3);
    if (target) {
      p.facing = target.x < p.x ? -1 : 1;
      p.depth = clamp(p.depth + clamp(target.depth - p.depth, -0.07, 0.07), 0.36, 0.9);
    }
    p.combo = p.comboTimer > 0 && p.combo < 3 ? p.combo + 1 : 1;
    p.comboTimer = 0.72;
    p.swinging = true;
    p.swingT = 0;
    p.hitDone = false;
    Sound.play("swing");
  }

  function spawnVex() {
    const p = S.player;
    S.vex = {
      kind: "vex", x: p.x + 30, depth: p.depth, facing: 1, on: true, state: "live", fade: 0,
      cool: 0.3, shadow: 4.2, combo: 0, swinging: false, swingT: 0, skillT: 0, hurtT: 0, phase: 2, moving: false,
    };
    S.flags.vexJoined = true;
    arm("street", 1);
    puff(S.vex.x, S.vex.depth, "#a35cff", 18, true);
  }

  function showBorin() {
    const p = S.player;
    S.borin = { kind: "borin", x: p.x + 120, depth: p.depth, facing: -1, kneel: true, on: true, state: "live", fade: 0, hurtT: 0, moving: false, phase: 3 };
  }

  function startCinema(lines) {
    S.mode = "cinema";
    S.lines = lines;
    S.lineI = 0;
    app.classList.add("cinema");
  }
  function finishCinema() {
    (S.lines || []).forEach((line) => {
      if (line.on && !line.did) { line.did = true; line.on(); }
    });
    S.lines = [];
    app.classList.remove("cinema");
    if (S.flags.portalDone) { win(); return; }
    S.mode = "play";
    hide(document.getElementById("sub"));
  }
  function updateCinema(dt) {
    const line = (S.lines || [])[S.lineI];
    if (!line) { finishCinema(); return; }
    if (!line.started) {
      line.started = true;
      line.left = line.t;
      if (line.on) { line.did = true; line.on(); }
    }
    sub(line.who, line.text);
    if (Input.advance) { Input.advance = false; line.left = 0; }
    line.left -= dt;
    if (line.left <= 0) {
      S.lineI++;
      if (S.lineI >= S.lines.length) finishCinema();
    }
  }

  function triggers() {
    const p = S.player;
    if (S.mode !== "play" || S.scene !== "street") return;
    if (zoneClear("gate") && !S.flags.vexStarted) {
      S.flags.vexStarted = true;
      startCinema([
        { who: "VEX", text: "Still swinging like a farmer?", t: 1.7 },
        { who: "KAEL", text: "Vex? You were exiled!", t: 1.6 },
        { who: "VEX", text: "Missed you too. Sword up.", t: 1.6, on: spawnVex },
        { who: "VEX", text: "Feet apart.", t: 1.25 },
        { who: "VEX", text: "Swing from the hip.", t: 1.35 },
        { who: "VEX", text: "One. Two. Three.", t: 1.5 },
      ]);
      return;
    }
    if (waveDead("street", 1) && !S.flags.street2) { S.flags.street2 = true; arm("street", 2); }
    if (zoneClear("street") && !S.flags.borinStarted && p.x > 2060) {
      S.flags.borinStarted = true;
      startCinema([
        { who: "BORIN", text: "Kael. Take the Ember.", t: 1.8, on: showBorin },
        { who: "KAEL", text: "Sergeant, no.", t: 1.45 },
        { who: "BORIN", text: "The Flame needs a keeper.", t: 1.8 },
        { who: "BORIN", text: "Look after him, boy.", t: 1.6 },
        { who: "VEX", text: "Always have.", t: 1.45, on: () => { S.flags.ember = true; S.flags.borinDone = true; S.borin = null; arm("pack", 1); puff(p.x, p.depth, "#ffc861", 20, true); Sound.play("heal"); } },
      ]);
      return;
    }
    if (zoneClear("pack") && !S.flags.bossArmed) { S.flags.bossArmed = true; arm("boss", 1); }
    if (!S.flags.quietBark && zoneClear("street") && !S.flags.borinDone && p.x > 1750) {
      S.flags.quietBark = true;
      bark("VOICE", "Run to the cathedral!");
    }
    if (S.flags.vexJoined && !S.flags.dashTold && S.enemies.some((e) => e.tele)) {
      S.flags.dashTold = true;
      bark("VEX", "Red means danger.");
      bark("VEX", "Double tap. Go!");
    }
    if (!S.flags.slashTold && S.flags.vexJoined && p.energy >= 40) {
      S.flags.slashTold = true;
      bark("VEX", "Swing wide.");
    }
    if (!S.flags.bruteTold && S.enemies.some((e) => e.kind === "brute" && e.state === "live")) {
      S.flags.bruteTold = true;
      bark("VEX", "Break the loud one first.");
    }
    if (S.flags.bossDead && p.x > 3680) enterCellar();
  }

  function enterCellar() {
    S.scene = "cellar";
    S.player.x = 120;
    S.player.depth = 0.66;
    S.camX = S.player.x - 420;
    if (S.vex) { S.vex.x = 70; S.vex.depth = 0.7; }
    bark("VEX", "Down here.");
  }

  function cellarTrigger() {
    if (S.scene !== "cellar" || S.mode !== "play" || S.flags.portalStarted) return;
    if (S.player.x < 390) return;
    S.flags.portalStarted = true;
    S.flags.portalDone = true;
    startCinema([
      { who: "KAEL", text: "Where does it lead?", t: 1.5 },
      { who: "VEX", text: "Greenmire. Villages need swords.", t: 1.85 },
      { who: "KAEL", text: "How do you know that?", t: 1.5 },
      { who: "VEX", text: "I have been busy.", t: 1.45, on: () => { if (S.vex) S.vex.showDevice = true; } },
      { who: "KAEL", text: "Your eyes!", t: 0.85, on: () => { S.eyeFlash = 0.14; } },
      { who: "VEX", text: "Smoke. Go.", t: 1.4 },
    ]);
  }

  function activate() {
    if (S.mode !== "play") return;
    S.enemies.forEach((e) => {
      if (e.state === "wait" && e.armed && S.player.x > e.x - 420) {
        e.state = "live";
        if (e.kind === "ashmaw") {
          S.flags.bossLive = true;
          bark("ASHMAW", "The Flame goes out tonight!");
          Sound.play("roar");
          S.shake = 12;
        }
        puff(e.x, e.depth, "#ff7a3c", 8, true);
      }
    });
  }

  function separate() {
    const live = S.enemies.filter((e) => e.state === "live");
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i];
        const b = live[j];
        const dx = b.x - a.x;
        const dy = (b.depth - a.depth) * 210;
        const dist = Math.hypot(dx, dy);
        if (dist < 72 && dist > 0.01) {
          const push = (72 - dist) / dist * 0.35;
          a.x -= dx * push;
          b.x += dx * push;
        }
      }
    }
    const px = S.player.x;
    live.forEach((e) => {
      const gap = e.x - px;
      const min = e.kind === "caster" ? 90 : e.kind === "ashmaw" ? 96 : e.kind === "brute" ? 84 : 70;
      if (Math.abs(gap) < min) e.x = px + Math.sign(gap || 1) * min;
    });
  }

  function updateBolts(dt) {
    S.bolts.forEach((b) => {
      b.life -= dt;
      if (b.life <= 0) b.dead = true;
      if (b.magic) {
        const t = b.target && b.target.state === "live" ? b.target : nearest(S.player, 420, 0.6);
        b.target = t;
        if (t) {
          b.x += clamp(t.x - b.x, -560 * dt, 560 * dt);
          b.depth += clamp(t.depth - b.depth, -1.6 * dt, 1.6 * dt);
          if (!b.dead && dist2(b.x, b.depth, t.x, t.depth) < 26 * 26) {
            hurtEnemy(t, b.dmg, !!b.empowered, Math.sign(t.x - S.player.x || 1) * 20);
            if (b.empowered) {
              S.enemies.forEach((o) => {
                if (o !== t && o.state === "live" && dist2(o.x, o.depth, t.x, t.depth) < 74 * 74) hurtEnemy(o, 18, false, 12);
              });
            }
            puff(t.x, t.depth, b.empowered ? "#ffc861" : "#a35cff", 14, true);
            b.dead = true;
          }
        }
        return;
      }
      b.x += b.vx * dt;
      if (!b.dead && S.player.iframes <= 0 && dist2(S.player.x, S.player.depth, b.x, b.depth) < 30 * 30) {
        hurtPlayer(b.dmg);
        b.dead = true;
        puff(b.x, b.depth, "#ff7a3c", 6, true);
      }
    });
    S.bolts = S.bolts.filter((b) => !b.dead);
  }

  function ambient(dt) {
    if (S.parts.length > 260 || S.scene === "cellar") return;
    if (Math.random() < 0.7) {
      S.parts.push({
        x: Math.random() * 1600,
        y: 430 + Math.random() * 80,
        vx: -8 + Math.random() * 16,
        vy: -18 - Math.random() * 36,
        life: 1.4 + Math.random(),
        max: 2.4,
        color: Math.random() > 0.8 ? "#ffc861" : "#ff7a3c",
        r: 1 + Math.random() * 1.8,
        world: false,
      });
    }
  }

  function updateParts(dt) {
    S.parts.forEach((p) => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    });
    S.parts = S.parts.filter((p) => p.life > 0);
    S.nums.forEach((n) => { n.t += dt; });
    S.nums = S.nums.filter((n) => n.t < n.max);
    S.ghosts.forEach((g) => { g.life -= dt / 0.18; });
    S.ghosts = S.ghosts.filter((g) => g.life > 0);
    if (S.eyeFlash > 0) S.eyeFlash -= dt;
    if (S.toast > 0) {
      S.toast -= dt;
      if (S.toast <= 0) hide(document.getElementById("banner"));
    }
  }

  function updateCrowd(dt) {
    if (S.scene !== "street" || (S.player && S.player.x > 900)) {
      S.crowd.forEach((c) => { c.state = "wait"; });
      return;
    }
    S.crowd.forEach((c) => {
      c.state = "live";
      c.x -= 70 * dt;
      c.moving = true;
      if (c.x < S.camX - 100) c.x = S.camX + 1700;
    });
  }

  function updateBarks(dt) {
    if (S.mode === "cinema") return;
    if (!S.barks.length) {
      if (S.mode === "play") hide(document.getElementById("sub"));
      return;
    }
    const b = S.barks[0];
    sub(b.who, b.text);
    b.time -= dt;
    if (b.time <= 0) S.barks.shift();
  }
  function sub(who, text) {
    const el = document.getElementById("sub");
    show(el);
    document.getElementById("sub-who").textContent = who || "";
    document.getElementById("sub-text").textContent = text;
  }
  function toast(text) {
    const el = document.getElementById("banner");
    el.textContent = text;
    show(el);
    S.toast = 1.35;
  }

  function syncHud() {
    const p = S.player;
    if (!p) return;
    document.getElementById("hp").style.width = (100 * clamp(p.hp, 0, p.maxHp) / p.maxHp) + "%";
    document.getElementById("en").style.width = p.energy + "%";
    document.getElementById("xp").style.width = (100 * p.xp / xpNeed(p.level)) + "%";
    document.getElementById("level").textContent = "Lv " + p.level;
    document.getElementById("gold").textContent = String(S.gold);
    document.getElementById("region").textContent = regionName();
    document.getElementById("objective").textContent = objective();
    const magic = document.getElementById("btn-heal");
    const magicN = document.getElementById("heal-n");
    magicN.textContent = p.magicCd > 0.15 ? String(Math.ceil(p.magicCd)) : "";
    magic.classList.toggle("dim", p.magicCd > 0);
    magic.classList.toggle("flash", p.magicCd <= 0);
    const magicName = document.getElementById("magic-name");
    if (magicName) magicName.textContent = S.flags.ember ? "Ember" : "Rift";
    const skill = document.getElementById("btn-skill");
    skill.classList.toggle("dim", p.energy < 40);
    skill.classList.toggle("flash", p.energy >= 40 && p.skillCd <= 0);
    document.getElementById("hint").style.opacity = S.playT > 12 ? "0" : "1";
    const boss = S.enemies.find((e) => e.kind === "ashmaw" && e.state === "live");
    const bar = document.getElementById("bossbar");
    if (boss) {
      show(bar);
      document.getElementById("bosshp").style.width = (100 * boss.hp / boss.maxHp) + "%";
    } else hide(bar);
  }

  function openPanel(kicker, title, body, main, alt) {
    const panel = document.getElementById("panel");
    show(panel);
    document.getElementById("panel-kicker").textContent = kicker;
    document.getElementById("panel-title").textContent = title;
    document.getElementById("panel-body").textContent = body;
    const a = document.getElementById("panel-main");
    const b = document.getElementById("panel-alt");
    a.textContent = main;
    a.hidden = false;
    if (alt) { b.hidden = false; b.textContent = alt; }
    else b.hidden = true;
  }
  function win() {
    S.mode = "win";
    app.className = "win";
    hide(document.getElementById("sub"));
    openPanel("The Waystone opens", "Greenmire", "Villages need swords. Trust is the sharpest blade.", "Walk the night again", null);
  }
  function respawn() {
    const done = { gate: zoneClear("gate"), street: zoneClear("street"), pack: zoneClear("pack") };
    const spot = checkpoint();
    if (!done.gate) reviveZone("gate");
    if (S.flags.vexJoined && !done.street) { reviveZone("street"); S.flags.street2 = false; }
    if (S.flags.borinDone && !done.pack) reviveZone("pack");
    if (S.flags.bossLive && !S.flags.bossDead) reviveZone("boss");
    const p = S.player;
    p.hp = p.maxHp;
    p.x = spot.x;
    p.depth = spot.depth;
    p.iframes = 1.1;
    p.swinging = false;
    p.dashing = 0;
    p.stun = 0;
    S.scene = spot.scene;
    S.flags.lowBark = false;
    S.bolts = [];
    S.arcs = [];
    S.mode = "play";
    app.className = "play";
    hide(document.getElementById("panel"));
    S.camX = p.x - 512;
    bark("KAEL", "Not today!");
  }

  function update(dt) {
    S.t += dt;
    S.openT = S.t;
    S.blockX = lockX();
    if (S.mode === "opening") {
      S.camX = 70 + Math.sin(S.t * 0.18) * 46;
      S.openTick += dt;
      if (S.openTick > 2.7 && S.openStep < 4) { S.openStep++; S.openTick = 0; setOpenLine(); }
      updateCrowd(dt);
      ambient(dt);
      updateParts(dt);
      return;
    }
    if (S.mode === "paused") return;
    if (S.mode === "dead") {
      S.deathT += dt;
      updateParts(dt);
      if (Input.advance && S.deathT > 0.4) { Input.advance = false; respawn(); }
      return;
    }
    if (S.mode === "win") { updateParts(dt); return; }
    if (S.mode === "cinema") {
      updateCinema(dt);
      updateVex(dt);
      updateParts(dt);
      const anchor = S.scene === "cellar" ? 420 : 512;
      S.camX += ((S.player.x - anchor) - S.camX) * Math.min(1, dt * 3);
      return;
    }
    S.playT += dt;
    updatePlayer(dt);
    updateVex(dt);
    activate();
    S.enemies.forEach((e) => updateEnemy(e, dt));
    separate();
    updateBolts(dt);
    updateArcs(dt);
    triggers();
    cellarTrigger();
    updateCrowd(dt);
    ambient(dt);
    updateParts(dt);
    updateBarks(dt);
    const anchor = S.scene === "cellar" ? 420 : 512;
    S.camX += ((S.player.x - anchor) - S.camX) * Math.min(1, dt * 4);
    S.shake = Math.max(0, S.shake - dt * 30);
  }

  function frame(ts) {
    const dt = Math.min(0.033, (ts - (frame.last || ts)) / 1000);
    frame.last = ts;
    if (S.hitstop > 0) {
      S.hitstop -= dt;
    } else {
      update(dt || 0);
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mag = reduce ? 0 : S.shake;
    const ox = (Math.random() - 0.5) * mag;
    const oy = (Math.random() - 0.5) * mag;
    ctx.setTransform(S.dpr, 0, 0, S.dpr, ox * S.dpr, oy * S.dpr);
    Art.draw(ctx, S);
    Art.minimap(mapCtx, S);
    syncHud();
    requestAnimationFrame(frame);
  }

  function fit() {
    S.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = 1600 * S.dpr;
    canvas.height = 900 * S.dpr;
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  }

  function bind() {
    window.addEventListener("resize", fit);
    window.addEventListener("keydown", (e) => {
      Sound.ready();
      if (e.repeat) return;
      Input.keys[e.code] = true;
      if (e.code === "Space") e.preventDefault();
      if (S.mode === "opening") {
        if (e.code === "Enter" || e.code === "Space") { if (S.openStep >= 4) startPlay(); else advanceOpen(); }
        return;
      }
      if (S.mode === "cinema") {
        if (e.code === "Escape" || e.code === "Space" || e.code === "Enter") finishCinema();
        else Input.advance = true;
        return;
      }
      if (S.mode === "paused") {
        if (e.code === "Escape") resume();
        return;
      }
      if (S.mode === "dead") { respawn(); return; }
      if (S.mode === "win") return;
      if (e.code === "KeyJ" || e.code === "KeyZ") Input.attack = true;
      if (e.code === "KeyK" || e.code === "KeyX") Input.skill = true;
      if (e.code === "Space" || e.code === "ShiftLeft") Input.dash = true;
      if (e.code === "KeyQ") Input.heal = true;
      if (e.code === "Escape") pause();
    });
    window.addEventListener("keyup", (e) => { Input.keys[e.code] = false; });

    canvas.addEventListener("pointerdown", () => {
      Sound.ready();
      if (S.mode === "opening") { advanceOpen(); return; }
      if (S.mode === "cinema") { Input.advance = true; return; }
      if (S.mode === "dead") { Input.advance = true; return; }
      if (S.mode !== "play") return;
      const now = performance.now();
      if (now - Input.lastTap < 300) Input.dash = true;
      Input.lastTap = now;
    });

    const joy = document.getElementById("joy");
    const knob = document.getElementById("knob");
    function joyMove(e) {
      const r = joy.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const max = r.width * 0.32;
      const dist = Math.hypot(dx, dy) || 1;
      const k = Math.min(max, dist);
      knob.style.left = (40 + (dx / dist) * k) + "px";
      knob.style.top = (40 + (dy / dist) * k) + "px";
      Input.jx = (dx / dist) * (k / max);
      Input.jy = (dy / dist) * (k / max);
      Input.joy = true;
    }
    joy.addEventListener("pointerdown", (e) => {
      joy.setPointerCapture(e.pointerId);
      joyMove(e);
      e.stopPropagation();
    });
    joy.addEventListener("pointermove", (e) => { if (Input.joy) joyMove(e); });
    function joyEnd() {
      Input.joy = false; Input.jx = 0; Input.jy = 0;
      knob.style.left = "40px"; knob.style.top = "40px";
    }
    joy.addEventListener("pointerup", joyEnd);
    joy.addEventListener("pointercancel", joyEnd);

    function tap(id, fn) {
      document.getElementById(id).addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        Sound.ready();
        fn();
      });
    }
    tap("btn-attack", () => { if (S.mode === "play") Input.attack = true; });
    tap("btn-skill", () => { if (S.mode === "play") Input.skill = true; });
    tap("btn-heal", () => { if (S.mode === "play") Input.heal = true; });
    tap("begin", () => startPlay());
    tap("open-skip", () => { S.openStep = 4; S.openTick = 0; setOpenLine(); });
    tap("btn-pause", () => { if (S.mode === "play") pause(); else if (S.mode === "paused") resume(); });
    tap("btn-mute", () => { Sound.ready(); Sound.muted = !Sound.muted; Sound.applyMute(); });
    tap("panel-main", () => {
      if (S.mode === "dead") respawn();
      else if (S.mode === "paused") resume();
      else if (S.mode === "win") fresh();
    });
    tap("panel-alt", () => { if (S.mode === "paused") fresh(); });
  }

  function pause() {
    S.mode = "paused";
    app.className = "paused";
    openPanel("Emberhold", "Paused", "The Rift is still open.", "Resume", "From the gate");
  }
  function resume() {
    S.mode = "play";
    app.className = "play";
    hide(document.getElementById("panel"));
  }

  fit();
  bind();
  fresh();
  requestAnimationFrame(frame);
})();
