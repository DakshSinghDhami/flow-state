// ─── Quality & FPS Monitor ─────────────────────────────────
interface QualityState {
  level: 'low' | 'medium' | 'high';
  treeDetail: number;
}

function detectQuality(): QualityState {
  const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  const mem = (navigator as any).deviceMemory;
  const lowMemory = mem !== undefined && mem <= 4;
  const lowCores = navigator.hardwareConcurrency <= 4;

  if (isMobile || lowMemory || lowCores) return { level: 'low', treeDetail: 4 };
  if (mem !== undefined && mem <= 8) return { level: 'medium', treeDetail: 7 };
  return { level: 'high', treeDetail: 10 };
}

function createFpsMonitor(quality: QualityState, onDegrade: () => void) {
  const el = document.getElementById('fps-display')!;
  const frames: number[] = [];
  let lastTime = performance.now();
  let lowCount = 0;

  return (now: number) => {
    const delta = now - lastTime;
    lastTime = now;
    const fps = Math.round(1000 / delta);
    frames.push(fps);
    if (frames.length > 30) frames.shift();
    const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
    el.textContent = `${Math.round(avg)} FPS`;

    if (avg < 20 && quality.level !== 'low') {
      lowCount++;
      if (lowCount > 5) onDegrade();
    } else {
      lowCount = 0;
    }
  };
}

const quality = detectQuality();
const badge = document.getElementById('quality-badge')!;
badge.textContent = quality.level === 'high' ? 'HD' : quality.level === 'medium' ? 'SD' : 'ECO';

// ─── Canvas setup ─────────────────────────────────────────
const canvas = document.getElementById('forest-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

function resizeCanvas() {
  const rect = canvas.parentElement!.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  canvas.style.width = rect.width + 'px';
  canvas.style.height = rect.height + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

// ─── Sound (Web Audio API) ─────────────────────────────────
let audioCtx: AudioContext | null = null;
let tickOsc: OscillatorNode | null = null;
let natureSource: AudioBufferSourceNode | null = null;
let tickEnabled = false;
let natureEnabled = false;

function initAudio() {
  if (!audioCtx) audioCtx = new AudioContext();
}

function toggleTick() {
  initAudio();
  if (!audioCtx) return;
  tickEnabled = !tickEnabled;
  document.getElementById('tick-toggle')!.classList.toggle('active');
  document.getElementById('tick-toggle')!.textContent = tickEnabled ? '🔊 Tick' : '🔇 Tick';
}

function toggleNature() {
  initAudio();
  if (!audioCtx) return;
  natureEnabled = !natureEnabled;
  document.getElementById('nature-toggle')!.classList.toggle('active');
  document.getElementById('nature-toggle')!.textContent = natureEnabled ? '🔊 Nature' : '🔇 Nature';
  if (natureEnabled) playNatureSound();
}

function playTick() {
  if (!tickEnabled || !audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.frequency.value = 800;
  osc.type = 'sine';
  gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.05);
}

function playNatureSound() {
  if (!natureEnabled || !audioCtx) return;
  // Generate simple nature-like ambient noise
  const sr = audioCtx.sampleRate;
  const len = sr * 4;
  const buf = audioCtx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    // Brown noise approximation + gentle sine modulation
    const t = i / sr;
    const noise = Math.random() * 2 - 1;
    const mod = Math.sin(t * 0.5) * 0.3 + 0.7;
    data[i] = noise * 0.06 * mod;
  }
  natureSource = audioCtx.createBufferSource();
  natureSource.buffer = buf;
  natureSource.loop = true;
  const gain = audioCtx.createGain();
  gain.gain.value = 0.15;
  natureSource.connect(gain);
  gain.connect(audioCtx.destination);
  natureSource.start();
}

function stopNature() {
  if (natureSource) {
    try { natureSource.stop(); } catch {}
    natureSource = null;
  }
}

document.getElementById('tick-toggle')!.addEventListener('click', toggleTick);
document.getElementById('nature-toggle')!.addEventListener('click', toggleNature);

// ─── Timer ─────────────────────────────────────────────────
const FOCUS_TIME = 25 * 60;
const BREAK_TIME = 5 * 60;

type TimerMode = 'focus' | 'break';
let mode: TimerMode = 'focus';
let timeLeft = FOCUS_TIME;
let isRunning = false;
let timerInterval: number | null = null;
let currentSessionStart: Date | null = null;

const timerDisplay = document.getElementById('timer-display')!;
const modeIndicator = document.getElementById('mode-indicator')!;
const startBtn = document.getElementById('start-btn')!;
const skipBtn = document.getElementById('skip-btn')!;
const progressCircle = document.getElementById('progress-circle')!;

function formatTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

function updateTimerDisplay() {
  timerDisplay.textContent = formatTime(timeLeft);
  const total = mode === 'focus' ? FOCUS_TIME : BREAK_TIME;
  const offset = ((total - timeLeft) / total) * 326.7;
  progressCircle.setAttribute('stroke-dashoffset', String(offset));
  modeIndicator.textContent = mode === 'focus' ? 'FOCUS' : 'BREAK';
  modeIndicator.style.color = mode === 'focus' ? 'var(--accent)' : 'var(--break-color)';
  modeIndicator.style.borderColor = mode === 'focus' ? 'rgba(85,239,196,0.2)' : 'rgba(253,203,110,0.2)';
  modeIndicator.style.background = mode === 'focus' ? 'rgba(85,239,196,0.1)' : 'rgba(253,203,110,0.1)';
  progressCircle.setAttribute('stroke', mode === 'focus' ? '#55efc4' : '#fdcb6e');
}

function startTimer() {
  if (isRunning) { pauseTimer(); return; }
  isRunning = true;
  startBtn.textContent = 'Pause';
  if (!currentSessionStart) currentSessionStart = new Date();

  timerInterval = window.setInterval(() => {
    timeLeft--;
    if (tickEnabled) playTick();
    updateTimerDisplay();

    if (timeLeft <= 0) {
      completeSession();
    }
  }, 1000);
}

function pauseTimer() {
  isRunning = false;
  startBtn.textContent = 'Resume';
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
}

function completeSession() {
  pauseTimer();
  if (mode === 'focus') {
    addTree();
    saveSession();
    mode = 'break';
    timeLeft = BREAK_TIME;
    startBtn.textContent = 'Start Break';
  } else {
    mode = 'focus';
    timeLeft = FOCUS_TIME;
    startBtn.textContent = 'Start Focus';
  }
  currentSessionStart = null;
  updateTimerDisplay();
}

function skipSession() {
  pauseTimer();
  if (mode === 'focus') {
    mode = 'break';
    timeLeft = BREAK_TIME;
    startBtn.textContent = 'Start Break';
  } else {
    mode = 'focus';
    timeLeft = FOCUS_TIME;
    startBtn.textContent = 'Start Focus';
  }
  currentSessionStart = null;
  updateTimerDisplay();
}

startBtn.addEventListener('click', startTimer);
skipBtn.addEventListener('click', skipSession);

// ─── Forest & Trees ───────────────────────────────────────
interface TreeData {
  x: number;
  size: number;
  branches: number;
  hue: number;
  plantedAt: number;
}

interface SessionData {
  date: string;
  count: number;
}

let trees: TreeData[] = [];

function loadForest() {
  try {
    const data = localStorage.getItem('flowstate-forest');
    if (data) trees = JSON.parse(data);
  } catch {}
}

function saveForest() {
  localStorage.setItem('flowstate-forest', JSON.stringify(trees));
}

function addTree() {
  const w = canvas.width / Math.min(window.devicePixelRatio || 1, 2);
  const h = canvas.height / Math.min(window.devicePixelRatio || 1, 2);
  // Place tree along the bottom with slight variation
  const x = 20 + Math.random() * (w - 40);
  const size = 8 + Math.random() * 18;
  trees.push({
    x,
    size,
    branches: quality.treeDetail,
    hue: 120 + Math.random() * 40,
    plantedAt: Date.now(),
  });
  saveForest();
  updateTreeCount();
  drawForest();
}

function drawTree(ctx: CanvasRenderingContext2D, tree: TreeData, groundY: number) {
  const { x, size, branches, hue } = tree;
  const trunkH = size * 0.5;
  const trunkW = size * 0.08;

  // Trunk
  ctx.fillStyle = `hsl(${hue - 20}, 30%, 25%)`;
  ctx.fillRect(x - trunkW / 2, groundY - trunkH, trunkW, trunkH);

  // Branches & leaves - recursive
  function branch(startX: number, startY: number, len: number, angle: number, depth: number) {
    if (depth <= 0 || len < 2) return;

    const endX = startX + Math.cos(angle) * len;
    const endY = startY - Math.sin(angle) * len;

    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.strokeStyle = `hsl(${hue + depth * 5}, 40%, ${40 - depth * 3}%)`;
    ctx.lineWidth = Math.max(1, depth * 0.8);
    ctx.stroke();

    // Leaves at tips
    if (depth <= 2) {
      const leafSize = len * 0.6;
      ctx.beginPath();
      ctx.arc(endX, endY, leafSize, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${hue + Math.random() * 20}, 60%, ${55 - depth * 5}%, 0.7)`;
      ctx.fill();
    }

    const spread = 0.4 + Math.random() * 0.3;
    branch(endX, endY, len * 0.7, angle - spread, depth - 1);
    branch(endX, endY, len * 0.7, angle + spread, depth - 1);
  }

  const groundY2 = groundY - trunkH;
  branch(x, groundY2, size * 0.4, Math.PI / 2, branches);
}

function drawForest() {
  const w = canvas.width / Math.min(window.devicePixelRatio || 1, 2);
  const h = canvas.height / Math.min(window.devicePixelRatio || 1, 2);
  ctx.clearRect(0, 0, w, h);

  // Ground
  const groundY = h * 0.85;
  const grad = ctx.createLinearGradient(0, groundY, 0, h);
  grad.addColorStop(0, 'rgba(85, 239, 196, 0.08)');
  grad.addColorStop(1, 'rgba(85, 239, 196, 0.02)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, groundY, w, h - groundY);

  // Ground line
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(w, groundY);
  ctx.strokeStyle = 'rgba(85, 239, 196, 0.15)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Draw each tree
  for (const tree of trees) {
    drawTree(ctx, tree, groundY);
  }

  // Stars / ambient dots
  for (let i = 0; i < 30; i++) {
    const sx = Math.random() * w;
    const sy = Math.random() * groundY * 0.6;
    ctx.beginPath();
    ctx.arc(sx, sy, 0.5 + Math.random(), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.1 + Math.random() * 0.3})`;
    ctx.fill();
  }
}

function updateTreeCount() {
  document.getElementById('tree-count')!.textContent = `${trees.length} tree${trees.length !== 1 ? 's' : ''}`;
}

// ─── Session persistence & streaks ─────────────────────────
function getToday(): string {
  return new Date().toISOString().slice(0, 10);
}

function loadSessions(): SessionData[] {
  try {
    return JSON.parse(localStorage.getItem('flowstate-sessions') || '[]');
  } catch { return []; }
}

function saveSessions(sessions: SessionData[]) {
  localStorage.setItem('flowstate-sessions', JSON.stringify(sessions));
}

function saveSession() {
  const today = getToday();
  const sessions = loadSessions();
  const existing = sessions.find(s => s.date === today);
  if (existing) {
    existing.count++;
  } else {
    sessions.push({ date: today, count: 1 });
  }
  saveSessions(sessions);
  updateSessionInfo();
}

function updateSessionInfo() {
  const sessions = loadSessions();
  const today = getToday();
  const todaySessions = sessions.find(s => s.date === today);
  document.getElementById('today-count')!.textContent = String(todaySessions?.count || 0);

  // Calculate streak
  let streak = 0;
  const d = new Date();
  for (let i = 0; i < 365; i++) {
    const dateStr = d.toISOString().slice(0, 10);
    if (sessions.find(s => s.date === dateStr)) {
      streak++;
    } else if (i > 0) {
      break;
    }
    d.setDate(d.getDate() - 1);
  }
  document.getElementById('streak-count')!.textContent = String(streak);
}

// ─── Loop (just for FPS monitoring & forest redraws) ──────
const fpsMonitor = createFpsMonitor(quality, () => {
  if (quality.level === 'high') {
    quality.level = 'medium';
    quality.treeDetail = 7;
    badge.textContent = 'SD';
  } else if (quality.level === 'medium') {
    quality.level = 'low';
    quality.treeDetail = 4;
    badge.textContent = 'ECO';
  }
  // Regenerate trees with new detail level
  for (const tree of trees) tree.branches = quality.treeDetail;
  drawForest();
});

function loop(timestamp: number) {
  requestAnimationFrame(loop);
  fpsMonitor(timestamp);
}

// ─── Init ─────────────────────────────────────────────────
loadForest();

// Resize observer for canvas
const ro = new ResizeObserver(() => {
  resizeCanvas();
  drawForest();
});
ro.observe(canvas.parentElement!);

drawForest();
updateTreeCount();
updateSessionInfo();
updateTimerDisplay();
requestAnimationFrame(loop);
