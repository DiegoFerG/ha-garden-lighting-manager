// One card per GLM entry. HA owns switch state and session expiry.
class GLMActions extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }
  setConfig(config) {
    if (!config.entry_id || typeof config.entry_id !== "string")
      throw new Error("GLM: entry_id");
    this.entry = config.entry_id;
    this.signature = null;
    this.render();
  }
  set hass(hass) {
    this.h = hass;
    this.render();
  }
  connectedCallback() {
    this.tick();
    this.schedule();
  }
  disconnectedCallback() {
    clearInterval(this.clock);
  }
  schedule() {
    clearInterval(this.clock);
    if (this.isConnected && this.shadowRoot.querySelector("time"))
      this.clock = setInterval(() => this.tick(), 1000);
  }
  tick() {
    for (const clock of this.shadowRoot.querySelectorAll("time")) {
      const seconds = Math.max(
        0,
        Math.ceil(Number(clock.dataset.end) - Date.now() / 1000),
      );
      const parts = [Math.floor(seconds / 60) % 60, seconds % 60];
      if (seconds >= 3600) parts.unshift(Math.floor(seconds / 3600));
      clock.textContent =
        " · " + parts.map((x) => String(x).padStart(2, "0")).join(":");
    }
  }
  getCardSize() {
    return Math.max(1, Math.ceil((this.count || 0) / 2) * 2);
  }
  render() {
    if (!this.h || !this.entry) return;
    const es = this.h.language?.startsWith("es");
    const rows = [];
    for (const [id, state] of Object.entries(this.h.states)) {
      if (!id.startsWith("switch.")) continue;
      const a = state.attributes;
      if (
        a.glm_action !== true ||
        a.entry_id !== this.entry ||
        !a.quick_visible ||
        !["on", "off"].includes(state.state)
      )
        continue;
      rows.push({
        id,
        on: state.state === "on",
        name: a.action_name,
        icon: a.icon,
        color: a.icon_color,
        order: a.display_order,
        index: a.display_index,
        end: a.end,
        event: a.action_kind === "event",
      });
    }
    rows.sort((a, b) => a.order - b.order || a.index - b.index);
    const signature = JSON.stringify([es, rows]);
    if (signature === this.signature) return;
    this.signature = signature;
    this.count = rows.length;
    const style = document.createElement("style");
    style.textContent = `
      :host{display:block}
      div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
      button{display:grid;justify-items:center;align-content:center;gap:4px;padding:12px 4px;min-height:100px;border-radius:var(--ha-card-border-radius,12px);background:var(--ha-card-background,var(--card-background-color));border:1px solid var(--divider-color);color:var(--primary-text-color);font:inherit;cursor:pointer;overflow-wrap:anywhere}
      button[aria-pressed=true]{box-shadow:inset 0 0 0 2px var(--primary-color)}
      ha-icon{color:var(--primary-color);--mdc-icon-size:30px}
      small{color:var(--secondary-text-color);font-variant-numeric:tabular-nums}
    `;
    const grid = document.createElement("div");
    for (const row of rows) {
      const b = document.createElement("button");
      b.setAttribute("aria-pressed", String(row.on));
      const icon = document.createElement("ha-icon");
      icon.setAttribute("icon", row.icon || "mdi:lightbulb-group-outline");
      if (row.color) icon.style.color = row.color;
      const title = document.createElement("strong");
      title.textContent = row.name;
      const state = document.createElement("small");
      state.textContent = row.on
        ? es
          ? "Cancelar"
          : "Cancel"
        : row.event
          ? es
            ? "Probar 30 s"
            : "Test 30 s"
          : es
            ? "Activar"
            : "Start";
      if (row.on && row.end > 0 && Number.isFinite(row.end)) {
        const time = document.createElement("time");
        time.dataset.end = row.end;
        state.append(time);
      }
      b.append(icon, title, state);
      b.onclick = async () => {
        b.disabled = true;
        try {
          await this.h.callService("switch", row.on ? "turn_off" : "turn_on", {
            entity_id: row.id,
          });
        } catch (error) {
          state.textContent = error.message || String(error);
        } finally {
          b.disabled = false;
        }
      };
      grid.append(b);
    }
    if (!rows.length)
      grid.textContent = es ? "Sin acciones visibles" : "No visible actions";
    this.shadowRoot.replaceChildren(style, grid);
    this.tick();
    this.schedule();
  }
}
if (!customElements.get("glm-actions"))
  customElements.define("glm-actions", GLMActions);
