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
const CARD_VERSION = "0.7.0";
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

class BuergerportalAbfallCard extends HTMLElement {
  static getStubConfig() {
    return {};
  }

  setConfig(config) {
    this._config = { animation: true, ...config };
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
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
          background: linear-gradient(160deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.045) 100%);
          -webkit-backdrop-filter: blur(22px);
          backdrop-filter: blur(22px);
          box-shadow: none;
          color: #fff;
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
