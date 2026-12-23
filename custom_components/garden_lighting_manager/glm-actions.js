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
// Dashboard cards share the existing Lovelace resource and public sensor.
const views = {
  summary: ["Resumen", "Summary"],
  "next-change": ["Próximo cambio", "Next change"],
  lights: ["Luces", "Lights"],
  diagnostics: ["Diagnóstico", "Diagnostics"],
};
function element(parent, tag, text) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  parent.append(node);
  return node;
}
function snapshot(h, id) {
  return Object.entries(h?.states || {}).find(
    ([key, s]) =>
      key.startsWith("sensor.") &&
      id &&
      s.attributes?.entry_id === id &&
      s.attributes.decisions,
  )?.[1];
}
function locale(h) {
  return (es, en) => (h?.language?.startsWith("es") ? es : en);
}
function lightName(h, k) {
  return h.states[k]?.attributes?.friendly_name || k;
}
function selected(a, c) {
  return Object.keys(a.decisions).filter(
    (k) =>
      (!c.zone || a.collections?.zones?.[c.zone]?.includes(k)) &&
      (!c.group || a.collections?.groups?.[c.group]?.includes(k)) &&
      (!c.lights?.length || c.lights.includes(k)),
  );
}
class DashboardEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }
  setConfig(c) {
    this.cfg = { ...c };
    this.draw();
  }
  set hass(h) {
    this.h = h;
    this.draw();
  }
  draw() {
    const h = this.h,
      c = this.cfg;
    if (!h || !c) return;
    const t = locale(h),
      a = snapshot(h, c.entry_id)?.attributes,
      ids = instances(h);
    const lights = Object.keys(a?.decisions || {}).map((k) => [
      k,
      lightName(h, k),
    ]);
    const sig = JSON.stringify([
      h.language,
      ids,
      c,
      a?.zones,
      a?.groups,
      lights,
    ]);
    if (sig === this.sig) return;
    this.sig = sig;
    const root = this.shadowRoot;
    root.replaceChildren();
    element(
      root,
      "style",
      "label{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:12px 0}select,input,button{font:inherit;color:var(--primary-text-color);background:var(--card-background-color);padding:7px;max-width:60%;border:1px solid var(--divider-color)}",
    );
    const emit = () => {
      this.sig = null;
      this.draw();
      this.dispatchEvent(
        new CustomEvent("config-changed", {
          detail: { config: { ...this.cfg } },
          bubbles: true,
          composed: true,
        }),
      );
    };
    const field = (key, label, options, def, kind = "checkbox") => {
      const wrap = element(root, "label", label),
        el = element(wrap, options ? "select" : "input");
      if (options) {
        el.multiple = key === "lights";
        for (const [id, name] of options) {
          const o = element(el, "option", name);
          o.value = id;
          o.selected = el.multiple
            ? !!c.lights?.includes(id)
            : id === String(c[key] ?? def ?? "");
        }
      } else {
        el.type = kind;
        if (kind === "checkbox") el.checked = c[key] ?? def;
        else el.value = c[key] ?? def;
      }
      el.onchange = () => {
        const val = el.multiple
          ? Array.from(el.selectedOptions, (o) => o.value)
          : el.type === "checkbox"
            ? el.checked
            : el.value;
        if (key === "entry_id") {
          for (const k of ["zone", "group", "lights"]) delete c[k];
        }
        if (val === "" || val.length === 0) delete c[key];
        else c[key] = val;
        emit();
      };
    };
    field("entry_id", t("Instalación", "Installation"), [
      ["", "—"],
      ...ids.map(([id, n]) => [
        id,
        ids.filter((x) => x[1] === n).length > 1 ? n + " · " + id : n,
      ]),
    ]);
    for (const [key, label] of [
      ["zone", t("Zona", "Zone")],
      ["group", t("Grupo", "Group")],
    ]) {
      const opts = Object.entries(a?.[key + "s"] || {});
      if (c[key] && !opts.some(([id]) => id === c[key]))
        opts.push([c[key], c[key] + " (?)"]);
      field(key, label, [["", t("Todas", "All")], ...opts]);
    }
    if (lights.length) {
      field(
        "lights",
        t("Luces (vacío = todas)", "Lights (empty = all)"),
        lights,
      );
      if (c.lights?.length)
        element(root, "button", t("Todas las luces", "All lights")).onclick =
          () => {
            delete c.lights;
            emit();
          };
    }
    field("title", t("Título", "Title"), null, "", "text");
    field(
      "size",
      t("Texto", "Text"),
      ["12", "14", "16", "18", "20", "24"].map((x) => [x, x + " px"]),
      "14",
    );
    field("color", t("Color", "Color"), null, "#03a9f4", "color");
    field("details", t("Mostrar detalles", "Show details"), null, true);
    if (this.kind === "lights")
      field("controls", t("Mostrar controles", "Show controls"), null, true);
    if (this.kind === "diagnostics")
      field(
        "hide_ok",
        t("Ocultar sin incidencias", "Hide when healthy"),
        null,
        false,
      );
    element(root, "button", t("Restablecer diseño", "Reset design")).onclick =
      () => {
        for (const k of [
          "title",
          "color",
          "size",
          "details",
          "controls",
          "hide_ok",
        ])
          delete c[k];
        emit();
      };
  }
}
// Use a single unambiguous power sensor on the same device, or an explicit mapping.
function powerReadings(h, c, keys) {
  const result = {},
    byDevice = new Map();
  for (const [id, entity] of Object.entries(h.entities || {})) {
    if (
      !entity.device_id ||
      !id.startsWith("sensor.") ||
      h.states[id]?.attributes?.unit_of_measurement !== "W"
    )
      continue;
    byDevice.set(entity.device_id, byDevice.has(entity.device_id) ? null : id);
  }
  for (const k of keys) {
    const sensor =
      c.power_entities?.[k] || byDevice.get(h.entities?.[k]?.device_id);
    const s = h.states[sensor];
    if (
      s?.attributes?.unit_of_measurement === "W" &&
      Number.isFinite(Number(s.state))
    )
      result[k] = s.state;
  }
  return result;
}
const dashboardCSS = `
:host{display:block;min-width:0}
ha-card{display:block;padding:16px;overflow-wrap:anywhere;line-height:1.45;color:var(--primary-text-color)}
header{font-weight:bold;font-size:1.15em;color:var(--accent)}
section{padding:10px 0;border-bottom:1px solid var(--divider-color)}
section:last-child{border:0;padding-bottom:0}
small{display:block;color:var(--secondary-text-color);font-size:.92em}
nav{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
button{color:var(--primary-text-color);background:var(--secondary-background-color);border:1px solid var(--divider-color);border-radius:10px;flex:auto;min-height:44px;font:inherit;cursor:pointer}
button:disabled{opacity:.55;cursor:default}
ha-icon{display:inline-block;width:1.3em;height:1.3em;--mdc-icon-size:1.3em;vertical-align:middle;margin-right:.4em}
[role=alert]{color:var(--error-color)}
`;
function reason(key, t) {
  return (
    {
      observe: t("Observación", "Observation"),
      inhibited: t("Inhibido", "Inhibited"),
      control: "Control",
      unavailable: t("No disponible", "Unavailable"),
      blocked: t("Control externo o bloqueado", "External or blocked"),
      failed: t("Objetivo sin confirmar", "Target unconfirmed"),
      error: t("Error de comunicación", "Communication error"),
      no_scene: t("Sin escena", "No scene"),
      no_target: t("Sin objetivo", "No target"),
      not_dimmable: t("Luz no regulable", "Not dimmable"),
      duplicate_owner: t("Control duplicado", "Duplicate owner"),
      missing_bridge: t("Falta el puente", "Missing bridge"),
      local_sync: t("Sincronización pendiente", "Sync pending"),
      transition: t("En transición", "Transitioning"),
      pending: t("Pendiente", "Pending"),
      retrying: t("Reintentando", "Retrying"),
      confirmed: t("Confirmado", "Confirmed"),
      profile: t("Automático", "Automatic"),
      manual: "Manual",
      hold: t("Retenido", "Held"),
    }[key] ||
    key ||
    "—"
  );
}
function issues(r) {
  const reasons = new Set(r.checks?.reasons || []);
  if (!r.checks || !r.phase || (r.checks.ready === false && !reasons.size))
    reasons.add("?");
  if (r.actual == null) reasons.add("unavailable");
  if (["failed", "not_dimmable"].includes(r.phase)) reasons.add(r.phase);
  if (r.gate && !["ready", "observe", "inhibited"].includes(r.gate))
    reasons.add(r.gate);
  if (r.delivery?.error && r.phase !== "confirmed") reasons.add("error");
  return [...reasons];
}
const pct = (n) => (n == null ? "—" : n + " %");
class DashboardCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }
  static getStubConfig(h) {
    const ids = instances(h);
    return ids.length === 1 ? { entry_id: ids[0][0] } : {};
  }
  setConfig(c) {
    this.cfg = { ...c };
    this.sig = null;
    this.draw();
  }
  set hass(h) {
    this.h = h;
    this.draw();
  }
  connectedCallback() {
    this.scheduleClock();
  }
  disconnectedCallback() {
    clearInterval(this.clock);
  }
  scheduleClock() {
    clearInterval(this.clock);
    const times = this.shadowRoot.querySelectorAll("time");
    if (!this.isConnected || !times.length) return;
    const tick = () => {
      for (const el of times) {
        const n = Math.max(0, Math.ceil(+el.dataset.end - Date.now() / 1000));
        el.textContent =
          " · " +
          [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
            .map((x) => String(x).padStart(2, "0"))
            .join(":");
      }
    };
    tick();
    this.clock = setInterval(tick, 1000);
  }
  draw() {
    const c = this.cfg,
      h = this.h;
    if (!c || !h) return;
    const t = locale(h),
      sensor = snapshot(h, c.entry_id),
      a = sensor?.attributes;
    const keys = a ? selected(a, c) : [],
      zone = h.config?.time_zone;
    this.watts = this.kind === "lights" ? powerReadings(h, c, keys) : {};
    const sig = JSON.stringify([
      this.watts,
      sensor,
      h.language,
      zone,
      h.user?.is_admin,
      keys.map((k) => h.states[k]),
      this.busy,
      this.failure,
    ]);
    if (this.sig === sig) return;
    this.sig = sig;
    const root = this.shadowRoot;
    root.replaceChildren();
    clearInterval(this.clock);
    this.style.removeProperty("display");
    element(root, "style", dashboardCSS);
    const card = element(root, "ha-card");
    card.style.fontSize =
      Math.min(24, Math.max(12, Number(c.size) || 14)) + "px";
    card.style.setProperty(
      "--accent",
      /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : "var(--primary-color)",
    );
    element(card, "header", c.title || t(...views[this.kind]));
    const line = (s) => element(card, "div", s);
    if (!c.entry_id)
      return line(t("Selecciona una instalación", "Select an installation"));
    if (!a || sensor.state === "unavailable")
      return line(t("GLM no disponible", "GLM unavailable"));
    const detail = c.details !== false,
      warnings = [];
    if (a.healthy !== true)
      warnings.push(
        a.healthy === false
          ? t("Motor sin ciclo válido", "Engine unhealthy")
          : t("Diagnóstico desconocido", "Diagnostics unknown"),
      );
    if (a.calendar_errors)
      warnings.push(
        t("Calendarios no disponibles", "Unavailable calendars") +
          " · " +
          a.calendar_errors,
      );
    if (!keys.length)
      warnings.push(t("Sin luces en la selección", "No matching lights"));
    for (const k of keys) {
      const r = a.decisions[k],
        errors = issues(r);
      if (errors.length)
        warnings.push(
          lightName(h, k) +
            " · " +
            errors
              .map((x) =>
                x === "?"
                  ? t("Datos incompletos", "Incomplete data")
                  : reason(x, t),
              )
              .join(", ") +
            (r.phase === "failed"
              ? " · " + pct(r.actual) + " → " + pct(r.level)
              : ""),
        );
    }
    if (this.kind === "diagnostics") {
      if (!warnings.length && c.hide_ok === true) {
        this.style.display = "none";
        root.replaceChildren();
        return;
      }
      if (!warnings.length) line(t("Sin incidencias", "No issues"));
      else if (detail) warnings.forEach(line);
      else line(t("Avisos", "Warnings") + " · " + warnings.length);
      return;
    }
    const next = keys
      .filter((k) => a.decisions[k].upcoming?.[0] > 0)
      .sort((x, y) => a.decisions[x].upcoming[0] - a.decisions[y].upcoming[0]);
    if (this.kind === "summary") {
      const rows = keys.map((k) => a.decisions[k]);
      line(
        reason(a.mode, t) +
          " · " +
          rows.filter((r) => r.actual > 0).length +
          "/" +
          keys.length +
          " " +
          t("encendidas", "on"),
      );
      if (a.ready === false && a.mode !== "control")
        line(
          t(
            "GLM no preparado para activar control",
            "GLM not ready to enable control",
          ),
        );
      if (warnings.length) line("⚠ " + warnings.length + " · " + warnings[0]);
      const current = [
        ...new Set(
          keys.map((k) =>
            [
              a.light_details?.[k]?.profile,
              a.decisions[k].program,
              a.decisions[k].scene || "—",
            ]
              .filter(Boolean)
              .join(" · "),
          ),
        ),
      ];
      line(t("Ahora", "Now") + " · " + (current.join(" / ") || "—"));
      if (detail) {
        const active = Object.values(a.active_actions || {}).filter(
          (x) =>
            !(c.zone || c.group || c.lights?.length) ||
            x.members.some((k) => keys.includes(k)),
        );
        const block = element(card, "section");
        element(
          block,
          "strong",
          t("Acciones activas", "Active actions") +
            " · " +
            (a.active_actions ? active.length : "—"),
        );
        for (const action of active) {
          const row = element(block, "div", action.name);
          if (action.end > 0) element(row, "time").dataset.end = action.end;
        }
        this.scheduleClock();
      }
    }
    if (this.kind !== "lights") {
      if (!next.length)
        return line(
          t("Sin próximo cambio disponible", "No upcoming change available"),
        );
      const first = a.decisions[next[0]].upcoming[0];
      const date = new Date(first * 1000).toLocaleString(h.language, {
        timeZone: zone,
        dateStyle: "short",
        timeStyle: "short",
      });
      const block = element(card, "section");
      element(block, "strong", t("Después", "Next") + " · " + date);
      const changes = new Map();
      for (const k of next) {
        const r = a.decisions[k];
        if (r.upcoming[0] !== first) break;
        const label = [
          a.light_details?.[k]?.profile,
          r.upcoming[1] || "—",
          pct(r.next_level),
        ]
          .filter(Boolean)
          .join(" · ");
        if (!changes.has(label)) changes.set(label, []);
        changes.get(label).push(lightName(h, k));
      }
      for (const [label, names] of changes) {
        element(block, "div", label);
        if (detail && this.kind === "next-change")
          element(block, "small", names.join(", "));
      }
      if (next.length < keys.length)
        element(
          block,
          "small",
          t("Sin previsión", "No forecast") +
            " · " +
            (keys.length - next.length),
        );
      return;
    }
    if (this.failure) line(this.failure).setAttribute("role", "alert");
    for (const k of keys) this.light(card, k, a, t);
  }
  light(card, k, a, t) {
    const h = this.h,
      r = a.decisions[k],
      info = a.light_details?.[k],
      attr = h.states[k]?.attributes || {};
    const box = element(card, "section");
    element(box, "ha-icon").icon = attr.icon || "mdi:lightbulb";
    element(box, "strong", lightName(h, k));
    element(
      box,
      "div",
      t("Real", "Actual") +
        " " +
        pct(r.actual) +
        " · " +
        t("Objetivo", "Target") +
        " " +
        pct(r.level),
    );
    const external =
      r.gate === "blocked" || r.checks?.reasons?.includes("blocked");
    const source = a.active_actions?.[r.source]?.name || reason(r.source, t);
    element(
      box,
      "small",
      [external ? reason("blocked", t) : source, r.scene, reason(r.phase, t)]
        .filter(Boolean)
        .join(" · "),
    );
    if (this.cfg.details !== false) {
      const watts = this.watts[k] ?? attr.power_w ?? attr.current_power_w;
      if (watts != null) element(box, "small", watts + " W");
      const errors = issues(r);
      if (errors.length)
        element(box, "small", errors.map((x) => reason(x, t)).join(", "));
    }
    if (this.cfg.controls === false) return;
    const denied = !h.user?.is_admin
      ? t("Requiere administrador", "Admin required")
      : a.mode !== "control"
        ? reason(a.mode, t)
        : !a.healthy
          ? t("Motor no disponible", "Engine unavailable")
          : !r.checks?.permitted
            ? t("Sin autorización", "Not authorized")
            : r.gate !== "ready"
              ? reason(r.gate, t)
              : external || r.actual == null || !Number.isFinite(info?.manual)
                ? t("Control bloqueado", "Control blocked")
                : null;
    if (denied) element(box, "small", denied);
    const nav = element(box, "nav");
    for (const [label, value] of [
      [t("Encender", "On"), info?.manual],
      [t("Apagar", "Off"), 0],
      ["Auto", null],
    ]) {
      const b = element(nav, "button", label);
      b.disabled = !!(denied || this.busy);
      b.setAttribute("aria-label", label + " · " + lightName(h, k));
      b.onclick = async () => {
        if (denied || this.busy) return;
        this.busy = true;
        this.failure = null;
        this.draw();
        try {
          const data = { entry_id: a.entry_id, light: k };
          if (value != null) data.brightness = Math.round(value);
          await h.callService("garden_lighting_manager", "set_light", data);
        } catch (e) {
          this.failure = e.message || t("Orden rechazada", "Command failed");
        } finally {
          this.busy = false;
          this.draw();
        }
      };
    }
  }
}
for (const [kind, [es, en]] of Object.entries(views)) {
  const tag = "glm-" + kind;
  if (!customElements.get(tag + "-editor"))
    customElements.define(
      tag + "-editor",
      class extends DashboardEditor {
        get kind() {
          return kind;
        }
      },
    );
  if (!customElements.get(tag))
    customElements.define(
      tag,
      class extends DashboardCard {
        get kind() {
          return kind;
        }
        static getConfigElement() {
          return document.createElement(tag + "-editor");
        }
      },
    );
  if (!window.customCards.some((card) => card.type === tag))
    window.customCards.push({
      type: tag,
      name: "GLM · " + es + " / " + en,
      preview: true,
    });
}
