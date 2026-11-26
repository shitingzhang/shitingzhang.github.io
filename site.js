"use strict";

const sections = [...document.querySelectorAll(".scene")];
const chapterLinks = [...document.querySelectorAll(".chapters a")];
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = window.matchMedia("(pointer: fine)");
const heroPhoto = document.querySelector(".hero-photo");

let activeSection = -1;
let scrollFrame = 0;

function updateActiveSection() {
  scrollFrame = 0;
  const center = window.innerHeight * 0.48;
  const index = sections.findIndex((section) => section.getBoundingClientRect().bottom > center);
  const nextSection = index === -1 ? sections.length - 1 : index;
  if (nextSection === activeSection) return;

  activeSection = nextSection;
  document.body.dataset.scene = sections[activeSection].id;
  chapterLinks.forEach((link, i) => {
    if (i === activeSection) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
  requestOrbitFrame();
}

function scheduleScrollUpdate() {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(updateActiveSection);
}

const navigationKeys = {
  ArrowDown: (index) => index + 1,
  ArrowUp: (index) => index - 1,
  PageDown: (index) => index + 1,
  PageUp: (index) => index - 1,
  Home: () => 0,
  End: () => sections.length - 1
};

document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  if (event.target instanceof Element && event.target.closest("input, button, textarea, select, [contenteditable]")) return;
  if (!Object.hasOwn(navigationKeys, event.key)) return;

  const index = navigationKeys[event.key](activeSection);
  if (index < 0 || index >= sections.length) return;
  event.preventDefault();
  const section = sections[index];
  if (location.hash !== "#" + section.id) history.pushState(null, "", "#" + section.id);
  section.scrollIntoView({ behavior: reducedMotion.matches ? "instant" : "smooth" });
});

window.addEventListener("scroll", scheduleScrollUpdate, { passive: true });
window.addEventListener("resize", scheduleScrollUpdate);
window.addEventListener("pageshow", scheduleScrollUpdate);

document.addEventListener("pointermove", (event) => {
  if (activeSection !== 0 || !finePointer.matches || reducedMotion.matches) return;
  heroPhoto.style.setProperty("--pan-x", (event.clientX / window.innerWidth - 0.5) * -16 + "px");
  heroPhoto.style.setProperty("--pan-y", (event.clientY / window.innerHeight - 0.5) * -16 + "px");
}, { passive: true });

const canvas = document.querySelector("#orbit-canvas");
const context = canvas.getContext("2d");
const modeButtons = [...document.querySelectorAll("[data-mode]")];
const tilt = document.querySelector("#tilt");
const angleOutput = document.querySelector(".tilt output");

const modes = {
  steady: { color: [119, 152, 255], speed: 0.65, spacing: 0.16, ripple: 0.07, tilt: 0.24 },
  resonance: { color: [187, 122, 255], speed: 1.35, spacing: 0.29, ripple: 0.38, tilt: 0.5 },
  wander: { color: [93, 236, 218], speed: 0.42, spacing: 0.53, ripple: 0.19, tilt: 0.76 }
};
const current = { ...modes.steady, color: [...modes.steady.color] };
const tau = Math.PI * 2;
let selectedMode = modes.steady;
let orbitFrame = 0;
let phase = 0;
let lastTime = 0;
let angle = 0;
let drag;

function setAngle(value) {
  tilt.value = String(Math.max(-90, Math.min(90, Math.round(value))));
  angleOutput.value = tilt.value + "°";
  requestOrbitFrame();
}

function requestOrbitFrame() {
  if (context && !orbitFrame && !document.hidden && (activeSection === 1 || lastTime === 0)) {
    orbitFrame = requestAnimationFrame(drawOrbit);
  }
}

function drawOrbit(now) {
  orbitFrame = 0;
  const motion = !reducedMotion.matches;
  const elapsed = motion && lastTime ? Math.min(32, now - lastTime) : 16;
  const blend = motion ? 1 - Math.exp(-elapsed / 150) : 1;
  lastTime = now;
  for (const key of ["speed", "spacing", "ripple", "tilt"]) {
    current[key] += (selectedMode[key] - current[key]) * blend;
  }
  current.color.forEach((value, i) => {
    current.color[i] += (selectedMode.color[i] - value) * blend;
  });
  const targetAngle = Number(tilt.value) * Math.PI / 180;
  angle += (targetAngle - angle) * blend;
  if (motion) phase += (elapsed / 1000) * current.speed;

  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const pixelWidth = Math.round(width * scale);
  const pixelHeight = Math.round(height * scale);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  context.setTransform(scale, 0, 0, scale, width * scale / 2, height * scale / 2);
  context.clearRect(-width / 2, -height / 2, width, height);

  const radius = Math.min(width, height) * 0.39;
  const rgb = current.color.map(Math.round).join(", ");
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, radius * 1.04);
  glow.addColorStop(0, "rgba(" + rgb + ", .16)");
  glow.addColorStop(1, "rgba(" + rgb + ", 0)");
  context.fillStyle = glow;
  context.fillRect(-radius, -radius, radius * 2, radius * 2);

  for (let i = 0; i < 6; i++) {
    const size = radius * (0.69 + i * 0.058);
    const minor = size * (0.39 + i * 0.043 + current.ripple * (0.18 + 0.14 * Math.sin(phase + i)));
    const rotation = angle - 0.68 + (i - 2.5) * current.spacing + Math.sin(phase * 0.38 + i * 0.48) * current.tilt;
    const point = phase * (i % 2 === 0 ? 1 : -0.8) + i * 1.18;
    context.save();
    context.rotate(rotation);

    context.beginPath();
    context.ellipse(0, 0, size, minor, 0, 0, tau);
    context.strokeStyle = "rgba(" + rgb + ", " + (0.23 + 0.067 * i) + ")";
    context.lineWidth = i === 5 ? 1.35 : 1;
    context.stroke();

    context.beginPath();
    context.ellipse(0, 0, size, minor, 0, point - 0.20, point);
    context.strokeStyle = "rgba(" + rgb + ", .92)";
    context.lineWidth = 1.7;
    context.stroke();

    context.beginPath();
    context.arc(size * Math.cos(point), minor * Math.sin(point), i === 5 ? 3 : 2, 0, tau);
    context.fillStyle = "#f0f4ff";
    if (i === 5) {
      context.shadowColor = "rgb(" + rgb + ")";
      context.shadowBlur = 15;
    }
    context.fill();
    context.restore();
  }

  const core = context.createRadialGradient(0, 0, 1, 0, 0, radius * 0.16);
  core.addColorStop(0, "#ffffff");
  core.addColorStop(.15, "rgb(" + rgb + ")");
  core.addColorStop(1, "rgba(" + rgb + ", 0)");
  context.fillStyle = core;
  context.fillRect(-radius * .16, -radius * .16, radius * .32, radius * .32);

  if (motion && activeSection === 1) requestOrbitFrame();
}

if (context) {
  document.querySelector(".lab-controls").hidden = false;

  modeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      selectedMode = modes[button.dataset.mode];
      modeButtons.forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
      requestOrbitFrame();
    });
  });

  tilt.addEventListener("input", () => setAngle(tilt.value));

  canvas.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, angle: Number(tilt.value) };
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener("pointermove", (event) => {
    if (drag?.id !== event.pointerId) return;
    setAngle(drag.angle + (event.clientX - drag.x) * 180 / canvas.clientWidth);
  });

  canvas.addEventListener("lostpointercapture", () => { drag = undefined; });
  new ResizeObserver(requestOrbitFrame).observe(canvas);
  document.addEventListener("visibilitychange", requestOrbitFrame);
  reducedMotion.addEventListener("change", () => {
    heroPhoto.style.removeProperty("--pan-x");
    heroPhoto.style.removeProperty("--pan-y");
    requestOrbitFrame();
  });
}

document.body.classList.add("ready");
updateActiveSection();
