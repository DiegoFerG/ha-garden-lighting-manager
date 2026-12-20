// Admin panel. Never interpret labels or imported configuration as HTML.
class GardenPanel extends HTMLElement {
  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });
    this.page = "summary";
    this.busy = false;
    this.dirty = false;
  }
  set hass(value) {
    this.h = value;
    if (!this.data && !this.busy) this.request();
  }
  connectedCallback() {
    this.timer = setInterval(() => {
      if (this.h && !this.busy && !this.dirty && this.page === "summary")
        this.request();
    }, 5000);
  }
  disconnectedCallback() {
    clearInterval(this.timer);
  }
  t(es, en) {
    return this.h.language?.startsWith("es") ? es : en;
  }
  async request(op = "read", key, value) {
    if (this.busy) return;
    this.busy = true;
    try {
      const data = await this.h.callWS({
        type: "garden_lighting_manager/control",
        entry: this.entry,
        op,
        key,
        value,
      });
      if (
        op === "read" &&
        this.page !== "summary" &&
        this.dirty &&
        this.entry === this.data?.entry &&
        !this.discarding
      )
        return;
      this.discarding = false;
      this.data = data;
      this.entry = data.entry;
      this.dirty = false;
      this.draw();
    } catch (error) {
      this.notice(error.message || String(error));
    } finally {
      this.busy = false;
    }
  }
  notice(text) {
    const target =
      this.root.querySelector("output") || this.node(this.root, "output");
    target.textContent = text;
  }
  node(parent, tag, text, cls) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    parent.append(el);
    return el;
  }
  button(parent, text, fn, cls) {
    const b = this.node(parent, "button", text, cls);
    b.onclick = fn;
    return b;
  }
  field(parent, obj, key, title, options, change) {
    const label = this.node(parent, "label", title);
    const input = this.node(label, options ? "select" : "input");
    if (options) {
      for (const [id, name] of Object.entries(options))
        input.add(new Option(name, id));
      input.value = String(obj[key]);
    } else if (typeof obj[key] === "boolean") {
      input.type = "checkbox";
      input.checked = obj[key];
    } else {
      input.type = typeof obj[key] === "number" ? "number" : "text";
      input.value = obj[key] ?? "";
    }
    input.oninput = () => {
      obj[key] =
        input.type === "checkbox"
          ? input.checked
          : input.type === "number"
            ? input.valueAsNumber
            : input.value;
      this.dirty = true;
      change?.(obj[key]);
    };
    return input;
  }
  card(parent, title) {
    const box = this.node(parent, "section");
    this.node(box, "h3", title);
    return box;
  }
  redraw() {
    this.dirty = true;
    this.draw();
  }
  uid() {
    return "g" + crypto.getRandomValues(new Uint32Array(2)).join("_");
  }
  draw() {
    const t = this.t.bind(this),
      data = this.data,
      cfg = data.cfg;
    this.root.replaceChildren();
    this.node(
      this.root,
      "style",
      `
      :host{display:block;height:100%;overflow:auto;background:var(--primary-background-color);color:var(--primary-text-color);font:15px/1.5 system-ui}
      main{max-width:1160px;margin:auto;padding:20px 16px 110px}
      h2,h3{margin:0 0 12px} h2{font-size:24px} h3{font-size:17px}
      section{border:1px solid var(--divider-color);background:var(--card-background-color);padding:16px;border-radius:16px;margin:12px 0;overflow-wrap:anywhere}
      label{display:inline-flex;flex-direction:column;margin:6px;max-width:95%;font-size:13px;gap:4px}
      input,select,button{background:var(--secondary-background-color);color:inherit;border:1px solid var(--divider-color);border-radius:8px;font:inherit;padding:9px;min-height:40px;box-sizing:border-box;max-width:100%}
      input[type=number]{width:100px} input[type=checkbox]{width:23px;margin:0}
      button{cursor:pointer;margin:4px} button:hover{border-color:var(--primary-color)}
      .active{color:white;background:#096354}.warn,output{color:var(--error-color);font-weight:bold}
      header{position:sticky;top:0;z-index:1;background:var(--primary-background-color);padding:8px 0}
      .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:10px}
      small{display:block;opacity:.85}details{margin:10px 0}summary{cursor:pointer;font-weight:600}
    `,
    );
    const main = this.node(this.root, "main");
    this.node(main, "h2", "Garden Lighting Manager");
    if (!cfg) {
      this.node(
        main,
        "p",
        t(
          "Añade la integración en Dispositivos y servicios.",
          "Add the integration under Devices & services.",
        ),
      );
      return;
    }
    const header = this.node(main, "header");
    if (Object.keys(data.entries).length > 1)
      this.field(
        header,
        { id: this.entry },
        "id",
        "GLM",
        data.entries,
        (id) => {
          this.entry = id;
          this.request();
        },
      );
    for (const [p, label] of Object.entries({
      summary: t("Estado", "Overview"),
      lights: t("Luces", "Lights"),
      profiles: t("Perfiles", "Profiles"),
      matrix: t("Asignaciones", "Assignments"),
      log: t("Diagnóstico", "Diagnostics"),
      effects: t("Ambientes y acciones", "Effects"),
      backup: t("Copias", "Backups"),
    })) {
      this.button(
        header,
        label,
        () => {
          this.page = p;
          this.draw();
        },
        this.page === p ? "active" : "",
      );
    }
    if (this.page !== "summary" || this.dirty) {
      this.button(
        header,
        t("Guardar", "Save"),
        () => {
          const live = Object.keys(cfg.lights).filter(
            (k) => cfg.lights[k].live,
          );
          if (
            live.length &&
            !confirm(
              t("Se podrán enviar órdenes a ", "Commands may be sent to ") +
                live.join(", "),
            )
          )
            return;
          this.request("save", data.revision, cfg);
        },
        "active",
      );
      this.button(header, t("Descartar", "Discard"), () => {
        this.discarding = true;
        this.request();
      });
    }
    this.node(
      header,
      "output",
      this.dirty ? t("Cambios sin guardar", "Unsaved changes") : "",
    );
    const names = (items) =>
      Object.fromEntries(Object.entries(items).map(([k, v]) => [k, v.name]));
    const lights = Object.keys(cfg.lights);
    const friendly = (k) => this.h.states[k]?.attributes.friendly_name || k;
    const participants = (parent, map, exclude) => {
      const details = this.node(parent, "details");
      this.node(
        details,
        "summary",
        t("Intensidad por luz", "Per-light brightness"),
      );
      this.node(
        details,
        "small",
        t(
          "Vacío hereda el valor general. 0 apaga.",
          "Blank inherits default. 0 turns off.",
        ) + (exclude ? t(" −1 excluye.", " −1 excludes.") : ""),
      );
      for (const id of lights) {
        const box = this.field(
          details,
          { v: map[id] ?? "" },
          "v",
          friendly(id),
        );
        box.type = "number";
        box.min = exclude ? -1 : 0;
        box.max = 100;
        box.oninput = () => {
          this.dirty = true;
          if (box.value === "") delete map[id];
          else map[id] = box.valueAsNumber;
        };
      }
    };
    const remove = (parent, items, id) =>
      this.button(
        parent,
        t("Eliminar", "Delete"),
        () => {
          if (
            !confirm(t("¿Eliminar esta definición?", "Remove this definition?"))
          )
            return;
          delete items[id];
          if (items === cfg.lights) {
            for (const p of Object.values(cfg.profiles))
              for (const r of p.rules) delete r.overrides[id];
            for (const e of Object.values(cfg.effects)) {
              delete e.targets[id];
              for (const [k, v] of Object.entries(e.exceptions || {}))
                e.exceptions[k] = v.filter((x) => x !== id);
            }
          }
          if (items === cfg.effects)
            for (const e of Object.values(items)) {
              e.blocked = e.blocked.filter((k) => k !== id);
              if (e.exceptions) delete e.exceptions[id];
            }
          this.redraw();
        },
        "warn",
      );
    const clone = (parent, items, id) =>
      this.button(parent, t("Duplicar", "Duplicate"), () => {
        const copy = structuredClone(items[id]);
        copy.name += " (2)";
        items[this.uid()] = copy;
        this.redraw();
      });
    if (this.page === "summary") {
      if (this.dirty) {
        this.node(
          main,
          "p",
          t(
            "Guarda o descarta antes de actuar.",
            "Save or discard before controlling.",
          ),
        );
        return;
      }
      this.node(
        main,
        "p",
        data.entries[this.entry] +
          " · " +
          lights.length +
          " " +
          t("luces", "lights"),
      );
      for (const [k, e] of Object.entries(cfg.effects)) {
        if (!e.enabled) continue;
        const s = data.state.sessions?.[k];
        const remaining = s?.end
          ? Math.max(0, Math.ceil(s.end - Date.now() / 1000))
          : 0;
        this.button(
          main,
          (s ? "■ " : "▶ ") +
            e.name +
            (remaining ? " · " + remaining + " s" : ""),
          () => this.request("session", k, !s),
          s ? "active" : "",
        );
      }
      const grid = this.node(main, "div", null, "grid");
      for (const k of lights) {
        const r = data.status[k] || {},
          box = this.card(grid, friendly(k));
        this.node(box, "small", k + " · " + (r.gate || "—"));
        this.node(
          box,
          "p",
          t("Real → objetivo", "Actual → target") +
            "  " +
            (r.actual ?? "—") +
            "% → " +
            (r.level ?? "—") +
            "%",
        );
        this.node(
          box,
          "div",
          (r.scene || "—") +
            " · " +
            (cfg.effects[r.source]?.name || r.source || "—"),
        );
        if (r.upcoming)
          this.node(
            box,
            "small",
            r.upcoming[1] +
              " · " +
              new Date(r.upcoming[0] * 1000).toLocaleString(),
          );
        for (const [label, v] of [
          [t("Encender", "On"), cfg.lights[k].manual],
          [t("Apagar", "Off"), 0],
          ["Auto", null],
        ])
          this.button(box, label, () => this.request("manual", k, v));
      }
    }
    if (this.page === "matrix") {
      this.node(
        main,
        "p",
        t(
          "Vacío hereda la selección del ambiente. −1 excluye, 0 apaga y 1–100 fija el brillo.",
          "Blank inherits the effect selection. −1 excludes, 0 turns off and 1–100 sets brightness.",
        ),
      );
      const wrap = this.node(main, "div");
      wrap.style.overflowX = "auto";
      const table = this.node(wrap, "table");
      const header = this.node(table, "tr");
      for (const h of [
        t("Luz", "Light"),
        t("Perfil", "Profile"),
        ...Object.values(cfg.effects).map((e) => e.name),
      ])
        this.node(header, "th", h);
      for (const k of lights) {
        const row = this.node(table, "tr");
        this.node(row, "td", friendly(k));
        this.field(this.node(row, "td"), cfg.lights[k], "profile", "", {
          "": "Manual",
          ...names(cfg.profiles),
        });
        for (const e of Object.values(cfg.effects)) {
          const input = this.field(
            this.node(row, "td"),
            { v: e.targets[k] ?? "" },
            "v",
            "",
          );
          input.type = "number";
          input.min = -1;
          input.max = 100;
          input.placeholder = e.all ? String(e.level) : "—";
          input.oninput = () => {
            this.dirty = true;
            if (input.value === "") delete e.targets[k];
            else e.targets[k] = input.valueAsNumber;
          };
        }
      }
    }
    if (this.page === "log") {
      this.node(main, "small", "Entry ID · " + data.entry);
      for (const k of lights) {
        const r = data.status[k] || {},
          box = this.card(main, friendly(k));
        const dev = this.h.states[k];
        const row = (name, value) =>
          this.node(box, "div", name + " · " + (value ?? "—"));
        row(t("Entidad", "Entity"), k);
        row(t("Estado", "State"), r.gate);
        row(t("Autoridad", "Guard"), r.authority);
        row(t("Origen", "Source"), cfg.effects[r.source]?.name || r.source);
        row(t("Escena", "Scene"), r.scene);
        row(
          t("Horario / objetivo / real", "Scheduled / target / actual"),
          [r.scheduled, r.level, r.actual]
            .map((n) => (n == null ? "—" : n + "%"))
            .join(" / "),
        );
        row(
          t("Último cambio", "Last change"),
          dev ? new Date(dev.last_changed).toLocaleString() : null,
        );
        const history = this.node(box, "a", t("Historial en HA", "HA history"));
        history.href = "/history?entity_id=" + encodeURIComponent(k);
        history.style.color = "var(--primary-color)";
      }
      for (const event of [...(data.log || [])].reverse())
        this.node(
          main,
          "p",
          new Date(event.at * 1000).toLocaleString() +
            " · " +
            event.light +
            " · " +
            event.source +
            " · " +
            event.gate +
            " · " +
            (event.level ?? "—"),
        );
    }
    if (this.page === "lights") {
      const id = { v: "" };
      this.field(main, id, "v", t("Nueva luz", "New light"), {
        "": "—",
        ...Object.fromEntries(
          Object.keys(this.h.states)
            .filter((k) => k.startsWith("light.") && !lights.includes(k))
            .map((k) => [k, friendly(k)]),
        ),
      });
      this.button(main, "＋", () => {
        if (id.v) {
          cfg.lights[id.v] = {
            live: false,
            enabled: true,
            profile: "",
            minimum: 1,
            maximum: 100,
            transition: 3,
            manual: 100,
            guard: "",
            required: "on",
            contact: "",
          };
          this.redraw();
        }
      });
      for (const [k, l] of Object.entries(cfg.lights)) {
        const box = this.card(main, friendly(k) + " · " + k);
        this.field(box, l, "profile", t("Perfil", "Profile"), {
          "": "Manual",
          ...names(cfg.profiles),
        });
        this.field(box, l, "enabled", t("Horario", "Schedule"));
        this.field(
          box,
          l,
          "live",
          t("Enviar órdenes reales", "Send real commands"),
        );
        for (const [field, title] of Object.entries({
          minimum: "Min %",
          maximum: "Max %",
          manual: "Manual %",
          transition: t("Transición (s)", "Fade (s)"),
          guard: t("Entidad de autoridad", "Guard entity"),
          required: t("Estado permitido", "Required state"),
          contact: t("Sensor de orden local (opcional)", "Local action sensor"),
          bridge: t(
            "Orden REST opcional (glm_…)",
            "Optional REST command (glm_…)",
          ),
        }))
          this.field(box, l, field, title);
        remove(box, cfg.lights, k);
      }
    }
    if (this.page === "profiles") {
      this.button(main, t("＋ Perfil", "＋ Profile"), () => {
        cfg.profiles[this.uid()] = { name: "Profile", rules: [] };
        this.redraw();
      });
      for (const [id, p] of Object.entries(cfg.profiles)) {
        const box = this.card(main, p.name);
        this.field(box, p, "name", t("Nombre", "Name"));
        clone(box, cfg.profiles, id);
        remove(box, cfg.profiles, id);
        p.rules.forEach((r, i) => {
          const row = this.card(box, i + 1 + " · " + r.name);
          r.enabled ??= true;
          this.field(row, r, "enabled", t("Activa", "Enabled"));
          this.field(row, r, "name", t("Escena", "Scene"));
          this.field(
            row,
            r,
            "trigger",
            t("Inicio", "Start"),
            {
              time: t("Hora", "Time"),
              sunrise: t("Amanecer", "Sunrise"),
              sunset: t("Ocaso", "Sunset"),
              ascending: "↑ °",
              descending: "↓ °",
            },
            (v) => {
              r.value = v === "time" ? "22:00" : 0;
              this.redraw();
            },
          );
          this.field(
            row,
            r,
            "value",
            r.trigger === "time"
              ? "HH:MM"
              : r.trigger.startsWith("sun")
                ? "± min"
                : "°",
          );
          this.field(row, r, "level", "%");
          participants(row, r.overrides, false);
          for (const j of [i - 1, i + 1])
            if (p.rules[j])
              this.button(row, j < i ? "↑" : "↓", () => {
                [p.rules[j], p.rules[i]] = [r, p.rules[j]];
                this.redraw();
              });
          this.button(row, t("Duplicar", "Duplicate"), () => {
            p.rules.splice(i + 1, 0, { ...structuredClone(r), id: this.uid() });
            this.redraw();
          });
          this.button(row, "×", () => {
            p.rules.splice(i, 1);
            this.redraw();
          });
        });
        this.button(box, t("＋ Escena", "＋ Scene"), () => {
          p.rules.push({
            id: this.uid(),
            name: "Scene",
            trigger: "time",
            value: "22:00",
            level: 50,
            overrides: {},
          });
          this.redraw();
        });
      }
    }
    if (this.page === "effects") {
      this.button(main, t("＋ Ambiente o acción", "＋ Effect"), () => {
        cfg.effects[this.uid()] = {
          name: "Scene",
          kind: "ambient",
          enabled: true,
          all: false,
          level: 50,
          duration: 0,
          transition: 3,
          priority: 60,
          targets: {},
          blocked: [],
        };
        this.redraw();
      });
      for (const [id, e] of Object.entries(cfg.effects)) {
        const box = this.card(main, e.name);
        this.node(box, "small", id);
        this.field(box, e, "name", t("Nombre", "Name"));
        this.field(box, e, "kind", t("Tipo", "Type"), {
          ambient: t("Ambiente", "Ambient"),
          special: t("Especial", "Special"),
          arrival: t("Llegada", "Arrival"),
        });
        this.field(box, e, "enabled", t("Activo", "Enabled"));
        this.field(box, e, "all", t("Todas las luces", "All lights"));
        this.field(box, e, "level", "%");
        this.field(
          box,
          e,
          "duration",
          t("Minutos (0 indefinido)", "Minutes (0 indefinite)"),
        );
        this.field(box, e, "transition", t("Transición (s)", "Fade (s)"));
        this.field(box, e, "priority", t("Prioridad 1–79", "Priority 1–79"));
        e.trigger ??= "";
        e.match ??= "on";
        e.release ??= false;
        this.field(
          box,
          e,
          "trigger",
          t("Entidad de activación opcional", "Optional trigger entity"),
        );
        this.field(box, e, "match", t("Estado de inicio", "Start state"));
        this.field(
          box,
          e,
          "release",
          t("Cancelar al salir del estado", "Cancel on state exit"),
        );
        participants(box, e.targets, true);
        e.exceptions ??= {};
        for (const [k, name] of Object.entries(names(cfg.effects))) {
          if (k === id) continue;
          const group = this.node(box, "details");
          this.node(
            group,
            "summary",
            t("Inhibir por luz · ", "Suppress per light · ") + name,
          );
          for (const key of lights) {
            this.field(
              group,
              { v: (e.exceptions[k] || []).includes(key) },
              "v",
              friendly(key),
              null,
              (v) => {
                e.exceptions[k] = (e.exceptions[k] || []).filter(
                  (x) => x !== key,
                );
                if (v) e.exceptions[k].push(key);
              },
            );
          }
        }
        for (const [k, name] of Object.entries(names(cfg.effects)))
          if (k !== id)
            this.field(
              box,
              { v: e.blocked.includes(k) },
              "v",
              t("Bloquear ", "Block ") + name,
              null,
              (v) => {
                e.blocked = e.blocked.filter((x) => x !== k);
                if (v) e.blocked.push(k);
              },
            );
        clone(box, cfg.effects, id);
        remove(box, cfg.effects, id);
      }
    }
    if (this.page === "backup") {
      const area = this.node(main, "textarea");
      area.style.cssText = "width:100%;height:45vh";
      this.button(
        main,
        t("Descargar configuración", "Download settings"),
        () => {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(
            new Blob([area.value], { type: "application/json" }),
          );
          a.download = "glm-config.json";
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        },
      );
      area.value = JSON.stringify({ version: 1, cfg }, null, 2);
      this.button(
        main,
        t("Previsualizar importación", "Preview import"),
        () => {
          try {
            const x = JSON.parse(area.value);
            if (x.version !== 1) throw Error();
            for (const l of Object.values(x.cfg.lights)) l.live = false;
            const old = this.data.cfg;
            try {
              this.data.cfg = x.cfg;
              this.page = "lights";
              this.redraw();
            } catch {
              this.data.cfg = old;
              this.page = "backup";
              this.draw();
              throw Error();
            }
          } catch {
            this.notice(t("Formato inválido", "Invalid format"));
          }
        },
      );
    }
  }
}
if (!customElements.get("glm-panel"))
  customElements.define("glm-panel", GardenPanel);
