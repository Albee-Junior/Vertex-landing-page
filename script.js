/* ============================================================
   UTILITIES
   ============================================================ */
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeOutExpo = (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));
const prefersReduced = window.matchMedia(
  "(prefers-reduced-motion: reduce)",
).matches;

document.documentElement.classList.remove("no-js");
document.documentElement.classList.add("js");

/* Generic "animate on view" helper */
function animateOnView(el, cb, duration = 1200) {
  if (!el) return;
  if (prefersReduced) {
    cb(1);
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        (function tick(now) {
          const t = clamp((now - start) / duration, 0, 1);
          cb(t);
          if (t < 1) requestAnimationFrame(tick);
        })(performance.now());
      });
    },
    { threshold: 0.3 },
  );

  io.observe(el);
}

/* ============================================================
   1. NAVIGATION
   ============================================================ */
(function navigation() {
  const nav = $("#nav");
  const toggle = $("#navToggle");
  const links = $("#navLinks");

  toggle.addEventListener("click", () => {
    const open = nav.classList.toggle("nav--open");
    toggle.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("is-locked", open);
  });

  // Close drawer when a link is tapped
  $$("a", links).forEach((a) => {
    a.addEventListener("click", () => {
      nav.classList.remove("nav--open");
      toggle.setAttribute("aria-expanded", "false");
      document.body.classList.remove("is-locked");
    });
  });

  // Header state on scroll
  let lastY = 0;
  const onScroll = () => {
    const y = window.scrollY;
    nav.classList.toggle("is-scrolled", y > 24);
    lastY = y;
  };
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  // Close on escape
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("nav--open")) {
      nav.classList.remove("nav--open");
      toggle.setAttribute("aria-expanded", "false");
      document.body.classList.remove("is-locked");
    }
  });
})();

/* ============================================================
   2. SCROLL REVEAL
   ============================================================ */
(function reveal() {
  const els = $$(".reveal");
  if (!els.length) return;

  if (prefersReduced) {
    els.forEach((e) => e.classList.add("in"));
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -60px 0px" },
  );

  els.forEach((el) => io.observe(el));
})();

/* ============================================================
   3. COUNTERS
   ============================================================ */
(function counters() {
  $$("[data-count]").forEach((el) => {
    const target = parseFloat(el.dataset.count);
    const suffix = el.dataset.suffix || "";
    const prefix = el.dataset.prefix || "";
    const decimals = parseInt(el.dataset.decimals || "0", 10);

    animateOnView(
      el,
      (t) => {
        const value = target * easeOutExpo(t);
        el.textContent =
          prefix +
          value.toLocaleString("en-US", {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
          }) +
          suffix;
      },
      1700,
    );
  });
})();

/* ============================================================
   4. HERO — 3D PARTICLE SPHERE (pure canvas, no libraries)
   ============================================================ */
(function hero3D() {
  const canvas = $("#heroCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  let W = 0,
    H = 0,
    DPR = 1;
  let points = [];
  let edges = [];
  let rotY = 0,
    rotX = 0;
  let targetRotX = 0,
    targetRotY = 0;
  let pointerX = 0,
    pointerY = 0;
  let visible = true;
  let rafId = null;

  /* ---- Build a Fibonacci sphere ---- */
  function buildSphere(count) {
    points = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const radius = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * i;
      points.push({
        x: Math.cos(theta) * radius,
        y: y,
        z: Math.sin(theta) * radius,
      });
    }

    /* Pre-compute neighbour edges (distances are rotation-invariant) */
    edges = [];
    const threshold = 0.46;
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const dx = points[i].x - points[j].x;
        const dy = points[i].y - points[j].y;
        const dz = points[i].z - points[j].z;
        if (dx * dx + dy * dy + dz * dz < threshold * threshold) {
          edges.push([i, j]);
        }
      }
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, rect.width);
    H = Math.max(1, rect.height);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    const count = W < 620 ? 130 : 220;
    buildSphere(count);
  }

  const projected = [];

  function draw(time) {
    if (!visible) return;

    ctx.clearRect(0, 0, W, H);

    const cx = W * 0.5;
    const cy = H * 0.5;
    const R = Math.min(W, H) * (W < 620 ? 0.4 : 0.34);
    const FOV = 900;

    // Smooth rotation
    rotY += 0.0032;
    rotX += (targetRotX - rotX) * 0.045;
    const rx = rotX + Math.sin(time * 0.0004) * 0.18;
    const ry = rotY + pointerX * 0.5;

    const cosY = Math.cos(ry),
      sinY = Math.sin(ry);
    const cosX = Math.cos(rx),
      sinX = Math.sin(rx);

    /* Project all points */
    projected.length = 0;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];

      const x1 = p.x * cosY + p.z * sinY;
      const z1 = -p.x * sinY + p.z * cosY;

      const y1 = p.y * cosX - z1 * sinX;
      const z2 = p.y * sinX + z1 * cosX;

      const zz = z2 * R;
      const persp = FOV / (FOV + zz);

      projected.push({
        x: cx + x1 * R * persp,
        y: cy + y1 * R * persp,
        z: z2,
        s: persp,
      });
    }

    /* Edges */
    ctx.lineWidth = 1;
    for (let e = 0; e < edges.length; e++) {
      const a = projected[edges[e][0]];
      const b = projected[edges[e][1]];

      const depth = (a.z + b.z) * 0.5; // -1 (back) .. 1 (front)
      const alpha = 0.03 + (depth + 1) * 0.5 * 0.2;

      ctx.strokeStyle = `rgba(94, 231, 245, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    /* Points */
    for (let i = 0; i < projected.length; i++) {
      const p = projected[i];
      const depth = (p.z + 1) * 0.5; // 0..1
      const alpha = 0.1 + depth * 0.85;
      const radius = (0.7 + depth * 1.9) * p.s;

      // Front points glow cyan → violet
      const hue = 190 + depth * 60;
      ctx.fillStyle = `hsla(${hue}, 95%, ${60 + depth * 15}%, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    /* Core glow */
    const grd = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.9);
    grd.addColorStop(0, "rgba(79, 140, 255, 0.10)");
    grd.addColorStop(0.55, "rgba(168, 85, 247, 0.045)");
    grd.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.9, 0, Math.PI * 2);
    ctx.fill();

    rafId = requestAnimationFrame(draw);
  }

  /* ---- Init ---- */
  resize();
  window.addEventListener("resize", () => {
    cancelAnimationFrame(rafId);
    resize();
    rafId = requestAnimationFrame(draw);
  });

  /* Pause when off-screen */
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        visible = entry.isIntersecting;
        if (visible) {
          cancelAnimationFrame(rafId);
          rafId = requestAnimationFrame(draw);
        } else {
          cancelAnimationFrame(rafId);
        }
      });
    },
    { threshold: 0.02 },
  );
  io.observe(canvas);

  /* Pointer parallax */
  window.addEventListener(
    "pointermove",
    (e) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      pointerX = nx * 0.35;
      targetRotX = ny * 0.45;
    },
    { passive: true },
  );

  rafId = requestAnimationFrame(draw);
})();

/* ============================================================
   5. CANVAS CHART ENGINE
   ============================================================ */
function setupCanvas(canvas) {
  const ctx = canvas.getContext("2d");
  let w = 0,
    h = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, rect.width);
    h = Math.max(1, rect.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  window.addEventListener("resize", () => {
    resize();
    draw(1);
  });

  let draw = () => {};

  return {
    ctx,
    get w() {
      return w;
    },
    get h() {
      return h;
    },
    resize,
    setDraw(fn) {
      draw = fn;
    },
    redraw(p = 1) {
      draw(p);
    },
  };
}

/* ---------- 5a. AREA CHART ---------- */
(function areaChart() {
  const canvas = $("#chartArea");
  if (!canvas) return;

  const c = setupCanvas(canvas);
  const ctx = c.ctx;

  const actual = [42, 48, 45, 58, 64, 61, 72, 78, 75, 88, 96, 104];
  const forecast = [50, 54, 58, 62, 70, 76, 82, 90, 96, 104, 114, 124];

  function draw(progress = 1) {
    const w = c.w,
      h = c.h;
    const padL = 8,
      padR = 8,
      padT = 14,
      padB = 22;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.clearRect(0, 0, w, h);

    const all = actual.concat(forecast);
    const max = Math.max(...all) * 1.12;
    const min = 0;
    const span = max - min;

    const X = (i) => padL + (i / (actual.length - 1)) * plotW;
    const Y = (v) => padT + plotH - ((v - min) / span) * plotH;

    /* Grid lines */
    ctx.strokeStyle = "rgba(255,255,255,0.055)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padT + (i / 4) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
    }

    /* Clip for reveal */
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, 0, plotW * progress + 2, h);
    ctx.clip();

    /* Forecast (dashed) */
    ctx.beginPath();
    forecast.forEach((v, i) => {
      const x = X(i),
        y = Y(v);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.strokeStyle = "rgba(168, 85, 247, 0.65)";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    /* Actual — area fill */
    ctx.beginPath();
    ctx.moveTo(X(0), Y(actual[0]));
    actual.forEach((v, i) => ctx.lineTo(X(i), Y(v)));
    ctx.lineTo(X(actual.length - 1), padT + plotH);
    ctx.lineTo(X(0), padT + plotH);
    ctx.closePath();

    const fill = ctx.createLinearGradient(0, padT, 0, padT + plotH);
    fill.addColorStop(0, "rgba(94, 231, 245, 0.34)");
    fill.addColorStop(0.6, "rgba(79, 140, 255, 0.12)");
    fill.addColorStop(1, "rgba(79, 140, 255, 0)");
    ctx.fillStyle = fill;
    ctx.fill();

    /* Actual — stroke */
    ctx.beginPath();
    actual.forEach((v, i) => {
      const x = X(i),
        y = Y(v);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.strokeStyle = "#5EE7F5";
    ctx.lineWidth = 2.6;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.shadowColor = "rgba(94, 231, 245, 0.8)";
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.restore();

    /* End dot */
    if (progress > 0.98) {
      const lx = X(actual.length - 1);
      const ly = Y(actual[actual.length - 1]);

      ctx.beginPath();
      ctx.arc(lx, ly, 9, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(94, 231, 245, 0.16)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(lx, ly, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = "#5EE7F5";
      ctx.shadowColor = "#5EE7F5";
      ctx.shadowBlur = 16;
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    /* X axis labels */
    ctx.fillStyle = "rgba(138,152,176,0.62)";
    ctx.font = "600 10px Inter, sans-serif";
    ctx.textAlign = "center";
    ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"].forEach(
      (m, i) => {
        if (i % 2 === 0) ctx.fillText(m, X(i), h - 6);
      },
    );
  }

  c.setDraw(draw);
  draw(0);

  animateOnView(canvas, (t) => draw(easeOutCubic(t)), 1500);
})();

/* ---------- 5b. BAR CHART ---------- */
(function barChart() {
  const canvas = $("#chartBars");
  if (!canvas) return;

  const c = setupCanvas(canvas);
  const ctx = c.ctx;

  const data = [68, 54, 82, 46, 74, 60];
  const colors = [
    "#5EE7F5",
    "#4F8CFF",
    "#A855F7",
    "#34E5A0",
    "#5EE7F5",
    "#4F8CFF",
  ];

  function draw(progress = 1) {
    const w = c.w,
      h = c.h;
    const padB = 18,
      padT = 8;
    const plotH = h - padB - padT;
    const n = data.length;
    const gap = 10;
    const barW = (w - gap * (n - 1)) / n;

    ctx.clearRect(0, 0, w, h);

    data.forEach((v, i) => {
      const local = clamp(progress * 1.4 - i * 0.075, 0, 1);
      const eased = easeOutCubic(local);
      const barH = (v / 100) * plotH * eased;

      const x = i * (barW + gap);
      const y = padT + plotH - barH;

      const grad = ctx.createLinearGradient(0, y, 0, padT + plotH);
      grad.addColorStop(0, colors[i]);
      grad.addColorStop(1, colors[i] + "22");

      ctx.fillStyle = grad;
      roundRect(ctx, x, y, barW, barH, 6);
      ctx.fill();
    });

    /* Baseline labels */
    ctx.fillStyle = "rgba(138,152,176,0.55)";
    ctx.font = "600 9px Inter, sans-serif";
    ctx.textAlign = "center";
    ["SMB", "Mid", "Ent", "APAC", "EMEA", "AMER"].forEach((l, i) => {
      ctx.fillText(l, i * (barW + gap) + barW / 2, h - 4);
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    if (h <= 0) return;
    r = Math.min(r, h / 2, w / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  c.setDraw(draw);
  draw(0);
  animateOnView(canvas, (t) => draw(easeOutCubic(t)), 1300);
})();

/* ---------- 5c. DONUT CHART ---------- */
(function donutChart() {
  const canvas = $("#chartDonut");
  if (!canvas) return;

  const c = setupCanvas(canvas);
  const ctx = c.ctx;

  const segments = [
    { label: "Growth", value: 52, color: "#5EE7F5" },
    { label: "Starter", value: 30, color: "#4F8CFF" },
    { label: "Enterprise", value: 18, color: "#A855F7" },
  ];
  const total = segments.reduce((s, x) => s + x.value, 0);

  function draw(progress = 1) {
    const w = c.w,
      h = c.h;
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const radius = Math.min(w, h) * 0.34;
    const lineWidth = Math.min(w, h) * 0.17;

    /* Track */
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = lineWidth;
    ctx.stroke();

    let start = -Math.PI / 2;

    segments.forEach((seg) => {
      const sweep = (seg.value / total) * Math.PI * 2 * progress;
      const end = start + sweep;

      ctx.beginPath();
      ctx.arc(cx, cy, radius, start, end);
      ctx.strokeStyle = seg.color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = "butt";
      ctx.shadowColor = seg.color;
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.shadowBlur = 0;

      start = end;
    });

    /* Center label */
    ctx.fillStyle = "#E8EFFA";
    ctx.font = "800 15px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(Math.round(100 * progress) + "%", cx, cy - 5);

    ctx.fillStyle = "rgba(138,152,176,0.75)";
    ctx.font = "600 9px Inter, sans-serif";
    ctx.fillText("CONVERTED", cx, cy + 12);
  }

  c.setDraw(draw);
  draw(0);
  animateOnView(canvas, (t) => draw(easeOutCubic(t)), 1400);
})();

/* ============================================================
   6. 3D TILT CARDS
   ============================================================ */
(function tilt() {
  if (prefersReduced) return;
  if (window.matchMedia("(hover: none)").matches) return;

  $$(".tilt").forEach((card) => {
    let raf = null;

    card.addEventListener("pointermove", (e) => {
      const rect = card.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width - 0.5;
      const py = (e.clientY - rect.top) / rect.height - 0.5;

      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        card.style.transform = `perspective(900px) rotateY(${(px * 11).toFixed(2)}deg) rotateX(${(-py * 11).toFixed(2)}deg) translateZ(6px)`;
        card.style.setProperty("--mx", (px * 100 + 50).toFixed(1) + "%");
        card.style.setProperty("--my", (py * 100 + 50).toFixed(1) + "%");
      });
    });

    card.addEventListener("pointerleave", () => {
      if (raf) cancelAnimationFrame(raf);
      card.style.transform = "";
    });
  });
})();

/* ============================================================
   7. PRICING TOGGLE
   ============================================================ */
(function pricingToggle() {
  const buttons = $$(".toggle__btn");
  const prices = $$(".price");
  if (!buttons.length) return;

  let currentCycle = "monthly";

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const cycle = btn.dataset.cycle;
      if (cycle === currentCycle) return;
      currentCycle = cycle;

      buttons.forEach((b) => b.classList.toggle("is-active", b === btn));

      prices.forEach((el) => {
        const from = parseFloat(el.textContent.replace(/[^0-9.]/g, ""));
        const to = parseFloat(el.dataset[cycle]);
        const start = performance.now();
        const dur = 420;

        (function tick(now) {
          const t = clamp((now - start) / dur, 0, 1);
          const eased = easeOutCubic(t);
          const value = from + (to - from) * eased;
          el.textContent = "$" + Math.round(value);
          if (t < 1) requestAnimationFrame(tick);
          else el.textContent = "$" + to;
        })(performance.now());
      });
    });
  });
})();

/* ============================================================
   8. DEMO PLAYER — animated canvas "product video"
   ============================================================ */
(function demoPlayer() {
  const player = $("#player");
  const canvas = $("#demoCanvas");
  const playBtn = $("#playBtn");
  const progress = $("#playerProgress");
  const caption = $("#playerCaption");
  if (!canvas || !player) return;

  const ctx = canvas.getContext("2d");
  let W = 0,
    H = 0,
    DPR = 1;
  let playing = false;
  let startTime = 0;
  let elapsed = 0;
  let rafId = null;

  const scenes = [
    "Vertex — Operations Overview",
    "Vertex — Revenue Intelligence",
    "Vertex — Predictive Forecasting",
    "Vertex — Automated Workflows",
  ];

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, rect.width);
    H = Math.max(1, rect.height);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    render(elapsed);
  }

  /* Deterministic pseudo-random for stable shapes */
  function rnd(seed) {
    const x = Math.sin(seed * 127.1) * 43758.5453;
    return x - Math.floor(x);
  }

  function render(t) {
    const time = t / 1000;
    ctx.clearRect(0, 0, W, H);

    /* Backdrop */
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#0A0F1B");
    bg.addColorStop(1, "#070A12");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    /* Grid */
    ctx.strokeStyle = "rgba(255,255,255,0.035)";
    ctx.lineWidth = 1;
    const gridSize = 42;
    for (let x = 0; x < W; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    const pad = Math.min(W, H) * 0.075;

    /* ---- Header strip ---- */
    ctx.fillStyle = "rgba(232,239,250,0.9)";
    ctx.font = `700 ${Math.max(11, W * 0.022)}px Inter, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("Revenue Overview", pad, pad * 0.9);

    /* Live pill */
    const pillX = W - pad - 62;
    ctx.fillStyle = "rgba(52,229,160,0.14)";
    roundRect(ctx, pillX, pad * 0.9 - 11, 62, 22, 11);
    ctx.fill();
    ctx.fillStyle = "#34E5A0";
    ctx.font = `700 ${Math.max(9, W * 0.017)}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("● LIVE", pillX + 31, pad * 0.9);

    /* ---- Animated line chart ---- */
    const chartX = pad;
    const chartY = pad * 2.1;
    const chartW = W - pad * 2;
    const chartH = H * 0.42;

    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    for (let i = 0; i <= 3; i++) {
      const y = chartY + (i / 3) * chartH;
      ctx.beginPath();
      ctx.moveTo(chartX, y);
      ctx.lineTo(chartX + chartW, y);
      ctx.stroke();
    }

    const points = 34;
    const linePath = [];
    for (let i = 0; i < points; i++) {
      const x = chartX + (i / (points - 1)) * chartW;
      const wave =
        Math.sin(i * 0.42 + time * 1.4) * 0.16 +
        Math.sin(i * 0.17 - time * 0.7) * 0.1 +
        (i / points) * 0.42 +
        0.3;
      const y = chartY + chartH - clamp(wave, 0.05, 0.95) * chartH;
      linePath.push({ x, y });
    }

    /* Area fill */
    ctx.beginPath();
    ctx.moveTo(linePath[0].x, chartY + chartH);
    linePath.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(linePath[linePath.length - 1].x, chartY + chartH);
    ctx.closePath();
    const areaGrad = ctx.createLinearGradient(0, chartY, 0, chartY + chartH);
    areaGrad.addColorStop(0, "rgba(94,231,245,0.30)");
    areaGrad.addColorStop(1, "rgba(94,231,245,0)");
    ctx.fillStyle = areaGrad;
    ctx.fill();

    /* Line */
    ctx.beginPath();
    linePath.forEach((p, i) =>
      i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y),
    );
    ctx.strokeStyle = "#5EE7F5";
    ctx.lineWidth = 2.2;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.shadowColor = "rgba(94,231,245,0.85)";
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.shadowBlur = 0;

    /* Head dot */
    const head = linePath[linePath.length - 1];
    const pulse = 1 + Math.sin(time * 4) * 0.25;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 8 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(94,231,245,0.18)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(head.x, head.y, 3.8, 0, Math.PI * 2);
    ctx.fillStyle = "#5EE7F5";
    ctx.shadowColor = "#5EE7F5";
    ctx.shadowBlur = 18;
    ctx.fill();
    ctx.shadowBlur = 0;

    /* ---- KPI cards row ---- */
    const cardY = chartY + chartH + pad * 0.75;
    const cardH = Math.min(64, H * 0.16);
    const cardGap = 10;
    const cardCount = W < 560 ? 2 : 3;
    const cardW = (chartW - cardGap * (cardCount - 1)) / cardCount;

    for (let i = 0; i < cardCount; i++) {
      const x = chartX + i * (cardW + cardGap);
      const drift = Math.sin(time * 0.9 + i * 1.3) * 3;

      ctx.fillStyle = "rgba(255,255,255,0.035)";
      roundRect(ctx, x, cardY + drift, cardW, cardH, 12);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 1;
      roundRect(ctx, x, cardY + drift, cardW, cardH, 12);
      ctx.stroke();

      /* Label */
      ctx.fillStyle = "rgba(138,152,176,0.9)";
      ctx.font = `600 ${Math.max(8, W * 0.0135)}px Inter, sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const labels = ["MRR", "CHURN", "RUNWAY"];
      ctx.fillText(labels[i], x + 12, cardY + drift + 11);

      /* Value */
      ctx.fillStyle = "#E8EFFA";
      ctx.font = `800 ${Math.max(13, W * 0.024)}px Inter, sans-serif`;
      const vals = ["$284.9k", "1.8%", "27 mo"];
      ctx.fillText(vals[i], x + 12, cardY + drift + 26);

      /* Mini sparkline */
      ctx.beginPath();
      for (let k = 0; k < 14; k++) {
        const sx = x + 12 + (k / 13) * (cardW - 24);
        const sy =
          cardY +
          drift +
          cardH -
          10 -
          rnd(k + i * 7 + Math.floor(time * 0.7)) * 12;
        k === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy);
      }
      ctx.strokeStyle =
        i === 1 ? "rgba(52,229,160,0.85)" : "rgba(94,231,245,0.75)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    /* ---- Floating particles ---- */
    for (let i = 0; i < 18; i++) {
      const px = rnd(i * 3.1) * W;
      const py = (rnd(i * 5.7) * H + time * (12 + rnd(i) * 26)) % H;
      const a = 0.1 + rnd(i * 2.2) * 0.22;
      ctx.fillStyle = `rgba(94,231,245,${a})`;
      ctx.beginPath();
      ctx.arc(px, py, 1.2 + rnd(i * 9.4) * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  const DURATION = 120000; // 2 minutes

  function loop(now) {
    if (!playing) return;
    if (!startTime) startTime = now;

    elapsed = now - startTime;

    if (elapsed >= DURATION) {
      elapsed = 0;
      startTime = now;
    }

    render(elapsed);

    const pct = (elapsed / DURATION) * 100;
    progress.style.width = pct + "%";

    /* Switch captions every 30s */
    const sceneIndex = Math.min(3, Math.floor(elapsed / 30000));
    caption.textContent = scenes[sceneIndex];

    rafId = requestAnimationFrame(loop);
  }

  function play() {
    playing = true;
    player.classList.add("is-playing");
    startTime = performance.now() - elapsed;
    rafId = requestAnimationFrame(loop);
  }

  function pause() {
    playing = false;
    player.classList.remove("is-playing");
    cancelAnimationFrame(rafId);
  }

  playBtn.addEventListener("click", play);

  /* Click on video area also toggles */
  canvas.addEventListener("click", () => {
    if (playing) pause();
    else play();
  });

  /* Pause when scrolled out of view */
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting && playing) pause();
      });
    },
    { threshold: 0.1 },
  );
  io.observe(player);

  window.addEventListener("resize", resize);
  resize();
})();

/* ============================================================
   9. CONTACT FORM VALIDATION
   ============================================================ */
(function contactForm() {
  const form = $("#contactForm");
  const email = $("#email");
  const err = $("#emailErr");
  const success = $("#formSuccess");
  if (!form) return;

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function validate() {
    const value = email.value.trim();
    const valid = emailPattern.test(value);

    email.classList.toggle("invalid", !valid && value.length > 0);
    err.classList.toggle("show", !valid && value.length > 0);

    return valid;
  }

  email.addEventListener("input", () => {
    if (email.classList.contains("invalid")) validate();
  });

  email.addEventListener("blur", () => {
    if (email.value.trim().length > 0) validate();
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();

    const value = email.value.trim();

    if (!emailPattern.test(value)) {
      email.classList.add("invalid");
      err.classList.add("show");
      email.focus();
      return;
    }

    email.classList.remove("invalid");
    err.classList.remove("show");

    const btn = form.querySelector('button[type="submit"]');
    const originalText = btn.textContent;

    btn.disabled = true;
    btn.textContent = "Sending…";

    setTimeout(() => {
      btn.disabled = false;
      btn.textContent = originalText;
      form.reset();
      success.classList.add("show");
      setTimeout(() => success.classList.remove("show"), 6000);
    }, 900);
  });
})();

/* ============================================================
   10. MARQUEE — duplicate content for seamless loop
   ============================================================ */
(function marquee() {
  const track = $("#marqueeTrack");
  if (!track) return;

  const original = track.innerHTML;
  track.innerHTML = original + original;
})();

/* ============================================================
   11. SMOOTH ANCHOR FALLBACK (older Safari)
   ============================================================ */
(function smoothAnchors() {
  if ("scrollBehavior" in document.documentElement.style) return;

  $$('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const id = a.getAttribute("href");
      if (!id || id === "#") return;

      const target = document.querySelector(id);
      if (!target) return;

      e.preventDefault();
      const top = target.getBoundingClientRect().top + window.scrollY - 80;
      window.scrollTo({ top, behavior: "smooth" });
    });
  });
})();
