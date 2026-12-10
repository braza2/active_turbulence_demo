import { Simulation } from "./simulation.mjs";
import { estimateVorticity } from "./vorticity.mjs";

const presets = {
  vortices: {
    parameters: { model: "memory", count: 4096, width: 64, dt: 1, memory: 100, alignment: 0.1, omegaStd: 0.06 },
    description: "Watch circulation emerge from random positions and headings. Trails grow as the simulation runs.",
  },
  flock: {
    parameters: { count: 768, width: 24, dt: 0.3, noise: 0.35 },
    description: "At low angular noise, neighbors align into groups moving in a shared direction.",
  },
  disorder: {
    parameters: { count: 768, width: 24, dt: 0.3, noise: 5 },
    description: "Strong angular noise disrupts alignment. The global polar order stays low.",
  },
  polar: {
    parameters: { model: "memory", count: 2048, width: 24, dt: 0.2, memory: 17.5, alignment: 0.1, omegaStd: 0.18 },
    description: "Explore persistent turning with polar alignment in a compact domain.",
  },
  nematic: {
    parameters: { model: "memory", count: 1024, width: 32, dt: 0.2, memory: 40, alignment: 0.1, omegaStd: 0.12, symmetry: 2 },
    description: "Persistent turning with alignment along a shared axis. Neighbors can travel in opposite directions.",
  },
};

const select = document.querySelector("#preset");
const seed = document.querySelector("#seed");
const strength = document.querySelector("#strength");
const field = document.querySelector("#field");
const fieldMode = document.querySelector("#field-mode");
const context = field.getContext("2d");
const toggle = document.querySelector("#toggle");
const stepButton = document.querySelector("#step");
const turn = 2 * Math.PI;
const headingColors = Array.from({ length: 16 }, (_, index) => `hsl(${index * 360 / 16} 75% 69%)`);
const memoryColors = ["#ffac80", "#78ebc8"];
const measurements = Object.fromEntries(["polar", "nematic"].map(key => [
  key, [document.querySelector(`#${key}-meter`), document.querySelector(`#${key}-value`)],
]));
const trailLength = 28;
let simulation;
let trailIndices;
let trail;
let trailCursor;
let trailSize;
let animationId;
let previousTick;
let elapsed = 0;
let running = !matchMedia("(prefers-reduced-motion: reduce)").matches;

function renderVorticity(size) {
  const bins = 16;
  const cellSize = size / bins;
  const curl = estimateVorticity(simulation, bins);
  for (let row = 0; row < bins; row++) {
    for (let column = 0; column < bins; column++) {
      const value = curl[row * bins + column];
      if (!Number.isFinite(value)) continue;
      const intensity = Math.min(1, Math.abs(value) / (simulation.speed / (simulation.width / bins)));
      context.globalAlpha = intensity;
      context.fillStyle = value < 0 ? memoryColors[0] : memoryColors[1];
      context.fillRect(column * cellSize, (bins - 1 - row) * cellSize, cellSize, cellSize);
    }
  }
  context.globalAlpha = 1;
}

function renderParticles(size) {
  const scale = size / simulation.width;
  const densityScale = size / Math.max(field.clientWidth, 1);
  const usesMemory = simulation.model === "memory";
  const colors = usesMemory ? memoryColors : headingColors;
  const paths = colors.map(() => new Path2D());
  context.strokeStyle = "#20343f";
  context.lineWidth = densityScale;
  context.beginPath();
  for (let i = 1; i < 8; i++) {
    const grid = size * i / 8;
    context.moveTo(grid, 0);
    context.lineTo(grid, size);
    context.moveTo(0, grid);
    context.lineTo(size, grid);
  }
  context.stroke();
  const length = Math.min(7 * densityScale, 0.33 * scale);
  for (let i = 0; i < simulation.count; i++) {
    const theta = simulation.heading[i];
    const x = simulation.x[i] * scale;
    const y = size - simulation.y[i] * scale;
    const index = usesMemory ? Number(simulation.omega[i] >= 0) : Math.floor(theta / turn * colors.length) % colors.length;
    const path = paths[index];
    path.moveTo(x, y);
    path.lineTo(x + length * Math.cos(theta), y - length * Math.sin(theta));
  }
  context.lineWidth = 1.6 * densityScale;
  context.lineCap = "round";
  for (let i = 0; i < colors.length; i++) {
    context.strokeStyle = colors[i];
    context.stroke(paths[i]);
  }
}

function advance() {
  simulation.step();
  recordTrail();
}

function recordTrail() {
  trailCursor = (trailCursor + 1) % trailLength;
  trailSize = Math.min(trailLength, trailSize + 1);
  const position = trail[trailCursor];
  for (let i = 0; i < trailIndices.length; i++) {
    const particle = trailIndices[i];
    position[2 * i] = simulation.x[particle];
    position[2 * i + 1] = simulation.y[particle];
  }
}

function renderTrails(size) {
  if (trailSize < 2) return;
  const scale = size / simulation.width;
  const paths = memoryColors.map(() => new Path2D());
  const firstFrame = (trailCursor + trailLength - trailSize + 1) % trailLength;
  for (let i = 0; i < trailIndices.length; i++) {
    const path = paths[Number(simulation.omega[trailIndices[i]] >= 0)];
    let lastX = trail[firstFrame][2 * i];
    let lastY = trail[firstFrame][2 * i + 1];
    path.moveTo(lastX * scale, size - lastY * scale);
    for (let age = 1; age < trailSize; age++) {
      const position = trail[(firstFrame + age) % trailLength];
      const x = position[2 * i];
      const y = position[2 * i + 1];
      if (Math.abs(x - lastX) > simulation.width / 2 || Math.abs(y - lastY) > simulation.height / 2) {
        path.moveTo(x * scale, size - y * scale);
      } else {
        path.lineTo(x * scale, size - y * scale);
      }
      lastX = x;
      lastY = y;
    }
  }
  context.lineWidth = Math.max(0.7, size / Math.max(field.clientWidth, 1) * 0.8);
  context.globalAlpha = 0.48;
  for (let i = 0; i < paths.length; i++) {
    context.strokeStyle = memoryColors[i];
    context.stroke(paths[i]);
  }
  context.globalAlpha = 1;
}

function render() {
  const size = field.width;
  context.fillStyle = "#0b151b";
  context.fillRect(0, 0, size, size);
  if (fieldMode.value === "vorticity") renderVorticity(size);
  else {
    if (fieldMode.value === "trails" && simulation.model === "memory") renderTrails(size);
    renderParticles(size);
  }

  for (const [key, value] of Object.entries(simulation.order())) {
    const [meter, label] = measurements[key];
    meter.value = value;
    label.textContent = value.toFixed(2);
  }
  document.querySelector("#time").textContent = `t = ${(simulation.steps * simulation.dt).toFixed(1)}`;
}

function tick(timestamp) {
  elapsed += Math.min(timestamp - (previousTick ?? timestamp), 100);
  previousTick = timestamp;
  let advanced = false;
  while (elapsed >= 1000 / 60) {
    advance();
    elapsed -= 1000 / 60;
    advanced = true;
  }
  if (advanced) render();
  animationId = requestAnimationFrame(tick);
}

function syncPlayback() {
  cancelAnimationFrame(animationId);
  previousTick = undefined;
  elapsed = 0;
  if (running) animationId = requestAnimationFrame(tick);
  toggle.textContent = running ? "Pause" : "Run";
  stepButton.disabled = running;
  document.querySelector("#field-status").textContent = running ? "Running" : "Paused";
}

function syncStrength() {
  const isMemory = simulation.model === "memory";
  if (isMemory) simulation.setMemory(strength.valueAsNumber);
  else simulation.noise = strength.valueAsNumber;
  document.querySelector("#strength-value").textContent = strength.value;
}

function reset() {
  if (!seed.reportValidity()) return;
  const { parameters } = presets[select.value];
  simulation = new Simulation({ ...parameters, seed: seed.valueAsNumber });
  syncStrength();
  const stride = Math.max(1, Math.ceil(simulation.count / 512));
  trailIndices = Array.from({ length: Math.ceil(simulation.count / stride) }, (_, index) => index * stride);
  trail = Array.from({ length: trailLength }, () => new Float64Array(trailIndices.length * 2));
  trailCursor = trailLength - 1;
  trailSize = 0;
  recordTrail();
  render();
  syncPlayback();
}

function loadPreset() {
  const { description, parameters } = presets[select.value];
  const isMemory = parameters.model === "memory";
  document.querySelector("#preset-description").textContent = description;
  document.querySelector("#strength-label").textContent = isMemory ? "Memory time" : "Angular noise";
  strength.min = isMemory ? "1" : "0";
  strength.max = isMemory ? "100" : "6.25";
  strength.step = isMemory ? "0.5" : "0.05";
  strength.value = isMemory ? parameters.memory : parameters.noise;
  fieldMode.querySelector('[value="trails"]').disabled = !isMemory;
  fieldMode.value = select.value === "vortices" ? "trails" : "particles";
  syncLegend();
  if (!seed.validity.valid) seed.value = simulation?.seed ?? 1;
  reset();
}

function syncLegend() {
  const legend = document.querySelector("#legend");
  if (fieldMode.value === "particles" && presets[select.value].parameters.model !== "memory") {
    legend.textContent = "Color shows heading";
    return;
  }
  const clockwise = document.createElement("span");
  clockwise.style.color = memoryColors[0];
  clockwise.textContent = "Clockwise";
  const counterclockwise = document.createElement("span");
  counterclockwise.style.color = memoryColors[1];
  counterclockwise.textContent = "Counterclockwise";
  const quantity = fieldMode.value === "vorticity" ? "Local flow" : "Particle turning";
  legend.replaceChildren(quantity + " · ", clockwise, " / ", counterclockwise);
}

fieldMode.addEventListener("change", () => {
  syncLegend();
  render();
});
select.addEventListener("change", loadPreset);
strength.addEventListener("input", syncStrength);
seed.addEventListener("change", reset);
document.querySelector("#reset").addEventListener("click", reset);
toggle.addEventListener("click", () => {
  running = !running;
  syncPlayback();
});
stepButton.addEventListener("click", () => {
  advance();
  render();
});
loadPreset();
new ResizeObserver(() => {
  const pixels = Math.max(1, Math.round(field.clientWidth * Math.min(devicePixelRatio, 2)));
  field.width = pixels;
  field.height = pixels;
  render();
}).observe(field);
