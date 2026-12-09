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

  const LOGICAL_WIDTH = 960;
  const LOGICAL_HEIGHT = 540;

  const mainMenuEl = document.getElementById("main-menu");
  const storyEl = document.getElementById("story-screen");
  const instructionsEl = document.getElementById("instructions-screen");
  const levelsEl = document.getElementById("levels-screen");
  const levelGridEl = document.getElementById("level-grid");
  const hudEl = document.getElementById("hud-overlay");
  const hudLevelLabel = document.getElementById("hud-level-label");

  const STORAGE_KEY = "pollution_detective_progress";

  const LEVELS = [
    {
      id: 1,
      name: "Willow Creek",
      difficulty: "Easy",
      description: "Trace mysterious runoff polluting the forest stream.",
    },
    {
      id: 2,
      name: "Harbor Docks",
      difficulty: "Easy",
      description: "Investigate oil slicks and coastal waste near the pier.",
    },
    {
      id: 3,
      name: "Skyline Foundry",
      difficulty: "Medium",
      description: "Uncover illegal smokestack emissions over the city.",
    },
    {
      id: 4,
      name: "Emerald Marsh",
      difficulty: "Medium",
      description: "Track toxic pesticide seepage in the wetlands.",
    },
    {
      id: 5,
      name: "Redstone Quarry",
      difficulty: "Hard",
      description: "Contain heavy metal tailings and dust clouds.",
    },
    {
      id: 6,
      name: "Apex Chemical Plant",
      difficulty: "Expert",
      description: "Shut down the master polluter behind Greenhaven's crisis.",
    },
  ];

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { unlockedLevel: 1, completedLevels: [] };
      const parsed = JSON.parse(raw);
      return {
        unlockedLevel: Math.min(Math.max(Number(parsed.unlockedLevel) || 1, 1), LEVELS.length),
        completedLevels: Array.isArray(parsed.completedLevels) ? parsed.completedLevels : [],
      };
    } catch {
      return { unlockedLevel: 1, completedLevels: [] };
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ unlockedLevel, completedLevels })
      );
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  const progress = loadProgress();
  let unlockedLevel = progress.unlockedLevel;
  let completedLevels = progress.completedLevels;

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
      const statusText = isLocked ? "Locked" : isCompleted ? "Completed" : "Available";

      card.innerHTML = `
        <div class="level-card-header">
          <span class="level-tag">Level ${padded}</span>
          <span class="difficulty-badge ${diffClass}">${level.difficulty}</span>
        </div>
        <strong>${level.name}</strong>
        <span class="level-desc">${level.description}</span>
        <span class="level-status">${statusText}</span>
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
    }
    if (screen === "levels") {
      renderLevelCards();
    }
    mainMenuEl.classList.toggle("hidden", screen !== "menu");
    storyEl.classList.toggle("hidden", screen !== "story");
    instructionsEl.classList.toggle("hidden", screen !== "instructions");
    levelsEl.classList.toggle("hidden", screen !== "levels");
    hudEl.classList.toggle("hidden", screen !== "playing");
  }

  function openStory(level) {
    if (level > unlockedLevel) return;
    pendingLevel = level;
    setScreen("story");
  }

  function startGame(level) {
    if (level > unlockedLevel) return;
    currentLevel = level;
    hudLevelLabel.textContent = getLevelLabel(level);
    resetPlayer();
    setScreen("playing");
  }

  function completeLevel(levelId) {
    if (!completedLevels.includes(levelId)) {
      completedLevels.push(levelId);
    }
    if (levelId >= unlockedLevel && unlockedLevel < LEVELS.length) {
      unlockedLevel = levelId + 1;
    }
    saveProgress();
    setScreen("levels");
  }

  document.getElementById("btn-start").addEventListener("click", () => openStory(1));
  document.getElementById("btn-story-continue").addEventListener("click", () => startGame(pendingLevel));
  document.getElementById("btn-story-back").addEventListener("click", () => setScreen("menu"));
  document.getElementById("btn-instructions").addEventListener("click", () => setScreen("instructions"));
  document.getElementById("btn-instructions-back").addEventListener("click", () => setScreen("menu"));
  document.getElementById("btn-levels").addEventListener("click", () => setScreen("levels"));
  document.getElementById("btn-levels-back").addEventListener("click", () => setScreen("menu"));
  document.getElementById("btn-hud-menu").addEventListener("click", () => setScreen("menu"));
  document.getElementById("btn-complete-level").addEventListener("click", () => completeLevel(currentLevel));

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
    speed: 240,
    facing: 1,
    isMoving: false,
    walkCycle: 0,
    dustTimer: 0,
    dust: [],
  };

  function resetPlayer() {
    player.x = LOGICAL_WIDTH / 2;
    player.y = 410;
    player.facing = 1;
    player.isMoving = false;
    player.walkCycle = 0;
    player.dustTimer = 0;
    player.dust = [];
  }

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && currentScreen !== "menu") {
      setScreen("menu");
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

  function update(dt) {
    elapsed += dt;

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

    if (currentScreen === "playing") {
      updatePlayer(dt);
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

  function render() {
    ctx.setTransform(canvasScaleX, 0, 0, canvasScaleY, 0, 0);
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    drawEnvironmentalBackground();

    if (currentScreen === "playing") {
      drawArenaBounds();
      drawPlayer();

      // Subtle control hint at bottom-left
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillStyle = "rgba(248, 250, 252, 0.85)";
      ctx.font = "600 13px system-ui, -apple-system, sans-serif";
      ctx.fillText("Move: WASD / Arrow Keys", 18, LOGICAL_HEIGHT - 12);

      // Subtle engine telemetry badge
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillStyle = "rgba(226, 232, 240, 0.78)";
      ctx.font = "600 12px system-ui, -apple-system, sans-serif";
      ctx.fillText(`${Math.round(gameEngine.fps)} FPS`, LOGICAL_WIDTH - 16, LOGICAL_HEIGHT - 12);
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
