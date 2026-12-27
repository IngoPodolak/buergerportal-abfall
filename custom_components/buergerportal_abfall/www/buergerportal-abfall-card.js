/*
 * Bürgerportal Abfall Card – Abfuhrtermine und Leerungen im Bubble-Card-Stil.
 * Wird von der Integration buergerportal_abfall automatisch geladen.
 *
 * type: custom:buergerportal-abfall-card
 * Optionen (alle optional):
 *   entities:            # sonst automatisch alle „Nächste Abholung“-Sensoren
 *     - entity: sensor.nachste_abholung_restmull
 *       name: Restmüll
 *       icon: mdi:delete
 *       color: "#9e9e9e"
 *   tap_action: "#Kalender"   # Pfad/Pop-up; sonst Details des Sensors
 *   animation: true           # dezente Animationen (Standard: an)
 */
const CARD_VERSION = "0.8.7";
const CARD_TAG = "buergerportal-abfall-card";

const TYPE_STYLES = [
  { match: ["rest"], color: "#8e959c", icon: "mdi:delete", order: 1, anim: "shake" },
  { match: ["papier", "pappe"], color: "#3d8bfd", icon: "mdi:newspaper-variant", order: 2, anim: "bob" },
  { match: ["lvp", "verpack", "gelb", "wertstoff"], color: "#ffcc00", icon: "mdi:recycle", order: 3, anim: "spin" },
  { match: ["bio"], color: "#a1693d", icon: "mdi:flower", order: 4, anim: "sway" },
  { match: ["schadstoff"], color: "#e53935", icon: "mdi:biohazard", order: 5, anim: "pulse" },
];

function styleFor(text) {
  const t = (text || "").toLowerCase();
  for (const s of TYPE_STYLES) {
    if (s.match.some((m) => t.includes(m))) return s;
  }
  return { color: "#78909c", icon: "mdi:trash-can-outline", order: 9, anim: "bob" };
}

// >>> ha-design v5: gemeinsame Designs für alle Karten. Gewählt wird zentral (Rondo oder Stil-Umschalter) oder je Karte mit „design“. Jede Karte bringt den Baustein selbst mit und funktioniert auch allein.
const HA_DESIGN = (() => {
  // Karten mit älterem Baustein bekommen jede Wahl weitergereicht
  const W = globalThis, prior = W.__haDesign; if (prior?.v >= 5) return prior;
  const LIST = ["none", "dark", "light", "oled", "mirror", "frosted", "frosted_light", "liquid", "glow"];
  const NAMES = {
    de: { none: "Standard", dark: "Dunkel", light: "Hell", oled: "OLED", mirror: "Smart Mirror", frosted: "Frosted Glass", frosted_light: "Frosted Hell", liquid: "Liquid Glass", glow: "Window Glow", auto: "Wie das Dashboard", label: "Design" },
    en: { none: "Default", dark: "Dark", light: "Light", oled: "OLED", mirror: "Smart mirror", frosted: "Frosted glass", frosted_light: "Frosted light", liquid: "Liquid glass", glow: "Window glow", auto: "Same as dashboard", label: "Design" },
  };
  // Farben: Kachel, Knopf, Schrift, Nebenschrift, Rand, Hintergrund der Ansicht
  const P = {
    dark: ["#1d1e22", "#303137", "#f2f3f5", "#a2a5ad", "transparent", "#111214"],
    light: ["#ffffff", "#e9ecf0", "#12151b", "#4c525e", "transparent", "#eef1f5"],
    oled: ["#000000", "transparent", "#f6f7f9", "#9a9da6", "transparent", "#000000"],
    mirror: ["#000000", "transparent", "#f6f7f9", "#9a9da6", "#1d1e22", "#000000"],
  };
  const CHROMIUM = /Chrome\//.test(W.navigator?.userAgent || "");
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(","), glass = (s) => ["frosted", "frosted_light", "liquid", "glow"].includes(s), bright = (s) => s === "light" || s === "frosted_light";
  const norm = (d) => { const s = LIST.includes(d?.style) ? d.style : "none"; const a0 = d?.alpha ?? (d?.transparency != null ? Math.max(0.04, Math.min(0.95, (100 - d.transparency) / 100)) : 0.4); return { style: s, alpha: s === "glow" ? Math.max(0.3, a0) : s === "frosted_light" ? Math.max(0.5, a0) : a0, blur: d?.blur ?? 20 }; };
  /** Milchglas ohne Dauerlast: Hinter allen Kacheln liegt ein einziges, vorab unscharf gerechnetes Hintergrundbild, ausgestanzt in ihrer Form. Beim Scrollen wandert nur die Schablone. Wo das nicht geht, gilt die echte Unschärfe. In Fenstern (off) ist der Grund schon matt. */
  const FROST = { filter: (b) => `var(--ha-frost-f,blur(${b}px))`, off: "--ha-frost-f:none;--ha-ice:off" };
  /** Alle Variablen, die Home Assistant, Bubble Card und die eigenen Karten auswerten. */
  function vars(d) {
    const { style: s, alpha: a, blur: b } = norm(d); if (s === "none") return {};
    const L = bright(s), p = P[s] || (L ? P.light : P.dark), ga = L ? Math.max(0.5, a) : a, c = L ? "255,255,255" : s === "frosted" ? "22,24,28" : "16,18,25", ink = glass(s) && !L ? "#ffffff" : p[2], mut = glass(s) ? (L ? "#363c47" : "#dcdee5") : p[3];
    const card = s === "liquid" ? `linear-gradient(135deg,rgba(255,255,255,${Math.min(0.3, a * 0.5 + 0.06)}),rgba(255,255,255,.02) 55%,rgba(0,0,0,${Math.min(0.6, a)}))` : glass(s) ? `rgba(${c},${ga})` : p[0];
    const btn = glass(s) ? (L ? "rgba(255,255,255,.8)" : s === "frosted" ? "rgba(15,15,15,.2)" : s === "liquid" ? GLASS.btn : "rgba(255,255,255,.15)") : p[1], solid = glass(s) ? (L ? "#f7f9fc" : "#1c1e23") : p[0], edge = s === "frosted" || s === "frosted_light" ? "transparent" : glass(s) ? (s === "liquid" ? "rgba(255,255,255,.28)" : "rgba(255,255,255,.08)") : p[4];
    const v = {
      "--ha-design": s, "--ha-card-background": card, "--card-background-color": solid, "--ha-card-border-color": edge, "--ha-card-border-width": edge === "transparent" ? "0px" : "1px", "--ha-card-box-shadow": s === "light" ? "0 1px 5px rgba(30,40,60,.08)" : s === "liquid" ? "inset 1px 1px 1px rgba(255,255,255,.35),inset -1px -1px 1px rgba(255,255,255,.1)" : "none",
      "--ha-card-backdrop-filter": s === "liquid" ? GLASS.blur(b) : s === "glow" ? `blur(${b}px) saturate(1.3)` : glass(s) ? FROST.filter(b) : "none",
      "--primary-text-color": ink, "--secondary-text-color": mut, "--rgb-primary-text-color": rgb(ink), "--secondary-background-color": glass(s) ? btn : s === "oled" ? "#1c1d21" : p[1] === "transparent" ? "#101114" : p[1], "--divider-color": L ? "rgba(20,30,50,.14)" : "rgba(255,255,255,.13)", "--ha-badge-background-color": card,
      "--bubble-main-background-color": card, "--bubble-button-main-background-color": card, "--bubble-secondary-background-color": btn, "--bubble-icon-background-color": btn, "--bubble-sub-button-background-color": btn, "--bubble-pop-up-main-background-color": glass(s) ? card : p[5], "--bubble-border": edge === "transparent" ? "none" : `1px solid ${edge}`, "color-scheme": L ? "light" : "dark",
    };
    if (!glass(s)) v["--primary-background-color"] = p[5];
    return v;
  }
  /** Liquid Glass nach dem Vorbild des iPhones: klar, heller Lichtsaum, Lichtbrechung am Rand. d ist die Abdunklung. */
  const GLASS = { face: (a) => `linear-gradient(135deg,rgba(255,255,255,.1),rgba(255,255,255,.02) 45%,rgba(255,255,255,.06)),rgba(0,0,0,${(a * 0.4).toFixed(3)})`, rim: "inset 0 0 0 .5px rgba(255,255,255,.26),inset 1px 1px 1.5px rgba(255,255,255,.55),inset -1px -1px 1.5px rgba(255,255,255,.3),0 2px 8px rgba(0,0,0,.28)", btn: "rgba(0,0,0,.3)", ink: "0 0 3px rgba(0,0,0,.45),0 1px 2px rgba(0,0,0,.35)", blur: (b) => `blur(${Math.max(1, Math.round(b / 7))}px) saturate(1.35)` };
  const bg = (s) => (s === "frosted_light" ? "linear-gradient(160deg,#d3e2f3,#e9edf4 50%,#f0dfe8) fixed" : P[s]?.[5]);
  const dash = () => (W.location?.pathname || "").split("/")[1] || "lovelace";
  let ud; const live = {};
  /** Was auf diesem Dashboard gerade gilt: Vorschau im Umschalter, sonst die gespeicherte Wahl. */
  let fb; const stored = (d = dash()) => (ud ? ud[d] ?? ud["*"] ?? null : undefined), now = () => norm(live[dash()] ?? stored() ?? fb);
  /** Vorgabe, solange der Benutzer noch nichts gewählt hat. */
  const fallback = (x) => { prior?.fallback?.(x); if (JSON.stringify(x) !== JSON.stringify(fb)) { fb = x; ping(); } };
  /** Zentrale Wahl speichern, für dieses oder für alle Dashboards. Hintergrundbilder bleiben je Dashboard erhalten. */
  const save = async (h, v, everywhere) => { const u = { ...((await h.callWS({ type: "frontend/get_user_data", key: "hc_glass" }))?.value || {}) }, d = dash(), k = { style: v.style, transparency: v.transparency, blur: v.blur, central: true, t: Date.now() }; u[d] = { ...u["*"], ...u[d], ...v, central: true, t: Date.now() }; if (everywhere) { for (const x of Object.keys(u)) u[x] = { ...u[x], ...k }; u["*"] = k; } await h.callWS({ type: "frontend/set_user_data", key: "hc_glass", value: u }); if (everywhere && h.user?.is_admin) h.callWS({ type: "frontend/set_system_data", key: "hc_glass", value: k }).catch(() => {}); ud = u; W.dispatchEvent(new Event("ha-design-store")); ping(); return u[d]; };
  /** Ansicht einfärben: gilt nach einer zentralen Wahl auch ohne Stil-Umschalter auf dem Dashboard, dann auch für fremde Karten. */
  const VIEW = /^HUI-(SECTIONS|MASONRY|PANEL|SIDEBAR)-VIEW$/; let drawn = [];
  const find = (n, out = [], k = 0) => { if (n && k < 9) for (const e of n.querySelectorAll("*")) { if (VIEW.test(e.tagName) || e.tagName === "HUI-VIEW-BACKGROUND") out.push(e); else if (e.shadowRoot && /^(HA-PANEL|HOME-ASSISTANT|HUI-|PARTIAL)/.test(e.tagName)) find(e.shadowRoot, out, k + 1); } return out; };
  const picture = (b) => (!b ? undefined : (host()?.__haDesign?.picture || W.__haDesign.picture)?.(b) || (/^(\/|https?:)/.test(b) ? `center / cover no-repeat fixed url(${JSON.stringify(b)})` : undefined));
  const chosen = () => { const c = stored(); return c ? (c.central ? c : null) : ud && fb; };
  const paint = () => {
    if (!W.document?.querySelector) return; for (const [e, k, v] of drawn) if (e.style.getPropertyValue(k) === v) e.style.removeProperty(k); drawn = [];
    const c = chosen(); if (live[dash()] || !c) return; const n = norm(c), black = n.style === "oled" || n.style === "mirror", b = (black ? "#000000" : picture(c.background)) || bg(n.style), put = (e, k, v) => { e.style.setProperty(k, v, k === "--view-background" ? "important" : ""); drawn.push([e, k, e.style.getPropertyValue(k)]); };
    for (const e of find(document.querySelector("home-assistant")?.shadowRoot)) if (VIEW.test(e.tagName)) for (const [k, v] of Object.entries(vars(n))) put(e, k, v); else if (b) put(e, "--view-background", b);
  };
  // ---------- Milchglas-Ebene ----------
  const roots = new Set(), sels = new WeakMap(), eyed = new WeakSet(); let plate, native = [], cutKey = "", due = false, pro;
  const see = (e) => { if (e && !eyed.has(e)) { eyed.add(e); (pro ??= new ResizeObserver(stamp)).observe(e); } };
  const stamp = () => { if (!due && plate) { due = true; requestAnimationFrame(cut); } };
  /** Glasflächen (sel) einer Karte anmelden. */
  const pane = (root, sel) => { if (!W.document || !root || !sel || sels.has(root)) return; sels.set(root, sel); roots.add(new WeakRef(root)); if (plate) { see(root.host); requestAnimationFrame(stamp); } };
  /** Schablone aus den Umrissen aller sichtbaren Glasflächen. */
  const cut = () => {
    due = false; if (!plate?.isConnected) return; const o = plate.getBoundingClientRect(), L = []; let d = "";
    for (const w of roots) { const r = w.deref(); if (!r) { roots.delete(w); continue; } if (r.host.isConnected) { see(r.host); L.push(...r.querySelectorAll(sels.get(r))); } }
    for (const e of [...L, ...native]) {
      if (!e.isConnected) continue; const c = getComputedStyle(e); if (c.getPropertyValue("--ha-ice").trim() !== "on" || (/^rgba\(.*, 0\)$/.test(c.backgroundColor) && c.backgroundImage === "none") || c.visibility === "hidden" || c.opacity === "0") continue; see(e);
      const b = e.getBoundingClientRect(), w = b.width, h = b.height; if (w < 1 || h < 1) continue; const x = b.x - o.x, y = b.y - o.y, f = (v) => Math.max(0, Math.min(parseFloat(v) || 0, w / 2, h / 2)), n = (v) => +v.toFixed(1), [p, q, r, s] = [c.borderTopLeftRadius, c.borderTopRightRadius, c.borderBottomRightRadius, c.borderBottomLeftRadius].map(f), k = (v, X, Y) => (v ? `a${n(v)} ${n(v)} 0 0 1 ${n(X)} ${n(Y)}` : "");
      d += `M${n(x + p)} ${n(y)}h${n(w - p - q)}${k(q, q, q)}v${n(h - q - r)}${k(r, -r, r)}h${n(-(w - r - s))}${k(s, -s, -s)}v${n(-(h - s - p))}${k(p, p, -p)}z`;
    }
    if (d !== cutKey) { cutKey = d; plate.style.clipPath = d ? `path("${d}")` : "inset(50%)"; }
  };
  // Verschiebt sich etwas in einer Karte mit eigenem Rollbereich, zieht die Schablone nach
  W.document?.addEventListener("scroll", (e) => { if (e.target !== document) stamp(); }, { capture: true, passive: true });
  let ice = [], iceKey = "", iceUrl, iceT = []; const icy = (els) => { for (const e of ice) if (!els?.includes(e)) for (const k of ["--ha-frost-f", "--ha-ice"]) e.style.removeProperty(k); ice = els || []; for (const e of ice) if (e.style.getPropertyValue("--ha-ice") !== "on") { e.style.setProperty("--ha-ice", "on"); e.style.setProperty("--ha-frost-f", "none"); } if (!els) { plate?.remove(); plate = undefined; } };
  /** Ebene in die Ansicht legen, direkt über den Hintergrund. */
  const lay = (els, url) => {
    if (!url) { plate?.remove(); plate = undefined; return icy(els); } const v = els.at(-1); if (!v?.shadowRoot) return icy();
    if (!plate) { plate = document.createElement("div"); plate.setAttribute("aria-hidden", "true"); plate.style.cssText = "position:absolute;z-index:-1;inset:0;pointer-events:none;clip-path:inset(50%)"; cutKey = ""; const i = document.createElement("img"); i.alt = ""; i.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;max-width:none;will-change:transform"; plate.append(i); }
    if (plate.firstChild.src !== url) plate.firstChild.src = url; if (plate.parentNode !== v.shadowRoot) v.shadowRoot.append(plate);
    native = []; const go = (r, k) => { if (k < 14) for (const e of r.querySelectorAll("*")) { const t = e.localName; if (t === "ha-card") native.push(e); else if (t === "hui-card" || t === "hui-section" || t === "hui-grid-section") see(e); if (e.shadowRoot && !sels.has(e.shadowRoot)) go(e.shadowRoot, k + 1); } }; go(v.shadowRoot, 0); see(v); icy(els); cut();
  };
  const chill = async (src, blur, w, h) => {
    const im = new Image(); im.src = src; await im.decode(); const s = Math.min(1, Math.max(0.2, 4 / blur)), p = Math.ceil(blur * 3), k = Math.max(w / im.naturalWidth, h / im.naturalHeight), dw = im.naturalWidth * k, dh = im.naturalHeight * k, x = (w - dw) / 2, y = (h - dh) / 2;
    const C = (a, b) => { const c = document.createElement("canvas"); c.width = Math.ceil(a * s); c.height = Math.ceil(b * s); return [c, c.getContext("2d")]; }, [a, A] = C(w + 2 * p, h + 2 * p), [o, O] = C(w, h); A.imageSmoothingQuality = "high"; A.scale(s, s);
    A.drawImage(im, x, y, dw + 2 * p, dh + 2 * p); A.drawImage(im, x + p, y + p, dw, dh); O.filter = `blur(${blur * s}px)`; O.drawImage(a, -p * s, -p * s); return new Promise((r, n) => o.toBlob((q) => (q ? r(URL.createObjectURL(q)) : n()), "image/webp", 0.95));
  };
  const views = () => find(document.querySelector("home-assistant")?.shadowRoot);
  const frost = async () => {
    if (!W.document?.querySelector || !CHROMIUM) return; const n = now(), all = views(), els = all.filter((e) => VIEW.test(e.tagName)), back = all.filter((e) => e.tagName === "HUI-VIEW-BACKGROUND").pop(); if (back) watch(back);
    let off; try { off = W.localStorage.getItem("ha-frost") === "off"; } catch (e) { /* gesperrt */ } if (!n.style.startsWith("frosted") || !els.length || !back || off) { iceKey = ""; return icy(); }
    const c = getComputedStyle(back), d = document.documentElement, w = d.clientWidth, h = d.clientHeight, i = c.backgroundImage, src = /^url\("([^"]+)"\)$/.exec(i)?.[1], key = [i, c.backgroundSize, c.opacity, c.display, n.blur, w, h].join("|"); if (key === iceKey) return iceUrl !== undefined ? lay(els, iceUrl) : icy();
    // Farbe oder Verlauf sehen unscharf genauso aus wie scharf, dort genügt es, die Unschärfe wegzulassen
    const r = back.getBoundingClientRect(), whole = c.backgroundAttachment === "fixed" || (c.position === "fixed" && r.width >= w - 1 && r.height >= h - 1); let url; iceKey = key;
    if (c.display === "none" || c.opacity !== "1") url = undefined; else if (!i.includes("url(")) url = "";
    else if (whole && src && c.backgroundSize === "cover" && c.backgroundPosition === "50% 50%") { try { url = await chill(src, n.blur, w, h); if (iceKey !== key) return URL.revokeObjectURL(url); } catch (e) { /* fremder Server oder Bild fehlt: echte Unschärfe */ } }
    const old = iceUrl; iceUrl = url; const v = views().filter((e) => VIEW.test(e.tagName)); if (url === undefined) icy(); else lay(v, url); if (old) setTimeout(() => URL.revokeObjectURL(old), 3000);
  };
  // Wechselt das Bild, zieht das Glas sofort nach
  let eye, seen0; const watch = (e) => { if (e === seen0) return; seen0 = e; eye?.disconnect(); eye = new MutationObserver(() => { clearTimeout(iceT[1]); iceT[1] = setTimeout(frost, 30); }); eye.observe(e, { attributes: true }); };
  const freeze = () => { iceT.forEach(clearTimeout); iceT = [0, 120, 500, 1500, 4000, 9000].map((t) => setTimeout(frost, t)); };
  W.addEventListener?.("resize", () => { clearTimeout(iceT[0]); iceT[0] = setTimeout(frost, 250); });
  // Nach dem Bearbeiten baut Home Assistant die Ansicht neu auf
  if (W.document) setInterval(() => { if (!document.hidden) frost(); }, 20000);
  let pt; const repaint = () => { freeze(); clearTimeout(pt); pt = setTimeout(() => { paint(); if (chosen()) pt = setTimeout(paint, 1200); }, 80); };
  const all = new Set(), ping = () => { repaint(); W.dispatchEvent?.(new Event("ha-design")); for (const r of all) { const f = r.deref(); f ? f._haDesign?.() : all.delete(r); } };
  const set = (d, x) => { prior?.set?.(d, x); const o = JSON.stringify(live[d]); if (x) live[d] = x; else delete live[d]; if (!o !== !x) paint(); if (o !== JSON.stringify(live[d])) ping(); };
  /** Fenster von Home Assistant: die Seite selbst oder, bei Apps in der Seitenleiste, die Seite darüber. */
  const host = () => { for (const w of [W, W.parent, W.top]) try { if (w?.document?.querySelector("home-assistant")) return w; } catch (e) { /* fremde Adresse */ } return null; };
  /** Zuletzt zentral getroffene Wahl, für Apps ohne eigenes Dashboard. */
  const latest = () => Object.values(ud || {}).filter((x) => x?.central).sort((a, b) => (b.t || 0) - (a.t || 0))[0] || null;
  if (W.document) (function sub(n) { const c = host()?.document.querySelector("home-assistant")?.hass?.connection; if (!c) return n < 60 && setTimeout(sub, 500, n + 1); c.subscribeMessage((m) => { if (!W.document) return; ud = m.value || {}; W.dispatchEvent(new Event("ha-design-store")); ping(); }, { type: "frontend/subscribe_user_data", key: "hc_glass" }).then((un) => { if (host() !== W) W.addEventListener("pagehide", () => un?.(), { once: true }); }).catch(() => {}); })(0);
  W.addEventListener?.("location-changed", () => setTimeout(ping, 60));
  // Standard: flach in den Farben von Bubble Card, sonst denen des Themes
  const FACE = "var(--bubble-button-main-background-color,var(--bubble-main-background-color,var(--background-color-2,var(--secondary-background-color,var(--card-background-color,#282828)))))", KNOB = "var(--bubble-sub-button-background-color,var(--bubble-icon-background-color,var(--bubble-secondary-background-color,var(--card-background-color,var(--ha-card-background,#1c1c1c)))))";
  const flat = (o) => (o.box ? `${o.box}{background:${FACE}!important;border:0!important;box-shadow:none!important;-webkit-backdrop-filter:var(--ha-card-backdrop-filter,none)!important;backdrop-filter:var(--ha-card-backdrop-filter,none)!important}` : "") + (o.btn ? `${o.btn}{background:${KNOB}!important}` : "");
  /** Regeln je Karte. o: box Flächen, btn ruhige Knöpfe, on aktive Knöpfe, ico Symbolkreise, fill Reglerstand, color Farbe, extra(style). */
  function css(d, o = {}) {
    const n = norm(d), s = n.style; if (s === "none") return flat(o) + (o.extra?.(s, n) || ""); const V = vars(n); let r = `:host{${Object.entries(V).map(([k, v]) => `${k}:${v}`).join(";")};color:var(--primary-text-color)}`;
    const L = bright(s), G = glass(s), a = n.alpha, C = `var(--ha-c,${o.color || (s === "glow" ? "#fff" : "transparent")})`, mix = (c, p) => `color-mix(in srgb,${c} ${p}%,transparent)`, I = "var(--primary-text-color)", imp = "!important";
    // Milchglas-Kante und Schimmer wie in Rondo
    const rim = L ? "inset 0 1px 0 rgba(255,255,255,.95),inset 0 0 0 1px rgba(20,30,50,.05),0 1px 5px rgba(30,40,60,.07)" : `inset 0 1px 0 rgba(255,255,255,.15),inset 0 0 0 1px ${mix(I, 7)}`, sheen = L ? `linear-gradient(160deg,rgba(255,255,255,.6),transparent 55%,${mix(I, 4)})` : `linear-gradient(160deg,${mix(I, 8)},${mix(I, 1.5)} 55%,${mix(I, 4)})`;
    const face = s === "dark" ? P.dark[0] : s === "light" ? "#fff" : `rgba(16,18,25,${a})`, shine = `radial-gradient(150px 90px at 24px 24px,${mix(C, 26)},transparent),radial-gradient(60% 70% at 100% 100%,${mix(C, 14)},transparent),${sheen},${face}`;
    const area = { dark: [shine, rim], light: [shine, rim], frosted: [V["--ha-card-background"], "none"], frosted_light: [V["--ha-card-background"], "none"], liquid: [GLASS.face(a), GLASS.rim], glow: [`radial-gradient(600px 220px at 0 0,${mix(C, 34)},transparent 65%),linear-gradient(135deg,${mix(C, 16)},${mix(C, 8)}),${face}`, `inset 0 0 0 1px ${mix(C, 30)},0 0 16px ${mix(C, 16)}`] }[s];
    if (o.solid) r += `${o.solid}{background:var(--ha-card-background)${imp};color:var(--primary-text-color)${imp}}`;
    if (o.box && area) r += `${o.box}{background:${area[0]}${imp};box-shadow:${area[1]}${imp};border:0${imp};-webkit-backdrop-filter:${V["--ha-card-backdrop-filter"]}${imp};backdrop-filter:${s === "liquid" ? `var(--ha-lens,${V["--ha-card-backdrop-filter"]})` : V["--ha-card-backdrop-filter"]}${imp}${s === "liquid" ? ";text-shadow:" + GLASS.ink : ""}}`;
    if (o.btn && area) r += `${o.btn}{background:${V["--bubble-sub-button-background-color"]}${imp}}`;
    if (o.ico && o.color && s !== "mirror") r += `${o.ico}{background:color-mix(in srgb,${C} 22%,${s === "oled" ? "#1c1d21" : V["--bubble-sub-button-background-color"]})${imp}}`;
    if (s === "mirror" && o.box) r += `${o.box}{border:0!important;box-shadow:inset 0 0 0 1px ${P[s][4]}!important}`;
    // Fenster wie in Rondo: Glas scheint durch, OLED und Spiegel sind reines Schwarz
    const pane = s === "frosted" ? [`rgba(22,24,28,${a})`, `blur(${n.blur}px)`, "none"] : s === "frosted_light" ? [`rgba(255,255,255,${Math.max(0.45, a)})`, `blur(${n.blur}px)`, "none"] : s === "liquid" ? [`linear-gradient(135deg,rgba(255,255,255,.1),transparent 45%),rgba(16,18,24,.55)`, "blur(30px) saturate(1.6)", GLASS.rim] : G ? [`${sheen},rgba(14,16,22,.74)`, "blur(34px) saturate(1.4)", rim] : s === "dark" || s === "light" ? [`${sheen},${L ? "#f1f3f6" : "#0f1013"}`, "none", `${rim},0 20px 60px rgba(0,0,0,.5)`] : ["#000", "none", "none"];
    r += `dialog{${FROST.off};background:${pane[0]}${imp};-webkit-backdrop-filter:${pane[1]};backdrop-filter:${pane[1]};box-shadow:${pane[2]}}`; if (s.startsWith("frosted")) r += `dialog::backdrop{background:rgba(0,0,0,.2)${imp}}`;
    // OLED: flach und rahmenlos. Nur was eingeschaltet ist, bekommt eine Fläche.
    if (s === "oled") { if (o.box) r += `${o.box}{background:none!important;box-shadow:none!important;border:0!important}`; if (o.btn) r += `${o.btn}{background:none!important;box-shadow:none!important}`; }
    if (s === "mirror") { const c = o.color || "currentColor"; if (o.box) r += `${o.box}{background:none!important}`; if (o.ico) r += `${o.ico}{background:none!important}`; if (o.btn) r += `${o.btn}{background:none!important;box-shadow:inset 0 0 0 1px #34363c!important}`; if (o.on) r += `${o.on}{background:none!important;color:${c}!important;box-shadow:inset 0 0 0 1.5px ${c}!important}`; if (o.fill) r += `${o.fill}{background:linear-gradient(90deg,transparent,color-mix(in srgb,${o.fillColor || c} 26%,transparent))!important;box-shadow:inset 0 -2px 0 ${o.fillColor || c}!important}`; }
    return r + (o.extra?.(s, n) || "");
  }
  // Lichtbrechung am Rand: Verschiebungskarte passend zur Größe der Fläche. Das kann nur Chromium, sonst bleibt klares Glas ohne Verzerrung.
  const maps = new Map();
  function bend(w, h, r) {
    const key = `${w}x${h}x${r}`; if (maps.has(key)) return maps.get(key); if (maps.size > 80) maps.delete(maps.keys().next().value);
    const box = `x="0" y="0" height="${h}" width="${w}"`, e = 4, k = 100, c = 3, svg = (x) => "data:image/svg+xml;utf8," + encodeURIComponent(`<svg height="${h}" width="${w}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">${x}</svg>`), p = (n) => [Math.ceil((r / n) * 15), Math.floor(100 - (r / n) * 15)], [y1, y2] = p(h), [x1, x2] = p(w);
    const map = svg(`<style>.m{mix-blend-mode:screen}</style><defs><linearGradient id="Y" x1="0" x2="0" y1="${y1}%" y2="${y2}%"><stop offset="0%" stop-color="#0F0"/><stop offset="100%" stop-color="#000"/></linearGradient><linearGradient id="X" x1="${x1}%" x2="${x2}%" y1="0" y2="0"><stop offset="0%" stop-color="#F00"/><stop offset="100%" stop-color="#000"/></linearGradient></defs><rect ${box} fill="#808080"/><g filter="blur(2px)"><rect ${box} fill="#000080"/><rect ${box} fill="url(#Y)" class="m"/><rect ${box} fill="url(#X)" class="m"/><rect x="${e}" y="${e}" height="${h - 2 * e}" width="${w - 2 * e}" fill="#808080" rx="${r}" ry="${r}" filter="blur(${e}px)"/></g>`);
    const ch = (n, i) => `<feDisplacementMap in="SourceGraphic" in2="map" scale="${k + c * n}" xChannelSelector="R" yChannelSelector="G"/><feColorMatrix type="matrix" values="${[0, 1, 2].map((j) => (j === i ? [0, 1, 2, 3, 4].map((q) => (q === i ? 1 : 0)).join(" ") : "0 0 0 0 0")).join(" ")} 0 0 0 1 0" result="c${i}"/>`;
    const url = svg(`<defs><filter id="g" color-interpolation-filters="sRGB"><feImage ${box} href="${map}" result="map"/>${ch(2, 0)}${ch(1, 1)}${ch(0, 2)}<feBlend in="c0" in2="c1" mode="screen"/><feBlend in2="c2" mode="screen"/></filter></defs>`) + "#g";
    maps.set(key, url); return url;
  }
  // Lichtbrechung kostet Leistung. Ruckelt ein Gerät damit, bleibt dort klares Glas ohne Verzerrung (localStorage „ha-lens“: on, off, slow).
  const mem = (v) => { try { if (v) W.localStorage.setItem("ha-lens", v); return W.localStorage.getItem("ha-lens"); } catch (e) { return v; } };
  let strong = mem() !== "off" && mem() !== "slow", probed = false; const benders = new Set();
  const probe = () => {
    if (probed || mem() === "on" || !W.requestAnimationFrame) return; probed = true;
    setTimeout(() => { let n = 0; const t = performance.now(), f = () => { if (document.hidden) { probed = false; return; } n++; const d = performance.now() - t; if (d < 3000) requestAnimationFrame(f); else if (n / d * 1000 < 24) { strong = false; mem("slow"); for (const k of benders) k(); } }; if (document.hidden) probed = false; else requestAnimationFrame(f); }, 2500);
  };
  /** Flächen (sel) im root mit der Lichtbrechung versorgen, solange on() gilt. Gibt eine Funktion zum Auffrischen zurück. */
  function lens(root, sel, on) {
    if (!CHROMIUM || !root || !sel || !W.ResizeObserver) return () => {}; let t = 0, mo, seen = new WeakMap();
    const run = () => {
      t = 0; const act = strong && on(), els = root.querySelectorAll(sel);
      if (!act) { if (mo) { mo.disconnect(); mo = undefined; ro.disconnect(); seen = new WeakMap(); for (const e of els) e.style.removeProperty("--ha-lens"); } return; }
      probe(); if (!mo) { mo = new MutationObserver(kick); mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] }); }
      for (const e of els) {
        const w = Math.round(e.offsetWidth), h = Math.round(e.offsetHeight); if (!seen.has(e)) { seen.set(e, ""); ro.observe(e); } if (w < 24 || h < 24 || w * h > 120000) { if (e.style.getPropertyValue("--ha-lens")) e.style.removeProperty("--ha-lens"); continue; }
        const r = Math.round(Math.min(parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0, h / 2, w / 2)), k = `${w}x${h}x${r}`; if (seen.get(e) === k && e.style.getPropertyValue("--ha-lens")) continue;
        seen.set(e, k); e.style.setProperty("--ha-lens", `${GLASS.blur(now().blur)} url("${bend(w, h, r)}")`);
      }
    }, kick = () => { if (!t) t = setTimeout(run, 60); }, ro = new ResizeObserver(kick);
    benders.add(kick); kick(); return kick;
  }
  /** Karte anschließen: el braucht einen Shadow Root. get liefert die eigene Wahl der Karte oder „auto“. */
  function attach(el, get, o = {}) {
    const root = o.root || el.shadowRoot, sh = root && new CSSStyleSheet(); let last, keys = [], cur; if (root) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sh]; const bent = lens(root, o.box, () => cur === "liquid"); pane(root, o.box);
    const f = () => { const own = get?.(), n = own && own !== "auto" && LIST.includes(own) ? { ...now(), style: own } : now(), k = JSON.stringify(n); if (k === last) return; last = k; cur = n.style; bent(); if (sh) sh.replaceSync(css(n, o)); else { for (const x of keys) el.style.removeProperty(x); const V = vars(n); keys = Object.keys(V); for (const x of keys) el.style.setProperty(x, V[x]); } el.dataset.design = n.style; o.changed?.(n.style); }, sc = el.setConfig;
    // Attribute darf ein Element erst nach dem Erzeugen bekommen. Eine Änderung im Karten-Editor wirkt sofort.
    if (sc) el.setConfig = function (c) { const x = sc.call(this, c); queueMicrotask(f); return x; };
    el._haDesign = f; all.add(new WeakRef(el)); queueMicrotask(f); return f;
  }
  const lang = (l) => (String(l || W.document?.documentElement.lang || "de").startsWith("de") ? "de" : "en"), options = (l) => ["auto", ...LIST.slice(1)].map((value) => ({ value, label: NAMES[lang(l)][value] })), field = (l) => ({ name: "design", selector: { select: { mode: "dropdown", options: options(l) } } });
  return (W.__haDesign = { v: 5, FROST, pane, LIST, NAMES, vars, bg, css, now, set, stored, save, fallback, attach, options, field, glass, bright, norm, lens, GLASS, latest, host, background: picture });
})();
// <<< ha-design

class BuergerportalAbfallCard extends HTMLElement {
  static getStubConfig() {
    return {};
  }

  static getConfigForm() {
    return {
      schema: [HA_DESIGN.field(), { name: "animation", selector: { boolean: {} } }, { name: "tap_action", selector: { text: {} } }],
      computeLabel: (s) => ({ design: "Design", animation: "Symbole bewegen", tap_action: "Ziel beim Antippen (z. B. #Abfall)" })[s.name],
    };
  }

  setConfig(config) {
    this._config = { animation: true, ...config };
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      HA_DESIGN.attach(this, () => this._config?.design, { solid: "ha-card", box: "ha-card", ico: ".area:not(.today):not(.tomorrow) .ic",
        extra: (s) => `.area:nth-child(odd){border-right-color:var(--divider-color)}.area:nth-child(-n+2){border-bottom-color:var(--divider-color)}.track{background:var(--divider-color)}.area.today,.area.tomorrow{color:#fff}` + (s === "mirror" ? ".area:nth-child(1){border-top-left-radius:var(--bubble-border-radius,28px)}.area:nth-child(2){border-top-right-radius:var(--bubble-border-radius,28px)}.area:nth-child(odd):nth-last-child(-n+2){border-bottom-left-radius:var(--bubble-border-radius,28px)}.area:nth-child(even):last-child{border-bottom-right-radius:var(--bubble-border-radius,28px)}.area.today,.area.tomorrow{background:none;color:inherit;box-shadow:inset 0 0 0 1.5px var(--c)}.area.today .ic,.area.tomorrow .ic{background:none}.area.today .fill,.area.tomorrow .fill{background:var(--c)}.area.today .badge,.area.tomorrow .badge{background:none;color:var(--c);border:1px solid var(--c)}" : "") });
    }
    this._lastKey = null;
  }

  getCardSize() {
    return 3;
  }

  getGridOptions() {
    return { columns: 12, rows: 3, min_rows: 3 };
  }

  set hass(hass) {
    const old = this._hass, now = Date.now();
    this._hass = hass;
    // Meldungen anderer Geräte gehen diese Karte nichts an. Neue Tonnen findet sie spätestens nach 30 Sekunden.
    if (old && this._lastKey && this._ids?.length && now - this._at < 30000 && old.entities === hass.entities && this._ids.every((id) => old.states[id] === hass.states[id])) return;
    const items = this._items();
    this._ids = items.map((i) => i.entity); this._at = now;
    const key = JSON.stringify(items.map((i) => [i.entity, i.state, i.attrs.datum, i.attrs.leerungen, i.attrs.tage]));
    if (key === this._lastKey) return;
    this._lastKey = key;
    this._render(items);
  }

  _items() {
    const hass = this._hass;
    let list = this._config.entities;
    if (!list || !list.length) {
      list = Object.keys(hass.states)
        .filter(
          (id) =>
            id.startsWith("sensor.") &&
            hass.states[id].attributes.abfallart !== undefined &&
            hass.states[id].attributes.termine !== undefined
        )
        .map((id) => ({ entity: id }));
    }
    return list
      .map((e) => (typeof e === "string" ? { entity: e } : e))
      .filter((e) => hass.states[e.entity])
      .map((e) => {
        const st = hass.states[e.entity];
        const a = st.attributes;
        const base = styleFor(a.abfallart || a.anzeigename || e.entity);
        return {
          entity: e.entity,
          state: st.state,
          attrs: a,
          name: e.name || a.anzeigename || a.abfallart || e.entity,
          icon: e.icon || base.icon,
          color: e.color || a.farbe || base.color,
          order: e.order !== undefined ? e.order : base.order,
          anim: e.animation || base.anim,
        };
      })
      .sort((x, y) => x.order - y.order);
  }

  _fmtDate(iso) {
    if (!iso) return "";
    const d = new Date(iso + "T12:00:00");
    return d.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(".,", ",");
  }

  _when(days) {
    if (days === undefined || days === null) return "kein Termin";
    if (days === 0) return "Heute";
    if (days === 1) return "Morgen";
    return `in ${days} Tagen`;
  }

  _render(items) {
    const areas = items
      .map((i, idx) => {
        const a = i.attrs;
        const counted = a.inklusive !== undefined && a.inklusive !== null && a.leerungen !== undefined;
        const pct = counted && a.inklusive > 0 ? Math.min(100, Math.round((a.leerungen / a.inklusive) * 100)) : 0;
        const cls = a.tage === 0 ? "today" : a.tage === 1 ? "tomorrow" : "";
        return `
          <div class="area ${cls}" style="--c:${i.color};--d:${idx * 0.7}s" data-idx="${idx}">
            <div class="row">
              <div class="ic a-${i.anim}"><ha-icon icon="${i.icon}"></ha-icon></div>
              <div class="name">${i.name}</div>
            </div>
            ${
              cls
                ? `<div class="when"><span class="badge">${a.tage === 0 ? "HEUTE" : "MORGEN"}</span></div>`
                : `<div class="when">${this._when(a.tage)}</div>`
            }
            <div class="foot">
              <div class="date">${this._fmtDate(a.datum)}</div>
              ${counted ? `<div class="cnt">${a.leerungen}<span>/${a.inklusive}</span></div>` : ""}
            </div>
            ${
              counted
                ? `<div class="track"><div class="fill" style="width:${pct}%"></div></div>`
                : `<div class="track none"></div>`
            }
          </div>`;
      })
      .join("");

    const anim = this._config.animation !== false;

    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; height: 100%; }
        ha-card {
          height: 100%;
          min-height: 172px;
          box-sizing: border-box;
          overflow: hidden;
          border: none;
          border-radius: var(--bubble-border-radius, 28px);
          background: var(--bubble-button-main-background-color,var(--bubble-main-background-color,var(--background-color-2,var(--secondary-background-color,var(--card-background-color,#282828)))));
          box-shadow: none;
          color: var(--primary-text-color, #fff);
        }
        .grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          grid-template-rows: 1fr 1fr;
          height: 100%;
        }
        .area {
          position: relative;
          display: flex;
          flex-direction: column;
          justify-content: center;
          padding: 10px 16px 12px 16px;
          min-width: 0;
          overflow: hidden;
          cursor: pointer;
          -webkit-tap-highlight-color: transparent;
          transition: background .25s ease;
        }
        .area:nth-child(odd)  { border-right: 1px solid rgba(255,255,255,0.07); }
        .area:nth-child(-n+2) { border-bottom: 1px solid rgba(255,255,255,0.07); }
        .area:hover { background: rgba(255,255,255,0.04); }
        .area > * { flex-shrink: 0; }
        .row { display: flex; align-items: center; gap: 9px; min-width: 0; }
        .ic {
          width: 28px; height: 28px; min-width: 28px;
          border-radius: 50%;
          background: color-mix(in srgb, var(--c) 22%, transparent);
          display: flex; align-items: center; justify-content: center;
        }
        .ic ha-icon { --mdc-icon-size: 17px; color: var(--c); }
        .name {
          flex: 1; min-width: 0;
          font-weight: 600; font-size: 14px;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .foot { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin: 1px 0 0 37px; }
        .cnt { font-size: 13px; font-weight: 600; white-space: nowrap; }
        .cnt span { font-size: 11px; font-weight: 400; opacity: .55; }
        .when { font-size: 13px; line-height: 17px; margin: 5px 0 0 37px; opacity: .92; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .date { font-size: 12px; line-height: 15px; opacity: .5; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
        .track {
          position: absolute; left: 16px; right: 16px; bottom: 7px;
          height: 3px; border-radius: 2px;
          background: rgba(255,255,255,0.08);
          overflow: hidden;
        }
        .track.none { background: transparent; }
        .fill { height: 100%; border-radius: 2px; background: var(--c); opacity: .85; }

        /* Heute: voll in Tonnenfarbe */
        .area.today { background: var(--c); }
        /* Morgen: ebenfalls eingefärbt, etwas gedeckter */
        .area.tomorrow { background: color-mix(in srgb, var(--c) 78%, #1e2024); }
        .area.today .ic, .area.tomorrow .ic { background: rgba(255,255,255,0.95); }
        .area.today .ic ha-icon, .area.tomorrow .ic ha-icon { color: var(--c); }
        .area.today .date, .area.tomorrow .date { opacity: .85; }
        .area.today .cnt span, .area.tomorrow .cnt span { opacity: .8; }
        .area.today .track, .area.tomorrow .track { background: rgba(255,255,255,0.25); }
        .area.today .fill, .area.tomorrow .fill { background: #fff; opacity: 1; }

        .area.today .when, .area.tomorrow .when { overflow: visible; padding: 3px 0 2px 2px; margin-top: 2px; }
        .badge {
          display: inline-block;
          transform-origin: left center;
          font-size: 11px; font-weight: 800; letter-spacing: .08em; line-height: 1;
          padding: 4px 10px; border-radius: 999px;
        }
        .area.today .badge { background: #fff; color: var(--c); box-shadow: 0 0 0 0 rgba(255,255,255,0.7); }
        .area.tomorrow .badge { background: rgba(255,255,255,0.18); color: #fff; border: 1px solid rgba(255,255,255,0.85); }

        /* Symbol-Animationen je Tonne */
        .anim .ic ha-icon { display: inline-flex; transform-origin: 50% 70%; }
        .anim .a-spin ha-icon  { animation: spin 14s linear infinite; transform-origin: 50% 50%; }
        .anim .a-sway ha-icon  { animation: sway 4s ease-in-out var(--d) infinite; transform-origin: 50% 100%; }
        .anim .a-shake ha-icon { animation: shake 6s ease-in-out var(--d) infinite; }
        .anim .a-bob ha-icon   { animation: bob 3.5s ease-in-out var(--d) infinite; }
        .anim .a-pulse ha-icon { animation: pulse 2.5s ease-in-out var(--d) infinite; }
        /* heute/morgen: Symbol deutlich lebhafter */
        .anim .area.today .a-spin ha-icon  { animation-duration: 3s; }
        .anim .area.today .a-sway ha-icon  { animation-duration: 1.4s; }
        .anim .area.today .a-shake ha-icon { animation-duration: 1.8s; }
        .anim .area.today .a-bob ha-icon   { animation-duration: 1.1s; }
        .anim .area.tomorrow .a-spin ha-icon  { animation-duration: 6s; }
        .anim .area.tomorrow .a-sway ha-icon  { animation-duration: 2.4s; }
        .anim .area.tomorrow .a-shake ha-icon { animation-duration: 3.5s; }
        .anim .area.tomorrow .a-bob ha-icon   { animation-duration: 2s; }
        .anim .area.today .ic { animation: ring 2s ease-out infinite; }
        .anim .area.today .badge { animation: badge 1.6s ease-in-out infinite; }
        .anim .area.tomorrow .badge { animation: soft 2.6s ease-in-out infinite; }

        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes sway { 0%, 100% { transform: rotate(-10deg); } 50% { transform: rotate(10deg); } }
        @keyframes shake {
          0%, 78%, 100% { transform: rotate(0); }
          82% { transform: rotate(-14deg); } 86% { transform: rotate(12deg); }
          90% { transform: rotate(-8deg); } 94% { transform: rotate(4deg); }
        }
        @keyframes bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
        @keyframes pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.18); } }
        @keyframes ring {
          0% { box-shadow: 0 0 0 0 rgba(255,255,255,0.65); }
          100% { box-shadow: 0 0 0 10px rgba(255,255,255,0); }
        }
        @keyframes badge {
          0%, 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(255,255,255,0.7); }
          50% { transform: scale(1.07); box-shadow: 0 0 0 5px rgba(255,255,255,0); }
        }
        @keyframes soft { 0%, 100% { opacity: 1; } 50% { opacity: .6; } }
        @media (prefers-reduced-motion: reduce) {
          .anim .area, .anim .area * { animation: none !important; }
        }
        .empty { color: var(--secondary-text-color); padding: 16px; }
      </style>
      <ha-card class="${anim ? "anim" : ""}">
        ${items.length ? `<div class="grid">${areas}</div>` : `<div class="empty">Keine Abfall-Sensoren gefunden.</div>`}
      </ha-card>`;

    this.shadowRoot.querySelectorAll(".area").forEach((el) => {
      el.addEventListener("click", () => {
        const item = items[Number(el.dataset.idx)];
        const nav = this._config.tap_action;
        if (nav) {
          history.pushState(null, "", nav.startsWith("#") ? location.pathname + location.search + nav : nav);
          window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
        } else {
          const ev = new Event("hass-more-info", { bubbles: true, composed: true });
          ev.detail = { entityId: item.entity };
          this.dispatchEvent(ev);
        }
      });
    });
  }
}

if (!customElements.get(CARD_TAG)) {
  customElements.define(CARD_TAG, BuergerportalAbfallCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: CARD_TAG,
    name: "Bürgerportal Abfall",
    description: "Abfuhrtermine, Restzeit und Leerungen je Tonne im Bubble-Card-Stil",
    preview: true,
  });
  console.info(`%c BUERGERPORTAL-ABFALL-CARD %c ${CARD_VERSION} `, "background:#795548;color:#fff", "background:#333;color:#fff");
}
