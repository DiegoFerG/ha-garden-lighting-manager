const vm = require("node:vm");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const code = fs.readFileSync("extras/shelly/glm-local.js", "utf8");
let kv = "0:0:0",
  on = false,
  s1 = false,
  now = 1000000,
  tick,
  handle,
  status;
function boot() {
  vm.runInNewContext(code, {
    print: () => {},
    Timer: {
      set(ms, repeat, cb) {
        tick = cb;
      },
    },
    HTTPServer: {
      registerEndpoint(name, cb) {
        handle = cb;
      },
    },
    Shelly: {
      addStatusHandler(cb) {
        status = cb;
      },
      getComponentStatus() {
        return { state: s1, output: on, unixtime: now };
      },
      call(method, args, cb) {
        if (method === "KVS.Get") return cb({ value: kv }, 0);
        if (method === "KVS.Set") kv = args.value;
        if (method === "Light.Set") on = args.on;
        cb({}, 0);
      },
    },
  });
}
function send(seq, end, level = 75) {
  const result = { send() {} };
  handle(
    {
      method: "POST",
      body: JSON.stringify({
        seq,
        end,
        level,
        manual: 100,
        fade: 3,
        sent: now,
      }),
    },
    result,
  );
  return result.code;
}
function flip() {
  s1 = !s1;
  status({ component: "input:0", delta: { state: s1 } });
}
boot();
assert.equal(send(0, now + 900), 200);
assert(on);
now += 902;
tick();
assert(on);
now += 1;
tick();
assert(!on);
flip();
assert(on);
assert.equal(send(0, 0, 0), 409);
assert(on);
assert.equal(send(1, now + 900), 200);
flip();
assert(!on);
flip();
assert(on);
now += 905;
tick();
assert(on);
boot();
assert.equal(send(2, 0), 409);
assert.equal(send(3, now + 900), 200);
assert.equal(send(3, 0, 50), 200);
now += 905;
tick();
assert(on);
assert.equal(send(3, now - 1), 409);
console.log("Local sequence, restart and deadline checks passed");
