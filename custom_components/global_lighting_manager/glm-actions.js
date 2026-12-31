const glmMenuStyles=`select{color-scheme:inherit}
select,select option,select optgroup,datalist option{color:var(--primary-text-color,CanvasText);background-color:var(--card-background-color,var(--primary-background-color,Canvas))}
select option:checked,select option:hover,select option:focus{background-color:Highlight;color:HighlightText}
select option:disabled{color:GrayText;background-color:Canvas}
@media (forced-colors:active){select,select option,select optgroup,datalist option{forced-color-adjust:auto;color:CanvasText;background-color:Canvas}select option:checked{background-color:Highlight;color:HighlightText}select option:disabled{color:GrayText}}
select:focus-visible{outline:2px solid var(--primary-color,Highlight)}`;
// Keep the dashboard module and admin panel independently loadable.
function glmColorEditor(native, commit) {
  const box = document.createElement("span");
  box.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;max-width:100%;align-items:center";
  const text = document.createElement("input"), mode = document.createElement("select");
  text.style.cssText = "width:12ch;min-width:0;max-width:100%";
  text.spellcheck = false;
  mode.style.width = "auto";
  mode.setAttribute("aria-label", "HEX / RGB / HSL");
  for (const name of ["HEX", "RGB", "HSL"]) mode.add(new Option(name, name));
  native.before(box);
  box.append(mode, text, native);
  function show() {
    const hex = native.value;
    const [r, g, b] = hex.slice(1).match(/../g).map(x => parseInt(x, 16));
    const max = Math.max(r,g,b), min = Math.min(r,g,b), d = max - min;
    const l = (max + min) / 510;
    const h = !d ? 0 : max === r ? (g-b)/d : max === g ? 2+(b-r)/d : 4+(r-g)/d;
    const s = d ? d / (255 * (1 - Math.abs(2*l-1))) : 0;
    const values = { HEX: hex.toUpperCase(), RGB: [r,g,b].join(", "),
      HSL: [Math.round((h+6)*60)%360, Math.round(s*100), Math.round(l*100)].join(", ") };
    text.value = values[mode.value];
    text.style.width = mode.value === "HEX" ? "12ch" : "17ch";
    text.setAttribute("aria-label", mode.value);
    text.title = { HEX: "#RRGGBB", RGB: "0–255, 0–255, 0–255", HSL: "0–360°, 0–100%, 0–100%" }[mode.value];
    text.setCustomValidity("");
  }
  function parse() {
    const v = text.value.trim();
    if (mode.value === "HEX") return /^#[0-9a-f]{6}$/i.test(v) ? v : null;
    if (!/^\d{1,3}(\s*,\s*\d{1,3}){2}$/.test(v)) return null;
    let channels = v.split(",").map(Number);
    if (mode.value === "RGB") {
      if (channels.some(x => x > 255)) return null;
    } else {
      const [h,s,l] = channels;
      if (h > 360 || s > 100 || l > 100) return null;
      const a = s/100 * Math.min(l/100, 1-l/100);
      channels = [0,8,4].map(n => {
        const k = (n+h/30)%12;
        return Math.round(255*(l/100-a*Math.max(-1,Math.min(k-3,9-k,1))));
      });
    }
    return "#" + channels.map(n => n.toString(16).padStart(2,"0")).join("");
  }
  mode.onchange = show;
  native.addEventListener("input", show);
  native.addEventListener("change", show);
  text.oninput = () => text.setCustomValidity(parse() ? "" : text.title);
  text.onchange = () => {
    const hex = parse();
    if (!hex) { text.reportValidity(); return; }
    native.value = hex;
    show();
    commit();
  };
  show();
  return show;
}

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
    if(this.style)this.style.colorScheme=hass?.themes?.darkMode==null?"":hass.themes.darkMode?"dark":"light";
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
        ${glmMenuStyles}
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
    if(this.style)this.style.colorScheme=hass?.themes?.darkMode==null?"":hass.themes.darkMode?"dark":"light";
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
        pending: a.pending_count || 0,
        pendingUnknown: a.pending_unknown === true,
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
      if (row.on && row.pending) {
        const pending = document.createElement("small");
        pending.textContent = row.pending + " · " + (row.pendingUnknown
          ? (es ? "Condición solar desconocida" : "Solar condition unknown")
          : (es ? "Esperando a que anochezca" : "Waiting until dark"));
        b.append(pending);
      }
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
    name: "GLM · Global Lighting Manager",
    description: "Acciones rápidas · Quick actions",
    preview: false,
  });
if (!customElements.get("glm-actions"))
  customElements.define("glm-actions", GLMActions);
// Dashboard cards share the existing Lovelace resource and public sensor.
const views = {
  interventions:["Intervenciones y vencimientos","Overrides and deadlines"],
  decisions:["Decisiones recientes","Recent decisions"],
  energy:["Energía","Energy"],
  timeline: ["Cronología","Timeline"],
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
    if(this.style)this.style.colorScheme=h?.themes?.darkMode==null?"":h.themes.darkMode?"dark":"light";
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
      glmMenuStyles + "label{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:12px 0}select,input,button{font:inherit;color:var(--primary-text-color);background:var(--card-background-color);padding:7px;max-width:60%;border:1px solid var(--divider-color)}",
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
      if (kind === "color") glmColorEditor(el, () => el.onchange());
      el.onchange = () => {
        const val = el.multiple
          ? Array.from(el.selectedOptions, (o) => o.value)
          : el.type === "checkbox"
            ? el.checked
            : el.value;
        if (key === "entry_id") {
          for (const k of [
            "zone",
            "group",
            "lights",
            "light_names",
            "light_icons",
            "power_entities",
          ])
            delete c[k];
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
    if(this.kind!=="energy") for (const [key, label] of [
      ["zone", t("Zona", "Zone")],
      ["group", t("Grupo", "Group")],
    ]) {
      const opts = Object.entries(a?.[key + "s"] || {});
      if (c[key] && !opts.some(([id]) => id === c[key]))
        opts.push([c[key], c[key] + " (?)"]);
      field(key, label, [["", t("Todas", "All")], ...opts]);
    }
    if (lights.length && this.kind!=="energy") {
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
    if(this.kind==="timeline") field("hours",t("Horizonte","Time span"),["12","24","48"].map(x=>[x,x+" h"]),"24");
    field("details", t("Mostrar detalles", "Show details"), null, true);
    if (this.kind === "lights") {
      field(
        "view",
        t("Presentación", "View"),
        [
          ["list", t("Lista", "List")],
          ["grid", t("Cuadrícula", "Grid")],
          ["compact", t("Compacto", "Compact")],
          ["ultra", t("Ultracompacto", "Ultra compact")],
        ],
        "list",
      );
      if (["grid","ultra"].includes(c.view))
        field(
          "columns",
          t("Columnas máximas", "Maximum columns"),
          [1, 2, 3, 4, 5, 6].map((n) => [String(n), String(n)]),
          "3",
        );
      field(
        "on_color",
        t("Luz encendida", "Light on"),
        null,
        "#ffb300",
        "color",
      );
      if (lights.length && this.kind!=="energy") {
        const panel = element(root, "details");
        panel.open = !!this.editing;
        panel.ontoggle = () => {
          if (panel.isConnected) this.editing = panel.open;
        };
        element(
          panel,
          "summary",
          t("Nombres e iconos por luz", "Names and icons per light"),
        );
        for (const [id, name] of lights) {
          element(panel, "strong", name);
          for (const [key, label, hint] of [
            ["light_names", t("Nombre corto", "Short name"), name],
            ["light_icons", t("Icono MDI", "MDI icon"), "mdi:lightbulb"],
          ]) {
            const input = element(element(panel, "label", label), "input");
            input.placeholder = hint;
            input.value = c[key]?.[id] || "";
            input.onchange = () => {
              const values = { ...c[key] };
              if (input.value.trim()) values[id] = input.value.trim();
              else delete values[id];
              if (Object.keys(values).length) c[key] = values;
              else delete c[key];
              this.editing = true;
              emit();
            };
          }
        }
      }
    }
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
          "view",
          "columns",
          "on_color",
          "light_names",
          "light_icons",
        ])
          delete c[k];
        emit();
      };
  }
}
// Use a single unambiguous power sensor on the same device, or an explicit mapping.
function powerReadings(h, c, keys, aggregate) {
  const result = {},
    sources = new Set(),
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
    ) {
      if (aggregate && sources.has(sensor)) continue;
      sources.add(sensor);
      result[k] = Number(s.state);
    }
    const attr = h.states[k]?.attributes;
    const fallback = attr?.power_w ?? attr?.current_power_w;
    if (
      result[k] == null &&
      fallback != null &&
      Number.isFinite(Number(fallback))
    )
      result[k] = Number(fallback);
  }
  return result;
}
function glyph(parent, icon, color) {
  const g = element(parent, "ha-icon");
  g.icon = icon || "mdi:lightbulb";
  if (color) g.style.color = color;
  return g;
}
function wattsLabel(value, h) {
  return value == null
    ? "— W"
    : value.toLocaleString(h.language, { maximumFractionDigits: 2 }) + " W";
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
.stats{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0}
.stats span,ha-card>div,section small{overflow-wrap:anywhere;min-width:0}
.stats strong{margin-inline-start:auto}
.mode{border-radius:1em;font-size:.85em;font-weight:600;padding:3px 10px;color:white;background:#46566b}
.control{background:#116347}.observe{background:#16599c}.inhibited{background:#913427}
time{font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--secondary-text-color)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,max(86px,calc((100% - (var(--cols) - 1)*6px)/var(--cols)))),1fr));gap:6px;margin-top:12px}
.grid section{min-width:0;padding:10px 4px;box-sizing:border-box;border:1px solid var(--divider-color);border-radius:14px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:.9em}
.grid section>*{max-width:100%}.grid .target{font-size:.9em}.grid nav{width:100%;margin-top:auto;padding-top:6px;flex-direction:column}
.grid button{padding:2px;min-width:0}
.dial{width:min(100%,82px);aspect-ratio:1;border-radius:50%;box-sizing:border-box;padding:5px;background:conic-gradient(var(--lit) var(--fill),var(--divider-color,#8884) 0)}
.dial span{display:flex;flex-direction:column;justify-content:center;align-items:center;background:var(--ha-card-background,var(--card-background-color,#212121));border-radius:50%;height:100%;font-size:min(1em,15px);font-weight:bold;line-height:1.2}
.dial ha-icon{margin:0;width:24px;height:24px;--mdc-icon-size:24px}
.list section>span,.list section>strong{display:block}.target{font-weight:600;color:var(--accent)}
.power{font-size:1.12em;font-weight:bold}
.compact.ultra{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,max(10.5em,calc((100% + 4px)/var(--cols) - 4px))),1fr));gap:4px;margin-top:6px}
.compact.ultra section{min-width:0;box-sizing:border-box;align-content:start;line-height:1.24;font-size:max(12px,.9em);padding:4px;gap:2px 4px;border:1px solid var(--divider-color);border-radius:6px;overflow-wrap:anywhere}
.ultra section>strong{flex:1 1 calc(100% - 2em);min-width:0}
.ultra section>ha-icon{margin:0;--mdc-icon-size:1.2em;width:1.2em;height:1.2em}
.ultra section .origin{flex:1 1 50%;font-size:1em}
.ultra section .power{margin-inline-start:auto;font-size:1em}
.ultra section summary{padding:2px 0;font-size:.95em}
.ultra section nav{flex-wrap:wrap}
.compact section{display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;padding:8px 0}
.compact strong{flex:1;min-width:4em}
.compact nav{flex-basis:100%;margin:0}
.compact small{font-size:.82em}
.origin{display:flex;align-items:center;min-width:0;gap:4px;overflow-wrap:anywhere}
.origin ha-icon{flex:none;margin:0;width:1em;height:1em;--mdc-icon-size:1em}
.origin span{min-width:0}.grid .origin{justify-content:center}
.compact .origin{flex:1 1 7em}.mode.limited{background:#785315}
.compact summary{cursor:pointer;padding:8px 0}.compact details[open]{flex-basis:100%}.compact .power{font-size:.9em}
[role=alert]{color:var(--error-color)}
`;
function reason(key, t) {
  return (
    {
      observe: t("Observación", "Observation"),
      inhibited: t("Inhibido", "Inhibited"),
      control: "Control",
      unavailable: t("No disponible", "Unavailable"),
      blocked: t("Control bloqueado", "Control blocked"),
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
function authorityLabel(group, t) {
  if (group?.kind === "unknown")
    return t("Autoridad no disponible", "Authority unavailable");
  if (group?.kind === "external" && group.alias)
    return t("Control externo", "External control") + " · " + group.alias;
  return t("Control bloqueado", "Control blocked");
}

function canControl(a, r, group) {
  return a.mode === "control" && a.healthy === true && r.checks?.permitted === true &&
    r.actual != null && r.gate === "ready" && !group && !r.checks.reasons?.includes("blocked");
}

function lightStatus(r, a, group, action, t) {
  if (r.actual == null)
    return ["mdi:lightbulb-alert-outline", t("Luz no disponible", "Light unavailable")];
  if (group || r.gate === "blocked" || r.checks?.reasons?.includes("blocked"))
    return [group?.kind === "external" && group.alias ? "mdi:swap-horizontal" : "mdi:lock-outline",
      authorityLabel(group, t)];
  if (a.mode !== "control" || ["inhibited", "observe"].includes(r.gate))
    return ["mdi:eye-outline", reason(a.mode === "control" ? r.gate : a.mode, t)];
  if (a.healthy !== true)
    return ["mdi:alert-circle-outline", t("Motor no disponible", "Engine unavailable")];
  if (!r.checks?.permitted)
    return ["mdi:lock-outline", t("Sin autorización", "Not authorized")];
  if (action) return [action.icon || "mdi:flash", action.name, action.icon_color];
  if (r.source === "manual" || r.source === "hold")
    return ["mdi:hand-back-right-outline", reason(r.source, t)];
  return ["mdi:calendar-clock", reason("profile", t)];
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
const lightValue=(h,k,n,t)=>h.states[k]?.attributes?.supported_color_modes?.join()==="onoff"&&[0,100].includes(n)
  ? (n?t("Encendida","On"):t("Apagada","Off")):pct(n);
const pct = (n) => (n == null ? "—" : n + "\u00a0%");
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
    if(this.style)this.style.colorScheme=h?.themes?.darkMode==null?"":h.themes.darkMode?"dark":"light";
    this.h = h;
    this.draw();
  }
  connectedCallback() {
    this.scheduleClock();
    if(this.kind==="timeline") this.poll=setInterval(()=>{this.sig=null;this.draw()},60000);
  }
  disconnectedCallback() {
    clearInterval(this.poll);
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
    this.watts = ["lights", "summary"].includes(this.kind)
      ? powerReadings(h, c, keys, this.kind === "summary")
      : {};
    const energy=this.kind==="energy"&&c.entry_id?Object.values(h.states).find(s=>s.attributes?.glm_energy_entry===c.entry_id):null;
    const sig = JSON.stringify([
      energy,this.watts,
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
    if(["decisions","interventions"].includes(this.kind)){
      const stamp=n=>n?new Date(n*1000).toLocaleString(h.language,{timeZone:zone}):"—";
      let total=0;
      if(this.kind==="decisions"){
        for(const event of [...(a.recent_decisions||[])].reverse())if(keys.includes(event.light)){
          line([stamp(event.at),lightName(h,event.light),event.scene,event.gate,lightValue(h,event.light,event.level,t)].filter(Boolean).join(" · "));total++;
        }
      }else for(const k of keys){
        const r=a.decisions[k],action=a.active_actions?.[r.source];
        if(!action&&r.source!=="manual")continue;
        line([lightName(h,k),action?.name||"Manual",lightValue(h,k,r.level,t),stamp(action?.end||r.manual_end)].join(" · "));total++;
      }
      if(!total)line(t("Sin datos para esta selección","No data for this selection"));
      return;
    }
    if(this.kind==="energy"){
      const stats=energy?.attributes?.summary;
      if(!stats||energy.state==="unavailable")return line(t("Activa Energía en GLM y espera dos lecturas.","Enable Energy in GLM and wait for two readings."));
      const day=stats.today;
      const num=(v,d=2)=>v==null?"—":v.toLocaleString(h.language,{maximumFractionDigits:d});
      element(card,"strong",num(stats.watts)+" W"+(stats.partial?t(" · Parcial"," · Partial"):""));
      line(t("Hoy","Today")+" · "+(day.valid?num(day.measured+day.estimated,5):"—")+" kWh"+(day.partial?t(" · Parcial"," · Partial"):""));
      if(c.details!==false){
        if(day.measuredTime)line(t("Medidos","Measured")+" · "+num(day.measured,5)+" kWh");
        if(day.estimatedTime)line(t("Estimados","Estimated")+" · "+num(day.estimated,5)+" kWh");
        for(const [id,title] of [["day",t("Hoy","Today")],["week",t("Semana","Week")],["month",t("Mes","Month")],["year",t("Año","Year")]]){
          const p=stats.periods?.[id];
          if(p)line(title+" · "+(p.valid?num(p.measured+p.estimated,5):"—")+" kWh · "+num(p.hours)+" h"+(p.partial?t(" · Parcial"," · Partial"):""));
        }
        line(t("Alertas","Alerts")+" · "+stats.alerts);
        if(stats.sampled)element(card,"small",t("Última lectura · ","Last sample · ")+new Date(stats.sampled*1000).toLocaleTimeString(h.language,{timeZone:zone}));
      }
      return;
    }
    if(this.kind==="timeline") return this.timeline(card,keys,t);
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
    const grouped = new Map(), external = [], restrictions = [];
    for (const g of a.availability?.authorities || []) {
      const members = g.lights.filter(k => keys.includes(k));
      if (!members.length) continue;
      members.forEach(k => grouped.set(k, g));
      if (g.pending) continue;
      const known = g.kind === "external" && g.alias;
      const count = members.length === 1 ? t("1 luz", "1 light")
        : members.length + t(" luces", " lights");
      (known ? external : restrictions).push(authorityLabel(g, t) + " · " + count);
    }
    for (const k of keys) {
      const r = a.decisions[k],
        errors = issues(r).filter(x =>
          !(x === "blocked" && grouped.has(k)) &&
          !(x === "unavailable" && a.availability?.pending?.includes(k))
        );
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
              ? " · " + lightValue(h,k,r.actual,t) + " → " + lightValue(h,k,r.level,t)
              : ""),
        );
    }
    if (this.kind === "diagnostics") {
      if (!warnings.length && !external.length && !restrictions.length && c.hide_ok === true) {
        this.style.display = "none";
        root.replaceChildren();
        return;
      }
      external.forEach(line);
      restrictions.forEach(line);
      if (!warnings.length && !restrictions.length)
        line(external.length ? t("Sin incidencias · Control externo activo", "No issues · External control active")
          : t("Sin incidencias", "No issues"));
      else if (detail || !warnings.length) warnings.forEach(line);
      else line(t("Avisos", "Warnings") + " · " + warnings.length);
      return;
    }
    const next = keys
      .filter((k) => a.decisions[k].upcoming?.[0] > 0)
      .sort((x, y) => a.decisions[x].upcoming[0] - a.decisions[y].upcoming[0]);
    if (this.kind === "summary") {
      const rows = keys.map((k) => a.decisions[k]);
      const stats = element(card, "div");
      stats.className = "stats";
      const count = keys.filter(k => canControl(a, a.decisions[k], grouped.get(k))).length;
      const limited = count < keys.length || !keys.length;
      element(stats, "span", t("Modo GLM · ", "GLM mode · ") + reason(a.mode, t))
        .className = "mode " + (limited && a.mode === "control" ? "limited" : a.mode);
      if (keys.length && a.mode === "control")
        element(stats, "span", t("Control efectivo · ", "Effective control · ") +
          count + "/" + keys.length).className = "effective";
      element(
        stats,
        "span",
        rows.filter((r) => r.actual > 0).length +
          "/" +
          keys.length +
          " " +
          t("encendidas", "on"),
      );
      const measured = Object.values(this.watts);
      const total = measured.length
        ? measured.reduce((sum, w) => sum + w, 0)
        : null;
      const power = element(stats, "strong", wattsLabel(total, h));
      if (measured.length && measured.length < keys.length)
        power.append(
          " · " +
            t("parcial", "partial") +
            " (" +
            measured.length +
            "/" +
            keys.length +
            ")",
        );
      if (a.ready === false && a.mode !== "control")
        line(
          t(
            "GLM no preparado para activar control",
            "GLM not ready to enable control",
          ),
        );
      external.forEach(line);
      restrictions.forEach(line);
      if (warnings.length) line("⚠ " + warnings.length + " · " + warnings[0]);
      const current = new Set();
      for (const k of keys) {
        const r = a.decisions[k],
          label = [a.light_details?.[k]?.profile, r.program, r.scene || "—"]
            .filter(Boolean)
            .join(" · ");
        if (current.has(label)) continue;
        current.add(label);
        const row = line("");
        glyph(row, r.scene_icon || "mdi:calendar-clock", r.scene_icon_color);
        row.append(t("Ahora", "Now") + " · " + label);
      }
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
          const row = element(block, "div");
          glyph(row, action.icon || "mdi:flash", action.icon_color);
          row.append(action.name);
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
      if (this.kind === "summary") {
        element(block, "time").dataset.end = first;
        this.scheduleClock();
      }
      const changes = new Map();
      for (const k of next) {
        const r = a.decisions[k];
        if (r.upcoming[0] !== first) break;
        const label = [
          a.light_details?.[k]?.profile,
          r.upcoming[1] || "—",
          lightValue(h,k,r.next_level,t),
        ]
          .filter(Boolean)
          .join(" · ");
        if (!changes.has(label)) changes.set(label, { names: [], r });
        changes.get(label).names.push(lightName(h, k));
      }
      for (const [label, { names, r }] of changes) {
        const row = element(block, "div");
        glyph(row, r.next_icon || "mdi:clock-outline", r.next_icon_color);
        row.append(label);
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
    const list = element(card, "div");
    list.className = c.view==="ultra" ? "compact ultra" : ["grid", "compact"].includes(c.view) ? c.view : "list";
    list.style.setProperty(
      "--cols",
      String(Math.max(1, Math.min(6, Math.round(Number(c.columns) || 3)))),
    );
    list.style.setProperty(
      "--lit",
      /^#[0-9a-f]{6}$/i.test(c.on_color) ? c.on_color : "#ffb300",
    );
    for (const k of keys) this.light(list, k, a, t, grouped.get(k));
  }
  async timeline(card, keys, t) {
    const h = this.h,
      c = this.cfg;
    const pending = element(
      card,
      "div",
      t("Calculando previsión…", "Loading forecast…"),
    );
    try {
      const { rows, zone } = await h.callWS({
        type: "global_lighting_manager/plan",
        entry: c.entry_id,
        lights: keys,
        hours: Number(c.hours || 24),
      });
      if (!this.shadowRoot.contains(card)) return;
      pending.textContent = rows.length
        ? t("Previsión horaria", "Scheduled changes")
        : t("Sin escenas previstas", "No scheduled scenes");
      const clock = new Intl.DateTimeFormat(h.language, {
        timeZone: zone,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      });
      const date = new Intl.DateTimeFormat(h.language, {
        timeZone: zone,
        weekday: "short",
        day: "numeric",
        month: "short",
      });
      const intervals = new Map();
      for (const row of rows) {
        const id = JSON.stringify([
          row.pid ?? row.profile,
          row.origin,
          row.program,
          row.scene,
          row.start,
          row.end,
          row.at,
        ]);
        if (!intervals.has(id)) intervals.set(id, []);
        intervals.get(id).push(row);
      }
      let previous = "";
      for (const parts of intervals.values()) {
        const r = parts[0];
        const labelFor=part=>[...new Set(part.lights.map(k=>lightValue(h,k,part.level,t).replace("\u00a0"," ")))].join(" / ");
        const day = date.format(r.start * 1000);
        if (day !== previous) element(card, "h4", day);
        previous = day;
        const row = element(card, "section");
        glyph(row, r.icon || "mdi:calendar-clock", r.color || "var(--accent)");
        const stamp =
          r.at < r.start ? t("Ahora", "Now") : clock.format(r.start * 1000);
        element(
          row,
          "strong",
          stamp +
            " · " +
            r.scene +
            (parts.length === 1 ? " · " + labelFor(r) : "") +
            (r.uncertain ? " ⚠" : ""),
        );
        element(
          row,
          "div",
          parts
            .map(
              (part) =>
                part.lights.map((k) => lightName(h, k)).join(", ") +
                (parts.length === 1 ? "" : " " + labelFor(part)),
            )
            .join(" / "),
        );
        if (c.details !== false)
          element(
            row,
            "small",
            r.profile + " · " + (r.program || t("Predeterminada", "Default")),
          );
        if (r.uncertain)
          element(
            row,
            "small",
            t("Calendario no disponible", "Calendar unavailable"),
          );
      }
    } catch {
      pending.textContent = t(
        "Previsión no disponible. Revisa los permisos.",
        "Forecast unavailable. Check permissions.",
      );
    }
  }
  light(card, k, a, t, group) {
    const h = this.h,
      r = a.decisions[k],
      info = a.light_details?.[k],
      attr = h.states[k]?.attributes || {};
    const box = element(card, "section");
    const c = this.cfg,
      grid = c.view === "grid",
      compact = ["compact","ultra"].includes(c.view);
    const display=n=>lightValue(h,k,n,t);
    const name = c.light_names?.[k] || lightName(h, k);
    const icon = c.light_icons?.[k] || attr.icon || "mdi:lightbulb";
    const color = r.actual > 0 ? "var(--lit)" : "var(--secondary-text-color)";
    if (!grid) glyph(box, icon, color);
    element(box, "strong", name).title = lightName(h, k);
    if (grid) {
      const dial = element(box, "div");
      dial.className = "dial";
      dial.style.setProperty(
        "--fill",
        Math.max(0, Math.min(100, r.actual ?? 0)) + "%",
      );
      const center = element(dial, "span");
      glyph(center, icon, color);
      center.append(display(r.actual));
      dial.setAttribute(
        "aria-label",
        t("Real", "Actual") + " " + display(r.actual),
      );
    } else
      element(
        box,
        "span",
        (compact ? "" : t("Real", "Actual") + " ") + display(r.actual),
      );
    element(
      box,
      "span",
      (compact ? "→ " : t("Objetivo", "Target") + " ") + display(r.level),
    ).className = "target";
    const external = group || r.gate === "blocked" || r.checks?.reasons?.includes("blocked");
    const action = a.active_actions?.[r.source];
    const [symbol, label, tint] = lightStatus(r, a, group, action, t);
    if (c.details !== false)
      element(box, "span", wattsLabel(this.watts[k], h)).className = "power";
    const origin = element(box, "small");
    origin.className = "origin";
    glyph(origin, symbol, tint);
    element(origin, "span", label);
    if (!compact && c.details !== false && !external && !action && r.actual != null && r.scene) {
      const scene = element(box, "small");
      glyph(scene, r.scene_icon || "mdi:calendar-clock", r.scene_icon_color);
      scene.append(r.scene);
    }
    const errors = issues(r).filter(x => x !== "blocked" && x !== "unavailable" &&
      !(x === "error" && r.phase === "failed"));
    if (errors.length)
      element(box, "small", errors.map(x => reason(x, t)).join(", ")).setAttribute("role", "alert");
    else if (!external && r.actual != null && ["transition", "pending", "retrying"].includes(r.phase))
      element(box, "small", reason(r.phase, t));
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
              : !canControl(a, r, group) || !Number.isFinite(info?.manual)
                ? t("Control bloqueado", "Control blocked")
                : null;
    if (denied && !external && r.actual != null && denied !== label && !errors.length)
      element(box, "small", denied);
    const controls = compact ? element(box, "details") : box;
    if (compact) {
      element(controls, "summary", t("Control", "Control"));
    }
    const nav = element(controls, "nav");
    for (const [label, value] of [
      [t("Encender", "On"), info?.manual],
      [t("Apagar", "Off"), 0],
      ["Auto", null],
    ]) {
      const b = element(nav, "button", label);
      b.disabled = !!(denied || this.busy);
      if (denied) b.title = denied;
      b.setAttribute("aria-label", label + " · " + lightName(h, k));
      b.onclick = async () => {
        if (denied || this.busy) return;
        this.busy = true;
        this.failure = null;
        this.draw();
        try {
          const data = { entry_id: a.entry_id, light: k };
          if (value != null) data.brightness = Math.round(value);
          await h.callService("global_lighting_manager", "set_light", data);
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
      description: en+" · "+es,
      preview: true,
    });
}
