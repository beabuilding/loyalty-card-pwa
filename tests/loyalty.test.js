// Run with: node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../loyalty.js");

const NOW = new Date("2027-01-10T12:00:00Z");

function stateWithCustomer() {
  const s = L.emptyState();
  L.getOrCreateCustomer(s, "(84) 99999-0001", "Ana", NOW);
  return s;
}

test("phone normalization accepts common formats", () => {
  assert.equal(L.normalizePhone("(84) 99999-0001"), "84999990001");
  assert.equal(L.normalizePhone("+55 84 99999 0001"), "84999990001");
  assert.equal(L.formatPhone("8433334444"), "(84) 3333-4444");
  assert.throws(() => L.normalizePhone("9999"), /inválido/);
});

test("same phone in any format opens the same card", () => {
  const s = stateWithCustomer();
  L.getOrCreateCustomer(s, "84 999990001", "", NOW);
  assert.equal(Object.keys(s.customers).length, 1);
  assert.equal(s.customers["84999990001"].name, "Ana");
});

test("stamps up to the limit, then redeem resets the card", () => {
  const s = stateWithCustomer();
  for (let i = 0; i < 10; i++) L.addStamp(s, "84999990001", NOW);
  const c = L.findCustomer(s, "84999990001");
  assert.equal(c.stamps, 10);
  assert.ok(L.canRedeem(s, c));
  assert.throws(() => L.addStamp(s, "84999990001", NOW), /completo/);
  L.redeem(s, "84999990001", NOW);
  assert.equal(c.stamps, 0);
  assert.equal(c.rewardsRedeemed, 1);
  assert.equal(c.history[0].type, "redeem");
});

test("cannot redeem early, message says how many are missing", () => {
  const s = stateWithCustomer();
  for (let i = 0; i < 9; i++) L.addStamp(s, "84999990001", NOW);
  assert.throws(() => L.redeem(s, "84999990001", NOW), /falta 1 carimbo\./i);
});

test("undo removes the last stamp and is logged", () => {
  const s = stateWithCustomer();
  assert.throws(() => L.undoLastStamp(s, "84999990001", NOW), /desfazer/);
  L.addStamp(s, "84999990001", NOW);
  L.undoLastStamp(s, "84999990001", NOW);
  const c = L.findCustomer(s, "84999990001");
  assert.equal(c.stamps, 0);
  assert.deepEqual(c.history.map((h) => h.type), ["undo", "stamp"]);
});

test("settings are validated and cap existing cards", () => {
  const s = stateWithCustomer();
  for (let i = 0; i < 8; i++) L.addStamp(s, "84999990001", NOW);
  assert.throws(() => L.updateSettings(s, { stampsNeeded: 2 }), /entre 3 e 20/);
  assert.throws(() => L.updateSettings(s, { staffPin: "12" }), /PIN/);
  L.updateSettings(s, { stampsNeeded: "5", reward: "Copo de 300 ml" });
  assert.equal(s.settings.stampsNeeded, 5);
  assert.equal(L.findCustomer(s, "84999990001").stamps, 5);
});

test("stats count only the last 30 days", () => {
  const s = stateWithCustomer();
  const old = new Date(NOW.getTime() - 40 * 86400000);
  L.addStamp(s, "84999990001", old);
  L.addStamp(s, "84999990001", NOW);
  L.addStamp(s, "84999990001", NOW);
  L.undoLastStamp(s, "84999990001", NOW);
  const st = L.stats(s, NOW);
  assert.equal(st.customers, 1);
  assert.equal(st.stampsLast30Days, 1);
});

test("backup round trip and invalid file", () => {
  const s = stateWithCustomer();
  L.addStamp(s, "84999990001", NOW);
  const restored = L.importBackup(L.exportBackup(s));
  assert.deepEqual(restored, s);
  assert.throws(() => L.importBackup('{"foo":1}'), /inválido/);
});
