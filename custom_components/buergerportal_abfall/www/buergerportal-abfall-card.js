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
const CARD_VERSION = "0.6.0";
const CARD_TAG = "buergerportal-abfall-card";

const TYPE_STYLES = [
  { match: ["rest"], color: "#8e959c", icon: "mdi:delete", order: 1 },
  { match: ["papier", "pappe"], color: "#3d8bfd", icon: "mdi:newspaper-variant", order: 2 },
  { match: ["lvp", "verpack", "gelb", "wertstoff"], color: "#f5b700", icon: "mdi:recycle", order: 3 },
  { match: ["bio"], color: "#a1693d", icon: "mdi:flower", order: 4 },
  { match: ["schadstoff"], color: "#e53935", icon: "mdi:biohazard", order: 5 },
];

function styleFor(text) {
  const t = (text || "").toLowerCase();
  for (const s of TYPE_STYLES) {
    if (s.match.some((m) => t.includes(m))) return s;
  }
  return { color: "#78909c", icon: "mdi:trash-can-outline", order: 9 };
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
          color: e.color || base.color,
          order: e.order !== undefined ? e.order : base.order,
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
          <div class="area ${cls}" style="--c:${i.color};--d:${idx * 2}s" data-idx="${idx}">
            <div class="row">
              <div class="ic"><ha-icon icon="${i.icon}"></ha-icon></div>
              <div class="name">${i.name}</div>
              ${counted ? `<div class="cnt">${a.leerungen}<span>/${a.inklusive}</span></div>` : ""}
            </div>
            <div class="when">${this._when(a.tage)}</div>
            <div class="date">${this._fmtDate(a.datum)}</div>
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
        .cnt { font-size: 14px; font-weight: 600; white-space: nowrap; }
        .cnt span { font-size: 11px; font-weight: 400; opacity: .55; }
        .when { font-size: 13px; line-height: 17px; margin: 5px 0 0 37px; opacity: .92; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .date { font-size: 12px; line-height: 15px; margin: 1px 0 0 37px; opacity: .5; white-space: nowrap; }
        .track {
          position: absolute; left: 16px; right: 16px; bottom: 7px;
          height: 3px; border-radius: 2px;
          background: rgba(255,255,255,0.08);
          overflow: hidden;
        }
        .track.none { background: transparent; }
        .fill { height: 100%; border-radius: 2px; background: var(--c); opacity: .85; }

        /* Morgen: Farbe als dezenter Schimmer */
        .area.tomorrow { background: linear-gradient(135deg, color-mix(in srgb, var(--c) 18%, transparent), transparent 75%); }
        .area.tomorrow .when { color: var(--c); font-weight: 600; opacity: 1; }

        /* Heute: kräftig in Tonnenfarbe */
        .area.today { background: var(--c); }
        .area.today .ic { background: rgba(255,255,255,0.95); }
        .area.today .ic ha-icon { color: var(--c); }
        .area.today .when { font-weight: 700; font-size: 14px; opacity: 1; }
        .area.today .date { opacity: .85; }
        .area.today .cnt span { opacity: .8; }
        .area.today .track { background: rgba(255,255,255,0.25); }
        .area.today .fill { background: #fff; opacity: 1; }

        /* Animationen */
        .area::before {
          content: ""; position: absolute; inset: 0; pointer-events: none;
          background: linear-gradient(110deg, transparent 40%, rgba(255,255,255,0.07) 50%, transparent 60%);
          transform: translateX(-130%);
        }
        .anim .area::before { animation: sheen 10s ease-in-out var(--d) infinite; }
        .anim .area.today::before {
          background: linear-gradient(110deg, transparent 35%, rgba(255,255,255,0.35) 50%, transparent 65%);
          animation: sheen 3.2s ease-in-out infinite;
        }
        .anim .area.today .ic { animation: wiggle 3.2s ease-in-out infinite; }
        .anim .area.today .when { animation: blink 1.6s ease-in-out infinite; }
        .anim .area.tomorrow .ic { animation: breathe 2.6s ease-in-out infinite; }

        @keyframes sheen { 0%, 65% { transform: translateX(-130%); } 100% { transform: translateX(130%); } }
        @keyframes wiggle {
          0%, 70%, 100% { transform: rotate(0) scale(1); }
          75% { transform: rotate(-14deg) scale(1.1); } 80% { transform: rotate(12deg) scale(1.1); }
          85% { transform: rotate(-8deg) scale(1.05); } 90% { transform: rotate(5deg) scale(1); }
        }
        @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: .55; } }
        @keyframes breathe {
          0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--c) 50%, transparent); }
          50% { box-shadow: 0 0 0 5px color-mix(in srgb, var(--c) 0%, transparent); }
        }
        @media (prefers-reduced-motion: reduce) {
          .anim .area, .anim .area *, .anim .area::before { animation: none !important; }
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
