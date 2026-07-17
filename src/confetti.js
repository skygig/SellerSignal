/** Confetti burst for a passing niche — tiny canvas animation, no deps. */
(() => {
  "use strict";

  const WLS = globalThis.WLS;

  const COLORS = [
    "#b4530a",
    "#1a7f4e",
    "#3f5cc8",
    "#e0a71c",
    "#d95d84",
    "#5cb8d6",
  ];
  const COUNT = 180;
  const DURATION_MS = 7000;

  function confetti() {
    const canvas = document.createElement("canvas");
    canvas.style.cssText =
      "position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;pointer-events:none;";
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    document.documentElement.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    const particles = Array.from({ length: COUNT }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * canvas.height * 0.4,
      w: 6 + Math.random() * 6,
      h: 8 + Math.random() * 8,
      vx: -1.5 + Math.random() * 3,
      vy: 2 + Math.random() * 4,
      rot: Math.random() * Math.PI * 2,
      vr: -0.15 + Math.random() * 0.3,
      color: COLORS[(Math.random() * COLORS.length) | 0],
    }));

    const start = performance.now();

    function frame(now) {
      const t = now - start;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // fade everything out over the last 20% of the animation
      ctx.globalAlpha =
        t > DURATION_MS * 0.8
          ? Math.max(0, 1 - (t - DURATION_MS * 0.8) / (DURATION_MS * 0.2))
          : 1;

      let visible = 0;
      for (const p of particles) {
        p.x += p.vx + Math.sin((t + p.y) / 300); // gentle sway
        p.y += p.vy;
        p.rot += p.vr;
        if (p.y < canvas.height + 30) visible++;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }

      if (t < DURATION_MS && visible > 0) requestAnimationFrame(frame);
      else canvas.remove();
    }
    requestAnimationFrame(frame);
  }

  WLS.ui = Object.assign(WLS.ui || {}, { confetti });
})();
