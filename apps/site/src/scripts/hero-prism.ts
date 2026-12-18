/** Home hero: light enters a glass prism and splits into the active lab rows. */
import { whenIdle } from "@/scripts/idle";

interface Pt {
  x: number;
  y: number;
}

interface Ray {
  row: number;
  color: string;
  exit: Pt;
  anchor: Pt;
  out?: Pt;
  fade?: CanvasGradient;
}

interface Packet {
  row: number | null; // a typing burst travels as one packet until it splits into every visible ray
  t: number;
  speed: number;
}

// Normalised travel time: source → entry → exit → row ⇢ panel's right edge → band edge.
const ENTRY = 0.24;
const EXIT = 0.4;
const HIT = 0.56;
const OUTPUT = 0.63;
const MAX_DPR = 1.5;
const MAX_PIXELS = 2_000_000;

// Two parallel equilateral triangles, in model space. Positive z faces the viewer.
const VERTICES = [
  [0, -0.88, 0.44], [0.86, 0.61, 0.44], [-0.86, 0.61, 0.44],
  [0, -0.88, -0.44], [0.86, 0.61, -0.44], [-0.86, 0.61, -0.44],
] as const;
const BACK = [3, 4, 5];
const LEFT = [0, 2, 5, 3];
const BASE = [2, 1, 4, 5];
const RIGHT = [0, 3, 4, 1];
const FRONT = [0, 1, 2];

export function initHeroPrism(band: HTMLElement): void {
  const canvas = band.querySelector<HTMLCanvasElement>("[data-prism-canvas]");
  const space = band.querySelector<HTMLElement>("[data-prism-space]");
  const panel = band.querySelector<HTMLElement>("[data-hero-lab]");
  const ctx = canvas?.getContext("2d");
  if (!canvas || !space || !panel || !ctx || canvas.dataset.bound) return;
  canvas.dataset.bound = "1";
  const c = ctx;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const forced = window.matchMedia("(forced-colors: active)");
  const vertices = VERTICES.map(() => ({ x: 0, y: 0 }));
  const source = { x: 0, y: 0 };
  const entry = { x: 0, y: 0 };
  const rays: Ray[] = [];
  const packets: Packet[] = [];
  let w = 0, h = 0, cx = 0, cy = 0, size = 0;
  let pageX = 0, pageY = 0;
  let dark = true;
  let stacked = false;
  let glow = 0;
  let tilt = 0, tiltTarget = 0, pitch = 0, pitchTarget = 0;
  let started = false, visible = false, dirty = true;
  let raf = 0, last = 0, elapsed = 0, nextAmbient = 0;

  // Cached soft spots double as the broad ambient light and the tiny packet bloom.
  function makeSprite(color: string): HTMLCanvasElement {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 96;
    const g = sprite.getContext("2d")!;
    const grad = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    grad.addColorStop(0, color);
    grad.addColorStop(0.28, color + "77");
    grad.addColorStop(0.65, color + "20");
    grad.addColorStop(1, color + "00");
    g.fillStyle = grad;
    g.fillRect(0, 0, 96, 96);
    return sprite;
  }
  const white = makeSprite("#ffffff");
  const violet = makeSprite("#7954ff");
  const cyan = makeSprite("#20d9ed");
  const shadow = makeSprite("#302578");

  function measure(): void {
    dirty = false;
    const b = band.getBoundingClientRect();
    const slot = space!.getBoundingClientRect();
    const p = panel!.getBoundingClientRect();
    w = Math.round(b.width);
    h = Math.round(b.height);
    cx = slot.left - b.left + slot.width / 2;
    cy = slot.top - b.top + slot.height / 2;
    pageX = slot.left + window.scrollX + slot.width / 2;
    pageY = slot.top + window.scrollY + slot.height / 2;
    size = Math.min(138, slot.width * 0.42, slot.height * 0.39);
    stacked = p.top >= slot.bottom - 1;
    dark = document.documentElement.dataset.theme !== "light";
    const dpr = Math.min(window.devicePixelRatio, MAX_DPR, Math.sqrt(MAX_PIXELS / (w * h)));
    const width = Math.round(w * dpr), height = Math.round(h * dpr);
    if (canvas!.width !== width) canvas!.width = width;
    if (canvas!.height !== height) canvas!.height = height;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.lineJoin = c.lineCap = "round";

    // Recognition can change the active rows without changing the panel's height.
    rays.length = 0;
    panel!.querySelectorAll<HTMLElement>("[data-lab-row]").forEach((row, index) => {
      const rect = row.getBoundingClientRect();
      if (!rect.height) return;
      const color = getComputedStyle(row).getPropertyValue("--row").trim();
      const y = rect.top - b.top + rect.height / 2;
      const ray: Ray = { row: index, color, exit: { x: 0, y: 0 }, anchor: { x: p.left - b.left, y } };
      if (!stacked) {
        ray.out = { x: p.right - b.left, y };
        ray.fade = c.createLinearGradient(ray.out.x, y, w, y);
        ray.fade.addColorStop(0, color);
        ray.fade.addColorStop(1, "transparent");
      }
      rays.push(ray);
    });
    if (stacked) {
      for (let i = 0; i < rays.length; i++) {
        const spread = (i - (rays.length - 1) / 2) / Math.max(1, rays.length - 1);
        rays[i].anchor.x += p.width * (0.5 + spread * 0.54);
        rays[i].anchor.y = p.top - b.top;
      }
    }
  }

  /** Orbit within a sector that keeps both the triangular face and the right bevel visible. */
  function project(): void {
    const yaw = -0.62 + 0.17 * Math.sin(elapsed / 4200) + tilt * 0.2;
    const elevation = -0.27 + 0.075 * Math.sin(elapsed / 3200) - pitch * 0.14;
    const roll = -0.1 + 0.09 * Math.sin(elapsed / 5500) + tilt * 0.08;
    const sy = Math.sin(yaw), cyaw = Math.cos(yaw);
    const sx = Math.sin(elevation), cxp = Math.cos(elevation);
    const sr = Math.sin(roll), cr = Math.cos(roll);
    const y0 = cy + size * 0.035 * Math.sin(elapsed / 1900);

    function place(pt: Pt, x: number, y: number, z: number): void {
      const depth = z * cyaw - x * sy;
      const u = x * cyaw + z * sy;
      const v = y * cxp - depth * sx;
      const scale = size / (1 - (y * sx + depth * cxp) / 6);
      pt.x = cx + (u * cr - v * sr) * scale;
      pt.y = y0 + (u * sr + v * cr) * scale;
    }
    for (let i = 0; i < VERTICES.length; i++) {
      const [x, y, z] = VERTICES[i];
      place(vertices[i], x, y, z);
    }
    // The optical path crosses the z=0 section. Each bend stays on its facet as it turns.
    place(entry, -0.86 * 0.43, -0.88 + 1.49 * 0.43, 0);
    source.x = stacked ? 0 : cx - size * (1.24 - tilt * 0.14);
    source.y = stacked ? cy - size * (0.62 + pitch * 0.2) : 0;
    for (let i = 0; i < rays.length; i++) {
      const offset = i - (rays.length - 1) / 2;
      const t = 0.55 + offset * 0.075;
      if (stacked) place(rays[i].exit, offset * 0.22, 0.61, 0);
      else place(rays[i].exit, 0.86 * t, -0.88 + 1.49 * t, 0);
    }
  }

  function spot(sprite: HTMLCanvasElement, x: number, y: number, rx: number, ry: number, opacity: number): void {
    c.globalAlpha = opacity;
    c.drawImage(sprite, x - rx, y - ry, 2 * rx, 2 * ry);
    c.globalAlpha = 1;
  }

  function line(x: number, y: number, x2: number, y2: number, color: string | CanvasGradient, width: number, opacity: number): void {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.globalAlpha = opacity;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x2, y2);
    c.stroke();
    c.globalAlpha = 1;
  }

  function dot(x: number, y: number, radius: number, color: string): void {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, radius, 0, Math.PI * 2);
    c.fill();
  }

  /** Clipping the wide stroke to the facet leaves a polished rim inside the hairline. */
  function face(indices: number[], fill: CanvasGradient, rim: CanvasGradient, front: boolean): void {
    c.beginPath();
    for (const i of indices) c.lineTo(vertices[i].x, vertices[i].y);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    c.strokeStyle = rim;
    if (front) {
      c.save();
      c.clip();
      c.globalAlpha = 0.28;
      c.lineWidth = size * 0.085;
      c.stroke();
      c.restore();
    }
    c.globalAlpha = front ? 0.97 : 0.48;
    c.lineWidth = front ? 1.35 : 0.9;
    c.stroke();
    c.globalAlpha = 1;
  }

  function drawBeams(): void {
    const first = rays[0], lastRay = rays[rays.length - 1];
    if (rays.length > 1) {
      const spectrum = c.createLinearGradient(first.anchor.x, first.anchor.y, lastRay.anchor.x, lastRay.anchor.y);
      for (let i = 0; i < rays.length; i++) spectrum.addColorStop(i / (rays.length - 1), rays[i].color);
      c.fillStyle = spectrum;
      c.globalAlpha = (dark ? 0.13 : 0.09) + glow * 0.12;
      c.beginPath();
      c.moveTo(entry.x, entry.y);
      c.lineTo(first.exit.x, first.exit.y);
      c.lineTo(first.anchor.x, first.anchor.y);
      c.lineTo(lastRay.anchor.x, lastRay.anchor.y);
      c.lineTo(lastRay.exit.x, lastRay.exit.y);
      c.closePath();
      c.fill();
      c.globalAlpha = 1;
    }
    const beam = c.createLinearGradient(source.x, source.y, entry.x, entry.y);
    beam.addColorStop(0, "transparent");
    beam.addColorStop(1, dark ? "#f4fbff" : "#5347bc");
    line(source.x, source.y, entry.x, entry.y, beam, 9, 0.09 + glow * 0.12);
    line(source.x, source.y, entry.x, entry.y, beam, 1.6, dark ? 0.9 : 0.65);
    for (const { color, exit, anchor, out, fade } of rays) {
      line(entry.x, entry.y, exit.x, exit.y, color, 7, 0.22 + glow * 0.18);
      line(entry.x, entry.y, exit.x, exit.y, color, 1.8, 1);
      line(exit.x, exit.y, anchor.x, anchor.y, color, 7, 0.1 + glow * 0.1);
      line(exit.x, exit.y, anchor.x, anchor.y, color, 1.45, dark ? 0.95 : 0.78);
      dot(anchor.x, anchor.y, 3, color);
      if (out && fade) {
        line(out.x, out.y, w, out.y, fade, 6, 0.09);
        line(out.x, out.y, w, out.y, fade, 1.35, 0.72);
        dot(out.x, out.y, 2.6, color);
      }
    }
  }

  function drawScene(): void {
    c.clearRect(0, 0, w, h);
    project();
    const top = vertices[0], right = vertices[1], left = vertices[2], back = vertices[3];
    const sheen = Math.sin(elapsed / 3100 + tilt * 1.4 + pitch * 0.55);
    const light = 0.5 + 0.5 * sheen;
    spot(shadow, cx, cy + size * 1.02, size, size * 0.17, dark ? 0.48 : 0.24);
    spot(violet, cx - 0.26 * size, cy, size * 1.65, size * 1.65, (dark ? 0.38 : 0.2) + glow * 0.25);
    spot(cyan, cx + size * 0.58, cy - size * 0.22, size, size, (dark ? 0.29 : 0.17) + 0.12 * light);

    // Back faces remain visible through the glass. The internal spectrum lies between the layers.
    const rim = c.createLinearGradient(left.x, left.y, right.x, back.y);
    rim.addColorStop(0, dark ? "#d4c2ff" : "#6252bc");
    rim.addColorStop(0.24, dark ? "#9180ff" : "#9083ee");
    rim.addColorStop(0.52 + 0.12 * sheen, "#ffffff");
    rim.addColorStop(0.82, dark ? "#6eeafa" : "#2598be");
    rim.addColorStop(1, dark ? "#edffff" : "#6853c9");
    const inner = c.createLinearGradient(back.x, back.y, left.x, left.y);
    inner.addColorStop(0, dark ? "#61dfff51" : "#3f9cda55");
    inner.addColorStop(0.4, dark ? "#8c83ff16" : "#ffffff50");
    inner.addColorStop(0.8, dark ? "#6350df62" : "#7459e03f");
    inner.addColorStop(1, dark ? "#ad91ffa0" : "#7566ed88");
    face(BACK, inner, rim, false);
    face(LEFT, inner, rim, false);
    const base = c.createLinearGradient(0, cy + size * 0.3, 0, cy + size * 0.82);
    base.addColorStop(0, "#917bfa21");
    base.addColorStop(0.72, dark ? "#6454ff72" : "#5642ae67");
    base.addColorStop(1, "#94cfff99");
    face(BASE, base, rim, false);
    drawBeams();

    // A grazing side reflects more sky; its gradient follows the projected face normal.
    const dx = right.x - top.x, dy = right.y - top.y;
    const distance = ((back.x - top.x) * dy - (back.y - top.y) * dx) / (dx * dx + dy * dy);
    const side = c.createLinearGradient(top.x, top.y, top.x + dy * distance, top.y - dx * distance);
    side.addColorStop(0, dark ? "#c1fbffc0" : "#ffffffdb");
    side.addColorStop(0.08, dark ? "#82dcff69" : "#6abeeaa1");
    side.addColorStop(0.35 + 0.22 * light, dark ? "#2e7eb84d" : "#579ee64c");
    side.addColorStop(0.84, dark ? "#4ce6db68" : "#5cdbd45c");
    side.addColorStop(1, dark ? "#b6ffffa9" : "#288cb688");
    face(RIGHT, side, rim, true);
    const glass = c.createLinearGradient(left.x, top.y, right.x, right.y);
    const glint = 0.35 + 0.22 * sheen;
    glass.addColorStop(0, dark ? "#ada4ffab" : "#6850df8a");
    glass.addColorStop(glint, dark ? "#c6eaff27" : "#ffffff60");
    glass.addColorStop(glint + 0.06, dark ? "#ddfbff61" : "#ffffffb8");
    glass.addColorStop(glint + 0.065, dark ? "#879eff1a" : "#b7d5ff30");
    glass.addColorStop(0.76, dark ? "#7053ea28" : "#9c8bff29");
    glass.addColorStop(1, dark ? "#bebfff85" : "#635ac579");
    face(FRONT, glass, rim, true);

    spot(white, top.x, top.y, size * 0.22, size * 0.22, 0.55 + light * 0.45);
    spot(white, right.x, right.y, size * 0.27, size * 0.14, 0.92 - light * 0.42);
    for (const { exit, color } of rays) {
      spot(white, exit.x, exit.y, 10, 10, dark ? 0.6 : 0.85);
      dot(exit.x, exit.y, 1.7, dark ? "#f8ffff" : color);
    }
    const flare = size * (0.24 + glow * 0.28);
    spot(white, entry.x, entry.y, flare, flare, 0.85);
    spot(white, entry.x, entry.y, flare * 1.9, 2.5, 1);
    dot(entry.x, entry.y, 2.2 + glow, "#ffffff");
    for (const packet of packets) drawPacket(packet);
  }

  function trail(from: Pt, x: number, y: number, t: number, color: string, burst: boolean): void {
    const dx = x - from.x, dy = y - from.y;
    const hx = from.x + dx * t, hy = from.y + dy * t;
    const tail = Math.max(0, t - 0.24);
    const tx = from.x + dx * tail, ty = from.y + dy * tail;
    const g = c.createLinearGradient(tx, ty, hx, hy);
    g.addColorStop(0, "transparent");
    g.addColorStop(1, color);
    line(tx, ty, hx, hy, g, burst ? 3 : 2, burst ? 1 : 0.8);
    spot(white, hx, hy, 15, 15, burst ? 0.85 : 0.5);
    dot(hx, hy, burst ? 3 : 2, color);
    if (burst) dot(hx, hy, 1.4, "#ffffff");
  }

  function drawPacket({ row, t }: Packet): void {
    const burst = row === null;
    if (t < ENTRY) {
      trail(source, entry.x, entry.y, t / ENTRY, dark ? "#ffffff" : "#6153c9", burst);
      return;
    }
    for (const r of rays) {
      if (!burst && r.row !== row) continue;
      if (t < EXIT) trail(entry, r.exit.x, r.exit.y, (t - ENTRY) / (EXIT - ENTRY), r.color, burst);
      else if (t < HIT) trail(r.exit, r.anchor.x, r.anchor.y, (t - EXIT) / (HIT - EXIT), r.color, burst);
      else if (t >= OUTPUT && r.out) trail(r.out, w, r.out.y, (t - OUTPUT) / (1 - OUTPUT), r.color, burst);
    }
  }

  function advance(dt: number): void {
    elapsed += dt;
    tilt += (tiltTarget - tilt) * Math.min(1, dt / 190);
    pitch += (pitchTarget - pitch) * Math.min(1, dt / 190);
    glow = Math.max(0, glow - dt / 760);
    if (elapsed >= nextAmbient && rays.length) {
      const ray = rays[Math.floor(Math.random() * rays.length)];
      packets.push({ row: ray.row, t: 0, speed: 1 / (5200 + Math.random() * 2400) });
      nextAmbient = elapsed + 1400 + Math.random() * 1200;
    }
    for (let i = packets.length - 1; i >= 0; i--) {
      const packet = packets[i];
      const prev = packet.t;
      packet.t += packet.speed * dt;
      if (packet.row === null) {
        if (prev < ENTRY && packet.t >= ENTRY) glow = 1;
        if (prev < HIT && packet.t >= HIT) {
          for (const { row } of rays) band.dispatchEvent(new CustomEvent("mdt:prism-hit", { detail: { row } }));
        }
      }
      if (packet.t >= (stacked ? HIT : 1)) packets.splice(i, 1);
    }
  }

  function frame(now: number): void {
    raf = 0;
    if (dirty) measure();
    // Cap full-band redraws on high-refresh displays and halve the rate on phones.
    if (!last || now - last >= (stacked ? 30 : 15)) {
      if (!motion.matches) advance(last ? Math.min(64, now - last) : 16);
      last = now;
      drawScene();
    }
    schedule();
  }

  function active(): boolean {
    return started && visible && !document.hidden && !forced.matches;
  }

  function schedule(): void {
    if (!raf && active() && (dirty || !motion.matches)) raf = requestAnimationFrame(frame);
  }

  function refresh(): void {
    dirty = true;
    last = 0;
    if (!active() && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    schedule();
  }

  // Decorative: never compete with first paint. Freeze the animation clock while offscreen.
  whenIdle(() => {
    started = true;
    refresh();
    canvas.classList.add("is-ready");
  });
  const resize = new ResizeObserver(refresh);
  resize.observe(band);
  resize.observe(space);
  resize.observe(panel);
  new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    refresh();
  }).observe(band);
  document.addEventListener("visibilitychange", refresh);
  forced.addEventListener("change", () => {
    if (forced.matches) c.clearRect(0, 0, w, h);
    refresh();
  });
  motion.addEventListener("change", () => {
    packets.length = 0;
    elapsed = nextAmbient = glow = tilt = tiltTarget = pitch = pitchTarget = 0;
    refresh();
  });
  new MutationObserver(refresh).observe(document.documentElement, { attributeFilter: ["data-theme"] });
  document.fonts.ready.then(refresh);
  band.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || !active() || motion.matches) return;
    tiltTarget = Math.max(-1, Math.min(1, (e.pageX - pageX) / (w * 0.28)));
    pitchTarget = Math.max(-1, Math.min(1, (e.pageY - pageY) / (h * 0.46)));
  });
  band.addEventListener("pointerleave", () => {
    tiltTarget = pitchTarget = 0;
  });
  window.addEventListener("scroll", () => {
    if (stacked && active() && !motion.matches) tiltTarget = Math.max(-1, Math.min(1, window.scrollY / 220 - 0.4));
  }, { passive: true });
  let lastBurst = -Infinity;
  band.addEventListener("mdt:lab-input", () => {
    refresh();
    const now = performance.now();
    if (!active() || motion.matches || now - lastBurst < 300) return;
    lastBurst = now;
    glow = 0.8;
    packets.push({ row: null, t: 0, speed: 1 / 1600 });
  });
}
