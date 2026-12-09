// Footer year
document.getElementById("year").textContent = new Date().getFullYear();

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Scroll fade and push back ----------
const blocks = document.querySelectorAll(".hero, section, footer");
const limit = (n) => Math.min(Math.max(n, 0), 1);

function animate() {
  const screen = window.innerHeight;

  blocks.forEach((block) => {
    const top = block.offsetTop - window.scrollY;
    const height = block.offsetHeight;
    const bottom = top + height;

    const enter = limit((screen - top) / Math.min(screen * 0.35, height));
    const exit = limit(1 - bottom / Math.min(screen * 0.6, height));

    block.style.opacity = enter * (1 - exit);
    block.style.translate = `0 ${(1 - enter) * 80}px`;
    block.style.scale = 1 - exit * 0.2 - (1 - enter) * 0.05;
  });
}

if (!reduceMotion) {
  let waiting = false;

  window.addEventListener("scroll", () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => {
      animate();
      waiting = false;
    });
  });

  window.addEventListener("resize", animate);
  window.addEventListener("load", animate);
  animate();
}

// ---------- Background stars + email explosion ----------
(() => {
  const canvas = document.createElement("canvas");
  canvas.id = "dots";
  document.body.prepend(canvas);
  const ctx = canvas.getContext("2d");

  const MAX_MOVE = 5;       // cursor drift in pixels
  const GATHER_TIME = 1800; // stars flying to the button (ms)
  const WAIT_TIME = 1000;   // explosion, then Gmail (ms)

  let stars = [];
  let mode = "idle"; // idle -> gather -> explode -> done
  let startTime = 0;
  let url = "";
  let center = { x: 0, y: 0 };
  let targetX = 0, targetY = 0, currentX = 0, currentY = 0;

  function createStars() {
    if (mode !== "idle") return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * ratio;
    canvas.height = window.innerHeight * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const count = Math.floor((window.innerWidth * window.innerHeight) / 9000);
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      size: Math.random() * 3 + 3,
      opacity: Math.random() * 0.5 + 0.2,
    }));
  }

  function drawStar(x, y, size, opacity) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const radius = i % 2 === 0 ? size : size * 0.4;
      const angle = (Math.PI / 5) * i - Math.PI / 2;
      ctx.lineTo(x + radius * Math.cos(angle), y + radius * Math.sin(angle));
    }
    ctx.closePath();
    ctx.fillStyle = `rgba(255, 255, 255, ${opacity})`;
    ctx.fill();
  }

  function drawGlow(radius, alpha) {
    const glow = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, radius);
    glow.addColorStop(0, `rgba(255, 220, 200, ${alpha})`);
    glow.addColorStop(0.4, `rgba(240, 112, 90, ${alpha * 0.7})`);
    glow.addColorStop(1, "rgba(240, 112, 90, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  }

  function draw(now) {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    const elapsed = Math.max(0, now - startTime);

    if (mode === "idle") {
      currentX += (targetX - currentX) * 0.08;
      currentY += (targetY - currentY) * 0.08;
      stars.forEach((s) => drawStar(s.x + currentX, s.y + currentY, s.size, s.opacity));
    }

    if (mode === "gather") {
      const t = Math.min(elapsed / GATHER_TIME, 1);
      drawGlow(20 + 90 * t, t);

      stars.forEach((s) => {
        const local = Math.min(Math.max((t - s.delay) / (1 - s.delay), 0), 1);
        const pull = local * local * local;

        const dx = center.x - s.fromX;
        const dy = center.y - s.fromY;
        const length = Math.hypot(dx, dy) || 1;
        const curve = Math.sin(pull * Math.PI) * s.bend;

        const x = s.fromX + dx * pull - (dy / length) * curve;
        const y = s.fromY + dy * pull + (dx / length) * curve;

        // light trail
        const tail = pull * (1 - pull) * 0.4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - dx * tail, y - dy * tail);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        drawStar(x, y, s.size * (1 - pull * 0.5), Math.min(s.opacity + local, 1));
      });

      if (t === 1) {
        mode = "explode";
        startTime = now;
        stars.forEach((s) => {
          const angle = Math.random() * Math.PI * 2;
          const speed = 200 + Math.random() * 700;
          s.vx = Math.cos(angle) * speed;
          s.vy = Math.sin(angle) * speed;
        });
      }
    } else if (mode === "explode") {
      const t = Math.min(elapsed / WAIT_TIME, 1);
      drawGlow(100 + 600 * t, 1 - t);
      stars.forEach((s) => {
        drawStar(center.x + s.vx * t, center.y + s.vy * t, s.size * (1 + t), 1 - t);
      });

      if (t === 1) {
        mode = "done";
        window.location.href = url; // go to Gmail
      }
    }

    requestAnimationFrame(draw);
  }

  const button = document.querySelector("#contact .pill");

  button?.addEventListener("click", (e) => {
    if (reduceMotion) return;
    e.preventDefault();
    if (mode !== "idle") return;

    const box = button.getBoundingClientRect();
    center = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    stars.forEach((s) => {
      s.fromX = s.x + currentX;
      s.fromY = s.y + currentY;
      s.delay = Math.random() * 0.6;
      s.bend = (Math.random() - 0.5) * 80;
    });

    url = button.href;
    canvas.style.zIndex = "100";
    startTime = performance.now();
    mode = "gather";
  });

  window.addEventListener("pointermove", (e) => {
    targetX = (e.clientX / window.innerWidth - 0.5) * 2 * MAX_MOVE;
    targetY = (e.clientY / window.innerHeight - 0.5) * 2 * MAX_MOVE;
  });

  window.addEventListener("resize", createStars);

  // reset the stars if the visitor presses Back
  window.addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    mode = "idle";
    canvas.style.zIndex = "";
    createStars();
  });

  createStars();
  requestAnimationFrame(draw);
})();
<script async src="//www.instagram.com/embed.js"></script>