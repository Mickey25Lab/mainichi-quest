const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const lab = require("../dist/scripts/fusion-lab.js");
const { createProfileStorage } = require("../dist/scripts/profile-storage.js");

class MemoryStorage {
  constructor() { this.data = new Map(); }
  getItem(key) { return this.data.get(key) ?? null; }
  setItem(key, value) { this.data.set(key, String(value)); }
  removeItem(key) { this.data.delete(key); }
}
const progress = Array.from({ length: 20 }, () => ({ discovered: true, friendship: 5, friendly: true, stage: 2, energy: 0 }));

test("only an uninvited child at level 10 or above gets the invitation", () => {
  assert.equal(lab.canInvite(null, 9), false);
  assert.equal(lab.canInvite(null, 10), true);
  assert.equal(lab.canInvite(undefined, 15), true);
  assert.equal(lab.canInvite(lab.invite(), 15), false);
});

test("seven days in a row fill the crystal, across a year end", () => {
  let state = lab.invite();
  const days = ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"];
  days.forEach((day, i) => {
    const change = lab.light(state, day);
    assert.deepEqual([change.from, change.to], [i, i + 1]);
    assert.equal(lab.light(change.state, day), null, "one light a day");
    state = change.state;
  });
  assert.equal(lab.light(state, "2027-01-05"), null, "a finished crystal takes no more light");
  assert.deepEqual(lab.view(state, "2027-03-01"), { invited: true, lights: 7, lost: false }, "a finished crystal never fades");
});

test("one missed day starts again from the first light", () => {
  const state = { invited: true, lights: 6, lastLightDate: "2027-02-27" };
  assert.deepEqual(lab.view(state, "2027-02-28"), { invited: true, lights: 6, lost: false }, "today is not over yet");
  assert.deepEqual(lab.view(state, "2027-03-01"), { invited: true, lights: 0, lost: true });
  const change = lab.light(state, "2027-03-01");
  assert.deepEqual([change.from, change.to, change.state.lights], [0, 1, 1]);
  assert.deepEqual(lab.acknowledgeLoss(state, "2027-03-01"), lab.invite());
  assert.deepEqual(lab.acknowledgeLoss(state, "2027-02-28"), state, "nothing changes while the streak is alive");
});

test("no invitation means no light, and broken values or a clock set back do no harm", () => {
  assert.equal(lab.light(null, "2027-01-01"), null);
  assert.equal(lab.light({ invited: true, lights: 3, lastLightDate: "2027-01-05" }, "2027-01-02"), null);
  assert.equal(lab.view({ invited: true, lights: 3, lastLightDate: "2027-01-05" }, "2027-01-02").lights, 3);
  assert.deepEqual(lab.normalize({ invited: true, lights: 99, lastLightDate: "x" }), lab.invite());
  assert.deepEqual(lab.normalize({ lights: 5, lastLightDate: "2027-01-01" }), { invited: false, lights: 0, lastLightDate: null });
});

test("the light is saved with the claim, per child, and old saves stay as they are", () => {
  const storage = new MemoryStorage(), store = createProfileStorage(storage), a = store.createProfile("A");
  store.commitRewardProgressWithPoints(progress);
  const points = store.getPointLedger().total;
  const key = "warizan-robot:profiles-v1", old = JSON.parse(storage.getItem(key));
  for (const profile of old.profiles) delete profile.progress.fusionLab;
  storage.setItem(key, JSON.stringify(old));
  const reloaded = createProfileStorage(storage);
  assert.equal(reloaded.getFusionLab(), null);
  assert.equal(reloaded.getPointLedger().total, points);
  assert.deepEqual(reloaded.getRewardProgress(), progress);

  reloaded.setFusionLab(lab.invite());
  const change = lab.light(reloaded.getFusionLab(), "2027-01-01");
  reloaded.commitRewardProgressWithPoints(progress, { questBonusClaimDate: "2027-01-01", fusionLab: change.state });
  assert.throws(() => reloaded.commitRewardProgressWithPoints(progress, { questBonusClaimDate: "2027-01-01", fusionLab: { ...change.state, lights: 5 } }));
  assert.equal(createProfileStorage(storage).getFusionLab().lights, 1, "a refused claim saves no light");
  reloaded.commitRewardProgressWithPoints(progress);
  assert.equal(reloaded.getFusionLab().lights, 1, "other saves keep the crystal");
  reloaded.setActiveQaState({ qaEnabled: true, fusionLab: { ...change.state, lights: 6 } });
  assert.equal(reloaded.getFusionLab().lights, 1, "QA never touches the real crystal");
  reloaded.createProfile("B");
  assert.equal(reloaded.getFusionLab(), null);
  reloaded.switchProfile?.(a.profileId);
});

test("every light count has its own words, and every number of days has its reading", () => {
  const scene = fs.readFileSync(path.join(__dirname, "../dist/scripts/fusion-lab-scene.js"), "utf8");
  const words = ["はじめるのじゃ！", "いい スタートじゃ！", "ひかりが ふえてきたのう！", "まいにち つづけて えらいぞ！", "はんぶんを こえたぞ！", "もうすこしで ", "つぎで かんせいじゃ！", "よく がんばったのう！"];
  for (const word of words) assert.ok(scene.includes(word), word);
  for (const reading of ["いちにち", "ふつか", "みっか", "よっか", "いつか", "むいか", "なのか"]) assert.ok(scene.includes(`"${reading}"`), reading);
  for (const [, file] of scene.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)) assert.ok(fs.existsSync(path.join(__dirname, "../dist", file)), file);
});
