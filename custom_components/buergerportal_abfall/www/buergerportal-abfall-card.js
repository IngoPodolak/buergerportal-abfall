/*
 * Bürgerportal Abfall Card – Abfuhrtermine und Leerungen im Bubble-Card-Stil.
 * Wird von der Integration buergerportal_abfall automatisch geladen.
 *
 * type: custom:buergerportal-abfall-card
 * Optionen (alle optional):
 *   title: Abfall
 *   entities:            # sonst automatisch alle „Nächste Abholung“-Sensoren
 *     - entity: sensor.nachste_abholung_restmull
 *       name: Restmüll
 *       icon: mdi:delete
 *       color: "#8d8d8d"
 *   tap_action: kalender-pfad, z. B. "#Kalender" (sonst Details des Sensors)
 */
const CARD_VERSION = "0.5.0";

const TYPE_STYLES = [
  { match: ["rest"], color: "#8d8d8d", icon: "mdi:delete", order: 1 },
  { match: ["papier", "pappe"], color: "#1e88e5", icon: "mdi:newspaper-variant", order: 2 },
  { match: ["lvp", "verpack", "gelb", "wertstoff"], color: "#e6a800", icon: "mdi:recycle", order: 3 },
  { match: ["bio"], color: "#795548", icon: "mdi:flower", order: 4 },
  { match: ["schadstoff"], color: "#c62828", icon: "mdi:biohazard", order: 5 },
];

function styleFor(text) {
  const t = (text || "").toLowerCase();
  for (const s of TYPE_STYLES) {
    if (s.match.some((m) => t.includes(m))) return s;
  }
  return { color: "#607d8b", icon: "mdi:trash-can-outline", order: 9 };
}

class BuergerportalAbfallCard extends HTMLElement {
  static getStubConfig() {
    return { title: "Abfall" };
  }

  setConfig(config) {
    this._config = { title: "Abfall", ...config };
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this._lastKey = null;
  }

  getCardSize() {
    return 4;
  }

  getGridOptions() {
    return { columns: 12, rows: 4, min_rows: 3 };
  }

  set hass(hass) {
    this._hass = hass;
    const items = this._items();
    const key = JSON.stringify(items.map((i) => [i.entity, i.state, i.attrs.datum, i.attrs.leerungen]));
    if (key === this._lastKey) return;
    this._lastKey = key;
    this._render(items);
  }

  _items() {
    const hass = this._hass;
    let list = this._config.entities;
    if (!list || !list.length) {
      list = Object.keys(hass.states)
        .filter((id) => id.startsWith("sensor.") && hass.states[id].attributes.abfallart !== undefined && hass.states[id].attributes.termine !== undefined)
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
    const next = items
      .filter((i) => i.attrs.tage !== undefined)
      .sort((a, b) => a.attrs.tage - b.attrs.tage)[0];
    const nextText = next ? `${next.name} ${this._when(next.attrs.tage).replace(/^in /, "in ")}` : "";

    const tiles = items
      .map((i, idx) => {
        const a = i.attrs;
        const counted = a.inklusive !== undefined && a.inklusive !== null && a.leerungen !== undefined;
        const pct = counted && a.inklusive > 0 ? Math.min(100, Math.round((a.leerungen / a.inklusive) * 100)) : 0;
        const soon = a.tage === 0 || a.tage === 1;
        const counter = counted
          ? `<div class="bar"><div class="fill" style="width:${pct}%"></div></div>
             <div class="count">${a.leerungen}/${a.inklusive} Leerungen${a.verbleibend_kostenlos !== undefined ? ` · noch ${a.verbleibend_kostenlos} frei` : ""}</div>`
          : `<div class="count dim">ohne Leerungszählung</div>`;
        return `
          <div class="tile${soon ? " soon" : ""}" style="--c:${i.color}" data-idx="${idx}">
            <div class="top">
              <div class="ic"><ha-icon icon="${i.icon}"></ha-icon></div>
              <div class="txt">
                <div class="name">${i.name}</div>
                <div class="when">${this._when(a.tage)}</div>
              </div>
              ${soon ? `<div class="badge">${a.tage === 0 ? "Heute" : "Morgen"}</div>` : ""}
            </div>
            <div class="date">${this._fmtDate(a.datum)}</div>
            ${counter}
          </div>`;
      })
      .join("");

    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; }
        ha-card {
          background: var(--bubble-main-background-color, var(--ha-card-background, var(--card-background-color)));
          border-radius: var(--bubble-border-radius, 32px);
          padding: 10px;
          box-sizing: border-box;
          height: 100%;
          overflow: hidden;
        }
        .head { display: flex; align-items: center; gap: 10px; padding: 2px 6px 10px 2px; }
        .head .hic {
          width: 38px; height: 38px; border-radius: 50%;
          background: var(--bubble-icon-background-color, rgba(255,255,255,0.08));
          display: flex; align-items: center; justify-content: center; color: var(--primary-text-color);
        }
        .head .title { font-weight: 600; font-size: 15px; color: var(--primary-text-color); flex: 1; }
        .head .next { font-size: 13px; color: var(--secondary-text-color); white-space: nowrap; }
        .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .tile {
          background: var(--c);
          border-radius: calc(var(--bubble-border-radius, 32px) * 0.75);
          padding: 10px 12px 10px 10px;
          color: #fff;
          cursor: pointer;
          min-width: 0;
          position: relative;
        }
        .tile.soon { box-shadow: 0 0 0 2px rgba(255,255,255,0.85) inset; }
        .top { display: flex; align-items: center; gap: 10px; }
        .ic {
          width: 36px; height: 36px; min-width: 36px; border-radius: 50%;
          background: rgba(255,255,255,0.18);
          display: flex; align-items: center; justify-content: center;
        }
        .ic ha-icon { --mdc-icon-size: 22px; color: #fff; }
        .txt { min-width: 0; flex: 1; }
        .name { font-weight: 600; font-size: 15px; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .when { font-size: 13px; opacity: 0.95; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .badge {
          font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px;
          background: rgba(255,255,255,0.92); color: var(--c); white-space: nowrap;
        }
        .date { font-size: 12px; opacity: 0.85; margin: 8px 0 6px 2px; }
        .bar { height: 5px; border-radius: 3px; background: rgba(255,255,255,0.28); overflow: hidden; margin: 0 2px; }
        .fill { height: 100%; background: #fff; border-radius: 3px; }
        .count { font-size: 11px; opacity: 0.9; margin: 4px 0 0 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .count.dim { opacity: 0.7; margin-top: 9px; }
        .empty { color: var(--secondary-text-color); padding: 12px; }
      </style>
      <ha-card>
        <div class="head">
          <div class="hic"><ha-icon icon="mdi:trash-can"></ha-icon></div>
          <div class="title">${this._config.title}</div>
          <div class="next">${next ? "Nächste: " + nextText : ""}</div>
        </div>
        ${items.length ? `<div class="grid">${tiles}</div>` : `<div class="empty">Keine Abfall-Sensoren gefunden.</div>`}
      </ha-card>`;

    this.shadowRoot.querySelectorAll(".tile").forEach((el) => {
      el.addEventListener("click", () => {
        const item = items[Number(el.dataset.idx)];
        const nav = this._config.tap_action;
        if (nav) {
          history.pushState(null, "", nav.startsWith("#") ? location.pathname + nav : nav);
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
