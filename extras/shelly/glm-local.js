// Standalone dimmer, input:0 switch in detached mode. Not for PLC inputs.
// Enable device authentication. Use an initial output state of OFF.
// Only use on a dedicated, calibrated Light:0. Requires a synchronised clock.
let manualLevel = 100;
let fade = 3;
let sequence = 0;
let stamp = 0;
let last = 0;
let deadline = 0;
let ready = false;
let writing = false;
let dirty = false;
let input = Shelly.getComponentStatus("input:0").state;
let previous = 0;

function clock() {
  return Shelly.getComponentStatus("sys").unixtime || 0;
}
function record() {
  return sequence + ":" + stamp + ":" + last;
}
function persist() {
  dirty = true;
  if (!ready || writing || !stamp) return;
  writing = true;
  dirty = false;
  Shelly.call("KVS.Set", {key:"glm_action",value:record()}, function(result, error) {
    writing = false;
    if (error) dirty = true;
  });
}
function apply(level, duration, cb) {
  let params = {id:0,on:level>0,transition_duration:duration};
  if (level>0) params.brightness=level;
  Shelly.call("Light.Set",params,cb);
}
Shelly.call("KVS.Get",{key:"glm_action"},function(res,err) {
  if (!err && res && typeof res.value==="string") {
    let parts=res.value.split(":");
    if (parts.length!==3) return;
    sequence=Number(parts[0]);
    if (sequence<0 || !(sequence>=0)) return;
    if (!dirty) {
      stamp=Number(parts[1]);
      last=Number(parts[2]);
    }
  } else if (err!==-105 && err!==404) {
    // Refuse remote commands if storage could not be read.
    print("GLM: initialise KVS glm_action to 0:0:0 before first run",err);
    return;
  }
  ready=true;
  if (dirty) { sequence++; persist(); }
});
Shelly.addStatusHandler(function(event) {
  if (event.component!=="input:0" || !event.delta || typeof event.delta.state!=="boolean") return;
  if (event.delta.state===input) return;
  input=event.delta.state;
  let wasArrival=deadline>0;
  deadline=0;
  sequence++;
  stamp=clock();
  last=(wasArrival || Shelly.getComponentStatus("light:0").output) ? 0 : manualLevel;
  apply(last,fade,function(result,error){if(error) print("GLM local output error",error);});
  persist();
});
Timer.set(1000,true,function() {
  let now=clock();
  if (dirty && !writing && ready) {
    if (!stamp) stamp=now;
    persist();
  }
  if (deadline && (!now || now>=deadline+3)) {
    deadline=0;
    apply(0,0,function(result,error){if(error) print("GLM timeout output error",error);});
  }
});
function reply(res,code,body) {
  res.code=code;
  res.headers=[["Content-Type","application/json"]];
  res.body=JSON.stringify(body);
  res.send();
}
HTTPServer.registerEndpoint("glm",function(req,res) {
  let now=clock();
  if (!ready || !now || dirty || writing) {
    reply(res,503,{error:"not ready"});
    return;
  }
  if (req.method==="GET") {
    reply(res,200,{record:record(),deadline:deadline});
    return;
  }
  if (req.method!=="POST") { reply(res,405,{}); return; }
  let x=null;
  try { x=JSON.parse(req.body); } catch(e) { reply(res,400,{});return; }
  if (!x || x.seq!==sequence || typeof x.sent!=="number" ||
      x.sent<now-10 || x.sent>now+5 || x.sent<previous ||
      typeof x.level!=="number" || x.level<0 || x.level>100 ||
      typeof x.fade!=="number" || x.fade<0 || x.fade>300 ||
      typeof x.end!=="number" || (x.end!==0 && x.end<=now) ||
      typeof x.manual!=="number" || x.manual<1 || x.manual>100) {
    reply(res,409,{error:"stale or invalid"});return;
  }
  previous=x.sent;
  manualLevel=x.manual;
  let old=deadline;
  deadline=x.end;
  apply(x.level,x.fade,function(result,error) {
    if (error && previous===x.sent && sequence===x.seq) deadline=old;
    reply(res,error?503:200,{seq:sequence});
  });
});
