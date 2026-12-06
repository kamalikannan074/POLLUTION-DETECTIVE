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

  const STORAGE_KEY = "pollutionDetectiveProgress";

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
      name: "Pinewood Ridge",
      difficulty: "Medium",
      description: "Locate buried chemical drums threatening the valley.",
    },
    {
      id: 5,
      name: "Chemical Basin",
      difficulty: "Hard",
      description: "Neutralize multi-source industrial leaks in the marsh.",
    },
    {
      id: 6,
      name: "Metro Core",
      difficulty: "Expert",
      description: "Stop a city-wide environmental crisis before time runs out.",
    },
  ];

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { unlockedLevel: 1, completedLevels: [] };
      const parsed = JSON.parse(raw);
      return {
        unlockedLevel: Math.max(1, Math.min(LEVELS.length, Number(parsed.unlockedLevel) || 1)),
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
        JSON.stringify({
          unlockedLevel,
          completedLevels: Array.from(completedLevels),
        })
      );
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }

  const initialProgress = loadProgress();
  let unlockedLevel = initialProgress.unlockedLevel;
  let completedLevels = new Set(initialProgress.completedLevels);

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

  function getLevelById(id) {
    return LEVELS.find((lvl) => lvl.id === id) || LEVELS[0];
  }

  function renderLevelCards() {
    levelGridEl.innerHTML = "";
    for (const level of LEVELS) {
      const isLocked = level.id > unlockedLevel;
      const isCompleted = completedLevels.has(level.id);

      const card = document.createElement("button");
      card.type = "button";
      card.className = `level-card${isLocked ? " locked" : ""}${isCompleted ? " completed" : ""}`;
      card.disabled = isLocked;
      card.dataset.level = String(level.id);

      const statusText = isLocked ? "Locked" : isCompleted ? "Completed" : "Available";
      const difficultyClass = `difficulty-${level.difficulty.toLowerCase()}`;

      card.innerHTML = `
        <div class="level-card-header">
          <span class="level-tag">Level 0${level.id}</span>
          <span class="difficulty-badge ${difficultyClass}">${level.difficulty}</span>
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
    const levelInfo = getLevelById(level);
    currentLevel = levelInfo.id;
    hudLevelLabel.textContent = `Level 0${levelInfo.id}: ${levelInfo.name} (${levelInfo.difficulty})`;
    setScreen("playing");
  }

  function completeCurrentLevel() {
    completedLevels.add(currentLevel);
    if (currentLevel >= unlockedLevel && unlockedLevel < LEVELS.length) {
      unlockedLevel = currentLevel + 1;
    }
    saveProgress();
    setScreen("levels");
  }

  function resetProgress() {
    unlockedLevel = 1;
    completedLevels = new Set();
    saveProgress();
    renderLevelCards();
  }

  document.getElementById("btn-start").addEventListener("click", () => openStory(1));
  document.getElementById("btn-story-continue").addEventListener("click", () => startGame(pendingLevel));
  document.getElementById("btn-story-back").addEventListener("click", () => setScreen("menu"));
  document.getElementById("btn-instructions").addEventListener("click", () => setScreen("instructions"));
  document.getElementById("btn-instructions-back").addEventListener("click", () => setScreen("menu"));
  document.getElementById("btn-levels").addEventListener("click", () => setScreen("levels"));
  document.getElementById("btn-levels-back").addEventListener("click", () => setScreen("menu"));
  document.getElementById("btn-reset-progress").addEventListener("click", resetProgress);
  document.getElementById("btn-hud-complete").addEventListener("click", completeCurrentLevel);
  document.getElementById("btn-hud-menu").addEventListener("click", () => setScreen("menu"));

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && currentScreen !== "menu") {
      setScreen("menu");
    }
  });

  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = LOGICAL_WIDTH * dpr;
    canvas.height = LOGICAL_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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

  function render() {
    drawEnvironmentalBackground();

    if (currentScreen === "playing") {
      const levelInfo = getLevelById(currentLevel);
      ctx.fillStyle = "rgba(15, 23, 42, 0.68)";
      ctx.fillRect(LOGICAL_WIDTH / 2 - 220, LOGICAL_HEIGHT / 2 - 54, 440, 108);
      ctx.strokeStyle = "rgba(52, 211, 153, 0.65)";
      ctx.lineWidth = 2;
      ctx.strokeRect(LOGICAL_WIDTH / 2 - 220, LOGICAL_HEIGHT / 2 - 54, 440, 108);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 24px system-ui, -apple-system, sans-serif";
      ctx.fillText(`Level 0${levelInfo.id}: ${levelInfo.name}`, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 - 12);

      ctx.fillStyle = "#6ee7b7";
      ctx.font = "500 15px system-ui, -apple-system, sans-serif";
      ctx.fillText(`Difficulty: ${levelInfo.difficulty} — Click "Complete Level" to unlock next`, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 + 20);
    }
  }

  function gameLoop(timestamp) {
    if (!lastTime) {
      lastTime = timestamp;
    }
    const dt = Math.min((timestamp - lastTime) / 1000, 0.1);
    lastTime = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  resizeCanvas();
  setScreen("menu");
  window.addEventListener("resize", resizeCanvas);
  requestAnimationFrame(gameLoop);
})();
