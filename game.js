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

  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = LOGICAL_WIDTH * dpr;
    canvas.height = LOGICAL_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  let lastTime = 0;
  let elapsed = 0;

  function update(dt) {
    elapsed += dt;
  }

  function render() {
    // Clear background
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle background grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
    ctx.lineWidth = 1;
    const gridSize = 40;
    for (let x = gridSize; x < LOGICAL_WIDTH; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, LOGICAL_HEIGHT);
      ctx.stroke();
    }
    for (let y = gridSize; y < LOGICAL_HEIGHT; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(LOGICAL_WIDTH, y);
      ctx.stroke();
    }

    // Center title
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 42px system-ui, -apple-system, sans-serif";
    ctx.fillText("Pollution Detective", LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 - 24);

    // Status subtitle with subtle pulse
    const pulse = 0.65 + 0.35 * Math.sin(elapsed * 3);
    ctx.fillStyle = `rgba(56, 189, 248, ${pulse.toFixed(3)})`;
    ctx.font = "600 18px system-ui, -apple-system, sans-serif";
    ctx.fillText("HTML5 Canvas Initialized — Phase 01 Ready", LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 + 24);
  }

  function gameLoop(timestamp) {
    if (!lastTime) {
      lastTime = timestamp;
    }
    const dt = (timestamp - lastTime) / 1000;
    lastTime = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  requestAnimationFrame(gameLoop);
})();
