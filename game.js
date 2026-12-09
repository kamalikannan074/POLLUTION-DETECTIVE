(() => {
  const canvas = document.getElementById("gameCanvas");
  if (!canvas) {
    console.error("Canvas element #gameCanvas not found.");
    return;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    console.error("Failed to acquire 2D rendering context.");
    return;
  }

  // Fallback for older browsers without CanvasRenderingContext2D.roundRect
  if (typeof ctx.roundRect !== "function") {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const radius = Math.min(Number(r) || 0, Math.abs(w) / 2, Math.abs(h) / 2);
      this.moveTo(x + radius, y);
      this.arcTo(x + w, y, x + w, y + h, radius);
      this.arcTo(x + w, y + h, x, y + h, radius);
      this.arcTo(x, y + h, x, y, radius);
      this.arcTo(x, y, x + w, y, radius);
      this.closePath();
      return this;
    };
  }

  const LOGICAL_WIDTH = 960;
  const LOGICAL_HEIGHT = 540;

  const mainMenuEl = document.getElementById("main-menu");
  const storyEl = document.getElementById("story-screen");
  const instructionsEl = document.getElementById("instructions-screen");
  const levelsEl = document.getElementById("levels-screen");
  const levelGridEl = document.getElementById("level-grid");
  const hudEl = document.getElementById("hud-overlay");
  const hudLevelLabel = document.getElementById("hud-level-label");
  const invModalEl = document.getElementById("investigation-modal");
  const invTypeBadgeEl = document.getElementById("inv-type-badge");
  const invTitleEl = document.getElementById("inv-title");
  const invClueTextEl = document.getElementById("inv-clue-text");
  const invChoicesEl = document.getElementById("inv-choices");
  const invFeedbackEl = document.getElementById("inv-feedback");
  const btnInvClose = document.getElementById("btn-inv-close");
  const completeScreenEl = document.getElementById("level-complete-screen");
  const completeCardEl = document.getElementById("complete-card");
  const completeKickerEl = document.getElementById("complete-kicker");
  const completeTitleEl = document.getElementById("complete-title");
  const finalVictoryBannerEl = document.getElementById("final-victory-banner");
  const completeStarsEl = document.getElementById("complete-stars");
  const completeSummaryEl = document.getElementById("complete-summary");
  const completeScoreBoxEl = document.getElementById("complete-score-box");
  const completeUnlockBadgeEl = document.getElementById("complete-unlock-badge");
  const btnCompleteNext = document.getElementById("btn-complete-next");
  const gameOverScreenEl = document.getElementById("game-over-screen");
  const gameOverKickerEl = document.getElementById("gameover-kicker");
  const gameOverTitleEl = document.getElementById("gameover-title");
  const gameOverSummaryEl = document.getElementById("gameover-summary");
  const gameOverResultsBoxEl = document.getElementById("gameover-results-box");
  const pauseScreenEl = document.getElementById("pause-screen");
  const pauseActionsEl = document.getElementById("pause-actions");
  const restartConfirmBoxEl = document.getElementById("restart-confirm-box");
  const btnHudPause = document.getElementById("btn-hud-pause");
  const btnMuteEl = document.getElementById("btn-mute");
  const volumeSliderEl = document.getElementById("volume-slider");

  const STORAGE_KEY = "pollution_detective_progress";
  const AUDIO_STORAGE_KEY = "pollution_detective_audio";

  const audioManager = (() => {
    let ctxAudio = null;
    let masterGain = null;
    let musicInterval = null;
    let stepIdx = 0;
    let warningCooldown = 0;

    let muted = false;
    let volume = 0.65;

    try {
      const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        muted = Boolean(parsed.muted);
        if (typeof parsed.volume === "number") {
          volume = Math.min(1, Math.max(0, parsed.volume));
        }
      }
    } catch {
      // Ignore storage errors
    }

    function saveAudioPrefs() {
      try {
        localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify({ muted, volume }));
      } catch {
        // Ignore storage errors
      }
    }

    function syncUI() {
      btnMuteEl.textContent = muted ? "Sound: Off" : "Sound: On";
      btnMuteEl.classList.toggle("muted", muted);
      btnMuteEl.setAttribute("aria-pressed", String(muted));
      volumeSliderEl.value = String(Math.round(volume * 100));
    }

    function applyGain() {
      if (masterGain && ctxAudio) {
        masterGain.gain.setTargetAtTime(muted ? 0 : volume, ctxAudio.currentTime, 0.02);
      }
    }

    function ensureContext() {
      if (!ctxAudio) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        ctxAudio = new AudioCtx();
        masterGain = ctxAudio.createGain();
        masterGain.gain.value = muted ? 0 : volume;
        masterGain.connect(ctxAudio.destination);
      }
      if (ctxAudio.state === "suspended") {
        ctxAudio.resume().catch(() => {});
      }
      return ctxAudio;
    }

    function playTone(freqStart, freqEnd, duration, type = "sine", gainVal = 0.14, delay = 0) {
      const ac = ensureContext();
      if (!ac || muted) return;

      const now = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const gain = ac.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainVal, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(masterGain);

      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    function startMusic() {
      if (musicInterval !== null) return;
      const menuNotes = [220, 261.63, 329.63, 392.0, 329.63, 261.63];
      const playNotes = [196, 233.08, 293.66, 349.23, 293.66, 233.08];

      musicInterval = setInterval(() => {
        if (!ctxAudio || ctxAudio.state !== "running" || muted) return;
        const notes = currentScreen === "playing" ? playNotes : menuNotes;
        const freq = notes[stepIdx % notes.length];
        stepIdx += 1;
        playTone(freq, freq, 0.48, "triangle", 0.045);
      }, 620);
    }

    function unlockAndStart() {
      ensureContext();
      startMusic();
    }

    syncUI();

    return {
      unlockAndStart,
      update(dt) {
        if (warningCooldown > 0) {
          warningCooldown = Math.max(0, warningCooldown - dt);
        }
      },
      toggleMute() {
        muted = !muted;
        applyGain();
        saveAudioPrefs();
        syncUI();
      },
      setVolume(val) {
        volume = Math.min(1, Math.max(0, val));
        if (volume > 0 && muted) {
          muted = false;
        }
        applyGain();
        saveAudioPrefs();
        syncUI();
      },
      playButton() {
        playTone(520, 760, 0.07, "sine", 0.11);
      },
      playScan() {
        playTone(320, 920, 0.24, "sine", 0.14);
        playTone(640, 420, 0.2, "triangle", 0.08, 0.12);
      },
      playClueDiscovery() {
        playTone(523.25, 523.25, 0.12, "sine", 0.14, 0);
        playTone(659.25, 659.25, 0.12, "sine", 0.14, 0.09);
        playTone(783.99, 783.99, 0.2, "triangle", 0.16, 0.18);
      },
      playWarning() {
        if (warningCooldown > 0) return;
        warningCooldown = 0.85;
        playTone(190, 130, 0.18, "sawtooth", 0.11);
      },
      playVictory() {
        playTone(523.25, 523.25, 0.15, "triangle", 0.15, 0);
        playTone(659.25, 659.25, 0.15, "triangle", 0.15, 0.1);
        playTone(783.99, 783.99, 0.15, "triangle", 0.15, 0.2);
        playTone(1046.5, 1046.5, 0.35, "sine", 0.18, 0.3);
      },
    };
  })();

  btnMuteEl.addEventListener("click", () => {
    audioManager.unlockAndStart();
    audioManager.toggleMute();
  });

  volumeSliderEl.addEventListener("input", () => {
    audioManager.unlockAndStart();
    audioManager.setVolume(Number(volumeSliderEl.value) / 100);
  });

  document.getElementById("stage").addEventListener("click", (event) => {
    audioManager.unlockAndStart();
    const btn = event.target.closest("button");
    if (btn && btn.id !== "btn-mute" && !btn.disabled) {
      audioManager.playButton();
    }
  });

  const LEVELS = [
    {
      id: 1,
      name: "The First Clue",
      difficulty: "Easy",
      timeLimit: 90,
      description: "Tutorial: Trace runoff in Willow Creek to its main pollution source.",
    },
    {
      id: 2,
      name: "Confusing Signals",
      difficulty: "Easy",
      timeLimit: 120,
      description: "Sift through competing hazard signals and misleading clues at Harbor Docks.",
    },
    {
      id: 3,
      name: "The Hidden Dumping Ground",
      difficulty: "Medium",
      timeLimit: 135,
      description: "Uncover concealed waste sites and contaminated soil deep in the forest.",
    },
    {
      id: 4,
      name: "The Toxic City",
      difficulty: "Medium",
      timeLimit: 150,
      description: "Track shifting wind plumes, factory exhaust, and vehicle emissions across the city.",
    },
    {
      id: 5,
      name: "The Contaminated River",
      difficulty: "Hard",
      timeLimit: 165,
      description: "Trace multiple industrial discharge points and contaminated river regions downstream.",
    },
    {
      id: 6,
      name: "The Ultimate Pollution Mystery",
      difficulty: "Expert",
      timeLimit: 180,
      description: "Combine every detective skill across forest, river, and industrial zones to solve Greenhaven's crisis.",
    },
  ];

  const LEVEL_MAPS = {
    1: {
      skyTop: "#0ea5e9",
      skyBottom: "#e0f2fe",
      hillColor: "#0f766e",
      groundTop: "#10b981",
      groundBottom: "#065f46",
      rivers: [
        { points: [[460, 250], [410, 340], [520, 430], [450, 540]], width: 64, color: "#0284c7", shimmer: "#bae6fd" },
      ],
      roads: [
        { points: [[0, 360], [260, 355], [390, 395], [960, 385]], width: 42, color: "#92400e", stripeColor: "#d97706" },
      ],
      factories: [
        { x: 110, y: 195, w: 120, h: 68, color: "#64748b", roofColor: "#334155", stacks: 1, label: "Old Mill" },
      ],
      trees: [
        { x: 70, y: 310, scale: 0.9, color: "#047857" },
        { x: 255, y: 295, scale: 1.0, color: "#059669" },
        { x: 640, y: 300, scale: 1.05, color: "#047857" },
        { x: 790, y: 320, scale: 0.95, color: "#065f46" },
        { x: 885, y: 465, scale: 1.1, color: "#047857" },
        { x: 110, y: 475, scale: 1.0, color: "#065f46" },
      ],
      hotspots: [
        { id: "l1-pipe", x: 395, y: 325, label: "Leaking Creek Pipe", kind: "pipe", radius: 26 },
      ],
      contaminatedRegions: [
        { x: 645, y: 455, rx: 42, ry: 22, color: "rgba(132, 204, 22, 0.36)", label: "Runoff Puddle" },
      ],
      hazards: [],
      trails: [
        { id: "l1-water", type: "water", label: "Creek Runoff Current", points: [[205, 265], [310, 300], [395, 325], [460, 415]] },
      ],
    },
    2: {
      skyTop: "#0284c7",
      skyBottom: "#bae6fd",
      hillColor: "#334155",
      groundTop: "#64748b",
      groundBottom: "#334155",
      rivers: [
        { points: [[640, 240], [720, 340], [690, 440], [760, 540]], width: 140, color: "#0369a1", shimmer: "#7dd3fc" },
      ],
      roads: [
        { points: [[0, 330], [580, 330], [580, 540]], width: 54, color: "#475569", stripeColor: "#facc15" },
      ],
      factories: [
        { x: 140, y: 185, w: 150, h: 78, color: "#475569", roofColor: "#1e293b", stacks: 2, label: "Pier Warehouse" },
        { x: 420, y: 195, w: 115, h: 68, color: "#64748b", roofColor: "#334155", stacks: 1, label: "Dock Depot" },
      ],
      trees: [
        { x: 65, y: 465, scale: 0.9, color: "#059669" },
        { x: 320, y: 290, scale: 0.85, color: "#047857" },
        { x: 870, y: 315, scale: 0.95, color: "#0f766e" },
      ],
      hotspots: [
        { id: "l2-slick", x: 660, y: 390, label: "Coastal Oil Sheen", kind: "slick", radius: 28 },
        { id: "l2-barrels", x: 240, y: 425, label: "Rusted Cargo Barrels", kind: "barrel", radius: 26 },
        { id: "l2-vent", x: 350, y: 310, label: "Dockside Steam Vent", kind: "vent", radius: 26 },
        { id: "l2-pipe", x: 515, y: 305, label: "Harbor Drain Outfall", kind: "pipe", radius: 26 },
      ],
      contaminatedRegions: [
        { x: 725, y: 465, rx: 46, ry: 24, color: "rgba(168, 85, 247, 0.38)", label: "Bilge Pool" },
      ],
      hazards: [
        { x: 380, y: 465, vx: 65, vy: 0, minX: 310, maxX: 460, minY: 440, maxY: 490, radius: 18, label: "Drifting Sludge" },
      ],
      trails: [
        { id: "l2-water", type: "water", label: "Harbor Bilge Current", points: [[475, 265], [515, 305], [610, 355], [660, 390], [725, 485]] },
        { id: "l2-land", type: "land", label: "Warehouse Rust Tracks", points: [[215, 265], [225, 340], [240, 425]] },
        { id: "l2-air", type: "air", label: "Pier Boiler Steam", points: [[280, 255], [350, 310], [455, 365]] },
      ],
    },
    3: {
      skyTop: "#0c4a6e",
      skyBottom: "#bae6fd",
      hillColor: "#065f46",
      groundTop: "#15803d",
      groundBottom: "#052e16",
      rivers: [
        { points: [[785, 245], [740, 365], [800, 540]], width: 52, color: "#0284c7", shimmer: "#bae6fd" },
      ],
      roads: [
        { points: [[0, 385], [320, 365], [610, 415], [960, 395]], width: 38, color: "#78350f", stripeColor: "#b45309" },
      ],
      factories: [
        { x: 110, y: 185, w: 125, h: 70, color: "#57534e", roofColor: "#292524", stacks: 1, label: "Timber Shed" },
      ],
      trees: [
        { x: 65, y: 295, scale: 1.05, color: "#047857" },
        { x: 265, y: 280, scale: 0.95, color: "#065f46" },
        { x: 375, y: 310, scale: 1.1, color: "#047857" },
        { x: 495, y: 285, scale: 1.0, color: "#059669" },
        { x: 625, y: 295, scale: 1.15, color: "#065f46" },
        { x: 885, y: 305, scale: 1.05, color: "#047857" },
        { x: 95, y: 470, scale: 1.1, color: "#065f46" },
        { x: 245, y: 485, scale: 0.95, color: "#047857" },
        { x: 430, y: 475, scale: 1.05, color: "#059669" },
        { x: 660, y: 480, scale: 1.0, color: "#047857" },
        { x: 890, y: 475, scale: 1.1, color: "#065f46" },
      ],
      hotspots: [
        { id: "l3-soil-1", x: 265, y: 325, label: "Buried Chemical Sump", kind: "dump", radius: 26, hiddenUntilScanned: true },
        { id: "l3-soil-2", x: 525, y: 455, label: "Concealed Drum Pit", kind: "barrel", radius: 26, hiddenUntilScanned: true },
        { id: "l3-soil-3", x: 685, y: 325, label: "Contaminated Rootbed", kind: "dump", radius: 26, hiddenUntilScanned: true },
      ],
      contaminatedRegions: [
        { x: 395, y: 390, rx: 42, ry: 22, color: "rgba(234, 179, 8, 0.36)", label: "Toxic Bog" },
      ],
      hazards: [
        { x: 620, y: 395, vx: 70, vy: 0, minX: 560, maxX: 720, minY: 370, maxY: 420, radius: 18, label: "Spore Cloud" },
      ],
      trails: [
        { id: "l3-land-1", type: "land", label: "Contaminated Soil Seepage", points: [[175, 265], [265, 325], [395, 390], [525, 455]] },
        { id: "l3-land-2", type: "land", label: "Forest Trench Residue", points: [[525, 455], [605, 390], [685, 325]] },
      ],
    },
    4: {
      skyTop: "#334155",
      skyBottom: "#cbd5e1",
      hillColor: "#1e293b",
      groundTop: "#475569",
      groundBottom: "#1e293b",
      rivers: [
        { points: [[130, 245], [155, 390], [125, 540]], width: 52, color: "#0e7490", shimmer: "#a5f3fc" },
      ],
      roads: [
        { points: [[0, 360], [960, 360]], width: 56, color: "#334155", stripeColor: "#fde047" },
        { points: [[485, 265], [485, 540]], width: 46, color: "#334155", stripeColor: "#fde047" },
      ],
      factories: [
        { x: 190, y: 170, w: 160, h: 86, color: "#52525b", roofColor: "#18181b", stacks: 3, label: "City Power Plant" },
        { x: 430, y: 182, w: 140, h: 74, color: "#64748b", roofColor: "#0f172a", stacks: 2, label: "Metro Depot" },
        { x: 675, y: 175, w: 155, h: 82, color: "#475569", roofColor: "#1e293b", stacks: 2, label: "Polymer Works" },
      ],
      vehicles: [
        { x: 120, y: 348, vx: 85, vy: 0, color: "#f59e0b", label: "Cargo" },
        { x: 680, y: 372, vx: -75, vy: 0, color: "#ef4444", label: "Diesel" },
        { x: 485, y: 470, vx: 0, vy: -55, color: "#38bdf8", label: "Transit" },
      ],
      trees: [
        { x: 65, y: 300, scale: 0.85, color: "#047857" },
        { x: 895, y: 300, scale: 0.9, color: "#065f46" },
        { x: 880, y: 485, scale: 0.9, color: "#047857" },
      ],
      hotspots: [
        { id: "l4-vent", x: 270, y: 305, label: "Smokestack Exhaust Duct", kind: "vent", radius: 26 },
        { id: "l4-truck", x: 565, y: 420, label: "Idling Diesel Yard", kind: "barrel", radius: 26 },
        { id: "l4-pipe", x: 750, y: 315, label: "Polymer Scrubber Vent", kind: "pipe", radius: 26 },
      ],
      contaminatedRegions: [
        { x: 145, y: 430, rx: 40, ry: 22, color: "rgba(132, 204, 22, 0.36)", label: "Canal Runoff" },
      ],
      hazards: [
        { x: 350, y: 445, vx: 75, vy: 0, minX: 250, maxX: 435, minY: 420, maxY: 475, radius: 19, label: "Smog Cloud" },
        { x: 740, y: 445, vx: 0, vy: 55, minX: 700, maxX: 780, minY: 395, maxY: 495, radius: 19, label: "Acid Mist" },
      ],
      trails: [
        { id: "l4-air-1", type: "air", label: "Power Plant Smog Plume", points: [[270, 260], [270, 305], [370, 330], [450, 355]] },
        { id: "l4-air-2", type: "air", label: "Diesel Exhaust Drift", points: [[500, 360], [565, 420], [655, 445]] },
        { id: "l4-air-3", type: "air", label: "Polymer Vapor Cloud", points: [[750, 255], [750, 315], [820, 375]] },
      ],
    },
    5: {
      skyTop: "#0369a1",
      skyBottom: "#bae6fd",
      hillColor: "#0f766e",
      groundTop: "#10b981",
      groundBottom: "#064e3b",
      rivers: [
        { points: [[150, 245], [320, 345], [540, 410], [820, 540]], width: 76, color: "#0284c7", shimmer: "#bae6fd", flowSpeed: 42 },
        { points: [[645, 245], [585, 335], [540, 410]], width: 52, color: "#0369a1", shimmer: "#7dd3fc", flowSpeed: 36 },
      ],
      contaminatedRegions: [
        { x: 325, y: 345, rx: 46, ry: 24, color: "rgba(168, 85, 247, 0.42)", label: "Dye Plume Zone" },
        { x: 565, y: 395, rx: 52, ry: 28, color: "rgba(132, 204, 22, 0.42)", label: "Solvent Mixing Zone" },
        { x: 740, y: 495, rx: 58, ry: 30, color: "rgba(234, 179, 8, 0.38)", label: "Downstream Sludge" },
      ],
      roads: [
        { points: [[0, 470], [450, 465], [960, 440]], width: 38, color: "#57534e", stripeColor: "#d6d3d1" },
      ],
      factories: [
        { x: 110, y: 175, w: 140, h: 74, color: "#64748b", roofColor: "#334155", stacks: 2, label: "Dye Works" },
        { x: 425, y: 172, w: 145, h: 76, color: "#475569", roofColor: "#1e293b", stacks: 2, label: "Solvent Plant" },
        { x: 720, y: 180, w: 150, h: 76, color: "#52525b", roofColor: "#27272a", stacks: 2, label: "Refinery Annex" },
      ],
      trees: [
        { x: 65, y: 325, scale: 0.95, color: "#047857" },
        { x: 245, y: 420, scale: 0.9, color: "#059669" },
        { x: 410, y: 305, scale: 0.85, color: "#065f46" },
        { x: 890, y: 315, scale: 1.0, color: "#047857" },
        { x: 95, y: 505, scale: 0.95, color: "#065f46" },
      ],
      hotspots: [
        { id: "l5-pipe-1", x: 245, y: 315, label: "Upstream Dye Outfall", kind: "pipe", radius: 26 },
        { id: "l5-pipe-2", x: 560, y: 310, label: "Tributary Solvent Pipe", kind: "pipe", radius: 26 },
        { id: "l5-pipe-3", x: 745, y: 415, label: "Riverside Sludge Drain", kind: "slick", radius: 26 },
      ],
      hazards: [
        { x: 350, y: 455, vx: 80, vy: 0, minX: 240, maxX: 440, minY: 430, maxY: 485, radius: 18, label: "Toxic Eddy" },
        { x: 640, y: 335, vx: 0, vy: 60, minX: 600, maxX: 680, minY: 295, maxY: 385, radius: 18, label: "Chemical Foam" },
      ],
      trails: [
        { id: "l5-water-1", type: "water", label: "Dye Current Trail", points: [[195, 255], [245, 315], [325, 345], [440, 380]] },
        { id: "l5-water-2", type: "water", label: "Tributary Solvent Flow", points: [[510, 255], [560, 310], [565, 395]] },
        { id: "l5-water-3", type: "water", label: "Downstream Sludge Current", points: [[785, 265], [745, 415], [740, 495]] },
      ],
    },
    6: {
      skyTop: "#312e81",
      skyBottom: "#fda4af",
      hillColor: "#1e1b4b",
      groundTop: "#14532d",
      groundBottom: "#0f172a",
      rivers: [
        { points: [[470, 245], [495, 390], [455, 540]], width: 74, color: "#0f766e", shimmer: "#5eead4", flowSpeed: 38 },
      ],
      contaminatedRegions: [
        { x: 485, y: 405, rx: 52, ry: 26, color: "rgba(168, 85, 247, 0.4)", label: "Apex Chemical Plume" },
        { x: 280, y: 455, rx: 42, ry: 22, color: "rgba(234, 179, 8, 0.36)", label: "Acidic Leachate" },
      ],
      hazards: [
        { x: 340, y: 300, vx: 80, vy: 0, minX: 250, maxX: 425, minY: 285, maxY: 330, radius: 19, label: "Toxic Vapor" },
        { x: 650, y: 445, vx: 0, vy: 65, minX: 610, maxX: 690, minY: 390, maxY: 495, radius: 19, label: "Chlorine Cloud" },
      ],
      roads: [
        { points: [[0, 355], [960, 355]], width: 52, color: "#1e293b", stripeColor: "#f59e0b" },
        { points: [[740, 270], [740, 540]], width: 42, color: "#1e293b", stripeColor: "#f59e0b" },
      ],
      factories: [
        { x: 105, y: 170, w: 155, h: 84, color: "#475569", roofColor: "#0f172a", stacks: 2, label: "Apex Sector A" },
        { x: 390, y: 168, w: 180, h: 86, color: "#334155", roofColor: "#020617", stacks: 3, label: "Apex Core" },
        { x: 690, y: 168, w: 165, h: 86, color: "#475569", roofColor: "#0f172a", stacks: 2, label: "Apex Sector B" },
      ],
      vehicles: [
        { x: 160, y: 344, vx: 80, vy: 0, color: "#f59e0b", label: "Hazmat" },
        { x: 740, y: 480, vx: 0, vy: -55, color: "#ef4444", label: "Tanker" },
      ],
      trees: [
        { x: 65, y: 310, scale: 1.0, color: "#047857" },
        { x: 115, y: 485, scale: 1.1, color: "#065f46" },
        { x: 265, y: 470, scale: 0.95, color: "#059669" },
        { x: 325, y: 300, scale: 0.9, color: "#047857" },
        { x: 895, y: 475, scale: 0.9, color: "#047857" },
      ],
      hotspots: [
        { id: "l6-pipe", x: 465, y: 320, label: "Master Chemical Outfall", kind: "pipe", radius: 26 },
        { id: "l6-barrels", x: 185, y: 445, label: "Concealed Forest Waste", kind: "barrel", radius: 26, hiddenUntilScanned: true },
        { id: "l6-vent", x: 775, y: 415, label: "Toxic Scrubber Bypass", kind: "vent", radius: 26 },
        { id: "l6-slick", x: 585, y: 470, label: "Harmless Foam Eddy", kind: "slick", radius: 26 },
        { id: "l6-decoy-air", x: 330, y: 325, label: "Cooling Steam Stack", kind: "vent", radius: 26 },
      ],
      trails: [
        { id: "l6-water", type: "water", label: "Canal Chemical Discharge", points: [[465, 255], [465, 320], [490, 395], [465, 500]] },
        { id: "l6-land", type: "land", label: "Forest Buried Drum Trail", points: [[180, 260], [180, 355], [185, 445]] },
        { id: "l6-air", type: "air", label: "Toxic Vapor Cloud", points: [[775, 255], [775, 345], [775, 415]] },
        { id: "l6-mislead", type: "water", label: "Surface Foam Drift", points: [[490, 395], [540, 435], [585, 470]] },
      ],
    },
  };

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { unlockedLevel: 1, completedLevels: [], bestStars: {}, bestScores: {} };
      const parsed = JSON.parse(raw);
      const unlocked = Math.min(Math.max(Number(parsed.unlockedLevel) || 1, 1), LEVELS.length);
      const completed = Array.isArray(parsed.completedLevels)
        ? parsed.completedLevels.filter((id) => Number.isInteger(id) && id >= 1 && id <= unlocked)
        : [];
      return {
        unlockedLevel: unlocked,
        completedLevels: completed,
        bestStars: parsed.bestStars && typeof parsed.bestStars === "object" ? parsed.bestStars : {},
        bestScores: parsed.bestScores && typeof parsed.bestScores === "object" ? parsed.bestScores : {},
      };
    } catch {
      return { unlockedLevel: 1, completedLevels: [], bestStars: {}, bestScores: {} };
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ unlockedLevel, completedLevels, bestStars, bestScores })
      );
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  const progress = loadProgress();
  let unlockedLevel = progress.unlockedLevel;
  let completedLevels = progress.completedLevels;
  let bestStars = progress.bestStars;
  let bestScores = progress.bestScores;

  let currentScreen = "menu";
  let currentLevel = 1;
  let pendingLevel = 1;
  let lastTime = 0;
  let elapsed = 0;

  const clouds = [
    { x: 110, y: 82, scale: 1.0, speed: 10 },
    { x: 420, y: 58, scale: 0.85, speed: 7 },
    { x: 740, y: 98, scale: 1.15, speed: 12 },
  ];

  const particles = Array.from({ length: 18 }, (_, i) => ({
    x: (i * 57) % LOGICAL_WIDTH,
    y: 140 + ((i * 43) % 340),
    radius: 2 + (i % 3),
    speedX: 14 + (i % 5) * 4,
    bobOffset: i * 0.7,
    alpha: 0.25 + (i % 4) * 0.1,
  }));

  function getLevelLabel(levelId) {
    const level = LEVELS.find((item) => item.id === levelId);
    const padded = String(levelId).padStart(2, "0");
    return level ? `Level ${padded}: ${level.name}` : `Level ${padded}`;
  }

  function renderLevelCards() {
    levelGridEl.innerHTML = "";

    for (const level of LEVELS) {
      const isLocked = level.id > unlockedLevel;
      const isCompleted = completedLevels.includes(level.id);

      const card = document.createElement("button");
      card.type = "button";
      card.className = `level-card${isLocked ? " locked" : ""}`;
      card.disabled = isLocked;
      card.dataset.level = String(level.id);

      const padded = String(level.id).padStart(2, "0");
      const diffClass = `difficulty-${level.difficulty.toLowerCase()}`;
      const bestScore = bestScores[level.id] || 0;
      const statusText = isLocked
        ? "Locked"
        : isCompleted
          ? (bestScore > 0 ? `Replay • ${bestScore} pts` : "Completed (Replay)")
          : "Available";
      const earnedStars = bestStars[level.id] || 0;
      const starString = earnedStars > 0
        ? "★".repeat(earnedStars) + "☆".repeat(3 - earnedStars)
        : "";

      card.innerHTML = `
        <div class="level-card-header">
          <span class="level-tag">Level ${padded}</span>
          <span class="difficulty-badge ${diffClass}">${level.difficulty}</span>
        </div>
        <strong>${level.name}</strong>
        <span class="level-desc">${level.description}</span>
        <div class="level-card-footer">
          <span class="level-status">${statusText}</span>
          ${starString ? `<span class="level-stars" aria-label="${earnedStars} out of 3 stars">${starString}</span>` : ""}
        </div>
      `;

      if (!isLocked) {
        card.addEventListener("click", () => openStory(level.id));
      }

      levelGridEl.appendChild(card);
    }
  }

  function setScreen(screen) {
    currentScreen = screen;
    if (screen !== "playing") {
      keysPressed.clear();
      closeInvestigationModal();
      isPaused = false;
      pauseScreenEl.classList.add("hidden");
      closeRestartConfirm();
      clearPendingCompletion();
    }
    if (screen === "levels") {
      renderLevelCards();
    }
    mainMenuEl.classList.toggle("hidden", screen !== "menu");
    storyEl.classList.toggle("hidden", screen !== "story");
    instructionsEl.classList.toggle("hidden", screen !== "instructions");
    levelsEl.classList.toggle("hidden", screen !== "levels");
    hudEl.classList.toggle("hidden", screen !== "playing");
    completeScreenEl.classList.toggle("hidden", screen !== "complete");
    gameOverScreenEl.classList.toggle("hidden", screen !== "gameover");
  }

  let levelCompleteTimeoutId = null;

  function clearPendingCompletion() {
    if (levelCompleteTimeoutId !== null) {
      clearTimeout(levelCompleteTimeoutId);
      levelCompleteTimeoutId = null;
    }
  }

  function openRestartConfirm() {
    if (currentScreen !== "playing") return;
    if (!isPaused) {
      isPaused = true;
      keysPressed.clear();
      closeInvestigationModal();
      pauseScreenEl.classList.remove("hidden");
      btnHudPause.textContent = "Resume (P)";
    }
    pauseActionsEl.classList.add("hidden");
    restartConfirmBoxEl.classList.remove("hidden");
  }

  function closeRestartConfirm() {
    restartConfirmBoxEl.classList.add("hidden");
    pauseActionsEl.classList.remove("hidden");
  }

  function restartCurrentLevel() {
    clearPendingCompletion();
    closeRestartConfirm();
    startGame(currentLevel);
  }

  function togglePause() {
    if (currentScreen !== "playing" || isInvestigating) return;
    isPaused = !isPaused;
    if (isPaused) {
      keysPressed.clear();
    } else {
      closeRestartConfirm();
    }
    pauseScreenEl.classList.toggle("hidden", !isPaused);
    btnHudPause.textContent = isPaused ? "Resume (P)" : "Pause (P)";
  }

  function triggerGameOver(reason) {
    keysPressed.clear();
    closeInvestigationModal();
    isPaused = false;
    pauseScreenEl.classList.add("hidden");

    if (reason === "timeout") {
      gameOverKickerEl.textContent = "TIME EXPIRED";
      gameOverTitleEl.textContent = "Out of Time!";
      gameOverSummaryEl.textContent = "Time ran out before all pollution sources were identified. Try again!";
    } else {
      gameOverKickerEl.textContent = "HAZARD ALERT";
      gameOverTitleEl.textContent = "Safety Compromised!";
      gameOverSummaryEl.textContent = "Toxic exposure reached critical levels. Watch out for contaminated zones and moving hazards.";
    }

    const revealedCount = activeClues.filter((c) => c.revealed).length;
    const { solvedCount, totalCount } = checkLevelCompletion();
    const totalSecs = Math.max(0, Math.ceil(levelTimer));
    const timeStr = `${String(Math.floor(totalSecs / 60)).padStart(2, "0")}:${String(totalSecs % 60).padStart(2, "0")}`;

    gameOverResultsBoxEl.innerHTML = `
      <div class="score-row"><span>Clues Discovered</span><span>${revealedCount} / ${activeClues.length}</span></div>
      <div class="score-row"><span>Sources Identified</span><span>${solvedCount} / ${totalCount}</span></div>
      <div class="score-row"><span>Time Remaining</span><span>${timeStr}</span></div>
      <div class="score-row score-row-total"><span>Score Earned</span><span>${score} pts</span></div>
    `;

    setScreen("gameover");
  }

  function openStory(level) {
    const id = Number(level);
    if (!Number.isInteger(id) || id < 1 || id > unlockedLevel || id > LEVELS.length) return;
    pendingLevel = id;
    setScreen("story");
  }

  function startGame(level) {
    const id = Number(level);
    if (!Number.isInteger(id) || id < 1 || id > unlockedLevel || id > LEVELS.length) return;
    currentLevel = id;
    hudLevelLabel.textContent = getLevelLabel(id);
    resetPlayer();
    resetScannerAndClues(id);
    setScreen("playing");
  }

  function checkLevelCompletion() {
    const requiredClues = activeClues.filter((c) => !c.isMisleading);
    const solvedCount = requiredClues.filter((c) => c.sourceIdentified).length;
    return {
      solvedCount,
      totalCount: requiredClues.length,
      isComplete: requiredClues.length > 0 && solvedCount === requiredClues.length,
    };
  }

  function showLevelCompleteScreen(levelId) {
    if (!completedLevels.includes(levelId)) {
      completedLevels.push(levelId);
    }
    const newlyUnlocked = levelId >= unlockedLevel && unlockedLevel < LEVELS.length;
    if (newlyUnlocked) {
      unlockedLevel = levelId + 1;
    }

    const baseScore = score;
    const safetyBonus = Math.round(player.health * 2);
    const timeBonus = Math.round(levelTimer * 2);
    const finalScore = baseScore + safetyBonus + timeBonus;

    let stars = 1;
    if (player.health >= 80 && wrongGuesses === 0) {
      stars = 3;
    } else if (player.health >= 45 && wrongGuesses <= 1) {
      stars = 2;
    }

    bestStars[levelId] = Math.max(bestStars[levelId] || 0, stars);
    bestScores[levelId] = Math.max(bestScores[levelId] || 0, finalScore);
    saveProgress();

    const levelObj = LEVELS.find((l) => l.id === levelId);
    const nextLevelObj = LEVELS.find((l) => l.id === levelId + 1);
    const padded = String(levelId).padStart(2, "0");

    const requiredTotal = activeClues.filter((c) => !c.isMisleading).length;
    const revealedTotal = activeClues.filter((c) => c.revealed).length;
    const isFinalLevel = levelId === LEVELS.length;

    completeCardEl.classList.toggle("final-victory-card", isFinalLevel);
    finalVictoryBannerEl.classList.toggle("hidden", !isFinalLevel);
    completeKickerEl.textContent = isFinalLevel ? "GRAND FINALE — GREENHAVEN SAVED" : "CASE CLOSED";
    completeTitleEl.textContent = isFinalLevel ? "Master Pollution Detective!" : `Level ${padded} Complete!`;

    completeStarsEl.innerHTML = "";
    for (let s = 1; s <= 3; s++) {
      const span = document.createElement("span");
      span.className = s <= stars ? "star-earned" : "star-empty";
      span.textContent = "★";
      completeStarsEl.appendChild(span);
    }

    const totalCampaignScore = Object.values(bestScores).reduce((sum, val) => sum + (Number(val) || 0), 0);
    const totalCampaignStars = Object.values(bestStars).reduce((sum, val) => sum + (Number(val) || 0), 0);

    completeScoreBoxEl.innerHTML = `
      <div class="score-row"><span>Clues Discovered</span><span>${revealedTotal} / ${activeClues.length}</span></div>
      <div class="score-row"><span>Sources Identified</span><span>${requiredTotal} / ${requiredTotal} (${wrongGuesses} wrong)</span></div>
      <div class="score-row"><span>Investigation Score</span><span>${baseScore} pts</span></div>
      <div class="score-row"><span>Safe Investigation Bonus (${Math.round(player.health)}% Safety)</span><span>+${safetyBonus} pts</span></div>
      <div class="score-row"><span>Time Bonus</span><span>+${timeBonus} pts</span></div>
      <div class="score-row score-row-total"><span>Final Score</span><span>${finalScore} pts</span></div>
      ${isFinalLevel ? `<div class="score-row"><span>Total Campaign Score (${totalCampaignStars}/18 ★)</span><span>${totalCampaignScore} pts</span></div>` : ""}
    `;
    if (levelId === 1) {
      completeSummaryEl.textContent = "You traced the Willow Creek runoff and identified the main pollution source: Old Mill Drain.";
    } else if (levelId === 2) {
      completeSummaryEl.textContent = "You saw through the misleading harbor signals and traced the main spill to Dock Depot Bilge.";
    } else if (levelId === 3) {
      completeSummaryEl.textContent = "You scanned the forest floor, uncovered all 3 hidden dumping sites, and traced every contaminated soil source.";
    } else if (levelId === 4) {
      completeSummaryEl.textContent = "You tracked shifting wind plumes across The Toxic City and pinpointed the factory and vehicle emitters.";
    } else if (levelId === 5) {
      completeSummaryEl.textContent = "You traced every contaminated river current upstream and shut down all 3 riverside discharge points.";
    } else if (levelId === 6) {
      completeSummaryEl.textContent = "Case Closed! You solved The Ultimate Pollution Mystery across Greenhaven's forest, river, and Apex Chemical Plant.";
    } else {
      completeSummaryEl.textContent = `All ${requiredTotal} true pollution sources in ${levelObj ? levelObj.name : "this zone"} have been identified.`;
    }

    if (nextLevelObj) {
      completeUnlockBadgeEl.textContent = `Unlocked: Level ${String(nextLevelObj.id).padStart(2, "0")} — ${nextLevelObj.name}`;
      btnCompleteNext.classList.remove("hidden");
    } else {
      completeUnlockBadgeEl.textContent = "All Investigations Complete — Greenhaven Restored!";
      btnCompleteNext.classList.add("hidden");
    }

    closeInvestigationModal();
    audioManager.playVictory();
    setScreen("complete");
  }

  document.getElementById("btn-start").addEventListener("click", () => openStory(1));
  document.getElementById("btn-story-continue").addEventListener("click", () => startGame(pendingLevel));
  document.getElementById("btn-story-back").addEventListener("click", () => setScreen("menu"));
  document.getElementById("btn-instructions").addEventListener("click", () => setScreen("instructions"));
  document.getElementById("btn-instructions-back").addEventListener("click", () => setScreen("menu"));
  document.getElementById("btn-levels").addEventListener("click", () => setScreen("levels"));
  document.getElementById("btn-levels-back").addEventListener("click", () => setScreen("menu"));
  document.getElementById("btn-hud-menu").addEventListener("click", () => setScreen("menu"));
  document.getElementById("btn-complete-menu").addEventListener("click", () => setScreen("menu"));
  document.getElementById("btn-complete-retry").addEventListener("click", () => startGame(currentLevel));
  document.getElementById("btn-complete-levels").addEventListener("click", () => setScreen("levels"));
  btnCompleteNext.addEventListener("click", () => {
    const nextId = Math.min(currentLevel + 1, LEVELS.length);
    startGame(nextId);
  });
  document.getElementById("btn-retry-menu").addEventListener("click", () => setScreen("menu"));
  document.getElementById("btn-retry-level").addEventListener("click", () => startGame(currentLevel));
  btnHudPause.addEventListener("click", togglePause);
  document.getElementById("btn-hud-restart").addEventListener("click", openRestartConfirm);
  document.getElementById("btn-pause-resume").addEventListener("click", togglePause);
  document.getElementById("btn-pause-restart").addEventListener("click", openRestartConfirm);
  document.getElementById("btn-restart-cancel").addEventListener("click", closeRestartConfirm);
  document.getElementById("btn-restart-confirm").addEventListener("click", restartCurrentLevel);
  document.getElementById("btn-pause-menu").addEventListener("click", () => setScreen("menu"));

  const ARENA_BOUNDS = {
    left: 48,
    right: LOGICAL_WIDTH - 48,
    top: 280,
    bottom: LOGICAL_HEIGHT - 32,
  };

  const keysPressed = new Set();
  const MOVEMENT_KEYS = new Set([
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "KeyW",
    "KeyA",
    "KeyS",
    "KeyD",
  ]);

  const player = {
    x: LOGICAL_WIDTH / 2,
    y: 410,
    radius: 20,
    hitboxRadius: 14,
    speed: 240,
    facing: 1,
    isMoving: false,
    walkCycle: 0,
    dustTimer: 0,
    dust: [],
    health: 100,
    maxHealth: 100,
    invulnTimer: 1.5,
    hitFlash: 0,
    inContaminatedZone: false,
  };

  function resetPlayer() {
    player.x = LOGICAL_WIDTH / 2;
    player.y = 410;
    player.facing = 1;
    player.isMoving = false;
    player.walkCycle = 0;
    player.dustTimer = 0;
    player.dust = [];
    player.health = player.maxHealth;
    player.invulnTimer = 1.5;
    player.hitFlash = 0;
    player.inContaminatedZone = false;
  }

  const scanner = {
    energy: 100,
    maxEnergy: 100,
    activationCost: 25,
    rechargeRate: 18,
    maxRadius: 155,
    duration: 0.75,
    active: false,
    timer: 0,
    originX: 0,
    originY: 0,
    currentRadius: 0,
    bannerText: "",
    bannerTimer: 0,
  };

  const CLUE_DETAILS = {
    "l1-pipe": {
      pollutionType: "Water Pollution",
      clueText: "Warm, frothy discharge with high organic solvent levels is flowing directly into Willow Creek.",
      sources: ["Old Mill Drain", "Park Fountain", "Rainwater Culvert"],
      correctSource: "Old Mill Drain",
    },
    "l2-slick": {
      pollutionType: "Misleading Signal (Water)",
      clueText: "A thin rainbow sheen near the pier — lab readings show harmless trace fuel from passing ferries, not the main industrial spill.",
      isMisleading: true,
    },
    "l2-barrels": {
      pollutionType: "Misleading Signal (Land)",
      clueText: "Hazard-striped cargo drums sit beside the road, but their seals are intact and only rainwater pooled on the lids.",
      isMisleading: true,
    },
    "l2-vent": {
      pollutionType: "Misleading Signal (Air)",
      clueText: "Thick white vapor is drifting over the pier, but sensor readings confirm it is clean boiler steam.",
      isMisleading: true,
    },
    "l2-pipe": {
      pollutionType: "Water Pollution (Main Source)",
      clueText: "Concentrated oily bilge discharge is bypassing the harbor filter and pouring out of the main outfall pipe.",
      sources: ["Dock Depot Bilge", "Pier Warehouse", "Harbor Ferry"],
      correctSource: "Dock Depot Bilge",
    },
    "l3-soil-1": {
      pollutionType: "Contaminated Soil",
      clueText: "Soil core samples show high concentrations of buried wood-preservative solvents seeping beneath the moss.",
      sources: ["Timber Shed Storage", "Forest Compost", "Pine Needle Layer"],
      correctSource: "Timber Shed Storage",
    },
    "l3-soil-2": {
      pollutionType: "Contaminated Soil",
      clueText: "Shallow-buried industrial drums are rusting through and staining the forest loam bright yellow-green.",
      sources: ["Illegal Midnight Dumper", "Ranger Campfire", "Natural Clay"],
      correctSource: "Illegal Midnight Dumper",
    },
    "l3-soil-3": {
      pollutionType: "Contaminated Soil",
      clueText: "Tree roots are absorbing heavy chemical leachate migrating along the buried forest drainage trench.",
      sources: ["Timber Shed Washbay", "Mountain Spring", "Fallen Leaves"],
      correctSource: "Timber Shed Washbay",
    },
    "l4-vent": {
      pollutionType: "Air Pollution",
      clueText: "Dense sulfur oxides and soot are pouring from a low-altitude exhaust duct and shifting with the city wind.",
      sources: ["City Power Plant", "City Bakery", "Subway Vent"],
      correctSource: "City Power Plant",
    },
    "l4-truck": {
      pollutionType: "Air Pollution",
      clueText: "Heavy particulate matter and nitrogen oxides are pooling around an idling freight yard.",
      sources: ["Metro Fleet Trucks", "Bicycle Couriers", "Electric Tram"],
      correctSource: "Metro Fleet Trucks",
    },
    "l4-pipe": {
      pollutionType: "Air Pollution",
      clueText: "Sweet chemical vapor is escaping an unsealed roof scrubber and riding the afternoon gusts.",
      sources: ["Polymer Works", "Botanical Greenhouse", "Water Tower"],
      correctSource: "Polymer Works",
    },
    "l5-pipe-1": {
      pollutionType: "Water Pollution",
      clueText: "Violet industrial dye is surging from a submerged bank pipe and coloring the main river current.",
      sources: ["Dye Works", "River Ferry", "Willow Orchard"],
      correctSource: "Dye Works",
    },
    "l5-pipe-2": {
      pollutionType: "Water Pollution",
      clueText: "Chlorinated solvent effluent is entering the northern tributary and mixing into the main channel.",
      sources: ["Solvent Plant", "Fish Hatchery", "Storm Culvert"],
      correctSource: "Solvent Plant",
    },
    "l5-pipe-3": {
      pollutionType: "Water Pollution",
      clueText: "Heavy hydrocarbon sludge is seeping from an unauthorized riverside drain into the lower bend.",
      sources: ["Refinery Annex", "Canoe Dock", "Gravel Quarry"],
      correctSource: "Refinery Annex",
    },
    "l6-pipe": {
      pollutionType: "Water Pollution (Main Source)",
      clueText: "High-pressure chemical effluent is surging into the central containment river.",
      sources: ["Apex Core Reactor", "City Water Main", "Canal Sluice"],
      correctSource: "Apex Core Reactor",
    },
    "l6-barrels": {
      pollutionType: "Land Pollution (Main Source)",
      clueText: "Concealed hazardous waste drums buried along the forest edge are leaking corrosive residue.",
      sources: ["Apex Sector A", "Ranger Outpost", "Solar Array"],
      correctSource: "Apex Sector A",
    },
    "l6-vent": {
      pollutionType: "Air Pollution (Main Source)",
      clueText: "An illegal scrubber bypass valve is releasing toxic chlorine vapor into the shifting wind.",
      sources: ["Apex Sector B", "Weather Balloon", "Radio Tower"],
      correctSource: "Apex Sector B",
    },
    "l6-slick": {
      pollutionType: "Misleading Signal (Water)",
      clueText: "Frothy surface foam pooled along the riverbank — tests show natural aeration, not chemical effluent.",
      isMisleading: true,
    },
    "l6-decoy-air": {
      pollutionType: "Misleading Signal (Air)",
      clueText: "Visible white vapor near the road — sensor readings confirm clean cooling-tower steam.",
      isMisleading: true,
    },
  };

  let activeClues = [];
  let activeTrails = [];
  let activeVehicles = [];
  let activeHazards = [];
  let followedTrail = null;
  let nearbyHotspot = null;
  let isInvestigating = false;
  let isPaused = false;
  let levelTimer = 90;
  let score = 0;
  let wrongGuesses = 0;
  let fxParticles = [];
  let floatingTexts = [];

  function addScore(delta) {
    score = Math.max(0, score + delta);
  }

  function spawnParticles(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 45 + Math.random() * 95;
      fxParticles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2.5 + Math.random() * 2.5,
        color,
        life: 0.55 + Math.random() * 0.25,
        maxLife: 0.75,
      });
    }
  }

  function spawnFloatingText(x, y, text, color = "#6ee7b7") {
    floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 1.0,
      maxLife: 1.0,
    });
  }

  function updateEffects(dt) {
    for (let i = fxParticles.length - 1; i >= 0; i--) {
      const p = fxParticles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) {
        fxParticles.splice(i, 1);
      }
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 28 * dt;
      ft.life -= dt;
      if (ft.life <= 0) {
        floatingTexts.splice(i, 1);
      }
    }
  }

  function drawEffects() {
    ctx.save();
    for (const p of fxParticles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = "800 13px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const ft of floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  const wind = {
    angle: 0,
    dx: 1,
    dy: 0,
    label: "E",
    timer: 0,
  };

  function getWindLabel(angle) {
    const dirs = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];
    const normalized = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const idx = Math.round(normalized / (Math.PI / 4)) % 8;
    return dirs[idx];
  }

  function updateWind(dt) {
    if (currentLevel === 4 || currentLevel === 6) {
      wind.timer += dt;
      // Smoothly shift wind direction over time
      wind.angle = Math.sin(wind.timer * 0.45) * 1.15 + Math.cos(wind.timer * 0.2) * 0.35;
    } else {
      wind.angle = -0.25;
    }
    wind.dx = Math.cos(wind.angle);
    wind.dy = Math.sin(wind.angle);
    wind.label = getWindLabel(wind.angle);
  }

  function getTrailPoints(trail) {
    if (trail.type !== "air" || (currentLevel !== 4 && currentLevel !== 6)) {
      return trail.points;
    }
    return trail.points.map((pt, idx) => {
      if (idx === 0) return pt;
      const factor = idx / (trail.points.length - 1);
      return [
        pt[0] + wind.dx * 34 * factor,
        pt[1] + wind.dy * 18 * factor,
      ];
    });
  }

  function updateVehicles(dt) {
    for (const v of activeVehicles) {
      v.x += v.vx * dt;
      v.y += v.vy * dt;

      if (v.vx > 0 && v.x > LOGICAL_WIDTH + 40) v.x = -40;
      if (v.vx < 0 && v.x < -40) v.x = LOGICAL_WIDTH + 40;
      if (v.vy > 0 && v.y > LOGICAL_HEIGHT + 40) v.y = 260;
      if (v.vy < 0 && v.y < 260) v.y = LOGICAL_HEIGHT + 40;
    }
  }

  function closeInvestigationModal() {
    isInvestigating = false;
    invModalEl.classList.add("hidden");
  }

  function openInvestigationModal(spot) {
    if (!spot) return;
    const clue = activeClues.find((c) => c.id === spot.id);
    const details = CLUE_DETAILS[spot.id] || {
      pollutionType: "Environmental Hazard",
      clueText: `Suspicious pollutant traces detected at ${spot.label}.`,
      sources: ["Industrial Source", "Natural Runoff", "Storm Drain"],
      correctSource: "Industrial Source",
    };

    if (clue) {
      clue.revealed = true;
      clue.investigated = true;
      if (!clue.discoveryScored) {
        clue.discoveryScored = true;
        addScore(50);
      }
    }

    isInvestigating = true;
    keysPressed.clear();
    invTypeBadgeEl.textContent = details.pollutionType;
    invTitleEl.textContent = spot.label;
    invClueTextEl.textContent = details.clueText;
    invFeedbackEl.classList.remove("error");

    if (clue && clue.sourceIdentified) {
      invFeedbackEl.textContent = `Confirmed Source: ${clue.identifiedSource}`;
    } else if (clue && clue.cleared) {
      invFeedbackEl.textContent = "False Lead ruled out — keep looking for the true source.";
    } else if (details.isMisleading) {
      invFeedbackEl.textContent = "This signal is a false alarm. Rule it out and check other clues.";
    } else {
      invFeedbackEl.textContent = "Select the suspicious source responsible for this pollution.";
    }

    invChoicesEl.innerHTML = "";
    if (details.isMisleading) {
      const ruleOutBtn = document.createElement("button");
      ruleOutBtn.type = "button";
      ruleOutBtn.className = `inv-choice-btn${clue && clue.cleared ? " correct" : ""}`;
      ruleOutBtn.textContent = clue && clue.cleared ? "False Lead Ruled Out" : "Rule Out False Lead";
      ruleOutBtn.addEventListener("click", () => {
        if (clue) {
          clue.cleared = true;
          if (!clue.clearedScored) {
            clue.clearedScored = true;
            addScore(75);
            audioManager.playClueDiscovery();
            spawnParticles(spot.x, spot.y, "#94a3b8", 12);
            spawnFloatingText(spot.x, spot.y - 20, "+75 pts", "#cbd5e1");
          }
        }
        ruleOutBtn.classList.add("correct");
        ruleOutBtn.textContent = "False Lead Ruled Out";
        invFeedbackEl.classList.remove("error");
        invFeedbackEl.textContent = "False Lead ruled out (+75 pts) — keep investigating!";
      });
      invChoicesEl.appendChild(ruleOutBtn);
    } else {
      for (const sourceName of details.sources) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "inv-choice-btn";
        btn.textContent = sourceName;

        if (clue && clue.sourceIdentified && sourceName === details.correctSource) {
          btn.classList.add("correct");
        }

        btn.addEventListener("click", () => {
          if (sourceName === details.correctSource) {
            btn.classList.add("correct");
            invFeedbackEl.classList.remove("error");
            if (clue) {
              if (!clue.sourceIdentified) {
                addScore(250);
                audioManager.playClueDiscovery();
                spawnParticles(spot.x, spot.y, "#fbbf24", 18);
                spawnFloatingText(spot.x, spot.y - 24, "+250 pts", "#fde68a");
              }
              clue.sourceIdentified = true;
              clue.identifiedSource = sourceName;
            }
            const { solvedCount, totalCount, isComplete } = checkLevelCompletion();
            if (isComplete) {
              invFeedbackEl.textContent = `Confirmed: ${sourceName} (+250 pts)! All true sources identified!`;
              scanner.bannerText = "Case Solved! True Pollution Source Identified!";
              scanner.bannerTimer = 3.0;
              const completedId = currentLevel;
              clearPendingCompletion();
              levelCompleteTimeoutId = setTimeout(() => {
                levelCompleteTimeoutId = null;
                if (currentScreen === "playing" && currentLevel === completedId) {
                  showLevelCompleteScreen(completedId);
                }
              }, 700);
            } else {
              invFeedbackEl.textContent = `Confirmed: ${sourceName} (+250 pts) — ${solvedCount}/${totalCount} sources identified.`;
            }
          } else {
            if (!btn.classList.contains("wrong")) {
              wrongGuesses += 1;
              addScore(-50);
              audioManager.playWarning();
              spawnFloatingText(spot.x, spot.y - 24, "-50 pts", "#fca5a5");
            }
            btn.classList.add("wrong");
            invFeedbackEl.classList.add("error");
            invFeedbackEl.textContent = "Incorrect source (-50 pts) — re-read the clue analysis and nearby trail.";
          }
        });

        invChoicesEl.appendChild(btn);
      }
    }

    invModalEl.classList.remove("hidden");
  }

  btnInvClose.addEventListener("click", closeInvestigationModal);

  function resetScannerAndClues(levelId) {
    scanner.energy = scanner.maxEnergy;
    scanner.active = false;
    scanner.timer = 0;
    scanner.currentRadius = 0;
    scanner.bannerText = "";
    scanner.bannerTimer = 0;

    const map = LEVEL_MAPS[levelId] || LEVEL_MAPS[1];
    activeClues = map.hotspots.map((spot) => {
      const details = CLUE_DETAILS[spot.id];
      return {
        id: spot.id,
        x: spot.x,
        y: spot.y,
        clueName: spot.label,
        isMisleading: Boolean(details && details.isMisleading),
        revealed: false,
        investigated: false,
        cleared: false,
        sourceIdentified: false,
        identifiedSource: null,
        revealFlash: 0,
      };
    });

    activeTrails = (map.trails || []).map((trail) => ({
      ...trail,
      followed: false,
      activeFollow: false,
    }));
    activeVehicles = (map.vehicles || []).map((v) => ({ ...v }));
    activeHazards = (map.hazards || []).map((h) => ({ ...h }));
    const levelMeta = LEVELS.find((l) => l.id === levelId);
    levelTimer = levelMeta ? levelMeta.timeLimit : 120;
    score = 0;
    wrongGuesses = 0;
    fxParticles = [];
    floatingTexts = [];
    isPaused = false;
    pauseScreenEl.classList.add("hidden");
    btnHudPause.textContent = "Pause (P)";

    followedTrail = null;
    nearbyHotspot = null;
    wind.timer = 0;
    closeInvestigationModal();
  }

  function pointToSegmentDistance(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function updateTrails() {
    followedTrail = null;
    for (const trail of activeTrails) {
      const pts = getTrailPoints(trail);
      let minDist = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[i + 1];
        const dist = pointToSegmentDistance(player.x, player.y, x1, y1, x2, y2);
        if (dist < minDist) minDist = dist;
      }
      trail.activeFollow = minDist <= 30;
      if (trail.activeFollow) {
        trail.followed = true;
        followedTrail = trail;
      }
    }
  }

  function activateScanner() {
    if (scanner.active) return;

    if (scanner.energy < scanner.activationCost) {
      scanner.bannerText = "Low Scanner Energy — Recharging...";
      scanner.bannerTimer = 1.4;
      audioManager.playWarning();
      return;
    }

    scanner.energy -= scanner.activationCost;
    scanner.active = true;
    scanner.timer = 0;
    scanner.originX = player.x;
    scanner.originY = player.y;
    scanner.currentRadius = 20;
    audioManager.playScan();
  }

  window.addEventListener("keydown", (event) => {
    audioManager.unlockAndStart();
    if (isInvestigating) {
      if (event.key === "Escape" || (event.code === "KeyE" && !event.repeat)) {
        event.preventDefault();
        closeInvestigationModal();
      }
      return;
    }
    if (event.key === "Escape" && currentScreen !== "menu") {
      setScreen("menu");
      return;
    }
    if (currentScreen === "playing" && event.code === "KeyP" && !event.repeat) {
      event.preventDefault();
      togglePause();
      return;
    }
    if (isPaused) {
      return;
    }
    if (currentScreen === "playing" && event.code === "KeyE") {
      event.preventDefault();
      if (!event.repeat) {
        if (nearbyHotspot) {
          openInvestigationModal(nearbyHotspot);
        } else {
          scanner.bannerText = "Move closer to a suspicious location to investigate.";
          scanner.bannerTimer = 1.4;
        }
      }
      return;
    }
    if (currentScreen === "playing" && event.code === "Space") {
      event.preventDefault();
      if (!event.repeat) {
        activateScanner();
      }
      return;
    }
    if (currentScreen === "playing" && MOVEMENT_KEYS.has(event.code)) {
      event.preventDefault();
      keysPressed.add(event.code);
    }
  });

  window.addEventListener("keyup", (event) => {
    keysPressed.delete(event.code);
  });

  window.addEventListener("blur", () => {
    keysPressed.clear();
  });

  const MAX_DELTA = 0.05;
  let canvasScaleX = 1;
  let canvasScaleY = 1;

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const displayWidth = canvas.clientWidth || LOGICAL_WIDTH;
    const displayHeight = canvas.clientHeight || LOGICAL_HEIGHT;
    const targetWidth = Math.round(displayWidth * dpr);
    const targetHeight = Math.round(displayHeight * dpr);

    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
    }

    canvasScaleX = canvas.width / LOGICAL_WIDTH;
    canvasScaleY = canvas.height / LOGICAL_HEIGHT;
    ctx.setTransform(canvasScaleX, 0, 0, canvasScaleY, 0, 0);
  }

  function screenToLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const normX = (clientX - rect.left) / (rect.width || 1);
    const normY = (clientY - rect.top) / (rect.height || 1);
    return {
      x: normX * LOGICAL_WIDTH,
      y: normY * LOGICAL_HEIGHT,
    };
  }

  function updatePlayer(dt) {
    let moveX = 0;
    let moveY = 0;

    if (keysPressed.has("ArrowLeft") || keysPressed.has("KeyA")) moveX -= 1;
    if (keysPressed.has("ArrowRight") || keysPressed.has("KeyD")) moveX += 1;
    if (keysPressed.has("ArrowUp") || keysPressed.has("KeyW")) moveY -= 1;
    if (keysPressed.has("ArrowDown") || keysPressed.has("KeyS")) moveY += 1;

    player.isMoving = moveX !== 0 || moveY !== 0;

    if (player.isMoving) {
      if (moveX !== 0 && moveY !== 0) {
        const invSqrt2 = 1 / Math.SQRT2;
        moveX *= invSqrt2;
        moveY *= invSqrt2;
      }

      if (moveX < 0) player.facing = -1;
      else if (moveX > 0) player.facing = 1;

      player.x += moveX * player.speed * dt;
      player.y += moveY * player.speed * dt;

      // Keep detective strictly inside the playable arena
      player.x = Math.max(ARENA_BOUNDS.left, Math.min(ARENA_BOUNDS.right, player.x));
      player.y = Math.max(ARENA_BOUNDS.top, Math.min(ARENA_BOUNDS.bottom, player.y));

      player.walkCycle += dt * 12;
      player.dustTimer += dt;
      if (player.dustTimer >= 0.12) {
        player.dustTimer = 0;
        player.dust.push({
          x: player.x - moveX * 10,
          y: player.y + 18,
          radius: 4,
          life: 0.35,
          maxLife: 0.35,
        });
      }
    } else {
      player.walkCycle = 0;
    }

    for (let i = player.dust.length - 1; i >= 0; i--) {
      const puff = player.dust[i];
      puff.life -= dt;
      puff.radius += dt * 10;
      if (puff.life <= 0) {
        player.dust.splice(i, 1);
      }
    }
  }

  function updateScanner(dt) {
    if (!scanner.active) {
      scanner.energy = Math.min(scanner.maxEnergy, scanner.energy + scanner.rechargeRate * dt);
    } else {
      scanner.timer += dt;
      const progress = Math.min(scanner.timer / scanner.duration, 1);
      scanner.currentRadius = 20 + progress * (scanner.maxRadius - 20);

      for (const clue of activeClues) {
        if (!clue.revealed) {
          const dist = Math.hypot(clue.x - scanner.originX, clue.y - scanner.originY);
          if (dist <= scanner.currentRadius) {
            clue.revealed = true;
            clue.revealFlash = 1;
            if (!clue.discoveryScored) {
              clue.discoveryScored = true;
              addScore(100);
              audioManager.playClueDiscovery();
              spawnParticles(clue.x, clue.y, "#34d399", 16);
              spawnFloatingText(clue.x, clue.y - 20, "+100 pts", "#6ee7b7");
            }
            scanner.bannerText = `Clue Revealed: ${clue.clueName} (+100 pts)`;
            scanner.bannerTimer = 2.2;
          }
        }
      }

      if (progress >= 1) {
        scanner.active = false;
      }
    }

    for (const clue of activeClues) {
      if (clue.revealFlash > 0) {
        clue.revealFlash = Math.max(0, clue.revealFlash - dt * 1.5);
      }
    }

    if (scanner.bannerTimer > 0) {
      scanner.bannerTimer = Math.max(0, scanner.bannerTimer - dt);
    }
  }

  function updateNearbyHotspot() {
    const map = LEVEL_MAPS[currentLevel] || LEVEL_MAPS[1];
    let closest = null;
    let closestDist = Infinity;

    for (const spot of map.hotspots) {
      const clue = activeClues.find((c) => c.id === spot.id);
      if (spot.hiddenUntilScanned && (!clue || !clue.revealed)) {
        continue;
      }
      const dist = Math.hypot(player.x - spot.x, player.y - spot.y);
      if (dist <= spot.radius + 32 && dist < closestDist) {
        closest = spot;
        closestDist = dist;
      }
    }

    nearbyHotspot = closest;
  }

  function updateHazardsAndCollisions(dt) {
    if (player.invulnTimer > 0) {
      player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    }
    if (player.hitFlash > 0) {
      player.hitFlash = Math.max(0, player.hitFlash - dt);
    }

    // Move environmental hazards along predictable patrol bounds
    for (const h of activeHazards) {
      h.x += h.vx * dt;
      h.y += h.vy * dt;

      if (h.x <= h.minX) {
        h.x = h.minX;
        h.vx = Math.abs(h.vx);
      } else if (h.x >= h.maxX) {
        h.x = h.maxX;
        h.vx = -Math.abs(h.vx);
      }

      if (h.y <= h.minY) {
        h.y = h.minY;
        h.vy = Math.abs(h.vy);
      } else if (h.y >= h.maxY) {
        h.y = h.maxY;
        h.vy = -Math.abs(h.vy);
      }
    }

    if (isInvestigating) {
      player.inContaminatedZone = false;
      return;
    }

    // Check contaminated zones (elliptical collision)
    const map = LEVEL_MAPS[currentLevel] || LEVEL_MAPS[1];
    const zones = map.contaminatedRegions || [];
    let insideZone = false;
    for (const z of zones) {
      const nx = (player.x - z.x) / (z.rx + player.hitboxRadius * 0.35);
      const ny = (player.y - z.y) / (z.ry + player.hitboxRadius * 0.35);
      if (nx * nx + ny * ny <= 1) {
        insideZone = true;
        break;
      }
    }
    player.inContaminatedZone = insideZone;

    if (insideZone && player.invulnTimer <= 0) {
      player.health = Math.max(0, player.health - 14 * dt);
      audioManager.playWarning();
    }

    // Check moving hazards & vehicles (burst damage + grace invulnerability + gentle knockback)
    const triggerHit = (sourceX, sourceY, damage) => {
      if (player.invulnTimer > 0) return;
      player.health = Math.max(0, player.health - damage);
      player.invulnTimer = 1.25;
      player.hitFlash = 0.45;
      audioManager.playWarning();
      spawnParticles(player.x, player.y, "#f87171", 12);
      spawnFloatingText(player.x, player.y - 28, `-${damage}% Safety`, "#fca5a5");

      const dx = player.x - sourceX;
      const dy = player.y - sourceY;
      const len = Math.hypot(dx, dy) || 1;
      player.x = Math.max(ARENA_BOUNDS.left, Math.min(ARENA_BOUNDS.right, player.x + (dx / len) * 24));
      player.y = Math.max(ARENA_BOUNDS.top, Math.min(ARENA_BOUNDS.bottom, player.y + (dy / len) * 24));
    };

    for (const h of activeHazards) {
      const dist = Math.hypot(player.x - h.x, player.y - h.y);
      if (dist <= player.hitboxRadius + h.radius * 0.8) {
        triggerHit(h.x, h.y, 18);
      }
    }

    for (const v of activeVehicles) {
      const closestX = Math.max(v.x - 15, Math.min(player.x, v.x + 15));
      const closestY = Math.max(v.y - 8, Math.min(player.y, v.y + 8));
      const dist = Math.hypot(player.x - closestX, player.y - closestY);
      if (dist <= player.hitboxRadius) {
        triggerHit(v.x, v.y, 20);
      }
    }

    if (player.health <= 0) {
      triggerGameOver("safety");
    }
  }

  function update(dt) {
    elapsed += dt;
    audioManager.update(dt);
    updateEffects(dt);

    for (const cloud of clouds) {
      cloud.x += cloud.speed * dt;
      if (cloud.x - 90 > LOGICAL_WIDTH) {
        cloud.x = -90;
      }
    }

    for (const p of particles) {
      p.x += p.speedX * dt;
      if (p.x > LOGICAL_WIDTH + 10) {
        p.x = -10;
      }
    }

    if (currentScreen === "playing" && !isPaused) {
      updateWind(dt);
      updateVehicles(dt);
      if (!isInvestigating) {
        updatePlayer(dt);
        levelTimer = Math.max(0, levelTimer - dt);
        if (levelTimer <= 0) {
          triggerGameOver("timeout");
          return;
        }
      }
      updateScanner(dt);
      updateTrails();
      updateNearbyHotspot();
      updateHazardsAndCollisions(dt);
    }
  }

  function drawCloud(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.arc(24, -6, 26, 0, Math.PI * 2);
    ctx.arc(52, 0, 20, 0, Math.PI * 2);
    ctx.arc(26, 8, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTree(x, y, scale, foliageColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Trunk
    ctx.fillStyle = "#5c4033";
    ctx.fillRect(-5, -24, 10, 26);

    // Layered canopy
    ctx.fillStyle = foliageColor;
    ctx.beginPath();
    ctx.arc(0, -38, 22, 0, Math.PI * 2);
    ctx.arc(-14, -26, 16, 0, Math.PI * 2);
    ctx.arc(14, -26, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawEnvironmentalBackground() {
    // Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT * 0.68);
    skyGrad.addColorStop(0, "#0ea5e9");
    skyGrad.addColorStop(0.55, "#7dd3fc");
    skyGrad.addColorStop(1, "#e0f2fe");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Sun & soft glow
    const sunX = 790;
    const sunY = 96;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 120);
    sunGlow.addColorStop(0, "rgba(254, 240, 138, 0.95)");
    sunGlow.addColorStop(0.35, "rgba(253, 224, 71, 0.35)");
    sunGlow.addColorStop(1, "rgba(253, 224, 71, 0)");
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 120, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
    ctx.fill();

    // Clouds
    for (const cloud of clouds) {
      drawCloud(cloud.x, cloud.y, cloud.scale);
    }

    // Distant mountains
    ctx.fillStyle = "#64748b";
    ctx.beginPath();
    ctx.moveTo(0, 340);
    ctx.lineTo(130, 225);
    ctx.lineTo(270, 315);
    ctx.lineTo(430, 200);
    ctx.lineTo(590, 320);
    ctx.lineTo(750, 215);
    ctx.lineTo(960, 330);
    ctx.lineTo(960, LOGICAL_HEIGHT);
    ctx.lineTo(0, LOGICAL_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Mid-ground rolling hills
    ctx.fillStyle = "#0f766e";
    ctx.beginPath();
    ctx.moveTo(0, 345);
    ctx.quadraticCurveTo(220, 275, 450, 335);
    ctx.quadraticCurveTo(700, 395, 960, 315);
    ctx.lineTo(960, LOGICAL_HEIGHT);
    ctx.lineTo(0, LOGICAL_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Foreground meadow
    const meadowGrad = ctx.createLinearGradient(0, 330, 0, LOGICAL_HEIGHT);
    meadowGrad.addColorStop(0, "#10b981");
    meadowGrad.addColorStop(1, "#065f46");
    ctx.fillStyle = meadowGrad;
    ctx.beginPath();
    ctx.moveTo(0, 385);
    ctx.quadraticCurveTo(260, 340, 520, 388);
    ctx.quadraticCurveTo(760, 430, 960, 370);
    ctx.lineTo(960, LOGICAL_HEIGHT);
    ctx.lineTo(0, LOGICAL_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Winding river
    const riverGrad = ctx.createLinearGradient(340, 360, 580, LOGICAL_HEIGHT);
    riverGrad.addColorStop(0, "#38bdf8");
    riverGrad.addColorStop(1, "#0284c7");
    ctx.fillStyle = riverGrad;
    ctx.beginPath();
    ctx.moveTo(410, 368);
    ctx.bezierCurveTo(360, 420, 540, 460, 420, LOGICAL_HEIGHT);
    ctx.lineTo(575, LOGICAL_HEIGHT);
    ctx.bezierCurveTo(670, 455, 465, 415, 470, 374);
    ctx.closePath();
    ctx.fill();

    // Subtle river shimmer
    ctx.strokeStyle = "rgba(224, 242, 254, 0.55)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const shimmerY = 405 + i * 32;
      const offset = Math.sin(elapsed * 2 + i) * 8;
      ctx.beginPath();
      ctx.moveTo(445 + i * 12 + offset, shimmerY);
      ctx.lineTo(485 + i * 12 + offset, shimmerY);
      ctx.stroke();
    }

    // Trees
    drawTree(95, 392, 1.05, "#047857");
    drawTree(165, 376, 0.85, "#059669");
    drawTree(240, 405, 1.15, "#065f46");
    drawTree(740, 396, 1.1, "#047857");
    drawTree(825, 382, 0.9, "#059669");
    drawTree(895, 408, 1.2, "#065f46");

    // Drifting ambient particles
    for (const p of particles) {
      const bobY = p.y + Math.sin(elapsed * 1.6 + p.bobOffset) * 6;
      ctx.fillStyle = `rgba(236, 253, 245, ${p.alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, bobY, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPathStroke(points, width, color) {
    if (!points || points.length < 2) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i][0], points[i][1]);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawRoad(road) {
    drawPathStroke(road.points, road.width + 6, "rgba(15, 23, 42, 0.35)");
    drawPathStroke(road.points, road.width, road.color);

    ctx.save();
    ctx.strokeStyle = road.stripeColor;
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 14]);
    ctx.beginPath();
    ctx.moveTo(road.points[0][0], road.points[0][1]);
    for (let i = 1; i < road.points.length; i++) {
      ctx.lineTo(road.points[i][0], road.points[i][1]);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawRiver(river) {
    drawPathStroke(river.points, river.width + 8, "rgba(6, 78, 59, 0.35)");
    drawPathStroke(river.points, river.width, river.color);

    const flowSpeed = river.flowSpeed || 28;
    ctx.save();
    ctx.strokeStyle = river.shimmer;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 22]);
    ctx.lineDashOffset = -elapsed * flowSpeed;
    ctx.beginPath();
    ctx.moveTo(river.points[0][0], river.points[0][1]);
    for (let i = 1; i < river.points.length; i++) {
      ctx.lineTo(river.points[i][0], river.points[i][1]);
    }
    ctx.stroke();

    // Flowing water current particles moving downstream
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(224, 242, 254, 0.55)";
    for (let i = 0; i < river.points.length - 1; i++) {
      const [x1, y1] = river.points[i];
      const [x2, y2] = river.points[i + 1];
      for (let k = 0; k < 2; k++) {
        const t = ((elapsed * (flowSpeed / 85) + i * 0.33 + k * 0.5) % 1);
        const px = x1 + (x2 - x1) * t;
        const py = y1 + (y2 - y1) * t;
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawContaminatedRegions(regions) {
    if (!regions || regions.length === 0) return;

    const pulse = 1 + 0.06 * Math.sin(elapsed * 2.4);
    for (const region of regions) {
      ctx.save();
      ctx.translate(region.x, region.y);
      ctx.fillStyle = region.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, region.rx * pulse, region.ry * pulse, 0.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(254, 240, 138, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.stroke();

      if (region.label) {
        ctx.fillStyle = "rgba(248, 250, 252, 0.85)";
        ctx.font = "600 10px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(region.label, 0, 0);
      }
      ctx.restore();
    }
  }

  function drawFactory(factory) {
    const { x, y, w, h, color, roofColor, stacks, label } = factory;
    ctx.save();

    // Smokestacks + animated smoke plumes
    for (let i = 0; i < stacks; i++) {
      const sx = x + 18 + i * 26;
      const sy = y - 28;
      ctx.fillStyle = "#334155";
      ctx.fillRect(sx, sy, 12, 30);

      for (let p = 0; p < 3; p++) {
        const drift = ((elapsed * 18 + p * 16 + i * 9) % 42);
        const puffX = sx + 6 + drift * 0.65 * wind.dx;
        const puffY = sy - 6 - drift * (0.85 - wind.dy * 0.25);
        const alpha = Math.max(0, 0.5 - drift / 85);
        ctx.fillStyle = `rgba(148, 163, 184, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(puffX, puffY, 6 + drift * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Main building body
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);

    // Sawtooth / industrial roof
    ctx.fillStyle = roofColor;
    ctx.fillRect(x - 4, y - 8, w + 8, 10);

    // Glowing factory windows
    ctx.fillStyle = "#fde047";
    const cols = Math.max(2, Math.floor((w - 20) / 26));
    for (let c = 0; c < cols; c++) {
      ctx.fillRect(x + 12 + c * 26, y + 16, 14, 14);
    }

    // Factory sign
    if (label) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
      ctx.fillRect(x + 6, y + h - 22, w - 12, 16);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "600 10px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, x + w / 2, y + h - 14);
    }

    ctx.restore();
  }

  function drawHotspot(spot) {
    const clue = activeClues.find((c) => c.id === spot.id);
    const isConcealed = Boolean(spot.hiddenUntilScanned && (!clue || !clue.revealed));
    const dist = Math.hypot(player.x - spot.x, player.y - spot.y);
    const isNear = dist <= spot.radius + 28;
    const pulse = 0.55 + 0.45 * Math.sin(elapsed * 4);

    ctx.save();
    ctx.translate(spot.x, spot.y);

    if (isConcealed) {
      // Subtle discolored forest soil patch until discovered by SPACE scanner
      ctx.fillStyle = "rgba(120, 53, 15, 0.35)";
      ctx.beginPath();
      ctx.ellipse(0, 2, 16, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      if (isNear) {
        ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
        ctx.fillRect(-78, -32, 156, 20);
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-78, -32, 156, 20);
        ctx.fillStyle = "#7dd3fc";
        ctx.font = "600 10px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("Scan [SPACE] to uncover", 0, -22);
      }

      ctx.restore();
      return;
    }

    // Investigation ring
    ctx.strokeStyle = isNear
      ? "rgba(52, 211, 153, 0.95)"
      : `rgba(251, 191, 36, ${(0.45 + pulse * 0.4).toFixed(3)})`;
    ctx.lineWidth = isNear ? 3 : 2;
    ctx.beginPath();
    ctx.arc(0, 0, spot.radius + (isNear ? 3 : 0), 0, Math.PI * 2);
    ctx.stroke();

    // Distinct prop graphic by kind
    if (spot.kind === "barrel") {
      ctx.fillStyle = "#eab308";
      ctx.fillRect(-10, -10, 11, 16);
      ctx.fillRect(2, -7, 11, 16);
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(-10, -4, 11, 3);
      ctx.fillRect(2, -1, 11, 3);
    } else if (spot.kind === "pipe") {
      ctx.fillStyle = "#475569";
      ctx.fillRect(-14, -6, 22, 12);
      ctx.fillStyle = "#84cc16";
      ctx.beginPath();
      ctx.arc(10, 4, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (spot.kind === "vent") {
      ctx.fillStyle = "#334155";
      ctx.fillRect(-11, -11, 22, 22);
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(-7, -6, 14, 3);
      ctx.fillRect(-7, 0, 14, 3);
      ctx.fillRect(-7, 6, 14, 3);
    } else if (spot.kind === "slick") {
      ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
      ctx.beginPath();
      ctx.ellipse(0, 2, 16, 9, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#a855f7";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      ctx.fillStyle = "#65a30d";
      ctx.beginPath();
      ctx.arc(-4, 2, 8, 0, Math.PI * 2);
      ctx.arc(5, 3, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Proximity label
    if (isNear) {
      const clue = activeClues.find((c) => c.id === spot.id);
      const promptText = clue && clue.sourceIdentified
        ? `[E] Solved: ${spot.label}`
        : `[E] Investigate: ${spot.label}`;
      ctx.font = "600 11px system-ui, -apple-system, sans-serif";
      const labelWidth = Math.max(150, ctx.measureText(promptText).width + 20);

      ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
      ctx.fillRect(-labelWidth / 2, -spot.radius - 28, labelWidth, 22);
      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-labelWidth / 2, -spot.radius - 28, labelWidth, 22);

      ctx.fillStyle = "#ecfdf5";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(promptText, 0, -spot.radius - 17);
    }

    ctx.restore();
  }

  function drawTrail(trail) {
    const pts = getTrailPoints(trail);
    if (!pts || pts.length < 2) return;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const tracePath = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i][0], pts[i][1]);
      }
    };

    if (trail.type === "water") {
      // Water pollution: sickly lime-teal slick ribbon + animated flow droplets
      ctx.strokeStyle = trail.activeFollow ? "rgba(163, 230, 53, 0.55)" : "rgba(132, 204, 22, 0.36)";
      ctx.lineWidth = trail.activeFollow ? 18 : 14;
      tracePath();
      ctx.stroke();

      ctx.strokeStyle = trail.activeFollow ? "#bef264" : "#2dd4bf";
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 14]);
      ctx.lineDashOffset = -elapsed * 32;
      tracePath();
      ctx.stroke();
    } else if (trail.type === "air") {
      // Air pollution: drifting smoky haze + floating toxic puffs along path
      ctx.strokeStyle = trail.activeFollow ? "rgba(226, 232, 240, 0.42)" : "rgba(148, 163, 184, 0.25)";
      ctx.lineWidth = trail.activeFollow ? 24 : 20;
      tracePath();
      ctx.stroke();

      ctx.strokeStyle = trail.activeFollow ? "rgba(251, 146, 60, 0.8)" : "rgba(203, 213, 225, 0.55)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([4, 14]);
      ctx.lineDashOffset = -elapsed * 26;
      tracePath();
      ctx.stroke();

      // Animated drifting smoke puffs along segments
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[i + 1];
        const t = ((elapsed * 0.45 + i * 0.37) % 1);
        const px = x1 + (x2 - x1) * t;
        const py = y1 + (y2 - y1) * t - Math.sin(elapsed * 2 + i) * 4;
        ctx.fillStyle = trail.activeFollow ? "rgba(253, 186, 116, 0.45)" : "rgba(203, 213, 225, 0.35)";
        ctx.beginPath();
        ctx.arc(px, py, 8 + t * 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Land pollution: stained chemical sludge tracks & hazard specks
      ctx.strokeStyle = trail.activeFollow ? "rgba(234, 179, 8, 0.52)" : "rgba(161, 98, 7, 0.36)";
      ctx.lineWidth = trail.activeFollow ? 14 : 11;
      tracePath();
      ctx.stroke();

      ctx.strokeStyle = trail.activeFollow ? "#fde047" : "#a3e635";
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 10]);
      ctx.lineDashOffset = -elapsed * 20;
      tracePath();
      ctx.stroke();
    }

    // Directional guide chevrons when player is following the trail
    if (trail.activeFollow) {
      ctx.setLineDash([]);
      ctx.strokeStyle = "#ecfdf5";
      ctx.lineWidth = 2.5;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[i + 1];
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const angle = Math.atan2(y2 - y1, x2 - x1);
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(-6, -5);
        ctx.lineTo(4, 0);
        ctx.lineTo(-6, 5);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  function drawVehicles() {
    for (const v of activeVehicles) {
      ctx.save();
      ctx.translate(v.x, v.y);

      const isHorizontal = Math.abs(v.vx) >= Math.abs(v.vy);
      if (isHorizontal && v.vx < 0) {
        ctx.scale(-1, 1);
      }

      // Shadow
      ctx.fillStyle = "rgba(2, 6, 23, 0.35)";
      ctx.fillRect(-16, 8, 32, 6);

      // Vehicle body
      ctx.fillStyle = v.color;
      ctx.beginPath();
      ctx.roundRect(-16, -8, 32, 16, 4);
      ctx.fill();

      // Windshield
      ctx.fillStyle = "#e0f2fe";
      ctx.fillRect(6, -6, 7, 12);

      // Wheels
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(-9, 9, 4, 0, Math.PI * 2);
      ctx.arc(9, 9, 4, 0, Math.PI * 2);
      ctx.fill();

      // Exhaust puff reacting to wind
      const puffOffset = ((elapsed * 20) % 14);
      ctx.fillStyle = `rgba(148, 163, 184, ${(0.5 - puffOffset / 30).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(-18 + wind.dx * puffOffset, 2 + wind.dy * puffOffset * 0.5, 3 + puffOffset * 0.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  const levelGradientCache = {};

  function getLevelGradients(levelId) {
    if (!levelGradientCache[levelId]) {
      const map = LEVEL_MAPS[levelId] || LEVEL_MAPS[1];
      const skyGrad = ctx.createLinearGradient(0, 0, 0, 265);
      skyGrad.addColorStop(0, map.skyTop);
      skyGrad.addColorStop(1, map.skyBottom);

      const groundGrad = ctx.createLinearGradient(0, 255, 0, LOGICAL_HEIGHT);
      groundGrad.addColorStop(0, map.groundTop);
      groundGrad.addColorStop(1, map.groundBottom);

      levelGradientCache[levelId] = { skyGrad, groundGrad };
    }
    return levelGradientCache[levelId];
  }

  function drawLevelMap(levelId) {
    const map = LEVEL_MAPS[levelId] || LEVEL_MAPS[1];
    const { skyGrad, groundGrad } = getLevelGradients(levelId);

    // Sky
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, 265);

    // Clouds
    for (const cloud of clouds) {
      drawCloud(cloud.x, cloud.y, cloud.scale);
    }

    // Distant horizon hills
    ctx.fillStyle = map.hillColor;
    ctx.beginPath();
    ctx.moveTo(0, 255);
    ctx.quadraticCurveTo(180, 210, 380, 248);
    ctx.quadraticCurveTo(640, 212, 960, 252);
    ctx.lineTo(960, 275);
    ctx.lineTo(0, 275);
    ctx.closePath();
    ctx.fill();

    // Playable terrain ground
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, 255, LOGICAL_WIDTH, LOGICAL_HEIGHT - 255);

    // Rivers & Contaminated Regions & Roads
    for (const river of map.rivers) {
      drawRiver(river);
    }
    drawContaminatedRegions(map.contaminatedRegions);
    for (const road of map.roads) {
      drawRoad(road);
    }

    // Pollution Trails (connecting affected areas)
    for (const trail of activeTrails) {
      drawTrail(trail);
    }

    // Animated Vehicles
    drawVehicles();

    // Factories
    for (const factory of map.factories) {
      drawFactory(factory);
    }

    // Trees
    for (const tree of map.trees) {
      drawTree(tree.x, tree.y, tree.scale, tree.color);
    }

    // Suspicious investigation locations
    for (const spot of map.hotspots) {
      drawHotspot(spot);
    }
  }
  function drawArenaBounds() {
    const x = ARENA_BOUNDS.left - 18;
    const y = ARENA_BOUNDS.top - 24;
    const w = ARENA_BOUNDS.right - ARENA_BOUNDS.left + 36;
    const h = ARENA_BOUNDS.bottom - ARENA_BOUNDS.top + 44;

    ctx.save();
    ctx.strokeStyle = "rgba(236, 253, 245, 0.28)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  function drawPlayer() {
    // Footstep dust puffs
    for (const puff of player.dust) {
      const alpha = (puff.life / puff.maxLife) * 0.45;
      ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, puff.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    const walkSin = player.isMoving ? Math.sin(player.walkCycle) : 0;
    const bobY = player.isMoving
      ? -Math.abs(Math.sin(player.walkCycle)) * 4
      : Math.sin(elapsed * 2.6) * 1.5;

    ctx.save();
    ctx.translate(player.x, player.y);

    // Ground shadow
    const shadowScale = 1 - Math.abs(bobY) * 0.03;
    ctx.fillStyle = "rgba(2, 6, 23, 0.35)";
    ctx.beginPath();
    ctx.ellipse(0, 20, 16 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, bobY);
    ctx.scale(player.facing, 1);

    // Legs / boots
    const leftLegY = 12 + walkSin * 4;
    const rightLegY = 12 - walkSin * 4;
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-9, leftLegY, 7, 8);
    ctx.fillRect(2, rightLegY, 7, 8);

    // Trench coat / eco-vest body
    ctx.fillStyle = "#047857";
    ctx.beginPath();
    ctx.roundRect(-13, -12, 26, 26, 7);
    ctx.fill();

    // Coat lapel / badge accent
    ctx.fillStyle = "#34d399";
    ctx.fillRect(-3, -10, 6, 22);
    ctx.fillStyle = "#fbbf24";
    ctx.beginPath();
    ctx.arc(-6, -2, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(0, -21, 11, 0, Math.PI * 2);
    ctx.fill();

    // Eyes (facing forward)
    const isBlinking = Math.sin(elapsed * 1.3) > 0.985;
    ctx.fillStyle = "#0f172a";
    if (isBlinking) {
      ctx.fillRect(2, -22, 4, 1.5);
    } else {
      ctx.beginPath();
      ctx.arc(4, -22, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Detective hat
    ctx.fillStyle = "#334155";
    ctx.beginPath();
    ctx.ellipse(0, -29, 15, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-10, -39, 20, 11, 4);
    ctx.fill();

    // Green hat band
    ctx.fillStyle = "#10b981";
    ctx.fillRect(-10, -31, 20, 3);

    // Magnifying glass held in hand
    const armAngle = walkSin * 0.35;
    ctx.save();
    ctx.translate(11, -3);
    ctx.rotate(armAngle);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(8, -7);
    ctx.stroke();

    ctx.fillStyle = "rgba(186, 230, 253, 0.7)";
    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(12, -11, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawScanner() {
    // Subtle passive scanner reach guide around detective
    ctx.save();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.arc(player.x, player.y, scanner.maxRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Active expanding sonar wave
    if (scanner.active) {
      const progress = Math.min(scanner.timer / scanner.duration, 1);
      const alpha = (1 - progress) * 0.85;

      ctx.save();
      const grad = ctx.createRadialGradient(
        scanner.originX,
        scanner.originY,
        Math.max(4, scanner.currentRadius * 0.25),
        scanner.originX,
        scanner.originY,
        scanner.currentRadius
      );
      grad.addColorStop(0, "rgba(56, 189, 248, 0)");
      grad.addColorStop(0.75, `rgba(56, 189, 248, ${(alpha * 0.22).toFixed(3)})`);
      grad.addColorStop(1, `rgba(52, 211, 153, ${(alpha * 0.45).toFixed(3)})`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(scanner.originX, scanner.originY, scanner.currentRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(125, 211, 252, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(scanner.originX, scanner.originY, scanner.currentRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Revealed pollution clue markers
    for (const clue of activeClues) {
      if (!clue.revealed) continue;

      ctx.save();
      ctx.translate(clue.x, clue.y);

      if (clue.revealFlash > 0) {
        const burstRadius = 28 + (1 - clue.revealFlash) * 26;
        ctx.strokeStyle = `rgba(52, 211, 153, ${clue.revealFlash.toFixed(3)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, burstRadius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Glowing clue / solved / false-lead badge above revealed hotspot
      const isSolved = clue.sourceIdentified;
      const isCleared = clue.cleared;
      const badgeText = isSolved ? "SOLVED" : isCleared ? "FALSE LEAD" : "CLUE";
      const badgeW = isCleared ? 68 : 52;

      ctx.fillStyle = isSolved
        ? "rgba(16, 185, 129, 0.95)"
        : isCleared
          ? "rgba(100, 116, 139, 0.92)"
          : "rgba(6, 95, 70, 0.9)";
      ctx.strokeStyle = isSolved ? "#a7f3d0" : isCleared ? "#cbd5e1" : "#34d399";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-badgeW / 2, -44, badgeW, 16, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isSolved ? "#022c22" : "#ecfdf5";
      ctx.font = "700 9px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(badgeText, 0, -36);

      ctx.restore();
    }
  }

  function drawScannerHUD() {
    const barW = 200;
    const barH = 10;
    const panelW = 240;
    const panelH = 44;
    const panelX = LOGICAL_WIDTH / 2 - panelW / 2;
    const panelY = LOGICAL_HEIGHT - panelH - 10;
    const barX = panelX + 20;
    const barY = panelY + 24;

    const revealedCount = activeClues.filter((c) => c.revealed).length;
    const energyPct = Math.round((scanner.energy / scanner.maxEnergy) * 100);
    const hasEnough = scanner.energy >= scanner.activationCost;

    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
    ctx.strokeStyle = "rgba(148, 163, 184, 0.3)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, panelW, panelH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "600 11px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`Scanner: ${energyPct}%`, barX, panelY + 12);

    ctx.textAlign = "right";
    ctx.fillStyle = "#6ee7b7";
    ctx.fillText(`Clues: ${revealedCount}/${activeClues.length}`, panelX + panelW - 20, panelY + 12);

    // Track
    ctx.fillStyle = "rgba(51, 65, 85, 0.9)";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 5);
    ctx.fill();

    // Fill
    ctx.fillStyle = hasEnough ? "#38bdf8" : "#f59e0b";
    const fillW = Math.max(0, (scanner.energy / scanner.maxEnergy) * barW);
    if (fillW > 0) {
      ctx.beginPath();
      ctx.roundRect(barX, barY, fillW, barH, 5);
      ctx.fill();
    }

    // Floating clue/energy banner
    if (scanner.bannerTimer > 0 && scanner.bannerText) {
      const bannerAlpha = Math.min(1, scanner.bannerTimer * 1.5);
      ctx.globalAlpha = bannerAlpha;
      ctx.font = "700 13px system-ui, -apple-system, sans-serif";
      const textW = ctx.measureText(scanner.bannerText).width;
      const bw = textW + 32;
      const bx = LOGICAL_WIDTH / 2 - bw / 2;
      const by = 60;

      ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#e0f2fe";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(scanner.bannerText, LOGICAL_WIDTH / 2, by + 14);
    }

    // Active trail-following indicator
    if (followedTrail) {
      const typeLabel = followedTrail.type.toUpperCase();
      const trailMsg = `Following ${typeLabel} Trail: ${followedTrail.label}`;
      ctx.font = "700 12px system-ui, -apple-system, sans-serif";
      const tw = ctx.measureText(trailMsg).width + 28;
      const tx = LOGICAL_WIDTH / 2 - tw / 2;
      const ty = panelY - 32;

      ctx.fillStyle = "rgba(6, 78, 59, 0.88)";
      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(tx, ty, tw, 24, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ecfdf5";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(trailMsg, LOGICAL_WIDTH / 2, ty + 12);
    }

    ctx.restore();
  }

  function drawInvestigationProgress() {
    const requiredClues = activeClues.filter((c) => !c.isMisleading);
    const total = requiredClues.length;
    const solved = requiredClues.filter((c) => c.sourceIdentified).length;
    const ratio = total > 0 ? solved / total : 0;

    const px = 16;
    const py = 56;
    const pw = 210;
    const ph = 38;

    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "600 11px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`Investigation: ${solved}/${total} Sources`, px + 12, py + 12);

    ctx.fillStyle = "rgba(51, 65, 85, 0.9)";
    ctx.beginPath();
    ctx.roundRect(px + 12, py + 23, pw - 24, 7, 4);
    ctx.fill();

    if (ratio > 0) {
      ctx.fillStyle = solved === total ? "#34d399" : "#38bdf8";
      ctx.beginPath();
      ctx.roundRect(px + 12, py + 23, (pw - 24) * ratio, 7, 4);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTimerHUD() {
    const totalSeconds = Math.ceil(levelTimer);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    const formatted = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

    const isLow = totalSeconds <= 10;
    const isWarn = totalSeconds <= 30 && !isLow;
    const pulse = isLow ? 0.6 + 0.4 * Math.sin(elapsed * 8) : 1;

    const px = LOGICAL_WIDTH - 164;
    const py = 56;
    const pw = 148;
    const ph = 36;

    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
    ctx.strokeStyle = isLow
      ? `rgba(248, 113, 113, ${pulse.toFixed(3)})`
      : isWarn
        ? "rgba(251, 191, 36, 0.75)"
        : "rgba(148, 163, 184, 0.3)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isLow ? "#fca5a5" : isWarn ? "#fde68a" : "#e2e8f0";
    ctx.font = "700 13px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      isPaused || isInvestigating ? `Time: ${formatted} (II)` : `Time: ${formatted}`,
      px + pw / 2,
      py + ph / 2
    );
    ctx.restore();
  }

  function drawScoreHUD() {
    const px = 16;
    const py = 144;
    const pw = 210;
    const ph = 30;

    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fde68a";
    ctx.font = "700 12px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`Score: ${score} pts`, px + 12, py + ph / 2);
    ctx.restore();
  }

  function drawWindCompass() {
    if (currentLevel !== 4 && currentLevel !== 6) return;

    const cx = LOGICAL_WIDTH - 90;
    const cy = 118;

    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
    ctx.strokeStyle = "rgba(148, 163, 184, 0.3)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - 72, cy - 18, 144, 36, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 11px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`Wind: ${wind.label}`, cx - 58, cy);

    // Rotating wind direction arrow
    ctx.translate(cx + 42, cy);
    ctx.rotate(wind.angle);
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(8, 0);
    ctx.moveTo(3, -5);
    ctx.lineTo(9, 0);
    ctx.lineTo(3, 5);
    ctx.stroke();
    ctx.restore();
  }

  function drawTutorialGuide() {
    if (currentLevel < 1 || currentLevel > 6) return;

    let stepNum = 1;
    let prompt = "";

    if (currentLevel === 2) {
      stepNum = 2;
      prompt = "Level 2: Scan competing signals, rule out false leads, and identify the true source.";
    } else if (currentLevel === 3) {
      const revealedCount = activeClues.filter((c) => c.revealed).length;
      stepNum = revealedCount < activeClues.length ? 2 : 3;
      prompt = revealedCount < activeClues.length
        ? `Level 3: Scan the forest floor with SPACE to uncover hidden waste (${revealedCount}/${activeClues.length} found).`
        : "Level 3: All hidden waste uncovered! Investigate each contaminated soil site with E.";
    } else if (currentLevel === 4) {
      stepNum = 2;
      prompt = "Level 4: Watch the shifting wind plumes and identify all 3 urban pollution sources.";
    } else if (currentLevel === 5) {
      stepNum = 2;
      prompt = "Level 5: Trace the flowing river currents upstream to identify all 3 discharge points.";
    } else if (currentLevel === 6) {
      stepNum = 2;
      prompt = "Final Case: Scan hidden forest waste, rule out decoys, and identify all 3 Apex sources.";
    } else {
      const mainClue = activeClues[0];
      const hasMoved = Math.hypot(player.x - LOGICAL_WIDTH / 2, player.y - 410) > 35;
      const hasScanned = mainClue && mainClue.revealed;
      const hasInvestigated = mainClue && mainClue.investigated;
      const hasIdentified = mainClue && mainClue.sourceIdentified;

      prompt = "Tutorial 1/4: Move toward Willow Creek using WASD or Arrow Keys.";

      if (hasIdentified) {
        stepNum = 4;
        prompt = "Tutorial Complete! Main pollution source identified.";
      } else if (hasInvestigated) {
        stepNum = 4;
        prompt = "Tutorial 4/4: Select the true pollution source in the Clue Analysis.";
      } else if (hasScanned) {
        stepNum = 3;
        prompt = "Tutorial 3/4: Walk to the Leaking Creek Pipe and press E to investigate.";
      } else if (hasMoved) {
        stepNum = 2;
        prompt = "Tutorial 2/4: Press SPACE near the creek to scan for hidden clues.";
      }
    }

    ctx.save();
    ctx.font = "600 12px system-ui, -apple-system, sans-serif";
    const textW = ctx.measureText(prompt).width;
    const boxW = textW + 34;
    const boxX = LOGICAL_WIDTH / 2 - boxW / 2;
    const boxY = 14;

    ctx.fillStyle = "rgba(15, 23, 42, 0.86)";
    ctx.strokeStyle = stepNum === 2 ? "#38bdf8" : "#34d399";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, 30, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = stepNum === 2 ? "#7dd3fc" : "#a7f3d0";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(prompt, LOGICAL_WIDTH / 2, boxY + 15);
    ctx.restore();
  }

  function drawHazards() {
    for (const h of activeHazards) {
      const bob = Math.sin(elapsed * 4 + h.x * 0.05) * 3;
      ctx.save();
      ctx.translate(h.x, h.y + bob);

      // Warning aura
      ctx.fillStyle = "rgba(239, 68, 68, 0.22)";
      ctx.beginPath();
      ctx.arc(0, 0, h.radius + 4, 0, Math.PI * 2);
      ctx.fill();

      // Swirling toxic hazard core
      ctx.fillStyle = "rgba(249, 115, 22, 0.72)";
      ctx.beginPath();
      ctx.arc(-4, -2, h.radius * 0.65, 0, Math.PI * 2);
      ctx.arc(5, 2, h.radius * 0.58, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#fca5a5";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
      ctx.stroke();

      if (h.label) {
        ctx.fillStyle = "#fecaca";
        ctx.font = "600 9px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText(h.label, 0, -h.radius - 4);
      }

      ctx.restore();
    }
  }

  function drawSafetyHUD() {
    const px = 16;
    const py = 100;
    const pw = 210;
    const ph = 38;
    const pct = Math.round((player.health / player.maxHealth) * 100);
    const ratio = player.health / player.maxHealth;

    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.strokeStyle = player.inContaminatedZone || player.hitFlash > 0
      ? "rgba(248, 113, 113, 0.85)"
      : "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = player.inContaminatedZone ? "#fca5a5" : "#e2e8f0";
    ctx.font = "600 11px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(
      player.inContaminatedZone ? `Safety: ${pct}% (CONTAMINATED!)` : `Safety: ${pct}%`,
      px + 12,
      py + 12
    );

    ctx.fillStyle = "rgba(51, 65, 85, 0.9)";
    ctx.beginPath();
    ctx.roundRect(px + 12, py + 23, pw - 24, 7, 4);
    ctx.fill();

    if (ratio > 0) {
      ctx.fillStyle = ratio > 0.55 ? "#10b981" : ratio > 0.25 ? "#f59e0b" : "#ef4444";
      ctx.beginPath();
      ctx.roundRect(px + 12, py + 23, (pw - 24) * ratio, 7, 4);
      ctx.fill();
    }

    // Invulnerability / grace shield ring around player
    if (player.invulnTimer > 0) {
      const blink = 0.35 + 0.35 * Math.sin(elapsed * 18);
      ctx.strokeStyle = player.hitFlash > 0
        ? `rgba(248, 113, 113, ${blink.toFixed(3)})`
        : `rgba(56, 189, 248, ${blink.toFixed(3)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(player.x, player.y - 6, 26, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function render() {
    ctx.setTransform(canvasScaleX, 0, 0, canvasScaleY, 0, 0);
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    if (currentScreen === "playing") {
      drawLevelMap(currentLevel);
      drawArenaBounds();
      drawScanner();
      drawHazards();
      drawPlayer();
      drawEffects();
      drawScannerHUD();
      drawInvestigationProgress();
      drawSafetyHUD();
      drawScoreHUD();
      drawTimerHUD();
      drawWindCompass();
      drawTutorialGuide();

      // Subtle control hint at bottom-left
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillStyle = "rgba(248, 250, 252, 0.85)";
      ctx.font = "600 12px system-ui, -apple-system, sans-serif";
      ctx.fillText("Move: WASD / Arrows  |  Scan: SPACE  |  Investigate: E", 18, LOGICAL_HEIGHT - 12);

      // Subtle engine telemetry badge above audio controls
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillStyle = "rgba(226, 232, 240, 0.78)";
      ctx.font = "600 12px system-ui, -apple-system, sans-serif";
      ctx.fillText(`${Math.round(gameEngine.fps)} FPS`, LOGICAL_WIDTH - 16, LOGICAL_HEIGHT - 44);
    } else {
      drawEnvironmentalBackground();
    }
  }

  const gameEngine = {
    rafId: null,
    running: false,
    fps: 60,
    screenToLogical,

    tick(timestamp) {
      if (!this.running) return;

      if (!lastTime) {
        lastTime = timestamp;
      }

      const rawDt = (timestamp - lastTime) / 1000;
      const dt = Math.min(Math.max(rawDt, 0), MAX_DELTA);
      lastTime = timestamp;

      if (rawDt > 0 && rawDt < 0.5) {
        const instantFps = 1 / rawDt;
        this.fps = this.fps * 0.9 + instantFps * 0.1;
      }

      update(dt);
      render();

      this.rafId = requestAnimationFrame((ts) => this.tick(ts));
    },

    start() {
      if (this.running) return;
      this.running = true;
      lastTime = 0;
      this.rafId = requestAnimationFrame((ts) => this.tick(ts));
    },

    stop() {
      this.running = false;
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    },
  };

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      lastTime = 0;
    }
  });

  if (typeof ResizeObserver !== "undefined") {
    const stageEl = document.getElementById("stage");
    if (stageEl) {
      const observer = new ResizeObserver(() => resizeCanvas());
      observer.observe(stageEl);
    }
  }

  resizeCanvas();
  setScreen("menu");
  window.addEventListener("resize", resizeCanvas);
  gameEngine.start();
})();
