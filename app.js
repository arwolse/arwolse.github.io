(function () {
  "use strict";

  const C = window.SITE_CONFIG;
  const MD = window.LetterMarkdown;
  const esc = MD.esc;
  const $ = (sel, el = document) => el.querySelector(sel);
  const RM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const T = (ms) => (RM ? 1 : ms);
// sheet height / width, folded in three. Phones get a taller sheet so the letter fills the screen.
function aspect() {
  const vw = window.innerWidth, vh = window.innerHeight;
  if (vw > 600) return 1.3;
  return Math.max(1.3, Math.min(1.7, (vh - 110) / (vw * 0.92)));
}
const TOUCH = window.matchMedia("(hover: none)").matches;
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];

  let LETTERS = [];
  let DESK = [];
  let CHEST = [];
  const deskEls = new Map();

  const state = { open: null, busy: false, pushed: false, origin: null, queued: false };

  // ---------- small helpers ----------

  function hashStr(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function rng(seed) {
    let s = seed || 1;
    return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  }

  function ordinal(n) {
    const s = ["th", "st", "nd", "rd"], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  function parseDate(iso) {
    const m = String(iso || "").match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
  }

  function longDate(iso) {
    const p = parseDate(iso);
    return p ? `the ${ordinal(p.d)} day of ${MONTHS[p.m - 1]}, in the year ${p.y}` : "";
  }

  function shortDate(iso) {
    const p = parseDate(iso);
    return p ? `${p.d} ${MONTHS[p.m - 1].slice(0, 3)} ${p.y}` : "";
  }

  const readSet = new Set(JSON.parse(localStorage.getItem("letters-read") || "[]"));
  function markRead(slug) {
    readSet.add(slug);
    localStorage.setItem("letters-read", JSON.stringify([...readSet]));
  }

  let plainHand = localStorage.getItem("letters-hand") === "plain";

  function sealColor(l) {
    if (l.seal && C.seals[l.seal]) return l.seal;
    for (const t of l.tags) if (C.tagSeals && C.tagSeals[t] && C.seals[C.tagSeals[t]]) return C.tagSeals[t];
    return C.defaultSeal;
  }

  // ---------- paper ----------
  // Every letter gets its own sheet: a tint, a strength of edge staining,
  // its own creases and age spots, and a different patch of the crumple.
  // Chosen from the letter's name, so a letter always looks the same.

  const PAPERS = [
    ["#ebd4ae", "#e2c59b"], // warm peach
    ["#efdfbf", "#e6d0aa"], // pale cream
    ["#e4c89e", "#d9b98a"], // deep tan
    ["#e9dcc1", "#ddcaa8"], // ivory, a touch grey
    ["#edd2ad", "#e3c29a"], // rosy
  ];

  function paperStyle(l) {
    const r = rng(hashStr(l.slug + "paper"));
    const pick = (arr) => arr[Math.floor(r() * arr.length)];
    const [page, out] = pick(PAPERS);
    const stain = pick(["a", "b", "c"]);
    return [
      `--parchment:${page}`,
      `--parchment-out:${out}`,
      `--stain-tall:var(--stain-tall-${stain})`,
      `--stain-wide:var(--stain-wide-${stain})`,
      `--creases:var(--creases-${pick(["a", "b", "c"])})`,
      `--foxing:var(--foxing-${pick(["a", "b", "c"])})`,
      `--paper-shift:${Math.round(r() * 560)}px ${Math.round(r() * 560)}px`,
      `--paper-shift-2:${Math.round(r() * 700)}px ${Math.round(r() * 700)}px`,
    ].join(";");
  }

  // ---------- wax seal ----------
  // Same wax and stamp, but each seal is poured and pressed a little
  // differently: tone, lumpiness, spilled wax, stamp border, size and angle.

  function tone(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    return "#" + [n >> 16, (n >> 8) & 255, n & 255]
      .map((v) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, "0"))
      .join("");
  }

  function sealLook(l) {
    const r = rng(hashStr(l.slug + "seal"));
    return {
      tone: 0.86 + r() * 0.24,                              // lighter or darker wax
      lumpy: 2 + r() * 8,                                   // how uneven the edge is
      spills: r() < 0.55 ? 1 + Math.floor(r() * 2) : 0,     // wax that ran past the stamp
      ring: Math.floor(r() * 3),                            // stamp border style
      disc: 27 + r() * 5,                                   // size of the pressed area
      press: [(r() - 0.5) * 5, (r() - 0.5) * 5],            // stamp slightly off-centre
      size: 15.5 + r() * 4,                                 // % of the letter's width
      dx: (r() - 0.5) * 6,
      dy: (r() - 0.5) * 10,
      rot: (r() - 0.5) * 40,
      gloss: [30 + r() * 14, 26 + r() * 10],
    };
  }

  let uid = 0;
  function sealSVG(l) {
    const base = C.seals[sealColor(l)];
    const v = sealLook(l);
    const c = { light: tone(base.light, v.tone), base: tone(base.base, v.tone), dark: tone(base.dark, v.tone) };
    const r = rng(hashStr(l.slug));

    // the poured wax
    const n = 18, pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rad = 42 + (r() - 0.5) * v.lumpy;
      pts.push([50 + rad * Math.cos(a), 50 + rad * Math.sin(a)]);
    }
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    let d = `M${mid(pts[n - 1], pts[0]).map((x) => x.toFixed(2)).join(" ")}`;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = mid(pts[i], pts[(i + 1) % n]);
      d += ` Q${p[0].toFixed(2)} ${p[1].toFixed(2)} ${q[0].toFixed(2)} ${q[1].toFixed(2)}`;
    }
    for (let s = 0; s < v.spills; s++) {
      const a = r() * Math.PI * 2;
      d += " " + blotPath(r, 50 + Math.cos(a) * 36, 50 + Math.sin(a) * 36, 7 + r() * 3.5, 0.75 + r() * 0.3);
    }

    // the stamp
    const [px, py] = [50 + v.press[0], 50 + v.press[1]];
    const k = v.disc;
    let ring;
    if (v.ring === 0) {
      ring = `<circle cx="${px}" cy="${py}" r="${k - 4.5}" fill="none" stroke="${c.dark}" stroke-width="1" stroke-dasharray="1.4 2.4"/>`;
    } else if (v.ring === 1) {
      ring = `<circle cx="${px}" cy="${py}" r="${k - 3.2}" fill="none" stroke="${c.dark}" stroke-width=".8"/>
        <circle cx="${px}" cy="${py}" r="${k - 6.4}" fill="none" stroke="${c.dark}" stroke-width=".8"/>`;
    } else {
      ring = Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2;
        return `<circle cx="${(px + Math.cos(a) * (k - 4.5)).toFixed(2)}" cy="${(py + Math.sin(a) * (k - 4.5)).toFixed(2)}" r=".95" fill="${c.dark}"/>`;
      }).join("");
    }

    const id = "seal" + uid++;
    const initial = esc(l.sealInitial || C.sealInitial || "");
    const fs = (k * 1.02).toFixed(1);
    return `<svg viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id="${id}a" cx="38%" cy="32%" r="75%">
          <stop offset="0" stop-color="${c.light}"/><stop offset=".45" stop-color="${c.base}"/><stop offset="1" stop-color="${c.dark}"/>
        </radialGradient>
        <radialGradient id="${id}b" cx="62%" cy="66%" r="75%">
          <stop offset="0" stop-color="${c.base}"/><stop offset="1" stop-color="${c.dark}"/>
        </radialGradient>
      </defs>
      <path d="${d}" fill="url(#${id}a)"/>
      <circle cx="${px}" cy="${py}" r="${k}" fill="url(#${id}b)"/>
      <circle cx="${px}" cy="${py}" r="${k}" fill="none" stroke="${c.dark}" stroke-width="2.2"/>
      <circle cx="${px - 0.8}" cy="${py - 0.8}" r="${k}" fill="none" stroke="${c.light}" stroke-opacity=".5" stroke-width=".9"/>
      ${ring}
      <text x="${px - 0.8}" y="${py + 5}" text-anchor="middle" font-family="UnifrakturMaguntia, 'Old English Text MT', serif" font-size="${fs}" fill="${c.light}" fill-opacity=".45">${initial}</text>
      <text x="${px}" y="${py + 6}" text-anchor="middle" font-family="UnifrakturMaguntia, 'Old English Text MT', serif" font-size="${fs}" fill="${c.dark}">${initial}</text>
      <ellipse cx="${v.gloss[0].toFixed(1)}" cy="${v.gloss[1].toFixed(1)}" rx="9" ry="4" fill="#fff" opacity=".16" transform="rotate(-30 ${v.gloss[0].toFixed(1)} ${v.gloss[1].toFixed(1)})"/>
    </svg>`;
  }

  function sealHTML(l, broken) {
    const v = sealLook(l);
    const style = `--seal-rot:${v.rot.toFixed(1)}deg;--seal-size:${v.size.toFixed(1)}%;--seal-dx:${v.dx.toFixed(1)}%;--seal-dy:${v.dy.toFixed(1)}%`;
    return `<div class="seal${broken ? " broken" : ""}" style="${style}">
      <div class="half left">${sealSVG(l)}</div>
      <div class="half right">${sealSVG(l)}</div>
      <svg class="crack" viewBox="0 0 100 100" aria-hidden="true"><polyline pathLength="1" points="53,2 45,21 56,40 46,60 55,79 48,98"/></svg>
    </div>`;
  }

  function outsideHTML(l, broken) {
    return `<div class="cord"></div>
      <p class="address">${esc(l.title)}</p>
      <p class="postmark">${esc(shortDate(l.date))}</p>
      ${sealHTML(l, broken)}`;
  }

  // ---------- the page of a letter ----------
  // Flourishes, bullets and rules are drawn as pen strokes rather than
  // pasted symbols. Each is seeded from the letter, so it is unique to that
  // letter but identical every time the letter is drawn (the folding panels
  // and the scrolling page must match exactly).

  const f1 = (v) => v.toFixed(1);

  // an irregular ink blot
  function blotPath(r, cx, cy, rad, squash = 1) {
    const n = 14, pts = [];
    const rot = r() * Math.PI;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const k = rad * (0.86 + r() * 0.22);
      const x = Math.cos(a) * k, y = Math.sin(a) * k * squash;
      pts.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
    }
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    let d = `M${mid(pts[n - 1], pts[0]).map(f1).join(" ")}`;
    for (let i = 0; i < n; i++) {
      const q = mid(pts[i], pts[(i + 1) % n]);
      d += ` Q${f1(pts[i][0])} ${f1(pts[i][1])} ${f1(q[0])} ${f1(q[1])}`;
    }
    return d + "Z";
  }

  // a pen line that swells in the middle and thins at the ends
  function strokePath(r, x0, x1, y0, weight, wob) {
    const n = 48, top = [], bot = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + wob(t);
      const hw = weight * Math.pow(Math.sin(Math.PI * t), 0.3) + 0.25 + (r() - 0.5) * 0.3;
      top.push([x, y - hw]);
      bot.push([x, y + hw]);
    }
    const pts = top.concat(bot.reverse());
    return "M" + pts.map((p) => `${f1(p[0])} ${f1(p[1])}`).join(" L") + "Z";
  }

  // a ruled line with three ink dots, like a hand-drawn divider
  function inkRule(seed, cls) {
    const r = rng(hashStr(seed));
    const tilt = (r() - 0.5) * 1.4, p1 = r() * 6.3, p2 = r() * 6.3;
    const wob = (t) => Math.sin(t * 3 + p1) * 0.7 + Math.sin(t * 8.5 + p2) * 0.25 + tilt * (t - 0.5);
    let d = strokePath(r, 6, 394, 20, 1.5, wob);
    for (const [base, size] of [[0.1, 8.2], [0.47, 9.2], [0.84, 8.6]]) {
      const t = base + (r() - 0.5) * 0.05;
      d += " " + blotPath(r, 6 + 388 * t, 20 + wob(t) + (r() - 0.5) * 1.2, size + (r() - 0.5) * 1.4, 0.9 + r() * 0.16);
    }
    return `<svg class="${cls}" viewBox="0 0 400 40" aria-hidden="true"><path d="${d}" filter="url(#ink-bleed)"/></svg>`;
  }

  // a round bullet dot
  function inkDot(seed) {
    const r = rng(hashStr(seed));
    return `<svg class="ink-dot" viewBox="0 0 20 20" aria-hidden="true"><path d="${blotPath(r, 10, 10, 5.2 + r() * 1.2, 0.85 + r() * 0.2)}" filter="url(#ink-bleed-fine)"/></svg>`;
  }

  // the upright line beside a quotation
  function inkQuoteLine(seed) {
    const r = rng(hashStr(seed));
    const p = r() * 6.3;
    const d = strokePath(r, 2, 198, 6, 1.4, (t) => Math.sin(t * 4 + p) * 0.6);
    // drawn across, then turned upright
    return `<svg class="ink-quote" viewBox="0 0 12 200" preserveAspectRatio="none" aria-hidden="true"><path transform="translate(12 0) rotate(90)" d="${d}"/></svg>`;
  }

  // swap the markup's plain bullets, rules and quote borders for ink
  function inkBody(html, slug) {
    let k = 0;
    return html
      .replace(/<ul>([\s\S]*?)<\/ul>/g, (_, inner) => `<ul>${inner.replace(/<li>/g, () => `<li>${inkDot(slug + "dot" + k++)}`)}</ul>`)
      .replace(/<hr>/g, () => `<div class="ink-hr">${inkRule(slug + "hr" + k++, "ink-rule")}</div>`)
      .replace(/<blockquote>/g, () => `<blockquote>${inkQuoteLine(slug + "q" + k++)}`);
  }

  function pageHTML(l) {
    const greeting = l.greeting ?? C.greeting;
    // tags stay in the page for later use, but are hidden from readers (see .l-tags)
    const tags = l.tags.length ? `<p class="l-tags">${l.tags.map(esc).join(" · ")}</p>` : "";
    return `<article class="page${plainHand ? " plain" : ""}" style="${paperStyle(l)}">
      <div class="crease" style="top:var(--ph)"></div>
      <div class="crease" style="top:calc(var(--ph) * 2)"></div>
      <header class="letter-head">
        ${inkRule(l.slug + "head", "ornament")}
        <p class="l-date">Written ${esc(longDate(l.date))}</p>
        <h1 class="l-title">${esc(l.title)}</h1>
      </header>
      ${greeting ? `<p class="greeting">${esc(greeting)}</p>` : ""}
      <div class="l-body">${inkBody(l.html, l.slug)}</div>
      <p class="signoff">${esc(l.closing ?? C.closing)}<br><span class="sig">${esc(l.signature ?? C.signature)}</span></p>
      ${inkRule(l.slug + "foot", "ornament bottom")}
      ${tags}
    </article>`;
  }

  // ---------- loading letters ----------

  async function loadLetters() {
    const res = await fetch("letters/index.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("letters/index.json not found");
    const files = await res.json();
    const loaded = await Promise.all(files.map(async (file) => {
      try {
        const r = await fetch("letters/" + file, { cache: "no-cache" });
        if (!r.ok) { console.warn("Letter not found:", file); return null; }
        const { data, body } = MD.parseFrontMatter(await r.text());
        if (data.draft === true) return null;
        if (!parseDate(data.date)) console.warn("Letter has no valid date (use YYYY-MM-DD):", file);
        return {
          slug: file.replace(/\.(md|markdown)$/i, "").replace(/[^\w-]+/g, "-"),
          title: data.title || "Untitled",
          date: data.date || "",
          seal: data.seal,
          sealInitial: data.sealInitial,
          tags: Array.isArray(data.tags) ? data.tags : data.tags ? [data.tags] : [],
          greeting: data.greeting,
          closing: data.closing,
          signature: data.signature,
          html: MD.toHtml(body),
        };
      } catch (e) {
        console.warn("Could not read letter", file, e);
        return null;
      }
    }));
    return loaded.filter(Boolean).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }

  // ---------- the desk ----------
  // Readers can drag letters around and put them in the chest. Their
  // arrangement is remembered in their own browser (localStorage).

  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* private mode */ } },
  };
  let stashed = new Set(store.get("letters-stashed", []));  // put in the chest by the reader
  let takenOut = new Set(store.get("letters-out", []));     // older letters taken out onto the desk
  let placed = store.get("letters-placed", {});             // slug -> { x, y, rot } (x, y as fractions of the desk)
  let stack = store.get("letters-stack", []);               // slugs, last one on top
  let SLOTS = [];                                           // letters that have a home on the desk
  let geo = null;                                           // desk geometry from the last layout
  let drag = null;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function saveDesk() {
    store.set("letters-stashed", [...stashed]);
    store.set("letters-out", [...takenOut]);
    store.set("letters-placed", placed);
    store.set("letters-stack", stack);
    $("#tidy").hidden = !Object.keys(placed).length;
  }

  function splitLetters() {
    const all = new Set(LETTERS.map((l) => l.slug));
    stashed = new Set([...stashed].filter((s) => all.has(s)));
    takenOut = new Set([...takenOut].filter((s) => all.has(s)));
    SLOTS = LETTERS.filter((l, i) => i < C.deskCount || takenOut.has(l.slug));
    DESK = SLOTS.filter((l) => !stashed.has(l.slug));
    CHEST = LETTERS.filter((l) => !DESK.includes(l));
    const onDesk = new Set(DESK.map((l) => l.slug));
    stack = stack.filter((s) => onDesk.has(s));
    for (const s of Object.keys(placed)) if (!onDesk.has(s)) delete placed[s];
  }

  function renderDesk(animate = true) {
    const box = $("#letters");
    box.innerHTML = "";
    deskEls.clear();
    if (!DESK.length) {
      box.style.height = "";
      box.innerHTML = `<p class="desk-msg">${LETTERS.length ? "Sorry, baby. No more letters! Read older letters in the chest." : "You read these fast... Please wait for more letters."}</p>`;
      return;
    }
    DESK.forEach((l, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "desk-letter" + (animate === true || animate === l.slug ? "" : " still");
      b.dataset.slug = l.slug;
      b.style.setProperty("--i", animate === true ? i : 0);
      b.setAttribute("aria-label", `${l.title}, ${shortDate(l.date)}`);
      b.setAttribute("aria-describedby", "desk-help");
      b.innerHTML = `<div class="outside" style="${paperStyle(l)}">${outsideHTML(l, readSet.has(l.slug))}</div>
        <span class="tag"><span class="tag-title">${esc(l.title)}</span><span class="tag-date">${esc(shortDate(l.date))}</span></span>`;
      b.addEventListener("click", () => { if (!b._dragged) requestOpen(l.slug); });
      b.addEventListener("pointerdown", (e) => startDrag(e, b, l));
      b.addEventListener("keydown", (e) => deskKey(e, b, l));
      b.addEventListener("touchmove", (e) => { if (drag && drag.el === b && drag.active) e.preventDefault(); }, { passive: false });
      b.addEventListener("contextmenu", (e) => { if (drag && drag.el === b) e.preventDefault(); });
      box.appendChild(b);
      deskEls.set(l.slug, b);
    });
    layoutDesk();
  }

  function layoutDesk() {
    const box = $("#letters");
    const W = box.clientWidth;
    const n = SLOTS.length;
    if (!DESK.length || !n) return;
    const cols = W > 1000 ? 4 : W > 660 ? 3 : 2;
    const rows = Math.ceil(n / cols);
    const cellW = W / cols;
    const dw = Math.min(cellW * (cols === 2 ? 0.92 : 0.84), 280);
    const dh = dw * aspect() / 3;
    const cellH = dh * 1.9 + (TOUCH ? 44 : 20); // room for the always-on title label on touch screens
    const H = rows * cellH;
    box.style.height = H + "px";
    geo = { W, H, dw, dh };
    SLOTS.forEach((l, i) => {
      const r = rng(hashStr(l.slug));
      const row = Math.floor(i / cols);
      const col = i % cols;
      const inRow = Math.min(cols, n - row * cols);
      const offset = (cols - inRow) / 2; // centre a short last row
      let cx = (col + offset + 0.5) * cellW + (r() - 0.5) * cellW * 0.18 + (row % 2 ? cellW * 0.06 : -cellW * 0.04);
      let cy = (row + 0.5) * cellH + (r() - 0.5) * cellH * 0.3;
      let rot = (r() - 0.5) * 20;
      const zJitter = r() > 0.5 ? 1 : 0;
      const el = deskEls.get(l.slug);
      if (!el) return;
      const p = placed[l.slug];
      if (p) { cx = p.x * W; cy = p.y * H; rot = p.rot; }
      ({ cx, cy } = clampPos(cx, cy));
      el.style.width = dw + "px";
      el.style.height = dh + "px";
      el.style.left = cx - dw / 2 + "px";
      el.style.top = cy - dh / 2 + "px";
      el.style.setProperty("--rot", rot.toFixed(1) + "deg");
      el.dataset.rot = rot;
      const s = stack.indexOf(l.slug);
      el.style.zIndex = String(s >= 0 ? n + 2 + s : n - i + zJitter);
    });
  }

  function clampPos(cx, cy) {
    const { W, H, dw, dh } = geo;
    return { cx: clamp(cx, dw / 2 + 6, W - dw / 2 - 6), cy: clamp(cy, dh / 2 + 6, H - dh / 2 - 6) };
  }

  function toTop(slug) {
    stack = stack.filter((s) => s !== slug);
    stack.push(slug);
  }

  function updateDeskSeal(slug) {
    const el = deskEls.get(slug);
    const l = LETTERS.find((x) => x.slug === slug);
    if (el && l) $(".outside", el).innerHTML = outsideHTML(l, readSet.has(slug));
  }

  // ---------- dragging letters ----------

  function overChest(x, y) {
    const r = $("#chest svg").getBoundingClientRect();
    const pad = 36;
    return x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad;
  }

  function startDrag(e, el, l) {
    if (state.busy || state.open || drag || e.button > 0) return;
    const r = el.getBoundingClientRect();
    drag = {
      el, l, id: e.pointerId, touch: e.pointerType !== "mouse",
      sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, px: e.clientX,
      offX: e.clientX - (r.left + r.width / 2), offY: e.clientY - (r.top + r.height / 2),
      active: false, tilt: 0, timer: 0, raf: 0,
    };
    // touch: press and hold to pick a letter up, so the page still scrolls normally
    if (drag.touch) drag.timer = setTimeout(() => drag && drag.el === el && activateDrag(), 260);
    window.addEventListener("pointermove", onDragMove);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", cancelDrag);
  }

  function onDragMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (drag.active) return;
    const dist = Math.hypot(drag.x - drag.sx, drag.y - drag.sy);
    if (drag.touch) { if (dist > 10) cancelDrag(); }
    else if (dist > 5) activateDrag();
  }

  function activateDrag() {
    clearTimeout(drag.timer);
    drag.active = true;
    drag.el.classList.add("dragging", "still");
    drag.el.style.zIndex = "2000";
    document.body.classList.add("dragging-letter");
    $("#chest").classList.add("drop-ready");
    if (drag.touch && navigator.vibrate) navigator.vibrate(12);
    drag.raf = requestAnimationFrame(dragFrame);
  }

  function dragFrame() {
    if (!drag || !drag.active) return;
    const edge = 70, vh = window.innerHeight;
    if (drag.y > vh - edge) window.scrollBy(0, Math.ceil((drag.y - (vh - edge)) / 4));
    else if (drag.y < edge) window.scrollBy(0, -Math.ceil((edge - drag.y) / 4));
    const box = $("#letters").getBoundingClientRect();
    const cx = drag.x - drag.offX - box.left;
    const cy = drag.y - drag.offY - box.top;
    drag.el.style.left = cx - geo.dw / 2 + "px";
    drag.el.style.top = cy - geo.dh / 2 + "px";
    drag.tilt = drag.tilt * 0.82 + clamp(drag.x - drag.px, -30, 30) * 0.3;
    drag.px = drag.x;
    drag.el.style.setProperty("--tilt", drag.tilt.toFixed(2) + "deg");
    const over = overChest(drag.x, drag.y);
    $("#chest").classList.toggle("drop-over", over);
    drag.el.classList.toggle("over-chest", over);
    drag.raf = requestAnimationFrame(dragFrame);
  }

  function finishDrag() {
    window.removeEventListener("pointermove", onDragMove);
    window.removeEventListener("pointerup", endDrag);
    window.removeEventListener("pointercancel", cancelDrag);
    clearTimeout(drag.timer);
    cancelAnimationFrame(drag.raf);
    document.body.classList.remove("dragging-letter");
    $("#chest").classList.remove("drop-ready", "drop-over");
    const d = drag;
    drag = null;
    if (d.active) {
      d.el.classList.remove("dragging", "over-chest");
      d.el.style.removeProperty("--tilt");
      // swallow the click that follows a drag
      d.el._dragged = true;
      setTimeout(() => { d.el._dragged = false; }, 0);
    }
    return d;
  }

  function cancelDrag() {
    if (!drag) return;
    const d = finishDrag();
    if (d.active) layoutDesk();
  }

  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = finishDrag();
    if (!d.active) return; // just a click: the click handler opens the letter
    if (overChest(d.x, d.y)) { putInChest(d.l); return; }
    const box = $("#letters").getBoundingClientRect();
    const { cx, cy } = clampPos(d.x - d.offX - box.left, d.y - d.offY - box.top);
    const rot = clamp(+d.el.dataset.rot + d.tilt * 0.4, -25, 25);
    placeLetter(d.l.slug, cx, cy, rot);
  }

  function placeLetter(slug, cx, cy, rot) {
    const el = deskEls.get(slug);
    placed[slug] = { x: cx / geo.W, y: cy / geo.H, rot };
    toTop(slug);
    saveDesk();
    el.classList.add("settling");
    layoutDesk();
    setTimeout(() => el.classList.remove("settling"), 450);
  }

  function deskKey(e, el, l) {
    const step = e.shiftKey ? 80 : 24;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key] && geo) {
      e.preventDefault();
      const [dx, dy] = moves[e.key];
      const { cx, cy } = clampPos(parseFloat(el.style.left) + geo.dw / 2 + dx, parseFloat(el.style.top) + geo.dh / 2 + dy);
      placeLetter(l.slug, cx, cy, +el.dataset.rot);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      putInChest(l, true);
    }
  }

  async function putInChest(l, viaKeyboard = false) {
    // on phones the hint under the chest goes away for good once a letter has been put in
    store.set("letters-hint-done", true);
    document.body.classList.add("hint-done");
    const el = deskEls.get(l.slug);
    if (!el) return;
    const chest = $("#chest");
    const cr = $("#chest svg").getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const dx = cr.left + cr.width / 2 - (er.left + er.width / 2);
    const dy = cr.top + cr.height * 0.45 - (er.top + er.height / 2);
    const rot = +el.dataset.rot;
    const next = DESK[DESK.indexOf(l) + 1] || DESK[DESK.indexOf(l) - 1];
    chest.classList.add("open");
    el.classList.add("still");
    el.style.pointerEvents = "none";
    el.style.zIndex = "2000";
    await el.animate([
      { transform: `rotate(${rot}deg)`, opacity: 1 },
      { transform: `translate(${dx}px, ${dy - 50}px) rotate(${rot * 0.3}deg) scale(.5)`, opacity: 1, offset: 0.65 },
      { transform: `translate(${dx}px, ${dy}px) rotate(0deg) scale(.22)`, opacity: 0 },
    ], { duration: T(560), easing: "cubic-bezier(.4,0,.6,1)", fill: "forwards" }).finished;

    stashed.add(l.slug);
    takenOut.delete(l.slug);
    splitLetters();
    saveDesk();
    el.remove();
    deskEls.delete(l.slug);
    if (!DESK.length) renderDesk(false); else layoutDesk();
    renderChest();
    chest.animate([{ transform: "scale(1)" }, { transform: "scale(1.06, .95)" }, { transform: "scale(1)" }], { duration: T(320), easing: "ease-out" });
    setTimeout(() => chest.classList.remove("open"), T(380));
    if (viaKeyboard) ((next && deskEls.get(next.slug)) || chest).focus();
  }

  function returnToDesk(slug) {
    const i = LETTERS.findIndex((l) => l.slug === slug);
    if (i < 0) return;
    stashed.delete(slug);
    if (i >= C.deskCount) takenOut.add(slug);
    splitLetters();
    toTop(slug);
    saveDesk();
    renderDesk(slug);
    renderChest();
    const el = deskEls.get(slug);
    if (el) {
      el.scrollIntoView({ block: "center", behavior: RM ? "auto" : "smooth" });
      el.focus({ preventScroll: true });
    }
  }

  function tidyDesk() {
    placed = {};
    stack = [];
    saveDesk();
    for (const el of deskEls.values()) el.classList.add("tidying");
    layoutDesk();
    setTimeout(() => { for (const el of deskEls.values()) el.classList.remove("tidying"); }, 700);
  }

  // ---------- the chest ----------

  function renderChest() {
    $("#chest-label").textContent = CHEST.length
      ? `The Chest · ${CHEST.length} letter${CHEST.length === 1 ? "" : "s"}`
      : "The Chest";
    const list = $("#ledger-list");
    if (!CHEST.length) {
      list.innerHTML = `<p class="ledger-empty">Drag a letter into the chest to keep them safe.</p>`;
      return;
    }
    let html = "", year = null;
    for (const l of CHEST) {
      const y = parseDate(l.date)?.y ?? "Undated";
      if (y !== year) { html += `<h3 class="ledger-year">${y}</h3>`; year = y; }
      const c = C.seals[sealColor(l)];
      html += `<div class="ledger-row">
        <button type="button" class="ledger-item" data-slug="${esc(l.slug)}">
          <span class="ld-date">${esc(shortDate(l.date).replace(/ \d{4}$/, ""))}</span>
          <span class="ld-title">${esc(l.title)}</span>
          <span class="ld-dot" style="background:radial-gradient(circle at 35% 35%, ${c.light}, ${c.base} 55%, ${c.dark})${readSet.has(l.slug) ? ";opacity:.45" : ""}" title="${readSet.has(l.slug) ? "Read" : "Sealed"}"></span>
        </button>
        <button type="button" class="ledger-out" data-out="${esc(l.slug)}" aria-label="Set ${esc(l.title)} on the desk">Set on desk</button>
      </div>`;
    }
    list.innerHTML = html;
  }

  function openArchive() {
    renderChest();
    $("#chest").classList.add("open");
    $("#archive").hidden = false;
    document.body.classList.add("locked");
    ($(".ledger-item") || $(".ledger-close")).focus();
  }

  function closeArchive(refocus = true) {
    $("#chest").classList.remove("open");
    $("#archive").hidden = true;
    if (!state.open) document.body.classList.remove("locked");
    if (refocus) $("#chest").focus();
  }

  // ---------- opening and closing a letter ----------

  function sheetDims() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const A = aspect();
    const w0 = Math.min(680, vw * 0.92);
    let ph = Math.floor((w0 * A) / 3);
    const maxH = vh - (vw <= 600 ? 110 : 120);
    if (ph * 3 > maxH) ph = Math.floor(maxH / 3);
    return { w: Math.round((ph * 3) / A), h: ph * 3, ph };
  }

  function applyDims(stage) {
    const d = sheetDims();
    stage.style.setProperty("--w", d.w + "px");
    stage.style.setProperty("--h", d.h + "px");
    stage.style.setProperty("--ph", d.ph + "px");
    return d;
  }

  const FOLD = {
    top: "translateZ(1px) rotateX(-180deg)",
    bot: "translateZ(2px) rotateX(180deg)",
    flat: "translateZ(0px) rotateX(0deg)",
  };

  async function run(el, keyframes, opts) {
    const a = el.animate(keyframes, { fill: "forwards", ...opts, duration: T(opts.duration) });
    await a.finished;
    try { a.commitStyles(); } catch (_) { /* element may be gone */ }
    a.cancel();
  }

  function originInfo(slug) {
    const el = deskEls.get(slug);
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.bottom > 0 && r.top < window.innerHeight) {
        return { el, cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: el.offsetWidth, rot: +el.dataset.rot || 0, fade: false };
      }
    }
    const chest = $("#chest svg");
    const cr = chest.getBoundingClientRect();
    if (cr.bottom > 0 && cr.top < window.innerHeight) {
      return { el: null, cx: cr.left + cr.width / 2, cy: cr.top + cr.height * 0.55, w: cr.width * 0.55, rot: 0, fade: true };
    }
    return { el: null, cx: window.innerWidth / 2, cy: window.innerHeight * 0.65, w: 120, rot: 0, fade: true };
  }

  function flipTransform(o, sheet, d) {
    const r = sheet.getBoundingClientRect(); // untransformed sheet box
    const sx = r.left + r.width / 2, sy = r.top + r.height / 2;
    const s = o.w / d.w;
    return `translate(${(o.cx - sx).toFixed(1)}px, ${(o.cy - sy).toFixed(1)}px) rotate(${o.rot}deg) scale(${s.toFixed(4)})`;
  }

  async function openLetter(l) {
    state.busy = true;
    state.open = l;
    const overlay = $("#overlay"), stage = $("#stage"), toolbar = $("#toolbar");
    const wasRead = readSet.has(l.slug);
    const o = originInfo(l.slug);
    state.origin = o;

    const d = applyDims(stage);
    const page = pageHTML(l);
    stage.setAttribute("aria-label", "Letter: " + l.title);
    stage.innerHTML = `<div class="sheet">
      <div class="sheet-shadow"></div>
      <div class="panel p-top" style="transform:${FOLD.top}">
        <div class="face front">${page}<div class="shade"></div></div>
        <div class="face back"><div class="outside" style="${paperStyle(l)}"></div></div>
      </div>
      <div class="panel p-mid">
        <div class="face front">${page}</div>
      </div>
      <div class="panel p-bot" style="transform:${FOLD.bot}">
        <div class="face front">${page}<div class="shade"></div></div>
        <div class="face back"><div class="outside" style="${paperStyle(l)}">${outsideHTML(l, wasRead)}</div></div>
      </div>
      <div class="reader" tabindex="0" hidden>${page}</div>
      <div class="edge"></div>
      <div class="scroll-hint">scroll to read on</div>
    </div>`;

    const sheet = $(".sheet", stage);
    const shadow = $(".sheet-shadow", stage);
    const top = $(".p-top", stage), bot = $(".p-bot", stage);
    const backdrop = $("#backdrop");

    overlay.hidden = false;
    document.body.classList.add("locked");
    document.title = `${l.title} · ${C.siteTitle}`;

    const start = flipTransform(o, sheet, d);
    sheet.style.transform = start;
    if (o.el) o.el.style.visibility = "hidden";

    // 1. lift the letter off the desk and bring it close
    backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: T(500), fill: "both" });
    await run(sheet, [
      { transform: start, opacity: o.fade ? 0 : 1 },
      { transform: "translate(0, -14px) rotate(0deg) scale(1.03)", opacity: 1, offset: 0.75 },
      { transform: "none", opacity: 1 },
    ], { duration: 760, easing: "cubic-bezier(.25,.8,.25,1)" });

    // 2. break the seal
    const seal = $(".p-bot .seal", stage);
    const crackLine = $(".crack polyline", seal);
    if (!wasRead) {
      await run(seal, [
        { transform: getComputedStyle(seal).transform },
        { transform: `${getComputedStyle(seal).transform} scale(.94)`, offset: 0.4 },
        { transform: getComputedStyle(seal).transform },
      ], { duration: 260, easing: "ease-out" });
      await run(crackLine, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 240, easing: "ease-in" });
    }
    const fall = (el, x, rot, delay) => run(el, [
      { transform: `translate(${x}%, 260%) rotate(${rot}deg)`, opacity: 0 },
    ], { duration: 720, delay: T(delay), easing: "cubic-bezier(.55,0,.85,.4)" });
    await Promise.all([
      fall($(".half.left", seal), -40, -50, 0),
      fall($(".half.right", seal), 35, 40, 60),
      run($(".crack", seal), [{ opacity: 0 }], { duration: 200 }),
      run($(".p-bot .cord", stage), [{ opacity: 0, transform: "translateY(-50%) rotate(-1.2deg) scaleX(1.08)" }], { duration: 500, delay: T(120) }),
    ]);
    markRead(l.slug);
    updateDeskSeal(l.slug);

    // 3. unfold: bottom panel first, then the top
    const shade = (panel) => $(".shade", panel).animate([{ opacity: 1 }, { opacity: 0 }], { duration: T(800), easing: "ease-in", fill: "forwards" });
    const ease = "cubic-bezier(.45,.05,.3,1)";
    shade(bot);
    await Promise.all([
      run(bot, [{ transform: FOLD.bot }, { transform: FOLD.flat }], { duration: 820, easing: ease }),
      run(shadow, [{ height: `${d.ph}px` }, { height: `${d.ph * 2}px` }], { duration: 820, easing: ease }),
    ]);
    shade(top);
    await Promise.all([
      run(top, [{ transform: FOLD.top }, { transform: FOLD.flat }], { duration: 820, easing: ease }),
      run(shadow, [{ top: `${d.ph}px`, height: `${d.ph * 2}px` }, { top: "0px", height: `${d.h}px` }], { duration: 820, easing: ease }),
    ]);

    // 4. swap the folding panels for the scrollable letter
    const reader = $(".reader", stage);
    reader.hidden = false;
    for (const p of stage.querySelectorAll(".panel")) p.style.visibility = "hidden";
    $(".edge", stage).classList.add("show");
    toolbar.classList.add("show");
    updateHandButton();
    reader.focus({ preventScroll: true });
    const hint = $(".scroll-hint", stage);
    if (reader.scrollHeight > reader.clientHeight + 10) {
      hint.classList.add("show");
      reader.addEventListener("scroll", () => hint.classList.remove("show"), { once: true });
    }
    state.busy = false;
  }

  async function closeLetter() {
    const l = state.open;
    if (!l) return;
    state.busy = true;
    const overlay = $("#overlay"), stage = $("#stage"), toolbar = $("#toolbar");
    const sheet = $(".sheet", stage);
    const reader = $(".reader", stage);
    const shadow = $(".sheet-shadow", stage);
    const top = $(".p-top", stage), bot = $(".p-bot", stage);
    const d = applyDims(stage);
    toolbar.classList.remove("show");
    $(".scroll-hint", stage).classList.remove("show");

    // 1. scroll back to the top of the page
    if (reader.scrollTop > 0) {
      reader.scrollTo({ top: 0, behavior: RM ? "auto" : "smooth" });
      const t0 = performance.now();
      while (reader.scrollTop > 1 && performance.now() - t0 < 1200) await new Promise(requestAnimationFrame);
      reader.scrollTop = 0;
    }

    // 2. swap back to the panels (refreshed in case the hand changed)
    const page = pageHTML(l);
    for (const f of stage.querySelectorAll(".face.front")) {
      const old = $(".page", f);
      old.insertAdjacentHTML("afterend", page);
      old.remove();
    }
    $(".p-bot .face.back .outside", stage).innerHTML = outsideHTML(l, true);
    for (const p of stage.querySelectorAll(".panel")) p.style.visibility = "";
    reader.hidden = true;
    $(".edge", stage).classList.remove("show");

    // 3. fold: top down, then bottom up
    const ease = "cubic-bezier(.5,0,.4,1)";
    const shade = (panel) => $(".shade", panel).animate([{ opacity: 0 }, { opacity: 1 }], { duration: T(650), easing: "ease-out", fill: "forwards" });
    shade(top);
    await Promise.all([
      run(top, [{ transform: FOLD.flat }, { transform: FOLD.top }], { duration: 650, easing: ease }),
      run(shadow, [{ top: "0px", height: `${d.h}px` }, { top: `${d.ph}px`, height: `${d.ph * 2}px` }], { duration: 650, easing: ease }),
    ]);
    shade(bot);
    await Promise.all([
      run(bot, [{ transform: FOLD.flat }, { transform: FOLD.bot }], { duration: 650, easing: ease }),
      run(shadow, [{ height: `${d.ph * 2}px` }, { height: `${d.ph}px` }], { duration: 650, easing: ease }),
    ]);

    // 4. return it to where it came from
    const o = originInfo(l.slug);
    const end = flipTransform(o, sheet, d);
    $("#backdrop").animate([{ opacity: 1 }, { opacity: 0 }], { duration: T(600), fill: "forwards" });
    await run(sheet, [
      { transform: "none", opacity: 1 },
      { transform: "translate(0, -10px) scale(1.02)", opacity: 1, offset: 0.2 },
      { transform: end, opacity: o.fade ? 0 : 1 },
    ], { duration: 700, easing: "cubic-bezier(.5,0,.25,1)" });

    for (const el of deskEls.values()) el.style.visibility = "";
    overlay.hidden = true;
    stage.innerHTML = "";
    document.body.classList.remove("locked");
    document.title = C.siteTitle;
    state.open = null;
    state.busy = false;
    if (o.el) o.el.focus({ preventScroll: true });
    if (CHEST.some((x) => x.slug === l.slug)) renderChest();
  }

  // ---------- routing (#/letter/slug) ----------

  function slugFromHash() {
    const m = location.hash.match(/^#\/letter\/(.+)$/);
    return m ? decodeURIComponent(m[1]) : null;
  }

  async function route() {
    if (state.busy) { state.queued = true; return; }
    const slug = slugFromHash();
    if (slug && (!state.open || state.open.slug !== slug)) {
      if (state.open) await closeLetter();
      const l = LETTERS.find((x) => x.slug === slug);
      if (l) await openLetter(l);
    } else if (!slug && state.open) {
      await closeLetter();
    }
    if (state.queued) { state.queued = false; route(); }
  }

  function requestOpen(slug) {
    if (state.busy) return;
    state.pushed = true;
    location.hash = "#/letter/" + encodeURIComponent(slug);
  }

  function requestClose() {
    if (state.busy || !state.open) return;
    if (state.pushed) {
      state.pushed = false;
      history.back();
    } else {
      history.replaceState(null, "", location.pathname + location.search);
      route();
    }
  }

  // ---------- plain / script toggle ----------

  function updateHandButton() {
    const btn = $("#hand-toggle");
    btn.setAttribute("aria-pressed", String(plainHand));
    $("#hand-label").textContent = plainHand ? "Script" : "Plain text";
  }

  function toggleHand() {
    plainHand = !plainHand;
    localStorage.setItem("letters-hand", plainHand ? "plain" : "script");
    const page = $("#stage .reader .page");
    if (page) page.classList.toggle("plain", plainHand);
    updateHandButton();
  }

  // ---------- start ----------

  async function init() {
    $("#site-title").textContent = C.siteTitle;
    $("#site-sub").textContent = C.siteSubtitle;
    document.title = C.siteTitle;

    $("#close-letter").addEventListener("click", requestClose);
    $("#hand-toggle").addEventListener("click", toggleHand);
    $("#backdrop").addEventListener("click", requestClose);
    $("#chest").addEventListener("click", openArchive);
    $("#tidy").addEventListener("click", tidyDesk);
    if (store.get("letters-hint-done", false)) document.body.classList.add("hint-done");
    for (const el of document.querySelectorAll("#archive [data-close]")) el.addEventListener("click", () => closeArchive());
    $("#ledger-list").addEventListener("click", (e) => {
      const out = e.target.closest(".ledger-out");
      if (out) { closeArchive(false); returnToDesk(out.dataset.out); return; }
      const item = e.target.closest(".ledger-item");
      if (!item) return;
      closeArchive(false);
      requestOpen(item.dataset.slug);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (drag) { cancelDrag(); return; }
      if (!$("#archive").hidden) closeArchive();
      else requestClose();
    });
    window.addEventListener("hashchange", route);

    let rt;
    window.addEventListener("resize", () => {
      clearTimeout(rt);
      rt = setTimeout(() => {
        layoutDesk();
        if (state.open && !state.busy) applyDims($("#stage"));
      }, 120);
    });

    try {
      LETTERS = await loadLetters();
    } catch (e) {
      console.error(e);
      $("#letters").innerHTML = `<p class="desk-msg">The letters could not be fetched. Please seek Mielan for assistance.</p>`;
      return;
    }
    splitLetters();
    saveDesk();
    renderDesk();
    renderChest();
    if (document.fonts) document.fonts.ready.then(layoutDesk);
    if (slugFromHash()) setTimeout(route, RM ? 0 : 500);
  }

  init();
})();
