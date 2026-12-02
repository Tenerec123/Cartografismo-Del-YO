const pages = [
  { code: "P320", title: "Maricarmen, en prensa", category: "PRENSA / RECORTES", href: "ejercicios/P320.html", action: "VER RECORTES" },
  { code: "P83", title: "Celestina y Doofenshmirtz", category: "FOTOS / DÍPTICO", href: "ejercicios/P83.html", action: "VER FOTOS" },
  { code: "P324", title: "Máximo San Juan", category: "VIÑETA / HUMOR", href: "ejercicios/P324.html", action: "VER VIÑETA" },
  { code: "P318", title: "Juan 5:4", category: "TEXTO / VARIANTES", href: "ejercicios/P318.html", action: "VER EJERCICIO" },
  { code: "P330", title: "Anuncios", category: "PUBLICIDAD / ARCHIVO", href: "ejercicios/P330.html", action: "VER ANUNCIOS" },
];

const track = document.querySelector("[data-carousel-track]");
const stage = document.querySelector("[data-carousel-stage]");
const counter = document.querySelector(".carousel-counter");
const progress = document.querySelector("[data-progress]");
const previousButton = document.querySelector("[data-previous]");
const nextButton = document.querySelector("[data-next]");
const rotationButton = document.querySelector("[data-toggle-rotation]");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let currentIndex = 0;
let autoplayId;
let animationFrameId = null;
let dragOffset = 0;
let cardStride = 0;
let pointerStartX = null;
let pendingDragDelta = 0;
let lastPointerX = null;
let lastPointerAt = 0;
let pointerVelocity = 0;
let rotationPaused = false;
let isDragging = false;
let suppressNextCardClick = false;
const cardSlots = [-2, -1, 0, 1, 2];
const cardGap = 24;

function createCards() {
  track.innerHTML = cardSlots.map((slot) => `
    <a
      class="exercise-card"
      draggable="false"
      data-slot="${slot}"
    >
      <span class="exercise-meta"></span>
      <span class="exercise-number" aria-hidden="true"></span>
      <span class="exercise-name"></span>
      <span class="exercise-action">EJERCICIO EN PREPARACIÓN <span aria-hidden="true">↗</span></span>
    </a>
  `).join("");
}

function wrapIndex(index) {
  return (index % pages.length + pages.length) % pages.length;
}

function measureStride() {
  const firstCard = track.querySelector(".exercise-card");
  cardStride = firstCard ? firstCard.offsetWidth + cardGap : 320;
  return cardStride;
}

function updateCards() {
  track.querySelectorAll(".exercise-card").forEach((card) => {
    const slot = Number(card.dataset.slot);
    const page = pages[wrapIndex(currentIndex + slot)];
    const isPrimary = Math.abs(slot) <= 1;

    card.href = page.href;
    card.setAttribute("aria-label", `${page.code}: ${page.title}`);
    card.querySelector(".exercise-meta").innerHTML = `<span>${page.category}</span><span>${String(wrapIndex(currentIndex + slot) + 1).padStart(2, "0")} / ${String(pages.length).padStart(2, "0")}</span>`;
    card.querySelector(".exercise-number").textContent = page.code;
    card.querySelector(".exercise-name").textContent = page.title;
    card.querySelector(".exercise-action").innerHTML = `${page.action || "EJERCICIO EN PREPARACIÓN"} <span aria-hidden="true">↗</span>`;
    card.tabIndex = isPrimary ? 0 : -1;
    card.setAttribute("aria-hidden", String(!isPrimary));
    card.setAttribute("aria-current", slot === 0 ? "page" : "false");
    card.dataset.active = String(slot === 0);
    card.style.pointerEvents = isPrimary ? "auto" : "none";
  });

  positionCards();
}

function positionCards() {
  const stride = cardStride || measureStride();
  track.querySelectorAll(".exercise-card").forEach((card) => {
    const slot = Number(card.dataset.slot);
    card.style.zIndex = String(3 - Math.abs(slot));
    card.style.setProperty("--card-offset", `${slot * stride + dragOffset}px`);
    card.style.setProperty("--card-scale", slot === 0 ? "1" : "0.96");
  });
}

function updateStatus() {
  counter.innerHTML = `${String(currentIndex + 1).padStart(2, "0")} <i>/</i> ${String(pages.length).padStart(2, "0")}`;
  progress.style.transform = `scaleX(${(currentIndex + 1) / pages.length})`;
}

function normalizeDragOffset() {
  const stride = cardStride || measureStride();
  let shifted = false;

  while (dragOffset <= -stride) {
    dragOffset += stride;
    currentIndex = wrapIndex(currentIndex + 1);
    shifted = true;
  }

  while (dragOffset >= stride) {
    dragOffset -= stride;
    currentIndex = wrapIndex(currentIndex - 1);
    shifted = true;
  }

  if (shifted) {
    updateCards();
    updateStatus();
  }
  return shifted;
}

function cancelMotion() {
  if (animationFrameId !== null) {
    window.cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }
  stage.classList.remove("is-spinning");
}

function finishAtOffset(targetOffset, indexChange) {
  dragOffset = targetOffset;
  currentIndex = wrapIndex(currentIndex + indexChange);
  dragOffset = 0;
  stage.classList.remove("is-spinning");
  updateCards();
  updateStatus();
}

function animateToOffset(targetOffset, indexChange, duration = 420) {
  cancelMotion();

  if (reducedMotion.matches) {
    finishAtOffset(targetOffset, indexChange);
    return;
  }

  const startOffset = dragOffset;
  const startTime = performance.now();
  stage.classList.add("is-spinning");

  function animate(now) {
    const progress = Math.min((now - startTime) / duration, 1);
    const easedProgress = 1 - Math.pow(1 - progress, 3);
    dragOffset = startOffset + (targetOffset - startOffset) * easedProgress;
    positionCards();

    if (progress < 1) {
      animationFrameId = window.requestAnimationFrame(animate);
      return;
    }

    animationFrameId = null;
    finishAtOffset(targetOffset, indexChange);
  }

  animationFrameId = window.requestAnimationFrame(animate);
}

function showPage(direction, steps = 1) {
  if (pointerStartX !== null || animationFrameId !== null) return;
  const stride = cardStride || measureStride();
  animateToOffset(dragOffset - direction * steps * stride, direction * steps, 180);
}

function stopAutoplay() {
  window.clearInterval(autoplayId);
}

function startAutoplay() {
  stopAutoplay();
  if (rotationPaused || reducedMotion.matches || document.hidden || stage.matches(":hover") || stage.contains(document.activeElement)) return;
  autoplayId = window.setInterval(() => showPage(1), 5200);
}

function spinWithInertia(initialVelocity) {
  cancelMotion();

  const friction = 5;
  const stride = cardStride || measureStride();
  if (reducedMotion.matches || Math.abs(initialVelocity) < 55) {
    const steps = Math.round(-dragOffset / stride);
    animateToOffset(-steps * stride, steps, 320);
    return;
  }

  let velocity = initialVelocity;
  let lastTime = performance.now();
  let elapsed = 0;
  stage.classList.add("is-spinning");

  function coast(now) {
    const deltaTime = Math.min((now - lastTime) / 1000, 0.05);
    const decay = Math.exp(-friction * deltaTime);
    lastTime = now;
    elapsed += deltaTime;
    dragOffset += (velocity / friction) * (1 - decay);
    velocity *= decay;
    normalizeDragOffset();
    positionCards();

    if (Math.abs(velocity) > 25 && elapsed < 2.2) {
      animationFrameId = window.requestAnimationFrame(coast);
      return;
    }

    animationFrameId = null;
    const steps = Math.round(-dragOffset / stride);
    const snapDuration = Math.max(220, Math.min(520, Math.abs(-steps * stride - dragOffset) * 1.2));
    animateToOffset(-steps * stride, steps, snapDuration);
  }

  animationFrameId = window.requestAnimationFrame(coast);
}

createCards();
measureStride();
updateCards();
updateStatus();
startAutoplay();

previousButton.addEventListener("click", () => {
  showPage(-1);
  startAutoplay();
});

nextButton.addEventListener("click", () => {
  showPage(1);
  startAutoplay();
});

rotationButton.addEventListener("click", () => {
  rotationPaused = !rotationPaused;
  rotationButton.setAttribute("aria-pressed", String(rotationPaused));
  rotationButton.setAttribute("aria-label", rotationPaused ? "Reanudar rotación" : "Pausar rotación");
  startAutoplay();
});

stage.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "mouse" && event.button !== 0) return;
  cancelMotion();
  pointerStartX = event.clientX;
  pendingDragDelta = 0;
  lastPointerX = event.clientX;
  lastPointerAt = performance.now();
  pointerVelocity = 0;
  isDragging = false;
  stopAutoplay();
});

window.addEventListener("pointermove", (event) => {
  if (pointerStartX === null) return;
  const distance = event.clientX - pointerStartX;
  const now = performance.now();
  const elapsed = now - lastPointerAt;
  const pointerDeltaX = event.clientX - lastPointerX;

  if (elapsed > 0) {
    const instantaneousVelocity = Math.max(-3200, Math.min(3200, pointerDeltaX / (elapsed / 1000)));
    pointerVelocity = pointerVelocity * 0.65 + instantaneousVelocity * 0.35;
  }

  pendingDragDelta += pointerDeltaX;
  lastPointerX = event.clientX;
  lastPointerAt = now;

  if (!isDragging && Math.abs(distance) < 8) return;

  if (!isDragging) {
    isDragging = true;
    stage.classList.add("is-dragging");
    if (stage.setPointerCapture) stage.setPointerCapture(event.pointerId);
    dragOffset += pendingDragDelta;
    pendingDragDelta = 0;
  } else {
    dragOffset += pointerDeltaX;
  }
  normalizeDragOffset();
  positionCards();
  event.preventDefault();
});

function finishDrag(event) {
  if (pointerStartX === null) return;

  const didDrag = isDragging;
  const pauseDuration = Math.max(0, performance.now() - lastPointerAt) / 1000;
  const releaseVelocity = pointerVelocity * Math.exp(-3 * pauseDuration);
  pointerStartX = null;
  pendingDragDelta = 0;
  lastPointerX = null;
  isDragging = false;

  if (didDrag) {
    suppressNextCardClick = true;
    window.setTimeout(() => {
      suppressNextCardClick = false;
    }, 350);
    stage.classList.remove("is-dragging");
    spinWithInertia(releaseVelocity);
  } else {
    const steps = Math.round(-dragOffset / (cardStride || measureStride()));
    animateToOffset(-steps * (cardStride || measureStride()), steps, 240);
  }

  startAutoplay();
}

window.addEventListener("pointerup", finishDrag);

stage.addEventListener("click", (event) => {
  if (!suppressNextCardClick) return;
  const card = event.target.closest(".exercise-card");
  if (!card) return;
  event.preventDefault();
  event.stopPropagation();
  suppressNextCardClick = false;
}, true);

window.addEventListener("pointercancel", () => {
  if (pointerStartX === null) return;
  const didDrag = isDragging;
  pointerStartX = null;
  pendingDragDelta = 0;
  lastPointerX = null;
  isDragging = false;
  stage.classList.remove("is-dragging");
  if (didDrag) {
    spinWithInertia(0);
  } else {
    const stride = cardStride || measureStride();
    const steps = Math.round(-dragOffset / stride);
    animateToOffset(-steps * stride, steps, 240);
  }
  startAutoplay();
});

window.addEventListener("resize", () => {
  const previousStride = cardStride;
  measureStride();
  if (previousStride > 0) dragOffset *= cardStride / previousStride;
  normalizeDragOffset();
  updateCards();
});

stage.addEventListener("dragstart", (event) => {
  if (event.target.closest(".exercise-card")) event.preventDefault();
});

stage.addEventListener("mouseenter", stopAutoplay);
stage.addEventListener("mouseleave", startAutoplay);
stage.addEventListener("focusin", stopAutoplay);
stage.addEventListener("focusout", (event) => {
  if (!stage.contains(event.relatedTarget)) startAutoplay();
});

document.addEventListener("visibilitychange", startAutoplay);
reducedMotion.addEventListener("change", startAutoplay);
