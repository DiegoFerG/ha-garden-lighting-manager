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

// Admin panel. Never interpret labels or imported configuration as HTML.
class GlobalPanel extends HTMLElement {
  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });
    const section = new URLSearchParams(location.search).get("section");
    this.page = [
      "lights",
      "collections",
      "profiles",
      "matrix",
      "log",
      "effects",
      "backup",
      "energy",
    ].includes(section)
      ? section
      : "summary";
    this.drafts = new WeakSet();
    this.busy = false;
    this.dirty = false;
    this.uiLevel = "basic";
    try {
      const level = localStorage.getItem("glm-panel-ui-level");
      if (["basic", "intermediate", "advanced"].includes(level)) this.uiLevel = level;
    } catch { /* Storage may be disabled in an embedded browser. */ }
  }
  set narrow(value) {
    this.toggleAttribute("narrow", Boolean(value));
    const bar = this.root.querySelector("ha-top-app-bar-fixed");
    if (bar) bar.toggleAttribute("narrow", this.narrow);
  }
  get narrow() {
    return this.hasAttribute("narrow");
  }
  set hass(value) {
    this.toggleAttribute(
      "no-menu",
      value.kioskMode === true ||
        value.config?.auth?.external?.config?.hasSidebar === true,
    );
    this.toggleAttribute(
      "hidden-sidebar",
      value.dockedSidebar === "always_hidden",
    );
    // Native controls (date pickers and menus) also follow the HA mode.
    const dark = value.themes?.darkMode;
    const scheme = dark == null ? "" : dark ? "dark" : "light";
    if (this.style.colorScheme !== scheme) this.style.colorScheme = scheme;
    this.captureInput?.(this.h?.states,value.states);
    this.h = value;
    if (!this.data && !this.busy) this.request();
  }
  connectedCallback() {
    // HA can wrap the panel in an auto-height view below a toolbar.
    const measure = () => {
      const offset = Math.max(0, this.getBoundingClientRect().top);
      this.style.setProperty("--glm-offset", offset + "px");
    };
    measure();
    if (window.ResizeObserver) {
      this.layoutObserver = new ResizeObserver(measure);
      this.layoutObserver.observe(this);
      if (this.parentElement) this.layoutObserver.observe(this.parentElement);
    }
    this.clockTimer = setInterval(() => this.tick(), 1000);
    this.timer = setInterval(() => {
      if(this.page==="lights") this.refreshLux();
      if(this.page==="energy" && Date.now()-(this.energyRefresh||0)>30000)this.readEnergy?.();
      if (
        this.h &&
        !this.busy &&
        !this.dirty &&
        ["summary", "log", "effects"].includes(this.page)
      )
        this.request();
    }, 5000);
  }
  disconnectedCallback() {
    this.stopDetection?.();
    this.layoutObserver?.disconnect();
    clearInterval(this.timer);
    clearInterval(this.clockTimer);
  }
  levelLabel(keys,n){
    if(n==null)return "—";
    const labels=new Set(keys.map(k=>this.lampModes(k)?.join()==="onoff"&&[0,100].includes(n)
      ? (n?this.t("Encendida","On"):this.t("Apagada","Off")) : n+" %"));
    return [...labels].join(" / ");
  }
  contextualTools(viewport,cfg,go){
    const t=this.t.bind(this), bar=this.node(viewport,"div",null,"glm-tools");
    viewport.querySelector(".page-content").before(bar);
    const page=this.page==="lights"&&this.navArea==="inputs"?"inputs":this.page;
    const guide=(label,fn)=>this.button(bar,label,fn,"active contextual");
    if(page==="lights"||page==="summary"&&!Object.keys(cfg.lights).length)
      guide(t("Añadir luz guiada","Guided light setup"),()=>this.setupLight(this.data.cfg));
    const choices={
      collections:[["zones","Crear zona","Create zone"],["groups","Crear grupo","Create group"]],
      matrix:[["assign","Asignar perfil","Assign profile"]],
      inputs:[["input","Configurar pulsador o interruptor","Set up button or switch"]],
      profiles:[["profile","Crear perfil","Create profile"],["schedule","Programar días","Schedule days"],["scene","Crear escena","Create scene"]],
      effects:[["action","Crear acción","Create action"],["event","Crear evento","Create event"]],
      energy:[["meter","Configurar medición","Set up metering"]],
      backup:[["backup","Configurar copias","Set up backups"]]
    };
    for(const [kind,es,en] of choices[page]||[])guide(t(es,en),()=>this.creationGuide(this.data.cfg,kind,t(es,en)));
    if(page==="log")guide(t("Revisar decisiones","Review decisions"),()=>this.openJournal());
    this.button(bar,t("Buscar en GLM","Search GLM"),()=>this.directory(this.data.cfg,go));
    this.button(bar,t("Ayuda y soporte","Help & support"),()=>this.support());
    const detail=this.node(bar,"div",null,"level-description");
    detail.setAttribute("role","status");
    this.describeLevel=()=>{
      detail.textContent={
        basic:t("Básico · Pasos guiados y controles esenciales","Basic · Guided steps and essential controls"),
        intermediate:t("Intermedio · Organización, horarios y ajustes habituales","Intermediate · Organization, schedules and everyday settings"),
        advanced:t("Avanzado · Edición completa, reglas y detalles técnicos","Advanced · Full editing, rules and technical details")
      }[this.uiLevel];
      const current=this.data.cfg;
      if(this.uiLevel!=="basic")this.node(detail,"div",[
        [t("Luces","Lights"),current.lights],[t("Zonas","Zones"),current.zones],
        [t("Grupos","Groups"),current.groups],[t("Perfiles","Profiles"),current.profiles],
        [t("Acciones","Actions"),current.effects],[t("Gestos","Bindings"),current.inputs]
      ].map(([label,items])=>label+" "+Object.keys(items||{}).length).join(" · "));
      if(this.uiLevel==="advanced")this.node(detail,"small",[this.data.entry,this.data.mode].filter(Boolean).join(" · "));

    };
    this.describeLevel();
  }
  creationGuide(cfg,kind,title){
    const t=this.t.bind(this),{d,body}=this.inspectDialog(title);
    const basic=this.uiLevel==="basic",expert=this.uiLevel==="advanced";
    const friendly=k=>this.h.states[k]?.attributes?.friendly_name||k;
    const names=map=>Object.fromEntries(Object.entries(map||{}).map(([id,x])=>[id,x.name||friendly(id)]));
    const profiles=names(cfg.profiles),lights=names(cfg.lights);
    const list=Object.keys(lights),first=Object.keys(profiles)[0];
    const m={name:"",parent:"",zones:[],members:[],pid:first,variant:"",time:"23:15",level:100,day:[],transition:0,axis:"light",target:list[0],entity:"",gesture:"",kind:"event",command:"toggle",policy:"next",seconds:300,duration:15,priority:kind==="event"?70:60,match:"on",release:true,enabled:true,power:"",energy:"",copies:cfg.journal?.copies??5,days:cfg.journal?.days??14,limit:cfg.journal?.limit??500,actionType:"temporary",inherit_icons:false,period:"always",sun_angle:-6};
    const prompts={
      zones:t("Agrupa luces por ubicación, por ejemplo, terraza.","Group lights by location, such as a terrace."),
      groups:t("Agrupa luces que funcionen juntas aunque estén en distintas zonas.","Group lights that work together across locations."),
      input:t("Detecta una pulsación o elige una entidad. La detección solo escucha. Las reglas existentes siguen activas.","Detect a press or select an entity. Detection only listens. Existing rules remain active."),
      profile:t("Crea un horario de ocaso a apagado. Podrás añadir más escenas después.","Create a sunset to off schedule. Add more scenes later."),
      schedule:t("Copia las escenas del perfil para los días elegidos. Después podrás editar los horarios.","Copy profile scenes for selected days. Adjust the times afterwards."),
      scene:t("Elige en qué programación quieres añadir la escena.","Choose the schedule for your new scene."),
      assign:t("El perfil sustituye la asignación actual de las luces seleccionadas.","Replace the selected lights’ current profile."),
      meter:t("Elige sensores de la luz. Deja los campos vacíos para la detección automática. Se activará el registro de energía.","Choose light sensors or leave blank for discovery. Energy tracking will be enabled."),
      backup:t("Se guardan configuraciones anteriores, sin los estados activos. Reducir el límite descarta las más antiguas al guardar.","Keep previous settings without runtime state. Saving a lower limit drops the oldest copies."),
      event:t("La acción se activa cuando la entidad alcance el estado indicado.","Start the action when the entity reaches the selected state."),
      action:t("Elige la intensidad y cuánto durará la acción.","Choose brightness and duration.")
    };
    const axes={light:t("Luz","Light"),group:t("Grupo","Group"),zone:t("Zona","Zone"),effect:t("Acción","Action")};
    const weekdays=t("Lunes Martes Miércoles Jueves Viernes Sábado Domingo","Monday Tuesday Wednesday Thursday Friday Saturday Sunday").split(" ");
    const choose=(container,label,selected,options)=>{
      const group=this.node(container,"fieldset");this.node(group,"legend",label);
      for(const [id,name] of Object.entries(options)){
        const line=this.node(group,"label"),check=this.node(line,"input");
        check.type="checkbox";check.checked=selected.includes(id);
        check.onchange=()=>{if(check.checked)selected.push(id);else selected.splice(selected.indexOf(id),1)};
        this.node(line,"span",name);
      }
    };
    const draw=()=>{
      body.replaceChildren();body.classList.add("glm-guide");
      this.node(body,"p",prompts[kind]);
      const field=(key,label,options,change)=>this.field(body,m,key,label,options,change);
      const number=(key,label,min,max)=>{const el=field(key,label);el.min=min;el.max=max;el.required=true};
      const missing=label=>this.node(body,"p",label);
      if(["schedule","assign","scene"].includes(kind)&&!first)return missing(t("Crea primero un perfil.","Create a profile first."));
      if(["action","event","meter","assign"].includes(kind)&&!list.length)return missing(t("Añade antes una luz.","Add a light first."));
      if(["groups","zones","profile","schedule","event","action"].includes(kind))field("name",t("Nombre","Name")).required=true;
      if(["assign","schedule","scene"].includes(kind))field("pid",t("Perfil","Profile"),profiles,()=>{m.variant="";draw()});
      const p=cfg.profiles[m.pid];
      if(kind==="scene"){
        field("variant",t("Programación","Schedule"),{"":t("Predeterminada","Default"),...names(p.variants)});
        this.button(body,t("Continuar","Continue"),()=>{d.close();this.guidedScene(cfg,m.pid,m.variant===""?p:p.variants[m.variant])});return;
      }
      if(kind==="schedule"){
        choose(body,t("Días","Days"),m.day,weekdays);
        if(!basic)this.field(body,m,"enabled",t("Habilitada","Enabled"));
        if(expert)field("inherit_icons",t("Heredar iconos y colores","Inherit icons and colors"));
      }
      if(kind==="profile"){
        field("time",t("Apagar a las","Off time")).type="time";
        if(!basic)number("level",t("Ocaso (%)","Sunset (%)"),0,100);
        if(expert)number("transition",t("Transición (s)","Transition (s)"),0,300);
      }
      if(kind==="zones")field("parent",t("Zona superior","Parent zone"),{"":t("Sin zona superior","No parent"),...this.zoneParents(cfg,"__new__")});
      if(kind==="groups"&&Object.keys(cfg.zones||{}).length)
        choose(body,t("Zonas completas (incluyen subzonas)","Whole zones (including subzones)"),m.zones,this.zoneOptions(cfg));
      if(["zones","groups","assign","profile"].includes(kind)){
        if(list.length)choose(body,kind==="groups"?t("Luces individuales","Individual lights"):t("Luces","Lights"),m.members,expert?Object.fromEntries(list.map(k=>[k,lights[k]+" · "+k])):lights);
        if(!basic&&list.length)this.button(body,t("Seleccionar todas","Select all"),()=>{m.members=[...list];draw()});
      }
      if(["event","input"].includes(kind)){
        if(kind==="input"){
          this.button(body,t("Detectar gesto","Detect gesture"),()=>this.detectInput(seed=>{Object.assign(m,seed);draw()}));
          field("kind",t("Disparo","Trigger"),{event:t("Gesto","Gesture"),rise:"OFF → ON",fall:"ON → OFF",change:"ON ↔ OFF"},draw);
        }
        const domains=kind==="event"?/^(binary_sensor|sensor|input_boolean|person|device_tracker|calendar|cover|sun)\./:m.kind==="event"?/^(event|sensor)\./:/^(binary_sensor|switch|input_boolean|sensor)\./;
        const sources=Object.keys(this.h.states).filter(k=>domains.test(k));
        if(!sources.includes(m.entity))m.entity="";
        field("entity",t("Entidad","Entity"),{"":"—",...Object.fromEntries(sources.map(k=>[k,expert?k:friendly(k)]))},draw);
        if(kind==="event"){
          field("match",t("Estado de activación","Activation state")).required=true;
          if(!basic)field("release",t("Cancelar al salir","Cancel on exit"));
        }else if(m.kind==="event"){
          const values=this.h.states[m.entity]?.attributes?.event_types;
          field("gesture",t("Gesto","Gesture"),!expert&&Array.isArray(values)&&values.length&&(!m.gesture||values.includes(m.gesture))?{"":"—",...Object.fromEntries(values.map(v=>[v,v]))}:null).required=true;
        }
      }
      if(["input","action","event","meter"].includes(kind)){
        if(kind==="input"||kind!=="meter"&&!basic){
          const options=Object.fromEntries(Object.entries(axes).filter(([a])=>Object.keys(cfg[a+"s"]||{}).length&&(a!=="effect"||kind==="input")));
          if(!Object.keys(options).length)return missing(t("Añade una luz o acción primero.","Add a light or action first."));
          if(!options[m.axis])m.axis=Object.keys(options)[0];
          field("axis",t("Destino","Target"),options,()=>{m.target="";m.command=m.axis==="effect"?"start":"toggle";draw()});
        }
        const targets=m.axis==="zone"?this.zoneOptions(cfg):names(cfg[m.axis+"s"]);
        if(!Object.hasOwn(targets,m.target))m.target=Object.keys(targets)[0];
        field("target",axes[m.axis],targets,draw);
        if(kind==="input"){
          if(m.axis==="effect"&&!["start","stop","toggle_action"].includes(m.command))m.command="start";
          field("command",t("Orden","Command"),m.axis==="effect"?{start:t("Activar","Start"),stop:t("Cancelar","Stop"),toggle_action:t("Alternar","Toggle")}:{toggle:t("Alternar","Toggle"),on:"On",off:"Off",auto:"Auto",toggle_auto:t("Conmutar encendido / Automático","Toggle on / Auto"),...(expert?{force:t("Forzar","Force")}:{})});
          field("period",t("Cuándo","When"),{always:t("Siempre","Always"),night:t("Solo de noche","Night only"),day:t("Solo de día","Day only")},draw);
          if(m.period!=="always"&&!basic){const angle=field("sun_angle",t("Elevación solar (°)","Solar elevation (°)"));angle.min=-18;angle.max=0;angle.step=0.1;angle.required=true}
          if(!basic&&m.axis!=="effect"){
            field("policy",t("Duración","Duration"),{next:t("Hasta la próxima escena","Until next scene"),timer:t("Temporizador","Timer")},draw);
            if(m.policy==="timer")number("seconds",t("Segundos","Seconds"),1,604800);
          }
          if(expert)field("enabled",t("Gesto habilitado","Binding enabled"));
        }else if(kind==="meter"){
          if(m.loaded!==m.target){
            const meter=cfg.lights[m.target].meter||{};
            Object.assign(m,{loaded:m.target,power:meter.power||"",energy:meter.energy||""});
          }
          for(const [key,unit] of [["power","W"],["energy","kWh"]]){
            const opts=Object.entries(this.h.states).filter(([id,s])=>id.startsWith("sensor.")&&!s.attributes?.glm_energy_entry&&[unit,key==="power"?"kW":"Wh"].includes(s.attributes.unit_of_measurement));
            field(key,unit,{"":t("Automático","Auto"),none:t("Ninguno","None"),...(m[key]?{[m[key]]:m[key]}:{}),...Object.fromEntries(opts.map(([id])=>[id,expert?id:friendly(id)]))});
          }
        }else{
          if(kind==="action"){
            field("actionType",t("Tipo","Type"),{temporary:t("Temporal","Temporary"),ambient:t("Ambiente","Ambient")},()=>{
              m.priority=m.actionType==="ambient"?40:60;
              if(!m.duration)m.duration=15;
              draw();
            });
            const ambient=m.actionType==="ambient";
            number("duration",ambient?t("Minutos (0 hasta cancelar)","Minutes (0 until cancelled)"):t("Minutos","Minutes"),ambient?0:1,525600);
          }
          if(m.axis==="light"&&this.lampModes(m.target)?.join()==="onoff"){
            if(![0,100].includes(m.level))m.level=100;
            field("level",t("Estado","State"),{0:"OFF",100:"ON"},v=>{m.level=Number(v)});
          }else number("level",t("Nivel (%)","Level (%)"),0,100);
          if(expert){number("priority",t("Prioridad","Priority"),1,79);number("transition",t("Transición (s)","Transition (s)"),0,300)}
        }
      }
      if(kind==="backup"){
        number("copies",t("Revisiones conservadas","Revisions retained"),1,15);
        if(!basic)number("days",t("Días de historial","History days"),1,90);
        if(expert)number("limit",t("Máximo de registros","Record limit"),1,3000);
      }
      const error=this.node(body,"p");error.setAttribute("role","alert");
      this.button(body,t("Revisar","Review"),()=>{
        const invalid=body.querySelector(":invalid");
        if(invalid){invalid.reportValidity();return}
        const fail=msg=>{error.textContent=msg};
        const id=this.uid(),name=m.name.trim(),days=m.day.map(Number);
        if(["groups","zones","profile","schedule","event","action"].includes(kind)&&!name)return fail(t("Indica un nombre.","Enter a name."));
        const target=cfg[m.axis+"s"]?.[m.target];
        const members=["input","action","event","meter"].includes(kind)?(m.axis==="light"?[m.target]:this.collectionMembers(cfg,m.axis+"s",m.target)):m.members;
        if(["assign","action","event","input"].includes(kind)&&!members.length&&m.axis!=="effect")return fail(t("Selecciona al menos una luz.","Select at least one light."));
        if(["input","event"].includes(kind)&&!m.entity)return fail(t("Elige la entidad de entrada.","Choose the input entity."));
        if(["action","event","profile"].includes(kind)&&![0,100].includes(m.level)&&members.some(k=>this.lampModes(k)?.join()==="onoff"))return fail(t("Usa 0 o 100 % con luces binarias.","Use 0 or 100% for binary lights."));
        const summary=[name],steps=[];let reviewMembers=members;
        if(["profile","assign"].includes(kind)&&members.length)summary.push(t("Se activará el horario de las luces seleccionadas.","Scheduling will be enabled for selected lights."));
        if(kind==="schedule")summary.push(m.enabled?t("Habilitada","Enabled"):t("Deshabilitada","Disabled"));
        if(kind==="event")summary.push(m.release?t("Cancelar al salir","Cancel on exit"):t("Mantener al salir","Keep on exit"));
        if(["action","event","profile"].includes(kind))summary.push(t("Transición","Transition")+" "+m.transition+" s");
        if(["zones","groups"].includes(kind)){
          if(Object.values(cfg[kind]||{}).some(x=>x.name.trim().toLowerCase()===name.toLowerCase()))return fail(t("Ese nombre ya existe.","Name already used."));
          if(kind==="groups"&&m.zones.length){
            summary.push(t("Zonas vinculadas","Linked zones")+": "+m.zones.map(z=>this.zonePath(cfg,z)).join(", "));
            const linked=new Set([...members,...m.zones.flatMap(z=>this.collectionMembers(cfg,"zones",z))]);
            summary.push(linked.size+t(" luces únicas"," unique lights"));reviewMembers=[...linked];
          }
          if(kind==="zones"&&m.parent)summary.push(this.zonePath(cfg,m.parent));
          steps.push(()=>{(cfg[kind]??={})[id]={name,members:[...members],...(kind==="zones"&&m.parent?{parent:m.parent}:{}),...(kind==="groups"&&m.zones.length?{zones:[...m.zones]}:{})};this.openSet=id});
        }else if(kind==="schedule"){
          if(!p.rules.length||!days.length||m.enabled&&p.variants?.some(v=>v.enabled&&(!v.mode||v.mode==="weekly")&&v.days.some(day=>days.includes(day))))return fail(t("Elige días libres y un perfil con escenas.","Choose unused days and a profile with scenes."));
          summary.push(p.name,...days.map(i=>weekdays[i]),...p.rules.map(r=>r.name));
          steps.push(()=>{const plan={name,days,enabled:m.enabled,inherit_icons:m.inherit_icons,rules:structuredClone(p.rules)};(p.variants??=[]).push(plan);this.openPlan=plan});
        }else if(["profile","assign"].includes(kind)){
          if(kind==="profile"){
            if(!m.time)return fail(t("Indica la hora.","Enter a time."));
            summary.push(t("Ocaso","Sunset")+" · "+m.level+" %",m.time+" → OFF"+(m.time<"12:00"?" (+1)":""));
            steps.push(()=>{cfg.profiles[id]={name,rules:[{id:this.uid(),name:t("Ocaso","Sunset"),trigger:"sunset",value:0,level:m.level,transition:m.transition,overrides:{}},{id:this.uid(),name:t("Noche","Night"),trigger:"time",value:m.time,day:m.time<"12:00"?"next":"same",level:0,transition:m.transition,overrides:{}}]}});
          }else summary.push(p.name);
          steps.push(()=>members.forEach(k=>{cfg.lights[k].profile=kind==="profile"?id:m.pid;cfg.lights[k].enabled=true}));
        }else if(kind==="input"){
          const b={id,entity:m.entity,kind:m.kind,gesture:m.gesture.trim(),command:m.command,enabled:m.enabled,period:m.period,sun_angle:m.sun_angle};
          if(b.kind==="event"&&!b.gesture)return fail(t("Indica el gesto.","Enter a gesture."));
          if(this.inputConflict({inputs:cfg.inputs||[]},b))return fail(t("Ese gesto ya está asignado.","Gesture already assigned."));
          if(m.axis==="effect")b.effect=m.target;
          else Object.assign(b,{axis:m.axis,target:m.target,policy:m.policy,seconds:m.seconds});
          summary.push(m.entity,b.gesture||b.kind,b.command,target.name||friendly(m.target),m.policy==="timer"?m.seconds+" s":"",m.period==="always"?t("Siempre","Always"):(m.period==="night"?t("Solo de noche","Night only"):t("Solo de día","Day only"))+" · "+m.sun_angle+"°");
          steps.push(()=>{(cfg.inputs??=[]).push(b);this.openInput=id});
        }else if(kind==="meter"){
          summary.push(m.power||"Auto W",m.energy||"Auto kWh");
          steps.push(()=>{cfg.energy=true;target.meter={...target.meter,power:m.power,energy:m.energy}});
        }else if(kind==="backup"){
          summary.push(t("Revisiones","Revisions")+" · "+m.copies);
          if(!basic)summary.push(t("Días","Days")+" · "+m.days);
          if(expert)summary.push(t("Registros","Records")+" · "+m.limit);
          steps.push(()=>{cfg.journal={...cfg.journal,copies:m.copies,...(!basic?{days:m.days}:{}),...(expert?{limit:m.limit}:{})}});
        }else{
          if(kind==="event"&&["","unknown","unavailable"].includes(m.match.trim()))return fail(t("Revisa el estado.","Check the state."));
          const e={name,kind:kind==="event"?"event":m.actionType,duration:kind==="event"?0:m.duration,enabled:true,priority:m.priority,level:m.level,transition:m.transition,blocked:[],all:false,targets:{}};
          if(m.axis==="light")e.targets[m.target]=m.level;
          else e.scope={zones:[],groups:[],[m.axis+"s"]:[m.target]};
          if(kind==="event")Object.assign(e,{trigger:m.entity,match:m.match.trim(),release:m.release});
          summary.push(e.trigger,e.match,e.duration?e.duration+" min":e.kind==="ambient"?t("Hasta cancelar","Until cancelled"):"",m.level+" %","P"+m.priority);
          steps.push(()=>{cfg.effects[id]=e;this.drafts.add(e)});
        }
        body.replaceChildren();
        this.node(body,"h3",t("Revisar borrador","Review draft"));
        for(const value of summary.filter(Boolean))this.node(body,"div",value);
        for(const k of reviewMembers)this.node(body,"div",friendly(k)+" · "+(cfg.lights[k]?.live?t("Autorizada","Authorized"):t("Observación","Observation")));
        this.node(body,"p",t("Los cambios solo se aplicarán al guardar.","Changes only take effect when saved."));
        this.button(body,t("Atrás","Back"),draw);
        this.button(body,t("Añadir al borrador","Add to draft"),()=>{
          d.close();if(this.data.cfg!==cfg)return;
          for(const step of steps)step();this.redraw();
        },"primary");
      },"primary");
    };draw();
  }
  guidedScene(cfg,id,plan){
    const t=this.t.bind(this),{d,body}=this.inspectDialog(t("Crear escena","Create scene"));
    body.classList.add("glm-guide");
    const keys=Object.keys(cfg.lights).filter(k=>cfg.lights[k].profile===id&&cfg.lights[k].enabled);
    const binary=keys.some(k=>this.lampModes(k)?.join()==="onoff");
    const rule={id:this.uid(),name:"",trigger:"time",value:"22:00",level:100,day:"same",enabled:true,overrides:{}};
    const draw=review=>{
      body.replaceChildren();
      this.node(body,"p",cfg.profiles[id].name+" · "+(keys.join(", ")||t("Sin luces asignadas","No lights assigned")));
      const line=this.node(body,"ol");
      for(const r of [...plan.rules,rule])this.node(line,"li",[r.name||"＋",r.trigger,r.value,r.day==="next"?"+1":"",this.levelLabel(keys.length?keys:[""],r.level)].filter(x=>x!=="").join(" · "));
      if(review){
        this.button(body,t("Atrás","Back"),()=>draw(false));
        this.button(body,t("Añadir al borrador","Add to draft"),()=>{
          if(this.data.cfg!==cfg)return d.close();
          plan.rules.push(rule);this.openRule=rule;this.openPlan=plan;d.close();this.redraw();
        },"primary");return;
      }
      this.field(body,rule,"name",t("Escena","Scene"));
      this.field(body,rule,"trigger",t("Inicio","Start"),{time:t("Hora","Time"),sunrise:t("Amanecer","Sunrise"),sunset:t("Ocaso","Sunset"),ascending:t("Sol ascendiendo","Rising sun"),descending:t("Sol descendiendo","Setting sun")},v=>{
        if(v==="time")rule.day="same";rule.value=v==="time"?"22:00":v.startsWith("sun")?0:-6;draw(false);
      });
      const time=rule.trigger==="time",limit=rule.trigger.startsWith("sun")?720:90;
      const field=this.field(body,rule,"value",time?"HH:MM":limit===720?"± min":"°");
      if(time){
        field.type="time";
        this.field(body,rule,"day",t("Día","Day"),{same:t("Seleccionado","Selected"),next:t("Siguiente","Next")});
      }else{field.min=-limit;field.max=limit;field.step="any"}
      if(this.uiLevel!=="basic"){
        rule.transition??=0;
        const fade=this.field(body,rule,"transition",t("Transición (s)","Transition (s)"));
        fade.min=0;fade.max=300;fade.required=true;
      }
      if(this.uiLevel==="advanced")this.field(body,rule,"enabled",t("Activa","Enabled"));
      const slider=this.field(body,rule,"level",t("Luz","Light"));
      slider.type="range";slider.min=0;slider.max=100;slider.step=binary?100:1;
      const out=this.node(body,"output",this.levelLabel(keys.length?keys:[""],rule.level));
      slider.oninput=()=>{rule.level=+slider.value;out.textContent=this.levelLabel(keys.length?keys:[""],rule.level)};
      const error=this.node(body,"p");error.setAttribute("role","alert");
      this.button(body,t("Revisar","Review"),()=>{
        if(!rule.name.trim()||!field.value||body.querySelector(":invalid")||!field.checkValidity())return error.textContent=t("Revisa nombre e inicio.","Check name and start.");
        if(!time)delete rule.day;
        draw(true);
      });
    };draw(false);
  }
  // Build a closed-schema report: never serialize raw state, configuration, or errors.
  supportReport(){
    const rows=Object.values(this.data.status||{}).filter(r=>r&&typeof r==="object");
    const version=value=>typeof value==="string"&&/^\d{1,4}\.\d{1,3}\.\d{1,3}(?:(?:-?(?:alpha|beta|rc|dev|a|b)\.?\d{1,8}))?$/.test(value)?value:null;
    const reasons=["blocked","unavailable","no_scene","no_target","not_dimmable","duplicate_owner","missing_bridge","local_sync","error"];
    const phases=["failed","pending","confirmed","transition","unavailable"];
    const count=(keys,predicate)=>Object.fromEntries(keys.map(k=>[k,rows.filter(r=>predicate(r,k)).length]));
    return {schema:1,glm:version(this.data.glm_version),ha:version(this.h.config?.version),
      lights:rows.length,unavailable:rows.filter(r=>r.actual==null).length,
      failed:rows.filter(r=>r.phase==="failed").length,blocked:rows.filter(r=>r.gate==="blocked").length,
      calendar_errors:Array.isArray(this.data.calendar_errors)?this.data.calendar_errors.length:0,
      reasons:count(reasons,(r,k)=>r.gate===k||Array.isArray(r.checks?.reasons)&&r.checks.reasons.includes(k)),
      phases:count(phases,(r,k)=>r.phase===k)};
  }
  support(){
    const t=this.t.bind(this),{body}=this.inspectDialog(t("Ayuda y soporte","Help & support"));
    const base="https://github.com/DiegoFerG/ha-global-lighting-manager";
    const report=this.supportReport();
    const release=report.glm?"releases/tag/v"+report.glm:"releases";
    for(const [path,label] of [["wiki",t("Guías","Guides")],["issues/new/choose",t("Informar de un fallo","Report a bug")],["issues/new/choose",t("Proponer una mejora","Suggest an improvement")],["discussions",t("Comunidad","Community")],[release,t("Novedades de esta versión","What's new in this version")]]){
      const a=this.node(this.node(body,"p"),"a",label);a.href=base+"/"+path;a.target="_blank";a.rel="noopener noreferrer";a.style.color="var(--primary-color)";
    }
    if(this.h.user?.is_admin){
      this.node(body,"h3",t("Diagnóstico anonimizado","Anonymized diagnostics"));
      this.node(body,"p",t("Las incidencias son públicas. Revisa esta vista previa: solo contiene versiones y recuentos técnicos, nunca nombres, identificadores, direcciones ni errores completos. No se envía nada.","Issues are public. Review this preview: it contains only versions and technical counts, never names, identifiers, addresses or raw errors. Nothing is sent."));
      const json=JSON.stringify(report,null,2);this.node(body,"pre",json);
      this.button(body,t("Descargar diagnóstico","Download diagnostics"),()=>{
        if(!this.h.user?.is_admin)return;
        const a=document.createElement("a");a.href="data:application/json;charset=utf-8,"+encodeURIComponent(json);a.download="glm-diagnostics.json";a.click();
      });
    }
    this.node(body,"h3",t("Paneles y tarjetas","Dashboards and cards"));
    this.node(body,"p",t("Edita tu panel y elige Añadir tarjeta. Busca GLM.","Edit your dashboard and choose Add card. Search for GLM."));
    for(const key of ["summary","lights","next-change","timeline","actions","energy","diagnostics","interventions","decisions"])
      this.node(body,"p","custom:glm-"+key);
  }
  directory(cfg,go,related){
    const t=this.t.bind(this),{d,tools,body}=this.inspectDialog(t("Buscar en GLM","Search GLM"));
    const q=this.node(tools,"input");q.type="search";q.placeholder=t("Nombre, entidad o gesto","Name, entity or gesture");q.setAttribute("aria-label",q.placeholder);
    const types={lights:t("Luces","Lights"),zones:t("Zonas","Zones"),groups:t("Grupos","Groups"),profiles:t("Perfiles","Profiles"),rules:t("Escenas","Scenes"),effects:t("Acciones","Actions"),inputs:t("Entradas","Inputs")};
    const filter=this.field(tools,{type:""},"type",t("Tipo","Type"),{"":t("Todos","All"),...types});
    const entries=[];
    for(const type of Object.keys(types))for(const [id,item] of Object.entries(cfg[type]||{})){
      entries.push([type,id,item,item.name||this.h.states[item.entity||id]?.attributes?.friendly_name||item.entity||item.id]);
      if(type==="profiles")for(const plan of [item,...(item.variants||[])])for(const rule of plan.rules)entries.push(["rules",rule.id,rule,plan.name+" · "+rule.name]);
    }
    const draw=()=>{
      body.replaceChildren();
      for(const [type,id,item,name] of entries){
        const label=[types[type],name,item.entity,item.gesture,item.command,item.target,id].filter(Boolean).join(" · ");
        if(related){
          const profile=cfg.profiles[cfg.lights[related].profile];
          const linked=type==="lights"?id===related:type==="profiles"?item===profile:type==="rules"?
            profile&&[profile,...(profile.variants||[])].some(p=>p.rules.includes(item)):
            type==="effects"?this.actionLevel(cfg,item,related)>=0:type==="inputs"?
            (item.axis==="light"&&item.target===related||this.collectionMembers(cfg,item.axis+"s",item.target).includes(related)||cfg.effects[item.effect]&&this.actionLevel(cfg,cfg.effects[item.effect],related)>=0):
            this.collectionMembers(cfg,type,id).includes(related);
          if(!linked)continue;
        }
        if((filter.value&&filter.value!==type)||!label.toLowerCase().includes(q.value.toLowerCase().trim()))continue;
        this.button(this.node(body,"p"),label,()=>{
          d.close();if(type==="rules")this.openRule=item;
          if(type==="lights")this.revealLight=id;
          if(type==="inputs")this.openInput=item.id;
          go(({rules:"profiles",inputs:"lights",zones:"collections",groups:"collections"})[type]||type,type==="inputs"?"inputs":undefined);
          const el=[...this.root.querySelectorAll("[data-field]")].find(x=>x.glmObject===item);
          if(el){for(let p=el;p;p=p.parentElement)if(p.tagName==="DETAILS")p.open=true;el.focus();el.scrollIntoView?.({block:"center"})}
        });
      }
      if(!body.children.length)this.node(body,"p",t("Sin resultados","No matches"));
    };
    q.oninput=filter.oninput=draw;draw();q.focus();
  }
  dependencies(cfg,k){
    const labels=[cfg.profiles[cfg.lights[k].profile]?.name];
    for(const axis of ["zones","groups"])for(const [id,group] of Object.entries(cfg[axis]||{}))
      if(this.collectionMembers(cfg,axis,id).includes(k))labels.push(axis==="zones"?this.zonePath(cfg,id):group.name);
    for(const p of Object.values(cfg.profiles))for(const plan of [p,...(p.variants||[])])
      for(const rule of plan.rules)if(p===cfg.profiles[cfg.lights[k].profile]||k in rule.overrides||k in (rule.transitions||{}))labels.push(plan.name+" · "+rule.name);
    for(const e of Object.values(cfg.effects))if(this.actionLevel(cfg,e,k)>=0||k in e.targets||e.application?.lights.includes(k))labels.push(e.name);
    for(const b of cfg.inputs||[])if(b.axis==="light"&&b.target===k)labels.push([b.entity||b.id,b.gesture||b.kind,b.command].join(" · "));
    return labels.filter(Boolean).join(" / ");
  }
  reviewTransfer(cfg,k,next,copy){
    if(!cfg.lights[k]||cfg.lights[next]||!this.isLamp(next))return;
    const t=this.t.bind(this),title=copy?t("Duplicar luz","Duplicate light"):t("Sustituir luz","Replace light");
    const {d,body}=this.inspectDialog(title);
    const l=cfg.lights[k],mode=this.lampModes(next)||[];
    this.node(body,"p",k+" → "+next);
    this.node(body,"h3",t("Asociaciones conservadas","Preserved associations"));
    this.node(body,"p",this.dependencies(cfg,k)||"—");
    this.node(body,"p",copy?t("Los gestos directos permanecen en la luz original.","Direct gestures remain on the original light."):t("Los gestos directos se trasladan al nuevo destino.","Direct gestures move to the new destination."));
    this.node(body,"p",t("El destino no recibe permiso de control real. Se retiran contacto, REST y medidor. Revisa la autoridad externa antes de autorizar.","The destination receives no live control permission. Contact, REST and meter are cleared. Review external authority before authorization."));
    if(l.guard)this.node(body,"p",t("Autoridad a revisar","Authority to review")+": "+l.guard+" = "+l.required);
    if(mode.join()==="onoff")this.node(body,"p",t("Destino binario: revisa los niveles de escenas, acciones y manual (solo 0 o 100 %). No se modifican automáticamente.","Binary destination: review scene, action and manual levels (0 or 100% only). They are not changed automatically.")).setAttribute("role","alert");
    this.node(body,"p",t("No se modifica Home Assistant. Los cambios solo se aplicarán al guardar.","Home Assistant is unchanged. Changes only take effect when saved."));
    this.button(body,t("Añadir al borrador","Add to draft"),()=>{
      d.close();if(this.data.cfg!==cfg)return;this.transfer(cfg,k,next,copy);
    },"primary");
  }
  transfer(cfg,k,next,copy){
    if(!cfg.lights[k]||cfg.lights[next]||!this.isLamp(next))return;
    const dest=structuredClone(cfg.lights[k]);
    Object.assign(dest,{live:false,contact:""});delete dest.bridge;delete dest.meter;
    cfg.lights[next]=dest;
    const move=map=>{
      if(!map||!Object.hasOwn(map,k))return;
      map[next]=map[k];if(!copy)delete map[k];
    };
    const members=ids=>ids.includes(k)?(copy?[...ids,next]:ids.map(x=>x===k?next:x)):ids;
    for(const axis of ["zones","groups"])for(const g of Object.values(cfg[axis]||{}))g.members=members(g.members);
    for(const p of Object.values(cfg.profiles))for(const plan of [p,...(p.variants||[])])
      for(const r of plan.rules){move(r.overrides);move(r.transitions)}
    for(const e of Object.values(cfg.effects)){
      move(e.targets);
      if(e.application)e.application.lights=members(e.application.lights);
      for(const [id,ids] of Object.entries(e.exceptions||{}))e.exceptions[id]=members(ids);
    }
    if(!copy){
      for(const b of cfg.inputs||[])if(b.axis==="light"&&b.target===k)b.target=next;
      delete cfg.lights[k];
    }
    this.revealLight=next;this.redraw();
  }
  setupLight(cfg){
    const t=this.t.bind(this),{d,body}=this.inspectDialog(t("Añadir luz","Add light"));
    body.classList.add("glm-guide");
    const scope={value:"recommended"};
    const form={id:Object.keys(this.candidateOptions(cfg))[0]||"",name:t("Iluminación","Lighting"),level:100,time:"23:15",action:false,transition:3,zone:"",guard:"",required:"on"};
    const bindings=[];
    let step=0;
    const draw=()=>{
      body.replaceChildren();
      this.node(body,"h3",(step+1)+" / 4 · "+[t("Luz","Light"),t("Horario","Schedule"),t("Entradas opcionales","Optional inputs"),t("Revisión","Review")][step]);
      const binary=this.lampModes(form.id)?.join()==="onoff";
      if(binary)form.level=100;
      if(step===0)this.candidatePicker(body,cfg,form,"id",t("Luz","Light"),scope);
      if(step===1){
        this.field(body,form,"name",t("Nombre del perfil","Profile name"));
        if(!binary){
          const slider=this.field(body,form,"level",t("Ocaso (%)","Sunset (%)"));
          slider.type="range";slider.min=1;slider.max=100;
          const output=this.node(body,"output",form.level+" %");slider.oninput=()=>{form.level=+slider.value;output.textContent=form.level+" %"};
        }
        if(this.uiLevel!=="basic"){
          this.field(body,form,"zone",t("Zona","Zone"),{"":"—",...Object.fromEntries(Object.keys(cfg.zones||{}).map(k=>[k,this.zonePath(cfg,k)]))});
          if(!binary)this.field(body,form,"transition",t("Transición (s)","Transition (s)"));
        }
        if(this.uiLevel==="advanced"){
          this.field(body,form,"guard",t("Controlador opcional","Optional controller"));
          this.field(body,form,"required",t("Estado permitido","Allowed state"));
        }
        this.field(body,form,"time",t("Apagar a las","Turn off at")).type="time";
        this.field(body,form,"action",t("Crear acción de 15 minutos","Create 15-minute action"));
      }
      if(step===2){
        const add=seed=>{bindings.push({id:this.uid(),kind:"event",entity:"",gesture:"",command:"toggle",policy:"next",seconds:300,axis:"light",target:form.id,period:"always",sun_angle:-6,...seed});draw()};
        this.button(body,t("Detectar","Detect"),()=>this.detectInput(add));
        this.button(body,t("Añadir manualmente","Add manually"),()=>add({}));
        bindings.forEach((b,i)=>{
          const row=this.node(body,"div",null,"editor");
          this.field(row,b,"entity",t("Entrada","Input"));
          this.field(row,b,"kind",t("Tipo","Type"),{event:t("Evento","Event"),rise:"OFF → ON",fall:"ON → OFF",change:"ON ↔ OFF"},draw);
          if(b.kind==="event")this.field(row,b,"gesture",t("Gesto","Gesture"));
          this.field(row,b,"command",t("Orden","Command"),{toggle:t("Alternar","Toggle"),on:"On",off:"Off",auto:"Auto",toggle_auto:t("Conmutar encendido / Automático","Toggle on / Auto")});
          this.field(row,b,"period",t("Cuándo","When"),{always:t("Siempre","Always"),night:t("Solo de noche","Night only"),day:t("Solo de día","Day only")},draw);
          if(b.period!=="always"&&this.uiLevel!=="basic"){const angle=this.field(row,b,"sun_angle",t("Elevación solar (°)","Solar elevation (°)"));angle.min=-18;angle.max=0;angle.step=0.1;}
          this.field(row,b,"policy",t("Duración","Duration"),{next:t("Hasta la próxima escena","Until next scene"),timer:t("Temporizador","Timer")},draw);
          if(b.policy==="timer")this.field(row,b,"seconds",t("Segundos","Seconds"));
          this.button(row,t("Quitar","Remove"),()=>{bindings.splice(i,1);draw()});
        });
      }
      const summary=(this.h.states[form.id]?.attributes?.friendly_name||form.id)+" · "+form.name+" · "+t("Ocaso","Sunset")+" → "+(binary?"ON":form.level+" %")+" · "+form.time+" → OFF";
      if(step===3){
        if(form.zone)this.node(body,"p",cfg.zones[form.zone].name);
        if(form.guard)this.node(body,"p",form.guard+" · "+form.required);
        this.node(body,"p",summary+(form.time<"12:00"?t(" · Día siguiente"," · Next day"):""));
        this.node(body,"p",t("Observación. Sin control real.","Observation. No live control."));
        if(form.action)this.node(body,"p",form.name+" · 15 min");
        for(const b of bindings)this.node(body,"p",[b.entity,b.gesture||b.kind,b.command,b.policy==="timer"?b.seconds+" s":b.policy,b.period==="night"?t("Solo de noche","Night only"):b.period==="day"?t("Solo de día","Day only"):t("Siempre","Always")].join(" · "));
      }
      if(step)this.button(body,t("Atrás","Back"),()=>{step--;draw()});
      const error=this.node(body,"p");error.setAttribute("role","alert");
      this.button(body,step===3?t("Añadir al borrador","Add to draft"):t("Siguiente","Next"),()=>{
        if(step===0&&!form.id)return error.textContent=t("Selecciona una luz o muestra otros candidatos.","Select a light or show other candidates.");
        if(step===1&&(!form.name.trim()||!form.time))return error.textContent=t("Revisa nombre y hora.","Check name and time.");
        if(step===1&&(!binary&&!(form.transition>=0&&form.transition<=300)||form.guard&&!form.required.trim()))return error.textContent=t("Revisa la transición (0–300 s) y el estado permitido.","Check transition (0–300 s) and allowed state.");
        if(step===2&&bindings.some(b=>!b.entity||b.kind==="event"&&!b.gesture.trim()||this.inputConflict({inputs:[...(cfg.inputs||[]),...bindings]},b)||b.policy==="timer"&&!(b.seconds>=1&&b.seconds<=604800)||b.period!=="always"&&!(b.sun_angle>=-18&&b.sun_angle<=0)))return error.textContent=t("Revisa las entradas, gestos repetidos y duración.","Check inputs, duplicate gestures and duration.");
        if(step<3){step++;draw();return}
        if(this.data.cfg!==cfg||cfg.lights[form.id])return d.close();
        const profile=this.uid();
        cfg.profiles[profile]={name:form.name,rules:[
          {id:this.uid(),name:t("Ocaso","Sunset"),trigger:"sunset",value:0,level:form.level,overrides:{}},
          {id:this.uid(),name:t("Noche","Night"),trigger:"time",day:form.time<"12:00"?"next":"same",value:form.time,level:0,overrides:{}}
        ]};
        cfg.lights[form.id]={profile,enabled:true,live:false,minimum:1,maximum:100,transition:binary?0:form.transition,manual:100,guard:form.guard,required:form.required,contact:"",exclude_global:true};
        if(form.zone)cfg.zones[form.zone].members.push(form.id);
        if(form.action)cfg.effects[this.uid()]={name:form.name,kind:"temporary",duration:15,priority:60,level:100,all:false,targets:{[form.id]:100},blocked:[],transition:0,enabled:true};
        if(bindings.length)(cfg.inputs??=[]).push(...bindings.map(b=>({...b,target:form.id})));
        d.close();this.revealLight=form.id;this.page="lights";this.navArea=undefined;this.redraw();
      },"primary");
    };draw();
  }
  inspectDialog(title) {
    const d=this.node(this.root,"dialog",null,"planner");
    d.onclose=()=>d.remove();
    d.setAttribute("aria-label",title);
    const head=this.node(d,"div",null,"plan-head");
    this.button(head,this.t("Cerrar","Close"),()=>d.close());
    this.node(head,"h2",title);
    const tools=this.node(d,"div",null,"plan-tools");
    const body=this.node(d,"article");
    d.showModal();
    return {d,tools,body};
  }
  collectionMembers(cfg,axis,id) {
    const items=cfg[axis]||{}, pending=[id], visited=new Set(), members=new Set();
    if(axis==="groups"&&Object.hasOwn(items,id)){
      for(const k of items[id].members||[])members.add(k);
      for(const zone of items[id].zones||[])for(const k of this.collectionMembers(cfg,"zones",zone))members.add(k);
      return [...members];
    }
    while(pending.length){
      const current=pending.pop();
      if(!items[current]||visited.has(current))continue;
      visited.add(current);
      for(const k of items[current].members||[])members.add(k);
      if(axis==="zones")for(const [k,item] of Object.entries(items))if(item.parent===current)pending.push(k);
    }
    return [...members];
  }
  zonePath(cfg,id){
    const labels=[], seen=new Set(), zones=cfg.zones||{};
    while(id&&zones[id]&&!seen.has(id)){
      seen.add(id);labels.unshift(zones[id].name);id=zones[id].parent;
    }
    return labels.join(" / ");
  }
  sortedCollections(items){
    return Object.entries(items||{}).sort((a,b)=>
      String(a[1].name).localeCompare(String(b[1].name),this.h?.language||"en",{sensitivity:"base",numeric:true})||a[0].localeCompare(b[0]));
  }
  zoneOptions(cfg){
    // Full paths remain unambiguous in selectors and are sorted independently of insertion order.
    return Object.fromEntries(Object.keys(cfg.zones||{}).sort((a,b)=>
      this.zonePath(cfg,a).localeCompare(this.zonePath(cfg,b),this.h?.language||"en",{sensitivity:"base",numeric:true})).map(id=>[id,this.zonePath(cfg,id)]));
  }
  zoneParents(cfg,id){
    const result={}, zones=cfg.zones||{};
    for(const k of Object.keys(this.zoneOptions(cfg))){
      let current=k;const seen=new Set();
      while(current&&zones[current]&&!seen.has(current)&&current!==id){
        seen.add(current);current=zones[current].parent;
      }
      if(current!==id)result[k]=this.zonePath(cfg,k);
    }
    return result;
  }
  actionLevel(cfg,e,k) {
    if(e.all&&cfg.lights[k]?.exclude_global)return -1;
    if(e.scope&&(!Object.values(e.scope).some(ids=>ids.length)||Object.entries(e.scope).some(([axis,ids])=>
      ids.length&&!ids.some(i=>this.collectionMembers(cfg,axis,i).includes(k)))))return -1;
    return e.targets?.[k]??(e.all||e.scope?e.level:-1);
  }
  lightImpact(cfg,k) {
    const l=cfg.lights?.[k];
    if(!l?.live)return {};
    const effects={};
    for(const [id,e] of Object.entries(cfg.effects||{})){
      const level=this.actionLevel(cfg,e,k);
      if(e.enabled&&level>=0)effects[id]={...e,targets:level};
    }
    const inputs=(cfg.inputs||[]).filter(b=>b.effect?effects[b.effect]:
      b.axis==="light"?b.target===k:this.collectionMembers(cfg,b.axis+"s",b.target).includes(k));
    const control={...l};delete control.meter;
    const profile=l.enabled?cfg.profiles?.[l.profile]:null;
    const scoped=plan=>({...plan,rules:plan.rules?.map(rule=>({
      ...rule,level:rule.overrides?.[k]??rule.level,overrides:undefined,
    }))});
    const profiles=profile?{...scoped(profile),variants:profile.variants?.map(scoped)}:null;
    return {lights:control,profiles,effects,inputs,delivery:cfg.delivery};
  }
  configWarnings(cfg) {
    const t=this.t.bind(this), warnings=new Set();
    const warn=(field,msg)=>warnings.add(field+" · "+msg);
    const binary=(id,n,field)=>{
      const modes=this.lampModes(id);
      if(n>0&&n<100&&modes?.length===1&&modes[0]==="onoff")
        warn((cfg.lights[id]?.live?t("Control autorizado","Authorized"):t("Observación","Observation"))+" · "+field+" · "+id,
          t("Luz binaria. Elige 0 o 100 % o excluye la luz de la acción.","Binary light. Choose 0 or 100% or exclude the light."));
    };
    for(const [pid,p] of Object.entries(cfg.profiles)){
      const priorities=new Set();
      for(const plan of [p,...p.variants||[]]){
        if(plan.enabled===false)continue;
        const path=p.name+(plan===p?"":" / "+plan.name);
        if(plan.priority && plan.mode!=="weekly"){
          if(priorities.has(plan.priority))warn(path,t("En caso de coincidencia gana la primera programación. Revisa las prioridades.","First match wins a tie. Check priorities."));
          priorities.add(plan.priority);
        }
        const rules=plan.rules.filter(r=>r.enabled!==false);
        if(!rules.length)warn(path,t("Sin escenas activas. Activa una escena.","No active scenes. Enable a scene."));
        const starts=new Set();
        for(const r of rules){
          const at=[r.trigger,r.value,r.day].join("/");
          if(starts.has(at))warn(path+" / "+r.name,t("Inicio repetido. Revisa el orden.","Repeated start. Check order."));
          starts.add(at);
          for(const [id,l] of Object.entries(cfg.lights))if(l.profile===pid&&l.enabled)
            binary(id,r.overrides?.[id]??r.level,path+" / "+r.name);
        }
      }
    }
    const feeds=(src,id,seen=new Set())=>{
      if(!src||seen.has(src))return false;
      if(src===id)return true;
      seen.add(src);
      const members=this.h.states[src]?.attributes?.entity_id;
      return (Array.isArray(members)?members:[members]).some(k=>k&&feeds(k,id,seen));
    };
    const loop=t("El disparador también es destino. Revisa el posible bucle.","Trigger is also a target. Check for feedback.");
    for(const [id,e] of Object.entries(cfg.effects)){
      if(!e.enabled)continue;
      let count=0;
      for(const k of Object.keys(cfg.lights)){
        const level=this.actionLevel(cfg,e,k);
        if(level<0)continue;
        count++;binary(k,level,e.name);
        if(feeds(e.trigger,k))warn(e.name+" / "+k,loop);
      }
      if(!count)warn(e.name,t("Sin destinos efectivos. Revisa grupos y exclusiones.","No effective targets. Review scope and exclusions."));
      if((e.blocked||[]).some(a=>cfg.effects[a]?.blocked?.includes(id)))
        warn(e.name,t("Bloqueo mutuo. Revisa prioridades y exclusiones.","Mutual blocking. Check priorities and exclusions."));
    }
    for(const b of cfg.inputs||[]){
      const label=(b.entity||b.id)+" / "+(b.gesture||b.kind);
      if(["start","toggle_action"].includes(b.command)&&!cfg.effects[b.effect]?.enabled)
        warn(label,t("Acción ausente o desactivada. Revisa el destino.","Action missing or disabled. Check target."));
      if(["on","off","toggle","scene"].includes(b.command)&&b.policy==="cancel"&&!b.kind.startsWith("while_"))
        warn(label,t("Orden permanente. Configura una entrada Auto o un plazo.","Persistent command. Provide Auto or a timer."));
      if(!["start","stop","toggle_action"].includes(b.command)&&b.kind!=="service"){
        const targets=b.axis==="light"?[b.target]:this.collectionMembers(cfg,b.axis+"s",b.target);
        if(targets.some(id=>feeds(b.entity,id)))warn(label,loop);
      }
      if(["on","toggle"].includes(b.command)){
        const ids=b.axis==="light"?[b.target]:this.collectionMembers(cfg,b.axis+"s",b.target);
        for(const k of ids)binary(k,cfg.lights[k]?.manual,label);
      }
    }
    return [...warnings];
  }
  reviewConfig(cfg,save) {
    const t=this.t.bind(this);
    const {d,tools,body}=this.inspectDialog(t("Revisar cambios","Review changes"));
    const old=JSON.parse(this.savedConfig||"{}");
    const labels={energy:t("Energía","Energy"),meter:t("Medición","Meter"),power:t("Potencia","Power"),alerts:t("Alertas","Alerts"),
      mute:t("Silenciar","Mute"),floor:t("Mínimo W","Minimum W"),seconds:t("Confirmación (s)","Confirmation (s)"),tolerance:t("Tolerancia","Tolerance"),minimum:t("Mínimo","Minimum"),maximum:t("Máximo","Maximum"),manual:t("Intensidad manual","Manual brightness"),
      contact:t("Sensor de contacto","Contact sensor"),bridge:t("Orden REST","REST command"),
      exclude_global:t("Excluir de acciones globales","Exclude from global actions"),lights:t("Luces","Lights"),profiles:t("Perfiles","Profiles"),inputs:t("Entradas","Inputs"),
      effects:t("Acciones","Actions"),rules:t("Escenas","Scenes"),variants:t("Programaciones","Schedules"),
      live:t("Permitir control real","Allow control"),value:t("Inicio","Start"),trigger:t("Disparo","Trigger"),
      enabled:t("Habilitada","Enabled"),level:t("Intensidad","Level"),guard:t("Controlador","Controller"),
      required:t("Estado permitido","Allowed state"),profile:t("Perfil","Profile"),zones:t("Zonas","Zones"),
      groups:t("Grupos","Groups"),journal:t("Historial","History"),days:t("Días","Days"),limit:t("Registros","Records"),
      delivery:t("Entrega","Delivery"),transition:t("Transición","Transition"),overrides:t("Por luz","Per light")};
    const changes=[];
    const pretty=v=>v==null?"—":typeof v==="boolean"?(v?t("Sí","Yes"):t("No","No")):String(v);
    const walk=(a,b,path,section)=>{
      if(a===b)return;
      if((a&&typeof a==="object")||(b&&typeof b==="object")){
        for(const k of new Set([...Object.keys(a||{}),...Object.keys(b||{})])){
          const x=a?.[k],y=b?.[k];
          const title=y?.name||x?.name||y?.entity||x?.entity||this.h.states[k]?.attributes?.friendly_name||labels[k]||k;
          if(section==="lights"&&path.length===1&&!x&&y){
            const modes=this.lampModes(k)||[];
            const type=modes.length===1&&modes[0]==="onoff"?t("Binaria","Binary"):
              modes.length?t("Regulable","Dimmable"):t("Tipo desconocido","Unknown type");
            changes.push({section,light:y,text:[t("Nueva luz","New light"),title,type,
              cfg.profiles[y.profile]?.name||t("Manual","Manual"),
              y.enabled?t("Con horario","Scheduled"):t("Sin horario","Unscheduled"),
              y.live?t("Autorizada","Authorized"):t("Observación","Observation")].join(" · ")});
            continue;
          }
          walk(x,y,[...path,title],section||k);
        }
      }else changes.push({section,text:path.join(" / ")+" · "+pretty(a)+" → "+pretty(b)});
    };
    walk(old,cfg,[]);
    const previous=new Set(old.lights&&old.profiles&&old.effects?this.configWarnings(old):[]);
    const all=this.configWarnings(cfg);
    const warnings=all.filter(w=>!previous.has(w)), existing=all.filter(w=>previous.has(w));
    const affected=[],added=[];
    for(const k of new Set([...Object.keys(old.lights||{}),...Object.keys(cfg.lights)])){
      if(!old.lights?.[k]?.live&&cfg.lights[k]?.live){added.push(k);continue}
      const before=this.lightImpact(old,k),after=this.lightImpact(cfg,k);
      const reasons=Object.keys(before).filter(key=>JSON.stringify(before[key])!==JSON.stringify(after[key]));
      if(reasons.length)affected.push(k+" · "+(!after.lights?t("Retirar permiso","Revoke permission"):reasons.map(key=>labels[key]).join(", ")));
    }
    const select=this.node(tools,"select");
    select.setAttribute("aria-label",t("Sección","Section"));
    select.add(new Option(t("Todos los cambios","All changes")+" ("+changes.length+")",""));
    for(const k of new Set(changes.map(r=>r.section)))select.add(new Option(labels[k]||k,k));
    const show=()=>{
      body.replaceChildren();
      if(warnings.length)this.node(body,"strong",t("Avisos para revisar","Review warnings"));
      for(const w of warnings)this.node(body,"p","⚠ "+w);
      if(existing.length){
        const details=this.node(body,"details");
        this.node(details,"summary",t("Avisos anteriores","Existing warnings")+" ("+existing.length+")");
        for(const w of existing)this.node(details,"p",w);
      }
      for(const r of changes)if(!select.value||r.section===select.value){
        this.node(body,"p",r.text);
        if(r.light){
          const details=this.node(body,"details");
          this.node(details,"summary",t("Mostrar configuración detallada","Show detailed settings"));
          for(const [key,v] of Object.entries(r.light))
            this.node(details,"p",(labels[key]||key)+" · "+pretty(v));
        }
      }
    };
    select.onchange=show;show();
    let grants;
    const commit=this.button(tools,t("Confirmar guardado","Confirm save"),()=>{
      if(affected.length&&!confirm(t("Revisa las automatizaciones externas. Cambios que afectan al control real",
        "Review external automations. Changes affecting real control")+"\n"+affected.join("\n")))return;
      d.remove();save(grants);
    },"active");
    if(!added.length)return;
    commit.disabled=true;
    // Keep permission checks inside the scrollable body across section filters.
    const permissions=this.node(body,"section");
    select.onchange=()=>{show();body.prepend(permissions)};
    body.prepend(permissions);
    permissions.textContent=t("Comprobando permisos…","Checking permissions…");
    this.h.callWS({type:"global_lighting_manager/control",entry:this.entry,op:"review",
      key:this.data.revision,value:cfg}).then(reply=>{
      grants=reply.grants;
      permissions.replaceChildren();
      const checks=[];
      for(const id of added){
        const plan=grants[id];
        const pct=v=>v==null?"—":v+" %";
        this.node(permissions,"strong",id+" · "+pct(plan.actual)+" → "+pct(plan.target)+" · "+
          (plan.send?t("Se enviará una orden al guardar","Will send on save"):t("Sin orden al guardar","No command on save")));
        this.node(permissions,"p",labels.effects+" · "+(plan.actions.map(k=>cfg.effects[k]?.name||k).join(", ")||"—"));
        const label=this.node(permissions,"label",t("He revisado las automatizaciones externas y autorizo esta luz","I reviewed external automations and authorize this light"));
        const check=this.node(label,"input");
        check.type="checkbox";
        checks.push(check);
        check.onchange=()=>{commit.disabled=!checks.every(c=>c.checked)};
      }
    }).catch(err=>{
      permissions.textContent=t("No se pudo autorizar. Revisa la disponibilidad y el controlador. ","Authorization failed. Check availability and controller. ")+(err.message||err);
    });
  }
  async openJournal() {
    const t=this.t.bind(this),entry=this.entry;
    const {d,tools,body}=this.inspectDialog(t("Historial de decisiones","Decision history"));
    const call=op=>this.h.callWS({type:"global_lighting_manager/control",entry,op});
    const fail=()=>this.node(body,"p",t("No se pudo acceder al historial.","History unavailable."));
    try{
      const data=await call("journal");
      if(!this.root.contains(d))return;
      const cfg=this.data.cfg;
      const filters={};
      const filtered=()=>data.rows.filter(r=>Object.entries(filters).every(([k,s])=>
        !s.value||(k==="zones"?r.zones.includes(s.value):r[k]===s.value)));
      const show=()=>{
        body.replaceChildren();
        if(data.error)fail();
        const rows=filtered().reverse();
        this.node(body,"small",rows.length+" / "+data.rows.length);
        for(const r of rows)this.node(body,"p",[new Date(r.at*1000).toLocaleString(this.h.language),r.light,
          r.origin,r.command,r.binding,cfg.effects[r.action]?.name||r.action,r.scene,r.program,r.result,
          r.revision!=null?"v"+r.revision:"",r.level!=null?"→ "+r.level+" %":"",
          r.actual!=null?t("Real ","Actual ")+r.actual+" %":""].filter(Boolean).join(" · "));
      };
      for(const [k,name] of Object.entries({light:t("Luz","Light"),zones:t("Zona","Zone"),action:t("Acción","Action"),
        origin:t("Origen","Origin"),result:t("Resultado","Result")})){
        const s=filters[k]=this.node(this.node(tools,"label",name),"select");
        s.add(new Option(t("Todos","All"),""));
        for(const v of new Set(data.rows.flatMap(r=>r[k]||[])))
          s.add(new Option((k==="action"?cfg.effects[v]?.name:k==="zones"?cfg.zones?.[v]?.name:null)||v,v));
        s.onchange=show;
      }
      this.button(tools,t("Exportar anonimizado","Export anonymized"),()=>{
        const aliases=new Map();
        const mask=(k,v)=>{
          if(!v)return null;
          if(!aliases.has(k+":"+v))aliases.set(k+":"+v,k+"-"+(aliases.size+1));
          return aliases.get(k+":"+v);
        };
        const safe=filtered().map(r=>({at:r.at,origin:r.origin,result:r.result,command:r.command,
          level:r.level,actual:r.actual,revision:r.revision,light:mask("light",r.light),action:mask("action",r.action),
          binding:mask("input",r.binding),scene:mask("scene",r.scene),program:mask("plan",r.program),
          zones:r.zones.map(z=>mask("zone",z))}));
        const a=document.createElement("a");
        a.href=URL.createObjectURL(new Blob([JSON.stringify(safe)],{type:"application/json"}));
        a.download="glm-history.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
      });
      this.button(tools,t("Borrar historial","Clear history"),async()=>{
        if(!confirm(t("¿Borrar todo el historial, incluidos los eventos ocultos?","Clear all history, including hidden events?")))return;
        try{await call("clear_journal");d.remove()}catch{fail()}
      });
      show();
    }catch{fail()}
  }
  inputConflict(cfg, b) {
    if (!b.entity || b.kind === "service") return false;
    const tokens = r => r.kind === "change" ? ["rise","fall"] :
      [r.kind === "event" ? "gesture:" + r.gesture : r.kind];
    return cfg.inputs.some(r => r !== b && r.entity === b.entity &&
      tokens(r).some(x => tokens(b).includes(x)));
  }
  // Eligibility is not a recommendation: any device switch may be chosen
  // deliberately, but never offer GLM's own control switches (feedback loop).
  isLamp(id) {
    return id.startsWith("light.") || (id.startsWith("switch.") &&
      this.h.entities?.[id]?.platform!=="global_lighting_manager");
  }
  candidateMetadata(k) {
    const entity=this.h.entities?.[k]||{},device=this.h.devices?.[entity.device_id]||{};
    const area=this.h.areas?.[entity.area_id||device.area_id]||{};
    const attrs=this.h.states[k]?.attributes||{};
    const labels=[...(entity.labels||[]),...(device.labels||[]),...(area.labels||[])]
      .map(id=>this.h.labels?.[id]?.name||id);
    const normalize=v=>String(v||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[_./-]+/g," ");
    const name=normalize([k,attrs.friendly_name,entity.name,entity.original_name,device.name_by_user,device.name, ...labels].filter(Boolean).join(" "));
    const context=normalize([name,entity.platform,device.manufacturer,device.model].filter(Boolean).join(" "));
    const lighting=/\b(light|lights|lighting|lamp|lamps|bulb|bulbs|spotlight|floodlight|lantern|led|dimmer|luz|luces|iluminacion|lampara|lamparas|bombilla|farol|faroles|foco|focos|proyector|projector|aplique|apliques)\b/.test(name);
    const unrelated=/\b(vehicle|vehicles|car|cars|coche|coches|vehiculo|vehiculos|toyota|mytoyota|steering|volante|hazard|flasher|flashers|printer|printers|impresora|impresoras|bambu|prusa|heater|heating|calefaccion|ventilador|fan|pump|bomba|siren|sirena|alarm|alarma|lock|cerradura|reboot|restart|reinicio|firmware|update|actualizacion)\b/.test(context);
    const category=entity.entity_category||attrs.entity_category;
    const outdoorRelay=/\bshelly\b/.test(context)&&/\b(garden|jardin|patio|terrace|terraza|porch|porche|pool|piscina)\b/.test(normalize(name+" "+area.name));
    const recommended=this.isLamp(k)&&!["config","diagnostic"].includes(category)&&!unrelated&&(k.startsWith("light.")||lighting||outdoorRelay);
    return {areaName:area.name||"",manufacturer:device.manufacturer||"",platform:entity.platform||"",labels,
      type:this.lampModes(k)?.length?(this.lampModes(k).join()==="onoff"?"binary":"dimmer"):"unknown",
      recommended,score:(lighting?2:0)+(area.name?1:0)};
  }
  candidateScopes() {
    const t=this.t.bind(this);
    return {recommended:t("Iluminación sugerida","Suggested lighting"),lights:t("Todas las luces (light.*)","All lights (light.*)"),
      switches:t("Todos los relés e interruptores (switch.*)","All relays and switches (switch.*)"),
      all:t("Todas las entidades compatibles","All compatible entities")};
  }
  candidateMatches(k,scope,meta=this.candidateMetadata(k)) {
    if(!this.isLamp(k))return false;
    return scope==="all"||scope==="lights"&&k.startsWith("light.")||scope==="switches"&&k.startsWith("switch.")||scope==="recommended"&&meta.recommended;
  }
  candidateOptions(cfg,scope="recommended") {
    const ignored=new Set(cfg.discovery?.ignored||[]);
    return Object.fromEntries(Object.keys(this.h.states)
      .filter(k=>!cfg.lights[k]&&!ignored.has(k)&&this.candidateMatches(k,scope))
      .sort((a,b)=>this.candidateMetadata(b).score-this.candidateMetadata(a).score||
        (this.h.states[a].attributes.friendly_name||a).localeCompare(this.h.states[b].attributes.friendly_name||b))
      .map(k=>[k,this.h.states[k].attributes.friendly_name||k]));
  }
  candidatePicker(parent,cfg,obj,key,title,scope={value:"recommended"}) {
    const t=this.t.bind(this);
    const holder=this.node(parent,"div",null,"candidate-picker");
    const filters=this.field(holder,scope,"value",t("Mostrar candidatos","Show candidates"),this.candidateScopes());
    filters.dataset.field="candidate-scope";
    const choices=this.field(holder,obj,key,title,{"":"—",...this.candidateOptions(cfg,scope.value)});
    const note=this.node(holder,"small",t("Los demás dispositivos están ocultos por defecto. Muestra otros candidatos para elegirlos expresamente.","Other devices are hidden by default. Show other candidates to choose them explicitly."));
    const refresh=()=>{
      const options=this.candidateOptions(cfg,scope.value);
      choices.replaceChildren(new Option("—",""),...Object.entries(options).map(([k,v])=>new Option(v,k)));
      if(!Object.hasOwn(options,obj[key]))obj[key]="";
      choices.value=obj[key];
      note.textContent=scope.value==="recommended"?t("Los demás dispositivos están ocultos por defecto. Muestra otros candidatos para elegirlos expresamente.","Other devices are hidden by default. Show other candidates to choose them explicitly."):t("Comprueba que el dispositivo controla iluminación antes de añadirlo. No se autorizará automáticamente.","Check that the device controls lighting before adding it. It will not be authorized automatically.");
    };
    filters.oninput=()=>{scope.value=filters.value;refresh()};
    choices.oninput=()=>{obj[key]=choices.value};
    refresh();
    return choices;
  }
  lampModes(id) {
    return id?.startsWith("switch.")?["onoff"]:this.h.states[id]?.attributes?.supported_color_modes;
  }
  detectInput(add, only) {
    this.stopDetection?.();
    const t=this.t.bind(this), dialog=this.node(this.root,"dialog");
    dialog.setAttribute("aria-label",t("Detectar entrada","Detect input"));
    this.node(dialog,"h2",t("Detectar entrada","Detect input"));
    this.node(dialog,"p",t("Pulsa el botón o cambia el interruptor. El detector solo escucha. Las reglas ya activas siguen funcionando.",
      "Press the button or flip the switch. Detection only listens. Existing rules remain active."));
    const status=this.node(dialog,"p");
    status.setAttribute("role","status");
    const best=this.node(dialog,"div"), other=this.node(dialog,"details");
    this.node(other,"summary",t("Otros eventos y detalles técnicos","Other events and technical details"));
    const list=this.node(other,"div"), seen=new Set();
    const names=new Map([["single_push",t("Pulsación simple","Single press")],["double_push",t("Pulsación doble","Double press")],
      ["triple_push",t("Pulsación triple","Triple press")],["long_push",t("Pulsación larga","Long press")]]);
    const deadline=Date.now()+30000;
    const clock=setInterval(()=>{status.textContent=t("Escuchando","Listening")+" · "+Math.max(0,Math.ceil((deadline-Date.now())/1000))+" s"},1000);
    this.button(dialog,t("Volver a detectar","Detect again"),()=>{stop();this.detectInput(add,only)});
    const stop=()=>{
      if(this.stopDetection!==stop)return;
      clearInterval(clock);
      clearTimeout(timer);
      this.captureInput=null;
      this.stopDetection=null;
      dialog.remove();
    };
    this.button(dialog,t("Cerrar","Close"),stop);
    dialog.onclose=stop;
    dialog.oncancel=stop;
    this.stopDetection=stop;
    const timer=setTimeout(()=>{
      clearInterval(clock);
      this.captureInput=null;
      status.textContent=t("Escucha finalizada. Puedes elegir un resultado o cerrar y repetir.",
        "Listening ended. Choose a result or close and retry.");
    },30000);
    status.textContent=t("Escuchando durante 30 segundos…","Listening for 30 seconds…");
    this.captureInput=(before,after)=>{
      if(!before || !after || before===after)return;
      for(const [entity,s] of Object.entries(after)){
        if(only && entity!==only)continue;
        const old=before[entity];
        if(!old || old.state===s.state || [old,s].some(x=>x.attributes?.restored ||
          ["unknown","unavailable",""].includes(x.state)))continue;
        let kind="event",gesture="";
        if(entity.startsWith("event."))gesture=s.attributes?.event_type;
        else if(/^(binary_sensor|input_boolean|switch|sensor)\./.test(entity) &&
          ["on","off"].includes(old.state) && ["on","off"].includes(s.state))
          kind=s.state==="on"?"rise":"fall";
        else if(entity.startsWith("sensor.") && (only || /single|double|triple|long|push|click|press|hold|release/i.test(s.state)))gesture=s.state;
        else continue;
        if(kind==="event"&&!gesture)continue;
        const label=entity+" · "+(gesture || (kind==="rise"?"OFF → ON":"ON → OFF"));
        if(seen.has(label)||seen.size>=30)continue;
        seen.add(label);
        const bound=this.data.cfg.inputs?.find(b=>b.entity===entity&&(b.kind===kind||b.kind==="change"&&kind!=="event")&&(kind!=="event"||b.gesture===gesture));
        const technical=/heartbeat|keep_?alive/i.test(entity)||["btn_up","btn_down"].includes(gesture);
        if(!technical || only && !gesture){
          const name=s.attributes?.friendly_name||entity;
          const title=name+" · "+(names.get(gesture)||gesture||(kind==="rise"?"OFF → ON":"ON → OFF"));
          const card=this.node(best,"div");
          const known=names.has(gesture);
          if(known)best.prepend(card);
          this.node(card,known?"strong":"p",title);
          if(bound)this.node(card,"small"," · "+(bound.effect||bound.target||bound.id));
          if(add)this.button(card,known?t("Usar este gesto","Use this gesture"):t("Usar entrada","Use input"),()=>{stop();add({entity,kind,gesture})});
        }
        if(bound)this.node(list,"p",label+" → "+bound.command+" · "+(bound.effect||bound.target||bound.id));
        if(!add){if(!bound)this.node(list,"p",label+" · "+t("Sin asignar","Unassigned"));continue}
        const choice=this.button(list,t("Usar","Use")+" · "+label,()=>{
          stop();add({entity,kind,gesture});
        });
        choice.style.cssText="display:block;max-width:100%;overflow-wrap:anywhere;white-space:normal;height:auto";
      }
    };
    dialog.showModal();
  }
  showLux(el,b) {
    const t=this.t.bind(this), v=this.data.input_lux?.[b.id];
    const raw=this.h.states[b.meter]?.state;
    const current=raw && Number(raw)>=0 && Number.isFinite(Number(raw)) ? raw+" lx" : t("Sin lectura","No reading");
    const settings=[b.meter,b.lux,b.clear_lux??b.lux,b.dwell??0,b.missing_lux??"block"];
    const active=v && JSON.stringify(v.settings)===JSON.stringify(settings);
    el.textContent=current+" · "+(!active?t("Pendiente de guardar","Save to evaluate"):
      (v.dark?t("Permite encender","On allowed"):t("Encendido bloqueado","On blocked"))+
      (v.until?" · "+t("Cambio en ","Change in ")+Math.max(0,Math.ceil(v.until-Date.now()/1000))+" s":""));
  }
  async refreshLux() {
    const nodes=this.root.querySelectorAll("[data-lux-reading]");
    if(!nodes.length || this.luxReading || this.busy || !this.h?.callWS)return;
    const data=this.data;
    this.luxReading=true;
    try {
      const result=await this.h.callWS({type:"global_lighting_manager/control",entry:this.entry,op:"lux"});
      if(data===this.data && result.entry===this.entry){
        data.input_lux=result.input_lux;
        nodes.forEach(el=>this.showLux(el,el.binding));
      }
    } catch { nodes.forEach(el=>el.textContent=this.t("Sin conexión","Disconnected")); }
    finally {this.luxReading=false;}
  }
  luxReadingRow(parent,b) {
    const el=this.node(parent,"small");
    el.dataset.luxReading=b.id;
    el.binding=b;
    this.showLux(el,b);
    return el;
  }
  pick(input, key) {
    const t = this.t.bind(this),
      dialog = this.node(this.root, "dialog");
    dialog.setAttribute("aria-label", t("Buscar entidad", "Find entity"));
    const search = this.node(dialog, "input");
    search.type = "search";
    search.placeholder = t("Nombre o ID de entidad", "Name or entity ID");
    this.button(dialog, t("Cerrar", "Close"), () => dialog.close());
    const results = this.node(dialog, "div");
    const normalize = (s) =>
      s
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    const allowed = {
      trigger: [
        "binary_sensor",
        "sensor",
        "input_boolean",
        "person",
        "device_tracker",
        "calendar",
        "cover",
        "sun",
      ],
      calendar: ["calendar"],
      guard: ["binary_sensor", "sensor", "input_boolean"],
      contact: ["sensor"],
    }[key];
    const entities = Object.entries(this.h.states)
      .filter(([id]) => !allowed || allowed.includes(id.split(".")[0]))
      .map(([id, s]) => [id, s.attributes.friendly_name || id, s.state]);
    search.oninput = () => {
      results.replaceChildren();
      const words = normalize(search.value).trim().split(/\s+/);
      for (const [id, name, state] of entities
        .filter(([id, name]) =>
          words.every((w) => normalize(name + " " + id).includes(w)),
        )
        .slice(0, 50)) {
        const button = this.button(results, name, () => {
          input.value = id;
          input.dispatchEvent(new Event("input", { bubbles: true }));
          dialog.close();
        });
        this.node(button, "small", id + " · " + state);
      }
      if (results.childElementCount === 50)
        this.node(
          results,
          "small",
          t(
            "Primeros 50 resultados. Escribe para filtrar.",
            "First 50 results. Type to filter.",
          ),
        );
      if (!results.childElementCount)
        this.node(results, "p", t("Sin resultados", "No results"));
    };
    dialog.onclose = () => {
      dialog.remove();
      input.focus();
    };
    search.oninput();
    dialog.showModal();
    search.focus();
  }
  describe(node) {
    const t = this.t.bind(this);
    if (node.items) {
      const join = node.op === "and" ? t(" y ", " and ") : t(" o ", " or ");
      return (
        (node.op === "not" ? t("Ninguna de ", "None of ") : "") +
        "(" +
        node.items.map((n) => this.describe(n)).join(join) +
        ")"
      );
    }
    if (node.op === "clock")
      return t("entre ", "between ") + node.from + t(" y ", " and ") + node.to;
    const name =
      this.h.states[node.entity]?.attributes.friendly_name ||
      node.entity ||
      "…";
    if (node.op === "last_on")
      return (
        name +
        t(" lleva al menos ", " last turned on at least ") +
        node.seconds +
        t(" s desde el último on", " s ago")
      );
    return (
      name +
      (node.attribute ? " · " + node.attribute : "") +
      " " +
      { eq: "=", ne: "≠", lt: "<", gt: ">", le: "≤", ge: "≥" }[node.op] +
      " " +
      node.value +
      (node.seconds
        ? t(" con estado estable durante ", " with stable state for ") +
          node.seconds +
          " s"
        : "")
    );
  }
  trace(parent, node, values, current) {
    const t = this.t.bind(this);
    let i = 0;
    const visit = (n, depth) => {
      const result = values[i++];
      const status =
        result == null
          ? t("Sin datos", "Unknown")
          : result
            ? t("Se cumple", "Met")
            : t("No se cumple", "Unmet");
      const title = n.items
        ? {
            and: t("Todas", "All"),
            or: t("Alguna", "Any"),
            not: t("Ninguna", "None"),
          }[n.op]
        : this.describe(n);
      const row = this.node(parent, "div", null, "check");
      row.style.marginInlineStart = Math.min(depth, 5) * 10 + "px";
      this.node(row, "strong", status + " · ", result ? "met" : "muted");
      this.node(row, "span", title);
      if (current && n.entity && n.op !== "last_on") {
        const s = this.h.states[n.entity];
        const value = n.attribute ? s?.attributes[n.attribute] : s?.state;
        this.node(
          row,
          "small",
          t("Valor actual · ", "Current value · ") +
            String(value ?? "—").slice(0, 120),
        );
      }
      n.items?.forEach((child) => visit(child, depth + 1));
    };
    visit(node, 0);
  }
  async preview() {
    if (!this.isConnected || this.page !== "effects") return;
    const panel = this.root.querySelector("details.effect[open]");
    if (!panel?.effect || this.checking || !panel.querySelector(".evaluation"))
      return;
    const e = panel.effect,
      output = panel.querySelector(".evaluation"),
      t = this.t.bind(this);
    const signature = JSON.stringify(e);
    const trigger = this.h.states[e.trigger];
    const name = trigger?.attributes.friendly_name || e.trigger;
    const event = e.kind === "event";
    const text = !e.trigger
      ? event
        ? t("Falta la entidad", "Missing entity")
        : t("Activación manual", "Manual activation")
      : (event ? t("Mientras ", "While ") : t("Cuando ", "When ")) +
        name +
        (event ? t(" esté en ", " is ") : t(" pase a ", " changes to ")) +
        e.match +
        (e.conditions.items?.length
          ? t(" y se cumpla ", " and ") + this.describe(e.conditions)
          : "");
    const timing = event
      ? t("Retardos de inicio y fin · ", "Start and stop delays · ") +
        (e.delay_on || 0) +
        " s / " +
        (e.delay_off || 0) +
        " s"
      : e.duration
        ? e.duration + " min"
        : t("Sin límite", "Unlimited");
    const summary =
      text +
      " · " +
      timing +
      (e.release && !event
        ? t(" · Cancelar al salir", " · Cancel on exit")
        : "");
    if (output.signature !== signature) output.replaceChildren();
    output.signature = signature;
    const content = document.createElement("div");
    this.node(content, "strong", summary);
    if (!e.enabled) this.node(content, "small", t("Deshabilitada", "Disabled"));
    if (e.trigger)
      this.node(
        content,
        "small",
        t("Estado actual · ", "Current state · ") + (trigger?.state ?? "—"),
      );
    if (e.conditions.items?.length || e.conditions.op !== "and") {
      if (!output.childElementCount)
        output.textContent = t("Evaluando…", "Checking…");
      this.checking = true;
      try {
        const values = await this.h.callWS({
          type: "global_lighting_manager/control",
          entry: this.entry,
          op: "preview",
          value: e.conditions,
        });
        this.trace(content, e.conditions, values, true);
      } catch (error) {
        this.node(
          content,
          "small",
          t(
            "No se pudieron evaluar las condiciones · ",
            "Cannot evaluate conditions · ",
          ) + (error.message || error),
        );
      } finally {
        this.checking = false;
      }
    }
    if (
      signature === JSON.stringify(e) &&
      output.isConnected &&
      output.textContent !== content.textContent
    )
      output.replaceChildren(content);
  }
  tick(root = this.root) {
    if (this.page === "effects") this.preview();
    for (const el of root.querySelectorAll("time[data-end]")) {
      const n = Math.max(
        0,
        Math.min(
          Math.round(Number(el.dataset.limit)),
          Math.ceil(Number(el.dataset.end) - Date.now() / 1000),
        ),
      );
      const parts = [Math.floor(n / 60) % 60, n % 60];
      if (n >= 3600) parts.unshift(Math.floor(n / 3600));
      el.textContent = parts.map((v) => String(v).padStart(2, "0")).join(":");
    }
  }
  t(es, en) {
    return this.h.language?.startsWith("es") ? es : en;
  }
  async request(op = "read", key, value, grants) {
    if (this.busy && !(op === "mode" && ["observe", "inhibited"].includes(key)))
      return;
    this.inflight = (this.inflight || 0) + 1;
    this.busy = true;
    const seq = (this.requestSeq = (this.requestSeq || 0) + 1);
    try {
      const data = await this.h.callWS({
        type: "global_lighting_manager/control",
        entry: this.entry,
        op,
        key,
        value,
        ...(grants ? {grants} : {}),
      });
      if (seq !== this.requestSeq) return;
      if (
        op === "read" &&
        this.dirty &&
        this.entry === this.data?.entry &&
        !this.discarding
      )
        return;
      if (
        this.page === "effects" &&
        data.cfg &&
        !this.discarding &&
        (op === "read" || op === "session") &&
        this.data?.entry === data.entry
      ) {
        if (this.dirty) return;
        if (data.revision === this.data.revision) {
          this.data.state = data.state;
          this.data.status = data.status;
          this.refreshActionButtons();
          return;
        }
      }
      this.discarding = false;
      if (this.entry !== data.entry) {
        this.lightFilter = null;
        this.showAllActions = false;
      }
      const current = this.root.querySelector(".viewport > .page-content");
      const refresh =
        current &&
        ["log", "summary"].includes(this.page) &&
        !this.dirty &&
        data.cfg &&
        this.data?.entry === data.entry &&
        JSON.stringify(this.data.entries) === JSON.stringify(data.entries);
      this.data = data;
      this.savedConfig = JSON.stringify(data.cfg);
      this.entry = data.entry;
      this.dirty = false;
      if (refresh) this.refreshContent(current);
      else this.draw();
    } catch (error) {
      const t=this.t.bind(this);
      const errors={
        "configuration changed":t("Otra sesión cambió la configuración. Descarga el borrador en Copias y recarga antes de continuar.","Settings changed elsewhere. Download your draft in Backups and reload."),
        journal:t("Historial: elige entre 1 y 90 días y entre 1 y 3000 registros.","Choose 1–90 days and 1–3000 records."),
        input_duplicate:t("Hay dos asociaciones para el mismo gesto o cambio.","Duplicate gesture or edge."),
        input_source:t("Revisa la entidad y el gesto exacto de la entrada.","Check the input entity and gesture."),
        input_scene:t("Elige una escena común a los destinos.","Choose a scene shared by all targets."),
        review_permissions:t("Ha cambiado la previsión. Revisa de nuevo los permisos.","Forecast changed. Review permissions again."),
        input_action:t("Selecciona una acción existente.","Select an existing action."),
        input_lux:t("Revisa el sensor, el umbral superior (≥ inferior) y la espera de 0 a 3600 s.","Check sensor, upper threshold (≥ lower) and delay (0–3600 s)."),
        time:this.hourError(),"HH:MM":this.hourError(),
        Calendar:t("Selecciona una entidad de calendario válida.","Select a valid calendar."),
        "clock order":t("Revisa el orden de las horas y los días de aplicación.","Check the time and day order."),
        "Date range":t("La fecha final debe ser igual o posterior al inicio.","End must be on or after start."),
        "Priority 1–100":t("La prioridad debe estar entre 1 y 100.","Priority must be between 1 and 100."),
      };
      this.notice(errors[error.message] || (op==="save"?t("No se pudo guardar. Revisa los datos. ","Save failed. Check your settings. "):"")+(error.message||String(error)));
    } finally {
      this.busy = --this.inflight > 0;
    }
  }
  actionLabel(effect, session) {
    if (session) return this.t("Cancelar", "Cancel");
    return effect.kind === "event"
      ? this.t("Probar 30 s", "Test 30 s")
      : this.t("Activar", "Start");
  }
  refreshActionButtons() {
    for (const button of this.root.querySelectorAll(".run-effect")) {
      const key = button.dataset.effect;
      const effect = this.data.cfg.effects[key];
      if (!effect) {
        button.disabled = true;
        continue;
      }
      const session = this.data.state.sessions?.[key];
      const label = this.actionLabel(effect, session);
      button.disabled = this.dirty || !effect.enabled;
      button.title = this.dirty
        ? this.t(
            "Guarda o descarta antes de actuar.",
            "Save or discard before controlling.",
          )
        : "";
      button.setAttribute("aria-label", label + " · " + effect.name);
      button.classList.toggle("active", !!session);
      button.textContent = label;
      if (session?.end) {
        button.append(" · ");
        const clock = this.node(button, "time");
        clock.dataset.end = session.end;
        clock.dataset.limit = session.end - (session.start ?? 0);
      }
    }
  }
  updateDraft() {
    this.dirty = JSON.stringify(this.data.cfg) !== this.savedConfig;
    const footer = this.root.querySelector("footer");
    if (footer) footer.hidden = !this.dirty;
    if (this.page === "effects") this.refreshActionButtons();
    this.notice("");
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
    if([this.t("＋ Asociación","＋ Binding"),this.t("Duplicar gesto","Copy gesture"),this.t("+ Nueva zona","+ New zone"),this.t("+ Nuevo grupo","+ New group"),this.t("＋ Perfil","＋ Profile"),this.t("＋ Nueva programación","＋ New schedule"),this.t("＋ Escena","＋ Scene"),this.t("+ Nueva acción","+ New action")].includes(text))b.classList.add("level-intermediate");
    if([this.t("Duplicar entrada","Duplicate input"),this.t("Sustituir entrada","Replace input")].includes(text))b.classList.add("level-advanced");
    b.onclick = fn;
    return b;
  }
  field(parent, obj, key, title, options, change) {
    const label = this.node(parent, "label", title);
    const input = this.node(label, options ? "select" : "input");
    if(["tolerance","floor","priority","delay_on","delay_off","restart","interruptible","display_order","clear_lux","dwell","missing_lux"].includes(key))label.classList.add("level-advanced");
    if(["transition","exclude_global"].includes(key))label.classList.add("level-intermediate");
    input.glmObject=obj;
    input.dataset.field=key;
    if(key==="value"&&obj.trigger==="time") input.onblur=()=>{
      const v=input.value.trim().replace(/^(\d):/,"0$1:");
      if(v!==input.value){input.value=v;input.dispatchEvent(new Event("input",{bubbles:true}))}
      if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) this.showError(input,this.hourError(),false);
    };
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
    if (
      ["guard", "trigger", "contact", "entity", "calendar"].includes(key) &&
      input.type === "text"
    ) {
      input.setAttribute("list", "entities");
      const picker = this.button(parent, this.t("Buscar", "Find"), () =>
        this.pick(input, key),
      );
      picker.setAttribute(
        "aria-label",
        this.t("Buscar entidad", "Find entity"),
      );
    }
    input.oninput = () => {
      obj[key] =
        input.type === "checkbox"
          ? input.checked
          : input.type === "number"
            ? input.valueAsNumber
            : input.value;
      if(!input.closest(".glm-guide"))this.updateDraft();
      change?.(obj[key]);
    };
    return input;
  }
  appearance(parent, item, heading) {
    const updateIcon = () => {
      let icon = heading.querySelector("ha-icon");
      if (!item.icon) {
        icon?.remove();
        return;
      }
      if (!icon) {
        icon = document.createElement("ha-icon");
        icon.setAttribute("aria-hidden", "true");
        icon.style.setProperty("--mdc-icon-size", "20px");
        icon.style.marginInlineEnd = "6px";
        heading.prepend(icon);
      }
      icon.setAttribute("icon", item.icon);
      icon.style.color = item.icon_color || "";
    };
    updateIcon();
    const t = this.t.bind(this);
    const group = this.node(parent, "div", null, "appearance");
    const fallback = this.field(
      group,
      item,
      "icon",
      t("Icono MDI", "MDI icon"),
    );
    fallback.placeholder = "mdi:lightbulb";
    fallback.addEventListener("input", updateIcon);
    const mount = () => {
      const native = customElements.get("ha-icon-picker");
      if (!native && !customElements.get("ha-form")) return;
      const picker = this.node(group, native ? "ha-icon-picker" : "ha-form");
      group.prepend(picker);
      picker.hass = this.h;
      if (native) {
        picker.label = t("Icono", "Icon");
        picker.value = item.icon || "";
      } else {
        picker.schema = [{ name: "icon", selector: { icon: {} } }];
        picker.data = { icon: item.icon || "" };
        picker.computeLabel = () => t("Icono", "Icon");
      }
      fallback.parentElement.hidden = true;
      picker.addEventListener("value-changed", (event) => {
        item.icon =
          (native ? event.detail.value : event.detail.value?.icon) || "";
        updateIcon();
        if (!native) picker.data = { icon: item.icon };
        this.updateDraft();
      });
    };
    if (customElements.get("ha-icon-picker") || customElements.get("ha-form"))
      mount();
    else if (window.loadCardHelpers) {
      this.iconLoader ??= window
        .loadCardHelpers()
        .then(async (helpers) => {
          const card = helpers.createCardElement({
            type: "button",
            entity: "sun.sun",
          });
          await card.constructor.getConfigElement?.();
        })
        .catch(() => {});
      this.iconLoader.then(mount);
    }
    const label = this.node(group, "label", t("Color del icono", "Icon color"));
    const color = this.node(label, "input");
    color.type = "color";
    color.value = item.icon_color || "#03a9f4";
    const refreshColor = glmColorEditor(color, () => color.oninput());
    const reset = this.button(group, t("Usar tema", "Use theme"), () => {
      delete item.icon_color;
      color.value = "#03a9f4";
      refreshColor();
      updateIcon();
      reset.disabled = true;
      this.updateDraft();
    });
    reset.disabled = !item.icon_color;
    color.oninput = () => {
      item.icon_color = color.value;
      updateIcon();
      reset.disabled = false;
      this.updateDraft();
    };
  }
  sceneLine(parent, icon, color, text) {
    const line = this.node(parent, "small");
    if (icon || color) {
      const glyph = this.node(line, "ha-icon");
      glyph.setAttribute("icon", icon || "mdi:palette-outline");
      glyph.style.color = color || "var(--state-icon-color, currentColor)";
      glyph.style.setProperty("--mdc-icon-size", "18px");
      line.append(" ");
    }
    line.append(text);
  }
  card(parent, title) {
    const box = this.node(parent, "section", null, "glm-card");
    this.node(box, "h3", title);
    return box;
  }
  redraw() {
    this.updateDraft();
    this.draw();
  }
  uid() {
    return "g" + crypto.getRandomValues(new Uint32Array(2)).join("_");
  }
  validAlias(item, items) {
    return item.alias.trim() && item.alias.length <= 80 &&
      item.value !== item.required &&
      !["", "unknown", "unavailable", "no disponible", "desconocido"].includes(
        item.value.trim().toLowerCase()
      ) && !items.some(x => x !== item && x.entity === item.entity &&
        x.required === item.required && x.value === item.value);
  }
  planning(mode) {
    const t = this.t.bind(this),
      data = this.data,
      cfg = data.cfg,
      zone = this.h.config?.time_zone;
    const dialog = this.node(this.root, "dialog", null, "planner");
    dialog.onclose = () => dialog.remove();
    const head = this.node(dialog, "div", null, "plan-head");
    this.button(head, t("Cerrar", "Close"), () => dialog.close());
    const support = mode === "support",
      explain = mode === "why";
    const title = support
      ? t("Diagnóstico anonimizado", "Anonymized diagnostics")
      : explain
        ? t("Selección de programación", "Schedule selection")
        : t("Calendario de escenas", "Scene calendar");
    dialog.setAttribute("aria-label", title);
    this.node(head, "h2", title);
    const tools = this.node(dialog, "div", null, "plan-tools");
    const dayOf = (stamp) =>
      new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(stamp);
    const clock = new Intl.DateTimeFormat(this.h.language, {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    const today = dayOf(Date.now());
    const field = (label, kind) => {
      const el = this.node(this.node(tools, "label", label), "input");
      el.type = kind;
      el.value = today;
      return el;
    };
    const start = field(
      support ? t("Desde", "From") : t("Inicio de semana", "Week starting"),
      "date",
    );
    const end = support ? field(t("Hasta inclusive", "Through"), "date") : null;
    const status = this.node(dialog, "p");
    status.setAttribute("role", "status");
    const out = this.node(dialog, "article");
    const name = (k) => this.h.states[k]?.attributes?.friendly_name || k;
    const filters = {};
    const select = (key, label, options) => {
      const box = this.node(this.node(tools, "label", label), "select");
      box.add(new Option(t("Todos", "All"), ""));
      for (const [id, n] of options) box.add(new Option(n, id));
      filters[key] = box;
      box.onchange = render;
    };
    let result,
      seq = 0;
    const describe = (r) => {
      if (r.items) {
        if (r.items.length === 1 && r.op !== "not") return describe(r.items[0]);
        const label = {
          or: t("Basta una condición", "Any condition suffices"),
          and: t("Deben cumplirse todas", "All conditions required"),
          not: t("Ninguna debe cumplirse", "None may match"),
        }[r.op];
        return label + " (" + r.items.map(describe).join(" · ") + ")";
      }
      if (r.mode === "weekly") {
        const days = r.days.map(
          (i) =>
            t(
              "lunes martes miércoles jueves viernes sábado domingo",
              "Monday Tuesday Wednesday Thursday Friday Saturday Sunday",
            ).split(" ")[i],
        );
        return (
          (r.result
            ? t("El día coincide con ", "Day matches ")
            : t("El día queda fuera de ", "Day is outside ")) +
          days.join(t(" o ", " or "))
        );
      }
      if (r.mode === "date")
        return (
          (r.result
            ? t("La fecha coincide con ", "Date matches ")
            : t("La fecha queda fuera de ", "Date is outside ")) +
          r.start +
          (r.until ? " – " + r.until : "") +
          (r.annual ? t(" cada año", " yearly") : "")
        );
      const action =
        r.found == null
          ? t("Sin acceso", "Unavailable")
          : r.found
            ? t("Hay un evento coincidente", "Matching event found")
            : t("Sin eventos coincidentes", "No matching events");
      const match = {
        contains: t("contiene", "contains"),
        prefix: t("empieza por", "starts with"),
        suffix: t("termina en", "ends with"),
        exact: t("coincide exactamente", "exact match"),
      }[r.match];
      return (
        action +
        " · " +
        name(r.calendar) +
        " · " +
        r.day +
        (r.eve ? t(" (día siguiente)", " (next day)") : "") +
        (match ? t(" · filtro de título ", " · title filter ") + match : "") +
        (r.absent
          ? t(
              " · se requiere ausencia de eventos coincidentes",
              " · requires no matching events",
            )
          : "")
      );
    };
    const why = (parent, pid, d) => {
      const item = result.choices[pid]?.[d];
      if (!item) return;
      const box = this.node(parent, "details");
      this.node(
        box,
        "summary",
        d +
          " · " +
          (item.winner || t("Predeterminada", "Default")) +
          (item.uncertain ? " ⚠" : ""),
      );
      for (const c of item.candidates) {
        const reason = !c.enabled
          ? t("Deshabilitada", "Disabled")
          : c.selected
            ? t("Se aplica", "Selected")
            : c.rule.result == null
              ? t("Faltan datos", "Missing data")
              : !c.rule.result
                ? t("No cumple las condiciones", "Conditions not met")
                : t(
                    "Otra programación tiene preferencia por tipo, prioridad u orden",
                    "Another schedule takes precedence by type, priority or order",
                  );
        this.node(
          box,
          "p",
          c.name +
            " · " +
            reason +
            (c.enabled
              ? " · " +
                (c.priority
                  ? t("Prioridad ", "Priority ") + c.priority
                  : t("Semanal", "Weekly")) +
                " · " +
                describe(c.rule)
              : ""),
        );
      }
      if (!item.winner)
        this.node(
          box,
          "small",
          t(
            "Se aplica la predeterminada porque ninguna alternativa activa ha coincidido.",
            "The default applies because no enabled alternative matched.",
          ),
        );
    };
    const render = () => {
      if (!result) return;
      out.replaceChildren();
      const f = Object.fromEntries(
        Object.entries(filters).map(([k, v]) => [k, v.value]),
      );
      const keys = Object.keys(cfg.lights).filter(
        (k) =>
          (!f.light || k === f.light) &&
          (!f.profile || cfg.lights[k].profile === f.profile) &&
          (!f.group || this.collectionMembers(cfg,"groups",f.group).includes(k)),
      );
      const warnings = new Set();
      const inspect = (r) => {
        if (r.items) r.items.forEach(inspect);
        else if (r.mode === "calendar" && r.found === null)
          warnings.add(name(r.calendar) + " (" + r.day + ")");
      };
      for (const pid of new Set(keys.map((k) => cfg.lights[k].profile))) {
        for (const item of Object.values(result.choices[pid] || {}))
          for (const c of item.candidates) if (c.enabled) inspect(c.rule);
      }
      status.textContent = t(
        "Previsión según ajustes guardados.",
        "Forecast from saved settings.",
      );
      if (warnings.size)
        this.node(
          out,
          "p",
          "⚠ " +
            t("Calendario inaccesible", "Calendar unavailable") +
            " · " +
            [...warnings].join(", "),
          "plan-warning",
        );
      if (!keys.length)
        this.node(
          out,
          "p",
          t(
            "Ninguna luz coincide con los filtros.",
            "No lights match the filters.",
          ),
        );
      if (explain) {
        for (const k of keys) {
          const pid = cfg.lights[k].profile,
            r = data.status[k] || {};
          this.node(
            out,
            "h3",
            name(k) + " · " + (cfg.profiles[pid]?.name || "—"),
          );
          this.node(
            out,
            "p",
            t(
              "Ahora · Programa / objetivo / real",
              "Now · Scheduled / target / actual",
            ) +
              " · " +
              [r.scheduled, r.level, r.actual]
                .map((v) => (v == null ? "—" : v + " %"))
                .join(" / ") +
              " · " +
              (cfg.effects[r.source]?.name || r.source || "—") +
              " · " +
              (r.gate || "—"),
          );
          const current = result.rows.find(
            (x) =>
              x.lights.includes(k) &&
              x.start <= Date.now() / 1000 &&
              x.end > Date.now() / 1000,
          );
          const dates = Object.keys(result.choices[pid] || {})
            .sort()
            .filter((d) => d >= (current?.origin || start.value));
          for (const d of dates.slice(0, 2)) why(out, pid, d);
        }
        return;
      }
      for (let i = 0; i < 7; i++) {
        const d = new Date(Date.parse(result.start) + i * 86400000)
          .toISOString()
          .slice(0, 10);
        const box = this.node(out, "details");
        box.open = i === 0;
        const dayRows = result.rows.filter(
          (x) =>
            dayOf(x.start * 1000) <= d &&
            dayOf(x.end * 1000 - 1) >= d &&
            x.lights.some((k) => keys.includes(k)),
        );
        const programs = [
          ...new Set(
            dayRows.map((r) => r.program || t("Predeterminada", "Default")),
          ),
        ];
        this.node(
          box,
          "summary",
          [
            new Intl.DateTimeFormat(this.h.language, {
              dateStyle: "full",
              timeZone: "UTC",
            }).format(Date.parse(d)),
            ...programs,
          ].join(" · "),
        );
        // Compare complete schedules independently of per-light target levels.
        const groups = new Map();
        for (const k of keys) {
          const rows = dayRows.filter((r) => r.lights.includes(k));
          const signature = JSON.stringify([
            cfg.lights[k].profile,
            rows.map((r) => [r.start, r.end, r.origin, r.program, r.scene]),
          ]);
          if (!groups.has(signature))
            groups.set(signature, {
              members: [],
              slots: rows.map((r) => ({ r, levels: new Map() })),
            });
          const group = groups.get(signature);
          group.members.push(k);
          rows.forEach((r, i) => {
            const levels = group.slots[i].levels;
            if (!levels.has(r.level)) levels.set(r.level, []);
            levels.get(r.level).push(k);
          });
        }
        for (const { members, slots } of groups.values()) {
          this.node(box, "strong", members.map(name).join(", "));
          const strip = this.node(box, "div", null, "strip");
          if (!slots.length)
            this.node(box, "small", t("Sin programación", "No schedule"));
          for (const { r, levels } of slots) {
            const intensity =
              levels.size === 1
                ? this.levelLabel(members,r.level)
                : [...levels]
                    .map(
                      ([level, lights]) =>
                        lights.map(name).join(", ") + " " + this.levelLabel(lights,level),
                    )
                    .join(" / ");
            const from =
              dayOf(r.start * 1000) < d
                ? "00:00"
                : clock.format(r.start * 1000);
            const to =
              dayOf(r.end * 1000) > d ? "24:00" : clock.format(r.end * 1000);
            const minutes = (s) =>
              Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
            const label =
              from +
              "–" +
              to +
              " · " +
              r.scene +
              " · " +
              intensity +
              " · " +
              r.profile +
              " · " +
              (r.program || t("Predeterminada", "Default")) +
              (r.uncertain ? " ⚠" : "");
            const bar = this.node(strip, "span");
            bar.style.flex = String(Math.max(1, minutes(to) - minutes(from)));
            bar.title = label;
            bar.style.background =
              levels.size === 1 && r.level === 0
                ? "var(--divider-color)"
                : r.color || "var(--primary-color)";
            const line = this.node(box, "div");
            const icon = this.node(line, "ha-icon");
            icon.icon = r.icon || "mdi:calendar-clock";
            icon.style.color = r.color || "var(--primary-color)";
            line.append(" " + label);
          }
        }
        const origins = new Set();
        for (const r of dayRows) {
          const id = r.pid + "/" + r.origin;
          if (!origins.has(id)) why(box, r.pid, r.origin);
          origins.add(id);
        }
      }
    };
    const load = async () => {
      const turn = ++seq,
        first = start.value;
      out.replaceChildren();
      out.scrollTop = 0;
      result = null;
      if (
        !first ||
        (support &&
          (!end.value ||
            end.value < first ||
            Date.parse(end.value) - Date.parse(first) > 30 * 86400000))
      ) {
        status.textContent = t(
          "Selecciona entre 1 y 31 días.",
          "Select 1–31 days.",
        );
        return;
      }
      status.textContent = t("Consultando…", "Loading…");
      try {
        const reply = await this.h.callWS({
          type: "global_lighting_manager/plan",
          entry: data.entry,
          op: support ? "support" : "week",
          start: first,
          ...(support ? { end: end.value } : {}),
        });
        if (!dialog.isConnected || turn !== seq) return;
        if (support) {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(
            new Blob([JSON.stringify(reply, null, 2)], {
              type: "application/json",
            }),
          );
          a.download = "glm-" + first + "-" + end.value + ".json";
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          status.textContent = "Recorder · " + reply.recorder;
        } else {
          result = { ...reply, start: first };
          render();
        }
      } catch {
        status.textContent = t(
          "No se pudo completar la consulta. Revisa las fechas y permisos.",
          "Check dates and permissions.",
        );
      }
    };
    if (support) {
      this.node(
        dialog,
        "p",
        t(
          "Descarga local. Revisa los horarios antes de compartir el archivo.",
          "Local download. Review times before sharing.",
        ),
      );
    } else {
      select(
        "light",
        t("Luz", "Light"),
        Object.keys(cfg.lights).map((k) => [k, name(k)]),
      );
      for (const [key, label] of [
        ["profile", t("Perfil", "Profile")],
        ["group", t("Grupo", "Group")],
      ])
        select(
          key,
          label,
          Object.entries(cfg[key + "s"] || {}).map(([k, v]) => [k, v.name]),
        );
      start.onchange = load;
    }
    if (mode === "week") {
      const move = (days) => {
        const date = new Date(
          (start.value || dayOf(Date.now())) + "T00:00:00Z",
        );
        date.setUTCDate(date.getUTCDate() + days);
        start.value = days
          ? date.toISOString().slice(0, 10)
          : dayOf(Date.now());
        load();
      };
      this.button(tools, t("Semana anterior", "Previous week"), () => move(-7));
      this.button(tools, t("Hoy", "Today"), () => move(0));
      this.button(tools, t("Semana siguiente", "Next week"), () => move(7));
    }
    this.button(
      tools,
      support
        ? t("Descargar JSON", "Download JSON")
        : t("Recalcular", "Refresh"),
      load,
    );
    dialog.append(status, out);
    dialog.showModal();
    if (!support) load();
  }
  matchField(parent,obj) {
    const t=this.t.bind(this);
    obj.match ??="contains";
    this.field(parent,obj,"match",t("Comparar título","Title match"),{
      contains:t("Contiene","Contains"),exact:t("Es exactamente","Equals"),
      prefix:t("Empieza por","Starts with"),suffix:t("Termina en","Ends with"),
    });
    this.field(parent,obj,"contains",t("Título (opcional)","Title (optional)"));
  }
  showError(input,message,focus=true) {
    if (!input) return this.notice(message);
    input.parentElement.querySelector(".field-error")?.remove();
    const label=this.node(input.parentElement,"small",message,"field-error");
    label.setAttribute("role","alert");
    input.setAttribute("aria-invalid","true");
    input.addEventListener("input",()=>{label.remove();input.removeAttribute("aria-invalid")},{once:true});
    if(!focus) return;
    if(input.closest(".page-content")&&input.closest(".level-intermediate,.level-advanced,.scene-levels,.scene-fades,.appearance,.blocks")){
      this.uiLevel="advanced";this.setAttribute("data-ui-level","advanced");
      this.root.querySelector(".glm-view select").value="advanced";
      this.describeLevel?.();
    }
    for(let n=input.parentElement;n;n=n.parentElement) if(n.tagName==="DETAILS") n.open=true;
    input.focus();
    input.scrollIntoView?.({block:"center"});
    this.notice(message);
  }
  validateScenes(cfg) {
    const t=this.t.bind(this);
    for(const p of Object.values(cfg.profiles)) for(const plan of [p,...(p.variants||[])]) {
      let last=-1,offset=0;
      const seen=new Set();
      for(const rule of plan.rules) {
        let msg,key="value";
        if(!rule.name?.trim()) {key="name";msg=t("Escribe un nombre de escena.","Enter a scene name.")}
        else if(!Number.isFinite(rule.level)||rule.level<0||rule.level>100) {
          key="level";msg=t("Introduce un porcentaje entre 0 y 100.","Enter a percentage from 0 to 100.");
        } else if(rule.trigger==="time") {
          rule.value=String(rule.value).trim().replace(/^(\d):/,"0$1:");
          if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(rule.value)) msg=this.hourError();
          else if(rule.enabled!==false) {
            const minutes=Number(rule.value.slice(0,2))*60+Number(rule.value.slice(3));
            const auto=!rule.day||rule.day==="auto";
            if(!auto) offset=rule.day==="next"?1:0;
            else if(minutes<last%1440) offset++;
            if(offset>1||minutes+offset*1440<=last||(auto&&seen.has(minutes)))
              msg=t("Revisa el orden de las horas y el día de aplicación.","Check time order and application day.");
            last=minutes+offset*1440;
            seen.add(minutes);
          }
        } else {
          const limit=rule.trigger.startsWith("sun")?720:90;
          if(!Number.isFinite(rule.value)||Math.abs(rule.value)>limit)
            msg=t("Introduce un valor entre ","Enter a value between ")+(-limit)+" … "+limit;
        }
        if(msg) {
          this.page="profiles";this.openPlan=plan;this.openRule=rule;this.draw();
          const input=[...this.root.querySelectorAll(".rule input")].find(el=>el.glmObject===rule&&el.dataset.field===key);
          this.showError(input,[p.name,plan===p?t("Predeterminada","Default"):plan.name,rule.name,msg].join(" · "));
          return false;
        }
      }
    }
    return true;
  }
  hourError() {
    return this.t("Introduce una hora entre 00:00 y 23:59.","Enter a time between 00:00 and 23:59.");
  }
  validCriteria(n) {
    if (n.mode === "weekly") return n.days.length > 0;
    if (n.mode === "calendar")
      return /^calendar\.[a-z0-9_]+$/.test(n.calendar || "");
    if (n.mode === "date")
      return !!n.start && (!n.until || n.annual || n.start <= n.until);
    return !!n.items?.length && n.items.every((x) => this.validCriteria(x));
  }
  scheduleCriteria(editor, plan, labels, names, friendly) {
    const t = this.t.bind(this);
    const calendar = (eve = false, absent = false) => ({
      mode: "calendar",
      calendar: "",
      contains: "",
      eve,
      absent,
    });
    const fold = this.node(editor, "details", null, "conditions-fold");
    fold.glmOwner = plan;
    const text = this.node(fold, "summary", null, "evaluation");
    const area = this.node(fold, "div", null, "criteria");
    const describe = (n, depth = 0) => {
      if (n.mode === "weekly") {
        const days = n.days.map((i) =>
          t("es", "en") === "es"
            ? "los " + names[i].toLowerCase() + (i >= 5 ? "s" : "")
            : names[i] + "s",
        );
        return new Intl.ListFormat(t("es", "en"), {
          type: "disjunction",
        }).format(days);
      }
      if (n.mode === "calendar") {
        const when = n.eve ? t("mañana", "tomorrow") : t("hoy", "today");
        const match = {
          exact: t("sea", "equals"),
          prefix: t("empiece por", "starts with"),
          suffix: t("termine en", "ends with"),
          contains: t("contenga", "contains"),
        };
        if (
          !n.absent &&
          !n.contains &&
          /^(festivos? |holidays? )/i.test(friendly(n.calendar) + " ")
        )
          return (
            t(
              "cuando " + when + " es festivo según ",
              "when " + when + " is a holiday in ",
            ) + friendly(n.calendar)
          );
        return (
          t("cuando ", "when ") +
          when +
          (n.absent
            ? t(" no hay eventos en ", " has no events in ")
            : t(" hay eventos en ", " has events in ")) +
          friendly(n.calendar) +
          (n.contains
            ? t(" cuyo título ", " whose title ") +
              (match[n.match] || match.contains) +
              " «" +
              n.contains +
              "»"
            : "")
        );
      }
      if (n.mode === "date")
        return (
          (n.until
            ? t("del ", "from ") + n.start + t(" al ", " through ") + n.until
            : t("el ", "on ") + n.start) +
          (n.annual ? t(" cada año", " every year") : "")
        );
      if (n.items.length === 1 && n.op !== "not")
        return describe(n.items[0], depth);
      const parts = n.items.flatMap((child) =>
        n.op === "or" && child.mode === "weekly"
          ? child.days.map((day) => describe({ mode: "weekly", days: [day] }))
          : [describe(child, depth + 1)],
      );
      if (n.op === "not")
        return (
          t(
            "si no se cumple ninguna de estas condiciones",
            "if none of these conditions apply",
          ) +
          " (" +
          parts.join(" · ") +
          ")"
        );
      const phrase = new Intl.ListFormat(t("es", "en"), {
        type: n.op === "and" ? "conjunction" : "disjunction",
      }).format(parts);
      return depth ? "(" + phrase + ")" : phrase;
    };
    const update = () => {
      text.textContent =
        t("Condiciones · ", "Conditions · ") +
        (this.validCriteria(plan.criteria)
          ? t("Se aplica ", "Applies ") + describe(plan.criteria) + "."
          : t(
              "Completa cada condición y añade al menos una regla por grupo.",
              "Complete each condition and add at least one rule per group.",
            ));
    };
    fold.addEventListener("toggle", update);
    area.addEventListener("change", update);
    const render = () => {
      area.replaceChildren();
      group(area, plan.criteria, 0);
      update();
    };
    const edit = () => {
      this.updateDraft();
      render();
    };
    const group = (parent, g, depth) => {
      const section = this.node(parent, "section");
      this.field(section, g, "op", t("Condiciones", "Conditions"), {
        and: t("Se cumplen todas", "All match"),
        or: t("Se cumple al menos una", "Any match"),
        not: t("No se cumple ninguna", "None match"),
      });
      g.items.forEach((n, i) => {
        const row = this.node(section, "div", null, "criterion");
        if (n.mode === "weekly") {
          const week = this.node(row, "div", null, "week");
          names.forEach((name, k) => {
            const b = this.button(week, labels[k], () => {
              n.days = n.days.includes(k)
                ? n.days.filter((d) => d !== k)
                : [...n.days, k].sort();
              edit();
            });
            b.setAttribute("aria-label", name);
            b.setAttribute("aria-pressed", String(n.days.includes(k)));
          });
        } else if (n.mode === "calendar") {
          this.field(row, n, "calendar", t("Calendario", "Calendar"));
          this.matchField(row, n);
          this.field(
            row,
            n,
            "eve",
            t("Consultar día siguiente", "Check next day"),
          );
          this.field(
            row,
            n,
            "absent",
            t("Sin evento coincidente", "No matching event"),
          );
        } else if (n.mode === "date") {
          this.field(row, n, "start", t("Desde", "From")).type = "date";
          this.field(
            row,
            n,
            "until",
            t("Hasta inclusive (opcional)", "Through (optional)"),
          ).type = "date";
          this.field(row, n, "annual", t("Repetir cada año", "Repeat yearly"));
        } else group(row, n, depth + 1);
        this.button(
          row,
          n.items
            ? t("Quitar grupo", "Remove group")
            : t("Quitar ", "Remove ") +
                {
                  calendar: t("calendario", "calendar"),
                  weekly: t("días", "days"),
                  date: t("fecha", "date"),
                }[n.mode],
          () => {
            g.items.splice(i, 1);
            edit();
          },
        );
      });
      const add = (n) => {
        g.items.push(n);
        edit();
      };
      const menu = this.node(section, "select", null, "add-condition");
      menu.setAttribute("aria-label", t("Añadir condición", "Add condition"));
      menu.add(new Option(t("＋ Añadir condición", "＋ Add condition"), ""));
      const choices = [
        [t("Días", "Days"), { mode: "weekly", days: [] }],
        [t("Calendario", "Calendar"), calendar()],
        [t("Fecha", "Date"), { mode: "date", annual: false }],
      ];
      if (depth < 6)
        choices.push([t("Grupo", "Group"), { op: "or", items: [] }]);
      choices.forEach(([label], i) => menu.add(new Option(label, String(i))));
      menu.onchange = () => {
        if (menu.value !== "") add(choices[Number(menu.value)][1]);
      };
    };
    area.addEventListener("input", update);
    const preset = this.node(fold, "details", null, "criteria-preset");
    preset.glmOwner = plan;
    this.node(
      preset,
      "summary",
      t("Plantillas opcionales", "Optional presets"),
    );
    this.button(
      preset,
      t("Plantilla · Noche prolongada", "Preset · Extended night"),
      () => {
        if (
          plan.criteria.items.length &&
          !confirm(
            t(
              "¿Sustituir solo las condiciones? Se mantienen las escenas.",
              "Replace only the conditions? Scenes are kept.",
            ),
          )
        )
          return;
        plan.criteria = {
          op: "and",
          items: [
            {
              op: "or",
              items: [{ mode: "weekly", days: [4, 5] }, calendar(true)],
            },
            calendar(true, true),
            calendar(true, true),
          ],
        };
        edit();
      },
    );
    this.node(
      preset,
      "small",
      t(
        "Plantilla para viernes, sábado o víspera de festivo. Elige, por orden, festivos y dos calendarios laborales. Solo se prolonga la noche si nadie trabaja al día siguiente. Un calendario inaccesible no acredita un día libre.",
        "Preset for Friday, Saturday or a holiday eve. Select the holiday calendar followed by two work calendars. Both must be free the next day. An unavailable calendar cannot confirm a day off.",
      ),
    );
    render();
  }
  refreshContent(current) {
    // Build off-screen so neither the panel nor an outer HA scroller ever
    // sees an empty page while the live data is being replaced.
    const viewport = current.parentElement;
    const top = viewport.scrollTop;
    const expanded = new Set(
      Array.from(
        current.querySelectorAll("details[open][data-key]"),
        (el) => el.dataset.key,
      ),
    );
    const focus = this.root.activeElement;
    const focusedKey = focus?.closest("details")?.dataset.key;
    this.describeLevel?.();
    const next = document.createElement("div");
    next.className = "page-content";
    this.drawContent(next);
    let restore;
    for (const fold of next.querySelectorAll("details[data-key]")) {
      fold.open = expanded.has(fold.dataset.key);
      if (fold.dataset.key === focusedKey)
        restore = fold.querySelector(focus.matches("a") ? "a" : "summary");
    }
    if (focus?.matches(".refresh")) restore = next.querySelector(".refresh");
    current.replaceWith(next);
    this.notice("");
    restore?.focus({ preventScroll: true });
    viewport.scrollTop = top;
  }
  navigationGroups() {
    const t = this.t.bind(this);
    return [
      { id: "home", page: "summary", icon: "home-outline", label: t("Inicio", "Home"),
        pages: [["summary", t("Inicio", "Home")]],
        hints: [t("Consulta la escena vigente y las luces.", "Check the current scene and lights."),
          t("Revisa acciones rápidas y próximos cambios.", "Review quick actions and upcoming changes."),
          t("Consulta el estado del motor y el origen de cada decisión.", "Inspect engine state and decision sources.")] },
      { id: "lighting", page: "lights", icon: "lightbulb-group-outline", label: t("Iluminación", "Lighting"),
        pages: [["lights", t("Luces", "Lights")], ["collections", t("Zonas y grupos", "Zones and groups")],
          ["matrix", t("Asignaciones", "Assignments")]],
        hints: [t("Añade luces y asígnales un perfil.", "Add lights and assign a profile."),
          t("Organiza luces por zonas y grupos.", "Organize lights into zones and groups."),
          t("Usa la matriz para revisar asignaciones individuales.", "Use the matrix to review individual assignments.")] },
      { id: "programming", page: "profiles", icon: "calendar-clock-outline", label: t("Programación", "Scheduling"),
        pages: [["profiles", t("Perfiles y escenas", "Profiles and scenes")]],
        hints: [t("Define las escenas y sus horarios.", "Define scenes and their times."),
          t("Configura variantes para distintos días.", "Configure variants for different days."),
          t("Revisa las condiciones combinadas y prioridades de calendario.", "Review combined conditions and calendar priorities.")] },
      { id: "control", page: "effects", icon: "tune", label: t("Control", "Control"),
        pages: [["effects", t("Acciones", "Actions")], ["inputs", t("Pulsadores y entradas", "Buttons and inputs")]],
        hints: [t("Crea una acción y elige sus luces.", "Create an action and choose its lights."),
          t("Asocia pulsaciones a acciones y destinos.", "Bind gestures to actions and targets."),
          t("Revisa prioridades, duración y condiciones de entrada.", "Review priorities, duration and input conditions.")] },
      { id: "statistics", page: "energy", icon: "chart-bar", label: t("Estadísticas", "Statistics"),
        pages: [["energy", t("Energía", "Energy")]],
        hints: [t("Consulta el consumo registrado.", "Check recorded energy use."),
          t("Compara periodos y conjuntos de luces.", "Compare periods and light collections."),
          t("Revisa cobertura, fuentes y anomalías.", "Review coverage, sources and anomalies.")] },
      { id: "diagnostics", page: "log", icon: "heart-pulse", label: t("Diagnóstico", "Diagnostics"),
        pages: [["log", t("Diagnóstico e historial", "Diagnostics and history")]],
        hints: [t("Comprueba los avisos y su causa.", "Check warnings and their causes."),
          t("Consulta por qué cambió una luz.", "Check why a light changed."),
          t("Inspecciona autoridad, entrega e historial de decisiones.", "Inspect authority, delivery and decision history.")] },
      { id: "settings", page: "backup", icon: "cog-outline", label: t("Configuración", "Settings"),
        pages: [["backup", t("Copias y ajustes", "Backups and settings")]],
        hints: [t("Guarda una copia antes de cambiar la configuración.", "Save a backup before changing settings."),
          t("Revisa los ajustes generales de la instalación.", "Review installation settings."),
          t("Comprueba la recuperación antes de restaurar una copia.", "Check recovery before restoring a backup.")] },
    ];
  }
  navigationGroup(groups) {
    if (this.page === "lights" && this.navArea === "inputs")
      return groups.find(group => group.id === "control");
    return groups.find(group => group.pages.some(([page]) => page === this.page)) || groups[0];
  }
  renderNavigation(viewport, go) {
    const t = this.t.bind(this), groups = this.navigationGroups();
    const current = this.navigationGroup(groups);
    const shell = this.node(viewport, "div", null, "glm-shell");
    viewport.prepend(shell);
    const nav = this.node(shell, "nav", null, "glm-navigation");
    nav.setAttribute("aria-label", t("Navegación de GLM", "GLM navigation"));
    for (const group of groups) {
      const button = this.button(nav, null, () => go(group.page));
      button.type = "button";
      const icon = this.node(button, "ha-icon");
      icon.setAttribute("icon", "mdi:" + group.icon);
      icon.setAttribute("aria-hidden", "true");
      this.node(button, "span", group.label);
      if (group.id === current.id) button.setAttribute("aria-current", "page");
    }
    const sub = this.node(shell, "div", null, "glm-navigation-tools");
    if (current.pages.length > 1) {
      const pages = this.node(sub, "nav", null, "glm-subnav");
      pages.setAttribute("aria-label", current.label);
      for (const [page, label] of current.pages) {
        let parent = pages;
        if (page === "matrix") {
          parent = this.node(pages, "details", null, "glm-extra");
          this.node(parent, "summary", t("Más opciones", "More options"));
          parent.open = this.uiLevel !== "basic" || this.page === page;
        }
        const button = this.button(parent, label, () => go(page === "inputs" ? "lights" : page,
          page === "inputs" ? "inputs" : undefined));
        button.type = "button";
        if ((page === "inputs" && this.navArea === "inputs") ||
            (page === this.page && this.navArea !== "inputs"))
          button.setAttribute("aria-current", "page");
      }
    }
    const view = this.node(sub, "label", t("Nivel de vista", "View level"), "glm-view");
    const select = this.node(view, "select");
    const levels = [
      ["basic", t("Básico", "Basic")], ["intermediate", t("Intermedio", "Intermediate")],
      ["advanced", t("Avanzado", "Advanced")],
    ];
    for (const [value, label] of levels) select.add(new Option(label, value));
    select.value = this.uiLevel;
    const hint = this.node(sub, "p", null, "glm-hint");
    const update = () => {
      this.setAttribute("data-ui-level", this.uiLevel);
      hint.textContent = current.hints[["basic", "intermediate", "advanced"].indexOf(this.uiLevel)];
    };
    select.onchange = () => {
      this.uiLevel = select.value;
      try { localStorage.setItem("glm-panel-ui-level", this.uiLevel); } catch { /* optional */ }
      const extra = sub.querySelector(".glm-extra");
      if (extra) extra.open = this.uiLevel !== "basic" || this.page === "matrix";
      update();this.describeLevel?.();
    };
    update();
  }
  draw() {
    if (this.page !== "lights" && this.navArea === "inputs") this.navArea = undefined;
    this.stopDetection?.();
    const t = this.t.bind(this),
      data = this.data,
      cfg = data.cfg;
    // Keep disclosure state attached to draft objects across reordering and redraws.
    const disclosures = new WeakMap();
    for (const el of this.root.querySelectorAll(".schedule details")) {
      if (!el.glmOwner) continue;
      if (!disclosures.has(el.glmOwner))
        disclosures.set(el.glmOwner, new Map());
      disclosures.get(el.glmOwner).set(el.className, el.open);
    }
    this.root.replaceChildren();
    this.node(
      this.root,
      "style",
      `
      .glm-tools{display:flex;flex-wrap:wrap;gap:6px;max-width:1160px;margin:auto;padding:10px 16px 0}
      .level-description{flex-basis:100%;font-size:13px;color:var(--glm-muted)}
      .glm-guide{display:grid;gap:12px;min-width:0}
      .glm-guide fieldset{display:flex;flex-wrap:wrap;gap:10px;min-width:0;border:1px solid var(--divider-color)}
      .glm-guide fieldset label{display:flex;align-items:center;gap:6px;overflow-wrap:anywhere}
      .page-content[data-area="inputs"] > :not(#glm-inputs):not(datalist),
      .page-content[data-area="lights"] > #glm-inputs,
      :host([data-ui-level="basic"]) .page-content :is(.level-intermediate,.scene-levels,.add-light,.matrix tr > :nth-child(n+3)),
      :host([data-ui-level="basic"]) .page-content :is(.level-advanced,.appearance,.scene-fades,.blocks),
      :host([data-ui-level="intermediate"]) .page-content :is(.level-advanced,.appearance,.scene-fades,.blocks){display:none!important}
      :host([data-ui-level="basic"]) .glm-tools .contextual{flex:1 1 auto}
      :host([data-ui-level="advanced"]) .page-content .editor{gap:6px}
      .appearance{display:flex;flex-wrap:wrap;gap:8px;align-items:center;min-width:0;grid-column:1/-1}
      .appearance [hidden]{display:none}
      .appearance ha-icon-picker{max-width:100%}
      .appearance input[type=color]{width:64px;padding:2px}
      :host{display:block;height:100%;min-height:0;overflow:clip;background:var(--primary-background-color);color:var(--primary-text-color);font:15px/1.5 system-ui}
      main{display:grid;grid-template-rows:auto minmax(0,1fr) auto;grid-template-columns:minmax(0,1fr);height:calc(100vh - var(--glm-offset,0px));height:calc(100dvh - var(--glm-offset,0px));max-height:100%}
.viewport{overflow:auto;overscroll-behavior:contain;min-height:0}
.page-content{width:100%;max-width:1160px;margin-inline:auto;padding-inline:16px}
.page-content{padding-bottom:calc(80px + env(safe-area-inset-bottom))}
dialog{background:var(--glm-card);color:inherit;border:1px solid var(--glm-line);border-radius:16px;width:min(520px,85vw);max-height:70vh}
.planner[open]{display:flex;flex-direction:column;width:min(940px,92vw);max-height:88dvh;overflow:hidden;overflow-wrap:anywhere;box-sizing:border-box}
.planner .plan-head,.planner .plan-tools{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.planner .plan-head{justify-content:space-between;flex-direction:row-reverse;flex-shrink:0}
.planner .plan-head h2{margin:0;font-size:1.15em}
.planner .plan-tools{max-height:48dvh;overflow:auto;flex-shrink:0;align-items:end}
.planner .plan-tools label{flex:1 1 125px;min-width:0;margin:0}
.planner .plan-tools :is(select,input){width:100%;min-width:0;box-sizing:border-box}
select{color-scheme:inherit}
select,select option,select optgroup,datalist option{color:var(--primary-text-color,CanvasText);background-color:var(--card-background-color,var(--primary-background-color,Canvas))}
select option:checked,select option:hover,select option:focus{background-color:Highlight;color:HighlightText}
select option:disabled{color:GrayText;background-color:Canvas}
@media (forced-colors:active){select,select option,select optgroup,datalist option{forced-color-adjust:auto;color:CanvasText;background-color:Canvas}select option:checked{background-color:Highlight;color:HighlightText}select option:disabled{color:GrayText}}
select:focus-visible{outline:2px solid var(--primary-color,Highlight)}
.planner article{min-height:0;overflow:auto;overscroll-behavior:contain}
.planner p[role=status]{margin:5px 0;font-size:.88em}
@media(max-width:600px){.planner[open]{padding:8px;max-height:96dvh}.planner .plan-head h2{font-size:1em}.planner .plan-tools button{flex:auto;min-height:36px;margin:0;padding:3px 6px;font-size:.85em}}

.planner label{display:inline-flex;margin:5px;max-width:95%}.planner select{max-width:100%}
.planner article>details{border-bottom:1px solid var(--glm-line);padding:10px 0}
.planner strong{display:block;margin-top:12px}
.planner .strip{display:flex;height:10px;gap:1px;border-radius:4px;overflow:hidden;margin:5px 0}
.planner ha-icon{--mdc-icon-size:16px}
dialog::backdrop{background:#0008}
dialog:not(.planner) div button{display:block;width:98%;text-align:left;overflow-wrap:anywhere}
.evaluation{padding:12px;background:var(--glm-soft);border-radius:10px;margin:10px 0}
.evaluation:empty{display:none}
.check{margin-top:5px;font-size:13px}.met{color:var(--success-color,var(--glm-ink))}
      h2,h3{margin:0 0 12px} h2{font-size:24px} h3{font-size:17px}
      section{border:1px solid var(--glm-line);background:var(--glm-card);padding:16px;border-radius:16px;margin:12px 0;overflow-wrap:anywhere}
      label{display:inline-flex;flex-direction:column;margin:6px;max-width:95%;font-size:13px;gap:4px}
      input,select,button{background:var(--secondary-background-color);color:inherit;border:1px solid var(--glm-line);border-radius:8px;font:inherit;padding:9px;min-height:40px;box-sizing:border-box;max-width:100%}
      input[type=number]{width:100px} input[type=checkbox]{width:23px;margin:0}
      button{cursor:pointer;margin:4px} button:hover{border-color:var(--glm-primary)}
      .active{color:var(--glm-on-primary);background:var(--glm-primary)}.warn,output{color:var(--error-color);font-weight:bold}
      header{background:var(--primary-background-color);padding-block:8px}
      .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:10px}
      small{display:block;opacity:.85}details{margin:10px 0}summary{cursor:pointer;font-weight:600}

:host{
  --glm-primary:var(--primary-color,Highlight);
  --glm-on-primary:var(--text-primary-color,var(--primary-text-color,HighlightText));
  --glm-card:var(--ha-card-background,var(--card-background-color,var(--primary-background-color,Canvas)));
  --glm-muted:var(--secondary-text-color,var(--primary-text-color,CanvasText));
  --glm-line:var(--divider-color,var(--ha-card-border-color,GrayText));
  --glm-soft:color-mix(in srgb,var(--glm-primary) 12%,var(--glm-card));
  --glm-ink:color-mix(in srgb,var(--glm-primary) 36%,var(--primary-text-color,CanvasText));
  font-family:var(--ha-font-family-body,system-ui);
  accent-color:var(--glm-primary);
}
input:not([type=checkbox]),select,textarea{
  background:var(--input-fill-color,var(--secondary-background-color));
  color:var(--input-ink-color,var(--primary-text-color));
}
textarea{width:100%;height:45vh;border:1px solid var(--glm-line);border-radius:8px;padding:10px}
input::placeholder,textarea::placeholder{color:var(--glm-muted);opacity:1}
*{box-sizing:border-box}

h2{font-size:clamp(21px,4vw,30px);letter-spacing:-.8px;line-height:1.2}
h3{letter-spacing:-.25px}
header{display:flex;align-items:center;flex-wrap:wrap;gap:4px;border-bottom:1px solid var(--glm-line);margin-bottom:20px}
nav,.actions,.row,.controls{display:flex;align-items:center;gap:8px}
nav{justify-content:center;flex-wrap:wrap;width:100%;max-width:1160px;margin:0 auto;padding:16px 16px 4px;gap:8px}
nav button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;flex:1 1 112px;min-height:84px;max-width:155px;margin:0;padding:10px 4px;border-radius:16px;background:var(--glm-card);font-size:14px;line-height:1.2}
nav ha-icon{color:var(--glm-primary);--mdc-icon-size:26px}
nav button:hover,nav button:focus-visible{background:var(--glm-soft)}
footer{display:flex;justify-content:flex-end;gap:10px;padding:12px 20px calc(12px + env(safe-area-inset-bottom,0px));border-top:1px solid var(--glm-line);background:var(--glm-card)}
.draft-status{align-self:center;font-weight:600;color:var(--primary-text-color);margin-inline-end:6px}
@container(max-width:650px){footer{flex-wrap:wrap;row-gap:6px}.draft-status{flex:0 0 100%;text-align:center;margin:0;font-size:13px}}
footer button{margin:0;min-width:120px;min-height:46px}
@container(max-width:890px){nav button{flex:0 0 calc(25% - 6px);max-width:180px}}
@container(max-width:650px){nav{padding:10px 8px 0;gap:6px}nav button{flex-basis:calc(25% - 5px);min-height:76px;font-size:12px;min-width:0}footer{padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px))}footer button{flex:1;min-width:0}}
@container(max-width:360px){nav button{flex-basis:calc(33.33% - 5px)}}
button{border-radius:11px;min-height:44px;font-weight:550;padding:10px 14px;transition:background .15s}
button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid var(--glm-primary);outline-offset:-2px}
section{padding:20px;border-radius:20px;box-shadow:var(--ha-card-box-shadow,none)}
input,select{min-height:44px;border-radius:10px}
label{vertical-align:top;gap:6px;font-weight:550}
label:has(input[type=checkbox]){flex-direction:row;align-items:center;min-height:44px}
input[type=checkbox]{appearance:none;min-height:24px;width:42px;height:24px;padding:2px;border-radius:20px;cursor:pointer;background:var(--switch-unchecked-track-color,var(--disabled-text-color,GrayText));border:0;flex:none}
input[type=checkbox]:checked{background:var(--switch-checked-track-color,var(--glm-primary))}
input[type=checkbox]:before{display:block;content:"";width:20px;height:20px;border-radius:50%;background:var(--switch-unchecked-button-color,var(--glm-card));box-shadow:0 1px 4px #0004}
input[type=checkbox]:checked:before{background:var(--switch-checked-button-color,var(--glm-on-primary));transform:translateX(18px)}
details{border-top:1px solid var(--glm-line);padding-top:8px}
summary{padding:10px 2px}
.row{justify-content:space-between;flex-wrap:wrap}
.banner{background:var(--glm-soft);border-radius:15px;padding:14px 18px;margin:12px 0 24px;color:var(--glm-ink)}
.master{margin:4px 0 16px;padding:12px 14px}
.mode-buttons{display:flex;flex-wrap:wrap;gap:4px;margin:8px 0 3px}
.mode-buttons button{flex:1;min-width:0;padding:6px;margin:0;font-size:14px;overflow-wrap:anywhere}
.mode-buttons button:disabled{opacity:.6;cursor:default}
.control-help{margin-top:10px;font-size:14px}
.control-help summary{cursor:pointer;font-weight:600;min-height:32px;padding:4px 0}
.control-help ul{padding-inline-start:20px;margin:6px 0}
.control-help li{margin-bottom:8px;overflow-wrap:anywhere}
.mode-buttons button[aria-pressed=true]{background:var(--glm-primary);color:var(--glm-on-primary);opacity:1}
.banner.live{background:color-mix(in srgb,var(--warning-color,var(--glm-primary)) 15%,var(--glm-card));color:inherit}
.actions{flex-wrap:wrap;margin:0 0 26px}
.actions button{display:flex;align-items:center;gap:12px;text-align:left;margin:0;padding:14px 18px;flex:1 1 235px;max-width:370px;background:var(--glm-card)}
.actions .active{background:var(--glm-primary)}
ha-icon{flex:none;--mdc-icon-size:24px}
.actions span{flex:1;overflow-wrap:anywhere}
time{font-variant-numeric:tabular-nums;font-weight:600}
.grid{gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr))}
.grid section{margin:0;display:flex;flex-direction:column;min-width:0}
.grid h3{margin:0}
.badge{font-size:12px;font-weight:650;border-radius:20px;background:var(--glm-soft);color:var(--glm-ink);padding:4px 10px}
.meter{display:grid;grid-template-columns:1fr 1fr;margin:18px 0 12px;gap:14px}
.meter strong{display:block;font-size:28px;font-weight:600;letter-spacing:-1px;font-variant-numeric:tabular-nums}
.meter div+div strong{color:var(--glm-ink)}
.track{height:7px;background:var(--secondary-background-color);border-radius:8px;overflow:hidden}
.track i{display:block;background:var(--state-light-active-color,var(--state-active-color,var(--accent-color,var(--glm-primary))));height:100%;border-radius:8px}
.meter div+div i{background:var(--glm-primary)}
.grid small,.muted{color:var(--glm-muted);opacity:1;font-size:13px}
.info{padding:10px 0 16px;flex:1}
.controls{gap:3px;background:var(--secondary-background-color);border-radius:12px;padding:3px}
.controls button{margin:0;flex:1;padding:6px 2px;font-size:14px;border:1px solid transparent;background:transparent}
.controls button:hover{border-color:var(--glm-ink)}
.controls button[aria-pressed=true]{background:var(--glm-card);box-shadow:0 1px 4px #0002;color:var(--glm-ink)}
@container(max-width:650px){section{padding:15px}label{width:100%;margin:5px 0;max-width:100%}input:not([type=checkbox]),select{width:100%}nav button{padding:6px 2px;margin:0}.actions button{max-width:none}header label{width:auto}header button{margin:0}output{font-size:12px}nav{scroll-snap-type:x proximity}nav button{scroll-snap-align:start}}

[hidden]{display:none!important}
.rule{margin:0;padding:0}
.rule>summary{display:grid;grid-template-columns:16px 1fr 1fr auto;align-items:center;gap:10px;padding:14px 6px}
.rule>summary:before{content:"▸";color:var(--glm-ink)}
.rule[open]>summary:before{content:"▾"}
.rule>summary:hover, tr:hover{background:var(--glm-soft)}
.target{display:inline-flex;align-items:end;flex-wrap:wrap;max-width:100%}
.target label{min-width:0}
table{width:100%;border-spacing:0;border-radius:16px;background:var(--glm-card)}
td,th{text-align:left;padding:10px;border-bottom:1px solid var(--glm-line);min-width:150px}
td:first-child{position:sticky;left:0;background:var(--glm-card);z-index:1;max-width:180px;overflow-wrap:anywhere}
@container(max-width:650px){.rule>summary{grid-template-columns:14px 1fr auto}.rule .muted{grid-row:2;grid-column:2/-1}td:first-child{min-width:96px}td{padding:5px}.target{display:flex}}

.effect{border:1px solid var(--glm-line);border-radius:15px;background:var(--glm-card);padding:0;overflow-wrap:anywhere}
.effect[open]{border-color:var(--glm-ink)}
.effect>summary{display:flex;align-items:center;gap:12px;padding:15px 18px;flex-wrap:wrap}
.effect>summary::-webkit-details-marker{display:none}
.effect>summary:before{content:"▸";color:var(--glm-ink)}
.effect[open]>summary:before{content:"▾"}
.effect>summary:hover{background:var(--glm-soft);border-radius:14px}
.effect>summary ha-icon[hidden]{display:none}
.effect>summary .run-effect:disabled{opacity:.55;cursor:default}
.effect>summary .run-effect{margin:0;font-variant-numeric:tabular-nums}
.effect>summary strong{flex:1;min-width:110px}
.effect>summary .muted{font-weight:400}
.grid>[hidden]{display:none!important}.collections{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px}
.zone-content{padding:0 10px 8px;min-width:0}.zone-children{border-inline-start:2px solid var(--glm-line);padding-inline-start:8px;margin-inline-start:4px}.zone-children>.zone-node{margin:4px 0;border-radius:10px}.zone-node>summary{padding:10px;gap:6px;min-width:0}.zone-node>summary strong{min-width:0;overflow-wrap:anywhere}.zone-settings{padding:0 10px 8px}.zone-settings>summary{color:var(--glm-ink);font-weight:500}.linked-zones{min-width:0;border:1px solid var(--glm-line);border-radius:8px;padding:8px}.collection-list label{display:flex;justify-content:space-between;border-top:1px solid var(--glm-line);overflow-wrap:anywhere}
.scope{padding:10px 14px;background:var(--glm-soft);border-radius:12px;margin:12px 0}
.scope small{overflow-wrap:anywhere}
.scope button[aria-pressed=true]{background:var(--glm-primary);color:var(--glm-on-primary)}
.field-error,[aria-invalid=true]{color:var(--error-color)}.field-error{max-width:22em;white-space:normal}
.conditions-fold>summary{cursor:pointer;overflow-wrap:anywhere;white-space:normal}
.criteria section{border-inline-start:3px solid var(--primary-color);padding:10px;margin:6px 0;border-radius:10px}
.criterion{border-top:1px solid var(--glm-line);padding:6px 0}
@container(max-width:650px){.criteria section{padding:4px;border-width:0 0 0 2px}}
.week{display:flex;flex-wrap:wrap;gap:5px;margin:10px 0}.week button{margin:0;min-width:42px}.week button:disabled{opacity:.45;cursor:default}.week [aria-pressed=true]{background:var(--glm-primary);color:var(--glm-on-primary)}
.editor{border-top:1px solid var(--glm-line);padding:14px}
@container(max-width:650px){.effect>summary{padding:12px;gap:8px}.effect>summary .muted{order:3;flex-basis:100%}}
.blocks button:disabled{opacity:.55;cursor:default}
.blocks [hidden]{display:none!important}
 :host{container-type:inline-size;}
header{margin:0;width:100%;padding:0 12px 4px}
.page-content{padding-top:12px}
header ha-top-app-bar-fixed{display:block;flex:0 0 calc(100% + 24px);margin-inline:-12px;min-width:0;height:calc(var(--header-height,56px) + var(--safe-area-inset-top,0px));color:var(--app-header-text-color,var(--primary-text-color))}
header h2{flex:1;min-width:0;margin:0;letter-spacing:normal;font-size:clamp(16px,5cqw,20px);font-weight:500;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
header h2:focus{outline:none}
/* HA loads some frontend elements lazily on direct navigation. */
header ha-top-app-bar-fixed:not(:defined){display:flex;align-items:center;padding:var(--safe-area-inset-top,0px) 4px 0;background:var(--app-header-background-color,var(--primary-background-color))}
ha-top-app-bar-fixed:not(:defined) h2{padding-inline-start:12px}
ha-menu-button:defined + .sidebar-toggle,:host(:not([narrow]):not([hidden-sidebar])) .sidebar-toggle,:host([no-menu]) .sidebar-toggle{display:none}
ha-icon-button{flex:none}
.section-menu{position:fixed;inset:auto;margin:0;padding:6px;width:min(260px,90vw);max-height:calc(100dvh - 90px);overflow:auto;box-shadow:0 6px 20px #0004}
.section-menu button{display:block;width:100%;margin:0;text-align:start;border:0;background:transparent}
.section-menu button:is(:hover,[aria-current]){background:var(--glm-soft);color:var(--glm-ink)}
@container(max-width:870px){

header{padding-bottom:0}
}

.page-content{overflow-anchor:none}
main{overflow-wrap:anywhere}
nav{min-width:0}
summary{min-height:44px;padding-block:10px}
.overview{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,215px),1fr));gap:8px;margin-bottom:16px}
.overview button{max-width:none;padding:10px 12px;gap:8px;flex-wrap:wrap;height:100%}
.overview time{margin-left:auto;font-variant-numeric:tabular-nums}
.grid section{margin:0;padding:16px}
.meter{margin:10px 0}
.matrix{overflow:auto;max-height:62vh;max-height:62dvh;isolation:isolate;border:1px solid var(--glm-line);border-radius:12px}
.matrix th{position:sticky;top:0;background:var(--glm-soft);z-index:2;overflow-wrap:anywhere}
.matrix th:first-child{left:0;z-index:3}
.matrix :is(td,th):first-child{border-right:1px solid var(--glm-line)}
.matrix label{max-width:175px}
.fold>summary{padding:10px 14px}
.fold .editor{line-height:1.75}
.filters{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:10px 0}
.add-light{display:flex;align-items:end;gap:6px}.add-light label{min-width:0;margin:4px 0;flex:0 1 420px}.add-light select{width:100%}.candidate-picker{display:grid;min-width:0;gap:4px}.candidate-picker label{min-width:0}.candidate-picker select{width:100%}.add-light .candidate-picker{flex:1;max-width:620px}
.filters input::placeholder{color:var(--glm-muted);opacity:1}
.filters input{flex:1 1 200px;min-width:0}
.filters details{flex-basis:100%;margin:0}
.filters .scope small{display:none}
label:has(.origin){min-width:135px}
.origin{color:var(--glm-muted);opacity:1;font-size:12px}
input.inherited[type=number]{border-style:dashed;border-color:var(--glm-muted);background:var(--glm-soft)}
input.inherited::placeholder{color:var(--glm-ink);opacity:1}
@container(max-width:650px){
.page-content{padding-inline:10px}
h2{font-size:21px;margin-bottom:4px}
section,.editor{padding:10px}
section{border-radius:14px}
.row{flex-wrap:wrap}
.overview{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.overview button{padding:9px;gap:5px;font-size:13px}
.overview time{flex-basis:100%;text-align:right}
.week{gap:3px}
.week button{min-width:0;padding-inline:9px}
label:has(input[type=number]){width:calc(50% - 6px);margin:5px 3px;min-width:min(100%,95px);max-width:100%}
label:has(.origin){min-width:min(100%,115px)}
input:not([type=checkbox]),select{font-size:16px;min-width:0}
.matrix :is(td,th):first-child{min-width:88px;max-width:30cqw}
.matrix label{width:140px}
.rule>summary{gap:5px}
.effect>summary{padding:10px}
.filters{gap:6px}
.filters input{flex-basis:100%}
}
 .block{padding:4px 12px;border-radius:12px;background:var(--glm-soft)}
 :host{--glm-radius:12px;--glm-space:8px;--glm-focus:var(--primary-color,Highlight)}
.glm-card{border-color:var(--glm-line);background:var(--glm-card)}
.glm-shell{width:100%;max-width:1160px;margin:0 auto;padding:12px 16px 0}
.glm-shell .glm-navigation{display:flex;flex-wrap:nowrap;justify-content:flex-start;gap:6px;max-width:none;padding:0 0 6px;overflow-x:auto;scrollbar-width:thin}
.glm-shell .glm-navigation button{flex:1 0 auto;flex-direction:row;gap:8px;min-height:44px;max-width:none;padding:8px 12px;border-radius:12px;font-size:14px;white-space:nowrap}
.glm-shell .glm-navigation ha-icon{--mdc-icon-size:20px;flex:none}
.glm-shell button[aria-current=page]{background:var(--glm-soft);border-color:var(--glm-primary);color:var(--primary-text-color)}
.glm-navigation-tools{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.glm-shell .glm-subnav{width:auto;max-width:none;padding:0;gap:6px;justify-content:flex-start;margin:0;flex-wrap:wrap}
.glm-shell .glm-subnav button{flex:0 1 auto;min-height:40px;max-width:none;padding:7px 12px;border-radius:10px;font-size:14px}
 .glm-extra{margin:0;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.glm-extra:not([open])>button{display:none}
.glm-extra summary{min-height:40px;padding:8px 10px;border:1px solid var(--glm-line);border-radius:10px;font-size:14px}
.glm-shell .glm-view{margin:0 0 0 auto;display:flex;flex-direction:row;align-items:center;gap:8px;color:var(--glm-muted);font-size:13px}
.glm-view select{min-height:40px;width:auto;font-size:14px}
.glm-hint{flex:1 0 100%;margin:2px 0 0;color:var(--glm-muted);font-size:13px}
.glm-shell button:focus-visible,.glm-shell select:focus-visible{outline:2px solid var(--glm-primary);outline-offset:-2px}
#glm-inputs{scroll-margin-top:12px}
@container(max-width:650px){
  .glm-shell{padding:8px 10px 0}
  .glm-shell .glm-navigation{gap:6px}
  .glm-shell .glm-navigation button{font-size:13px;min-height:44px;padding:8px 10px}
  .glm-shell .glm-subnav button{font-size:13px;min-height:40px;padding:6px 9px}
}
@media(prefers-reduced-motion:reduce){.glm-shell *{transition:none!important;scroll-behavior:auto!important}}
    `,
    );
    const main = this.node(this.root, "main");
    const header = this.node(main, "header");
    const titleBar = this.node(header, "ha-top-app-bar-fixed");
    titleBar.toggleAttribute("narrow", this.narrow);
    const sections = {
      lights: t("Luces", "Lights"),
      collections: t("Zonas y grupos", "Zones and groups"),
      profiles: t("Perfiles", "Profiles"),
      matrix: t("Asignaciones", "Assignments"),
      log: t("Diagnóstico", "Diagnostics"),
      effects: t("Acciones", "Actions"),
      energy: t("Energía","Energy"),
      backup: t("Copias", "Backups"),
    };
    const home = this.page === "summary";
    const go = (page, area) => {
      if (home && page !== "summary") this.overviewScroll = viewport.scrollTop;
      if (home) this.showAllActions = false;
      this.navArea = area;
      this.page = page;
      this.draw();
      const nextViewport = this.root.querySelector(".viewport");
      if (area === "inputs") {
        const target = this.root.querySelector("#glm-inputs");
        nextViewport.scrollTop=0;
        target?.querySelector("h3")?.focus({ preventScroll: true });
      } else {
        if (page === "summary") nextViewport.scrollTop = this.overviewScroll ?? 0;
        this.root.querySelector("header h2").focus({ preventScroll: true });
      }
    };
    const icon = (slot, cls, label, path, click) => {
      const el = this.node(titleBar, "ha-icon-button", null, cls);
      el.slot = slot;
      el.label = label;
      el.setAttribute("aria-label", label);
      el.path = path;
      el.onclick = click;
      return el;
    };
    if (home) {
      const menu = this.node(titleBar, "ha-menu-button");
      menu.slot = "navigationIcon";
      menu.hass = this.h;
      if (!customElements.get("ha-menu-button"))
        icon(
          "navigationIcon",
          "sidebar-toggle",
          t("Abrir menú de Home Assistant", "Open Home Assistant menu"),
          "M3 6H21V8H3V6M3 11H21V13H3V11M3 16H21V18H3V16",
          () =>
            this.dispatchEvent(
              new CustomEvent("hass-toggle-menu", {
                bubbles: true,
                composed: true,
              }),
            ),
        );
    } else {
      icon(
        "navigationIcon",
        "back-button",
        t("Volver a Estado", "Back to overview"),
        "M20 12V13H7.83L13.42 18.59L12 20L4 12L12 4L13.42 5.41L7.83 11H20V12Z",
        () => go("summary"),
      );
    }
    const heading = this.node(
      titleBar,
      "h2",
      home ? "Global Lighting Manager" : sections[this.page],
    );
    heading.slot = "title";
    heading.tabIndex = -1;
    if (cfg) {
      icon(
        "actionItems", "settings-button", t("Configuración", "Settings"),
        "M19.43 12.98c.04-.32.07-.64.07-.98s-.03-.66-.08-.98l2.11-1.65-2-3.46-2.49 1c-.52-.4-1.09-.73-1.69-.98L15 3h-6l-.35 2.93c-.6.25-1.17.58-1.69.98l-2.49-1-2 3.46 2.11 1.65c-.05.32-.08.65-.08.98s.03.66.08.98l-2.11 1.65 2 3.46 2.49-1c.52.4 1.09.73 1.69.98L9 21h6l.35-2.93c.6-.25 1.17-.58 1.69-.98l2.49 1 2-3.46-2.1-1.65ZM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z",
        () => go("backup"),
      );
      const label = t("Más opciones", "More options");
      const more = icon(
        "actionItems",
        "more-button",
        label,
        "M12 16a2 2 0 1 0 0 4a2 2 0 1 0 0-4M12 10a2 2 0 1 0 0 4a2 2 0 1 0 0-4M12 4a2 2 0 1 0 0 4a2 2 0 1 0 0-4",
        () => {
          const dialog = this.node(this.root, "dialog", null, "section-menu");
          dialog.setAttribute("aria-label", label);
          const box = more.getBoundingClientRect();
          dialog.style.top = box.bottom + "px";
          dialog.style.right =
            Math.max(8, window.innerWidth - box.right) + "px";
          dialog.onclose = () => {
            dialog.remove();
            more.setAttribute("aria-expanded", "false");
          };
          dialog.onclick = (ev) => {
            if (ev.target === dialog) dialog.close();
          };
          const groups = this.navigationGroups();
          const current = this.navigationGroup(groups);
          for (const group of groups) {
            const item = this.button(dialog, group.label, () => {
              dialog.close();
              go(group.page);
            });
            if (group.id === current.id) item.setAttribute("aria-current", "page");
          }
          more.setAttribute("aria-expanded", "true");
          dialog.showModal();
        },
      );
      more.setAttribute("aria-haspopup", "dialog");
      more.setAttribute("aria-label", label);
      more.setAttribute("aria-expanded", "false");
    }
    const viewport = this.node(main, "div", null, "viewport");
    titleBar.scrollTarget = viewport;
    const content = this.node(viewport, "div", null, "page-content");
    if (!cfg) {
      this.node(
        content,
        "p",
        t(
          "Añade la integración en Dispositivos y servicios.",
          "Add the integration under Devices & services.",
        ),
      );
      return;
    }
    if (Object.keys(data.entries).length > 1)
      this.field(
        header,
        { id: this.entry },
        "id",
        "GLM",
        data.entries,
        (id) => {
          this.entry = id;
          this.showAllActions = false;
          this.request();
        },
      );
    this.renderNavigation(viewport, go);
    this.contextualTools(viewport,cfg,go);
    this.drawContent(content, header);
    for (const el of this.root.querySelectorAll(".schedule details")) {
      const previous = disclosures.get(el.glmOwner)?.get(el.className);
      if (
        previous !== undefined &&
        !(el.classList.contains("rule") && this.openRule === el.glmOwner)
      )
        el.open = previous;
    }
  }
  energyPage(main,cfg,friendly){
    const t=this.t.bind(this),add=this.node.bind(this);
    const settings=add(main,"section",null,"effect");
    this.field(settings,{energy:!!cfg.energy},"energy",t("Registrar consumo","Track energy"),null,v=>{
      cfg.energy=v;this.updateDraft();
    });
    add(settings,"p",t("Lecturas cada 30 s. Guarda los ajustes para aplicarlos. Las alertas nunca envían órdenes.",
      "Readings every 30 s. Save to apply. Alerts never send commands."));
    const controls=add(settings,"details",null,"level-intermediate");
    add(controls,"summary",t("Sensores y alertas por luz","Sensors and alerts by light"));
    const names={all:t("Instalación","Installation")};
    const options=(units,id)=>{
      const list={"":t("Automático","Automatic"),none:t("Ninguno","None")};
      for(const [k,s] of Object.entries(this.h.states)){
        if(k.startsWith("sensor.")&&units.includes(s.attributes?.unit_of_measurement)&&!s.attributes.glm_energy_entry)
          list[k]=friendly(k)+" · "+k;
      }
      if(id&&!list[id])list[id]=id+" (?)";
      return list;
    };
    for(const [id,l] of Object.entries(cfg.lights)){
      names[id]=friendly(id);
      const box=add(controls,"details",null,"block");
      add(box,"summary",names[id]);
      const row=add(box,"div",null,"filters");
      const m={power:"",energy:"",alerts:false,mute:false,floor:0.1,tolerance:35,seconds:120,...l.meter};
      const edit=(key,label,opts)=>{
        const field=this.field(row,m,key,label,opts,()=>{l.meter={...m};this.updateDraft()});
        return field;
      };
      edit("power",t("Potencia","Power"),options(["W","kW"],m.power));
      edit("energy",t("Contador acumulado","Cumulative meter"),options(["Wh","kWh"],m.energy));
      edit("alerts",t("Detectar anomalías","Detect anomalies"));
      edit("mute",t("Silenciar","Mute"));
      Object.assign(edit("floor",t("Mínimo encendida (W)","Minimum when on (W)")),{min:0,max:100000,step:"any"});
      Object.assign(edit("tolerance",t("Tolerancia (%)","Tolerance (%)")),{min:1,max:500});
      Object.assign(edit("seconds",t("Confirmación (s)","Confirmation (s)")),{min:30,max:86400});
    }
    for(const [axis,label] of [["zones",t("Zona","Zone")],["groups",t("Grupo","Group")],["profiles",t("Perfil","Profile")]])
      for(const [id,obj] of Object.entries(cfg[axis]||{}))names[axis+"/"+id]=label+" · "+obj.name;
    const filters=add(main,"div",null,"filters"),period=add(filters,"select");
    period.setAttribute("aria-label",t("Periodo","Period"));
    for(const [key,label] of Object.entries({day:t("Hoy","Today"),week:t("Semana","Week"),month:t("Mes","Month"),year:t("Año","Year")}))
      period.add(new Option(label,key));
    const display=add(main,"section",null,"energy-data");
    const fmt=(n,d=3)=>n==null?"—":n.toLocaleString(this.h.language,{maximumFractionDigits:d});
    const states={normal:"Normal",disabled:t("Avisos desactivados","Alerts disabled"),offline:t("Luz sin comunicación","Light offline"),
      missing:t("Sin lectura","No reading"),shared:t("Medidor compartido","Shared meter"),transition:t("Transición","Transition"),
      pending:t("Por confirmar","Pending"),off:t("Apagada","Off"),learning:t("Aprendiendo","Learning"),
      low:t("Consumo bajo","Low consumption"),deviation:t("Desviación","Deviation")};
    const evidence=v=>[names[v.key]||v.key,states[v.reason],fmt(v.level)+" %",fmt(v.w)+" W",
      v.expected!=null?t("Referencia ","Reference ")+fmt(v.expected)+" W":"",v.muted?t("Silenciada","Muted"):""].filter(Boolean).join(" · ");
    let seq=0, csv=[];
    const render=async()=>{
      const n=++seq;this.energyRefresh=Date.now();
      download.disabled=true;
      try{
        const r=await this.h.callWS({type:"global_lighting_manager/control",entry:this.entry,op:"energy",key:period.value});
        if(n!==seq)return;
        if(r.error)throw Error(t("Medición no disponible","Metering unavailable"));
        const opened=display.querySelector("details")?.open;
        const x=display.querySelector(".energy-table")?.scrollLeft||0;
        const y=display.querySelector(".energy-chart")?.scrollTop||0;
        display.replaceChildren();
        if(r.enabled===false)add(display,"p",t("Registro desactivado. Se conserva el historial.","Recording off. History retained."));
        else if(r.sampled)add(display,"small",t("Última lectura · ","Last sample · ")+new Date(r.sampled*1000).toLocaleString(this.h.language,{timeZone:this.h.config?.time_zone}));
        else if(!Object.keys(r.live).length)add(display,"p",t("Esperando la primera lectura…","Waiting for first sample…"));
        const partial=Object.values(r.live).some(v=>v.w==null);
        add(display,"h2",fmt(r.watts,2)+" W"+(partial?t(" · Parcial"," · Partial"):""));
        const labels=[t("Ámbito","Scope"),t("Desde","From"),t("Medidos (kWh)","Measured (kWh)"),t("Estimados (kWh)","Estimated (kWh)"),t("Horas encendida","Hours on"),t("Cobertura","Coverage")];
        csv=[labels];
        add(display,"p",t("Periodo actual hasta ahora y periodo anterior completo. Las horas suman el tiempo encendido de cada luz.",
          "Current period to date and previous full period. Hours sum each light’s on-time."));
        const wrap=add(display,"div",null,"energy-table");wrap.style.overflowX="auto";
        const table=add(wrap,"table"),head=add(table,"tr");
        for(const label of labels)add(head,"th",label);
        for(const id of new Set([...Object.keys(names),...Object.keys(r.current),...Object.keys(r.previous)])){
          for(const [data,date] of [[r.current,r.start],[r.previous,r.prior]]){
            const v=data[id];
            if(!v&&data===r.previous)continue;
            const values=[names[id]||id,date,v?.measuredTime?v.measured:null,v?.estimatedTime?v.estimated:null,
              v&&v.unknown<v.possible?v.hours:null,!v?t("Sin datos","No data"):v.partial?t("Parcial","Partial"):t("Completa","Complete")];
            csv.push(values);
            const tr=add(table,"tr");
            if(data===r.previous)tr.className="muted";
            for(const value of values)add(tr,"td",typeof value==="string"?value:fmt(value,5));
          }
        }
        add(display,"h3",t("Evolución diaria · kWh","Daily trend · kWh"));
        const days=Object.entries(r.trend);
        const max=Math.max(.000001,...days.map(([,v])=>v.measured+v.estimated));
        const graph=add(display,"div",null,"energy-chart");graph.style.cssText="max-height:17em;overflow:auto";
        for(const [d,v] of days.reverse()){
          const line=add(graph,"div",null,"filters");
          add(line,"span",d);
          if(!v.valid){add(line,"span","—");continue}
          const bar=add(line,"progress");
          bar.max=max;bar.value=v.measured+v.estimated;bar.style.accentColor="var(--primary-color)";
          bar.setAttribute("aria-label",d);
          add(line,"span",fmt(bar.value,5)+(v.estimatedTime?" ≈":"")+(v.partial?" *":""));
        }
        wrap.scrollLeft=x;graph.scrollTop=y;
        download.disabled=false;
        add(display,"small",t("≈ incluye estimación · * cobertura parcial","≈ includes estimate · * partial coverage"));
        add(display,"h3",t("Lecturas y diagnóstico","Readings and diagnostics"));
        for(const [key,v] of Object.entries(r.live)){
          const item=add(display,"p",(v.alarm?"⚠ ":"")+evidence({...v,key}));
          add(item,"br");add(item,"small",[v.power,v.energy].filter(Boolean).join(" · ")||"—");
        }
        const history=add(display,"details");history.open=!!opened;
        add(history,"summary",t("Historial de anomalías","Anomaly history")+" ("+r.events.length+")");
        for(const v of r.events)add(history,"p",new Date(v.at*1000).toLocaleString(this.h.language,{timeZone:this.h.config?.time_zone})+" · "+evidence(v));
      }catch(err){if(seq===n){csv=[];display.textContent=err.message||String(err)}}
    };
    this.button(filters,t("Actualizar","Refresh"),render);
    const download=this.button(filters,"CSV",()=>{
      if(!csv.length)return;
      const escape=v=>'"'+String(v??"").replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"';
      const url=URL.createObjectURL(new Blob(["\ufeff"+csv.map(row=>row.map(escape).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
      const link=document.createElement("a");link.href=url;link.download="glm-"+period.value+".csv";link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
    this.readEnergy=render;
    period.onchange=render;
    render();
  }
  drawContent(main, header) {
    main.dataset.area=this.page==="lights"&&this.navArea==="inputs"?"inputs":this.page;
    const t = this.t.bind(this),
      data = this.data,
      cfg = data.cfg;
    if (header) {
      const footer = this.node(header.parentElement, "footer");
      footer.hidden = !this.dirty;
      this.node(
        footer,
        "span",
        t("Cambios sin guardar", "Unsaved changes"),
        "draft-status",
      ).setAttribute("role", "status");
      this.button(footer, t("Descartar", "Discard"), () => {
        this.discarding = true;
        this.request();
      });
      this.button(
        footer,
        t("Guardar", "Save"),
        () => {
          const bad=this.root.querySelector("input:invalid:not(.appearance input)");
          if(bad) return this.showError(bad,bad.validationMessage||t("Revisa este valor.","Check this value."));
          const invalidColor = this.root.querySelector(".appearance input:invalid");
          if (invalidColor) {
            for (let el = invalidColor.parentElement; el; el = el.parentElement)
              if (el.tagName === "DETAILS") el.open = true;
            invalidColor.focus();
            invalidColor.reportValidity();
            return;
          }
          if (cfg.external_states?.some(item => !this.validAlias(item, cfg.external_states)))
            return this.notice(t("Revisa los estados y nombres en Luces → Controladores externos.",
              "Check states and names in Lights → External controllers."));
          for (const axis of ["zones", "groups"]) {
            const names = Object.values(cfg[axis] || {}).map((x) =>
              x.name.trim().toLowerCase(),
            );
            if (names.includes("") || new Set(names).size !== names.length)
              return this.notice(
                t(
                  "Revisa los nombres vacíos o repetidos en Zonas y grupos.",
                  "Check empty or duplicate names in Zones and groups.",
                ),
              );
          }
          for (const e of Object.values(cfg.effects))
            if (e.scope && !hasScope(e.scope))
              return this.notice(
                e.name +
                  t(
                    " · Elige al menos una zona o grupo.",
                    " · Choose at least one zone or group.",
                  ),
              );
          for (const profile of Object.values(cfg.profiles)) {
            const used = new Set();
            for (const plan of profile.variants || []) {
              if (
                plan.mode === "combined" &&
                !this.validCriteria(plan.criteria)
              ) {
                this.page = "profiles";
                this.openPlan = plan;
                this.draw();
                this.notice(
                  plan.name +
                    t(
                      " · Revisa los grupos, días, fechas y calendarios.",
                      " · Check groups, weekdays, dates and calendars.",
                    ),
                );
                const invalid=this.root.querySelector(".schedule[open] .conditions-fold");
                if(invalid) invalid.open=true;
                this.root
                  .querySelector(".schedule[open] .criteria")
                  ?.scrollIntoView?.({ block: "center" });
                return;
              }
              if (!plan.enabled) continue;
              if (
                ((plan.mode || "weekly") === "weekly" &&
                  (!plan.days.length ||
                    plan.days.some((day) => used.has(day)))) ||
                (plan.mode === "calendar" && !plan.calendar) ||
                (plan.mode === "date" &&
                  (!plan.start ||
                    (!plan.annual && plan.until && plan.until < plan.start))) ||
                !plan.rules.some((r) => r.enabled !== false) ||
                !plan.name.trim()
              ) {
                this.page = "profiles";
                this.openPlan = plan;
                this.draw();
                this.notice(
                  t(
                    "Revisa nombre, fechas, calendario y escenas de ",
                    "Check name, dates, calendar and scenes for ",
                  ) +
                    profile.name +
                    " · " +
                    plan.name,
                );
                this.root.querySelector(".schedule[open] .plan-name")?.focus();
                return;
              }
              if ((plan.mode || "weekly") === "weekly")
                plan.days.forEach((day) => used.add(day));
            }
          }
          for (const [id, l] of Object.entries(cfg.lights)) {
            const error = !(l.minimum >= 1 && l.minimum <= l.maximum && l.maximum <= 100)
              ? t("Límites de intensidad", "Brightness limits")
              : !(l.manual >= 1 && l.manual <= 100 && l.transition >= 0 && l.transition <= 300)
              ? t("Intensidad o transición", "Brightness or transition")
              : (l.guard && !/^(binary_sensor|sensor|input_boolean)\.[a-z0-9_]+$/.test(l.guard)) ||
                ["", "unknown", "unavailable"].includes(l.required)
              ? t("Control externo y respaldo", "External control and fallback")
              : (l.contact && !/^sensor\.[a-z0-9_]+$/.test(l.contact)) ||
                (l.bridge && (!l.contact || !/^glm_[a-z0-9_]+$/.test(l.bridge)))
              ? t("Entradas y órdenes locales", "Inputs and local commands") : "";
            if (error) {
              this.page = "lights";
              this.navArea=undefined;this.uiLevel="advanced";this.revealLight = id;
              this.draw();
              this.root.querySelectorAll(".fold[open] details").forEach(el => el.open = true);
              this.root.querySelector(".fold[open]")?.scrollIntoView?.({block: "nearest"});
              return this.notice(id + " · " + error);
            }
          }
          const conflict=cfg.inputs?.find(b=>this.inputConflict(cfg,b));
          if(conflict){
            this.page="lights";this.navArea="inputs";this.openInput=conflict.id;this.draw();
            this.root.querySelector("[data-conflict]")?.scrollIntoView?.({block:"center"});
            return this.notice(t("Disparo duplicado en ","Duplicate trigger on ")+conflict.entity);
          }
          if(!this.validateScenes(cfg)) return;
          const missing=(cfg.inputs||[]).find(b=>b.kind!=="service"&&(!b.entity||b.kind==="event"&&!b.gesture?.trim()));
          if(missing){
            this.page="lights";this.navArea="inputs";this.openInput=missing.id;this.draw();
            return this.notice(t("Completa la entrada y el gesto en Pulsadores e interruptores.","Complete input and gesture in Buttons and switches."));
          }
          this.reviewConfig(cfg,grants=>this.request("save", data.revision, cfg, grants));
        },
        "active",
      );
      this.node(header, "output");
    }
    if (data.calendar_errors?.length)
      this.node(
        main,
        "p",
        t("Calendarios sin datos disponibles · ", "Unavailable calendars · ") +
          data.calendar_errors.join(", "),
        "warn",
      );
    const translate = (name) =>
      this.t(
        {
          Access: "Acceso",
          Day: "Día",
          Twilight: "Crepúsculo",
          Evening: "Anochecer",
          Night: "Noche",
          "After midnight": "Madrugada",
          hold: "En pausa",
          profile: "Perfil",
          manual: "Manual",
          observe: "Observación",
          inhibited: "Inhibido",
          no_scene: "Sin escena vigente",
          no_target: "Sin objetivo",
          missing_bridge: "Adaptador REST no disponible",
          duplicate_owner: "Otra instalación tiene permiso",

          ready: "Control real",
          blocked: "Bloqueada",
          unavailable: "No disponible",
          starting: "Iniciando",
          recalculating: "Calculando",
          not_dimmable: "Sin regulación",
          local_sync: "Sincronización local",
          error: "Error",
          disabled: "Desactivada",
          confirmed: "Objetivo alcanzado",
          pending: "Pendiente de confirmación",
          transition: "En transición",
          retrying: "Reintentando",
          failed: "Sin confirmación",
          unconfirmed: "El brillo no coincide",
          bridge_error: "Error del adaptador REST",
        }[name] || name,
        name,
      );
    const lights = Object.keys(cfg.lights);
    const friendly = (k) => this.h.states[k]?.attributes.friendly_name || k;
    if (this.page === "effects" || this.page === "lights") {
      const list = this.node(main, "datalist");
      list.id = "entities";
      for (const key of Object.keys(this.h.states).sort())
        list.append(new Option(friendly(key), key));
    }
    const axes = { zones: t("Zonas", "Zones"), groups: t("Grupos", "Groups") };
    const hasSets = Object.keys(axes).some(
      (a) => Object.keys(cfg[a] || {}).length,
    );
    const emptyScope = () => ({ zones: [], groups: [] });
    const hasScope = (s) => s.zones.length + s.groups.length > 0;
    const matches = (s, k) =>
      !s ||
      (hasScope(s) &&
        Object.keys(axes).every(
          (a) =>
            !s[a].length ||
            s[a].some((id) => this.collectionMembers(cfg,a,id).includes(k)),
        ));
    const scopePicker = (parent, s, change, filter = false) => {
      const scope = this.node(parent, "div", null, "scope");
      const buttons = [];
      for (const [a, label] of Object.entries(axes)) {
        const items = a==="zones"?Object.keys(this.zoneOptions(cfg)).map(id=>[id,cfg[a][id]]):this.sortedCollections(cfg[a]);
        if (!items.length) continue;
        const row = this.node(scope, "div", null, "week");
        this.node(row, "strong", label);
        for (const [id, item] of items) {
          const button = this.button(row, a==="zones"?this.zonePath(cfg,id):item.name, () => {
            s[a] = s[a].includes(id)
              ? s[a].filter((x) => x !== id)
              : [...s[a], id];
            update();
            change();
          });
          buttons.push([button, a, id]);
        }
      }
      const preview = this.node(scope, "small");
      const update = () => {
        for (const [b, a, id] of buttons) {
          b.textContent = a==="zones"?this.zonePath(cfg,id):cfg[a][id].name;
          b.setAttribute("aria-pressed", String(s[a].includes(id)));
        }
        const keys = lights.filter(
          (k) => (filter && !hasScope(s)) || matches(s, k),
        );
        preview.textContent = keys.length
          ? (keys.length === 1
              ? t("1 luz · ", "1 light · ")
              : keys.length + t(" luces · ", " lights · ")) +
            keys.map(friendly).join(", ")
          : t("Sin luces seleccionadas", "No lights selected");
      };
      update();
      return update;
    };
    if (this.page === "collections") {
      this.node(
        main,
        "p",
        t(
          "Una luz puede estar en varias zonas y grupos. Cambiar sus miembros actualiza las acciones vinculadas al guardar.",
          "A light can belong to multiple zones and groups. Saving membership changes updates linked actions.",
        ),
      );
      let updateBulk;
      const refreshers=[];
      const updateAll=()=>{for(const refresh of refreshers)refresh();updateBulk?.();this.updateDraft()};
      const columns = this.node(main, "div", null, "collections");
      const requested=this.openSet;
      this.openSet=null;
      // Preserve expansion during redraws, separately for each GLM installation.
      this.collectionOpen??=new Set();
      const stateKey=(axis,id)=>[this.data.entry,axis,id].join("/");
      const reveal=new Set();
      if(requested){
        const zones=cfg.zones||{};
        let id=requested;
        while(id&&zones[id]&&!reveal.has(id)){reveal.add(id);id=zones[id].parent}
      }
      for (const [a, label] of Object.entries(axes)) {
        const section = this.card(columns, label);
        const items = (cfg[a] ??= {});
        const noun = a === "zones" ? t("Zona", "Zone") : t("Grupo", "Group");
        this.node(section,"small",a==="zones"?
          t("Despliega una zona para navegar por sus subzonas.","Expand a zone to navigate its subzones."):
          t("Combina zonas completas y luces individuales; las luces compartidas se cuentan una vez.","Combine whole zones and individual lights; shared lights count once."));
        const add=(parent="")=>{
          let n=1;
          while(Object.values(items).some(x=>x.name===noun+" "+n))n++;
          const id=this.uid();
          items[id]={name:noun+" "+n,members:[],...(parent?{parent}:{})};
          this.openSet=id;
          this.redraw();
          const field=[...this.root.querySelectorAll(".collection-list")].find(el=>el.dataset.collectionId===id)
            ?.querySelector('input[data-field="name"]');
          field?.focus();field?.select();
        };
        this.button(section,a==="zones"?t("+ Nueva zona","+ New zone"):t("+ Nuevo grupo","+ New group"),()=>add(),"active");
        const tree=this.node(section,"div",null,a==="zones"?"zone-tree":"group-tree");
        const sorted=this.sortedCollections(items);
        const byParent=new Map();
        for(const [id,item] of sorted){
          const parent=a==="zones"&&item.parent&&Object.hasOwn(items,item.parent)?item.parent:"";
          if(!byParent.has(parent))byParent.set(parent,[]);
          byParent.get(parent).push([id,item]);
        }
        const visited=new Set();
        const render=(parent,id,item)=>{
          if(visited.has(id))return;visited.add(id);
          const card=this.node(parent,"details",null,"effect collection-list"+(a==="zones"?" zone-node":""));
          card.dataset.collectionId=id;
          card.dataset.collectionAxis=a;
          const state=stateKey(a,id);
          card.open=requested===id||a==="zones"&&reveal.has(id)||this.collectionOpen.has(state);
          if(card.open)this.collectionOpen.add(state);
          card.ontoggle=()=>{
            if(!card.isConnected)return;
            if(card.open)this.collectionOpen.add(state);else this.collectionOpen.delete(state);
          };
          const head=this.node(card,"summary");
          const title=this.node(head,"strong",item.name);
          const count=this.node(head,"span",null,"badge");
          const children=byParent.get(id)||[];
          const refresh=()=>{
            title.textContent=item.name;
            const size=this.collectionMembers(cfg,a,id).length;
            count.textContent=size===1?t("1 luz","1 light"):size+t(" luces"," lights");
          };
          refreshers.push(refresh);refresh();
          // A branch opens to its children first; configuration stays in an explicit fold.
          if(a==="zones"){
            const content=this.node(card,"div",null,"zone-content");
            if(children.length){
              const childList=this.node(content,"div",null,"zone-children");
              for(const [childId,child] of children)render(childList,childId,child);
            }
            this.button(content,t("+ Nueva subzona","+ New subzone"),()=>add(id));
          }
          const fold=a==="zones"&&children.length?this.node(card,"details",null,"zone-settings"):card;
          if(fold!==card){
            this.node(fold,"summary",t("Configurar zona","Configure zone"));
            fold.open=requested===id;
          }
          const editor=this.node(fold,"div",null,"editor");
          this.field(editor,item,"name",t("Nombre","Name"),null,updateAll);
          if(a==="zones"){
            this.field(editor,item,"parent",t("Zona superior","Parent zone"),{"":t("Sin zona superior","No parent"),...this.zoneParents(cfg,id)},()=>{this.openSet=id;this.redraw()}).value=item.parent||"";
            this.node(editor,"small",t("Luces directas (las de las subzonas se incluyen automáticamente).","Direct lights (subzone lights are included automatically)."));
          }else if(Object.keys(cfg.zones||{}).length){
            const linked=this.node(editor,"fieldset",null,"linked-zones");
            this.node(linked,"legend",t("Zonas completas","Whole zones"));
            for(const [zone,path] of Object.entries(this.zoneOptions(cfg))){
              const check=this.field(linked,{on:(item.zones||[]).includes(zone)},"on",path,null,on=>{
                item.zones=on?[...(item.zones||[]),zone]:(item.zones||[]).filter(z=>z!==zone);
                updateAll();
              });
              check.dataset.zoneRef=zone;
            }
            this.node(editor,"small",t("Luces individuales adicionales","Additional individual lights"));
          }
          for(const k of lights){
            const check=this.field(editor,{on:item.members.includes(k)},"on",friendly(k),null,on=>{
              item.members=on?[...item.members,k]:item.members.filter(x=>x!==k);updateAll();
            });
            check.dataset.lightMember=k;
          }
          const blockers=()=>{
            const messages=[];
            const used=Object.values(cfg.effects).filter(e=>e.scope?.[a].includes(id)||e.application?.[a].includes(id));
            if(a==="zones"&&Object.values(items).some(z=>z.parent===id))
              messages.push(t("Mueve las subzonas antes de eliminar.","Move subzones before deleting."));
            if((cfg.inputs||[]).some(b=>b.axis===a.slice(0,-1)&&b.target===id))
              messages.push(t("Desvincula las entradas antes de eliminar.","Unlink inputs before deleting."));
            const linkedGroups=a==="zones"?Object.values(cfg.groups||{}).filter(g=>(g.zones||[]).includes(id)):[];
            if(linkedGroups.length)
              messages.push(t("Antes de eliminar, desvincula estos grupos: ","Unlink these groups before deleting: ")+linkedGroups.map(g=>g.name).join(", "));
            if(used.length)
              messages.push(t("Antes de eliminar, desvincula estas acciones: ","Unlink these actions before deleting: ")+used.map(e=>e.name).join(", "));
            return messages;
          };
          const warning=this.node(editor,"small");
          const remove=this.button(editor,t("Eliminar","Delete"),()=>{
            const blocked=blockers();
            if(blocked.length){this.notice(blocked.join(" "));return}
            if(confirm(t("¿Eliminar sin borrar las luces? ","Delete without removing lights? ")+item.name)){
              delete items[id];this.collectionOpen.delete(state);this.lightFilter=null;this.redraw();
            }
          },"danger");
          const refreshDelete=()=>{
            const blocked=blockers();
            warning.textContent=blocked.join(" ");
            warning.hidden=!blocked.length;remove.disabled=Boolean(blocked.length);
          };
          refreshers.push(refreshDelete);refreshDelete();
        };
        if(a==="zones"){
          for(const [id,item] of byParent.get("")||[])render(tree,id,item);
          // Keep invalid imported drafts inspectable; the backend rejects invalid parents/cycles.
          for(const [id,item] of sorted)if(!visited.has(id))render(tree,id,item);
        }else for(const [id,item] of sorted)render(tree,id,item);
      }
      if (hasSets) {
        const bulk = this.card(
          main,
          t(
            "Asignar perfil a varias luces",
            "Assign profile to multiple lights",
          ),
        );
        bulk.classList.add("level-intermediate");
        this.node(
          bulk,
          "small",
          t(
            "Selecciona zonas o grupos. Al combinar ambos solo se incluyen las luces que coinciden en ambos. Se aplica una vez a los miembros actuales.",
            "Choose zones or groups. Combining both selects their intersection. Applies once to current members.",
          ),
        );
        const s = emptyScope(),
          choice = { profile: "" };
        const update = () =>
          (apply.disabled =
            !choice.profile || !lights.some((k) => matches(s, k)));
        const preview = scopePicker(bulk, s, update);
        updateBulk = () => {
          preview();
          update();
        };
        const apply = this.button(
          bulk,
          t("Aplicar perfil", "Apply profile"),
          () => {
            const keys = lights.filter((k) => matches(s, k));
            if (
              !confirm(
                cfg.profiles[choice.profile].name +
                  " → " +
                  keys.map(friendly).join(", "),
              )
            )
              return;
            for (const k of keys) cfg.lights[k].profile = choice.profile;
            this.redraw();
            this.notice(
              t(
                "Perfil asignado. Pulsa Guardar.",
                "Profile assigned. Click Save.",
              ),
            );
          },
          "active",
        );
        const select = this.field(
          bulk,
          choice,
          "profile",
          t("Perfil", "Profile"),
          {
            "": t("Selecciona un perfil", "Choose profile"),
            ...Object.fromEntries(
              Object.entries(cfg.profiles).map(([id, p]) => [id, p.name]),
            ),
          },
          update,
        );
        select.oninput = () => {
          choice.profile = select.value;
          update();
        };
        bulk.append(apply);
        update();
      }
    }
    const target = (parent, e, k, label) => {
      if ((e.all && cfg.lights[k]?.exclude_global) || !matches(e.scope, k)) {
        this.node(
          parent,
          "small",
          (label ? label + " · " : "") +
            t("Fuera de la selección", "Outside selection"),
        );
        return;
      }
      const value = e.targets[k],
        mode =
          value == null
            ? "inherit"
            : value === -1
              ? "exclude"
              : value === 0
                ? "off"
                : "custom";
      const holder = this.node(parent, "div", null, "target");
      const choice = this.field(
        holder,
        { mode },
        "mode",
        label,
        {
          inherit:
            t("Heredar", "Inherit") +
            " · " +
            (e.all || e.scope ? e.level + " %" : t("Fuera", "Out")),
          exclude: t("Excluir", "Exclude"),
          off: t("Apagar", "Off"),
          custom: t("Brillo propio", "Custom level"),
        },
        (v) => {
          level.parentElement.hidden = v !== "custom";
          if (v === "inherit") delete e.targets[k];
          else
            e.targets[k] =
              v === "exclude" ? -1 : v === "off" ? 0 : level.valueAsNumber;
        },
      );
      choice.setAttribute("aria-label", friendly(k) + " · " + e.name);
      const level = this.field(
        holder,
        { value: value > 0 ? value : e.level || 1 },
        "value",
        "%",
        null,
        (v) => (e.targets[k] = v),
      );
      level.min = 1;
      level.max = 100;
      level.parentElement.hidden = mode !== "custom";
    };
    const origin = (input, unit, source, base) => {
      const hint = this.node(input.parentElement, "small", null, "origin");
      const update = () => {
        const inherited = input.value === "";
        input.classList.toggle("inherited", inherited);
        hint.textContent = inherited
          ? t("Heredado · ", "Inherited · ") + source()
          : t("Propio · ", "Custom · ") + input.value + unit;
      };
      input.addEventListener("input", update);
      base?.addEventListener("input", update);
      update();
    };
    const participants = (parent, map, exclude, base) => {
      const details = this.node(parent, "details",null,"scene-levels");
      details.glmOwner=map;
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
        origin(
          box,
          " %",
          () => t("Escena ", "Scene ") + (base.value || "—") + " %",
          base,
        );
        box.oninput = () => {
          if (box.value === "") delete map[id];
          else map[id] = box.valueAsNumber;
          this.updateDraft();
        };
      }
    };
    const remove = (parent, items, id) =>
      this.button(
        parent,
        t("Eliminar", "Delete"),
        () => {
          if (
            !confirm(items===cfg.lights?[t("¿Retirar solo de GLM y quitar sus gestos directos?","Remove from GLM and delete direct bindings?"),id,this.dependencies(cfg,id)].join("\n"):t("¿Eliminar esta definición?", "Remove this definition?"))
          )
            return;
          delete items[id];
          if (items === cfg.lights) {
            if(cfg.inputs)cfg.inputs=cfg.inputs.filter(b=>b.axis!=="light"||b.target!==id||["start","stop","toggle_action"].includes(b.command));
            for (const a of Object.keys(axes))
              for (const item of Object.values(cfg[a] || {}))
                item.members = item.members.filter((k) => k !== id);
            for (const p of Object.values(cfg.profiles))
              for (const plan of [p, ...(p.variants || [])])
                for (const r of plan.rules) {
                  delete r.overrides[id];
                  if (r.transitions) delete r.transitions[id];
                }
            for (const e of Object.values(cfg.effects)) {
              delete e.targets[id];
              if(e.application)e.application.lights=e.application.lights.filter(k=>k!==id);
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
    const addEffect = (effect) => {
      cfg.effects[this.uid()] = effect;
      this.drafts.add(effect);
      this.redraw();
      const first = this.root.querySelector(".effect");
      first.open = true;

      const name = first.querySelector("input");
      name.focus({ preventScroll: true });
      name.select();
    };
    const clone = (parent, items, id) =>
      this.button(parent, t("Duplicar", "Duplicate"), () => {
        const copy = structuredClone(items[id]);
        copy.name += " (2)";
        if (items === cfg.effects) return addEffect(copy);
        items[this.uid()] = copy;
        this.redraw();
      });
    const controlHelp = (banner, health, permitted) => {
      // Prefer the runtime's actual check results; tolerate older snapshots.
      const blockers = health?.control_blockers ?? [
        ...(!health?.healthy ? [{reason:"engine_not_ready",lights:[]}] : []),
        ...(!permitted.length ? [{reason:"no_authorized_lights",lights:[]}] : []),
        ...(Object.keys(data.state?.sessions || {}).length ? [{reason:"active_sessions",lights:[]}] : []),
        ...permitted.flatMap(k => (data.status?.[k]?.checks?.reasons || []).map(reason => ({reason,lights:[k]}))),
      ];
      const grouped = new Map();
      for (const {reason,lights:keys} of blockers) {
        if (!grouped.has(reason)) grouped.set(reason,new Set());
        for (const k of keys) grouped.get(reason).add(k);
      }
      if (this.dirty) grouped.set("unsaved_changes",new Set());
      if (!grouped.size) grouped.set("checks_pending",new Set());
      const messages = {
        engine_not_ready: [t("Motor no preparado","Engine not ready"),t("Espera un ciclo válido; revisa Diagnóstico si persiste.","Wait for a successful cycle; check Diagnostics if it persists.")],
        no_authorized_lights: [t("No hay luces autorizadas","No authorized lights"),t("Autoriza al menos una luz en Luces y guarda.","Authorize at least one light in Lights and save.")],
        active_sessions: [t("Hay acciones activas","Active actions"),t("Cancela las sesiones activas antes de habilitar Control.","Stop active sessions before enabling Control.")],
        unsaved_changes: [t("Cambios sin guardar","Unsaved changes"),t("Guarda o descarta los cambios antes de cambiar de modo.","Save or discard changes before switching mode.")],
        blocked: [t("Autoridad externa bloqueada","External authority blocked"),t("Recupera la autoridad desde el controlador externo de forma coordinada; no elimines la protección.","Coordinate the handover from the external controller; do not remove its guard.")],
        unavailable: [t("Luz no disponible","Light unavailable"),t("Comprueba la conexión y el estado del dispositivo en Home Assistant.","Check the device connection and state in Home Assistant.")],
        no_scene: [t("Sin escena vigente","No current scene"),t("Revisa el perfil y la programación de la luz.","Review the light profile and schedule.")],
        no_target: [t("Sin consigna","No target"),t("Revisa el perfil, la escena o el estado manual de la luz.","Review the light profile, scene or manual state.")],
        not_dimmable: [t("Intensidad incompatible","Incompatible brightness"),t("Configura 0 o 100 % para una luz que solo admite encendido y apagado.","Use 0 or 100% for an on/off-only light.")],
        missing_bridge: [t("Adaptador REST no disponible","REST bridge unavailable"),t("Comprueba que el servicio REST configurado existe.","Check that the configured REST service exists.")],
        duplicate_owner: [t("Otra instalación tiene permiso","Another installation has permission"),t("Revisa las autorizaciones y coordina la cesión antes de continuar.","Review permissions and coordinate the handover before continuing.")],
        local_sync: [t("Sincronización local pendiente","Local synchronization pending"),t("Comprueba la entidad de contacto local y espera su sincronización.","Check the local contact entity and wait for synchronization.")],
        error: [t("Error de entrega","Delivery error"),t("Revisa el último fallo en Diagnóstico.","Review the last failure in Diagnostics.")],
        checks_pending: [t("Comprobaciones pendientes","Checks pending"),t("Espera la actualización del motor y revisa Diagnóstico.","Wait for an engine update and review Diagnostics.")],
      };
      const details = this.node(banner,"details",null,"control-help");
      details.dataset.key = "control-help";
      details.id = "glm-control-help";
      details.open = true;
      const title = t("¿Por qué no puedo activar Control?","Why can't I enable Control?");
      this.node(details,"summary",title);
      const list = this.node(details,"ul");
      for (const [reason,keys] of grouped) {
        const [label,advice] = messages[reason] || [translate(reason),messages.checks_pending[1]];
        const li = this.node(list,"li");
        this.node(li,"strong",label + (keys.size ? " · " + [...keys].map(friendly).join(", ") : ""));
        this.node(li,"div",advice);
        if (reason === "blocked") for (const k of keys) {
          const light = cfg.lights[k];
          if (!light?.guard) continue;
          const state = data.status?.[k]?.authority ?? this.h.states[light.guard]?.state ?? "—";
          this.node(li,"div",friendly(k) + " · " + light.guard + " · " +
            t("Actual: ","Current: ") + state + " · " + t("Requerido: ","Required: ") + light.required);
        }
      }
      const links = this.node(details,"div",null,"row");
      if (this.page !== "log") this.button(links,t("Abrir Diagnóstico","Open Diagnostics"),()=>go("log"));
      if (grouped.has("no_authorized_lights") || [...grouped.values()].some(keys=>keys.size))
        this.button(links,t("Revisar luces","Review lights"),()=>go("lights"));
      return title + " " + [...grouped.keys()].map(reason => messages[reason]?.[0] || translate(reason)).join(" · ");
    };
    const master = () => {
      const modes = {
        observe: t("Observación", "Observation"),
        control: t("Control", "Control"),
        inhibited: t("Inhibido", "Inhibited"),
      };
      const current = data.mode || "observe",
        health = data.health;
      const permitted = lights.filter((k) => cfg.lights[k].live);
      const banner = this.node(
        main,
        "div",
        null,
        "banner master" + (current === "control" ? " live" : ""),
      );
      const bar = this.node(banner, "div", null, "row");
      this.node(
        bar,
        "strong",
        data.entries[this.entry] +
          " · " +
          lights.length +
          t(" luces", " lights"),
      );
      this.node(bar, "strong", modes[current]);
      if (!health) return;
      const delegated = new Set(health.availability?.authorities?.flatMap(g => g.lights) || []);
      const effective = permitted.filter(k => health.healthy && !delegated.has(k) &&
        data.status?.[k]?.gate === "ready" && data.status[k].actual != null);
      const info =
        current === "control"
          ? permitted.length + t(" luces autorizadas", " authorized lights") +
            t(" · Control efectivo · ", " · Effective control · ") + effective.length + "/" + lights.length
          : current === "observe"
            ? t(
                "Se simulan las acciones sin enviar órdenes.",
                "Actions are simulated without sending commands.",
              )
            : t(
                "Envío suspendido. Los objetivos siguen calculándose.",
                "Output paused. Targets still update.",
              );
      this.node(banner, "small", info);
      const buttons = this.node(banner, "div", null, "mode-buttons");
      for (const [id, label] of Object.entries(modes)) {
        const button = this.button(buttons, label, () => {
          if (
            id === "control" &&
            !confirm(
              t(
                "Activar control real puede enviar órdenes inmediatamente. Revisa las automatizaciones externas y la autoridad de estas luces: ",
                "Live control may send commands immediately. Check external automations and authority for: ",
              ) + permitted.map(friendly).join(", "),
            )
          )
            return;
          this.request("mode", id, data.revision);
        });
        button.dataset.mode = id;
        button.disabled = this.dirty || current === id || (id === "control" && !health.ready);
        button.setAttribute("aria-pressed", String(id === current));
      }
      if (!health.healthy)
        this.node(
          banner,
          "strong",
          t("Motor sin ciclo válido reciente", "No recent successful cycle"),
          "warn",
        );
      if (current !== "control" && (!health.ready || this.dirty)) {
        const helpText = controlHelp(banner,health,permitted);
        const control = buttons.querySelector("[data-mode=control]");
        control.title = helpText;
        control.setAttribute("aria-describedby","glm-control-help");
      } else if (this.dirty) {
        this.node(banner,"small",t("Guarda o descarta antes de cambiar de modo.","Save or discard before switching mode."));
      }
    };
    if (this.page === "summary") {
      if (this.dirty) {
        master();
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
      const effects = Object.entries(cfg.effects)
        .filter(([, e]) => e.enabled)
        .sort(
          ([, a], [, b]) => (a.display_order ?? 0) - (b.display_order ?? 0),
        );
      master();
      const heading = this.node(main, "div", null, "row");
      const hidden = effects.some(([, e]) => e.quick_visible === false);
      const all = hidden && this.showAllActions;
      this.node(
        heading,
        "h3",
        all
          ? t("Todas las acciones", "All actions")
          : t("Acciones rápidas", "Quick actions"),
      );
      if (hidden)
        this.button(
          heading,
          all
            ? t("Solo rápidas", "Quick only")
            : t("Todas las acciones", "All actions"),
          () => {
            this.showAllActions = !all;
            this.refreshContent(main);
          },
        );
      this.button(heading, t("Editar", "Edit"), () => {
        this.overviewScroll = main.parentElement.scrollTop;
        this.showAllActions = false;
        this.page = "effects";
        this.draw();
      });
      const actions = this.node(main, "div", null, "actions overview");
      if (!effects.length)
        this.node(
          actions,
          "small",
          t(
            "Crea o habilita un ambiente en Editar.",
            "Create or enable an effect under Edit.",
          ),
        );
      if (
        !all &&
        effects.length &&
        effects.every(([, e]) => e.quick_visible === false)
      )
        this.node(
          actions,
          "small",
          t("Sin acciones rápidas", "No quick actions"),
        );
      let active;
      for (const [k, e] of effects) {
        const s = data.state.sessions?.[k];
        const outside = !all && e.quick_visible === false;
        if (outside && !s) continue;
        if (outside && !active) {
          this.node(
            main,
            "h3",
            t("Acciones ocultas activas", "Active hidden actions"),
          );
          active = this.node(main, "div", null, "actions hidden-active");
        }
        const b = this.button(
          outside ? active : actions,
          null,
          () => this.request("session", k, !s),
          s ? "active" : "",
        );
        b.setAttribute("aria-pressed", String(!!s));
        const icon = this.node(b, "ha-icon");
        icon.setAttribute(
          "icon",
          s
            ? "mdi:stop-circle-outline"
            : e.kind === "temporary"
              ? "mdi:timer-outline"
              : "mdi:play-circle-outline",
        );
        if (e.icon) icon.setAttribute("icon", e.icon);
        if (e.icon_color) icon.style.color = e.icon_color;
        const text = this.node(b, "span", e.name);
        this.node(text, "small", this.actionLabel(e, s));
        if(s){
          const pending=Object.values(data.status||{}).flatMap(r=>(r.candidates||[]).filter(c=>c.id===k&&["waiting_night","condition_unknown"].includes(c.reason)));
          if(pending.length)this.node(text,"small",pending.length+" · "+(pending.some(c=>c.reason==="condition_unknown")?t("Condición solar desconocida","Solar condition unknown"):t("Esperando a que anochezca","Waiting until dark")));
        }
        if (s?.end) {
          const clock = this.node(b, "time");
          clock.dataset.end = s.end;
          clock.dataset.limit =
            s.start != null ? s.end - s.start : e.duration * 60;
        }
      }
      this.tick(main);
      this.node(main, "h3", t("Luces", "Lights"));
      const filter = (this.lightFilter ??= emptyScope());
      for (const a of Object.keys(axes))
        filter[a] = filter[a].filter((id) => Object.hasOwn(cfg[a] || {}, id));
      const cards = new Map();
      const updateVisibility = () => {
        for (const [k, card] of cards)
          card.hidden = hasScope(filter) && !matches(filter, k);
      };
      if (hasSets) {
        const filters = this.node(main, "details",null,"level-intermediate");
        filters.open = !!this.filtersOpen;
        const caption = this.node(filters, "summary");
        const describe = () => {
          caption.textContent =
            t("Filtrar luces", "Filter lights") +
            (hasScope(filter)
              ? " · " +
                lights.filter((k) => matches(filter, k)).length +
                " / " +
                lights.length
              : "");
        };
        filters.ontoggle = () => {
          if (filters.isConnected) this.filtersOpen = filters.open;
        };
        describe();
        scopePicker(
          filters,
          filter,
          () => {
            updateVisibility();
            describe();
          },
          true,
        );
        this.button(filters, t("Ver todas", "Show all"), () => {
          this.lightFilter = null;
          this.filtersOpen = false;
          this.draw();
        });
      }
      const grid = this.node(main, "div", null, "grid");
      for (const k of lights) {
        const r = data.status[k] || {},
          box = this.node(grid, "section");
        cards.set(k, box);
        box.hidden = hasScope(filter) && !matches(filter, k);
        const top = this.node(box, "div", null, "row");
        this.node(top, "h3", friendly(k));
        const owner = data.health?.availability?.authorities?.find(g => g.lights.includes(k));
        const locked = owner || r.gate === "blocked" || r.checks?.reasons?.includes("blocked");
        const gateLabel = r.actual == null ? t("Luz no disponible", "Light unavailable")
          : owner?.kind === "unknown" ? t("Autoridad no disponible", "Authority unavailable")
          : owner?.kind === "external" && owner.alias
            ? t("Control externo · ", "External control · ") + owner.alias
          : locked ? t("Control bloqueado", "Control blocked") : translate(r.gate || "—");
        const badge = this.node(top, "span", gateLabel, "badge");
        badge.style.overflowWrap = "anywhere";
        badge.style.whiteSpace = "normal";
        const meter = this.node(box, "div", null, "meter");
        for (const [caption, n] of [
          [t("Real", "Actual"), r.actual],
          [t("Objetivo", "Target"), r.level],
        ]) {
          const part = this.node(meter, "div");
          this.node(part, "small", caption);
          this.node(part, "strong", this.levelLabel([k],n));
          this.node(this.node(part, "div", null, "track"), "i").style.width =
            (n ?? 0) + "%";
        }
        const info = this.node(box, "div", null, "info");
        this.node(
          info,
          "strong",
          cfg.effects[r.source]?.name || translate(r.source || "—"),
        );
        this.sceneLine(
          info,
          r.scene_icon,
          r.scene_icon_color,
          t("Escena base · ", "Base scene · ") + translate(r.scene || "—"),
        );
        this.node(info,"small",k,"level-advanced");
        const profile = cfg.profiles[cfg.lights[k].profile];
        if (profile && r.scene)
          this.node(
            info,
            "small",
            translate(profile.name) +
              " · " +
              (r.program || t("Predeterminada", "Default")),"level-intermediate",
          );
        for (const [target, by] of Object.entries(r.inhibited || {}))
          this.node(
            info,
            "small",
            cfg.effects[target]?.name +
              t(" inhibida por ", " suppressed by ") +
              cfg.effects[by]?.name,
          );
        if (r.upcoming)
          this.sceneLine(
            info,
            r.next_icon,
            r.next_icon_color,
            t("Después · ", "Next · ") +
              translate(r.upcoming[1]) +
              " · " +
              new Date(r.upcoming[0] * 1000).toLocaleString(this.h.language, {
                weekday: "short",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: this.h.config?.time_zone,
              }) +
              (r.next_level == null ? "" : " · " + r.next_level + " %"),
          );
        if (r.delivery && r.gate === "ready")
          this.node(
            box,
            "small",
            translate(r.phase),
            r.phase === "failed" ? "warn" : "muted",
          );
        const controls = this.node(box, "div", null, "controls");
        for (const [label, v] of [
          [t("Encender", "On"), cfg.lights[k].manual],
          [t("Apagar", "Off"), 0],
          ["Auto", null],
        ]) {
          const b = this.button(controls, label, () =>
            this.request("manual", k, v),
          );
          b.disabled = Boolean(locked || r.actual == null || data.mode === "inhibited" ||
            (data.mode === "control" && (!data.health?.healthy || !cfg.lights[k].live || r.gate !== "ready")));
          b.setAttribute("aria-label", label + " · " + friendly(k));
          b.setAttribute(
            "aria-pressed",
            String((data.state.manual?.[k]?.level ?? null) === v),
          );
        }
      }
    }
    if (this.page === "matrix") {
      this.node(
        main,
        "p",
        t(
          "Elige el perfil de cada luz y cómo participa en cada ambiente.",
          "Choose each light’s profile and effect participation.",
        ),
      );
      const wrap = this.node(main, "div", null, "matrix");
      wrap.tabIndex = 0;
      wrap.setAttribute("role", "region");
      wrap.setAttribute("aria-label", t("Asignaciones", "Assignments"));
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
        this.node(this.node(row, "td", friendly(k)), "small"," · "+k,"level-advanced");
        this.field(this.node(row, "td"), cfg.lights[k], "profile", "", {
          "": "Manual",
          ...Object.fromEntries(
            Object.entries(cfg.profiles).map(([id, p]) => [
              id,
              translate(p.name),
            ]),
          ),
        });
        for (const e of Object.values(cfg.effects)) {
          target(this.node(row, "td"), e, k, "");
        }
      }
    }
    if (this.page === "log") {
      this.button(main,t("Historial de decisiones","Decision history"),()=>this.openJournal());
      this.button(main,t("Por qué se eligió esta programación","Explain schedule"),()=>this.planning("why"));
      if(this.h.user?.is_admin) this.button(main,t("Descargar diagnóstico anonimizado","Download anonymized diagnostics"),()=>this.planning("support"));
      const guide = this.card(main,t("¿Por qué está así mi luz?","Why is my light in this state?"));
      guide.classList.add("guided-diagnostics");
      this.node(guide,"small",t("Consulta la última decisión del motor. Esta guía no envía órdenes ni cambia la configuración.","Inspect the engine's last decision. This guide sends no commands and changes no settings."));
      if (this.dirty) {
        this.node(guide,"p",t("Guarda o descarta el borrador para consultar un diagnóstico coherente.","Save or discard the draft to inspect a consistent diagnosis."),"warn");
      } else if (!lights.length) {
        this.node(guide,"p",t("No hay luces configuradas.","No configured lights."));
        this.button(guide,t("Abrir Luces","Open Lights"),()=>go("lights"));
      } else {
        const selection={light:lights.includes(this.diagnosticLight)?this.diagnosticLight:lights[0]};
        const renderGuide=()=>{
          this.diagnosticLight=selection.light;
          output.replaceChildren();
          const k=selection.light,l=cfg.lights[k],r=data.status?.[k];
          if (!r || r.level===undefined) {
            this.node(output,"p",t("Aún no hay una decisión del motor para esta luz.","The engine has not reported a decision for this light yet."));
            return;
          }
          const level=v=>v==null?t("Desconocido","Unknown"):this.levelLabel([k],v);
          this.node(output,"strong",t("Real: ","Actual: ")+level(r.actual)+" · "+t("Objetivo: ","Target: ")+level(r.level));
          const source=cfg.effects[r.source]?.name || (r.source==="profile"?cfg.profiles[l.profile]?.name:translate(r.source));
          this.node(output,"p",t("Origen del objetivo: ","Target source: ")+([source,r.scene].filter(Boolean).join(" · ")||"—"));
          if(r.delivery) {
            const d=r.delivery;
            const stamp=v=>v?new Date(v*1000).toLocaleString(this.h.language):"—";
            this.node(output,"small",[t("Entrega: ","Delivery: ")+translate(d.phase),
              t("Intentos: ","Attempts: ")+(d.attempts??0),
              t("Última confirmación: ","Last confirmation: ")+stamp(d.confirmed)].join(" · "));
          }
          const findings=new Map();
          const add=(key,es,en,tipEs,tipEn)=>findings.set(key,[t(es,en),t(tipEs,tipEn)]);
          const reasons=new Set([...(r.checks?.reasons||[]),r.gate]);
          if ((data.mode||"observe")==="observe") add("observe","Modo Observación","Observation mode","GLM calcula objetivos sin controlar la luz.","GLM calculates targets without controlling the light.");
          if (r.gate==="inhibited") add("inhibited","Control inhibido","Control inhibited","Revisa el modo maestro; inhibir no apaga la luz.","Review master mode; inhibiting does not turn the light off.");
          if (!l.live) add("permission","Sin permiso individual","No individual permission","Revisa los permisos en Luces antes de autorizar control real.","Review permissions in Lights before authorizing live control.");
          if (reasons.has("blocked")) add("blocked","Autoridad externa bloqueada","External authority blocked",
            (l.guard?l.guard+" · Actual: "+(r.authority??"—")+" · Requerido: "+l.required+". ":"")+ "Recupera la autoridad desde el controlador externo; conserva la protección.",
            (l.guard?l.guard+" · "+(r.authority??"—")+" ≠ "+l.required+". ":"")+"Coordinate handover from the external controller; keep the guard.");
          if (reasons.has("unavailable")) add("unavailable","Dispositivo no disponible","Device unavailable","Comprueba su conexión y estado en Home Assistant.","Check its connection and state in Home Assistant.");
          if (reasons.has("no_scene")||reasons.has("no_target")) add("target","Sin escena vigente o consigna","No current scene or target","Revisa el perfil, horario y estado manual.","Review profile, schedule and manual state.");
          if (reasons.has("not_dimmable")) add("binary","Intensidad incompatible","Incompatible brightness","Revisa si la luz solo admite encendido y apagado.","Check whether the light only supports on/off.");
          if (reasons.has("duplicate_owner")) add("owner","Otra instalación tiene permiso","Another installation has permission","Revisa las autorizaciones y coordina la cesión.","Review authorizations and coordinate handover.");
          if (reasons.has("missing_bridge")||reasons.has("local_sync")) add("bridge","Adaptador o sincronización local","Bridge or local synchronization","Comprueba el servicio y contacto local sin eliminar salvaguardas.","Check the service and local contact without removing safeguards.");
          const phase=r.delivery?.phase||r.phase;
          if (phase==="failed"||reasons.has("error")) add("delivery","Orden sin confirmar o error de entrega","Unconfirmed command or delivery error","Comprueba conexión y registro de HA; una automatización externa también podría intervenir, pero no está demostrado.","Check connection and HA log; an external automation may also be involved but is not proven.");
          else if (["pending","transition","retrying","recalculating"].includes(phase)) add("delivery","Entrega en curso","Delivery in progress","Espera a que termine la transición o comprobación.","Wait for the transition or confirmation check.");
          for (const reason of reasons) if (reason && !["observe","inhibited","ready","disabled","blocked","unavailable","no_scene","no_target","not_dimmable","duplicate_owner","missing_bridge","local_sync","error"].includes(reason))
            add("other:"+reason,translate(reason),reason,"Consulta los detalles técnicos de la luz.","Inspect the light's technical details.");
          for (const a of r.candidates||[]) if (["waiting_night","condition_unknown"].includes(a.reason)) {
            const name=cfg.effects[a.id]?.name||a.id;
            add("action:"+a.id,name+" · "+(a.reason==="waiting_night"?"Esperando a que anochezca":"Condición solar desconocida"),
              name+" · "+(a.reason==="waiting_night"?"Waiting until dark":"Solar condition unknown"),
              "La acción permanece activa, pero su objetivo no es elegible para esta luz.","The action remains active, but its target is not eligible for this light.");
          }
          if (!findings.size) {
            this.node(output,"p",r.level!=null&&r.actual===r.level?t("La luz coincide con el objetivo vigente.","The light matches its current target."):
              t("No hay una causa confirmada en la última decisión; consulta los detalles técnicos.","No confirmed cause in the last decision; inspect technical details."));
          }
          for (const [label,tip] of findings.values()) {
            const item=this.node(output,"div");
            this.node(item,"strong",label);
            this.node(item,"p",tip);
          }
          const links=this.node(output,"div",null,"row");
          this.button(links,t("Revisar esta luz","Review this light"),()=>{this.revealLight=k;go("lights")});
          if(l.profile) this.button(links,t("Revisar programación","Review schedule"),()=>go("profiles"));
          if((r.candidates||[]).length||cfg.effects[r.source]) this.button(links,t("Revisar acciones","Review actions"),()=>go("effects"));
        };
        const picker=this.node(this.node(guide,"label",t("Seleccionar luz","Select light")),"select");
        for (const k of lights) picker.add(new Option(friendly(k),k));
        picker.value=selection.light;
        picker.onchange=()=>{selection.light=picker.value;renderGuide()};
        const output=this.node(guide,"div",null,"guided-diagnostic-result");
        renderGuide();
      }
      if (cfg.inputs?.length) {
        const panel = this.card(main,t("Últimas órdenes de entrada","Last input commands"));
        const outcomes={inactive:t("Modo sin control","Not in control"),started:t("Acción activada","Action started"),
          stopped:t("Acción cancelada","Action cancelled"),applied:t("Orden aceptada","Accepted"),
          partial:t("Aceptada en parte","Partially accepted"),condition:t("Condición incumplida","Condition not met"),
          skipped:t("Sin destinos disponibles o condición incumplida","No available targets or unmet condition")};
        for(const b of cfg.inputs){
          const report=data.input_reports?.[b.id];
          this.node(panel,"div",[b.kind==="service"?b.id:b.entity,b.kind==="event"?b.gesture:b.kind,
            b.command,b.effect&&["start","stop","toggle_action"].includes(b.command)?cfg.effects[b.effect]?.name:
              b.axis==="light"?friendly(b.target):cfg[b.axis+"s"]?.[b.target]?.name,
            report?new Date(report.at*1000).toLocaleString(this.h.language):"—",
            outcomes[report?.result]||t("Sin registro","No record")].join(" · "));
          if(data.input_lux?.[b.id])this.luxReadingRow(panel,b);
        }
      }
      if (data.health) {
        master();
        const h = data.health;
        const card = this.card(
          main,
          t("Preparación para control real", "Live control readiness"),
        );
        this.node(
          card,
          "strong",
          h.ready
            ? t("Preparado para activar", "Ready to enable")
            : t("Revisión pendiente", "Review needed"),
        );
        this.node(
          card,
          "div",
          t("Último ciclo · ", "Last cycle · ") +
            (h.last_cycle ? new Date(h.last_cycle).toLocaleString() : "—") +
            " · " +
            (h.duration ?? "—") +
            " ms",
        );
        this.node(card, "div", t("Incidencias · ", "Issues · ") + h.errors);
        const breakdown = h.availability;
        if (breakdown?.authorities) {
          this.node(card, "div", [
            t("Luces no disponibles", "Unavailable lights") + " · " + breakdown.unavailable.length,
            t("Bloqueadas por autoridad", "Authority blocks") + " · " + breakdown.blocked.length,
            t("Fallos de entrega", "Delivery failures") + " · " + breakdown.delivery_failures.length,
          ].join(" / "));
          for (const g of breakdown.authorities)
            this.node(card, "div",
              (g.kind === "unknown" ? t("Autoridad desconocida", "Unknown authority")
                : g.kind === "external" && g.alias
                  ? t("Control externo · ", "External control · ") + g.alias
                  : t("Control bloqueado", "Control blocked")) +
              " · " + g.entity + " (" + (g.value ?? "—") + " ≠ " + g.required +
              ") · " + g.lights.map(k => friendly(k)).join(", "));
          for (const k of breakdown.unavailable)
            this.node(card, "div", friendly(k) + " · " + t("No disponible", "Unavailable"));
        }
        if (!lights.some((k) => cfg.lights[k].live))
          this.node(
            card,
            "small",
            t(
              "Autoriza al menos una luz en Luces y guarda.",
              "Authorize at least one light in Lights and save.",
            ),
          );
        if (Object.keys(data.state.sessions || {}).length)
          this.node(
            card,
            "small",
            t(
              "Cancela las sesiones antes de activar el control.",
              "Stop sessions before enabling control.",
            ),
          );
        this.node(
          card,
          "small",
          t(
            "Revisa las automatizaciones externas. La autoridad de respaldo es opcional. Inhibir no apaga las luces ni cancela órdenes ya enviadas.",
            "Review external automations. External authority is optional. Inhibiting does not turn off lights or cancel issued commands.",
          ),
        );
        for (const k of lights) {
          const c = data.status[k]?.checks;
          if (!c) continue;
          const line = this.node(card, "details");
          line.dataset.key = "check:" + k;
          this.node(
            line,
            "summary",
            friendly(k) +
              " · " +
              (c.permitted
                ? t("Autorizada", "Authorized")
                : t("Sin permiso", "Not authorized")) +
              " · " +
              (c.ready
                ? t("Comprobaciones correctas", "Checks passed")
                : c.reasons.map(translate).join(", ")),
          );
          this.node(
            line,
            "div",
            (c.scheduled
              ? t("Perfil · ", "Profile · ") +
                (cfg.profiles[cfg.lights[k].profile]?.name || "—")
              : t("Manual", "Manual")) +
              " · " +
              c.limits.join("–") +
              " %",
          );
          this.node(
            line,
            "div",
            t("Regulación · ", "Dimming · ") +
              (c.dimmable == null
                ? t("Sin datos", "Unknown")
                : c.dimmable
                  ? t("Sí", "Yes")
                  : t("Solo encendido y apagado", "On/off only")),
          );
          this.node(
            line,
            "div",
            t("Autoridad · ", "Authority · ") +
              (c.guard
                ? cfg.lights[k].guard +
                  " = " +
                  cfg.lights[k].required +
                  " · " +
                  (data.status[k].authority ?? "—")
                : t("Sin respaldo externo", "No external guard")),
          );
        }
      }
      const history = this.card(
        main,
        t(
          "Última evaluación automática por acción",
          "Last automatic evaluation per action",
        ),
      );
      this.node(
        history,
        "small",
        t(
          "Desde la última carga. Cambiar una acción borra su registro. Consulta debajo qué acción controla cada luz.",
          "Since last load. Editing an action clears its record. See below for per-light decisions.",
        ),
      );
      if (!this.dirty)
        this.button(
          history,
          t("Actualizar", "Refresh"),
          () => this.request(),
          "refresh",
        );
      this.node(
        history,
        "small",
        this.dirty
          ? t(
              "Actualización en pausa por cambios sin guardar.",
              "Refresh paused for unsaved changes.",
            )
          : t("Actualización automática cada 5 s.", "Refreshes every 5 s."),
      );
      const reasons = {
        started: t("Activación automática", "Automatic start"),
        restart: t("Temporizador reiniciado", "Timer restarted"),
        already: t("Ya estaba activa", "Already active"),
        conditions: t(
          "Condiciones incumplidas o sin datos",
          "Conditions unmet or unknown",
        ),
        delay: t("Inicio pendiente", "Start pending"),
        resume: t("Se mantiene activa", "Remains active"),
        cancel: t("Evento cancelado manualmente", "Event cancelled manually"),
        exit: t("Fin de la señal de activación", "Activation signal ended"),
      };
      for (const [id, e] of Object.entries(cfg.effects)) {
        if (!e.trigger) continue;
        const report = data.reports?.[id];
        const row = this.node(history, "details");
        row.dataset.key = "action:" + id;
        this.node(
          row,
          "summary",
          e.name +
            " · " +
            (!e.enabled
              ? t("Deshabilitada", "Disabled")
              : report
                ? reasons[report.reason] +
                  " · " +
                  new Date(report.at * 1000).toLocaleString()
                : t("Sin registro", "No record")),
        );
        this.node(row, "small", e.trigger + " → " + e.match);
        if (report?.trace?.length && e.conditions?.items?.length && !this.dirty)
          this.trace(row, e.conditions, report.trace, false);
      }
      const debug = this.node(main, "div",null,"level-advanced");
      for (const k of lights) {
        const r = data.status[k] || {},
          fold = this.node(debug, "details", null, "effect fold"),
          head = this.node(fold, "summary"),
          box = this.node(fold, "div", null, "editor");
        fold.dataset.key = "light:" + k;
        this.node(head, "strong", friendly(k));
        this.node(
          head,
          "span",
          [
            translate(r.phase || r.gate),
            cfg.effects[r.source]?.name || translate(r.source),
          ]
            .filter(Boolean)
            .join(" · "),
          "muted",
        );
        this.node(
          head,
          "span",
          t("Real ", "Actual ") +
            this.levelLabel([k],r.actual) + " · " +
            t("Objetivo ", "Target ") + this.levelLabel([k],r.level),
          "badge",
        );
        const dev = this.h.states[k];
        const row = (name, value) =>
          this.node(box, "div", name + " · " + (value ?? "—"));
        const why=this.node(box,"details");
        why.dataset.key="why:"+k;
        this.node(why,"summary",t("¿Por qué está así?","Why this state?"));
        const l=cfg.lights[k], manual=r.intervention;
        const line=(label,v)=>this.node(why,"p",label+" · "+v);
        line(t("Base","Base"),[cfg.profiles[l.profile]?.name,r.program||t("Predeterminada","Default"),
          r.scene||"—",r.scheduled==null?"—":r.scheduled+" %"].filter(Boolean).join(" / "));
        line(t("Origen","Source"),manual?.forced?t("Encendido forzado","Forced on"):cfg.effects[r.source]?.name||translate(r.source));
        const end=r.end||r.manual_end;
        if(end)line(t("Vence","Expires"),new Date(end*1000).toLocaleString(this.h.language));
        else if(r.source==="manual")line("Auto",manual?.policy?.startsWith("while_")?t("Al soltar","On release"):t("Al cancelar","On cancel"));
        const reasons={winner:t("Seleccionada","Selected"),blocked:t("Inhibida por","Blocked by"),
          priority:t("Menor prioridad o desempate","Priority or tie-break"),forced:t("Encendido forzado","Forced on"),
          manual:t("Control manual","Manual control"),skipped:t("Excluida","Skipped"),
          waiting_night:t("Esperando a que anochezca","Waiting until dark"),
          condition_unknown:t("Condición solar desconocida","Solar condition unknown")};
        for(const a of r.candidates||[])line(cfg.effects[a.id]?.name||a.id,
          ["P"+a.priority,a.level+" %",reasons[a.reason],cfg.effects[a.blocked_by]?.name].filter(Boolean).join(" · "));
        line(t("Permiso de control","Control permission"),[l.live?t("Autorizada","Authorized"):t("Sin autorizar","Not authorized"),
          l.guard,r.authority,translate(r.gate)].filter(Boolean).join(" · "));
        line(t("Entrega","Delivery"),[translate(r.phase||r.gate),t("Objetivo ","Target ")+this.levelLabel([k],r.level),t("Real ","Actual ")+this.levelLabel([k],r.actual)].join(" · "));
        row(t("Entidad", "Entity"), k);
        row(t("Estado", "State"), translate(r.gate));
        row(t("Autoridad", "Guard"), r.authority);
        if(r.intervention){
          const v=r.intervention;
          row(t("Origen manual","Manual origin"),v.origin);
          row(t("Vuelta a Auto","Return to Auto"),v.end?
            new Date(v.end*1000).toLocaleString(this.h.language,{timeZone:this.h.config?.time_zone}):
            v.policy.startsWith("while_")?t("Al salir de la posición","When released"):
            t("Hasta cancelar o pulsar Auto","Until cancelled or Auto"));
        }
        if (r.delivery) {
          const d = r.delivery;
          const stamp = (x) =>
            x
              ? new Date(x * 1000).toLocaleString(this.h.language, {
                  timeZone: this.h.config?.time_zone,
                })
              : "—";
          row(t("Seguimiento", "Delivery"), translate(d.phase));
          if (d.sent) {
            row(
              t("Última orden", "Last command"),
              d.target + " % · " + stamp(d.sent),
            );
            row(t("Intentos", "Attempts"), d.attempts);
            row(t("Confirmación en HA", "HA confirmation"), stamp(d.confirmed));
            if (d.next)
              row(t("Próxima comprobación", "Next check"), stamp(d.next));
            if (d.error)
              row(t("Último error", "Last error"), translate(d.error));
          }
          if (d.phase === "failed" && !this.dirty)
            this.button(
              box,
              t("Reintentar objetivo vigente", "Retry current target"),
              () => {
                if (
                  confirm(
                    t(
                      "¿Recalcular y reintentar el control real de ",
                      "Recalculate and retry live control for ",
                    ) +
                      friendly(k) +
                      "?",
                  )
                )
                  this.request("retry", k);
              },
            );
        }
        row(
          t("Origen", "Source"),
          cfg.effects[r.source]?.name || translate(r.source),
        );
        row(t("Escena", "Scene"), translate(r.scene));
        row(
          t("Programación", "Schedule"),
          r.program || t("Predeterminada", "Default"),
        );
        row(
          t("Transición solicitada", "Requested fade"),
          r.transition != null ? r.transition + " s" : "—",
        );
        row(
          t("Horario / objetivo / real", "Scheduled / target / actual"),
          [r.scheduled, r.level, r.actual]
            .map(n=>this.levelLabel([k],n))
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
      const events = this.node(main, "details", null, "effect fold level-advanced");
      events.dataset.key = "events";
      this.node(
        events,
        "summary",
        t("Registro reciente", "Recent log") + " · " + (data.log?.length || 0),
      );
      const list = this.node(events, "div", null, "editor");
      for (const event of [...(data.log || [])].reverse())
        this.node(
          list,
          "p",
          new Date(event.at * 1000).toLocaleString() +
            " · " +
            event.light +
            " · " +
            (event.outage
              ? (event.outage === "started" ? t("Inicio de indisponibilidad", "Unavailable")
                : t("Recuperación", "Recovered") + " · " + event.duration + " s") +
                (event.required ? " · " + event.required : "")
              : (cfg.effects[event.source]?.name || translate(event.source)) +
            " · " +
            translate(event.phase || event.gate) +
            " · " +
            (event.level ?? "—")),
        );
    }
    if (this.page === "lights") {
      const id = { v: "" };
      const addRow = this.node(main, "div", null, "add-light");
      this.candidatePicker(addRow,cfg,id,"v",t("Nueva luz","New light"));
      this.button(addRow, "＋", () => {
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
          this.revealLight = id.v;
          this.redraw();
        }
      }).setAttribute("aria-label", t("Añadir luz", "Add light"));
      const discovery=this.node(main,"details",null,"discovery");
      discovery.dataset.key="discovery";
      const allLights=Object.keys(this.h.states).filter(k=>this.isLamp(k));
      const ignored=()=>new Set(cfg.discovery?.ignored||[]);
      const heading=this.node(discovery,"summary");
      const content=this.node(discovery,"div",null,"editor glm-guide");
      const prefs={status:"pending",scope:"recommended",capability:"all",query:"",zone:"",purpose:""};
      const picked=new Set();
      const purposeLabels={"":t("Sin clasificar","Unclassified"),path:t("Paso","Path"),ambient:t("Ambiental","Ambient"),
        decorative:t("Decorativa","Decorative"),task:t("Trabajo","Task"),safety:t("Seguridad","Safety")};
      this.node(content,"p",t("Adopta luces existentes en Home Assistant como borrador sin permisos de control. Ignorar es reversible.","Adopt existing Home Assistant lights as an unauthorized draft. Ignoring is reversible."));
      const filters=this.node(content,"div",null,"discovery-filters");
      const list=this.node(content,"div");
      const selection=this.node(content,"div");
      const info=k=>this.candidateMetadata(k);
      const status=k=>cfg.lights[k]?"managed":ignored().has(k)?"ignored":"pending";
      const setIgnored=(k,on)=>{
        const ids=ignored();if(on)ids.add(k);else ids.delete(k);
        cfg.discovery={ignored:[...ids]};picked.delete(k);this.updateDraft();drawDiscovery();
      };
      const fieldOptions=(key,label,options)=>this.field(filters,prefs,key,label,options,()=>drawDiscovery());
      fieldOptions("status",t("Estado","Status"),{pending:t("Pendientes","Pending"),ignored:t("Ignoradas","Ignored"),managed:t("Gestionadas","Managed"),all:t("Todas","All")});
      fieldOptions("scope",t("Mostrar candidatos","Show candidates"),this.candidateScopes());
      fieldOptions("capability",t("Capacidad","Capability"),{all:t("Todas","All"),binary:t("Encendido/apagado","On/off"),dimmer:t("Regulable/color","Dimmable/color"),unknown:t("Desconocida","Unknown")});
      fieldOptions("query",t("Nombre, área o fabricante","Name, area or manufacturer"),null);
      this.field(selection,prefs,"zone",t("Zona para la selección","Zone for selection"),{"":t("Sugerir por área HA","Suggest from HA area"),none:t("Sin zona","No zone"),...Object.fromEntries(Object.keys(cfg.zones||{}).map(k=>[k,this.zonePath(cfg,k)]))});
      this.field(selection,prefs,"purpose",t("Clasificación funcional","Functional classification"),purposeLabels);
      const chosen=this.node(selection,"small");
      const adopt=this.button(selection,t("Revisar adopción","Review adoption"),()=>{
        const keys=[...picked].filter(k=>status(k)==="pending"&&this.h.states[k]);
        if(!keys.length)return;
        const plan=keys.map(k=>{
          const {areaName}=info(k);
          const z=prefs.zone==="none"?null:prefs.zone||Object.keys(cfg.zones||{}).find(id=>cfg.zones[id].name.toLowerCase()===areaName.toLowerCase());
          return {k,z};
        });
        if(!confirm(t("Añadir sin autorizar control:","Add without granting control:")+"\n"+plan.map(({k,z})=>friendly(k)+" · "+(cfg.zones?.[z]?.name||t("Sin zona","No zone"))).join("\n")))return;
        for(const {k,z} of plan){
          cfg.lights[k]={live:false,enabled:true,profile:"",minimum:1,maximum:100,transition:3,manual:100,guard:"",required:"on",contact:""};
          if(prefs.purpose)cfg.lights[k].purpose=prefs.purpose;
          if(z&&!cfg.zones[z].members.includes(k))cfg.zones[z].members.push(k);
        }
        this.revealLight=plan[0].k;this.redraw();
      });
      const drawDiscovery=()=>{
        const visible=k=>(prefs.scope==="recommended"&&status(k)!=="pending")||this.candidateMatches(k,prefs.scope);
        for(const k of picked)if(!visible(k))picked.delete(k);
        heading.textContent=t("Descubrir y adoptar luces","Discover and adopt lights")+" · "+allLights.filter(k=>status(k)==="pending"&&visible(k)).length;
        list.replaceChildren();
        const q=prefs.query.toLowerCase();
        for(const k of allLights){
          const state=status(k),meta=info(k);
          if(!visible(k)||prefs.status!=="all"&&state!==prefs.status||prefs.capability!=="all"&&meta.type!==prefs.capability||
             ![friendly(k),k,meta.areaName,meta.manufacturer,meta.platform,...meta.labels].join(" ").toLowerCase().includes(q))continue;
          const row=this.node(list,"div",null,"row");
          const name=[friendly(k),k,meta.areaName,meta.manufacturer].filter(Boolean).join(" · ");
          if(state==="pending"){
            const label=this.node(row,"label",name);const check=this.node(label,"input");check.type="checkbox";check.checked=picked.has(k);
            check.oninput=()=>{if(check.checked)picked.add(k);else picked.delete(k);updateChosen()};
            this.button(row,t("Ignorar","Ignore"),()=>setIgnored(k,true));
          }else{
            this.node(row,"span",name+" · "+(state==="ignored"?t("Ignorada","Ignored"):t("Gestionada","Managed")));
            if(state==="ignored")this.button(row,t("Recuperar","Restore"),()=>setIgnored(k,false));
          }
        }
        if(!list.children.length)this.node(list,"p",t("No hay resultados","No results"));
        updateChosen();
      };
      const updateChosen=()=>{chosen.textContent=picked.size+" · "+t("seleccionadas","selected");adopt.disabled=!picked.size;};
      drawDiscovery();

      const tools = this.node(main, "div", null, "filters");
      const search = this.node(tools, "input");
      search.type = "search";
      search.placeholder = t("Nombre o entidad", "Name or entity");
      search.setAttribute("aria-label", t("Buscar luces", "Find lights"));
      const count = this.node(tools, "span", null, "badge");
      count.setAttribute("role", "status");
      const scope = { zones: [], groups: [] },
        items = new Map();
      const normalize = (x) =>
        x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
      const update = () => {
        let n = 0;
        const q = normalize(search.value.trim());
        for (const [k, item] of items) {
          item.hidden = !(
            normalize(friendly(k) + " " + k).includes(q) &&
            (!hasScope(scope) || matches(scope, k))
          );
          if (!item.hidden) n++;
        }
        count.textContent = n + " / " + lights.length;
      };
      search.oninput = update;
      let refresh;
      this.button(tools, t("Ver todas", "Show all"), () => {
        search.value = "";
        scope.zones = [];
        scope.groups = [];
        refresh?.();
        update();
      });
      if (Object.keys(axes).some((a) => Object.keys(cfg[a] || {}).length)) {
        const filters = this.node(tools, "details");
        this.node(filters, "summary", t("Zonas y grupos", "Zones and groups"));
        refresh = scopePicker(filters, scope, update, true);
      }
      for (const [k, l] of Object.entries(cfg.lights)) {
        const fold = this.node(main, "details", null, "effect fold");
        items.set(k, fold);
        const head = this.node(fold, "summary");
        this.node(head, "strong", friendly(k));
        const profile = this.node(head, "span", null, "muted"),
          mode = this.node(head, "span", null, "badge");
        const summarize = () => {
          profile.textContent = l.enabled
            ? translate(cfg.profiles[l.profile]?.name || "Manual")
            : t("Sin horario", "Unscheduled");
          mode.textContent = l.live
            ? t("Autorizada", "Authorized")
            : t("Observación", "Observation");
        };
        summarize();
        fold.addEventListener("input", summarize);
        if (this.revealLight === k) {
          this.revealLight = null;
          fold.open = true;
          head.focus();
        }
        const box = this.node(fold, "div", null, "editor");
        this.node(box, "small", k,"level-advanced");
        this.field(box, l, "profile", t("Perfil", "Profile"), {
          "": "Manual",
          ...Object.fromEntries(
            Object.entries(cfg.profiles).map(([id, p]) => [
              id,
              translate(p.name),
            ]),
          ),
        });
        this.field(box, l, "enabled", t("Horario", "Schedule"));
        this.field(box,{purpose:l.purpose||""},"purpose",t("Clasificación funcional","Functional classification"),
          {"":t("Sin clasificar","Unclassified"),path:t("Paso","Path"),ambient:t("Ambiental","Ambient"),
           decorative:t("Decorativa","Decorative"),task:t("Trabajo","Task"),safety:t("Seguridad","Safety")},v=>{
             if(v)l.purpose=v;else delete l.purpose;this.updateDraft();
          }).parentElement.classList.add("level-intermediate");
        this.field(
          box,
          l,
          "live",
          t("Permitir control real", "Allow live control"),
        );
        this.field(box,{exclude_global:!!l.exclude_global},"exclude_global",
          t("Excluir de acciones globales","Exclude from global actions"),null,v=>{
            if(v) l.exclude_global=true;
            else delete l.exclude_global;
            this.updateDraft();
          });
        this.node(box,"small",t("Solo afecta a «Todas las luces». Se mantienen las acciones individuales, por zona o grupo.",
          "Only affects All lights. Individual, zone and group actions still apply."));
        const attrs = this.h.states[k]?.attributes || {};
        const modes = this.lampModes(k) || [];
        const basic = modes.length === 1 && modes[0] === "onoff";
        if (basic) this.node(box, "small", t(
          "Solo encendido y apagado. Utiliza escenas al 0 % o al 100 %.",
          "On/off only. Use scenes at 0% or 100%."));
        const section = (title) => {
          const el = this.node(box, "details");
          this.node(el, "summary", title);
          return el;
        };
        const limits = basic ? null : section(t("Límites de intensidad", "Brightness limits"));
        const inputs = section(t("Entradas y órdenes locales", "Inputs and local commands"));
        limits?.classList.add("level-intermediate");
        inputs.classList.add("level-advanced");
        const advanced = this.node(box, "details",null,"level-advanced");
        this.node(
          advanced,
          "summary",
          t("Control externo y respaldo", "External control and fallback"),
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
        })) {
          if (basic && ["minimum", "maximum", "manual"].includes(field)) continue;
          if (field === "transition" && attrs.supported_features != null &&
              !(attrs.supported_features & 32)) continue;
          const target = { minimum: limits, maximum: limits, guard: advanced,
            required: advanced, contact: inputs, bridge: inputs }[field] || box;
          const input = this.field(target, l, field, title, null,
            ["guard", "required"].includes(field) ? () => renderAliases() : null);
          if (input.type === "number") {
            input.min = field === "transition" ? 0 : 1;
            input.max = field === "transition" ? 300 : 100;
            input.step = "any";
          }
        }
        if (limits) box.append(limits);
        box.append(inputs);
        const diagnostic = section(t("Diagnóstico", "Diagnostics"));
        diagnostic.classList.add("level-advanced");
        this.node(diagnostic, "small", t("Estado", "State") + " · " +
          (this.h.states[k]?.state ?? "—") + " · " + (modes.join(", ") || "—"));
        box.append(advanced);
        this.button(advanced,t("Configurar respaldo","Configure fallback"),()=>{
          const {d,body}=this.inspectDialog(t("Autoridad externa","External authority"));
          const draft={guard:l.guard,required:l.required};
          this.node(body,"p",t("GLM solo podrá actuar cuando la señal coincida. Si falta, bloqueará las órdenes. El dispositivo externo debe gestionar el respaldo.","GLM can only act while the signal matches. If missing, commands are blocked. The external device must provide fallback."));
          this.field(body,draft,"guard",t("Señal","Signal"));
          this.field(body,draft,"required",t("Estado permitido","Allowed state"));
          const error=this.node(body,"p");error.setAttribute("role","alert");
          this.button(body,t("Revisar","Review"),()=>{
            const current=this.h.states[draft.guard]?.state;
            if(!/^(sensor|binary_sensor|input_boolean)\.[a-z0-9_]+$/.test(draft.guard)||!draft.required.trim()||["unknown","unavailable"].includes(draft.required))return error.textContent=t("Revisa señal y estado.","Check signal and state.");
            if(!confirm([k,draft.guard+" = "+draft.required,t("Ahora","Now")+" · "+(current??"—"),current===draft.required?t("Coincide","Matches"):t("Bloqueado","Blocked")].join("\n")))return;
            Object.assign(l,draft);d.close();this.revealLight=k;this.redraw();
          });
        });
        const maintenance=section(t("Dependencias y mantenimiento","Dependencies and maintenance"));
        this.node(maintenance,"p",this.dependencies(cfg,k)||"—");
        this.button(maintenance,t("Poner en observación","Switch to observation"),()=>{
          if(!confirm(k+" · "+t("Se revoca el control real al guardar. Se conserva la programación.","Saving revokes live control. Scheduling is preserved.")))return;
          l.live=false;this.revealLight=k;this.redraw();
        }).disabled=!l.live;
        this.button(maintenance,t("Buscar asociaciones","Find associations"),()=>this.directory(cfg,(page,area)=>{this.page=page;this.navArea=area;this.draw()},k));
        this.node(maintenance,"p",t("El destino queda en observación. Revisa autoridad, sensor local, medidor y REST. No se transfieren intervenciones activas ni se borra la entidad de Home Assistant.","The destination stays in observation. Review authority, local sensor, meter and REST. Active overrides are not transferred. Home Assistant entities are retained."));
        const target=this.candidatePicker(maintenance,cfg,{next:""},"next",t("Destino","Destination"));
        for(const [copy,title] of [[false,t("Sustituir","Replace")],[true,t("Duplicar","Duplicate")]])this.button(maintenance,title,()=>{
          const next=target.value;if(!next)return target.focus();
          this.reviewTransfer(cfg,k,next,copy);
        });
        maintenance.classList.add("level-intermediate");
        remove(maintenance,cfg.lights,k);box.append(maintenance);
      }
      update();
      // One editor per authorization condition, shared by every matching light.
      const aliases = this.node(main, "div",null,"level-advanced");
      const renderAliases = () => {
        aliases.replaceChildren();
        const pairs = new Map();
        const pairKey = (entity, required) => JSON.stringify([entity, required]);
        for (const light of Object.values(cfg.lights)) {
          if (!light.guard || !light.required) continue;
          const id = pairKey(light.guard, light.required);
          if (!pairs.has(id))
            pairs.set(id, { entity: light.guard, required: light.required, count: 0 });
          pairs.get(id).count++;
        }
        for (const item of cfg.external_states || []) {
          const id = pairKey(item.entity, item.required);
          if (!pairs.has(id))
            pairs.set(id, { entity: item.entity, required: item.required, count: 0 });
        }
        if (!pairs.size) return;
        const card = this.card(aliases, t("Controladores externos", "External controllers"));
        this.node(card, "p", t(
          "Opcional. Asocia un valor exacto a un nombre. Solo el estado permitido autoriza órdenes. Los demás valores bloquean el control.",
          "Optional. Name an exact state. Only the required state permits commands. All other states block control.",
        ));
        for (const { entity, required, count } of pairs.values()) {
          const box = this.node(card, "details");
          box.open = true;
          this.node(box, "summary", entity + " · " + required + " · " +
            (count ? t("Luces", "Lights") + " " + count : t("Sin uso", "Unused")));
          if (count) {
            const members = Object.keys(cfg.lights).filter(k =>
              cfg.lights[k].guard === entity && cfg.lights[k].required === required);
            this.node(box, "p", t("Luces vinculadas · ", "Linked lights · ") +
              members.map(friendly).join(", "));
          }
          for (const item of cfg.external_states || []) {
            if (item.entity !== entity || item.required !== required) continue;
            const row = this.node(box, "div", null, "editor");
            this.field(row, item, "value", t("Estado externo", "External state"));
            const name = this.field(row, item, "alias", t("Nombre visible", "Display name"));
            name.maxLength = 80;
            const validate = () => {
              hint.textContent = !this.validAlias(item, cfg.external_states)
                ? t("Indica un estado distinto, disponible y único y un nombre.", "Enter a unique known external state and a name.") : "";
            };
            const hint = this.node(row, "small");
            row.oninput = () => box.querySelectorAll(".editor").forEach(el => el.checkAlias?.());
            row.checkAlias = validate;
            validate();
            this.button(row, t("Quitar alias", "Remove alias"), () => {
              cfg.external_states.splice(cfg.external_states.indexOf(item), 1);
              if (!cfg.external_states.length) delete cfg.external_states;
              renderAliases();
              this.updateDraft();
            });
          }
          if (count) this.button(box, t("＋ Estado externo", "＋ External state"), () => {
            (cfg.external_states ??= []).push({ entity, required, value: "", alias: "" });
            renderAliases();
            this.updateDraft();
          });
        }
      };
      renderAliases();
      const inputCard = this.card(main, t("Pulsadores e interruptores", "Buttons and switches"));
      inputCard.id = "glm-inputs";
      inputCard.querySelector("h3")?.setAttribute("tabindex", "-1");
      this.node(inputCard,"p",t(
        "Cada gesto ejecuta una sola orden en modo Control. Usa Seguir estado si el interruptor ya actúa sobre la salida. Para eventos del bus utiliza una automatización con run_input.",
        "Each gesture runs one command in Control mode. Follow state if the switch already operates the output. For bus events use an automation with run_input."));
      const addInput=(seed={})=>{
        const id=this.uid();
        (cfg.inputs??=[]).push({id,entity:"",kind:"event",gesture:"",command:"toggle",axis:"light",
          target:seed.entity?"":lights[0]||"",policy:"next",seconds:300,meter:"",lux:30,...seed});
        this.openInput=id;this.updateDraft();drawInputs();
        rows.querySelector("details[open]")?.scrollIntoView?.({block:"nearest"});
      };
      const groupKey=b=>b.kind==="service"?"service":b.entity||"";
      const drawInputs = () => {
        rows.replaceChildren();
        const groups=new Map();
        for(const b of cfg.inputs||[]){
          const key=groupKey(b);
          if(!groups.has(key)){
            const group=this.node(rows,"section");
            group.style.cssText="border-left:3px solid var(--primary-color);padding:0 10px;overflow-wrap:anywhere;min-width:0";
            groups.set(key,group);
            this.node(group,"h3",key==="service"?"Home Assistant":key?friendly(key):t("Nueva entrada","New input"));
            if(key && key!=="service"){
              this.node(group,"div",key);
              this.field(group,{active:!cfg.inputs.some(x=>groupKey(x)===key&&x.source_enabled===false)},"active",t("Entrada habilitada","Input enabled"),null,v=>{
                for(const x of cfg.inputs)if(groupKey(x)===key)x.source_enabled=v;
                this.updateDraft();
              });
              this.button(group,t("＋ Gesto","＋ Gesture"),()=>addInput({entity:key,kind:b.kind==="event"?"event":"rise"}));
              this.button(group,t("Eliminar entrada","Remove input"),()=>{
                const affected=cfg.inputs.filter(x=>groupKey(x)===key);
                if(!confirm([key,...affected.map(x=>[x.gesture||x.kind,x.command,x.effect||x.target].join(" · "))].join("\n")))return;
                cfg.inputs=cfg.inputs.filter(x=>groupKey(x)!==key);this.redraw();
              });
              const replacement=this.field(group,{v:""},"v",t("Otra entrada","Other input"),{"":"—",...Object.fromEntries(Object.keys(this.h.states).filter(x=>x!==key&&/^(event|sensor|binary_sensor|input_boolean|switch)\./.test(x)).map(x=>[x,friendly(x)]))});
              replacement.parentElement.classList.add("level-advanced");
              for(const [copy,label] of [[true,t("Duplicar entrada","Duplicate input")],[false,t("Sustituir entrada","Replace input")]])this.button(group,label,()=>{
                const dest=replacement.value;if(!dest)return replacement.focus();
                const moved=cfg.inputs.filter(x=>groupKey(x)===key).map(x=>({...x,entity:dest,id:copy?this.uid():x.id,source_enabled:false}));
                const inputs=[...cfg.inputs.filter(x=>copy||groupKey(x)!==key),...moved];
                if(cfg.inputs.some(x=>groupKey(x)===dest)||moved.some(x=>this.inputConflict({inputs},x)||(x.kind==="event"?!/^(event|sensor)\./.test(dest):dest.startsWith("event."))))return this.notice(t("Entrada en uso o incompatible","Input in use or incompatible"));
                if(confirm([label,key+" → "+dest,t("Entrada desactivada","Input disabled"),...moved.map(x=>(x.gesture||x.kind)+" → "+(x.effect||x.target))].join("\n"))){cfg.inputs=inputs;this.redraw()}
              });
              this.button(group,t("Detectar aquí","Detect here"),()=>this.detectInput(addInput,key));
            }
          }
          const box=this.node(groups.get(key),"details");
          box.ontoggle=()=>{if(!box.open && rows.contains(box) && groupKey(b)!==key)drawInputs()};
          box.open = this.openInput === b.id;
          const heading = this.node(box,"summary");
          const row = this.node(box,"div",null,"editor");
          const refresh = () => {this.openInput=b.id;this.updateDraft();drawInputs()};
          const field = (key,title,opts,change) => this.field(row,b,key,title,opts,change);
          this.field(row,{active:b.enabled!==false},"active",t("Gesto habilitado","Gesture enabled"),null,v=>{b.enabled=v;this.updateDraft()});
          this.button(row,t("Duplicar gesto","Copy gesture"),()=>addInput({...structuredClone(b),id:this.uid(),enabled:false,gesture:"",entity:"",source_enabled:true}));
          const kinds = {event:t("Gesto o evento","Gesture or event"), rise:"OFF → ON",fall:"ON → OFF",
            change:t("Cualquier cambio","Either edge"),while_on:t("Mientras esté en ON","While ON"),
            while_off:t("Mientras esté en OFF","While OFF"),service:t("Automatización HA","HA automation")};
          const held = b.kind.startsWith("while_");
          const commands = {on:t("Encender","On"),off:t("Apagar","Off"),scene:t("Aplicar escena","Apply scene")};
          if (held || b.kind==="change") commands.follow=t("Seguir estado","Follow state");
          if (!held) Object.assign(commands,{
            toggle:t("Conmutar luz","Toggle light"),toggle_auto:t("Conmutar encendido / Automático","Toggle on / Auto"),force:t("Conmutar encendido forzado","Toggle forced on"),
            auto:"Auto",start:t("Activar acción","Start action"),stop:t("Cancelar acción","Stop action"),
            toggle_action:t("Conmutar acción","Toggle action")});
          const caption=()=>{
            const effect=["start","stop","toggle_action"].includes(b.command);
            const target=effect?cfg.effects[b.effect]?.name:b.axis==="light"&&b.target?friendly(b.target):cfg[b.axis+"s"]?.[b.target]?.name;
            const actionCfg=cfg.effects[b.effect];
            const duration=effect?(b.command==="stop"?"":actionCfg?.kind==="event"?"30 s":
              actionCfg?.duration?actionCfg.duration+" min":t("Hasta cancelar","Until cancelled")):
              b.command==="auto"?"":held?kinds[b.kind]:
              b.command==="force"?t("Hasta apagar","Until off"):b.policy==="timer"?b.seconds+" s":
              b.policy==="cancel"?t("Hasta cancelar","Until cancelled"):b.policy==="immediate"?"1 s":t("Hasta la siguiente escena","Until next scene");
            const duplicate=this.inputConflict(cfg,b);
            heading.toggleAttribute("data-conflict",duplicate);
            heading.textContent=[b.enabled===false||b.source_enabled===false?t("Desactivado","Disabled"):"",b.kind==="service"?b.id:b.kind==="event"?b.gesture||kinds.event:kinds[b.kind],
              commands[b.command],target,b.command==="scene"?row.querySelector('[data-field="scene"]')?.selectedOptions[0]?.textContent:"",
              held?"":duration,duplicate?t("⚠ Disparo duplicado. Cambia el gesto.","⚠ Duplicate trigger. Change gesture."):""].filter(Boolean).join(" · ");
          };
          box.updateCaption=caption;
          box.addEventListener("input",()=>{
            rows.querySelectorAll("details").forEach(d=>d.updateCaption?.());
          });
          caption();
          field("kind",t("Disparo","Trigger"),kinds,()=>{b.command="on";refresh()});
          if(b.kind==="service") {
            this.node(row,"small","global_lighting_manager.run_input · entry_id = "+this.entry+" · input_id = "+b.id);
          } else {
            const src=field("entity",t("Entrada","Input"),null,caption);
            if(b.kind==="event"){
              const gestures=this.node(row,"datalist");
              gestures.id="gestures-"+b.id;
              const updateGestures=()=>{
                const values=this.h.states[b.entity]?.attributes?.event_types;
                gestures.replaceChildren(...(Array.isArray(values)&&values.length?values:
                  ["single","double","triple","long","single_push","double_push","triple_push","long_push"])
                  .map(x=>new Option(x,x)));
              };
              updateGestures();
              src.addEventListener("input",updateGestures);
              field("gesture",t("Gesto exacto (event_type o estado)","Exact gesture (event_type or state)"),null,caption)
                .setAttribute("list",gestures.id);
            }
          }
          if(!held){
            
            this.field(row,{period:b.period||"always"},"period",t("Cuándo","When"),{always:t("Siempre","Always"),night:t("Solo de noche","Night only"),day:t("Solo de día","Day only")},v=>{b.period=v;refresh()});
            if(b.period!=="always"){
              b.sun_angle??=-6;
              const angle=field("sun_angle",t("Elevación solar (°)","Solar elevation (°)"));
              angle.min=-18;angle.max=0;angle.step=0.1;
            }
          }
          field("command",t("Orden","Command"),commands,refresh);
          if(b.command==="toggle_auto")this.node(row,"small",t("Una pulsación enciende y la siguiente recupera la programación vigente.","Press once to turn on and again to resume the current schedule."));
          const options = entries=>({"":"—",...Object.fromEntries(entries)});
          const action=["start","stop","toggle_action"].includes(b.command);
          if(action){
            field("effect",t("Acción","Action"),options(Object.entries(cfg.effects).map(([id,e])=>[id,e.name])));
          } else {
            field("axis",t("Destino","Target"),{light:t("Luz","Light"),group:t("Grupo","Group"),zone:t("Zona","Zone")},
              ()=>{b.target="";b.scene="";refresh()});
            const collection=cfg[b.axis+"s"]||{};
            field("target",t("Selección","Selection"),options(Object.entries(collection)
              .map(([id,v])=>[id,b.axis==="light"?friendly(id):b.axis==="zone"?this.zonePath(cfg,id):v.name])),()=>{b.scene="";refresh()});
            if(b.command==="scene"){
              const keys=b.axis==="light"?[b.target]:this.collectionMembers(cfg,b.axis+"s",b.target);
              const rules=keys.map(k=>cfg.profiles[cfg.lights[k]?.profile]?.rules||[]);
              field("scene",t("Escena predeterminada","Default scene"),options((rules[0]||[])
                .filter(r=>rules.every(rs=>rs.some(x=>x.id===r.id&&x.enabled!==false))).map(r=>[r.id,r.name])));
            }
            if(b.command==="force")this.node(box,"p",t(
              "Ignora la luminosidad y las acciones hasta otra pulsación o una orden manual. Al apagar, espera a la siguiente escena.",
              "Bypasses lux and actions until pressed again or a manual command. Off lasts until the next scene."));
            else if(!held && b.command!=="auto"){
              field("policy",t("Volver a Auto","Return to Auto"),{
                next:t("Siguiente escena","Next scene"),timer:t("Tras un plazo","After a delay"),
                cancel:t("Hasta cancelar","Until cancelled"),immediate:t("Inmediato (1 s)","Immediate (1 s)")},refresh);
              if(b.policy==="timer"){
                const seconds=field("seconds",t("Duración (s)","Duration (s)"));
                seconds.min=1;seconds.max=604800;
              }
            }
          }
          if(!["off","auto","force","stop"].includes(b.command)){
            const meter=field("meter",t("Sensor de lux (opcional)","Lux sensor (optional)"));
            meter.setAttribute("list","entities");
            const advanced=b.clear_lux!=null;
            field("lux",advanced?t("Permitir hasta (lx)","Allow up to (lx)"):t("Lux máximos","Maximum lux")).min=0;
            this.button(row,advanced?t("Usar umbral único","Use single threshold"):t("Estabilizar luminosidad","Stabilize light level"),()=>{
              if(advanced){delete b.clear_lux;delete b.dwell;delete b.missing_lux;}
              else Object.assign(b,{clear_lux:Math.min(1000000,b.lux+10),dwell:10,missing_lux:"block"});
              refresh();
            });
            if(advanced){
              field("clear_lux",t("Bloquear por encima de (lx)","Block above (lx)")).min=0;
              const wait=field("dwell",t("Permanencia (s)","Dwell (s)"));
              wait.min=0;wait.max=3600;
              field("missing_lux",t("Sin lectura","No reading"),{block:t("Bloquear encendidos","Block on"),keep:t("Mantener último permiso","Keep last decision")});
            }
            const reading=this.luxReadingRow(box,b);
            const updateReading=()=>{
              reading.hidden=!b.meter;
              reading.toggleAttribute("data-lux-reading",!!b.meter);
              if(b.meter)this.showLux(reading,b);
            };
            updateReading();
            box.addEventListener("input",updateReading);
          }
          caption();
          this.button(box,t("Eliminar asociación","Remove binding"),()=>{
            if(!confirm(heading.textContent+" · "+t("¿Eliminar asociación?","Remove binding?")))return;
            cfg.inputs.splice(cfg.inputs.indexOf(b),1);
            if(!cfg.inputs.length)delete cfg.inputs;
            refresh();
          });
        }
      };
      const rows = this.node(inputCard,"div");
      drawInputs();
      this.button(inputCard,t("＋ Asociación","＋ Binding"),()=>addInput());
      this.button(inputCard,t("Probar sin añadir","Test without adding"),()=>this.detectInput(null));
      this.button(inputCard,t("Detectar entrada","Detect input"),()=>this.detectInput(addInput));
      const delivery = this.card(
        main,
        t("Confirmación y avisos", "Confirmation and alerts"),
      );
      const defaults = { retries: 3, delay: 5, alerts: true, grace: 0 };
      this.node(delivery, "small", t(
        "La tolerancia (0–300 s) solo retrasa avisos de indisponibilidad. El bloqueo es inmediato.",
        "Grace (0–300 s) only delays unavailability alerts. Blocking is immediate.",
      ));
      delivery.classList.add("level-advanced");
      const policy = { ...defaults, ...cfg.delivery };
      const original = cfg.delivery;
      const sync = () => {
        if (
          !original &&
          Object.keys(defaults).every((k) => defaults[k] === policy[k])
        )
          delete cfg.delivery;
        else {
          cfg.delivery = { ...policy };
          if (!policy.grace && original?.grace == null) delete cfg.delivery.grace;
        }
        this.updateDraft();
      };
      for (const [key, label, min, max] of [
        ["grace", t("Tolerancia de avisos (s)", "Alert grace period (s)"), 0, 300],
        ["retries", t("Reintentos", "Retries"), 0, 5],
        ["delay", t("Espera inicial (s)", "Initial wait (s)"), 2, 60],
      ]) {
        const field = this.field(delivery, policy, key, label, null, sync);
        field.min = min;
        field.max = max;
        field.step = 1;
      }
      this.field(
        delivery,
        policy,
        "alerts",
        t("Avisos persistentes", "Persistent alerts"),
        null,
        sync,
      );
      this.node(
        delivery,
        "p",
        t(
          "La espera comienza tras la transición y se duplica con cada reintento. Con 0 solo se envía la orden inicial.",
          "The wait starts after the fade and doubles on each retry. Set 0 for one initial command only.",
        ),
      );
    }
    if (this.page === "profiles") {
      this.button(main,t("Calendario de escenas","Scene calendar"),()=>this.planning("week"));
      this.button(main, t("＋ Perfil", "＋ Profile"), () => {
        cfg.profiles[this.uid()] = { name: "Profile", rules: [] };
        this.redraw();
      });
      for (const [id, p] of Object.entries(cfg.profiles)) {
        const box = this.card(main, translate(p.name));
        this.field(
          box,
          p,
          "name",
          t("Nombre", "Name"),
          null,
          (v) => (box.querySelector("h3").textContent = translate(v)),
        );
        clone(box, cfg.profiles, id);
        remove(box, cfg.profiles, id);
        const variants = (p.variants ??= []);
        const labels = t("L M X J V S D", "M T W T F S S").split(" ");
        const names = t(
          "Lunes Martes Miércoles Jueves Viernes Sábado Domingo",
          "Monday Tuesday Wednesday Thursday Friday Saturday Sunday",
        ).split(" ");
        const all = labels.map((_, i) => i);
        const defaultName = t("Predeterminada", "Default");
        const addPlan = (source) => {
          const plan = {
            name: source
              ? (source === p ? defaultName : source.name) + " (2)"
              : t("Nueva programación", "New schedule"),
            enabled: true,
            ...(source && source !== p && source.mode !== "weekly"
              ? Object.fromEntries(
                  [
                    "mode",
                    "annual",
                    "start",
                    "until",
                    "calendar",
                    "eve",
                    "contains","match","absent",
                    "priority",
                  ]
                    .filter((k) => k in source)
                    .map((k) => [k, source[k]]),
                )
              : {}),
            ...(source?.mode === "combined"
              ? { criteria: structuredClone(source.criteria) }
              : {}),
            days: [],
            ...(source?.inherit_icons ? { inherit_icons: true } : {}),
            rules: structuredClone((source || p).rules),
          };
          variants.unshift(plan);
          this.openPlan = plan;
          this.redraw();
          const input = this.root.querySelector(".schedule[open] .plan-name");
          input?.scrollIntoView?.({ block: "center" });
          input?.focus();
          input?.select();
        };
        this.button(
          box,
          t("＋ Nueva programación", "＋ New schedule"),
          () => addPlan(),
          "active",
        );
        this.node(
          box,
          "small",
          t(
            "Cada jornada empieza el día seleccionado. Para apagar de madrugada, elige Día siguiente.",
            "Each cycle starts on the selected day. Choose Next day for an after-midnight cutoff.",
          ),
        );
        for (const plan of [p, ...variants]) {
          const base = plan === p;
          const modes = {
            weekly: t("Días de la semana", "Weekdays"),
            combined: t("Condiciones combinadas", "Combined conditions"),
            date: t("Fecha o periodo", "Date or range"),
            calendar: t(
              "Calendario de Home Assistant",
              "Home Assistant calendar",
            ),
          };
          if (!base) plan.mode ??= "weekly";
          const special = !base && plan.mode !== "weekly";
          const taken = (day) =>
            variants.some(
              (v) =>
                v !== plan &&
                v.enabled &&
                (v.mode || "weekly") === "weekly" &&
                v.days.includes(day),
            );
          const days = base ? all.filter((d) => !taken(d)) : (plan.days ??= []);
          const card = this.node(box, "details", null, "effect schedule");
          card.open =
            this.openPlan === plan ||
            (!this.openPlan && base && !variants.length);
          card.ontoggle = () => {
            if (!card.isConnected) return;
            if (card.open) this.openPlan = plan;
            else if (this.openPlan === plan) this.openPlan = null;
          };
          const summary = this.node(card, "summary");
          const title = this.node(
            summary,
            "strong",
            base ? defaultName : plan.name,
          );
          const dayText = () =>
            special
              ? (plan.mode === "combined"
                  ? modes.combined
                  : plan.mode === "date"
                    ? (plan.start || "…") +
                      (plan.until ? " – " + plan.until : "") +
                      (plan.annual ? t(" · Anual", " · Annual") : "")
                    : (plan.eve ? t("Víspera · ", "Eve · ") : "") +
                      (friendly(plan.calendar) || "…") +
                      (plan.contains ? " · " + plan.contains : "")) +
                t(" · Prioridad ", " · Priority ") +
                plan.priority
              : days.length === 7
                ? t("Todos los días", "Every day")
                : days.map((d) => labels[d]).join(" · ") ||
                  (base
                    ? t("Sin días libres", "No days left")
                    : t("Selecciona días", "Choose days"));
          const description = this.node(summary, "span", null, "muted");
          const update = () =>
            (description.textContent =
              dayText() + " · " + plan.rules.length + t(" escenas", " scenes"));
          update();
          if (!base && !plan.enabled)
            this.node(summary, "span", t("Inactiva", "Disabled"), "badge");
          const editor = this.node(card, "div", null, "editor");
          const redrawPlan = () => {
            this.openPlan = plan;
            this.redraw();
          };
          if (!base) {
            this.field(
              editor,
              plan,
              "name",
              t("Nombre", "Name"),
              null,
              (v) => (title.textContent = v),
            ).classList.add("plan-name");
            this.field(
              editor,
              plan,
              "enabled",
              t("Habilitada", "Enabled"),
              null,
              redrawPlan,
            );
            this.field(
              editor,
              plan,
              "mode",
              t("Aplicar según", "Apply by"),
              modes,
              (mode) => {
                if (mode === "combined") {
                  const items = [];
                  if (plan.calendar)
                    items.push({
                      mode: "calendar",
                      calendar: plan.calendar,
                      contains: plan.contains || "",match:plan.match||"contains",
                      eve: !!plan.eve,
                      absent: !!plan.absent,
                    });
                  else if (plan.start)
                    items.push({
                      mode: "date",
                      start: plan.start,
                      until: plan.until || "",
                      annual: !!plan.annual,
                    });
                  else if (plan.days.length)
                    items.push({ mode: "weekly", days: [...plan.days] });
                  plan.criteria ??= { op: "and", items };
                }
                if (mode !== "combined") delete plan.criteria;
                if (mode !== "weekly") plan.priority ??= 50;
                if (mode !== "date")
                  for (const k of ["annual", "start", "until"]) delete plan[k];
                if (mode !== "calendar")
                  for (const k of ["calendar", "contains", "eve","match","absent"])
                    delete plan[k];
                if (mode === "date") plan.annual ??= false;
                if (mode === "calendar") plan.eve ??= false;
                redrawPlan();
              },
            );
            if (special) {
              const priority = this.field(
                editor,
                plan,
                "priority",
                t("Prioridad 1–100", "Priority 1–100"),
              );
              priority.min = 1;
              priority.max = 100;
              if (plan.mode === "combined")
                this.scheduleCriteria(editor, plan, labels, names, friendly);
              else if (plan.mode === "date") {
                this.field(editor, plan, "start", t("Desde", "From")).type =
                  "date";
                this.field(
                  editor,
                  plan,
                  "until",
                  t("Hasta inclusive (opcional)", "Through (optional)"),
                ).type = "date";
                plan.annual ??= false;
                this.field(
                  editor,
                  plan,
                  "annual",
                  t("Repetir cada año", "Repeat yearly"),
                );
              } else {
                this.field(
                  editor,
                  plan,
                  "calendar",
                  t("Calendario", "Calendar"),
                );
                this.matchField(editor,plan);
                plan.absent ??= false;
                this.field(editor,plan,"absent",t("Sin evento coincidente","No matching event"));
                plan.eve ??= false;
                this.field(
                  editor,
                  plan,
                  "eve",
                  t("Aplicar la víspera", "Apply the day before"),
                );
                this.node(
                  editor,
                  "small",
                  t(
                    "Se aplica a cada día del evento o a su víspera. Sin filtro cuentan todos los eventos.",
                    "Applies to each event day or its eve. Leave the filter blank for all events.",
                  ),
                );
              }
              this.node(
                editor,
                "small",
                t(
                  "Las excepciones prevalecen sobre los días de la semana. Gana la prioridad más alta y, en empate, la primera de la lista.",
                  "Exceptions override weekdays. Highest priority wins, then first in the list.",
                ),
              );
              editor.addEventListener("input", update);
            } else {
              const week = this.node(editor, "div", null, "week");
              const choose = (ds) => {
                plan.days = ds.filter((d) => !plan.enabled || !taken(d));
                redrawPlan();
              };
              for (const day of all) {
                const selected = days.includes(day);
                const b = this.button(week, labels[day], () =>
                  choose(
                    all.filter((d) =>
                      d === day ? !selected : days.includes(d),
                    ),
                  ),
                );
                b.setAttribute("aria-pressed", String(selected));
                b.setAttribute("aria-label", names[day]);
                b.disabled = plan.enabled && taken(day) && !selected;
                b.title = names[day];
              }
              for (const [label, ds] of [
                [t("Lunes a viernes", "Mon–Fri"), all.slice(0, 5)],
                [t("Sábado y domingo", "Sat–Sun"), [5, 6]],
                [t("Todos", "All"), all],
              ]) {
                this.button(editor, label, () => choose(ds)).disabled =
                  plan.enabled && ds.some(taken);
              }
              if (plan.enabled && all.some(taken))
                this.node(
                  editor,
                  "small",
                  t(
                    "Los días atenuados ya tienen otra programación.",
                    "Dimmed days already have a schedule.",
                  ),
                );
              if (
                plan.enabled &&
                (!days.length ||
                  days.some(taken) ||
                  !plan.rules.some((r) => r.enabled !== false))
              )
                this.node(
                  editor,
                  "p",
                  t(
                    "Para guardar, elige días sin solapamientos y activa al menos una escena.",
                    "Select non-overlapping days and enable at least one scene before saving.",
                  ),
                  "danger",
                );
            }
          }
          this.button(
            editor,
            t("Duplicar programación", "Duplicate schedule"),
            () => addPlan(plan),
          );
          if (!base)
            this.button(
              editor,
              t("Eliminar programación", "Delete schedule"),
              () => {
                if (
                  !confirm(
                    t("¿Eliminar esta programación?", "Delete this schedule?"),
                  )
                )
                  return;
                variants.splice(variants.indexOf(plan), 1);
                this.openPlan = null;
                this.redraw();
              },
              "danger",
            );
          if (!base) {
            const option = { inherit: !!plan.inherit_icons };
            this.field(editor, option, "inherit",
              t("Heredar iconos y colores de Predeterminada", "Inherit default icons and colors"),
              null, (enabled) => {
                plan.inherit_icons = enabled;
                redrawPlan();
              }).className = "inherit-icons";
          }
          this.button(editor,t("Crear escena guiada","Guided scene"),()=>this.guidedScene(cfg,id,plan));
          plan.rules.forEach((r, i) => {
            const row = this.node(editor, "details", null, "rule");
            row.glmOwner=r;row.open = this.openRule === r;
            row.ontoggle = () => {
              if(!row.isConnected) return;
              if(row.open) this.openRule=r;
              else if(this.openRule===r) this.openRule=null;
            };
            const head = this.node(row, "summary");
            const caption = this.node(head, "span");
            const title = this.node(caption, "span");
            const when = this.node(head, "span", null, "muted");
            const brightness = this.node(head, "span", null, "badge");
            const triggers = {
              time: t("Hora", "Time"),
              sunrise: t("Amanecer", "Sunrise"),
              sunset: t("Ocaso", "Sunset"),
              ascending: t("Sol ascendiendo", "Sun rising"),
              descending: t("Sol descendiendo", "Sun descending"),
            };
            const refresh = () => {
              title.textContent = i + 1 + " · " + translate(r.name);
              when.textContent =
                r.trigger === "time"
                  ? r.value +
                    (r.day === "next"
                      ? t(" · Día siguiente", " · Next day")
                      : "")
                  : triggers[r.trigger] +
                    (r.trigger.startsWith("sun")
                      ? r.value +
                        (r.day === "next"
                          ? t(" · Día siguiente", " · Next day")
                          : "")
                        ? " " + (r.value > 0 ? "+" : "") + r.value + " min"
                        : ""
                      : " " + r.value + "°");
              brightness.textContent = r.enabled
                ? r.level + " %"
                : t("Inactiva", "Disabled");
            };
            row.addEventListener("input", refresh);
            r.enabled ??= true;
            refresh();
            this.field(row, r, "enabled", t("Activa", "Enabled"));
            this.field(row, r, "name", t("Escena", "Scene"));
            let styleOrigin;
            if (!base && plan.inherit_icons) {
              const link = { source: r.appearance_from ?? r.id };
              styleOrigin = p.rules.find(x => x.id === link.source);
              const choices = {
                "": t("Personalizado", "Custom"),
                ...Object.fromEntries(p.rules.map((x, index) =>
                  [x.id, (index + 1) + " · " + translate(x.name)])),
              };
              if (link.source && !styleOrigin) {
                choices[link.source] = t("Origen ausente", "Missing source");
                this.node(head, "small", t("Sin origen · estilo local", "Missing source · local style"));
              }
              this.field(row, link, "source", t("Icono y color", "Icon and color"),
                choices, value => {
                  r.appearance_from = value;
                  this.openRule = r;
                  redrawPlan();
                }).className = "style-source";
            }
            if (!styleOrigin) this.appearance(row, r, caption);
            else if (styleOrigin.icon) {
              const icon = this.node(caption, "ha-icon");
              icon.setAttribute("icon", styleOrigin.icon);
              icon.style.color = styleOrigin.icon_color || "";
              caption.prepend(icon);
            }
            this.field(
              row,
              r,
              "trigger",
              t("Inicio", "Start"),
              {
                ...triggers,
              },
              (v) => {
                this.openRule = r;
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
            if (r.trigger === "time") {
              r.day ??= "auto";
              this.field(row, r, "day", t("Día de aplicación", "Apply on"), {
                auto: t("Automático por orden", "Automatic by order"),
                same: t("Día seleccionado", "Selected day"),
                next: t("Día siguiente", "Next day"),
              });
            }
            const baseInput = this.field(row, r, "level", "%");
            const fadeField = (parent, map, key, label, placeholder) => {
              const input = this.field(
                parent,
                { v: map[key] ?? "" },
                "v",
                label,
              );
              input.type = "number";
              input.min = 0;
              input.max = 300;
              input.step = "any";
              input.placeholder = placeholder;
              input.oninput = () => {
                if (input.value === "") delete map[key];
                else map[key] = input.valueAsNumber;
                this.updateDraft();
              };
              return input;
            };
            const general = fadeField(
              row,
              r,
              "transition",
              t("Transición (s)", "Fade (s)"),
              t("Por luz", "Per light"),
            );
            origin(general, " s", () => t("Por luz", "Per light"));
            participants(row, r.overrides, false, baseInput);
            const fades = this.node(row, "details", null, "scene-fades");fades.glmOwner=r;
            this.node(
              fades,
              "summary",
              t("Transición por luz", "Per-light fade"),
            );
            this.node(
              fades,
              "small",
              t(
                "De 0 a 300 s. Vacío usa la transición de la escena o, si está vacía, la de la luz. 0 indica cambio inmediato.",
                "0 to 300 s. Blank uses the scene fade, then the light default. 0 means immediate.",
              ),
            );
            for (const id of lights) {
              const field = fadeField(
                fades,
                (r.transitions ??= {}),
                id,
                friendly(id),
                String(r.transition ?? cfg.lights[id].transition),
              );
              origin(
                field,
                " s",
                () =>
                  general.value === ""
                    ? t("Luz ", "Light ") + cfg.lights[id].transition + " s"
                    : t("Escena ", "Scene ") + general.value + " s",
                general,
              );
              general.addEventListener(
                "input",
                () =>
                  (field.placeholder = String(
                    r.transition ?? cfg.lights[id].transition,
                  )),
              );
            }
            for (const j of [i - 1, i + 1])
              if (plan.rules[j])
                this.button(row, j < i ? "↑" : "↓", () => {
                  [plan.rules[j], plan.rules[i]] = [r, plan.rules[j]];
                  this.redraw();
                });
            this.button(row, t("Duplicar", "Duplicate"), () => {
              plan.rules.splice(i + 1, 0, {
                ...structuredClone(r),
                ...(!base && plan.inherit_icons ? { appearance_from: r.appearance_from ?? r.id } : {}),
                id: this.uid(),
              });
              this.redraw();
            });
            this.button(row, t("Eliminar escena", "Delete scene"), () => {
              if (!confirm(t("¿Eliminar esta escena?", "Delete this scene?")))
                return;
              plan.rules.splice(i, 1);
              this.redraw();
            });
          });
          this.button(editor, t("＋ Escena", "＋ Scene"), () => {
            plan.rules.push({
              id: this.uid(),
              name: t("Escena", "Scene"),
              trigger: "time",
              value: "22:00",
              level: 50,
              overrides: {},
            });
            this.openRule = plan.rules.at(-1);
            this.redraw();
          });
        }
      }
    }
    if (this.page === "effects") {
      const types = {
        ambient: t("Ambiente", "Ambient"),
        temporary: t("Temporal", "Temporary"),
        event: t("Evento", "Event"),
      };
      const help = {
        ambient: t(
          "Crea una iluminación hasta cancelarla o agotar el tiempo.",
          "Set a mood until cancelled or timed out.",
        ),
        temporary: t(
          "Aplica un brillo durante unos minutos, incluso tras un apagado manual.",
          "Set brightness for a limited time, even after manual off.",
        ),
        event: t(
          "Sigue el estado de un sensor y permite retardos.",
          "Follow a sensor with optional delays.",
        ),
      };
      const defaults = { ambient: 40, temporary: 60, event: 70 };

      this.button(
        main,
        t("+ Nueva acción", "+ New action"),
        () => (chooser.hidden = !chooser.hidden),
        "active",
      );
      const chooser = this.node(main, "div", null, "actions");
      chooser.hidden = true;
      for (const [kind, label] of Object.entries(types)) {
        const b = this.button(chooser, null, () =>
          addEffect({
            name: label,
            kind,
            enabled: true,
            all: false,
            level: 50,
            duration: kind === "temporary" ? 15 : 0,
            transition: 3,
            priority: defaults[kind],
            targets: {},
            blocked: [],
          }),
        );
        const text = this.node(b, "span", label);
        this.node(text, "small", help[kind]);
      }
      const entries = Object.entries(cfg.effects);
      const drafts = entries.filter(([, e]) => this.drafts.has(e)).reverse();
      for (const [id, e] of [
        ...drafts,
        ...entries.filter(([, e]) => !this.drafts.has(e)),
      ]) {
        const panel = this.node(main, "details", null, "effect");
        panel.setAttribute("name", "glm-effects");
        const header = this.node(panel, "summary");
        const eye = this.node(header, "ha-icon");
        eye.setAttribute("icon", "mdi:eye-off-outline");
        eye.setAttribute("role", "img");
        eye.title = t(
          "Oculta en acciones rápidas",
          "Hidden from quick actions",
        );
        eye.setAttribute("aria-label", eye.title);
        eye.hidden = e.quick_visible !== false;
        const actionHeading = this.node(header, "strong");
        const title = this.node(actionHeading, "span", e.name);
        const info = this.node(header, "span", null, "muted");
        if (this.drafts.has(e))
          this.node(header, "span", t("Nuevo", "New"), "badge");
        const run = this.button(
          header,
          null,
          (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!this.dirty && e.enabled)
              this.request("session", id, !this.data.state.sessions?.[id]);
          },
          "run-effect",
        );
        run.dataset.effect = id;
        const box = this.node(panel, "div", null, "editor");
        const refresh = () => {
          const count = lights.filter(
            (k) =>
              !(e.all && cfg.lights[k]?.exclude_global) && matches(e.scope, k) &&
              (e.targets[k] ?? (e.all || e.scope ? e.level : -1)) >= 0,
          ).length;
          const duration =
            e.kind === "event"
              ? t("Según sensor", "Sensor")
              : e.duration
                ? [
                    Math.floor(e.duration / 60)
                      ? Math.floor(e.duration / 60) + " h"
                      : "",
                    e.duration % 60 ? (e.duration % 60) + " min" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")
                : t("Sin límite", "No limit");
          info.textContent = [
            e.enabled
              ? kind.selectedOptions[0]?.text
              : t("Deshabilitado", "Disabled"),
            count === 1
              ? t("1 luz", "1 light")
              : count + t(" luces", " lights"),
            duration,
            t("Prioridad ", "Priority ") + e.priority,
          ].join(" · ");
        };
        box.addEventListener("input", refresh);
        this.field(box, e, "name", t("Nombre", "Name"), null, (v) => {
          title.textContent = v || t("Sin nombre", "Unnamed");
          for (const label of main.querySelectorAll("[data-ref]"))
            if (label.dataset.ref === id)
              label.textContent = v || t("Sin nombre", "Unnamed");
        });

        if (e.kind === "arrival") e.kind = "temporary";
        if (e.kind === "special") e.kind = "ambient";
        const kind = this.field(
          box,
          e,
          "kind",
          t("Tipo", "Type"),
          types,
          (v) => {
            if (v === "temporary" && !e.duration) e.duration = 15;
            if (v !== "ambient") e.release = false;
            options();
          },
        );
        refresh();
        this.field(box, e, "enabled", t("Habilitado", "Enabled"));
        if (hasSets || e.scope) {
          this.field(
            box,
            { mode: e.scope ? "scope" : e.all ? "all" : "manual" },
            "mode",
            t("Destinatarios", "Targets"),
            {
              all: t("Todas las luces", "All lights"),
              manual: t("Individual", "Individual"),
              scope: t("Zonas y grupos", "Zones and groups"),
            },
            (v) => {
              e.all = v === "all";
              if (v === "scope") e.scope = emptyScope();
              else delete e.scope;
              renderScope();
              renderMembers();
              refresh();
            },
          );
        } else
          this.field(
            box,
            e,
            "all",
            t("Todas las luces", "All lights"),
            null,
            () => {renderMembers();updateInheritance();refresh()},
          );
        const brightness = this.field(
          box,
          e,
          "level",
          t("Brillo (%)", "Brightness (%)"),
        );
        const updateInheritance = (brightness.onchange = () => {
          for (const option of box.querySelectorAll("option[value=inherit]"))
            option.textContent =
              t("Heredar", "Inherit") +
              " · " +
              (e.all || e.scope ? e.level + " %" : t("Fuera", "Out"));
        });

        this.field(box, e, "transition", t("Transición (s)", "Fade (s)"));
        this.field(box, e, "priority", t("Prioridad 1–79", "Priority 1–79"));
        const specific = this.node(box, "div");
        const options = () => {
          specific.replaceChildren();
          this.node(specific, "small", help[e.kind]);
          const event = e.kind === "event";
          if (!event)
            this.field(
              specific,
              e,
              "duration",
              e.kind === "temporary"
                ? t("Duración (min)", "Duration (min)")
                : t("Minutos (0 sin límite)", "Minutes (0 unlimited)"),
            ).min = e.kind === "temporary" ? 1 : 0;
          if (e.kind === "temporary") {
            e.restart ??= false;
            this.field(
              specific,
              e,
              "restart",
              t("Reiniciar al volver a activar", "Restart on activation"),
            );
          }
          if (event) {
            e.delay_on ??= 0;
            e.delay_off ??= 0;
            e.override ??= false;
            e.interruptible ??= true;
            this.field(
              specific,
              e,
              "delay_on",
              t("Retardo al iniciar (s)", "Start delay (s)"),
            );
            this.field(
              specific,
              e,
              "delay_off",
              t("Retardo al terminar (s)", "End delay (s)"),
            );
            this.field(
              specific,
              e,
              "override",
              t("Prevalece sobre órdenes manuales", "Override manual commands"),
            );
            if (e.override)
              this.field(
                specific,
                e,
                "interruptible",
                t("Admite interrupción manual", "Allow manual interruption"),
              );
            specific.querySelector("input[type=checkbox]").onchange = options;
          }
          e.trigger ??= "";
          e.match ??= "on";
          e.release ??= false;
          const advanced = this.node(specific, "details",null,"level-advanced");
          advanced.open = event || !!e.trigger;
          this.node(
            advanced,
            "summary",
            event
              ? t("Activación por entidad obligatoria", "Required trigger")
              : t(
                  "Activación automática opcional",
                  "Optional automatic activation",
                ),
          );
          this.field(advanced, e, "trigger", t("Entidad", "Entity"));
          this.field(
            advanced,
            e,
            "match",
            t("Estado de inicio", "Start state"),
          );
          if (e.kind === "ambient" || (e.kind === "temporary" && e.release))
            this.field(
              advanced,
              e,
              "release",
              t("Cancelar al salir del estado", "Cancel on exit"),
            );
          const filters = this.node(advanced, "div");
          this.node(
            advanced,
            "small",
            t(
              "Las condiciones solo se aplican a la activación automática. NO significa que no se cumpla ninguna del grupo.",
              "Automatic activation only. NOT means none of the group matches.",
            ),
          );
          e.conditions ??= { op: "and", items: [] };
          const redraw = () => {
            this.updateDraft();
            filters.replaceChildren();
            group(filters, e.conditions);
          };
          if (!e.conditions.items)
            e.conditions = { op: "and", items: [e.conditions] };
          const group = (parent, g) => {
            const section = this.node(parent, "section");
            this.field(section, g, "op", t("Condiciones", "Conditions"), {
              and: t("Se cumplen todas", "All match"),
              or: t("Se cumple al menos una", "Any match"),
              not: t("No se cumple ninguna", "None match"),
            });
            for (const [i, c] of g.items.entries()) {
              const row = this.node(section, "div");
              if (c.items) group(row, c);
              else if (c.op === "clock") {
                this.field(row, c, "from", t("Desde", "From")).type = "time";
                this.field(row, c, "to", t("Hasta", "Until")).type = "time";
              } else if (c.op === "last_on") {
                this.field(row, c, "entity", t("Entidad", "Entity"));
                this.field(
                  row,
                  c,
                  "seconds",
                  t(
                    "Segundos mínimos desde el último on",
                    "Minimum seconds since last on",
                  ),
                );
              } else {
                this.field(row, c, "entity", t("Entidad", "Entity"));
                this.field(
                  row,
                  c,
                  "attribute",
                  t("Atributo opcional", "Optional attribute"),
                );
                this.field(row, c, "op", t("Comparación", "Comparison"), {
                  eq: "=",
                  ne: "≠",
                  lt: "<",
                  le: "≤",
                  gt: ">",
                  ge: "≥",
                });
                this.field(row, c, "value", t("Valor", "Value"));
                this.field(
                  row,
                  c,
                  "seconds",
                  t("Estado estable (s)", "Stable state (s)"),
                );
              }
              this.button(row, t("Quitar", "Remove"), () => {
                g.items.splice(i, 1);
                redraw();
              });
            }
            this.button(section, t("+ Condición", "+ Condition"), () => {
              g.items.push({
                entity: "",
                attribute: "",
                op: "eq",
                value: "on",
                seconds: 0,
              });
              redraw();
            });
            this.button(section, t("+ Horario", "+ Time window"), () => {
              g.items.push({ op: "clock", from: "22:00", to: "07:00" });
              redraw();
            });
            this.button(
              section,
              t("+ Última activación", "+ Last activation"),
              () => {
                g.items.push({ op: "last_on", entity: "", seconds: 30 });
                redraw();
              },
            );
            this.button(section, t("+ Grupo", "+ Group"), () => {
              g.items.push({ op: "and", items: [] });
              redraw();
            });
          };
          group(filters, e.conditions);
          this.node(specific, "div", null, "evaluation");
        };
        panel.effect = e;
        panel.addEventListener("toggle", () => {
          if (panel.open) this.preview();
        });
        options();
        const selector = this.node(box, "div");
        const renderScope = () => {
          selector.replaceChildren();
          if (!e.scope) return;
          this.node(
            selector,
            "small",
            t(
              "Elige zonas o grupos. Si eliges ambos, se aplican los dos filtros. Los ajustes individuales solo actúan dentro de la selección.",
              "Choose zones or groups. Selecting both applies both filters. Individual settings only apply inside the selection.",
            ),
          );
          scopePicker(selector, e.scope, () => {
            this.updateDraft();
            renderMembers();
            refresh();
          });
        };
        const members = this.node(box, "details");
        this.node(
          members,
          "summary",
          t("Participación y brillo por luz", "Participation and brightness"),
        );
        const memberList = this.node(members, "div");
        const renderMembers = () => {
          memberList.replaceChildren();
          for (const key of lights)
            if (matches(e.scope, key))
              target(memberList, e, key, friendly(key));
        };
        renderScope();
        renderMembers();

        const application = this.node(box,"details",null,"application-conditions");
        application.open = !!e.application;
        this.node(application,"summary",t("Condiciones de aplicación","Application conditions"));
        this.node(application,"p",t("La acción sigue activa si no se cumple la condición. Solo se retiran sus objetivos afectados; la duración no se reinicia.","The action stays active when the condition is false. Only affected targets are withdrawn; the duration does not restart."));
        const settings=this.node(application,"div");
        const enabled={on:!!e.application};
        const renderApplication=()=>{
          settings.replaceChildren();
          const rule=e.application;
          if(!rule)return;
          const angle=this.field(settings,rule,"elevation",t("Elevación solar límite (°)","Solar elevation threshold (°)"),null,()=>this.updateDraft());
          angle.min=-18;angle.max=0;angle.step="0.5";angle.required=true;
          this.node(settings,"small",t("−6° por defecto (crepúsculo civil). Ajusta el valor al utilizado en tu programación.","−6° by default (civil twilight). Match the value used in your schedule."));
          this.field(settings,rule,"all",t("Todos los destinos de la acción","All action targets"),null,()=>{renderApplication();this.updateDraft()});
          if(!rule.all){
            this.node(settings,"small",t("Selecciona luces, zonas o grupos. Basta pertenecer a cualquiera de los seleccionados; los demás destinos no quedan condicionados.","Select lights, zones or groups. Membership in any selection is enough; other targets are unaffected."));
            for(const axis of ["lights","zones","groups"]){
              const section=this.node(settings,"fieldset");
              this.node(section,"legend",({lights:t("Luces","Lights"),zones:t("Zonas","Zones"),groups:t("Grupos","Groups")})[axis]);
              for(const [key,item] of Object.entries(cfg[axis]||{})){
                this.field(section,{selected:rule[axis].includes(key)},"selected",axis==="lights"?friendly(key):item.name,null,on=>{
                  rule[axis]=on?[...rule[axis],key]:rule[axis].filter(x=>x!==key);
                  this.updateDraft();
                });
              }
              if(!Object.keys(cfg[axis]||{}).length)this.node(section,"small",t("Sin elementos","No items"));
            }
          }
        };
        this.field(application,enabled,"on",t("Solo de noche","Only at night"),null,on=>{
          if(on)e.application={kind:"night",elevation:-6,all:true,lights:[],zones:[],groups:[]};
          else delete e.application;
          renderApplication();this.updateDraft();
        });
        renderApplication();

        const rules = this.node(box, "details", null, "blocks");
        const caption = this.node(rules, "summary");
        this.node(
          rules,
          "small",
          t(
            "Mientras esté activo, este ambiente impedirá que los elegidos actúen en las luces que compartan.",
            "While active, this effect suppresses selected effects on shared lights.",
          ),
        );
        const list = this.node(rules, "div");
        const picker = this.node(rules, "div");
        const mark = () => {
          this.updateDraft();
        };
        const keys = () =>
          new Set([
            ...e.blocked,
            ...Object.keys(e.exceptions || {}).filter(
              (k) => e.exceptions[k].length,
            ),
          ]);
        const update = () => {
          const count = keys().size;
          caption.textContent =
            t("Bloqueos", "Blocks") + " · " + (count || t("Ninguno", "None"));
          add.disabled = count >= Object.keys(cfg.effects).length - 1;
          add.title = add.disabled
            ? t("No quedan ambientes disponibles", "No more effects available")
            : "";
        };
        const render = (expanded) => {
          picker.replaceChildren();
          list.replaceChildren();
          for (const k of keys()) {
            const row = this.node(list, "details", null, "block");
            row.open = k === expanded;
            const line = this.node(row, "summary");
            const name = this.node(line, "span", cfg.effects[k].name);
            name.dataset.ref = k;
            const scope = this.node(line, "span", null, "muted");
            const refreshScope = () => {
              const n = e.exceptions?.[k]?.length || 0;
              scope.textContent =
                " · " +
                (e.blocked.includes(k)
                  ? t("Todas las luces compartidas", "All shared lights")
                  : n === 1
                    ? t("1 luz", "1 light")
                    : n + t(" luces", " lights"));
            };
            refreshScope();
            const all = this.field(
              row,
              { v: e.blocked.includes(k) },
              "v",
              t("Todas las luces compartidas", "All shared lights"),
              null,
              (v) => {
                e.blocked = e.blocked.filter((x) => x !== k);
                if (v) e.blocked.push(k);
                individual.hidden = v;
                refreshScope();
                update();
              },
            );
            const individual = this.node(row, "div");
            individual.hidden = all.checked;
            for (const light of lights)
              this.field(
                individual,
                { v: e.exceptions?.[k]?.includes(light) || false },
                "v",
                friendly(light),
                null,
                (v) => {
                  const selected = new Set(e.exceptions?.[k]);
                  if (v) selected.add(light);
                  else selected.delete(light);
                  e.exceptions ??= {};
                  if (selected.size) e.exceptions[k] = [...selected];
                  else delete e.exceptions[k];
                  refreshScope();
                  update();
                },
              );
            this.button(
              row,
              t("Quitar bloqueo", "Remove block"),
              () => {
                e.blocked = e.blocked.filter((x) => x !== k);
                if (e.exceptions) delete e.exceptions[k];
                mark();
                render();
              },
              "warn",
            );
          }
          update();
        };
        const add = this.button(
          rules,
          t("+ Añadir bloqueo", "+ Add block"),
          () => {
            render();
            const label = this.node(
              picker,
              "label",
              t("Ambiente que se bloqueará", "Effect to suppress"),
            );
            const select = this.node(label, "select");
            select.add(
              new Option(t("Selecciona un ambiente", "Select an effect"), ""),
            );
            const used = keys();
            for (const [key, item] of Object.entries(cfg.effects)) {
              if (key === id || used.has(key)) continue;
              const option = new Option(item.name, key);
              option.dataset.ref = key;
              select.add(option);
            }
            const options = this.node(picker, "div");
            select.onchange = () => {
              options.replaceChildren();
              const key = select.value;
              if (!key) return;
              const apply = (light) => {
                if (light) {
                  e.exceptions ??= {};
                  e.exceptions[key] = [light];
                } else e.blocked.push(key);
                mark();
                render(key);
              };
              this.button(
                options,
                t(
                  "Bloquear en todas las compartidas",
                  "Block on all shared lights",
                ),
                () => apply(),
              );
              if (lights.length)
                this.node(
                  options,
                  "small",
                  t(
                    "O elige la primera luz y después marca las demás.",
                    "Or choose the first light, then select any others.",
                  ),
                );
              for (const light of lights)
                this.button(options, friendly(light), () => apply(light));
            };
            this.button(picker, t("Cancelar", "Cancel"), () =>
              picker.replaceChildren(),
            );
            select.focus();
          },
        );
        render();
        this.appearance(box, e, actionHeading);
        const presentation = {
          display_order: e.display_order ?? 0,
          quick_visible: e.quick_visible ?? true,
        };
        const order = this.field(
          box,
          presentation,
          "display_order",
          t("Orden visual", "Display order"),
          null,
          (v) => {
            e.display_order = v;
            this.updateDraft();
          },
        );
        order.min = 0;
        order.max = 9999;
        this.field(
          box,
          presentation,
          "quick_visible",
          t("Mostrar en acciones rápidas", "Show in quick actions"),
          null,
          (v) => {
            e.quick_visible = v;
            eye.hidden = v;
            this.updateDraft();
          },
        );
        clone(box, cfg.effects, id);
        remove(box, cfg.effects, id);
      }
      this.refreshActionButtons();
    }
    if(this.page==="energy")this.energyPage(main,cfg,friendly);
    if (this.page === "backup") {
      const restore=this.card(main,t("Revisiones de configuración","Configuration revisions"));
      this.node(restore,"p",t("Recuperar crea un borrador sin permisos de control real. Revisa antes de guardar.","Restore creates a draft without live permissions. Review before saving."));
      this.button(restore,t("Ver y recuperar revisiones","View and restore revisions"),async()=>{
        try{
          const reply=await this.h.callWS({type:"global_lighting_manager/control",entry:this.entry,op:"previous"});
          if(data!==this.data)return;
          if(reply.revision!==data.revision)return this.notice(t("Configuración modificada. Recarga primero.","Settings changed. Reload first."));
          const versions=[reply.previous,...(reply.revisions||[])].filter(v=>v?.cfg);
          const unique=new Map(versions.map(v=>[v.revision,v]));
          const revisions=[...unique.values()].sort((a,b)=>b.revision-a.revision);
          if(!revisions.length)return this.notice(t("Sin revisiones","No revisions"));
          const {d,body}=this.inspectDialog(t("Revisiones","Revisions"));
          this.node(body,"p",t("Compara con el borrador actual. Recuperar una revisión sustituye los cambios del borrador; no modifica lo guardado hasta pulsar Guardar.","Compare with the current draft. Restoring replaces draft changes; saved settings do not change until you press Save."));
          revisions.forEach(prev=>{
            const section=this.node(body,"details");
            const newer=cfg;
            const changes=[];
            const diff=(a,b,path)=>{
              if(a===b)return;
              if(a && b && typeof a==="object" && typeof b==="object"){
                for(const key of new Set([...Object.keys(a),...Object.keys(b)]))diff(a[key],b[key],path+" / "+key);
              }else changes.push(path+" · "+(JSON.stringify(a)??"—")+" → "+(JSON.stringify(b)??"—"));
            };
            diff(newer,prev.cfg,"");
            this.node(section,"summary","#"+prev.revision+" · "+new Date(prev.at*1000).toLocaleString()+" · Δ "+changes.length);
            this.button(section,t("Exportar","Export"),()=>{
              const a=document.createElement("a");
              a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,cfg:prev.cfg})],{type:"application/json"}));
              a.download="glm-"+prev.revision+".json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
            });
            for(const line of changes)this.node(section,"p",line);
            this.button(section,t("Recuperar borrador","Restore draft"),()=>{
          if(this.data!==data||this.data.cfg!==cfg)return d.close();
          if(!confirm(t("¿Sustituir el borrador por la revisión ","Replace draft with revision ")+prev.revision+" · "+new Date(prev.at*1000).toLocaleString()+"?"))return;
          const restored=structuredClone(prev.cfg);
          for(const l of Object.values(restored.lights))l.live=false;
          data.cfg=restored;d.close();
          this.updateDraft();this.draw();
            });
          });
          return;
        }catch{this.notice(t("No se pudo recuperar la copia.","Restore failed."))}
      });
      const retention=this.card(main,t("Historial de decisiones","Decision history"));
      retention.classList.add("level-advanced");
      const copies={copies:cfg.journal?.copies??5};
      const count=this.field(restore,copies,"copies",t("Revisiones guardadas (1–15)","Saved revisions (1–15)"),null,v=>{cfg.journal={...cfg.journal,copies:v};this.updateDraft()});
      count.parentElement.classList.add("level-intermediate");count.min=1;count.max=15;
      const policy={days:14,limit:500,...cfg.journal};
      for(const [k,name,max] of [["days",t("Días","Days"),90],["limit",t("Máximo de registros","Record limit"),3000]]){
        const field=this.field(retention,policy,k,name,null,()=>{cfg.journal={...cfg.journal,...policy};this.updateDraft()});
        field.min=1;field.max=max;
      }
      const portable = this.card(main,t("Copia portátil de configuración","Portable configuration backup"));
      this.node(portable,"p",t("Incluye luces, perfiles, zonas, grupos, acciones y ajustes guardados en el borrador actual. No incluye histórico, sesiones activas ni permisos de control al importar.","Includes lights, profiles, zones, groups, actions and settings from the current draft. History, active sessions and live permissions are not restored on import."));
      const area = this.node(portable, "textarea");
      area.setAttribute("aria-label",t("JSON de configuración","Configuration JSON"));
      const file = this.node(portable,"input");
      file.type="file";file.accept=".json,application/json";
      file.setAttribute("aria-label",t("Cargar archivo JSON","Load JSON file"));
      file.onchange=async()=>{
        const selected=file.files?.[0];
        if(!selected)return;
        try{
          const contents=await selected.text();
          if(this.data===data && area.isConnected)area.value=contents;
        }catch{this.notice(t("No se pudo leer el archivo","Could not read the file"))}
      };
      this.button(
        portable,
        t("Descargar configuración", "Download settings"),
        () => {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(
            new Blob([JSON.stringify({ version: 1, cfg }, null, 2)], { type: "application/json" }),
          );
          a.download = "glm-config.json";
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        },
      );
      area.value = JSON.stringify({ version: 1, cfg }, null, 2);
      this.button(
        portable,
        t("Previsualizar importación", "Preview import"),
        () => {
          try {
            const x = JSON.parse(area.value);
            const object=v=>v!==null && typeof v==="object" && !Array.isArray(v);
            if (!object(x) || x.version !== 1 || !object(x.cfg) ||
                !["lights","profiles","effects"].every(k=>object(x.cfg[k])) ||
                !Object.values(x.cfg.lights).every(object)) throw Error();
            if(this.dirty && !confirm(t("¿Sustituir el borrador actual por la copia?","Replace the current draft with this backup?")))return;
            for (const l of Object.values(x.cfg.lights)) l.live = false;
            const old = this.data.cfg;
            try {
              this.data.cfg = x.cfg;
              this.page = "lights";
              this.redraw();
              this.notice(t("Copia cargada como borrador. Revisa las luces y guarda antes de autorizar control.","Backup loaded as a draft. Review lights and save before granting control."));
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
  customElements.define("glm-panel", GlobalPanel);

