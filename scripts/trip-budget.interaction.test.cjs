const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const html = fs.readFileSync(path.join(__dirname, "../tools/trip-budget.html"), "utf8");
const script = html.split("<script>")[1].split("</script>")[0];

// Lightweight DOM contract harness: verifies event handlers, not browser layout.
const nodes = new Map();
class Element {
  constructor(tag) { this.tagName = tag; this.children = []; this.value = ""; this.textContent = ""; this.style = {}; this.disabled = false; }
  set id(v) { this._id = v; nodes.set(v, this); }
  get id() { return this._id; }
  append(...children) { this.children.push(...children); }
  click() { this.clicked = true; return this.onclick?.(); }
}
let inputHandler, lastClipboard, lastBlob, revoked, anchor;
const document = {
  createElement(tag) { const e = new Element(tag); if (tag === "a") anchor = e; return e; },
  getElementById(id) { return nodes.get(id); },
  addEventListener(type, listener) { if (type === "input") inputHandler = listener; },
  querySelectorAll(tag) { return [...nodes.values()].filter(e => e.tagName === tag); }
};
function add(tag, id, value = "") { const e = new Element(tag); e.id = id; e.value = value; return e; }
add("input", "people", "2"); add("input", "nights", "3"); add("input", "days", "4"); add("input", "budget");
for (const id of ["plans","summary","status"]) add("div", id);
for (const id of ["copy","download","reset"]) add("button", id);
const $ = id => nodes.get(id);
const ctx = {
  document, navigator: { clipboard: { writeText: async s => { lastClipboard = s; } } },
  Blob, URL: { createObjectURL: b => { lastBlob = b; return "blob:test"; }, revokeObjectURL: u => { revoked = u; } },
  setTimeout: f => f()
};
vm.runInNewContext(script, ctx);
function input(id, value) { $(id).value = String(value); inputHandler(); }
async function main() {
  assert.equal($("copy").disabled, true);
  assert.match($("Aresult").textContent, /미확인/);
  const costs = {flight:250000,hotel:120000,food:40000,local:90000,activity:50000,extra:30000};
  for (const [k,v] of Object.entries(costs)) { input("A"+k,v); input("B"+k,0); }
  assert.equal($("Aresult").textContent,"1,400,000원");
  assert.equal($("Bresult").textContent,"0원");
  assert.match($("summary").textContent,/선택지 B가 1,400,000원 저렴/);
  assert.equal($("copy").disabled,false);
  input("budget",1000000);
  assert.match($("summary").textContent,/예산 초과 400,000원/);
  await $("copy").click();
  assert.equal(lastClipboard,$("summary").textContent);
  assert.equal($("status").textContent,"복사했습니다.");
  $("download").click();
  assert.equal(anchor.download,"keywordtrip-cost.txt");
  assert.equal(anchor.clicked,true);
  assert.equal(await lastBlob.text(),$("summary").textContent);
  assert.equal(revoked,"blob:test");
  input("Aflight","");
  assert.equal($("copy").disabled,true);
  assert.match($("Aresult").textContent,/미확인/);
  input("Aflight",-1);
  assert.equal($("download").disabled,true);
  input("Aflight",250000); input("people",101);
  assert.equal($("copy").disabled,true);
  $("reset").click();
  assert.equal($("people").value,2);
  assert.equal($("Ahotel").value,"");
  assert.equal($("copy").disabled,true);
  assert.equal($("status").textContent,"");
  console.log("PASS: 21 DOM-contract assertions (input, totals, budget, copy, download, invalid inputs, reset)");
}
main().catch(e => { console.error(e); process.exitCode = 1; });
