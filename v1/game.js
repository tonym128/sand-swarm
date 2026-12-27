import { DuneAudio } from './audio.js';

const MAPS = [
  { id: 0, name: 'Pillars of Arrakis', desc: 'Symmetrical monoliths & central ring for sweeping flanks.' },
  { id: 1, name: 'The Twin Gates', desc: 'Canyon divider with two choke gates — prime for ambush crushes.' },
  { id: 2, name: 'Spiral Citadel', desc: 'Pinwheel dune walls built for high-momentum wrap-arounds.' },
  { id: 3, name: 'Crossfire Canyon', desc: 'Diagonal barrier ribs ideal for anvil-and-hammer wall pins.' },
  { id: 4, name: 'Broken Monoliths', desc: 'Asymmetric desert ruins with unpredictable tactical pockets.' },
];

const MODES = [
  { id: 0, key: '1v1', label: '1v1 Duel', players: 2, isTeam: false },
  { id: 1, key: '3p', label: '3P FFA', players: 3, isTeam: false },
  { id: 2, key: '4p', label: '4P FFA', players: 4, isTeam: false },
  { id: 3, key: '2v2', label: '2v2 Teams', players: 4, isTeam: true },
];

const DIFFS = ['Scout', 'Tactician', 'Warlord'];

const FFA_COLORS = ['#f8c23e', '#f24e5e', '#38d6f2', '#52e484'];
const TEAM_COLORS = ['#f8c23e', '#38d6f2', '#f58238', '#9a80fc'];
const FFA_NAMES = ['Dune Gold', 'Crimson Spice', 'Oasis Cyan', 'Jade Viper'];
const TEAM_NAMES = ['Sun Gold', 'Tide Cyan', 'Sun Amber', 'Tide Violet'];
const CONTROL_LABELS = ['Mouse / Touch', 'W A S D', 'Arrow Keys', 'I J K L'];

class DuneTacticsApp {
  constructor() {
    this.wasm = null;
    this.memory = null;
    this.audio = new DuneAudio();

    this.canvas = document.getElementById('arena');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.offscreen = document.createElement('canvas');
    this.offscreen.width = 960;
    this.offscreen.height = 600;
    this.offCtx = this.offscreen.getContext('2d');

    this.fbWidth = 960;
    this.fbHeight = 600;

    // App state
    this.state = 'menu'; // 'menu' | 'playing' | 'paused' | 'ended'
    this.setupTab = 'sp'; // 'sp' | 'mp'
    this.modeIdx = 0;
    this.mapIdx = 0;
    this.diffIdx = 1;
    this.mpHumans = [true, true, false, false];
    this.humanMask = 1;

    // Input state
    this.keys = new Set();
    this.humanCursors = [
      { x: 130, y: 300 },
      { x: 830, y: 300 },
      { x: 480, y: 110 },
      { x: 130, y: 470 },
    ];
    this.mouseActive = false;

    // Telemetry & timing
    this.lastTime = performance.now();
    this.fps = 60;
    this.fpsFrames = 0;
    this.fpsTimer = 0;
    this.animTime = 0;
    this.shake = 0;
    this.lastWinner = -1;
    this.latestSandCounts = [0, 0, 0, 0];

    this.bindUI();
    this.bindInput();
    this.exposeHook();
  }

  async init() {
    const resp = await fetch('./dune_tactics.wasm');
    if (!resp.ok) {
      throw new Error(`Failed to fetch dune_tactics.wasm (${resp.status})`);
    }
    const bytes = await resp.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    this.wasm = instance.exports;
    this.memory = this.wasm.memory;
    this.fbWidth = this.wasm.get_fb_width();
    this.fbHeight = this.wasm.get_fb_height();

    // Start live AI attract battle behind menu!
    this.wasm.init_match(2, 0, 1, 0, Math.floor(Math.random() * 1e9));
    document.getElementById('loading-badge').style.display = 'none';
    this.renderSetupUI();
    requestAnimationFrame((t) => this.loop(t));
  }

  // ---- UI Binding ----
  bindUI() {
    document.getElementById('tab-sp').addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playClick();
      this.setupTab = 'sp';
      this.renderSetupUI();
    });
    document.getElementById('tab-mp').addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playClick();
      this.setupTab = 'mp';
      this.renderSetupUI();
    });

    document.getElementById('btn-start').addEventListener('click', () => {
      this.audio.unlock();
      this.startMatch();
    });

    document.getElementById('btn-pause').addEventListener('click', () => this.togglePause());
    document.getElementById('btn-resume').addEventListener('click', () => this.togglePause());
    document.getElementById('btn-restart').addEventListener('click', () => this.startMatch());
    document.getElementById('btn-pause-restart').addEventListener('click', () => this.startMatch());
    document.getElementById('btn-menu').addEventListener('click', () => this.openMenu());
    document.getElementById('btn-pause-menu').addEventListener('click', () => this.openMenu());
    document.getElementById('btn-mute').addEventListener('click', () => this.toggleMute());

    document.getElementById('btn-rematch').addEventListener('click', () => this.startMatch());
    document.getElementById('btn-next-arena').addEventListener('click', () => {
      this.mapIdx = (this.mapIdx + 1) % MAPS.length;
      this.startMatch();
    });
    document.getElementById('btn-end-menu').addEventListener('click', () => this.openMenu());
  }

  renderSetupUI() {
    const isMP = this.setupTab === 'mp';
    document.getElementById('tab-sp').classList.toggle('active', !isMP);
    document.getElementById('tab-mp').classList.toggle('active', isMP);
    document.getElementById('sp-diff-section').style.display = isMP ? 'none' : 'block';
    document.getElementById('mp-slots-section').style.display = isMP ? 'block' : 'none';

    // Mode buttons
    const modeRow = document.getElementById('mode-grid');
    modeRow.innerHTML = '';
    MODES.forEach((m, idx) => {
      const btn = document.createElement('button');
      btn.className = 'pill-btn' + (this.modeIdx === idx ? ' active' : '');
      btn.textContent = m.label;
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playClick();
        this.modeIdx = idx;
        this.renderSetupUI();
      });
      modeRow.appendChild(btn);
    });

    // Map buttons
    const mapRow = document.getElementById('map-grid');
    mapRow.innerHTML = '';
    MAPS.forEach((mp, idx) => {
      const btn = document.createElement('button');
      btn.className = 'map-btn' + (this.mapIdx === idx ? ' active' : '');
      btn.innerHTML = `<span class="map-num">0${idx + 1}</span><span class="map-title">${mp.name}</span>`;
      btn.title = mp.desc;
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playClick();
        this.mapIdx = idx;
        this.renderSetupUI();
      });
      mapRow.appendChild(btn);
    });
    document.getElementById('map-desc').textContent = MAPS[this.mapIdx].desc;

    // Difficulty buttons (SP)
    const diffRow = document.getElementById('diff-grid');
    diffRow.innerHTML = '';
    DIFFS.forEach((d, idx) => {
      const btn = document.createElement('button');
      btn.className = 'pill-btn' + (this.diffIdx === idx ? ' active' : '');
      btn.textContent = d;
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playClick();
        this.diffIdx = idx;
        this.renderSetupUI();
      });
      diffRow.appendChild(btn);
    });

    // Multiplayer slots
    if (isMP) {
      const m = MODES[this.modeIdx];
      const colors = m.isTeam ? TEAM_COLORS : FFA_COLORS;
      const names = m.isTeam ? TEAM_NAMES : FFA_NAMES;
      const slotsEl = document.getElementById('mp-slots');
      slotsEl.innerHTML = '';
      for (let i = 0; i < m.players; i++) {
        const isHuman = this.mpHumans[i];
        const row = document.createElement('div');
        row.className = 'mp-slot';
        const teamTag = m.isTeam ? (i % 2 === 0 ? ' · TEAM SUN' : ' · TEAM TIDE') : '';
        row.innerHTML = `
          <div class="mp-slot-left">
            <span class="swatch" style="background:${colors[i]}"></span>
            <div>
              <div class="mp-slot-name">P${i + 1} — ${names[i]}${teamTag}</div>
              <div class="mp-slot-ctrl">${isHuman ? CONTROL_LABELS[i] : 'AI Tactician'}</div>
            </div>
          </div>
          <button class="toggle-btn ${isHuman ? 'human' : 'ai'}">${isHuman ? 'HUMAN' : 'AI'}</button>
        `;
        row.querySelector('button').addEventListener('click', () => {
          this.audio.unlock();
          this.audio.playClick();
          // Ensure at least 2 humans in MP if possible
          const next = !this.mpHumans[i];
          const humanCount = this.mpHumans.slice(0, m.players).filter(Boolean).length;
          if (!next && humanCount <= 2) return;
          this.mpHumans[i] = next;
          this.renderSetupUI();
        });
        slotsEl.appendChild(row);
      }
    }

    document.getElementById('btn-start').textContent = isMP
      ? `LAUNCH ${MODES[this.modeIdx].label.toUpperCase()} MATCH`
      : `ENTER ARENA — ${MODES[this.modeIdx].label.toUpperCase()}`;
  }

  startMatch() {
    if (!this.wasm) return;
    this.audio.unlock();
    this.audio.playStart();

    const mode = MODES[this.modeIdx];
    const isMP = this.setupTab === 'mp';
    let mask = 0;
    if (isMP) {
      let count = 0;
      for (let i = 0; i < mode.players; i++) {
        if (this.mpHumans[i]) {
          mask |= 1 << i;
          count++;
        }
      }
      if (count < 2) {
        mask = 0b11;
        this.mpHumans[0] = true;
        this.mpHumans[1] = true;
      }
    } else {
      mask = 1; // P1 human vs AI
    }
    this.humanMask = mask;

    const seed = ((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0) || 1337;
    this.wasm.init_match(mode.id, this.mapIdx, this.diffIdx, mask, seed);

    // Sync initial cursor positions from WASM state
    const st = this.readState();
    for (let i = 0; i < 4; i++) {
      this.humanCursors[i] = { x: st.cursors[i][0], y: st.cursors[i][1] };
    }

    this.state = 'playing';
    this.lastWinner = -1;
    this.shake = 0;

    document.getElementById('menu-overlay').classList.add('hidden');
    document.getElementById('pause-overlay').classList.add('hidden');
    document.getElementById('end-overlay').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('hud-map-label').textContent =
      `${MAPS[this.mapIdx].name} · ${mode.label}${isMP ? ' · LOCAL MP' : ''}`;
    this.updateHUD(st);
  }

  openMenu() {
    this.state = 'menu';
    this.audio.updateCombat(0, 0);
    document.getElementById('menu-overlay').classList.remove('hidden');
    document.getElementById('pause-overlay').classList.add('hidden');
    document.getElementById('end-overlay').classList.add('hidden');
    document.getElementById('hud').classList.add('hidden');
    this.renderSetupUI();
    if (this.wasm) {
      this.wasm.init_match(2, this.mapIdx, 1, 0, Math.floor(Math.random() * 1e9));
    }
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.audio.updateCombat(0, 0);
      document.getElementById('pause-overlay').classList.remove('hidden');
    } else if (this.state === 'paused') {
      this.state = 'playing';
      document.getElementById('pause-overlay').classList.add('hidden');
    }
  }

  toggleMute() {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.muted);
    document.getElementById('btn-mute').textContent = this.audio.muted ? 'SFX: OFF' : 'SFX: ON';
  }

  // ---- Input Handling (Mouse + Touch + Keyboard P2/P3/P4 + Gamepad) ----
  bindInput() {
    const updatePointer = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * this.fbWidth;
      const y = ((clientY - rect.top) / rect.height) * this.fbHeight;
      this.humanCursors[0].x = Math.max(14, Math.min(this.fbWidth - 14, x));
      this.humanCursors[0].y = Math.max(14, Math.min(this.fbHeight - 14, y));
      this.mouseActive = true;
    };

    this.canvas.addEventListener('mousemove', (e) => {
      if (this.state === 'playing') updatePointer(e.clientX, e.clientY);
    });
    this.canvas.addEventListener('mousedown', (e) => {
      this.audio.unlock();
      if (this.state === 'playing') updatePointer(e.clientX, e.clientY);
    });
    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        if (this.state === 'playing' && e.touches.length > 0) {
          e.preventDefault();
          updatePointer(e.touches[0].clientX, e.touches[0].clientY);
        }
      },
      { passive: false }
    );
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        this.audio.unlock();
        if (this.state === 'playing' && e.touches.length > 0) {
          e.preventDefault();
          updatePointer(e.touches[0].clientX, e.touches[0].clientY);
        }
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code) &&
        this.state === 'playing'
      ) {
        e.preventDefault();
      }
      this.keys.add(code);

      if (code === 'Escape' || (code === 'Space' && (this.state === 'playing' || this.state === 'paused'))) {
        this.togglePause();
      } else if (code === 'KeyR' && (this.state === 'playing' || this.state === 'ended')) {
        this.startMatch();
      } else if (code === 'KeyM') {
        this.toggleMute();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  applyHumanInputs(dt) {
    const baseSpeed = 460;
    const boost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 1.45 : 1.0;
    const spd = baseSpeed * boost * dt;

    // P1: Mouse (primary) + optional WASD if solo SP and mouse hasn't moved
    if (this.humanMask & 1) {
      if (this.setupTab === 'sp' && !this.mouseActive) {
        const dx = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
        const dy = (this.keys.has('KeyS') ? 1 : 0) - (this.keys.has('KeyW') ? 1 : 0);
        if (dx || dy) {
          const len = Math.hypot(dx, dy);
          this.humanCursors[0].x += (dx / len) * spd;
          this.humanCursors[0].y += (dy / len) * spd;
        }
      }
      this.wasm.set_cursor(0, this.humanCursors[0].x, this.humanCursors[0].y);
    }

    // P2: WASD
    if (this.humanMask & 2) {
      const dx = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
      const dy = (this.keys.has('KeyS') ? 1 : 0) - (this.keys.has('KeyW') ? 1 : 0);
      if (dx || dy) {
        const len = Math.hypot(dx, dy);
        this.humanCursors[1].x = Math.max(14, Math.min(this.fbWidth - 14, this.humanCursors[1].x + (dx / len) * spd));
        this.humanCursors[1].y = Math.max(14, Math.min(this.fbHeight - 14, this.humanCursors[1].y + (dy / len) * spd));
      }
      this.wasm.set_cursor(1, this.humanCursors[1].x, this.humanCursors[1].y);
    }

    // P3: Arrow Keys
    if (this.humanMask & 4) {
      const dx = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0);
      const dy = (this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('ArrowUp') ? 1 : 0);
      if (dx || dy) {
        const len = Math.hypot(dx, dy);
        this.humanCursors[2].x = Math.max(14, Math.min(this.fbWidth - 14, this.humanCursors[2].x + (dx / len) * spd));
        this.humanCursors[2].y = Math.max(14, Math.min(this.fbHeight - 14, this.humanCursors[2].y + (dy / len) * spd));
      }
      this.wasm.set_cursor(2, this.humanCursors[2].x, this.humanCursors[2].y);
    }

    // P4: IJKL
    if (this.humanMask & 8) {
      const dx = (this.keys.has('KeyL') ? 1 : 0) - (this.keys.has('KeyJ') ? 1 : 0);
      const dy = (this.keys.has('KeyK') ? 1 : 0) - (this.keys.has('KeyI') ? 1 : 0);
      if (dx || dy) {
        const len = Math.hypot(dx, dy);
        this.humanCursors[3].x = Math.max(14, Math.min(this.fbWidth - 14, this.humanCursors[3].x + (dx / len) * spd));
        this.humanCursors[3].y = Math.max(14, Math.min(this.fbHeight - 14, this.humanCursors[3].y + (dy / len) * spd));
      }
      this.wasm.set_cursor(3, this.humanCursors[3].x, this.humanCursors[3].y);
    }

    // Optional Gamepads (maps pad 0..3 to human slots 1..3 or 0..3)
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let g = 0; g < pads.length && g < 4; g++) {
      const pad = pads[g];
      if (!pad) continue;
      const slot = Math.min(3, g + 1);
      if (this.humanMask & (1 << slot)) {
        const ax = Math.abs(pad.axes[0]) > 0.18 ? pad.axes[0] : 0;
        const ay = Math.abs(pad.axes[1]) > 0.18 ? pad.axes[1] : 0;
        if (ax || ay) {
          this.humanCursors[slot].x = Math.max(14, Math.min(this.fbWidth - 14, this.humanCursors[slot].x + ax * spd * 1.1));
          this.humanCursors[slot].y = Math.max(14, Math.min(this.fbHeight - 14, this.humanCursors[slot].y + ay * spd * 1.1));
          this.wasm.set_cursor(slot, this.humanCursors[slot].x, this.humanCursors[slot].y);
        }
      }
    }
  }

  // ---- WASM State Decoding ----
  readState() {
    const ptr = this.wasm.get_state_ptr();
    const f = new Float32Array(this.memory.buffer, ptr, 40);
    return {
      sand: [f[0], f[1], f[2], f[3]],
      initial: [f[4], f[5], f[6], f[7]],
      cursors: [
        [f[8], f[9]],
        [f[10], f[11]],
        [f[12], f[13]],
        [f[14], f[15]],
      ],
      centroids: [
        [f[16], f[17]],
        [f[18], f[19]],
        [f[20], f[21]],
        [f[22], f[23]],
      ],
      directKills: [f[24], f[25], f[26], f[27]],
      encircleKills: [f[28], f[29], f[30], f[31]],
      matchTime: f[32],
      timeLeft: f[33],
      clashInt: f[34],
      encircleInt: f[35],
      winner: Math.round(f[36]),
      playerCount: Math.round(f[37]),
      isTeam: f[38] > 0.5,
      mode: Math.round(f[39]),
    };
  }

  // ---- Main Loop ----
  loop(now) {
    const dt = Math.min(0.033, Math.max(0.004, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.animTime += dt;

    this.fpsFrames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsTimer);
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }

    if (this.wasm) {
      if (this.state === 'playing') {
        this.applyHumanInputs(dt);
        const winner = this.wasm.step(dt);
        const st = this.readState();
        this.latestSandCounts = st.sand.slice(0, st.playerCount);
        this.audio.updateCombat(st.clashInt, st.encircleInt);

        // Subtle tactile screen shake during heavy encirclement crush
        const targetShake = Math.min(4.2, st.encircleInt * 0.045);
        this.shake = this.shake * 0.85 + targetShake * 0.15;

        this.updateHUD(st);
        this.drawFrame(st);

        if (winner >= 0 && this.lastWinner < 0) {
          this.lastWinner = winner;
          this.onMatchEnded(winner, st);
        }
      } else if (this.state === 'menu') {
        // Live background attract battle
        const w = this.wasm.step(dt);
        if (w >= 0) {
          this.wasm.init_match(2, this.mapIdx, 1, 0, Math.floor(Math.random() * 1e9));
        }
        const st = this.readState();
        this.latestSandCounts = st.sand.slice(0, st.playerCount);
        this.drawFrame(st);
      } else {
        // Paused or ended: keep rendering static frame cleanly
        const st = this.readState();
        this.drawFrame(st);
      }
    }

    requestAnimationFrame((t) => this.loop(t));
  }

  // ---- Canvas2D Composite Rendering (WASM Framebuffer + Crisp Vector Overlays) ----
  drawFrame(st) {
    // 1. Blit WASM RGBA framebuffer
    const fbPtr = this.wasm.get_fb_ptr();
    const fbBytes = new Uint8ClampedArray(this.memory.buffer, fbPtr, this.fbWidth * this.fbHeight * 4);
    const imgData = new ImageData(fbBytes, this.fbWidth, this.fbHeight);
    this.offCtx.putImageData(imgData, 0, 0);

    const ctx = this.ctx;
    ctx.save();
    if (this.state === 'playing' && this.shake > 0.25) {
      const sx = (Math.random() - 0.5) * this.shake * 2;
      const sy = (Math.random() - 0.5) * this.shake * 2;
      ctx.translate(sx, sy);
    }
    ctx.drawImage(this.offscreen, 0, 0);

    // 2. Draw sandstone obstacles with bevels & desert sun shadows
    const obsCount = this.wasm.get_obstacle_count();
    const obsPtr = this.wasm.get_obstacles_ptr();
    const obs = new Float32Array(this.memory.buffer, obsPtr, obsCount * 6);

    for (let i = 0; i < obsCount; i++) {
      const b = i * 6;
      const kind = Math.round(obs[b]);
      const x = obs[b + 1];
      const y = obs[b + 2];
      const hx = obs[b + 3];
      const hy = obs[b + 4];
      const ang = obs[b + 5];

      ctx.save();
      ctx.translate(x, y);
      if (kind === 0) {
        // Circular monolith pillar
        ctx.shadowColor = 'rgba(0,0,0,0.58)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetX = 5;
        ctx.shadowOffsetY = 7;

        const grad = ctx.createRadialGradient(-hx * 0.35, -hx * 0.35, hx * 0.1, 0, 0, hx);
        grad.addColorStop(0, '#6a5b4e');
        grad.addColorStop(0.65, '#413731');
        grad.addColorStop(1, '#2a2320');

        ctx.beginPath();
        ctx.arc(0, 0, hx, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.shadowColor = 'transparent';
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = 'rgba(248, 210, 140, 0.32)';
        ctx.stroke();

        // Inner carved ring detail
        ctx.beginPath();
        ctx.arc(0, 0, hx * 0.62, 0, Math.PI * 2);
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(255, 224, 170, 0.14)';
        ctx.stroke();
      } else {
        // Rectangular sandstone barrier
        ctx.rotate(ang);
        ctx.shadowColor = 'rgba(0,0,0,0.58)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetX = 5;
        ctx.shadowOffsetY = 7;

        const grad = ctx.createLinearGradient(-hx, -hy, hx, hy);
        grad.addColorStop(0, '#68594c');
        grad.addColorStop(0.5, '#423832');
        grad.addColorStop(1, '#2b2421');

        this.roundRect(ctx, -hx, -hy, hx * 2, hy * 2, 6);
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.shadowColor = 'transparent';
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(248, 210, 140, 0.30)';
        ctx.stroke();

        // Inner bevel line
        this.roundRect(ctx, -hx + 4, -hy + 4, hx * 2 - 8, hy * 2 - 8, 3);
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(255, 226, 178, 0.12)';
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Draw Encirclement Pressure-Vortex Telegraphing Rings!
    const hsCount = this.wasm.get_hotspot_count();
    const hsPtr = this.wasm.get_hotspots_ptr();
    const hs = new Float32Array(this.memory.buffer, hsPtr, hsCount * 6);
    for (let i = 0; i < hsCount; i++) {
      const b = i * 6;
      const hx = hs[b];
      const hy = hs[b + 1];
      const rad = hs[b + 2];
      const inten = hs[b + 3];
      const pulse = 0.88 + 0.14 * Math.sin(this.animTime * 11.0 + i);
      const r = rad * pulse;

      ctx.save();
      ctx.translate(hx, hy);

      // Glowing compression halo
      const glow = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.25);
      glow.addColorStop(0, `rgba(255, 245, 200, ${0.24 * inten})`);
      glow.addColorStop(0.7, `rgba(255, 140, 50, ${0.18 * inten})`);
      glow.addColorStop(1, 'rgba(255, 90, 30, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
      ctx.fill();

      // Rotating dashed crush ring
      ctx.rotate(this.animTime * 2.6);
      ctx.beginPath();
      ctx.setLineDash([8, 6]);
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = `rgba(255, 232, 165, ${0.55 + inten * 0.4})`;
      ctx.stroke();
      ctx.setLineDash([]);

      // 4 inward-pointing squeeze chevrons
      for (let k = 0; k < 4; k++) {
        ctx.save();
        ctx.rotate((k * Math.PI) / 2);
        const cr = r + 6 - (this.animTime * 28) % 10;
        ctx.beginPath();
        ctx.moveTo(cr + 7, -5);
        ctx.lineTo(cr, 0);
        ctx.lineTo(cr + 7, 5);
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = `rgba(255, 250, 220, ${0.7 + inten * 0.3})`;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // Crisp tactical callout badge above hotspot
      if (inten > 0.32) {
        ctx.save();
        ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        const label = inten > 0.62 ? 'CRUSH ×5' : 'ENCIRCLED';
        const tw = ctx.measureText(label).width + 12;
        ctx.fillStyle = 'rgba(20, 14, 18, 0.82)';
        this.roundRect(ctx, hx - tw / 2, hy - r - 22, tw, 17, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 220, 130, 0.75)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#fff3c4';
        ctx.fillText(label, hx, hy - r - 10);
        ctx.restore();
      }
    }

    // 4. Draw Player Cursors & Direct Pull Tethers
    if (this.state !== 'menu') {
      const colors = st.isTeam ? TEAM_COLORS : FFA_COLORS;
      for (let p = 0; p < st.playerCount; p++) {
        if (st.sand[p] <= 0) continue;
        const [cx, cy] = st.cursors[p];
        const [mx, my] = st.centroids[p];
        const col = colors[p];
        const isHuman = (this.humanMask & (1 << p)) !== 0;

        // Subtle direct-pull vector line from sand centroid to cursor
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([4, 6]);
        ctx.moveTo(mx, my);
        ctx.lineTo(cx, cy);
        ctx.strokeStyle = col + '44';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.setLineDash([]);

        // Cursor reticle
        ctx.translate(cx, cy);
        const rad = isHuman ? 15 : 11;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.strokeStyle = col;
        ctx.lineWidth = isHuman ? 2.4 : 1.6;
        ctx.stroke();

        // Rotating ticks for human cursors
        ctx.rotate(this.animTime * (isHuman ? 2.2 : -1.2));
        for (let k = 0; k < 4; k++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(rad - 3, 0);
          ctx.lineTo(rad + 5, 0);
          ctx.strokeStyle = col;
          ctx.lineWidth = isHuman ? 2.2 : 1.4;
          ctx.stroke();
        }

        // Center dot
        ctx.beginPath();
        ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.restore();

        // Player tag
        ctx.save();
        ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        const tag = isHuman ? `P${p + 1}` : `AI${p + 1}`;
        ctx.fillStyle = col;
        ctx.fillText(tag, cx, cy - (isHuman ? 21 : 16));
        ctx.restore();
      }
    }

    ctx.restore();
  }

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // ---- HUD & End Screen ----
  updateHUD(st) {
    const mins = Math.floor(st.timeLeft / 60);
    const secs = Math.floor(st.timeLeft % 60);
    const timerEl = document.getElementById('hud-timer');
    timerEl.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
    timerEl.classList.toggle('urgent', st.timeLeft <= 20);

    const barsEl = document.getElementById('hud-bars');
    const colors = st.isTeam ? TEAM_COLORS : FFA_COLORS;
    const names = st.isTeam ? TEAM_NAMES : FFA_NAMES;

    let html = '';
    if (st.isTeam) {
      const sunNow = Math.round(st.sand[0] + st.sand[2]);
      const sunInit = Math.max(1, st.initial[0] + st.initial[2]);
      const tideNow = Math.round(st.sand[1] + st.sand[3]);
      const tideInit = Math.max(1, st.initial[1] + st.initial[3]);
      const sunEnc = Math.round(st.encircleKills[0] + st.encircleKills[2]);
      const tideEnc = Math.round(st.encircleKills[1] + st.encircleKills[3]);
      html = `
        <div class="hud-card">
          <div class="hud-card-top">
            <span style="color:#f8c23e">TEAM SUN (P1+P3)</span>
            <span class="hud-count">${sunNow} <small>⚡${sunEnc}</small></span>
          </div>
          <div class="hud-track"><div class="hud-fill" style="width:${(sunNow / sunInit) * 100}%;background:linear-gradient(90deg,#f8c23e,#f58238)"></div></div>
        </div>
        <div class="hud-card">
          <div class="hud-card-top">
            <span style="color:#38d6f2">TEAM TIDE (P2+P4)</span>
            <span class="hud-count">${tideNow} <small>⚡${tideEnc}</small></span>
          </div>
          <div class="hud-track"><div class="hud-fill" style="width:${(tideNow / tideInit) * 100}%;background:linear-gradient(90deg,#38d6f2,#9a80fc)"></div></div>
        </div>
      `;
    } else {
      for (let i = 0; i < st.playerCount; i++) {
        const now = Math.round(st.sand[i]);
        const init = Math.max(1, st.initial[i]);
        const isHuman = (this.humanMask & (1 << i)) !== 0;
        const enc = Math.round(st.encircleKills[i]);
        html += `
          <div class="hud-card ${now === 0 ? 'eliminated' : ''}">
            <div class="hud-card-top">
              <span style="color:${colors[i]}">${isHuman ? `P${i + 1}` : `AI${i + 1}`} ${names[i]}</span>
              <span class="hud-count">${now} <small title="Encirclement Crush Kills">⚡${enc}</small></span>
            </div>
            <div class="hud-track"><div class="hud-fill" style="width:${(now / init) * 100}%;background:${colors[i]}"></div></div>
          </div>
        `;
      }
    }
    barsEl.innerHTML = html;
  }

  onMatchEnded(winner, st) {
    this.state = 'ended';
    this.audio.updateCombat(0, 0);

    const isMP = this.setupTab === 'mp';
    const colors = st.isTeam ? TEAM_COLORS : FFA_COLORS;
    const names = st.isTeam ? TEAM_NAMES : FFA_NAMES;

    let title = 'DRAW';
    let subtitle = 'The desert claims all.';
    let accent = '#f8c23e';

    if (winner === 99) {
      this.audio.playDefeat();
    } else if (st.isTeam) {
      const sunWon = winner === 0;
      title = sunWon ? 'TEAM SUN VICTORY' : 'TEAM TIDE VICTORY';
      subtitle = sunWon ? 'P1 + P3 crushed the opposition!' : 'P2 + P4 dominated the dunes!';
      accent = sunWon ? '#f8c23e' : '#38d6f2';
      if (!isMP) {
        sunWon ? this.audio.playVictory() : this.audio.playDefeat();
      } else {
        this.audio.playVictory();
      }
    } else {
      const humanWon = (this.humanMask & (1 << winner)) !== 0;
      accent = colors[winner];
      if (!isMP) {
        title = winner === 0 ? 'VICTORY' : 'DEFEAT';
        subtitle =
          winner === 0
            ? `You conquered ${MAPS[this.mapIdx].name}!`
            : `${names[winner]} (AI) overwhelmed your dune.`;
        winner === 0 ? this.audio.playVictory() : this.audio.playDefeat();
      } else {
        title = `${humanWon ? `P${winner + 1}` : `AI${winner + 1}`} WINS!`;
        subtitle = `${names[winner]} claims ${MAPS[this.mapIdx].name}.`;
        this.audio.playVictory();
      }
    }

    const titleEl = document.getElementById('end-title');
    titleEl.textContent = title;
    titleEl.style.color = accent;
    document.getElementById('end-subtitle').textContent = `${subtitle} · Duration: ${st.matchTime.toFixed(1)}s`;

    // Populate scoreboard table
    const tbody = document.getElementById('end-stats-body');
    tbody.innerHTML = '';
    for (let i = 0; i < st.playerCount; i++) {
      const isHuman = (this.humanMask & (1 << i)) !== 0;
      const survPct = Math.round((st.sand[i] / Math.max(1, st.initial[i])) * 100);
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><span class="swatch" style="background:${colors[i]}"></span>${isHuman ? `P${i + 1}` : `AI${i + 1}`} ${names[i]}</td>
        <td>${Math.round(st.sand[i])} (${survPct}%)</td>
        <td>${Math.round(st.directKills[i])}</td>
        <td class="enc-col">⚡ ${Math.round(st.encircleKills[i])}</td>
      `;
      tbody.appendChild(tr);
    }

    document.getElementById('end-overlay').classList.remove('hidden');
  }

  // ---- Debug & Playtesting Hook ----
  exposeHook() {
    const app = this;
    window.__SAND_SWARM__ = {
      version: '1.0.0',
      get mode() {
        return MODES[app.modeIdx].key;
      },
      get state() {
        return app.state;
      },
      get sandCounts() {
        return app.latestSandCounts.slice();
      },
      get fps() {
        return app.fps;
      },
      startQuickMatch(modeKey = '1v1', mapIndex = 0, isMultiplayer = false) {
        const found = MODES.findIndex((m) => m.key === modeKey || m.label.toLowerCase().includes(String(modeKey).toLowerCase()));
        app.modeIdx = found >= 0 ? found : 0;
        app.mapIdx = Math.abs(Number(mapIndex) || 0) % MAPS.length;
        app.setupTab = isMultiplayer ? 'mp' : 'sp';
        app.startMatch();
        return { mode: MODES[app.modeIdx].key, map: MAPS[app.mapIdx].name, state: app.state };
      },
      setCursor(playerIdx, x, y) {
        if (app.wasm) {
          const p = Math.max(0, Math.min(3, playerIdx | 0));
          app.humanCursors[p] = { x, y };
          app.wasm.set_cursor(p, x, y);
        }
      },
      getStats() {
        return app.wasm ? app.readState() : null;
      },
    };
  }
}

const app = new DuneTacticsApp();
app.init().catch((err) => {
  console.error('[Dune Tactics] Init error:', err);
  const badge = document.getElementById('loading-badge');
  if (badge) badge.textContent = `WASM Load Error: ${err.message}`;
});
