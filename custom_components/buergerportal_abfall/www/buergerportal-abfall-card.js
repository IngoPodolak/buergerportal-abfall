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
 *       color: "#8d8d8d"
 *   tap_action: "#Kalender"   # Pfad/Pop-up; sonst Details des Sensors
 *   animation: true           # dezente Animationen (Standard: an)
 */
const CARD_VERSION = "0.5.1";

const TYPE_STYLES = [
  { match: ["rest"], color: "#9e9e9e", icon: "mdi:delete", order: 1 },
  { match: ["papier", "pappe"], color: "#2a8cf0", icon: "mdi:newspaper-variant", order: 2 },
  { match: ["lvp", "verpack", "gelb", "wertstoff"], color: "#f2b200", icon: "mdi:recycle", order: 3 },
  { match: ["bio"], color: "#9a6a43", icon: "mdi:flower", order: 4 },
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
    return { columns: 12, rows: 2, min_rows: 2 };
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
    return d.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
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
        const sub =
          a.tage === 0 || a.tage === 1
            ? this._fmtDate(a.datum)
            : `${this._when(a.tage)} · ${this._fmtDate(a.datum)}`;
        return `
          <div class="area ${cls}" style="--c:${i.color};--d:${idx * 1.5}s" data-idx="${idx}">
            <div class="ic"><ha-icon icon="${i.icon}"></ha-icon></div>
            <div class="txt">
              <div class="name">${i.name}</div>
              <div class="sub">${sub}</div>
            </div>
            ${
              cls
                ? `<div class="badge">${a.tage === 0 ? "HEUTE" : "MORGEN"}</div>`
                : counted
                ? `<div class="cnt">${a.leerungen}<span>/${a.inklusive}</span></div>`
                : ""
            }
            ${counted ? `<div class="track"><div class="fill" style="width:${pct}%"></div></div>` : ""}
          </div>`;
      })
      .join("");

    const anim = this._config.animation !== false;

    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; height: 100%; }
        ha-card {
          height: 100%;
          min-height: 120px;
          box-sizing: border-box;
          overflow: hidden;
          border-radius: var(--bubble-border-radius, 32px);
          background: var(--bubble-main-background-color, rgba(255,255,255,0.06));
          -webkit-backdrop-filter: blur(22px) saturate(130%);
          backdrop-filter: blur(22px) saturate(130%);
          border: 1px solid rgba(255,255,255,0.08);
          box-shadow: var(--bubble-box-shadow, 0 10px 30px rgba(0,0,0,0.25));
        }
        .grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          grid-auto-rows: 1fr;
          height: 100%;
          gap: 1px;
          background: rgba(255,255,255,0.07);
        }
        .area {
          position: relative;
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 8px 14px 8px 12px;
          min-height: 58px;
          min-width: 0;
          overflow: hidden;
          cursor: pointer;
          color: #fff;
          background:
            linear-gradient(120deg,
              color-mix(in srgb, var(--c) 34%, transparent) 0%,
              color-mix(in srgb, var(--c) 10%, transparent) 70%),
            rgba(20,22,26,0.55);
          transition: filter .2s ease;
        }
        .area:hover { filter: brightness(1.12); }
        .area:active { filter: brightness(0.95); }
        /* Glanz, der langsam über die Bereiche wandert */
        .area::after {
          content: "";
          position: absolute; inset: 0;
          background: linear-gradient(105deg, transparent 35%, rgba(255,255,255,0.10) 50%, transparent 65%);
          transform: translateX(-120%);
          pointer-events: none;
        }
        .anim .area::after { animation: sheen 9s ease-in-out var(--d) infinite; }
        .ic {
          width: 38px; height: 38px; min-width: 38px;
          border-radius: 50%;
          background: var(--c);
          display: flex; align-items: center; justify-content: center;
          box-shadow: 0 2px 10px color-mix(in srgb, var(--c) 55%, transparent);
        }
        .ic ha-icon { --mdc-icon-size: 21px; color: #fff; }
        .txt { min-width: 0; flex: 1; }
        .name { font-weight: 600; font-size: 14px; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .sub { font-size: 12px; opacity: .8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .cnt { font-size: 15px; font-weight: 700; white-space: nowrap; }
        .cnt span { font-size: 11px; font-weight: 500; opacity: .7; }
        .track { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: rgba(255,255,255,0.10); }
        .fill { height: 100%; background: var(--c); box-shadow: 0 0 6px var(--c); }

        /* Morgen: dezent hervorgehoben */
        .area.tomorrow {
          background:
            linear-gradient(120deg,
              color-mix(in srgb, var(--c) 60%, transparent) 0%,
              color-mix(in srgb, var(--c) 22%, transparent) 75%),
            rgba(20,22,26,0.45);
        }
        /* Heute: kräftig, pulsierend */
        .area.today {
          background: linear-gradient(120deg, var(--c) 0%, color-mix(in srgb, var(--c) 70%, #000) 100%);
          box-shadow: inset 0 0 0 2px rgba(255,255,255,0.9);
          z-index: 1;
        }
        .area.today .ic { background: #fff; }
        .area.today .ic ha-icon { color: var(--c); }
        .area.today .sub { opacity: .95; }
        .badge {
          font-size: 10px; font-weight: 800; letter-spacing: .06em;
          padding: 3px 9px; border-radius: 999px; white-space: nowrap;
          background: rgba(255,255,255,0.22); color: #fff;
        }
        .area.today .badge { background: #fff; color: var(--c); }
        .anim .area.today { animation: glow 2.2s ease-in-out infinite; }
        .anim .area.today .ic { animation: wiggle 3s ease-in-out infinite; }
        .anim .area.today .badge { animation: pop 2.2s ease-in-out infinite; }
        .anim .area.tomorrow .badge { animation: fade 3s ease-in-out infinite; }

        @keyframes sheen { 0%, 70% { transform: translateX(-120%); } 100% { transform: translateX(120%); } }
        @keyframes glow {
          0%, 100% { box-shadow: inset 0 0 0 2px rgba(255,255,255,0.9), inset 0 0 0 rgba(255,255,255,0); }
          50% { box-shadow: inset 0 0 0 2px #fff, inset 0 0 22px rgba(255,255,255,0.35); }
        }
        @keyframes wiggle {
          0%, 80%, 100% { transform: rotate(0); }
          84% { transform: rotate(-12deg); } 88% { transform: rotate(10deg); }
          92% { transform: rotate(-6deg); } 96% { transform: rotate(4deg); }
        }
        @keyframes pop { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.12); } }
        @keyframes fade { 0%, 100% { opacity: 1; } 50% { opacity: .55; } }
        @media (prefers-reduced-motion: reduce) {
          .anim .area, .anim .area *, .anim .area::after { animation: none !important; }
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

if (!customElements.get("buergerportal-abfall-card")) {
  customElements.define("buergerportal-abfall-card", BuergerportalAbfallCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "buergerportal-abfall-card",
    name: "Bürgerportal Abfall",
    description: "Abfuhrtermine, Restzeit und Leerungen je Tonne im Bubble-Card-Stil",
    preview: true,
  });
  console.info(`%c BUERGERPORTAL-ABFALL-CARD %c ${CARD_VERSION} `, "background:#795548;color:#fff", "background:#333;color:#fff");
}
