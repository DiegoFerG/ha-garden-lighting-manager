const assert = require("node:assert/strict");
const fs = require("node:fs");
const { JSDOM } = require("jsdom");
const win = new JSDOM("<body></body>", { runScripts: "outside-only", url: "https://homeassistant.local/global-lighting" }).window;
win.structuredClone = structuredClone;
win.confirm = () => true;
win.eval(
  fs.readFileSync("custom_components/global_lighting_manager/panel.js", "utf8"),
);
const app = win.document.createElement("glm-panel");
const messages = [];
const data = {
  entries: { home: "Demo" },
  entry: "home",
  revision: 0,
  state: {},
  cfg: {
    lights: {
      "light.demo": {
        enabled: true,
        live: false,
        profile: "demo",
        manual: 100,
        guard: "",
        contact: "",
        required: "on",
        maximum: 100,
        minimum: 1,
        transition: 3,
      },
    },
    profiles: {
      demo: {
        name: "<svg onload=alert(1)>",
        rules: [
          {
            name: "Night",
            id: "night",
            value: "22:00",
            level: 5,
            trigger: "time",
            overrides: {},
          },
        ],
      },
    },
    effects: {
      arrival: {
        name: "Arrival",
        priority: 70,
        duration: 15,
        transition: 3,
        level: 75,
        kind: "arrival",
        enabled: true,
        targets: {},
        blocked: [],
        all: true,
      },
    },
  },
  status: { "light.demo": { actual: 0, level: 5, gate: "observe" } },
};
app.hass = {
  language: "es",
  states: { "light.demo": { attributes: { friendly_name: "Demo" } } },
  callWS: async (msg) => {
    messages.push(structuredClone(msg));
    return structuredClone(data);
  },
};
let poll;
const interval = win.setInterval.bind(win);
win.setInterval = (callback, ms) => {
  if (ms === 5000) {
    poll = callback;
    return 0;
  }
  return interval(callback, ms);
};
win.document.body.append(app);
const root = app.root;
const click = (text) => {
  let btn = [...root.querySelectorAll("button")].find(
    (b) => b.textContent === text,
  );
  if (!btn) {
    const parent = { Luces: "Iluminación", "Zonas y grupos": "Iluminación",
      Asignaciones: "Iluminación", Perfiles: "Programación", Acciones: "Control",
      Copias: "Configuración" }[text];
    if (parent) {
      const group = [...root.querySelectorAll(".glm-navigation button")].find(b => b.textContent === parent);
      assert(group, parent);
      group.click();
      if ((text === "Perfiles" && app.page === "profiles") ||
          (text === "Copias" && app.page === "backup")) return;
      btn = [...root.querySelectorAll("button")].find(b => b.textContent === text);
    }
  }
  assert(btn, text);
  const disclosure = btn.closest("details");
  if (disclosure) disclosure.open = true;
  btn.click();
};
const wait = () => new Promise((resolve) => setImmediate(resolve));
async function testCalendar() {
  const prior = app.h.callWS,
    cfg = app.data.cfg;
  const oldZone = app.h.config;
  app.h.config = { time_zone: "Europe/Madrid" };
  cfg.lights["light.b"] = { ...cfg.lights["light.demo"] };
  const day = "2027-01-01";
  const start = Date.parse(day + "T01:00:00+01:00") / 1000;
  const row = {
    pid: "demo",
    profile: "Jardín",
    start,
    end: start + 3600,
    origin: day,
    scene: "Noche",
    program: "Noche prolongada",
  };
  const rule = {
    mode: "calendar",
    day,
    calendar: "calendar.demo",
    found: true,
    result: true,
  };
  const item = {
    winner: row.program,
    candidates: [
      { enabled: true, selected: true, name: row.program, rule, priority: 60 },
    ],
  };
  const requests = [];
  app.h.callWS = async (msg) => {
    requests.push(msg.start);
    return {
      choices: { demo: { [day]: item } },
      rows: [
        { ...row, level: 5, lights: ["light.demo"] },
        { ...row, level: 0, lights: ["light.b"] },
      ],
    };
  };
  win.HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
  app.planning("week");
  await wait();
  const dialog = root.querySelector(".planner");
  const date = dialog.querySelector("input");
  date.value = day;
  await date.onchange();
  assert.equal(dialog.querySelectorAll("article>details").length, 7);
  assert.match(
    dialog.querySelector("article summary").textContent,
    /Noche prolongada/,
  );
  assert.equal(dialog.querySelectorAll(".strip span").length, 1);
  assert.match(dialog.textContent, /Demo 5 % .*light.b 0 %/);
  assert.doesNotMatch(dialog.textContent, /inaccesible/);
  const light = dialog.querySelector("select");
  light.value = "light.b";
  light.onchange();
  assert.doesNotMatch(dialog.querySelector("article").textContent, /Demo 5 %/);
  rule.found = null;
  rule.result = null;
  click("Recalcular");
  await wait();
  assert.match(
    dialog.textContent,
    /Calendario inaccesible.*calendar.demo.*2027-01-01/,
  );
  click("Semana anterior");
  await wait();
  assert.equal(requests.at(-1), "2026-12-25");
  click("Semana siguiente");
  await wait();
  assert.equal(requests.at(-1), day);
  click("Hoy");
  await wait();
  assert.equal(requests.at(-1), requests[0]);
  assert.equal(light.value, "light.b");
  dialog.remove();
  delete cfg.lights["light.b"];
  app.h.callWS = prior;
  app.h.config = oldZone;
}
async function test() {
  await wait();
  assert.match(root.textContent, /Observación/);
  const now = Date.now() / 1000;
  data.state.sessions = { arrival: { start: now + 1, end: now + 901 } };
  const title = root.querySelector("header h2");
  for (const darkMode of [true, false]) {
    app.hass = { ...app.h, themes: { darkMode } };
    assert.equal(app.style.colorScheme, darkMode ? "dark" : "light");
    assert.equal(root.querySelector("header h2"), title);
  }
  assert.equal(title.textContent, "Global Lighting Manager");
  const nav = root.querySelector("nav");
  assert.equal(app.page, "summary");
  assert.equal(nav.querySelectorAll("ha-icon").length, 7);
  assert(root.querySelector("footer").hidden);
  assert.equal(nav.firstElementChild.textContent, "Inicio");
  assert.equal(nav.querySelector("[aria-current=page]").textContent, "Inicio");
  assert.equal(root.querySelector(".glm-view select").value, "basic");
  const more = root.querySelector(".more-button");
  win.HTMLDialogElement.prototype.showModal = function () {};
  more.click();
  const sections = root.querySelector(".section-menu");
  assert.equal(sections.textContent, nav.textContent);
  sections.onclose();
  nav.scrollLeft = 75;
  const viewport = () => root.querySelector("main > .viewport");
  const overviewViewport = viewport();
  assert.equal(overviewViewport.contains(title), false);
  assert(overviewViewport.querySelector(".page-content"));
  viewport().scrollTop = 310;
  app.narrow = true;
  const bar = root.querySelector("ha-top-app-bar-fixed");
  assert(bar.hasAttribute("narrow"));
  assert.equal(bar.scrollTarget, viewport());
  assert.equal(bar.querySelector("ha-menu-button").slot, "navigationIcon");
  assert.equal(title.slot, "title");
  assert.equal(bar.querySelector(".more-button").slot, "actionItems");
  const menu = root.querySelector("header .sidebar-toggle");
  assert.match(menu.getAttribute("aria-label"), /Home Assistant/);
  let toggles = 0;
  win.document.addEventListener("hass-toggle-menu", (ev) => {
    assert(ev.composed);
    toggles++;
  });
  menu.click();
  assert.equal(toggles, 1);
  assert.equal(viewport().scrollTop, 310);
  assert.equal(app.dirty, false);
  app.narrow = false;
  assert(!bar.hasAttribute("narrow"));
  root.querySelector(".actions button").click();
  await wait();
  assert.equal(messages.at(-1).op, "session");
  assert.equal(root.querySelector("time").textContent, "15:00");
  const timer = win.document.createElement("time");
  timer.dataset.limit = "86400";
  const clockSample = win.document.createElement("div");
  clockSample.append(timer);
  const originalNow = win.Date.now;
  try {
    win.Date.now = () => 1000000;
    for (const [seconds, expected] of [
      [14372, "03:59:32"],
      [3600, "01:00:00"],
      [3599, "59:59"],
      [300, "05:00"],
      [1, "00:01"],
      [0, "00:00"],
      [-1, "00:00"],
    ]) {
      timer.dataset.end = String(1000 + seconds);
      app.tick(clockSample);
      assert.equal(timer.textContent, expected);
    }
  } finally {
    win.Date.now = originalNow;
  }
  assert.equal(
    root.querySelector(".actions button").getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(root.querySelectorAll(".track").length, 2);
  poll();
  await wait();
  assert.equal(root.querySelector("header h2"), title);
  assert.equal(root.querySelector("nav"), nav);
  assert.equal(nav.scrollLeft, 75);
  assert.equal(root.querySelector(".sidebar-toggle"), menu);
  assert.equal(viewport(), overviewViewport);
  assert.equal(viewport().scrollTop, 310);
  root.querySelector(".back-button")?.click();
  click("Diagnóstico");
  assert.equal(viewport().scrollTop, 0);
  assert.equal(root.querySelector("header h2").textContent, "Diagnóstico");
  assert(!root.querySelector(".sidebar-toggle"));
  assert(root.querySelector(".more-button"));
  assert.equal(root.querySelector(".glm-navigation [aria-current=page]").textContent, "Diagnóstico");
  assert(root.querySelector("footer").hidden);
  root.querySelector(".back-button").click();
  assert.equal(app.page, "summary");
  assert.equal(viewport().scrollTop, 310);
  assert(root.querySelector(".more-button"));
  root.querySelector(".back-button")?.click();
  click("Diagnóstico");
  assert.match(root.textContent,/¿Por qué está así/);
  const oldCall=app.h.callWS;
  app.h.callWS=async()=>({rows:[{at:50,origin:"delivery",light:"light.demo",result:"confirmed",zones:[]},
    {at:40,origin:"manual",light:"light.demo",result:"requested",zones:[]}]});
  await app.openJournal();
  const historyModal=root.querySelector("dialog.planner");
  assert.match(historyModal.textContent,/confirmed/);
  const statusFilter=historyModal.querySelectorAll("select")[4];
  statusFilter.value="requested";statusFilter.onchange();
  assert.doesNotMatch(historyModal.querySelector("article").textContent,/confirmed/);
  historyModal.remove();
  app.h.callWS=oldCall;
  const diagnosticHeader = root.querySelector("header");
  assert.match(root.textContent, /Observación/);
  const lamp = () => root.querySelector('[data-key="light:light.demo"]');
  lamp().open = true;
  lamp().querySelector("summary").focus();
  root.querySelector('[data-key="events"]').open = true;
  viewport().scrollTop = 120;
  const previous = data.status["light.demo"];
  data.status["light.demo"] = {
    ...previous,
    actual: 20,
    level: 100,
    source: "arrival",
  };
  poll();
  await wait();
  assert.equal(messages.at(-1).op, "read");
  assert.match(
    lamp().querySelector("summary").textContent,
    /Arrival.*Real 20 % · Objetivo 100 %/,
  );
  assert.match(lamp().querySelector(".editor").textContent, /Origen · Arrival/);
  assert.equal(lamp().open, true);
  assert.equal(root.activeElement, lamp().querySelector("summary"));
  assert.equal(root.querySelector('[data-key="events"]').open, true);
  assert.equal(viewport().scrollTop, 120);
  assert.equal(root.querySelector("header"), diagnosticHeader);
  data.status["light.demo"] = previous;
  poll();
  await wait();
  assert.match(
    lamp().querySelector("summary").textContent,
    /Real 0 % · Objetivo 5 %/,
  );
  app.dirty = true;
  poll();
  assert.equal(app.busy, false);
  app.dirty = false;
  root.querySelector(".back-button")?.click();
  click("Asignaciones");
  assert(root.querySelector(".matrix th"));
  assert(root.querySelector("table"));
  const choice = root.querySelector(".target select");
  for (const [mode, expected] of [
    ["exclude", -1],
    ["off", 0],
    ["custom", 75],
    ["inherit", undefined],
  ]) {
    choice.value = mode;
    choice.dispatchEvent(new win.Event("input"));
    assert.equal(app.data.cfg.effects.arrival.targets["light.demo"], expected);
  }
  root.querySelector(".back-button")?.click();
  click("Perfiles");
  assert.equal(root.querySelector("svg"), null);
  click("＋ Escena");
  assert.equal(app.data.cfg.profiles.demo.rules.length, 2);
  const second=app.data.cfg.profiles.demo.rules[1];
  second.value="25:00";
  click("Guardar");
  assert.match(root.querySelector(".field-error").textContent,/23:59/);
  assert.equal(root.activeElement.dataset.field,"value");
  second.value="1:00";
  second.day="next";
  assert.ok(app.validateScenes(app.data.cfg));
  assert.equal(second.value,"01:00");
  assert.equal(second.day,"next");
  await testCalendar();
  click("＋ Nueva programación");
  const profile = app.data.cfg.profiles.demo;
  const variant = profile.variants[0];
  const active = () => root.querySelector(".schedule[open]");
  assert.equal(active().querySelector(".plan-name"), root.activeElement);
  active().querySelector(".inherit-icons").click();
  assert.equal(variant.inherit_icons, true);
  const link = active().querySelector(".style-source");
  assert.equal(link.value, profile.rules[0].id);
  link.value = "";
  link.oninput();
  assert.equal(variant.rules[0].appearance_from, "");
  active().querySelector(".inherit-icons").click();
  assert.notEqual(variant.rules[0].overrides, profile.rules[0].overrides);
  assert(!root.querySelector("footer").hidden);
  click("Guardar");
  assert.equal(app.page, "profiles");
  for (const day of ["Viernes", "Sábado"])
    active()
      .querySelector('[aria-label="' + day + '"]')
      .click();
  assert.equal(variant.days.join(","), "4,5");
  const next = active().querySelector('option[value="next"]').parentElement;
  next.value = "next";
  next.dispatchEvent(new win.Event("input", { bubbles: true }));
  assert.equal(variant.rules[0].day, "next");
  click("＋ Nueva programación");
  assert(active().querySelector('[aria-label="Viernes"]').disabled);
  const planMode = () =>
    active().querySelector('option[value="calendar"]').parentElement;
  const set = (el, value) => {
    el.value = value;
    el.dispatchEvent(new win.Event("input", { bubbles: true }));
  };
  set(planMode(), "date");
  set(active().querySelector("input[type=date]"), "2026-12-24");
  assert.match(active().querySelector("summary").textContent, /2026-12-24/);
  set(planMode(), "calendar");
  set(active().querySelector("input[list=entities]"), "calendar.holidays");
  assert.equal(profile.variants[0].calendar, "calendar.holidays");
  set(planMode(), "combined");
  const plan = profile.variants[0];
  assert.equal(plan.criteria.items[0].calendar, "calendar.holidays");
  const conditions = () => active().querySelector(".conditions-fold");
  assert.equal(conditions().open, false);
  conditions().open = true;
  app.redraw();
  assert.equal(conditions().open, true);
  click("Plantilla · Noche prolongada");
  assert.equal(app.validCriteria(plan.criteria), false);
  const fields = active().querySelectorAll(".criteria input[list=entities]");
  assert.equal(fields.length, 3);
  fields.forEach((f, i) =>
    set(f, ["calendar.holidays", "calendar.first", "calendar.second"][i]),
  );
  assert.equal(app.validCriteria(plan.criteria), true);
  assert.equal(plan.criteria.items[0].op, "or");
  assert.equal(plan.criteria.items[1].absent, true);
  assert.equal(plan.criteria.items[2].eve, true);
  assert.match(
    active().querySelector(".evaluation").textContent,
    /no hay eventos en calendar.second/,
  );

  assert.match(conditions().querySelector("summary").textContent, /los viernes, los sábados o/);
  conditions().open = false;
  app.redraw();
  assert.equal(conditions().open, false);
  assert.equal(plan.criteria.items[2].calendar, "calendar.second");

  const duplicate = [...active().querySelectorAll("button")].find(
    (b) => b.textContent === "Duplicar programación",
  );
  duplicate.click();
  assert.notEqual(profile.variants[0].criteria, plan.criteria);
  click("Eliminar programación");
  root.querySelectorAll(".schedule")[1].open = true;
  const fade = active().querySelector(".scene-fades input");
  assert.match(fade.parentElement.textContent, /Heredado · Luz 3 s/);
  set(fade, "0");
  assert.match(fade.parentElement.textContent, /Propio · 0 s/);
  assert.equal(profile.variants[0].rules[0].transitions["light.demo"], 0);
  set(fade, "");
  assert(fade.classList.contains("inherited"));
  assert.deepEqual(Object.keys(profile.variants[0].rules[0].transitions), []);
  click("Eliminar programación");
  click("Eliminar programación");
  assert.equal(profile.variants.length, 0);
  root.querySelector(".back-button")?.click();
  click("Acciones");
  click("+ Nueva acción");
  root.querySelector(".actions button").click();
  assert.equal(Object.keys(app.data.cfg.effects).length, 2);

  const first = root.querySelector(".effect");
  const type = first.querySelector("select");
  for (const value of ["temporary", "event", "ambient"]) {
    type.value = value;
    type.dispatchEvent(new win.Event("input", { bubbles: true }));
    if (value === "temporary")
      assert.match(first.textContent, /Reiniciar al volver/);
    if (value === "event")
      assert.match(first.textContent, /Retardo al iniciar/);
  }
  click("+ Horario");
  assert.equal(first.querySelectorAll('input[type="time"]').length, 2);
  click("Quitar");
  assert(first.open);
  assert.equal(root.querySelectorAll(".effect[open]").length, 1);
  const name = first.querySelector("input");
  assert.equal(root.activeElement, name);
  assert.equal(name.selectionEnd, name.value.length);
  name.value = "Cinema";
  name.dispatchEvent(new win.Event("input", { bubbles: true }));
  assert.match(first.querySelector("summary").textContent, /Cinema/);
  first.querySelector("input[type=checkbox]").click();
  assert.match(first.querySelector("summary").textContent, /Deshabilitado/);

  const rules = first.querySelector(".blocks");
  assert.equal(rules.querySelectorAll(".block").length, 0);
  rules.open = true;
  const add = rules.querySelector("button");
  add.click();
  const picker = rules.querySelector("select");
  assert.equal(picker.options.length, 2);
  picker.value = "arrival";
  picker.dispatchEvent(new win.Event("change"));
  const cinema = Object.values(app.data.cfg.effects).find(
    (e) => e.name === "Cinema",
  );
  assert.equal(cinema.blocked.length, 0);
  click("Demo");
  assert.equal(cinema.exceptions.arrival[0], "light.demo");
  assert(add.disabled);
  const global = rules.querySelector(".block input");
  global.click();
  assert.equal(cinema.blocked[0], "arrival");
  global.click();
  assert.equal(cinema.blocked.length, 0);
  assert.equal(cinema.exceptions.arrival[0], "light.demo");
  click("Quitar bloqueo");
  assert.equal(cinema.exceptions.arrival, undefined);
  assert(!add.disabled);
  click("Duplicar");
  assert.match(
    root.querySelector(".effect[open] summary").textContent,
    /Cinema \(2\)/,
  );
  root.querySelector(".back-button")?.click();
  click("Zonas y grupos");
  const cfg = app.data.cfg;
  for (const [button, name] of [
    ["+ Nueva zona", "Piscina"],
    ["+ Nuevo grupo", "Grupo 2"],
  ]) {
    click(button);
    const card = [...root.querySelectorAll(".collection-list[open]")].find(el=>el.dataset.collectionAxis===(button.includes("zona")?"zones":"groups"));
    const input = card.querySelector('input[data-field="name"]');
    input.value = name;
    input.dispatchEvent(new win.Event("input"));
    card.querySelector("input[data-light-member]").click();
    assert.match(card.querySelector("summary").textContent, /1 luz/);
  }
  // The new hierarchy is additive: legacy collections keep their identifiers.
  const poolId = Object.keys(cfg.zones).find(id => cfg.zones[id].name === "Piscina");
  cfg.zones.garden = { name: "Jardín", members: [] };
  cfg.zones[poolId].parent = "garden";
  assert.deepEqual(Array.from(app.collectionMembers(cfg, "zones", "garden")), ["light.demo"]);
  assert.equal(app.zonePath(cfg, poolId), "Jardín / Piscina");
  assert.equal(Object.hasOwn(app.zoneParents(cfg, "garden"), poolId), false);
  assert.equal(app.actionLevel(cfg, { all:false, scope:{zones:["garden"],groups:[]}, level:75, targets:{} }, "light.demo"),75);
  const grpId=Object.keys(cfg.groups).find(id=>cfg.groups[id].name==="Grupo 2");
  cfg.zones.bbq={name:"Barbacoa",parent:"garden",members:["light.demo"]};
  app.collectionOpen.add([app.data.entry,"zones","garden"].join("/"));
  app.collectionOpen.add([app.data.entry,"groups",grpId].join("/"));
  app.redraw();
  const garden=root.querySelector('[data-collection-id="garden"]');
  assert(garden.open);
  assert.deepEqual([...garden.querySelectorAll(".zone-children > .zone-node > summary strong")].map(el=>el.textContent),["Barbacoa","Piscina"]);
  assert.match(garden.querySelector("summary").textContent,/1 luz/);
  const grp=root.querySelector('[data-collection-id="'+grpId+'"]');
  grp.querySelector('[data-zone-ref="garden"]').click();
  assert.deepEqual(Array.from(cfg.groups[grpId].zones),["garden"]);
  assert.deepEqual(Array.from(app.collectionMembers(cfg,"groups",grpId)),["light.demo"]);
  assert.match(grp.querySelector("summary").textContent,/1 luz/);
  assert.match(root.querySelector('[data-collection-id="garden"]').textContent,/subzonas/);
  grp.querySelector('[data-zone-ref="bbq"]').click();
  const bbq=root.querySelector('[data-collection-id="bbq"]');
  const deleteBbq=[...bbq.querySelectorAll("button")].find(b=>b.textContent==="Eliminar");
  assert(deleteBbq.disabled);
  assert.match(bbq.textContent,/desvincula estos grupos/);
  grp.querySelector('[data-zone-ref="bbq"]').click();
  assert.equal(deleteBbq.disabled,false);
  grp.querySelector('[data-zone-ref="garden"]').click();
  assert.equal(cfg.groups[grpId].zones.length,0);
  delete cfg.groups[grpId].zones;
  delete cfg.zones[poolId].parent;
  delete cfg.zones.garden;
  delete cfg.zones.bbq;
  app.redraw();
  click("Piscina");
  click("Grupo 2");
  const profileSelect = root.querySelector('.page-content select[data-field="profile"]');
  profileSelect.value = "demo";
  profileSelect.dispatchEvent(new win.Event("input"));
  click("Aplicar perfil");
  assert.equal(cfg.lights["light.demo"].profile, "demo");
  root.querySelector(".back-button")?.click();
  click("Acciones");
  const mode = root.querySelector('option[value="scope"]').parentElement;
  mode.value = "scope";
  mode.dispatchEvent(new win.Event("input", { bubbles: true }));
  click("Piscina");
  click("Grupo 2");
  assert.match(root.querySelector(".scope small").textContent, /Demo/);
  assert(
    Object.values(cfg.effects).some(
      (e) => e.scope?.zones.length === 1 && e.scope.groups.length === 1,
    ),
  );
  root.querySelector(".back-button")?.click();
  click("Zonas y grupos");
  assert.match(root.textContent, /desvincula/);
  root.querySelector(".back-button")?.click();
  click("Luces");
  assert(!root.querySelector("footer").hidden);
  click("Guardar");
  assert(root.querySelector("dialog.planner"));
  click("Confirmar guardado");
  await wait();
  assert.equal(messages.at(-1).op, "save");
  app.data.cfg = structuredClone(messages.at(-1).value);
  app.data.cfg.lights["light.other"] = structuredClone(
    app.data.cfg.lights["light.demo"],
  );
  root.querySelector(".back-button")?.click();
  click("Luces");
  app.savedConfig = JSON.stringify(app.data.cfg); // Include the second fixture light.
  const toggle = root.querySelector(".fold input[type=checkbox]");
  const footer = root.querySelector("footer");
  assert(footer.hidden);
  toggle.click();
  assert(!footer.hidden);
  assert.equal(
    footer.querySelector(".draft-status").textContent,
    "Cambios sin guardar",
  );
  assert(
    !root.querySelector("header").textContent.includes("Cambios sin guardar"),
  );
  toggle.click();
  assert(footer.hidden);
  const lightSearch = root.querySelector(".filters input");
  const shown = () => root.querySelectorAll(".fold:not([hidden])").length;
  assert.equal(shown(), 2);
  assert.equal(root.querySelectorAll(".fold[open]").length, 0);
  set(lightSearch, "LIGHT.OTHER");
  assert.equal(shown(), 1);
  click("Piscina");
  assert.equal(shown(), 0);
  click("Ver todas");
  assert.equal(shown(), 2);
  assert.equal(app.dirty, false);
  root.querySelector(".back-button")?.click();
  click("Diagnóstico");
  assert.equal(root.querySelectorAll(".fold").length, 3);
  root.querySelector(".back-button").click();
  click("Piscina");
  click("Grupo 2");
  assert.equal(root.querySelectorAll(".grid section:not([hidden])").length, 1);
  click("Ver todas");
  assert.equal(root.querySelectorAll(".grid section:not([hidden])").length, 2);
  assert.equal(app.dirty, false);
  root.querySelector(".back-button")?.click();
  click("Copias");
  const area = root.querySelector("textarea");
  const backup = JSON.parse(area.value);
  backup.cfg.lights["light.demo"].live = true;
  area.value = JSON.stringify(backup);
  click("Previsualizar importación");
  assert.equal(app.data.cfg.lights["light.demo"].live, false);
  assert.equal(Object.values(app.data.cfg.zones)[0].name, "Piscina");
  backup.cfg.lights["light.demo"].live = false;
  assert.deepEqual(JSON.parse(JSON.stringify(app.data.cfg)), backup.cfg);
  click("Copias");
  const invalidArea = root.querySelector("textarea");
  invalidArea.value = JSON.stringify({version: 2, cfg: backup.cfg});
  click("Previsualizar importación");
  assert.match(root.querySelector("output").textContent, /Formato inválido/);
  assert.deepEqual(JSON.parse(JSON.stringify(app.data.cfg)), backup.cfg);
  assert(root.querySelector('input[type="file"]'));
  assert.equal(messages.length, 6);
  const monitor = win.document.createElement("glm-panel");
  const sample = structuredClone(data);
  sample.mode = "observe";
  sample.health = { healthy: true, ready: false, errors: 0, duration: 3 };
  sample.status["light.demo"].checks = {
    ready: true,
    reasons: [],
    limits: [1, 100],
    permitted: false,
    scheduled: true,
    dimmable: true,
    guard: false,
  };
  monitor.data = sample;
  monitor.h = { language: "es", states: app.h.states };
  monitor.entry = sample.entry;
  monitor.draw();
  const calls = [];
  monitor.request = (...args) => calls.push(args);
  const control = () => monitor.root.querySelector("[data-mode=control]");
  assert(control().disabled);
  assert.match(monitor.root.querySelector(".control-help").textContent, /No hay luces autorizadas/);
  assert.equal(control().getAttribute("aria-describedby"), "glm-control-help");
  sample.cfg.lights["light.demo"].live = true;
  sample.cfg.lights["light.demo"].guard = "sensor.authority";
  sample.cfg.lights["light.demo"].required = "HA";
  sample.status["light.demo"].authority = "LOGO";
  sample.health.control_blockers = [
    {reason:"blocked",lights:["light.demo"]},
    {reason:"unavailable",lights:["light.demo"]},
    {reason:"active_sessions",lights:[]},
  ];
  monitor.draw();
  assert(control().disabled);
  const help = () => monitor.root.querySelector(".control-help").textContent;
  assert.match(help(), /Actual: LOGO · Requerido: HA/);
  assert.match(help(), /Luz no disponible/);
  assert.match(help(), /Hay acciones activas/);
  assert(monitor.root.querySelector(".control-help summary"));
  monitor.h.language = "en";
  monitor.draw();
  assert.match(help(), /External authority blocked/);
  assert.match(help(), /Current: LOGO · Required: HA/);
  monitor.page = "log";
  monitor.draw();
  assert.match(help(), /Light unavailable/);
  monitor.page = "summary";
  monitor.h.language = "es";
  sample.cfg.lights["light.demo"].guard = "";
  sample.cfg.lights["light.demo"].required = "on";
  delete sample.status["light.demo"].authority;
  sample.health.control_blockers = [];
  sample.health.ready = true;
  sample.cfg.lights["light.demo"].live = true;
  monitor.draw();
  assert.equal(monitor.root.querySelector(".control-help"), null);
  win.confirm = () => false;
  control().click();
  assert.equal(calls.length, 0);
  win.confirm = () => true;
  control().click();
  assert.deepEqual(calls[0], ["mode", "control", sample.revision]);
  monitor.page = "log";
  sample.mode = "control";
  monitor.draw();
  assert.match(monitor.root.textContent, /Preparación para control real/);
  monitor.root.querySelector("[data-mode=inhibited]").click();
  assert.equal(calls[1][1], "inhibited");
  sample.status["light.demo"].delivery = {
    phase: "failed",
    attempts: 4,
    sent: 100,
    target: 50,
    error: "unconfirmed",
  };
  monitor.draw();
  assert.match(monitor.root.textContent, /Intentos · 4/);
  const guide=()=>monitor.root.querySelector(".guided-diagnostics");
  const previousDiagnosticStatus=structuredClone(sample.status["light.demo"]),previousDiagnosticLevel=monitor.uiLevel;
  monitor.savedConfig=JSON.stringify(sample.cfg);
  monitor.uiLevel="basic";
  sample.status["light.demo"].checks.reasons=["blocked","unavailable"];
  sample.status["light.demo"].actual=null;
  sample.status["light.demo"].candidates=[{id:"arrival",reason:"waiting_night"}];
  monitor.draw();
  assert.match(guide().textContent,/Autoridad externa bloqueada/);
  assert.match(guide().textContent,/Dispositivo no disponible/);
  assert.match(guide().textContent,/Orden sin confirmar/);
  assert.match(guide().textContent,/Esperando a que anochezca/);
  assert.match(guide().textContent,/Real: Desconocido/);
  assert.equal(calls.length,2);
  sample.cfg.lights["light.other"]={...sample.cfg.lights["light.demo"],live:false,guard:""};
  sample.status["light.other"]={actual:0,level:0,gate:"observe",source:"profile"};
  monitor.savedConfig=JSON.stringify(sample.cfg);monitor.draw();
  const select=guide().querySelector("select");
  select.value="light.other";select.onchange();
  assert.match(guide().textContent,/Sin permiso individual/);
  assert.doesNotMatch(guide().textContent,/Autoridad externa bloqueada/);
  assert.match(guide().textContent,/Real: 0 %/);
  assert.equal(monitor.savedConfig,JSON.stringify(sample.cfg));
  assert.equal(calls.length,2);
  monitor.draw();
  assert.equal(guide().querySelector("select").value,"light.other");
  delete sample.cfg.lights["light.other"];delete sample.status["light.other"];
  monitor.savedConfig=JSON.stringify(sample.cfg);
  monitor.h.language="en";monitor.draw();
  assert.match(guide().textContent,/External authority blocked/);
  assert.match(guide().textContent,/Waiting until dark/);
  monitor.h.language="es";
  monitor.uiLevel=previousDiagnosticLevel;
  sample.status["light.demo"]=previousDiagnosticStatus;
  monitor.draw();

  [...monitor.root.querySelectorAll("button")]
    .find((b) => b.textContent === "Reintentar objetivo vigente")
    .click();
  assert.deepEqual(calls[2], ["retry", "light.demo"]);
  monitor.page = "lights";
  monitor.savedConfig = JSON.stringify(sample.cfg);
  monitor.draw();
  // Measure the simulated add / select profile / save path without a live device.
  for (const width of [360, 1280]) {
    const setup = win.document.createElement("glm-panel");
    setup.style.width = width + "px";
    setup.page = "lights";
    setup.data = structuredClone(sample);
    setup.data.mode = "control";
    setup.data.cfg.lights["light.demo"].live = true;
    setup.h = { language: "es", states: {
      "light.demo": {attributes: {supported_color_modes: ["brightness"], supported_features: 32}},
      "light.new": {attributes: {friendly_name:"Patio", supported_color_modes:["onoff"], supported_features:0}},
    }};
    setup.savedConfig = JSON.stringify(setup.data.cfg);
    let saved;
    setup.request = (cmd, revision, cfg) => { if (cmd === "save") saved = cfg; };
    setup.draw();
    const beforeWizard=structuredClone(setup.data.cfg);
    // Candidate filters are opt-in presentation only, not control or configuration.
    Object.assign(setup.h.states,{
      "switch.projector":{attributes:{friendly_name:"Proyector P01"}},
      "switch.car_hazard":{attributes:{friendly_name:"Luces de emergencia"}},
      "switch.diagnostic":{attributes:{friendly_name:"LED de diagnóstico"}},
      "switch.unknown":{attributes:{friendly_name:"Relé 2"}},
      "light.printer":{attributes:{friendly_name:"Luz impresora"}},
      "switch.glm_control":{attributes:{friendly_name:"GLM Control"}},
      "switch.p01":{attributes:{friendly_name:"Jardín P01"}},
    });
    setup.h.entities={"switch.car_hazard":{platform:"toyota"},"switch.diagnostic":{entity_category:"diagnostic"},
      "switch.glm_control":{platform:"global_lighting_manager"},"switch.p01":{platform:"shelly",device_id:"p01"}};
    setup.h.devices={p01:{manufacturer:"Shelly",area_id:"garden"}};
    setup.h.areas={garden:{name:"Jardín"}};
    setup.draw();
    const candidates=scope=>Object.keys(setup.candidateOptions(setup.data.cfg,scope));
    assert(candidates("recommended").includes("switch.projector"));
    assert(candidates("recommended").includes("switch.p01"));
    for(const k of ["switch.car_hazard","switch.diagnostic","switch.unknown","light.printer"]) {
      assert(!candidates("recommended").includes(k));
      assert(candidates("all").includes(k));
    }
    assert(!candidates("all").includes("switch.glm_control"));
    const picker=setup.root.querySelector(".add-light .candidate-picker");
    const scopeField=picker.querySelector('[data-field=candidate-scope]'),candidateField=picker.querySelector('[data-field=v]');
    const has=(select,id)=>[...select.options].some(o=>o.value===id);
    assert(!has(candidateField,"switch.unknown"));
    scopeField.value="switches";scopeField.oninput();
    assert(has(candidateField,"switch.unknown"));
    assert(has(candidateField,"switch.diagnostic"));
    candidateField.value="switch.unknown";candidateField.oninput();
    scopeField.value="recommended";scopeField.oninput();
    assert.equal(candidateField.value,"");
    const discovered=setup.root.querySelector(".discovery"),discoveryScope=discovered.querySelector('[data-field=scope]');
    assert.doesNotMatch(discovered.textContent,/switch.car_hazard/);
    discoveryScope.value="all";discoveryScope.oninput();
    assert.match(discovered.textContent,/switch.car_hazard/);
    assert.match(discovered.textContent,/light.printer/);
    discoveryScope.value="recommended";discoveryScope.oninput();
    assert.doesNotMatch(discovered.textContent,/switch.car_hazard/);
    setup.setupLight(setup.data.cfg);
    const filterWizard=setup.root.querySelector("dialog");
    const wizardScope=filterWizard.querySelector('[data-field=candidate-scope]'),wizardChoice=filterWizard.querySelector('[data-field=id]');
    assert(!has(wizardChoice,"switch.unknown"));
    wizardScope.value="all";wizardScope.oninput();
    assert(has(wizardChoice,"switch.unknown"));
    assert.deepEqual(setup.data.cfg,beforeWizard);
    filterWizard.remove();
    for(const k of ["switch.projector","switch.car_hazard","switch.diagnostic","switch.unknown","light.printer","switch.glm_control","switch.p01"])delete setup.h.states[k];
    delete setup.h.entities;delete setup.h.devices;delete setup.h.areas;
    setup.draw();
    const discovery=()=>setup.root.querySelector(".discovery");
    const db=label=>[...discovery().querySelectorAll("button")].find(b=>b.textContent===label);
    db("Ignorar").click();
    assert.deepEqual(Array.from(setup.data.cfg.discovery.ignored),["light.new"]);
    const stateFilter=discovery().querySelector('[data-field=status]');
    stateFilter.value="ignored";stateFilter.oninput();
    db("Recuperar").click();
    stateFilter.value="pending";stateFilter.oninput();
    const check=discovery().querySelector('input[type=checkbox]');
    check.checked=true;check.oninput();
    db("Revisar adopción").click();
    assert.equal(setup.data.cfg.lights["light.new"].live,false);
    assert.equal(setup.data.cfg.lights["light.new"].profile,"");
    assert.equal(saved,undefined);
    setup.data.cfg=structuredClone(beforeWizard);setup.redraw();
    setup.page="effects";setup.draw();
    const condition=setup.root.querySelector(".application-conditions");
    const nightField=condition.querySelector('[data-field=on]');nightField.checked=true;nightField.oninput();
    assert.equal(setup.data.cfg.effects.arrival.application.elevation,-6);
    assert.equal(setup.data.cfg.effects.arrival.application.all,true);
    const allField=condition.querySelector('[data-field=all]');allField.checked=false;allField.oninput();
    const selectedField=condition.querySelector('[data-field=selected]');selectedField.checked=true;selectedField.oninput();
    assert.deepEqual(Array.from(setup.data.cfg.effects.arrival.application.lights),["light.demo"]);
    setup.data.state.sessions={arrival:{start:0,end:0,skip:[]}};
    setup.data.status["light.demo"].candidates=[{id:"arrival",reason:"waiting_night"}];
    setup.savedConfig=JSON.stringify(setup.data.cfg);setup.updateDraft();
    setup.page="summary";setup.draw();
    assert.match(setup.root.textContent,/Esperando a que anochezca/);
    delete setup.data.state.sessions;delete setup.data.status["light.demo"].candidates;
    setup.data.cfg=structuredClone(beforeWizard);setup.savedConfig=JSON.stringify(beforeWizard);setup.updateDraft();
    setup.page="lights";setup.draw();
    setup.setupLight(setup.data.cfg);
    const wizard=setup.root.querySelector("dialog");
    wizard.close=()=>wizard.remove();
    const clickWizard=label=>[...wizard.querySelectorAll("button")].find(b=>b.textContent===label).click();
    for(let i=0;i<3;i++)clickWizard("Siguiente");
    assert.deepEqual(setup.data.cfg,beforeWizard);
    clickWizard("Añadir al borrador");
    assert.equal(setup.data.cfg.lights["light.new"].live,false);
    assert.equal(setup.data.cfg.profiles[setup.data.cfg.lights["light.new"].profile].rules.length,2);
    assert.equal(setup.levelLabel(["light.new"],100),"Encendida");
    assert.equal(setup.levelLabel(["light.new"],0),"Apagada");
    const pid=setup.data.cfg.lights["light.new"].profile;
    const profile=setup.data.cfg.profiles[pid];
    setup.guidedScene(setup.data.cfg,pid,profile);
    const scene=setup.root.querySelector("dialog");
    scene.close=()=>scene.remove();
    const sceneName=scene.querySelector('[data-field=name]');
    sceneName.value="Test";sceneName.oninput();
    const day=scene.querySelector('[data-field=day]');day.value="next";day.oninput();
    for(const label of ["Revisar","Añadir al borrador"])
      [...scene.querySelectorAll("button")].find(b=>b.textContent===label).click();
    assert.equal(profile.rules.at(-1).name,"Test");
    setup.support();
    const publicHelp=setup.root.querySelector("dialog");
    assert(!publicHelp.querySelector("pre"));publicHelp.remove();
    setup.h.user={is_admin:true};
    setup.support();
    const help=setup.root.querySelector("dialog");
    const report=JSON.parse(help.querySelector("pre").textContent);
    assert(!JSON.stringify(report).includes("light.demo"));
    const oldStatus=setup.data.status;
    setup.data.status={"light.secret":{actual:null,phase:"failed",gate:"blocked",checks:{reasons:["blocked","private-token-192.168.1.1"]},error:{message:"secret-token"}}};
    const safe=setup.supportReport();
    assert.equal(safe.schema,1);
    assert.equal(safe.reasons.blocked,1);
    assert.equal(safe.phases.failed,1);
    assert.equal(safe.unavailable,1);
    assert.doesNotMatch(JSON.stringify(safe),/secret|192\.168|private-token/);
    setup.data.status=oldStatus;
    help.remove();
    setup.data.cfg=structuredClone(beforeWizard);
    const draft=setup.data.cfg;
    draft.groups={a:{members:["light.demo"],name:"A"}};
    draft.effects.arrival.application={kind:"night",elevation:-6,all:false,lights:["light.demo"],zones:[],groups:[]};
    const draftBeforeReview=JSON.stringify(draft);
    setup.reviewTransfer(draft,"light.demo","light.new",false);
    const transferReview=setup.root.querySelector("dialog");
    transferReview.close=()=>transferReview.remove();
    assert.equal(JSON.stringify(draft),draftBeforeReview);
    assert.match(transferReview.textContent,/Destino binario/);
    [...transferReview.querySelectorAll("button")].find(b=>b.textContent==="Añadir al borrador").click();
    assert.deepEqual(Array.from(draft.effects.arrival.application.lights),["light.new"]);
    assert.equal(draft.lights["light.new"].live,false);
    assert.equal(draft.groups.a.members[0],"light.new");
    assert(!draft.lights["light.demo"]);
    setup.data.cfg=beforeWizard;setup.redraw();
    const start = performance.now();
    const choice = setup.root.querySelector(".add-light [data-field=v]");
    assert.match(setup.root.querySelector("style").textContent,/select option:checked/);
    choice.value = "light.new";
    choice.oninput();
    setup.root.querySelector(".add-light button").click();
    const permission=setup.root.querySelector(".fold[open] [data-field=live]");
    assert(!permission.disabled);
    const exclude=setup.root.querySelector(".fold[open] [data-field=exclude_global]");
    exclude.checked=true;
    exclude.oninput();
    assert.equal(setup.actionLevel(setup.data.cfg,{all:true,level:25},"light.new"),-1);
    assert.equal(setup.actionLevel(setup.data.cfg,{all:false,targets:{"light.new":100}},"light.new"),100);
    const profileSelect = setup.root.querySelector(".fold[open] select");
    profileSelect.value = "demo";
    profileSelect.oninput();
    const save = [...setup.root.querySelectorAll("footer button")].find(b => b.textContent === "Guardar");
    win.confirm=()=>false;
    save.click();
    assert(!saved);
    assert.match(setup.root.querySelector("dialog").textContent,/Todos los cambios .1./);
    assert.match(setup.root.querySelector("dialog").textContent,/Nueva luz · Patio · Binaria/);
    [...setup.root.querySelectorAll("dialog button")].find(b=>b.textContent==="Confirmar guardado").click();
    assert.equal(saved.lights["light.new"].profile, "demo");
    assert.equal(saved.lights["light.new"].live, false);
    console.log("Simulated add and save", width, performance.now() - start, "ms");
    win.confirm=()=>true;
    saved=null;
    permission.checked=true;
    permission.oninput();
    setup.h.callWS=async msg=>{
      assert.equal(msg.op,"review");
      return {grants:{"light.new":{actual:0,target:100,send:true,actions:[]}}};
    };
    save.click();
    await wait();
    let review=setup.root.querySelector("dialog");
    assert.match(review.textContent,/Se enviará una orden/);
    assert(review.querySelector("button.active").disabled);
    review.close=()=>review.onclose();
    review.querySelector("button").click();
    await wait();
    assert(!saved);
    review.remove();
    save.click();
    await wait();
    review=setup.root.querySelector("dialog");
    review.querySelector("input").checked=true;
    review.querySelector("input").onchange();
    assert(!review.querySelector("button.active").disabled);
    review.querySelector("button.active").click();
    assert(saved.lights["light.new"].live);
    saved=null;
    setup.data.cfg.lights["light.new"].guard = "bad";
    save.click();
    assert.equal(saved, null);
    assert.match(setup.root.querySelector("output").textContent, /light.new/);
  }
  const energy=win.document.createElement("glm-panel");
  energy.data=structuredClone(sample);
  energy.savedConfig=JSON.stringify(energy.data.cfg);
  energy.page="energy";
  energy.h={language:"es",states:{},callWS:async()=>({current:{all:{estimated:.002,estimatedTime:60,hours:.01,possible:60,unknown:0,partial:true}},
    previous:{},trend:{},live:{},events:[],watts:12,start:"2026-01-01",prior:"2025-12-31"})};
  energy.draw();
  await wait();
  assert.match(energy.root.textContent,/12 W.*0,002.*Parcial/);
  const enable=energy.root.querySelector("input[data-field=energy]");
  enable.checked=true;enable.oninput();
  assert(energy.data.cfg.energy&&energy.dirty);
  const beforeImpact={lights:{"light.a":{live:true,enabled:true,profile:"p"}},
    profiles:{p:{rules:[{level:10,overrides:{"light.b":40}}]}}};
  const afterImpact=structuredClone(beforeImpact);
  afterImpact.profiles.p.rules[0].overrides["light.b"]=70;
  assert.deepEqual(energy.lightImpact(beforeImpact,"light.a"),energy.lightImpact(afterImpact,"light.a"));
  afterImpact.profiles.p.rules[0].overrides["light.a"]=80;
  assert.notDeepEqual(energy.lightImpact(beforeImpact,"light.a"),energy.lightImpact(afterImpact,"light.a"));
  energy.h.callWS=async()=>({enabled:false,watts:null,current:{},previous:{},trend:{},live:{},events:[]});
  await energy.readEnergy();
  assert.match(energy.root.textContent,/Registro desactivado/);
  const previousStates = monitor.h.states;
  for (const width of [360, 1280]) {
    monitor.style.width = width + "px";
    for (const basic of [true, false]) {
      monitor.h.states = {...previousStates, "light.demo": {attributes: {
        supported_color_modes: [basic ? "onoff" : "brightness"],
        supported_features: basic ? 0 : 32,
      }}};
      monitor.draw();
      const labels = [...monitor.root.querySelectorAll("label")].map(l => l.textContent);
      assert.equal(labels.includes("Manual %"), !basic);
      assert.equal(labels.includes("Transición (s)"), !basic);
    }
  }
  monitor.h.states = previousStates;
  monitor.draw();
  const grace = [...monitor.root.querySelectorAll("label")]
    .find(l => l.textContent === "Tolerancia de avisos (s)").querySelector("input");
  grace.value = "3";
  grace.oninput();
  assert.equal(sample.cfg.delivery.grace, 3);
  grace.value = "0";
  grace.oninput();
  const retries = [...monitor.root.querySelectorAll("label")]
    .find((l) => l.textContent === "Reintentos")
    .querySelector("input");
  retries.value = "0";
  retries.oninput();
  assert.equal(sample.cfg.delivery.retries, 0);
  assert(monitor.dirty);
  retries.value = "3";
  retries.oninput();
  assert(!monitor.dirty);
  const aliasButton = text => [...monitor.root.querySelectorAll("button")]
    .find(b => b.textContent === text);
  assert(!aliasButton("＋ Estado externo"));
  const preview=structuredClone(sample.cfg);
  preview.inputs=[{id:"bad",kind:"event",command:"start",effect:"missing"}];
  assert(monitor.configWarnings(preview).some(x=>x.includes("desactivada")));
  const beforeDetection = calls.length;
  const pushGesture = (state,event_type) => {
    monitor.hass={...monitor.h,states:{...previousStates,"event.key":{state,attributes:{event_type}}}};
  };
  pushGesture("t1","single_push");
  aliasButton("Detectar entrada").click();
  pushGesture("down","btn_down");
  pushGesture("up","btn_up");
  pushGesture("t2","double_push");
  assert(monitor.root.querySelector("dialog strong").textContent.includes("Pulsación doble"));
  assert(monitor.isLamp("switch.projector"));
  assert.deepEqual([...monitor.lampModes("switch.projector")],["onoff"]);
  assert(!sample.cfg.inputs);
  aliasButton("Usar este gesto").click();
  assert.equal(sample.cfg.inputs[0].gesture,"double_push");
  assert(!monitor.captureInput);
  aliasButton("Detectar aquí").click();
  pushGesture("t3","double_push");
  aliasButton("Usar · event.key · double_push").click();
  assert.equal(monitor.root.querySelectorAll("[data-conflict]").length,2);
  assert.equal(calls.length,beforeDetection);
  aliasButton("Eliminar asociación").click();
  aliasButton("Estabilizar luminosidad").click();
  assert.equal(sample.cfg.inputs[0].clear_lux,40);
  aliasButton("Usar umbral único").click();
  assert.equal(sample.cfg.inputs[0].clear_lux,undefined);
  aliasButton("Eliminar asociación").click();
  monitor.h.states=previousStates;
  aliasButton("＋ Asociación").click();
  assert.equal(sample.cfg.inputs[0].command, "toggle");
  aliasButton("Eliminar asociación").click();
  assert(!sample.cfg.inputs);
  const light = sample.cfg.lights["light.demo"];
  light.guard = "sensor.shared";
  light.required = "HA";
  monitor.draw();
  assert.match(monitor.root.textContent, /Luces vinculadas/);
  aliasButton("＋ Estado externo").click();
  for (const [label, value] of [["Estado externo", "Backup"], ["Nombre visible", "Exterior"]]) {
    const field = [...monitor.root.querySelectorAll("label")]
      .find(l => l.textContent === label).querySelector("input");
    field.value = value;
    field.oninput();
  }
  assert.equal(sample.cfg.external_states[0].alias, "Exterior");
  assert(monitor.validAlias(sample.cfg.external_states[0], sample.cfg.external_states));
  assert(!monitor.validAlias({ ...sample.cfg.external_states[0], value:"HA" }, []));
  assert.equal(light.required, "HA");
  aliasButton("Quitar alias").click();
  assert(!sample.cfg.external_states);
  // Simulate the saved guard configuration before opening the live overview.
  monitor.savedConfig = JSON.stringify(sample.cfg);
  monitor.updateDraft();
  monitor.page = "summary";
  sample.health.availability = { authorities: [
    { lights:["light.demo"], kind:"external", alias:"Exterior" },
  ] };
  monitor.draw();
  assert.match(monitor.root.textContent, /Control externo · Exterior/);
  assert(monitor.root.querySelector(".grid .controls button").disabled);
  sample.health.availability.authorities = [];
  sample.status["light.demo"].gate = "ready";
  monitor.draw();
  assert(!monitor.root.querySelector(".grid .controls button").disabled);
  app.h.states["binary_sensor.test"] = {
    attributes: { friendly_name: "Sótano exterior" },
    state: "off",
  };
  app.h.callWS = async (msg) => {
    assert.equal(msg.op, "preview");
    return [false, false];
  };
  app.page = "effects";
  app.data.cfg.effects.arrival.conditions = {
    op: "and",
    items: [
      { entity: "binary_sensor.test", op: "eq", value: "on", seconds: 0 },
    ],
  };
  app.draw();
  const panel = [...root.querySelectorAll("details.effect")].find(
    (el) => el.effect === app.data.cfg.effects.arrival,
  );
  panel.open = true;
  win.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  win.HTMLDialogElement.prototype.close = function () {
    this.onclose();
  };
  panel.querySelector("button[aria-label='Buscar entidad']").click();
  const search = root.querySelector("dialog input");
  search.value = "sotano";
  search.oninput();
  root.querySelector("dialog div button").click();
  assert.equal(panel.effect.trigger, "binary_sensor.test");
  await app.preview();
  assert.match(
    panel.querySelector(".evaluation").textContent,
    /Cuando Sótano exterior/,
  );
  assert.match(panel.querySelector(".evaluation").textContent, /No se cumple/);
  assert.equal(app.dirty, true);
  {
    // Hidden actions stay operable without editing the saved visibility flag.
    const sandbox = win.document.createElement("glm-panel");
    const demo = structuredClone(data);
    const template = demo.cfg.effects.arrival;
    demo.cfg.effects = {
      hidden: {
        ...template,
        name: "Dinner",
        kind: "ambient",
        duration: 0,
        quick_visible: false,
      },
      sensor: {
        ...template,
        name: "Sensor",
        kind: "event",
        trigger: "binary_sensor.demo",
      },
      disabled: { ...template, name: "Disabled", enabled: false },
    };
    demo.state.sessions = {};
    const calls6 = [];
    sandbox.hass = {
      ...app.h,
      callWS: async (msg) => {
        if (msg.op === "session") {
          calls6.push([msg.key, msg.value]);
          if (msg.value) demo.state.sessions[msg.key] = { start: now, end: 0 };
          else delete demo.state.sessions[msg.key];
        }
        return structuredClone(demo);
      },
    };
    win.document.body.append(sandbox);
    await wait();
    const view = sandbox.root;
    const press = (selector, text) =>
      [...view.querySelectorAll(selector)]
        .find((b) => b.textContent.includes(text))
        .click();
    assert.equal(view.querySelectorAll(".overview button").length, 1);
    press("button", "Todas las acciones");
    assert.equal(view.querySelectorAll(".overview button").length, 2);
    press(".overview button", "Dinner");
    await wait();
    press("button", "Solo rápidas");
    assert.match(
      view.querySelector(".hidden-active").textContent,
      /DinnerCancelar/,
    );
    press(".hidden-active button", "Dinner");
    await wait();
    assert(!view.querySelector(".hidden-active"));
    demo.state.sessions.hidden = { start: now, end: now + 120 };
    await sandbox.request();
    assert(view.querySelector(".hidden-active time"));
    press("button", "Editar");
    const control = (id) => view.querySelector('[data-effect="' + id + '"]');
    const hiddenButton = control("hidden");
    assert.equal(hiddenButton.closest("details").open, false);
    assert(!hiddenButton.closest("summary").querySelector("ha-icon").hidden);
    assert.equal(control("sensor").textContent, "Probar 30 s");
    assert.equal(control("disabled").disabled, true);
    hiddenButton.click();
    await wait();
    assert.equal(hiddenButton.closest("details").open, false);
    assert.equal(hiddenButton.textContent, "Activar");
    hiddenButton.click();
    await wait();
    assert.equal(hiddenButton.textContent, "Cancelar");
    assert.deepEqual(calls6, [
      ["hidden", true],
      ["hidden", false],
      ["hidden", false],
      ["hidden", true],
    ]);
    sandbox.data.cfg.effects.hidden.name = "Draft";
    sandbox.updateDraft();
    assert(hiddenButton.disabled);
    sandbox.remove();
  }
  win.customElements.define("ha-icon-picker", class extends win.HTMLElement {});
  const host = win.document.createElement("div");
  const item = {};
  const heading = win.document.createElement("strong");
  heading.textContent = "Dinner";
  app.appearance(host, item, heading);
  assert.equal(heading.querySelector("ha-icon"), null);
  host
    .querySelector("ha-icon-picker")
    .dispatchEvent(
      new win.CustomEvent("value-changed", { detail: { value: "mdi:home" } }),
    );
  assert.equal(item.icon, "mdi:home");
  const color = host.querySelector("input[type=color]");
  const hex = host.querySelector('[aria-label="HEX"]');
  assert.equal(hex.value, "#03A9F4");
  hex.value = "#123ABC";
  hex.onchange();
  const format = host.querySelector("select");
  for (const name of ["RGB", "HSL", "HEX"]) {
    format.value = name;
    format.onchange();
    assert.equal(item.icon_color, "#123abc");
  }
  color.value = "#abc123";
  color.oninput();
  assert.equal(item.icon_color, color.value);
  assert.equal(heading.firstChild.getAttribute("icon"), "mdi:home");
  assert.equal(heading.firstChild.style.color, "rgb(171, 193, 35)");
  assert.equal(heading.textContent, "Dinner");
  for (const dark of [true, false]) {
    app.h.themes = { darkMode: dark };
    app.sceneLine(host, item.icon, item.icon_color, "Scene");
    assert.equal(host.lastChild.style.color, "");
    assert.equal(host.lastChild.firstChild.style.color, "rgb(171, 193, 35)");
  }
  host.querySelector("button").click();
  assert.equal(item.icon_color, undefined);
  assert.equal(heading.firstChild.style.color, "");
  host
    .querySelector("ha-icon-picker")
    .dispatchEvent(
      new win.CustomEvent("value-changed", { detail: { value: "" } }),
    );
  assert.equal(heading.querySelector("ha-icon"), null);
  win.eval(
    fs.readFileSync(
      "custom_components/global_lighting_manager/glm-actions.js",
      "utf8",
    ),
  );
  const card = win.document.createElement("glm-actions");
  card.setConfig({ entry_id: "one" });
  win.document.body.append(card);
  const action = (entry_id, action_name, display_order) => ({
    state: "off",
    attributes: {
      entry_id,
      action_name,
      display_order,
      quick_visible: true,
      glm_action: true,
    },
  });
  const states = {
    "switch.a": action("one", "A", 2),
    "switch.b": action("two", "B", 0),
  };
  const cardCalls = [];
  const update = () => {
    card.hass = {
      states,
      language: "es",
      callService: (...args) => cardCalls.push(args),
    };
  };
  const names = () =>
    [...card.shadowRoot.querySelectorAll("strong")].map((el) => el.textContent);
  update();
  assert.deepEqual(names(), ["A"]);
  states["switch.c"] = action("one", "C", 1);
  update();
  assert.deepEqual(names(), ["C", "A"]);
  Object.assign(states["switch.a"].attributes, {
    action_name: "Home",
    display_order: 0,
    end: 4600,
  });
  states["switch.a"].state = "on";
  win.Date.now = () => 1000000;
  update();
  assert.deepEqual(names(), ["Home", "C"]);
  assert.match(card.shadowRoot.textContent, /01:00:00/);
  win.Date.now = () => 1001000;
  card.tick();
  assert.match(card.shadowRoot.textContent, /59:59/);
  card.shadowRoot.querySelector("button").click();
  assert.equal(cardCalls[0][1], "turn_off");
  assert.equal(cardCalls[0][2].entity_id, "switch.a");
  states["switch.a"].attributes.quick_visible = false;
  update();
  assert.deepEqual(names(), ["C"]);
  delete states["switch.c"];
  update();
  assert.deepEqual(names(), []);
  card.setConfig({ entry_id: "two" });
  assert.deepEqual(names(), ["B"]);
  {
    const Card = card.constructor;
    const editor = Card.getConfigElement();
    win.document.body.append(editor);
    const config = {
      type: "custom:glm-actions",
      entry_id: "one",
      grid_options: { columns: "full" },
    };
    states["switch.a"].attributes.glm_entry_name = "Patio";
    states["switch.b"].attributes.glm_entry_name = "Patio";
    editor.setConfig(config);
    editor.hass = { states, language: "es" };
    assert.equal(Card.getStubConfig({ states })?.entry_id, undefined);
    assert.equal(
      Card.getStubConfig({ states: { "switch.a": states["switch.a"] } })
        .entry_id,
      "one",
    );
    const ui = editor.shadowRoot;
    const select = ui.querySelector("select");
    assert.notEqual(select.options[1].text, select.options[2].text);
    let emitted;
    editor.addEventListener("config-changed", (event) => {
      emitted = event.detail.config;
      card.setConfig(emitted);
    });
    select.value = "two";
    select.onchange();
    assert.equal(emitted.entry_id, "two");
    assert.equal(config.entry_id, "one");
    for (const [key, value] of Object.entries({
      columns: 3,
      button_height: 130,
      icon_size: 44,
      name_size: 20,
      status_size: 15,
    })) {
      const input = ui.querySelector('[name="' + key + '"]');
      input.value = value;
      input.oninput();
      assert.equal(emitted[key], value);
    }
    ui.querySelector('input[type="checkbox"]').click();
    assert.equal(emitted.active_background, true);
    assert.match(card.shadowRoot.textContent, /color-mix/);
    const other = win.document.createElement("glm-actions");
    other.setConfig({ entry_id: "two" });
    other.hass = { states };
    assert.match(
      other.shadowRoot.querySelector("div").style.gridTemplateColumns,
      /repeat\(2,/,
    );
    assert.match(
      card.shadowRoot.querySelector("div").style.gridTemplateColumns,
      /repeat\(3,/,
    );
    const verifyIcon = () => {
      const icon = card.shadowRoot.querySelector("ha-icon");
      assert.equal(icon.style.getPropertyValue("--mdc-icon-size"), "44px");
      assert.equal(icon.parentElement.style.width, "44px");
      assert.equal(icon.parentElement.style.overflow, "hidden");
    };
    verifyIcon();
    // hui-card sets layout and preview after setConfig, then updates hass.
    for (const layout of ["grid", "sections", undefined]) {
      card.layout = layout;
      card.preview = true;
      states["switch.b"].state = "on";
      update();
      verifyIcon();
      assert.match(
        card.shadowRoot.querySelector("style").textContent,
        /min-height:130px/,
      );
      assert.match(
        card.shadowRoot.querySelector("div").style.gridTemplateColumns,
        /repeat\(3,/,
      );
      assert.equal(
        card.shadowRoot.querySelector("button").getAttribute("aria-pressed"),
        "true",
      );
      card.setConfig(emitted);
      assert.equal(card.layout, layout);
      card.preview = false;
      card.remove();
      win.document.body.append(card);
      states["switch.b"].state = "off";
      update();
      verifyIcon();
      assert.equal(
        card.shadowRoot.querySelector("button").getAttribute("aria-pressed"),
        "false",
      );
    }
    card.shadowRoot.querySelector("style").remove();
    verifyIcon();
    card.remove();
    win.document.body.append(card);
    verifyIcon();
    assert(card.shadowRoot.querySelector("style"));
    assert.throws(
      () => other.setConfig({ entry_id: "two", columns: 0 }),
      /columns/,
    );
    ui.querySelector("button").click();
    assert.equal(emitted.columns, undefined);
    assert.equal(emitted.grid_options.columns, "full");
    assert.equal(emitted.entry_id, "two");
    assert.match(
      card.shadowRoot.querySelector("div").style.gridTemplateColumns,
      /repeat\(2,/,
    );
    editor.remove();
  }
  card.remove();
  // #8: shared sensor, independent cards and GLM service calls.
  {
    const calls = [];
    const decision = {
      phase: "transition",
      checks: { ready: true, permitted: true, reasons: [] },
      gate: "ready",
      actual: 0,
      level: 25,
      source: "profile",
      scene: "Día",
      upcoming: [1800000000, "Noche"],
      next_level: 5,
    };
    const attrs = {
      entry_id: "garden",
      glm_entry_name: "Jardín",
      mode: "control",
      healthy: true,
      ready: true,
      zones: { pool: "Piscina" },
      groups: { one: "Uno" },
      collections: {
        zones: { pool: ["light.a"] },
        groups: { one: ["light.b"] },
      },
      light_details: { "light.a": { profile: "Diario", manual: 65 } },
      decisions: {
        "light.a": decision,
        "light.b": { ...decision, actual: 40, upcoming: [1799999999, "Tarde"] },
      },
      active_actions: {
        movie: {
          name: "Cine",
          members: ["light.a"],
          end: Date.now() / 1000 + 120,
        },
      },
    };
    const h = {
      user: { is_admin: true },
      language: "es",
      config: { time_zone: "Europe/Madrid" },
      states: {
        "sensor.garden": { state: "1", attributes: attrs },
        "light.a": { attributes: { friendly_name: "Farol A", power_w: 4 } },
      },
      callService: async (...args) => calls.push(args),
    };
    function mount(kind, opts = {}) {
      const el = win.document.createElement("glm-" + kind);
      el.setConfig({ entry_id: "garden", zone: "pool", ...opts });
      el.layout = "grid";
      el.hass = h;
      win.document.body.append(el);
      return el;
    }
    h.states["sensor.glm_meter"]={state:"0.5",attributes:{glm_energy_entry:"garden",
      summary:{watts:12,alerts:1,today:{valid:30,measured:0.5,estimated:0,measuredTime:30,partial:true}}}};
    const meterCard=mount("energy");
    assert.match(meterCard.shadowRoot.textContent,/12 W.*0,5 kWh.*Parcial.*Alertas · 1/);
    meterCard.remove();
    const summary = mount("summary"),
      next = mount("next-change"),
      diag = mount("diagnostics", { hide_ok: true }),
      lights = mount("lights");
    const content = (el) => el.shadowRoot.querySelector("ha-card").textContent;
    assert.match(content(summary), /0\/1.*Cine.*Noche/);
    assert.ok(summary.shadowRoot.querySelector("time").textContent);
    assert.match(content(next), /Diario.*Noche.*5\s%/);
    assert.doesNotMatch(content(next), /Tarde/);
    assert.match(
      content(mount("next-change", { zone: "", group: "one" })),
      /Tarde/,
    );
    assert.match(content(lights), /Farol A.*4 W/);
    assert.equal(diag.style.display, "none");
    for (const n of [0, 1, 2]) {
      lights.shadowRoot.querySelectorAll("button")[n].click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    assert.equal(calls.length, 3);
    assert.equal(calls[0][0], "global_lighting_manager");
    assert.equal(calls[0][1], "set_light");
    assert.equal(calls[0][2].brightness, 65);
    assert.equal(calls[1][2].brightness, 0);
    assert.ok(!("brightness" in calls[2][2]));
    assert.equal(calls[2][2].light, "light.a");
    const group = {entity:"sensor.owner", required:"HA", value:"unknown",
      lights:["light.a", "light.b"], kind:"unknown", pending:true};
    attrs.availability = { authorities:[group], pending:[] };
    decision.gate = "blocked";
    diag.hass = h;
    assert.equal(diag.style.display, "none");
    group.pending = false;
    diag.hass = h;
    assert.match(content(diag), /Autoridad no disponible · 1 luz/);
    assert.doesNotMatch(content(diag), /sensor.owner|Farol A/);
    group.kind = "blocked";
    diag.hass = h;
    assert.match(content(diag), /Control bloqueado/);
    assert.doesNotMatch(content(diag), /Sin incidencias|Control externo/);
    group.kind = "external";
    diag.hass = h;
    assert.match(content(diag), /Control bloqueado/); // Legacy data lacks a confirmed alias.
    group.alias = "Controlador exterior de la zona de acceso";
    group.value = "Backup";
    diag.hass = h;
    assert.match(content(diag), /Control externo · Controlador exterior.*1 luz.*Sin incidencias · Control externo activo/);
    summary.hass = h;
    assert.ok(summary.shadowRoot.querySelector(".mode.limited"));
    assert.doesNotMatch(content(summary), /sensor.owner|≠/);
    group.lights = ["light.a"];
    attrs.light_details["light.b"] = { manual: 50 };
    for (const view of ["list", "grid", "compact","ultra"]) {
      const both = mount("lights", { zone: "", view });
      const sections = both.shadowRoot.querySelectorAll("section");
      assert.equal(sections.length, 2);
      assert.equal(sections[0].querySelectorAll(".origin ha-icon").length, 1);
      assert.equal((sections[0].textContent.match(/Control externo/g) || []).length, 1);
      assert.ok(sections[0].querySelector("button").disabled);
      assert.ok(!sections[1].querySelector("button").disabled);
      assert.match(sections[1].textContent, /Automático/);
    }
    const mixed = mount("summary", { zone: "" });
    assert.match(content(mixed), /Control efectivo · 1\/2/);
    assert.match(content(summary), /Control efectivo · 0\/1/);
    const cards = ["list", "grid", "compact", "ultra"].map(view => mount("lights", {zone:"", view}));
    group.kind = "unknown";
    group.pending = true;
    for (const card of cards) {
      card.hass = h;
      assert.match(content(card), /Autoridad no disponible/);
      assert.ok(card.shadowRoot.querySelector("button").disabled);
    }
    attrs.availability.authorities = [];
    decision.gate = "ready";
    mixed.hass = h;
    assert.match(content(mixed), /Control efectivo · 2\/2/);
    assert.doesNotMatch(content(mixed), /Control externo/);
    for (const card of cards) {
      card.hass = h;
      assert.doesNotMatch(content(card), /Autoridad no disponible/);
      assert(!card.shadowRoot.querySelector("button").disabled);
    }
    attrs.availability.authorities = [group];
    group.kind = "external";
    group.pending = false;
    decision.gate = "blocked";
    const compare=(view)=>mount("lights",{zone:"",view}).shadowRoot.querySelector("section").textContent;
    assert.equal(compare("ultra"),compare("compact"));
    for(const n of [3,16]){
      const dense=win.document.createElement("glm-lights");
      dense.setConfig({entry_id:"garden",view:"ultra",controls:false});
      dense.hass={...h,states:{"sensor.garden":{state:"1",attributes:{...attrs,decisions:Object.fromEntries(Array.from({length:n},(_,i)=>["light.test"+i,decision]))}}}};
      assert.equal(dense.shadowRoot.querySelectorAll(".ultra section").length,n);
    }
    h.callWS=async msg=>{
      assert.equal(msg.hours,48);
      const slot={at:100,start:100,end:200,level:0,scene:"Dawn",profile:"Garden",lights:["light.a"]};
      return {zone:"Europe/Madrid",rows:[slot,{...slot,lights:["light.b"],level:5},{...slot,profile:"Other", lights:["light.c"]}]};
    };
    const timeline=mount("timeline",{hours:48});
    await wait();
    assert.match(content(timeline),/Dawn · 0 %/);
    assert.equal(timeline.shadowRoot.querySelectorAll("section").length,2);
    assert.match(content(timeline),/Farol A 0 % .*light.b 5 %/);
    timeline.remove();
    decision.actual = null;
    diag.hass = h;
    assert.doesNotMatch(content(diag), /Sin incidencias/);
    lights.hass = h;
    assert.match(content(lights), /Luz no disponible/);
    decision.actual = 0;
    delete attrs.availability;
    decision.gate = "ready";
    decision.source = "movie";
    lights.hass = h;
    assert.match(content(lights), /Cine/);
    assert.doesNotMatch(content(lights), /Automático|externo/);
    decision.source = "manual";
    lights.hass = h;
    assert.match(content(lights), /Manual/);
    decision.source = "profile";
    decision.phase = "failed";
    diag.hass = h;
    assert.match(content(diag), /sin confirmar/);
    decision.phase = "confirmed";
    diag.hass = h;
    assert.equal(diag.style.display, "none");
    for (const mode of ["observe", "inhibited"]) {
      attrs.mode = mode;
      lights.hass = h;
      assert.ok(lights.shadowRoot.querySelector("button").disabled);
    }
    attrs.mode = "control";
    h.user.is_admin = false;
    lights.hass = h;
    assert.ok(lights.shadowRoot.querySelector("button").disabled);
    h.user.is_admin = true;
    decision.gate = "blocked";
    lights.hass = h;
    assert.ok(lights.shadowRoot.querySelector("button").disabled);
    const editor = lights.constructor.getConfigElement();
    editor.hass = h;
    editor.setConfig({ entry_id: "garden" });
    let updated;
    editor.addEventListener(
      "config-changed",
      (e) => (updated = e.detail.config),
    );
    const select = editor.shadowRoot.querySelectorAll("select")[1];
    select.value = "pool";
    select.dispatchEvent(new win.Event("change"));
    assert.equal(updated.zone, "pool");
    attrs.collections.zones.pool.push("light.b");
    summary.hass = h;
    assert.match(content(summary), /1\/2/);
    assert.match(content(summary), /4 W · parcial/);
    assert.equal(summary.shadowRoot.querySelectorAll("time").length, 2);
    const grid = mount("lights", {
      view: "grid",
      columns: 3,
      controls: false,
      light_names: { "light.a": "O01" },
      light_icons: { "light.a": "mdi:lamp" },
    });
    grid.layout = "horizontal";
    assert.equal(
      grid.shadowRoot.querySelector(".grid").style.getPropertyValue("--cols"),
      "3",
    );
    assert.equal(
      grid.shadowRoot.querySelector(".dial ha-icon").icon,
      "mdi:lamp",
    );
    assert.equal(
      grid.shadowRoot.querySelector(".dial").style.getPropertyValue("--fill"),
      "0%",
    );
    assert.match(content(grid), /O01/);
    assert.equal(grid.shadowRoot.querySelector("button"), null);
    assert.equal(
      mount("lights", { view: "compact" }).shadowRoot.querySelectorAll(
        ".compact details",
      ).length,
      2,
    );
    assert.ok(lights.shadowRoot.querySelector(".list"));
    h.states["sensor.meter"] = {
      state: "7",
      attributes: { unit_of_measurement: "W" },
    };
    summary.setConfig({
      entry_id: "garden",
      power_entities: { "light.a": "sensor.meter", "light.b": "sensor.meter" },
    });
    assert.match(content(summary), /7 W · parcial/);
    attrs.active_actions.movie.icon = "mdi:movie";
    summary.hass = h;
    assert.ok(
      [...summary.shadowRoot.querySelectorAll("ha-icon")].some(
        (g) => g.icon === "mdi:movie",
      ),
    );

    summary.remove();
  }
  // Context-specific creation, progressive options and isolated draft review.
  {
    const demo=win.document.createElement("glm-panel");
    demo.data=structuredClone(sample);
    const cfg=demo.data.cfg;
    demo.savedConfig=JSON.stringify(cfg);
    demo.h={language:"es",states:{...app.h.states,"event.test":{attributes:{event_types:["single"]}}}};
    const r=demo.root;
    const visit=(page,area)=>{demo.page=page;demo.navArea=area;demo.draw();return [...r.querySelectorAll(".contextual")].map(b=>b.textContent)};
    const click=label=>[...r.querySelectorAll("dialog button,.contextual")].find(b=>b.textContent===label).onclick();
    const edit=(key,value)=>{
      const el=r.querySelector('dialog [data-field="'+key+'"]');
      el.value=value;el.oninput();
    };
    const mode=value=>{const el=r.querySelector(".glm-view select");el.value=value;el.onchange();assert.equal(demo.getAttribute("data-ui-level"),value)};
    assert.deepEqual(visit("collections"),["Crear zona","Crear grupo"]);
    mode("basic");
    const before=JSON.stringify(cfg);
    click("Crear grupo");edit("name","Test");r.querySelector("dialog").close();
    assert.equal(JSON.stringify(cfg),before);
    click("Crear zona");edit("name","Terraza nueva");const member=r.querySelector("dialog fieldset input");member.checked=true;member.onchange();
    click("Revisar");assert.equal(JSON.stringify(cfg),before);click("Añadir al borrador");
    assert.ok(Object.values(cfg.zones).some(z=>z.name==="Terraza nueva"&&z.members.length===1));
    assert.deepEqual(visit("lights","inputs"),["Configurar pulsador o interruptor"]);
    assert.equal(r.querySelector(".page-content").dataset.area,"inputs");
    click("Configurar pulsador o interruptor");edit("entity","event.test");edit("gesture","single");
    click("Revisar");click("Añadir al borrador");
    assert.equal(cfg.inputs.at(-1).gesture,"single");
    assert.deepEqual(visit("profiles"),["Crear perfil","Programar días","Crear escena"]);
    assert.deepEqual(visit("effects"),["Crear acción","Crear evento"]);
    for(const level of ["basic","intermediate","advanced"]){
      mode(level);click("Crear acción");
      assert.equal(!!r.querySelector('dialog [data-field="axis"]'),level!=="basic");
      assert.equal(!!r.querySelector('dialog [data-field="priority"]'),level==="advanced");
      r.querySelector("dialog").close();
    }
    assert.ok(demo.dirty);
    mode("basic");
    // All contextual entry points use the HA frontend locale; English is fallback.
    for (const language of ["en", "fr"]) {
      demo.h={...demo.h,language};
      assert.deepEqual(visit("collections"),["Create zone","Create group"]);
      assert.deepEqual(visit("lights","inputs"),["Set up button or switch"]);
      assert.deepEqual(visit("profiles"),["Create profile","Schedule days","Create scene"]);
      assert.deepEqual(visit("effects"),["Create action","Create event"]);
      click("Create action");
      assert([...r.querySelectorAll("dialog button")].some(b=>b.textContent==="Review"));
      r.querySelector("dialog").close();
    }
    demo.h={...demo.h,language:"es-ES"};
    assert.deepEqual(visit("collections"),["Crear zona","Crear grupo"]);
  }
  // Navigation retains the active page and draft when the view level changes.
  const level = root.querySelector(".glm-view select");
  level.value = "advanced";
  level.onchange();
  assert.equal(app.uiLevel, "advanced");
  assert.equal(app.getAttribute("data-ui-level"), "advanced");
  assert.equal(win.localStorage.getItem("glm-panel-ui-level"), "advanced");
  const restored = win.document.createElement("glm-panel");
  assert.equal(restored.uiLevel, "advanced");
  click("Iluminación");
  assert(root.querySelector(".glm-extra").open);
  const basic = root.querySelector(".glm-view select");
  basic.value = "basic";
  basic.onchange();
  assert(!root.querySelector(".glm-extra").open);
  click("Asignaciones");
  assert.equal(app.page, "matrix");
  assert(root.querySelector(".glm-extra").open);
  click("Control");
  assert.equal(app.page, "effects");
  const inputTab = [...root.querySelectorAll(".glm-subnav button")].find(b => b.textContent === "Pulsadores y entradas");
  assert(inputTab);
  inputTab.click();
  assert.equal(app.page, "lights");
  assert(root.querySelector("#glm-inputs"));
  assert.equal(root.querySelector(".glm-navigation [aria-current=page]").textContent, "Control");
  click("Iluminación");
  assert.equal(root.querySelector(".glm-navigation [aria-current=page]").textContent, "Iluminación");
  assert.equal(root.querySelector(".glm-subnav [aria-current=page]").textContent, "Luces");
  click("Inicio");
  win.close();
  console.log("Panel DOM checks passed");
}
test().catch((err) => {
  win.close();
  console.error(err);
  process.exitCode = 1;
});
