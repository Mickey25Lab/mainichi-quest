const test = require("node:test");
const assert = require("node:assert/strict");
const { loadRewardFlow, metVehicle, friendVehicle, medalVehicle, plain } = require("./reward-flow-helper.cjs");
const { onlyThese } = require("./quest-flow-helper.cjs");

// MQ-174: saving fails when a round is over. The real app plays the round
// (tests/reward-flow-helper.cjs) on the real profile store; chosen writes throw,
// as they do when the device is full. The child must get to the result screen,
// play on, and find everything stored once - never twice - when saving works again.

const garage = (first) => Object.fromEntries(Array.from({ length:20 }, (_, index) => [index, index === 0 ? first : friendVehicle(3)]));
const eggVehicle = (energy) => ({ ...medalVehicle(energy), egg:true });
const entries = ["beginDailyMissionAttempt", "openQuitConfirmation", "confirmQuitToModeSelect", "missionOverview", "unsavedRound"];
const allWrites = ["commitRewardProgressWithPoints", "setRewardProgress", "setCollectionStages", "setRecentVehicles", "appendAcquisitionHistory", "creditTimeEnergy", "setIncubator", "setDailyMission", "setBestTime"];

// Everything stored for the child, without the clock and the inspection log of the points.
const stored = (flow) => {
  const { progress, collection, history, timeEnergy, points } = flow.onDisk();
  const credits = flow.store.getTimeEnergy().completed.map((entry) => entry.amount);
  return { progress, collection, timeEnergy, credits, points, history:history.map(({ timestamp, ...entry }) => entry), incubator:flow.store.getIncubator(), mission:flow.store.getDailyMission().completedCounts, best:flow.store.getBestTime() };
};
const failAll = (flow) => allWrites.forEach(flow.fail);
// The app reports each failure; the test expects them.
const expectReports = (flow, pattern = /could not be saved|save failed|not committed/) => { flow.errors.forEach((line) => assert.match(line, pattern)); flow.errors.length = 0; };
const onScreen = (flow, id) => flow.passUntil(() => flow.active().join() === id, 12000, id);
const toModeSelect = async (flow) => { flow.get("endToModeSelect")(); await onScreen(flow, "mode-select-screen"); };
const quit = async (flow) => { flow.get("openQuitConfirmation")(); flow.get("confirmQuitToModeSelect")(); await onScreen(flow, "mode-select-screen"); };
// One question on the given vehicle, answered right, up to the result screen. before() runs just ahead of the answer.
const playRound = async (flow, { vehicle = 0, before = () => {}, movie = false } = {}) => {
  flow.get("beginDailyMissionAttempt")("normal");
  await flow.round({ vehicle, questions:1 });
  before();
  const shown = flow.movies.length;
  flow.answer();
  if (movie) { await flow.passUntil(() => flow.movies.length > shown, 6000, "the movie"); flow.movies.at(-1).end(); }
  await onScreen(flow, "result-screen");
};
// What the same play stores when nothing fails.
const withoutFailure = (options, play) => loadRewardFlow({ entries, ...options }, async (flow) => { await play(flow); return stored(flow); });

test("whatever could not be saved at the end of a round, the child gets the result, and it is stored exactly once later", async () => {
  const options = { saved:garage(friendVehicle(2, 27)) };
  const start = await withoutFailure(options, async () => {});
  const expected = await withoutFailure(options, async (flow) => { await playRound(flow, { movie:true }); await toModeSelect(flow); });
  assert.deepEqual([expected.progress[0], expected.timeEnergy, expected.history.length, expected.mission], [friendVehicle(3), 1, 1, { normal:1 }]);
  for (const writes of [...allWrites.map((name) => [name]), allWrites]) {
    const name = writes.length > 1 ? "every write" : writes[0];
    await loadRewardFlow({ entries, ...options }, async (flow) => {
      await playRound(flow, { movie:true, before:() => writes.forEach(flow.fail) });
      assert.equal(flow.ready(), false, `${name}: no question is left to answer`);
      assert.equal(flow.get("roundTransaction"), null, `${name}: the round is closed`);
      if (writes.length > 1) assert.deepEqual(stored(flow), start, "nothing was stored");
      // Saving still fails on mode select: nothing changes there, and nothing is lost.
      const atResult = stored(flow);
      await toModeSelect(flow);
      assert.deepEqual(stored(flow), atResult, name);
      assert.deepEqual(plain(flow.state.rewardProgress[0]), friendVehicle(3), `${name}: the child keeps what was won`);
      flow.heal();
      await toModeSelect(flow);
      if (writes.length === 1 && name === "setCollectionStages") {
        // Not a record of its own: the app makes it again from the progress when it opens.
        assert.deepEqual({ ...stored(flow), collection:null }, { ...expected, collection:null });
      } else assert.deepEqual(stored(flow), expected, name);
      // Coming back again and again adds nothing.
      flow.get("showScreen")("start-screen");
      await toModeSelect(flow);
      assert.equal(flow.get("unsavedRound"), null, name);
      if (name !== "setCollectionStages") assert.deepEqual(stored(flow), expected, `${name}: once`);
      expectReports(flow);
    });
  }
});

test("rounds played while saving keeps failing are all kept, and a round that is quit is not", async () => {
  const options = { saved:garage(friendVehicle(2, 27)) };
  const play = async (flow, before = () => {}) => {
    await playRound(flow, { movie:true, before });
    await toModeSelect(flow);
    await playRound(flow, { vehicle:5 });
    await toModeSelect(flow);
    // Left before its last question.
    await flow.round({ vehicle:6, questions:2 });
    flow.answer();
    await flow.pass(100); await flow.passUntil(flow.ready, 8000, "the second question");
    await quit(flow);
  };
  const expected = await withoutFailure(options, play);
  assert.deepEqual([expected.progress[0], expected.progress[5].energy, expected.progress[6].energy, expected.credits], [friendVehicle(3), 3, 0, [1, 1]]);
  await loadRewardFlow({ entries, ...options }, async (flow) => {
    const start = stored(flow);
    await play(flow, () => failAll(flow));
    assert.deepEqual(stored(flow), start);
    assert.deepEqual(plain(flow.state.rewardProgress), expected.progress);
    flow.heal();
    await toModeSelect(flow);
    // The mission has a target of 1: the second round is not counted, as when both are saved at once.
    assert.deepEqual(stored(flow), expected);
    expectReports(flow);
  });
});

test("a round that starts straight after a failed one saves the earlier one first", async () => {
  const options = { saved:garage(friendVehicle(3, 10)) };
  const expected = await withoutFailure(options, async (flow) => { await playRound(flow); });
  await loadRewardFlow({ entries, ...options }, async (flow) => {
    await playRound(flow, { before:() => failAll(flow) });
    flow.heal();
    await flow.round({ vehicle:0, questions:1 }); // "again" on the result screen
    assert.deepEqual(stored(flow), expected);
    // Quitting it goes back to the saved round, not before it.
    await quit(flow);
    assert.deepEqual(plain(flow.state.rewardProgress[0]), friendVehicle(3, 13));
    assert.deepEqual(stored(flow), expected);
    expectReports(flow);
  });
});

test("when only the time energy fails, the next round does not put the saved progress back", async () => {
  await loadRewardFlow({ entries, saved:garage(friendVehicle(2, 27)) }, async (flow) => {
    await playRound(flow, { movie:true, before:() => flow.fail("creditTimeEnergy") });
    assert.deepEqual([stored(flow).progress[0], stored(flow).timeEnergy], [friendVehicle(3), 0]);
    await toModeSelect(flow);
    flow.heal();
    await playRound(flow, { vehicle:5 });
    const after = stored(flow);
    assert.deepEqual([after.progress[0], after.progress[5].energy, after.timeEnergy, after.credits], [friendVehicle(3), 3, 2, [1, 1]]);
    expectReports(flow);
  });
});

test("an unsaved round is never written to another child, nor from QA play into real play", async () => {
  await loadRewardFlow({ entries, saved:garage(friendVehicle(3, 10)) }, async (flow) => {
    const first = flow.store.getActiveProfileId();
    const profile = (id) => flow.store.listProfiles().find((entry) => entry.profileId === id);
    const second = flow.store.createProfile("もうひとり").profileId;
    flow.store.setActiveProfile(first);
    const other = JSON.stringify(profile(second));
    await playRound(flow, { before:() => failAll(flow) });
    flow.heal();
    flow.store.setActiveProfile(second);
    flow.get("retryUnsavedRound")();
    assert.equal(JSON.stringify(profile(second)), other);
    assert.equal(profile(first).progress.rewardProgressPhase1[0].energy, 10);
    flow.store.setActiveProfile(first);
    flow.store.setActiveQaState({ qaEnabled:true });
    flow.get("retryUnsavedRound")();
    assert.equal(profile(first).progress.rewardProgressPhase1[0].energy, 10);
    flow.store.setActiveQaState({});
    flow.get("retryUnsavedRound")();
    assert.equal(profile(first).progress.rewardProgressPhase1[0].energy, 13);
    assert.equal(JSON.stringify(profile(second)), other);
    expectReports(flow);
  });
});

test("choosing another player saves the unsaved round of the first one before leaving", async () => {
  await loadRewardFlow({ entries:[...entries, "renderProfileList"], saved:garage(friendVehicle(3, 10)) }, async (flow) => {
    const first = flow.store.getActiveProfileId();
    const second = flow.store.createProfile("もうひとり").profileId;
    flow.store.setActiveProfile(first);
    await playRound(flow, { before:() => failAll(flow) });
    await toModeSelect(flow);
    flow.heal();
    flow.get("renderProfileList")();
    flow.el("profile-list").children.find((button) => button.dataset.profileId === second).click();
    assert.equal(flow.store.getActiveProfileId(), second);
    const profiles = flow.store.listProfiles();
    assert.equal(profiles.find((entry) => entry.profileId === first).progress.rewardProgressPhase1[0].energy, 13);
    assert.equal(profiles.find((entry) => entry.profileId === second).progress.rewardProgressPhase1, null);
    expectReports(flow);
  });
});

test("making another player saves the unsaved round first", async () => {
  await loadRewardFlow({ entries:[...entries, "createNewPlayer"], startup:["createNewPlayer"], saved:garage(friendVehicle(3, 10)) }, async (flow) => {
    const first = flow.store.getActiveProfileId();
    await playRound(flow, { before:() => failAll(flow) });
    await toModeSelect(flow);
    flow.heal();
    flow.el("profile-add-name").value = "もうひとり";
    flow.el("profile-add-form").__node.listeners.get("submit").forEach((submit) => submit({ preventDefault() {} }));
    const profiles = flow.store.listProfiles();
    assert.equal(profiles.length, 2);
    assert.notEqual(flow.store.getActiveProfileId(), first);
    assert.equal(profiles.find((entry) => entry.profileId === first).progress.rewardProgressPhase1[0].energy, 13);
    expectReports(flow);
  });
});

test("a round taken over by another child ends on the result screen and stores nothing for either", async () => {
  await loadRewardFlow({ entries, saved:garage(friendVehicle(3, 10)) }, async (flow) => {
    const second = flow.store.createProfile("もうひとり").profileId;
    flow.store.setActiveProfile(flow.store.listProfiles()[0].profileId);
    // Opening any screen notes today's empty mission list for the player; that is no reward.
    const records = () => JSON.stringify(flow.store.listProfiles().map(({ updatedAt, ...profile }) => ({ ...profile, progress:{ ...profile.progress, dailyMission:profile.progress.dailyMission.completedCounts } })));
    const before = records();
    await playRound(flow, { before:() => flow.store.setActiveProfile(second) });
    assert.equal(records(), before);
    assert.equal(flow.get("unsavedRound"), null);
    expectReports(flow);
  });
});

test("the incubator grows once from a round that is saved late", async () => {
  const saved = { ...garage(friendVehicle(3, 10)), 1:eggVehicle(199), 2:eggVehicle(10) };
  const incubator = { unlocked:1, announced:1, seen:{}, targets:[1, null, null] };
  // Four right answers earn enough for the blue incubator (10%).
  const play = async (flow, before = () => {}) => {
    flow.store.setIncubator(incubator);
    flow.get("beginDailyMissionAttempt")("normal");
    await flow.round({ questions:4 });
    for (let question = 1; question <= 4; question += 1) { await flow.passUntil(flow.ready, 8000, "a question"); if (question === 4) before(); flow.answer(); await flow.pass(100); }
    await flow.passUntil(() => flow.active().join() === "result-screen", 40000, "the result");
  };
  // The scene in the incubator room has its own tests.
  const scene = { spies:["playIncubatorAchievements"], spyResult:(name) => name === "playIncubatorAchievements" ? (rewards, done) => done() : undefined };
  const expected = await withoutFailure({ saved, ...scene }, async (flow) => { await play(flow); await toModeSelect(flow); });
  assert.equal(expected.progress[1].hatched, true);
  await loadRewardFlow({ entries, saved, ...scene }, async (flow) => {
    await play(flow, () => failAll(flow));
    assert.equal(flow.onDisk().progress[1].energy, 199);
    // A round that is started and quit in between does not lose it.
    await toModeSelect(flow);
    await flow.round({ vehicle:5, questions:2 });
    await quit(flow);
    flow.heal();
    await toModeSelect(flow);
    await toModeSelect(flow);
    assert.deepEqual(stored(flow), expected);
    expectReports(flow);
  });
});

test("an egg that cannot be saved at once does not stop the round and is not charged twice", async () => {
  for (const leave of ["finish", "quit"]) {
    await loadRewardFlow({ entries, saved:garage(medalVehicle(498)) }, async (flow) => {
      await flow.round({ questions:2 });
      failAll(flow);
      flow.answer();
      assert.equal(flow.ready(), false, "the answer is taken");
      const egg = { ...medalVehicle(0), egg:true };
      assert.deepEqual(plain(flow.state.rewardProgress[0]), egg);
      assert.equal(flow.get("roundTransaction").incubatorEarned, 3);
      await flow.passUntil(flow.ready, 20000, "the next question");
      if (leave === "finish") {
        flow.heal();
        flow.answer();
        await onScreen(flow, "result-screen");
      } else {
        await quit(flow);
        assert.equal(stored(flow).progress[0].egg, undefined);
        flow.heal();
        await toModeSelect(flow);
      }
      // As when saving works, the egg stays even if the round is quit.
      assert.deepEqual(stored(flow).progress[0], egg, leave);
      expectReports(flow);
    });
  }
});

test("a lesson reward and its mission that cannot be saved wait like a round", async () => {
  await loadRewardFlow({ entries:[...entries, "completeDailyMissionRound", "openPhonicsRewardSelection", "applyPhonicsRewardGrowth"], saved:garage(metVehicle(4)) }, async (flow) => {
    failAll(flow);
    flow.get("beginDailyMissionAttempt")("phonics");
    const mode = flow.get("missionOverview")().items.find((item) => item.remaining > 0 && item.id !== "normal").id;
    flow.get("beginDailyMissionAttempt")(mode);
    flow.get("completeDailyMissionRound")(mode);
    void flow.get("openPhonicsRewardSelection")();
    await onScreen(flow, "collection-screen");
    flow.get("applyPhonicsRewardGrowth")(0);
    await flow.passUntil(() => flow.movies.length === 1, 6000, "the friendship movie");
    flow.movies[0].end();
    await flow.passUntil(() => flow.state.collectionMode === "browse" && !flow.state.collectionClosing, 12000, "the collection opens");
    assert.deepEqual([stored(flow).history, stored(flow).mission], [[], {}]);
    flow.heal();
    await toModeSelect(flow);
    await toModeSelect(flow);
    const after = stored(flow);
    assert.deepEqual([after.progress[0], after.history.map((entry) => entry.acquisitionType), after.mission], [friendVehicle(2), ["friendship_complete"], { [mode]:1 }]);
    expectReports(flow);
  });
});

test("the first vehicle of a child who has none is kept when it cannot be saved", async () => {
  await loadRewardFlow({ entries:[...entries, "openPhonicsRewardSelection"], saved:{} }, async (flow) => {
    failAll(flow);
    void flow.get("openPhonicsRewardSelection")();
    await onScreen(flow, "collection-screen");
    assert.equal(stored(flow).progress[0].discovered, false);
    flow.heal();
    await toModeSelect(flow);
    assert.deepEqual([stored(flow).progress[0], stored(flow).history.length], [metVehicle(0), 1]);
    expectReports(flow);
  });
});

test("a quest bonus that cannot be saved is given back: not taken, not charged, and free to take again", async () => {
  await loadRewardFlow({ entries:[...entries, "openPhonicsRewardSelection", "applyPhonicsRewardGrowth"], saved:garage(friendVehicle(3, 10)) }, async (flow) => {
    const choose = async () => {
      flow.get("questBonusSelectionDate = japanDateKey(); questBonusSelectionProfileId = profileStore.getActiveProfileId(); questBonusSelecting = true; dailyBonusFlow = true");
      void flow.get("openPhonicsRewardSelection")({ quest:true });
      await onScreen(flow, "collection-screen");
      flow.get("applyPhonicsRewardGrowth")(0);
    };
    const before = stored(flow);
    failAll(flow);
    await choose();
    await onScreen(flow, "mode-select-screen");
    assert.deepEqual([flow.get("dailyBonusFlow"), flow.get("questBonusSelecting"), flow.get("rewardCardsLocked()")], [false, false, false]);
    assert.deepEqual(stored(flow), before);
    flow.heal();
    // A round in between does not use up the day's claim.
    await playRound(flow, { vehicle:5 });
    assert.equal(flow.store.getQuestBonusClaimDate(), null);
    await toModeSelect(flow);
    await choose();
    assert.equal(flow.store.getQuestBonusClaimDate(), "2026-01-15");
    const gain = flow.onDisk().progress[0].energy - 10;
    assert.ok(gain >= 10 && gain < 20, `one bonus, not two: ${gain}`);
    expectReports(flow);
  });
});

test("a time bonus that cannot be saved goes back to mode select and is charged once later", async () => {
  await loadRewardFlow({ entries:[...entries, "openTimeEnergyAllocation", "applyTimeEnergyCharge", "selectDailyBonusVehicle"], saved:garage(friendVehicle(3, 10)) }, async (flow) => {
    flow.store.creditTimeEnergy(8, "earlier");
    const real = { ...flow.store };
    const broken = () => { throw new Error("storage unavailable"); };
    const open = async () => { flow.get("dailyBonusFlow = true"); void flow.get("openTimeEnergyAllocation")(); await onScreen(flow, "collection-screen"); await flow.pass(100); };
    for (const [write, act] of [["lockTimeEnergyVehicle", "selectDailyBonusVehicle"], ["lockTimeEnergyVehicle", "applyTimeEnergyCharge"], ["commitTimeEnergyAllocation", "applyTimeEnergyCharge"]]) {
      await open();
      flow.store[write] = broken;
      flow.get(act)(0);
      await onScreen(flow, "mode-select-screen");
      assert.deepEqual([flow.get("dailyBonusFlow"), flow.get("timeEnergySelecting")], [false, false]);
      assert.deepEqual([flow.onDisk().progress[0].energy, flow.onDisk().timeEnergy, flow.state.rewardProgress[0].energy], [10, 8, 10], write);
      flow.store[write] = real[write];
    }
    await open();
    assert.equal(flow.get("applyTimeEnergyCharge")(0), true);
    assert.deepEqual([flow.onDisk().progress[0].energy, flow.onDisk().timeEnergy], [18, 0]);
    expectReports(flow);
  });
});

test("the time bonus opens only after the unsaved round has been saved", async () => {
  await loadRewardFlow({ entries:[...entries, "beginDailyBonusFlow", "applyTimeEnergyCharge"], saved:garage(friendVehicle(3, 10)) }, async (flow) => {
    // Today's quests are done; the child plays one more round.
    flow.store.setProfileLearningSettings(flow.store.getActiveProfileId(), { ...onlyThese({ normal:1 }), freePlayEnabled:true });
    flow.store.setDailyMission({ date:"2026-01-15", completedCounts:{ normal:1 } });
    flow.store.creditTimeEnergy(8, "earlier");
    await playRound(flow, { vehicle:5, before:() => failAll(flow) });
    await toModeSelect(flow);
    flow.heal();
    flow.get("beginDailyBonusFlow")();
    await onScreen(flow, "collection-screen");
    assert.equal(flow.get("applyTimeEnergyCharge")(0), true);
    const after = flow.onDisk();
    assert.deepEqual([after.progress[0].energy, after.progress[5].energy, after.timeEnergy], [19, 3, 0]);
    expectReports(flow);
  });
});

test("a capsule that cannot be used takes back only itself, not the unsaved round", async () => {
  await loadRewardFlow({ entries:[...entries, "useCapsuleOnVehicle"], spies:["finishCapsuleSelectionUi", "updateCapsuleHeader"], saved:garage(friendVehicle(3, 10)) }, async (flow) => {
    flow.store.awardEnergyCapsulesThroughLevel(1);
    flow.store.awardEnergyCapsulesThroughLevel(2);
    assert.equal(flow.store.getEnergyCapsuleCount(), 1);
    await playRound(flow, { before:() => failAll(flow) });
    flow.get("capsuleSelecting = true");
    flow.get("useCapsuleOnVehicle")(0);
    assert.equal(flow.state.rewardProgress[0].energy, 13);
    flow.heal();
    await toModeSelect(flow);
    assert.deepEqual([flow.onDisk().progress[0].energy, flow.store.getEnergyCapsuleCount()], [13, 1]);
    expectReports(flow, /could not be saved|Energy capsule use failed/);
  });
});

test("a mission finished yesterday is not counted for today when it is saved late", async () => {
  await loadRewardFlow({ entries, saved:garage(friendVehicle(3, 10)) }, async (flow) => {
    await playRound(flow, { before:() => failAll(flow) });
    flow.clock.now += 24 * 60 * 60 * 1000;
    flow.heal();
    flow.get("showScreen")("start-screen"); // TOP is a calm moment as well.
    assert.deepEqual([stored(flow).progress[0].energy, stored(flow).mission, flow.get("unsavedRound")], [13, {}, null]);
    expectReports(flow);
  });
});
