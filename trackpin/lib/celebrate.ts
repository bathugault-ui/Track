/**
 * Petites célébrations aux moments clés (master validé, paiement reçu, nouvelle version envoyée).
 * Purement décoratives : rien n'est annoncé aux lecteurs d'écran, et rien ne s'affiche si le
 * téléphone demande de réduire les animations.
 */

const COLORS = ["#FF4D1C", "#FF7A45", "#4B2582", "#7DD3FC", "#C6F36B", "#F2C94C"];

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

let confettiRunning = false;

/** Pluie de confettis aux couleurs de .wave, une seule fois, environ 2,5 s. */
export function launchConfetti(origin?: { x: number; y: number }) {
  if (typeof document === "undefined" || prefersReducedMotion() || confettiRunning) return;
  confettiRunning = true;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.celebration = "confetti";
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "9999" });
  document.body.appendChild(canvas);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = window.innerWidth;
  const H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    confettiRunning = false;
    return;
  }
  ctx.scale(dpr, dpr);
  const ox = origin?.x ?? W / 2;
  const oy = origin?.y ?? H * 0.35;
  const count = W < 640 ? 90 : 140;
  const parts = Array.from({ length: count }, () => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9;
    const speed = 7 + Math.random() * 9;
    return {
      x: ox,
      y: oy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      w: 6 + Math.random() * 6,
      h: 3 + Math.random() * 5,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.35,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      round: Math.random() < 0.3,
    };
  });
  const start = performance.now();
  const DURATION = 2600;
  const frame = (now: number) => {
    const t = now - start;
    ctx.clearRect(0, 0, W, H);
    const fade = t > DURATION - 600 ? Math.max(0, (DURATION - t) / 600) : 1;
    for (const p of parts) {
      p.vy += 0.32;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.round) {
        ctx.beginPath();
        ctx.arc(0, 0, p.h, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 2)) + 1);
      ctx.restore();
    }
    if (t < DURATION) requestAnimationFrame(frame);
    else {
      canvas.remove();
      confettiRunning = false;
    }
  };
  requestAnimationFrame(frame);
}

/** Petit avion en papier qui s'envole depuis un bouton (nouvelle version envoyée). */
export function flyPaperPlane(from?: Element | null) {
  if (typeof document === "undefined" || prefersReducedMotion()) return;
  const rect = from?.getBoundingClientRect();
  const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const y = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  el.dataset.celebration = "plane";
  Object.assign(el.style, {
    position: "fixed",
    left: `${x - 18}px`,
    top: `${y - 18}px`,
    width: "36px",
    height: "36px",
    pointerEvents: "none",
    zIndex: "9999",
    color: "#FF4D1C",
  });
  el.innerHTML =
    '<svg viewBox="0 0 24 24" width="36" height="36" fill="currentColor" stroke="#0B0B0C" stroke-width="1" stroke-linejoin="round"><path d="M22 2 2 9.5l7.5 3L22 2Z"/><path d="M22 2 9.5 12.5 12.5 22 22 2Z" fill="#FF7A45"/></svg>';
  document.body.appendChild(el);
  const dx = Math.min(window.innerWidth - x + 40, 260);
  const anim = el.animate(
    [
      { transform: "translate(0,0) rotate(0deg) scale(0.6)", opacity: 0 },
      { transform: "translate(10px,-14px) rotate(-8deg) scale(1)", opacity: 1, offset: 0.15 },
      { transform: `translate(${dx * 0.45}px,-60px) rotate(6deg) scale(1)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px,-${Math.min(y + 40, 220)}px) rotate(-14deg) scale(0.7)`, opacity: 0 },
    ],
    { duration: 1300, easing: "cubic-bezier(0.4, 0, 0.2, 1)" }
  );
  anim.onfinish = () => el.remove();
  anim.oncancel = () => el.remove();
}
