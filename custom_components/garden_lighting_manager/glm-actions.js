const dimensions = {
  columns: [2, 1, 6, "Columnas", "Columns"],
  button_height: [100, 64, 300, "Altura mínima (px)", "Minimum height (px)"],
  icon_size: [30, 16, 96, "Icono (px)", "Icon (px)"],
  name_size: [null, 10, 36, "Nombre (px)", "Name (px)"],
  status_size: [null, 10, 32, "Estado y tiempo (px)", "Status and timer (px)"],
};

function instances(hass) {
  const entries = new Map();
  for (const { attributes: a } of Object.values(hass?.states || {})) {
    if (a?.glm_entry_name && a.entry_id)
      entries.set(a.entry_id, a.glm_entry_name);
  }
  return [...entries].sort(
    (a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]),
  );
}

function appearance(config) {
  const values = {};
  for (const [key, [fallback, min, max]] of Object.entries(dimensions)) {
    const value = config[key];
    if (
      value !== undefined &&
      (!Number.isInteger(value) || value < min || value > max)
    )
      throw new Error(`GLM: ${key} (${min}–${max})`);
    values[key] = value ?? fallback;
  }
  if (
    config.active_background !== undefined &&
    typeof config.active_background !== "boolean"
  )
    throw new Error("GLM: active_background");
  values.active_background = config.active_background ?? false;
  return values;
}

class GLMActionsEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }
  set hass(hass) {
    this.h = hass;
    this.render();
  }
  setConfig(config) {
    this.config = { ...config };
    this.render();
  }
  emit() {
    this.render();
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config: { ...this.config } },
        bubbles: true,
        composed: true,
      }),
    );
  }
  render() {
    if (!this.h || !this.config) return;
    const es = this.h.language?.startsWith("es");
    const entries = instances(this.h);
    const signature = JSON.stringify([es, entries, this.config.entry_id]);
    if (this.last !== signature) {
      this.last = signature;
      const style = document.createElement("style");
      style.textContent = `
        :host{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:14px;padding-block:12px}
        label{display:grid;gap:6px;min-width:0}
        select,input,button{box-sizing:border-box;font:inherit;color:var(--primary-text-color);background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:8px;min-width:0;padding:10px}
        label:first-of-type,label:last-of-type,button{grid-column:1/-1}
        label:last-of-type{display:flex;align-items:center}
        button{cursor:pointer;color:var(--primary-color)}
        input:invalid{border-color:var(--error-color)}
      `;
      this.shadowRoot.replaceChildren(style);
      const field = (title, type) => {
        const label = document.createElement("label");
        label.textContent = title;
        const el = document.createElement(type);
        label.append(el);
        this.shadowRoot.append(label);
        return el;
      };
      const select = field(es ? "Instalación GLM" : "GLM instance", "select");
      select.add(
        new Option(
          es ? "Selecciona una instalación" : "Select an instance",
          "",
        ),
      );
      select.options[0].disabled = true;
      for (const [id, name] of entries) {
        const duplicate = entries.some(
          ([other, label]) => other !== id && name === label,
        );
        select.add(new Option(duplicate ? name + " · " + id : name, id));
      }
      const id = this.config.entry_id;
      if (id && !entries.some(([key]) => key === id))
        select.add(new Option(id, id));
      select.value = id || "";
      select.onchange = () => {
        this.config.entry_id = select.value;
        this.emit();
      };
      for (const [key, [fallback, min, max, label, en]] of Object.entries(
        dimensions,
      )) {
        const input = field(es ? label : en, "input");
        Object.assign(input, {
          type: "number",
          name: key,
          min,
          max,
          step: 1,
          placeholder: String(fallback ?? (es ? "Tema" : "Theme")),
        });
        input.oninput = () => {
          if (!input.validity.valid) return;
          if (input.value === "") delete this.config[key];
          else this.config[key] = input.valueAsNumber;
          this.emit();
        };
      }
      const active = field(
        es ? "Fondo de color al activar" : "Tint active buttons",
        "input",
      );
      active.type = "checkbox";
      active.onchange = () => {
        this.config.active_background = active.checked;
        this.emit();
      };
      const reset = document.createElement("button");
      reset.type = "button";
      reset.textContent = es ? "Restablecer diseño" : "Reset layout";
      reset.onclick = () => {
        for (const key of Object.keys(dimensions)) delete this.config[key];
        delete this.config.active_background;
        this.emit();
      };
      this.shadowRoot.append(reset);
    }
    for (const input of this.shadowRoot.querySelectorAll("input")) {
      if (input.type === "checkbox")
        input.checked = !!this.config.active_background;
      else if (this.shadowRoot.activeElement !== input)
        input.value = this.config[input.name] ?? "";
    }
  }
}
// One card per GLM entry. HA owns switch state and session expiry.
class GLMActions extends HTMLElement {
  // Lovelace assigns card.layout independently of the user configuration.
  #appearance;
  static getConfigElement() {
    return document.createElement("glm-actions-editor");
  }
  static getStubConfig(hass) {
    const entries = instances(hass);
    return entries.length === 1 ? { entry_id: entries[0][0] } : {};
  }
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }
  setConfig(config) {
    if (
      config.entry_id !== undefined &&
      (typeof config.entry_id !== "string" || !config.entry_id.trim())
    )
      throw new Error("GLM: entry_id");
    this.#appearance = appearance(config);
    this.entry = config.entry_id;
    this.signature = null;
    this.render();
  }
  set hass(hass) {
    this.h = hass;
    this.render();
  }
  connectedCallback() {
    // Reapply the saved layout when Lovelace moves the card out of the editor.
    this.signature = null;
    this.render();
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
    const layout = this.#appearance || appearance({});
    const rows = Math.ceil((this.count || 0) / layout.columns);
    return Math.max(1, Math.ceil((rows * layout.button_height) / 50));
  }
  render() {
    if (!this.h || !this.#appearance) return;
    const layout = this.#appearance;
    if (!this.entry) {
      this.shadowRoot.textContent = this.h.language?.startsWith("es")
        ? "Selecciona una instalación GLM"
        : "Select a GLM instance";
      this.schedule();
      return;
    }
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
      button{display:grid;justify-items:center;align-content:center;gap:4px;padding:12px 4px;min-height:${layout.button_height}px;grid-template-columns:minmax(0,1fr);min-width:0;border-radius:var(--ha-card-border-radius,12px);background:var(--ha-card-background,var(--card-background-color));border:1px solid var(--divider-color);color:var(--primary-text-color);font:inherit;cursor:pointer;overflow-wrap:anywhere}
      button[aria-pressed=true]{box-shadow:inset 0 0 0 2px var(--primary-color)}
      ${layout.active_background ? "button[aria-pressed=true]{background:color-mix(in srgb,var(--primary-color) 14%,var(--ha-card-background,var(--card-background-color)))}" : ""}
      strong{font-size:${layout.name_size ? layout.name_size + "px" : "inherit"}}
      small{font-size:${layout.status_size ? layout.status_size + "px" : "smaller"}}
      small{color:var(--secondary-text-color);font-variant-numeric:tabular-nums}
    `;
    const grid = document.createElement("div");
    // Keep geometry local to each card even while its stylesheet is detached.
    Object.assign(grid.style, {
      display: "grid",
      gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))`,
      gap: "8px",
    });
    const size = layout.icon_size + "px";
    for (const row of rows) {
      const b = document.createElement("button");
      b.setAttribute("aria-pressed", String(row.on));
      const frame = document.createElement("span");
      Object.assign(frame.style, {
        display: "block",
        width: size,
        maxWidth: "100%",
        height: size,
        maxHeight: size,
        overflow: "hidden",
        lineHeight: "0",
        contain: "size layout paint",
      });
      const icon = document.createElement("ha-icon");
      Object.assign(icon.style, {
        display: "block",
        width: "100%",
        height: "100%",
        maxWidth: size,
        maxHeight: size,
        color: "var(--primary-color)",
      });
      icon.style.setProperty("--mdc-icon-size", size);
      icon.style.setProperty("--ha-icon-size", size);
      frame.append(icon);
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
      b.append(frame, title, state);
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
if (!customElements.get("glm-actions-editor"))
  customElements.define("glm-actions-editor", GLMActionsEditor);
window.customCards ??= [];
if (!window.customCards.some((card) => card.type === "glm-actions"))
  window.customCards.push({
    type: "glm-actions",
    name: "GLM · Garden Lighting Manager",
    description: "Acciones rápidas · Quick actions",
    preview: false,
  });
if (!customElements.get("glm-actions"))
  customElements.define("glm-actions", GLMActions);
