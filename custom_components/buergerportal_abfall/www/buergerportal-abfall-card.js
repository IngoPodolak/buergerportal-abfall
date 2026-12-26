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
const CARD_VERSION = "0.8.2";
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

// >>> ha-design v1: gemeinsame Designs für alle Karten. Gewählt wird mit dem Stil-Umschalter (hc-style-card) oder je Karte mit „design“.
const HA_DESIGN = (() => {
  const W = globalThis; if (W.__haDesign?.v >= 2) return W.__haDesign;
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
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(","), glass = (s) => ["frosted", "frosted_light", "liquid", "glow"].includes(s), bright = (s) => s === "light" || s === "frosted_light";
  const norm = (d) => { const s = LIST.includes(d?.style) ? d.style : "none"; return { style: s, alpha: d?.alpha ?? (d?.transparency != null ? Math.max(0.04, Math.min(0.95, (100 - d.transparency) / 100)) : 0.4), blur: d?.blur ?? 20 }; };
  /** Alle Variablen, die Home Assistant, Bubble Card und die eigenen Karten auswerten. */
  function vars(d) {
    const { style: s, alpha: a, blur: b } = norm(d); if (s === "none") return {};
    const L = bright(s), p = P[s] || (L ? P.light : P.dark), ga = L ? Math.max(0.5, a) : a, c = L ? "255,255,255" : "22,24,28", ink = glass(s) && !L ? "#ffffff" : p[2], mut = glass(s) ? (L ? "#363c47" : "#d5d8df") : p[3];
    const card = s === "liquid" ? `linear-gradient(135deg,rgba(255,255,255,${Math.min(0.3, a * 0.5 + 0.06)}),rgba(255,255,255,.02) 55%,rgba(0,0,0,${Math.min(0.6, a)}))` : glass(s) ? `rgba(${c},${ga})` : p[0];
    const btn = glass(s) ? (L ? "rgba(255,255,255,.75)" : s === "frosted" ? "rgba(15,15,15,.2)" : "rgba(255,255,255,.12)") : p[1], solid = glass(s) ? (L ? "#f7f9fc" : "#1c1e23") : p[0], edge = s === "frosted" || s === "frosted_light" ? "transparent" : glass(s) ? (s === "liquid" ? "rgba(255,255,255,.28)" : "rgba(255,255,255,.08)") : p[4];
    const v = {
      "--ha-design": s, "--ha-card-background": card, "--card-background-color": solid, "--ha-card-border-color": edge, "--ha-card-border-width": edge === "transparent" ? "0px" : "1px", "--ha-card-box-shadow": s === "light" ? "0 1px 5px rgba(30,40,60,.08)" : s === "liquid" ? "inset 1px 1px 1px rgba(255,255,255,.35),inset -1px -1px 1px rgba(255,255,255,.1)" : "none",
      "--ha-card-backdrop-filter": s === "liquid" ? `blur(${Math.max(2, Math.round(b / 5))}px) saturate(140%)` : glass(s) ? `blur(${b}px)` : "none",
      "--primary-text-color": ink, "--secondary-text-color": mut, "--rgb-primary-text-color": rgb(ink), "--secondary-background-color": glass(s) ? btn : s === "oled" ? "#1c1d21" : p[1] === "transparent" ? "#101114" : p[1], "--divider-color": L ? "rgba(20,30,50,.14)" : "rgba(255,255,255,.13)", "--ha-badge-background-color": card,
      "--bubble-main-background-color": card, "--bubble-button-main-background-color": card, "--bubble-secondary-background-color": btn, "--bubble-icon-background-color": btn, "--bubble-sub-button-background-color": btn, "--bubble-pop-up-main-background-color": glass(s) ? card : p[5], "--bubble-border": edge === "transparent" ? "none" : `1px solid ${edge}`, "color-scheme": L ? "light" : "dark",
    };
    if (!glass(s)) v["--primary-background-color"] = p[5];
    return v;
  }
  const bg = (s) => (s === "frosted_light" ? "linear-gradient(160deg,#d3e2f3,#e9edf4 50%,#f0dfe8) fixed" : P[s]?.[5]);
  const dash = () => (W.location?.pathname || "").split("/")[1] || "lovelace";
  let ud; const live = {};
  /** Was auf diesem Dashboard gerade gilt: Vorschau im Umschalter, sonst die gespeicherte Wahl. */
  const now = () => norm(live[dash()] ?? ud?.[dash()]);
  const all = new Set(), ping = () => { W.dispatchEvent?.(new Event("ha-design")); for (const r of all) { const f = r.deref(); f ? f._haDesign?.() : all.delete(r); } };
  const set = (d, x) => { const o = JSON.stringify(live[d]); if (x) live[d] = x; else delete live[d]; if (o !== JSON.stringify(live[d])) ping(); };
  if (W.document) (function sub(n) { const c = document.querySelector("home-assistant")?.hass?.connection; if (!c) return n < 60 && setTimeout(sub, 500, n + 1); c.subscribeMessage((m) => { ud = m.value || {}; ping(); }, { type: "frontend/subscribe_user_data", key: "hc_glass" }).catch(() => {}); })(0);
  W.addEventListener?.("location-changed", () => setTimeout(ping, 60));
  /** Regeln je Karte. o: box Flächen, btn ruhige Knöpfe, on aktive Knöpfe, ico Symbolkreise, fill Reglerstand, color Farbe, extra(style). */
  function css(d, o = {}) {
    const n = norm(d), s = n.style; if (s === "none") return ""; const V = vars(n); let r = `:host{${Object.entries(V).map(([k, v]) => `${k}:${v}`).join(";")};color:var(--primary-text-color)}`;
    if (o.solid) r += `${o.solid}{background:var(--ha-card-background)!important;color:var(--primary-text-color)!important;-webkit-backdrop-filter:var(--ha-card-backdrop-filter)!important;backdrop-filter:var(--ha-card-backdrop-filter)!important}`;
    if (s === "mirror" && o.box) r += `${o.box}{box-shadow:inset 0 0 0 1px ${P[s][4]}!important}`;
    // Fenster: Glas scheint durch, OLED und Spiegel sind reines Schwarz
    if (glass(s)) { const w = s === "frosted" ? n.alpha : Math.max(0.5, n.alpha); r += `dialog{background:rgba(${bright(s) ? "255,255,255" : "22,24,28"},${w})!important;-webkit-backdrop-filter:blur(${n.blur}px);backdrop-filter:blur(${n.blur}px)}dialog::backdrop{background:rgba(0,0,0,.2)!important}`; }
    else if (s === "oled" || s === "mirror") r += "dialog{background:#000!important}";
    // OLED: flach und rahmenlos. Nur was eingeschaltet ist, bekommt eine Fläche.
    if (s === "oled") { if (o.box) r += `${o.box}{background:none!important;box-shadow:none!important;border-color:transparent!important}`; if (o.btn) r += `${o.btn}{background:none!important;box-shadow:none!important}`; }
    if (s === "mirror") { const c = o.color || "currentColor"; if (o.box) r += `${o.box}{background:none!important}`; if (o.ico) r += `${o.ico}{background:none!important}`; if (o.btn) r += `${o.btn}{background:none!important;box-shadow:inset 0 0 0 1px #34363c!important}`; if (o.on) r += `${o.on}{background:none!important;color:${c}!important;box-shadow:inset 0 0 0 1.5px ${c}!important}`; if (o.fill) r += `${o.fill}{background:linear-gradient(90deg,transparent,color-mix(in srgb,${o.fillColor || c} 26%,transparent))!important;box-shadow:inset 0 -2px 0 ${o.fillColor || c}!important}`; }
    if (s === "glow" && o.box) r += `${o.box}{background:radial-gradient(260px 120px at 0 0,color-mix(in srgb,${o.color || "#fff"} 26%,transparent),transparent 70%),var(--ha-card-background)!important}`;
    return r + (o.extra?.(s, n) || "");
  }
  /** Karte anschließen: el braucht einen Shadow Root. get liefert die eigene Wahl der Karte oder „auto“. */
  function attach(el, get, o = {}) {
    const root = o.root || el.shadowRoot, sh = root && new CSSStyleSheet(); let last, keys = []; if (root) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sh];
    const f = () => { const own = get?.(), n = own && own !== "auto" && LIST.includes(own) ? { ...now(), style: own } : now(), k = JSON.stringify(n); if (k === last) return; last = k; if (sh) sh.replaceSync(css(n, o)); else { for (const x of keys) el.style.removeProperty(x); const V = vars(n); keys = Object.keys(V); for (const x of keys) el.style.setProperty(x, V[x]); } el.dataset.design = n.style; o.changed?.(n.style); }, sc = el.setConfig;
    // Attribute darf ein Element erst nach dem Erzeugen bekommen. Eine Änderung im Karten-Editor wirkt sofort.
    if (sc) el.setConfig = function (c) { const x = sc.call(this, c); queueMicrotask(f); return x; };
    el._haDesign = f; all.add(new WeakRef(el)); queueMicrotask(f); return f;
  }
  const lang = (l) => (String(l || W.document?.documentElement.lang || "de").startsWith("de") ? "de" : "en"), options = (l) => ["auto", ...LIST.slice(1)].map((value) => ({ value, label: NAMES[lang(l)][value] })), field = (l) => ({ name: "design", selector: { select: { mode: "dropdown", options: options(l) } } });
  return (W.__haDesign = { v: 2, LIST, NAMES, vars, bg, css, now, set, attach, options, field, glass, bright, norm });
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
        extra: (s) => `.area:nth-child(odd){border-right-color:var(--divider-color)}.area:nth-child(-n+2){border-bottom-color:var(--divider-color)}.track{background:var(--divider-color)}.area.today,.area.tomorrow{color:#fff}` + (s === "mirror" ? ".area.today,.area.tomorrow{background:none;color:inherit;box-shadow:inset 0 0 0 1.5px var(--c)}.area.today .ic,.area.tomorrow .ic{background:none}.area.today .fill,.area.tomorrow .fill{background:var(--c)}.area.today .badge,.area.tomorrow .badge{background:none;color:var(--c);border:1px solid var(--c)}" : "") });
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
    this._hass = hass;
    const items = this._items();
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
