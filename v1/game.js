import { DuneAudio } from './audio.js';

const MAPS = [
  { id: 0, name: 'Pillars of Arrakis', desc: 'Symmetrical monoliths & central ring for sweeping flanks.' },
  { id: 1, name: 'The Twin Gates', desc: 'Canyon divider with two choke gates — prime for ambush crushes.' },
  { id: 2, name: 'Spiral Citadel', desc: 'Pinwheel dune walls built for high-momentum wrap-arounds.' },
  { id: 3, name: 'Crossfire Canyon', desc: 'Diagonal barrier ribs ideal for anvil-and-hammer wall pins.' },
  { id: 4, name: 'Broken Monoliths', desc: 'Asymmetric desert ruins with unpredictable tactical pockets.' },
  { id: 5, name: 'The Twin Caldera', desc: 'Dual stone crater basins built for devastating anvil traps!' },
];

const MODES = [
  { id: 0, key: '1v1', label: '1v1 Duel', players: 2, isTeam: false },
  { id: 1, key: '3p', label: '3P FFA', players: 3, isTeam: false },
  { id: 2, key: '4p', label: '4P FFA', players: 4, isTeam: false },
  { id: 3, key: '2v2', label: '2v2 Teams', players: 4, isTeam: true },
];

const DIFFS = ['Scout', 'Tactician', 'Warlord'];
const TIMERS = [
  { label: '1:30 Blitz', sec: 90 },
  { label: '2:00 Std', sec: 120 },
  { label: '3:00 Epic', sec: 180 },
];

const FFA_COLORS = ['#f8c23e', '#f44a5c', '#34d8f6', '#4ee884'];
const TEAM_COLORS = ['#f6c038', '#34d6f6', '#f87c34', '#a080ff'];
const FFA_NAMES = ['Dune Gold', 'Crimson Spice', 'Oasis Cyan', 'Jade Viper'];
const TEAM_NAMES = ['Sun Gold', 'Tide Cyan', 'Sun Amber', 'Tide Violet'];
const CONTROL_LABELS = ['Mouse (Hold=Pinch)', 'W A S D (Shift=Pinch)', 'Arrows (Shift=Pinch)', 'I J K L (Shift=Pinch)'];

const STORAGE_KEY = 'dune_tactics_progress_v2';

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
    this.timerIdx = 1;
    this.mpHumans = [true, true, false, false];
    this.humanMask = 1;

    // Persistent SP progression + MP session scoreboard
    this.progress = this.loadProgress();
    this.mpScores = [0, 0, 0, 0];
    this.mpTeamScores = [0, 0];

    // Input state
    this.keys = new Set();
    this.mouseDown = false;
    this.humanCursors = [
      { x: 130, y: 300 },
      { x: 830, y: 300 },
      { x: 480, y: 110 },
      { x: 130, y: 470 },
    ];
    this.mouseActive = false;

    // Telemetry, juice & throttled HUD state
    this.lastTime = performance.now();
    this.fps = 60;
    this.fpsFrames = 0;
    this.fpsTimer = 0;
    this.hudTimer = 0;
    this.hudBuiltKey = '';
    this.animTime = 0;
    this.shake = 0;
    this.lastWinner = -1;
    this.latestSandCounts = [0, 0, 0, 0];
    this.prevAlive = [true, true, true, true];
    this.shockwaves = [];
    this.lastShockTime = 0;
    this.tickerText = '';
    this.tickerTimer = 0;

    this.bindUI();
    this.bindInput();
    this.exposeHook();
  }

  loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          clearedMaps: Array.isArray(parsed.clearedMaps) ? parsed.clearedMaps : [],
          wins: Number(parsed.wins) || 0,
          streak: Number(parsed.streak) || 0,
          bestStreak: Number(parsed.bestStreak) || 0,
        };
      }
    } catch (_) {}
    return { clearedMaps: [], wins: 0, streak: 0, bestStreak: 0 };
  }

  saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.progress));
    } catch (_) {}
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

    // Start live AI attract battle behind menu
    this.wasm.set_duration(120);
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
    document.getElementById('btn-reset-mp').addEventListener('click', () => {
      this.mpScores = [0, 0, 0, 0];
      this.mpTeamScores = [0, 0];
      this.renderSetupUI();
    });
  }

  renderSetupUI() {
    const isMP = this.setupTab === 'mp';
    document.getElementById('tab-sp').classList.toggle('active', !isMP);
    document.getElementById('tab-mp').classList.toggle('active', isMP);
    document.getElementById('sp-diff-section').style.display = isMP ? 'none' : 'block';
    document.getElementById('mp-slots-section').style.display = isMP ? 'block' : 'none';

    // SP Progression badge
    const progEl = document.getElementById('sp-progress-bar');
    if (progEl) {
      progEl.textContent = `★ ${this.progress.clearedMaps.length}/${MAPS.length} Arenas · Wins: ${this.progress.wins} · Streak: ${this.progress.streak} (Best ${this.progress.bestStreak})`;
    }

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

    // Map buttons (with SP cleared ★ stars!)
    const mapRow = document.getElementById('map-grid');
    mapRow.innerHTML = '';
    MAPS.forEach((mp, idx) => {
      const cleared = this.progress.clearedMaps.includes(idx);
      const btn = document.createElement('button');
      btn.className = 'map-btn' + (this.mapIdx === idx ? ' active' : '');
      btn.innerHTML = `<span class="map-num">0${idx + 1}${cleared ? ' ★' : ''}</span><span class="map-title">${mp.name}</span>`;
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

    // Difficulty & Timer buttons (SP)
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

    const timerRow = document.getElementById('timer-grid');
    timerRow.innerHTML = '';
    TIMERS.forEach((tm, idx) => {
      const btn = document.createElement('button');
      btn.className = 'pill-btn' + (this.timerIdx === idx ? ' active' : '');
      btn.textContent = tm.label;
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playClick();
        this.timerIdx = idx;
        this.renderSetupUI();
      });
      timerRow.appendChild(btn);
    });

    // Multiplayer slots + session tally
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
        const teamTag = m.isTeam ? (i % 2 === 0 ? ' · SUN' : ' · TIDE') : '';
        const scoreVal = m.isTeam ? this.mpTeamScores[i % 2] : this.mpScores[i];
        row.innerHTML = `
          <div class="mp-slot-left">
            <span class="swatch" style="background:${colors[i]}"></span>
            <div>
              <div class="mp-slot-name">P${i + 1} ${names[i]}${teamTag} <span class="mp-score-pill">W:${scoreVal}</span></div>
              <div class="mp-slot-ctrl">${isHuman ? CONTROL_LABELS[i] : 'AI Tactician'}</div>
            </div>
          </div>
          <button class="toggle-btn ${isHuman ? 'human' : 'ai'}">${isHuman ? 'HUMAN' : 'AI'}</button>
        `;
        row.querySelector('button').addEventListener('click', () => {
          this.audio.unlock();
          this.audio.playClick();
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
      mask = 1;
    }
    this.humanMask = mask;

    const seed = ((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0) || 1337;
    this.wasm.set_duration(TIMERS[this.timerIdx].sec);
    this.wasm.init_match(mode.id, this.mapIdx, this.diffIdx, mask, seed);

    const st = this.readState();
    for (let i = 0; i < 4; i++) {
      this.humanCursors[i] = { x: st.cursors[i][0], y: st.cursors[i][1] };
      this.prevAlive[i] = i < st.playerCount;
    }

    this.state = 'playing';
    this.lastWinner = -1;
    this.shake = 0;
    this.shockwaves = [];
    this.hudBuiltKey = '';
    this.hudTimer = 1.0;
    this.setTicker('');

    document.getElementById('menu-overlay').classList.add('hidden');
    document.getElementById('pause-overlay').classList.add('hidden');
    document.getElementById('end-overlay').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('hud-map-label').textContent =
      `${MAPS[this.mapIdx].name} · ${mode.label}${isMP ? ' · LOCAL MP' : ''}`;
    this.updateHUD(st, true);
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

  setTicker(text, duration = 2.0) {
    this.tickerText = text;
    this.tickerTimer = text ? duration : 0;
    const el = document.getElementById('hud-ticker');
    if (el) {
      el.textContent = text;
      el.classList.toggle('visible', Boolean(text));
    }
  }

  // ---- Input Handling (Mouse + Touch + Keyboard P2/P3/P4 + Gamepad + Focus Pinch) ----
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
      this.mouseDown = true;
      if (this.state === 'playing') updatePointer(e.clientX, e.clientY);
    });
    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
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
        this.mouseDown = true;
        if (this.state === 'playing' && e.touches.length > 0) {
          e.preventDefault();
          updatePointer(e.touches[0].clientX, e.touches[0].clientY);
        }
      },
      { passive: false }
    );
    window.addEventListener('touchend', () => {
      this.mouseDown = false;
    });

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
    const shiftHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const spd = 470 * (shiftHeld ? 1.4 : 1.0) * dt;
    let focusMask = 0;

    if (this.humanMask & 1) {
      if (this.setupTab === 'sp' && !this.mouseActive) {
        const dx = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
        const dy = (this.keys.has('KeyS') ? 1 : 0) - (this.keys.has('KeyW') ? 1 : 0);
        if (dx || dy) {
          const len = Math.hypot(dx, dy);
          this.humanCursors[0].x = Math.max(14, Math.min(this.fbWidth - 14, this.humanCursors[0].x + (dx / len) * spd));
          this.humanCursors[0].y = Math.max(14, Math.min(this.fbHeight - 14, this.humanCursors[0].y + (dy / len) * spd));
        }
      }
      if (this.mouseDown || (this.setupTab === 'sp' && shiftHeld)) focusMask |= 1;
      this.wasm.set_cursor(0, this.humanCursors[0].x, this.humanCursors[0].y);
    }

    if (this.humanMask & 2) {
      const dx = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
      const dy = (this.keys.has('KeyS') ? 1 : 0) - (this.keys.has('KeyW') ? 1 : 0);
      if (dx || dy) {
        const len = Math.hypot(dx, dy);
        this.humanCursors[1].x = Math.max(14, Math.min(this.fbWidth - 14, this.humanCursors[1].x + (dx / len) * spd));
        this.humanCursors[1].y = Math.max(14, Math.min(this.fbHeight - 14, this.humanCursors[1].y + (dy / len) * spd));
      }
      if (shiftHeld) focusMask |= 2;
      this.wasm.set_cursor(1, this.humanCursors[1].x, this.humanCursors[1].y);
    }

    if (this.humanMask & 4) {
      const dx = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0);
      const dy = (this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('ArrowUp') ? 1 : 0);
      if (dx || dy) {
        const len = Math.hypot(dx, dy);
        this.humanCursors[2].x = Math.max(14, Math.min(this.fbWidth - 14, this.humanCursors[2].x + (dx / len) * spd));
        this.humanCursors[2].y = Math.max(14, Math.min(this.fbHeight - 14, this.humanCursors[2].y + (dy / len) * spd));
      }
      if (shiftHeld) focusMask |= 4;
      this.wasm.set_cursor(2, this.humanCursors[2].x, this.humanCursors[2].y);
    }

    if (this.humanMask & 8) {
      const dx = (this.keys.has('KeyL') ? 1 : 0) - (this.keys.has('KeyJ') ? 1 : 0);
      const dy = (this.keys.has('KeyK') ? 1 : 0) - (this.keys.has('KeyI') ? 1 : 0);
      if (dx || dy) {
        const len = Math.hypot(dx, dy);
        this.humanCursors[3].x = Math.max(14, Math.min(this.fbWidth - 14, this.humanCursors[3].x + (dx / len) * spd));
        this.humanCursors[3].y = Math.max(14, Math.min(this.fbHeight - 14, this.humanCursors[3].y + (dy / len) * spd));
      }
      if (shiftHeld) focusMask |= 8;
      this.wasm.set_cursor(3, this.humanCursors[3].x, this.humanCursors[3].y);
    }

    // Optional Gamepads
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
        if (pad.buttons[0] && pad.buttons[0].pressed) focusMask |= 1 << slot;
      }
    }

    this.currentFocusMask = focusMask;
    this.wasm.set_focus(focusMask);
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
    // Honest unclamped frame time for FPS counter!
    const rawDt = Math.max(0.001, (now - this.lastTime) / 1000);
    const dt = Math.min(0.033, Math.max(0.004, rawDt));
    this.lastTime = now;
    this.animTime += dt;

    this.fpsFrames++;
    this.fpsTimer += rawDt;
    if (this.fpsTimer >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsTimer);
      this.fpsFrames = 0;
      this.fpsTimer = 0;
      const fpsEl = document.getElementById('hud-fps');
      if (fpsEl) fpsEl.textContent = `${this.fps} FPS`;
    }

    if (this.tickerTimer > 0) {
      this.tickerTimer -= dt;
      if (this.tickerTimer <= 0) this.setTicker('');
    }

    // Update shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      sw.r += sw.speed * dt;
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }

    if (this.wasm) {
      if (this.state === 'playing') {
        this.applyHumanInputs(dt);
        const winner = this.wasm.step(dt);
        const st = this.readState();
        this.latestSandCounts = st.sand.slice(0, st.playerCount);
        this.audio.updateCombat(st.clashInt, st.encircleInt);

        // Elimination shockwaves + ticker alerts
        const colors = st.isTeam ? TEAM_COLORS : FFA_COLORS;
        const names = st.isTeam ? TEAM_NAMES : FFA_NAMES;
        for (let p = 0; p < st.playerCount; p++) {
          if (this.prevAlive[p] && st.sand[p] <= 0) {
            this.prevAlive[p] = false;
            const [cx, cy] = st.centroids[p];
            this.shockwaves.push({ x: cx, y: cy, r: 16, speed: 240, life: 0.55, maxLife: 0.55, color: colors[p] });
            this.shake = Math.max(this.shake, 5.5);
            this.setTicker(`☠ ${names[p]} ELIMINATED!`, 2.4);
          }
        }

        // Subtle tactile screen shake & shockwave during heavy encirclement crush
        const targetShake = Math.min(4.2, st.encircleInt * 0.05);
        this.shake = this.shake * 0.85 + targetShake * 0.15;

        if (st.encircleInt > 18 && this.animTime - this.lastShockTime > 0.65) {
          this.lastShockTime = this.animTime;
          const hsCount = this.wasm.get_hotspot_count();
          if (hsCount > 0) {
            const hsPtr = this.wasm.get_hotspots_ptr();
            const hs = new Float32Array(this.memory.buffer, hsPtr, hsCount * 6);
            this.shockwaves.push({
              x: hs[0],
              y: hs[1],
              r: hs[2] * 0.6,
              speed: 145,
              life: 0.42,
              maxLife: 0.42,
              color: '#ffe89e',
            });
            if (!this.tickerText) {
              this.setTicker('⚡ ENCIRCLEMENT CRUSH ACTIVE (×5)', 1.4);
            }
          }
        }

        // Throttled in-place HUD updates (~10Hz)
        this.hudTimer += dt;
        if (this.hudTimer >= 0.1) {
          this.hudTimer = 0;
          this.updateHUD(st, false);
        }

        this.drawFrame(st);

        if (winner >= 0 && this.lastWinner < 0) {
          this.lastWinner = winner;
          this.updateHUD(st, false);
          this.onMatchEnded(winner, st);
        }
      } else if (this.state === 'menu') {
        const w = this.wasm.step(dt);
        if (w >= 0) {
          this.wasm.init_match(2, this.mapIdx, 1, 0, Math.floor(Math.random() * 1e9));
        }
        const st = this.readState();
        this.latestSandCounts = st.sand.slice(0, st.playerCount);
        this.drawFrame(st);
      } else {
        const st = this.readState();
        this.drawFrame(st);
      }
    }

    requestAnimationFrame((t) => this.loop(t));
  }

  // ---- Canvas2D Composite Rendering (WASM 2.5D Framebuffer + Carved Sandstone + Vortex Rings) ----
  drawFrame(st) {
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

    // 2. Draw carved sunlit sandstone monoliths (floor shadows are already pre-baked in WASM!)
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
        // Sunlit carved desert monolith pillar
        const grad = ctx.createRadialGradient(-hx * 0.38, -hx * 0.38, hx * 0.08, 0, 0, hx);
        grad.addColorStop(0, '#9c8369');
        grad.addColorStop(0.55, '#645243');
        grad.addColorStop(1, '#382d26');

        ctx.beginPath();
        ctx.arc(0, 0, hx, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.lineWidth = 2.2;
        ctx.strokeStyle = 'rgba(255, 224, 168, 0.42)';
        ctx.stroke();

        // Carved inner capstone ring
        ctx.beginPath();
        ctx.arc(-hx * 0.06, -hx * 0.06, hx * 0.58, 0, Math.PI * 2);
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = 'rgba(255, 234, 190, 0.22)';
        ctx.stroke();
      } else {
        ctx.rotate(ang);
        const grad = ctx.createLinearGradient(-hx, -hy, hx, hy);
        grad.addColorStop(0, '#987f66');
        grad.addColorStop(0.5, '#625042');
        grad.addColorStop(1, '#362b25');

        this.roundRect(ctx, -hx, -hy, hx * 2, hy * 2, 6);
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255, 224, 168, 0.38)';
        ctx.stroke();

        // Chiseled inner bevel
        this.roundRect(ctx, -hx + 4, -hy + 4, hx * 2 - 8, hy * 2 - 8, 3);
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = 'rgba(255, 232, 185, 0.18)';
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Draw expanding shockwave rings
    for (const sw of this.shockwaves) {
      const alpha = Math.max(0, sw.life / sw.maxLife);
      ctx.save();
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = alpha * 0.78;
      ctx.lineWidth = 2.5 + alpha * 2.5;
      ctx.stroke();
      ctx.restore();
    }

    // 4. Draw Encirclement Pressure-Vortex Telegraphing Rings!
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

      const glow = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.3);
      glow.addColorStop(0, `rgba(255, 248, 210, ${0.26 * inten})`);
      glow.addColorStop(0.65, `rgba(255, 148, 52, ${0.20 * inten})`);
      glow.addColorStop(1, 'rgba(255, 90, 30, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(this.animTime * 2.6);
      ctx.beginPath();
      ctx.setLineDash([8, 6]);
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = `rgba(255, 236, 170, ${0.58 + inten * 0.4})`;
      ctx.stroke();
      ctx.setLineDash([]);

      for (let k = 0; k < 4; k++) {
        ctx.save();
        ctx.rotate((k * Math.PI) / 2);
        const cr = r + 6 - (this.animTime * 28) % 10;
        ctx.beginPath();
        ctx.moveTo(cr + 7, -5);
        ctx.lineTo(cr, 0);
        ctx.lineTo(cr + 7, 5);
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = `rgba(255, 250, 224, ${0.72 + inten * 0.28})`;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      if (inten > 0.30) {
        ctx.save();
        ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        const mult = Math.min(5, Math.max(3, Math.round(2.5 + inten * 2.8)));
        const label = inten > 0.52 ? `CRUSH ×${mult}` : 'ENCIRCLED';
        const tw = ctx.measureText(label).width + 12;
        ctx.fillStyle = 'rgba(20, 14, 18, 0.84)';
        this.roundRect(ctx, hx - tw / 2, hy - r - 22, tw, 17, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 224, 138, 0.8)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#fff4c8';
        ctx.fillText(label, hx, hy - r - 10);
        ctx.restore();
      }
    }

    // 5. Draw Player Cursors & Direct Pull Tethers
    if (this.state !== 'menu') {
      const colors = st.isTeam ? TEAM_COLORS : FFA_COLORS;
      for (let p = 0; p < st.playerCount; p++) {
        if (st.sand[p] <= 0) continue;
        const [cx, cy] = st.cursors[p];
        const [mx, my] = st.centroids[p];
        const col = colors[p];
        const isHuman = (this.humanMask & (1 << p)) !== 0;
        const isFocused = (this.currentFocusMask & (1 << p)) !== 0;

        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([4, 6]);
        ctx.moveTo(mx, my);
        ctx.lineTo(cx, cy);
        ctx.strokeStyle = col + (isFocused ? '88' : '44');
        ctx.lineWidth = isFocused ? 2.2 : 1.5;
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.translate(cx, cy);
        const rad = isHuman ? (isFocused ? 11 : 15) : 11;
        if (isFocused) {
          ctx.beginPath();
          ctx.arc(0, 0, rad + 7, 0, Math.PI * 2);
          ctx.strokeStyle = col + '77';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.strokeStyle = col;
        ctx.lineWidth = isHuman ? 2.5 : 1.6;
        ctx.stroke();

        ctx.rotate(this.animTime * (isHuman ? (isFocused ? 5.2 : 2.2) : -1.2));
        for (let k = 0; k < 4; k++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(rad - 3, 0);
          ctx.lineTo(rad + 5, 0);
          ctx.strokeStyle = col;
          ctx.lineWidth = isHuman ? 2.2 : 1.4;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.restore();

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

  // ---- Throttled In-Place HUD Updates (no per-frame innerHTML thrash!) ----
  updateHUD(st, forceBuild) {
    const mins = Math.floor(st.timeLeft / 60);
    const secs = Math.floor(st.timeLeft % 60);
    const timerEl = document.getElementById('hud-timer');
    timerEl.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
    timerEl.classList.toggle('urgent', st.timeLeft <= 20);

    const barsEl = document.getElementById('hud-bars');
    const buildKey = `${st.isTeam ? 'T' : 'F'}-${st.playerCount}-${this.humanMask}`;
    const colors = st.isTeam ? TEAM_COLORS : FFA_COLORS;
    const names = st.isTeam ? TEAM_NAMES : FFA_NAMES;

    if (forceBuild || this.hudBuiltKey !== buildKey) {
      this.hudBuiltKey = buildKey;
      if (st.isTeam) {
        barsEl.innerHTML = `
          <div class="hud-card" id="hc-0">
            <div class="hud-card-top">
              <span style="color:#f6c038">TEAM SUN (P1+P3)</span>
              <span class="hud-count"><span id="hcnt-0">0</span> <small id="henc-0">⚡0</small></span>
            </div>
            <div class="hud-track"><div class="hud-fill" id="hfill-0" style="width:100%;background:linear-gradient(90deg,#f6c038,#f87c34)"></div></div>
          </div>
          <div class="hud-card" id="hc-1">
            <div class="hud-card-top">
              <span style="color:#34d6f6">TEAM TIDE (P2+P4)</span>
              <span class="hud-count"><span id="hcnt-1">0</span> <small id="henc-1">⚡0</small></span>
            </div>
            <div class="hud-track"><div class="hud-fill" id="hfill-1" style="width:100%;background:linear-gradient(90deg,#34d6f6,#a080ff)"></div></div>
          </div>
        `;
      } else {
        let html = '';
        for (let i = 0; i < st.playerCount; i++) {
          const isHuman = (this.humanMask & (1 << i)) !== 0;
          html += `
            <div class="hud-card" id="hc-${i}">
              <div class="hud-card-top">
                <span style="color:${colors[i]}">${isHuman ? `P${i + 1}` : `AI${i + 1}`} ${names[i]}</span>
                <span class="hud-count"><span id="hcnt-${i}">0</span> <small id="henc-${i}" title="Encirclement Crush Kills">⚡0</small></span>
              </div>
              <div class="hud-track"><div class="hud-fill" id="hfill-${i}" style="width:100%;background:${colors[i]}"></div></div>
            </div>
          `;
        }
        barsEl.innerHTML = html;
      }
    }

    if (st.isTeam) {
      const sunNow = Math.round(st.sand[0] + st.sand[2]);
      const sunInit = Math.max(1, st.initial[0] + st.initial[2]);
      const tideNow = Math.round(st.sand[1] + st.sand[3]);
      const tideInit = Math.max(1, st.initial[1] + st.initial[3]);
      const sunEnc = Math.round(st.encircleKills[0] + st.encircleKills[2]);
      const tideEnc = Math.round(st.encircleKills[1] + st.encircleKills[3]);
      document.getElementById('hcnt-0').textContent = sunNow;
      document.getElementById('henc-0').textContent = `⚡${sunEnc}`;
      document.getElementById('hfill-0').style.width = `${(sunNow / sunInit) * 100}%`;
      document.getElementById('hcnt-1').textContent = tideNow;
      document.getElementById('henc-1').textContent = `⚡${tideEnc}`;
      document.getElementById('hfill-1').style.width = `${(tideNow / tideInit) * 100}%`;
    } else {
      for (let i = 0; i < st.playerCount; i++) {
        const now = Math.round(st.sand[i]);
        const init = Math.max(1, st.initial[i]);
        const enc = Math.round(st.encircleKills[i]);
        document.getElementById(`hc-${i}`).classList.toggle('eliminated', now === 0);
        document.getElementById(`hcnt-${i}`).textContent = now;
        document.getElementById(`henc-${i}`).textContent = `⚡${enc}`;
        document.getElementById(`hfill-${i}`).style.width = `${(now / init) * 100}%`;
      }
    }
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
      if (!isMP) {
        this.progress.streak = 0;
        this.saveProgress();
      }
    } else if (st.isTeam) {
      const sunWon = winner === 0;
      title = sunWon ? 'TEAM SUN VICTORY' : 'TEAM TIDE VICTORY';
      subtitle = sunWon ? 'P1 + P3 crushed the opposition!' : 'P2 + P4 dominated the dunes!';
      accent = sunWon ? '#f8c23e' : '#34d6f6';
      if (isMP) {
        this.mpTeamScores[sunWon ? 0 : 1]++;
        this.audio.playVictory();
      } else {
        if (sunWon) {
          this.recordSpWin();
          this.audio.playVictory();
        } else {
          this.progress.streak = 0;
          this.saveProgress();
          this.audio.playDefeat();
        }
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
        if (winner === 0) {
          this.recordSpWin();
          this.audio.playVictory();
        } else {
          accent = '#f44a5c';
          this.progress.streak = 0;
          this.saveProgress();
          this.audio.playDefeat();
        }
      } else {
        this.mpScores[winner]++;
        title = `${humanWon ? `P${winner + 1}` : `AI${winner + 1}`} WINS!`;
        subtitle = `${names[winner]} claims ${MAPS[this.mapIdx].name}.`;
        this.audio.playVictory();
      }
    }

    const titleEl = document.getElementById('end-title');
    titleEl.textContent = title;
    titleEl.style.color = accent;
    titleEl.style.textShadow = `0 0 24px ${accent}66`;

    const extra = isMP
      ? st.isTeam
        ? ` · Session: Sun ${this.mpTeamScores[0]} – ${this.mpTeamScores[1]} Tide`
        : ` · Session Wins: ${this.mpScores.slice(0, st.playerCount).map((v, i) => `P${i + 1}:${v}`).join(' ')}`
      : ` · Streak: ${this.progress.streak} (Best ${this.progress.bestStreak})`;
    document.getElementById('end-subtitle').textContent = `${subtitle} · ${st.matchTime.toFixed(1)}s${extra}`;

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

  recordSpWin() {
    this.progress.wins++;
    this.progress.streak++;
    if (this.progress.streak > this.progress.bestStreak) {
      this.progress.bestStreak = this.progress.streak;
    }
    if (!this.progress.clearedMaps.includes(this.mapIdx)) {
      this.progress.clearedMaps.push(this.mapIdx);
    }
    this.saveProgress();
  }

  // ---- Debug & Playtesting Hook ----
  exposeHook() {
    const app = this;
    window.__SAND_SWARM__ = {
      version: '2.0.0',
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
        const found = MODES.findIndex(
          (m) => m.key === modeKey || m.label.toLowerCase().includes(String(modeKey).toLowerCase())
        );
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
