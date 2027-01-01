// MQ-165: the vehicle master (dist/scripts/vehicle-master.js) is the one place a vehicle is written.
// These tests run the real code and check that
//   1. moving the data there changed nothing the app derives from it (baseline from origin/main),
//   2. every picture the app would ask for exists, and
//   3. the copies that are still written elsewhere have not drifted from the master.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { runApp, createPage, plain } = require("./app-runtime-helper.cjs");
const { captureVehicleData } = require("./vehicle-data-helper.cjs");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const master = require("../dist/scripts/vehicle-master.js");
// Made from origin/main (665e02a; the same at 6d946c2), before the master existed, with captureVehicleData.
// MQ-179 took out the two fields nothing read (image, weight). MQ-62 changed the order, the colours of
// 07, 11 and 17, and let 12, 13 and 15 rest; the rest is unchanged.
const baseline = require("./vehicle-master-baseline.json");
const data = captureVehicleData();
const label = (index) => `${master.vehicles[index].number} ${master.vehicles[index].nameJa}`;
const loadWindowScript = (name) => { const window = {}; vm.runInNewContext(fs.readFileSync(path.join(dist, "scripts", name), "utf8"), { window, Object }); return window; };
const filesIn = (folder) => fs.readdirSync(path.join(dist, folder)).filter((name) => name.endsWith(".webp"));

test("the first 20 vehicles are exactly what origin/main had: names, rarity, egg, buddy and every picture path", () => {
  assert.equal(baseline.vehicles.length, 20);
  assert.ok(data.vehicles.length >= 20, "a vehicle was removed; saved progress is stored by position");
  baseline.vehicles.forEach((expected, index) => {
    assert.deepEqual(data.vehicles[index].record, expected.record, `${label(index)}: the entry of app.js vehicles`);
    assert.deepEqual(data.vehicles[index].buddy, expected.buddy, `${label(index)}: the buddy`);
    assert.deepEqual(data.vehicles[index].paths, expected.paths, `${label(index)}: the picture paths`);
  });
  assert.deepEqual(data.displayOrder.filter((index) => index < 20), baseline.displayOrder, "the garage order of the first 20");
});

test("the master is well formed: stable numbers, unique names, a full display order", () => {
  const { vehicles, displayOrder } = master;
  vehicles.forEach((vehicle, index) => {
    assert.equal(vehicle.index, index);
    assert.equal(vehicle.number, String(index + 1).padStart(2, "0"));
    assert.equal(vehicle.stem, `${vehicle.number}_${vehicle.slug}`);
    assert.match(vehicle.slug, /^[a-z]+(_[a-z]+)*$/, `${label(index)}: slug`);
    for (const key of ["nameEn", "nameJa", "rarity", "eggColor"]) assert.ok(vehicle[key], `${label(index)}: ${key}`);
    for (const key of ["animal", "name", "src"]) assert.ok(vehicle.buddy[key], `${label(index)}: buddy.${key}`);
    assert.ok(data.vehicles[index].record.rarityLabel, `${label(index)}: rarity "${vehicle.rarity}" is not in rarityConfig`);
  });
  for (const key of ["slug", "nameEn", "nameJa"]) assert.equal(new Set(vehicles.map((vehicle) => vehicle[key])).size, vehicles.length, `${key} is unique`);
  assert.equal(new Set(vehicles.map((vehicle) => vehicle.buddy.name)).size, vehicles.length, "buddy names are unique");
  const active = vehicles.filter((vehicle) => !vehicle.resting);
  assert.deepEqual(active.map((vehicle) => vehicle.displayOrder).toSorted((a, b) => a - b), active.map((_, index) => index + 1), "displayOrder is 1..N, each once");
  assert.ok(vehicles.every((vehicle) => !vehicle.resting || vehicle.displayOrder === undefined), "a resting vehicle has no place");
  assert.deepEqual(plain(displayOrder), active.toSorted((a, b) => a.displayOrder - b.displayOrder).map((vehicle) => vehicle.index));
  assert.throws(() => { "use strict"; vehicles[0].nameJa = "x"; }, TypeError, "the master cannot be changed while the app runs");
});

test("every picture the app asks for exists, and no vehicle picture is left without a vehicle", () => {
  const asked = new Set();
  data.vehicles.forEach(({ buddy, paths }, index) => {
    const all = [buddy.src, ...Object.values(paths).filter((value) => typeof value === "string"),
      ...paths.reward.flatMap((reward) => [reward.backplatePath, reward.artworkPath]), ...paths.answer];
    for (const file of all) {
      assert.ok(fs.existsSync(path.join(dist, file)), `${label(index)}: ${file} does not exist`);
      asked.add(path.normalize(file));
    }
  });
  // MQ-62: a vehicle with lettering also has the pictures to use where the screen mirrors them.
  const lettered = master.vehicles.filter((vehicle) => vehicle.flipArt);
  assert.deepEqual(lettered.map((vehicle) => vehicle.stem), ["22_taxi"]);
  for (const { stem, flipStem } of lettered) {
    for (const file of [`01_vehicle/${flipStem}_vehicle`, `02_robot/${flipStem}_robot`, `03_super_robot/${flipStem}_super_robot`, `04_super_robot_equipped/${flipStem}_super_robot_equipped`]) {
      assert.notEqual(flipStem, stem);
      assert.ok(fs.existsSync(path.join(dist, `assets/collection/${file}.webp`)), file);
      asked.add(path.normalize(`assets/collection/${file}.webp`));
    }
  }
  const folders = ["01_vehicle", "02_robot", "03_super_robot", "04_super_robot_equipped", "05_equipment", "06_medal", "07_vehicle_logo_title", "11_beast_pet", "12_beast_mode"]
    .map((folder) => `assets/collection/${folder}`).concat("assets/backgrounds/play");
  for (const folder of folders) {
    const unused = filesIn(folder).filter((name) => !asked.has(path.normalize(`${folder}/${name}`)));
    assert.deepEqual(unused, [], `${folder}: pictures that belong to no vehicle of the master`);
  }
});

test("where a screen mirrors the art, the taxi uses the pictures whose lettering stays readable, and nobody else changes", () => {
  const app = runApp({ take:["vehicles", "rarityConfig", "playArtworkPath", "isPlayArtFlipped", "flippedArtworkPath", "answerArtFolders", "answerArtSuffixes", "isFused", "vehicleProgress", "state", "answerArtworkPath", "acquisitionMoviePaths", "vehicleArtworkPath", "playBackgroundPath", "robotArtworkPath", "superRobotArtworkPath", "equippedSuperRobotArtworkPath", "equipmentArtworkPath", "masterMedalArtworkPath", "vehicleLogoTitlePath", "collectionCategoryBackgroundPaths"], page:false });
  const file = (code) => plain(app.get(code)).split("/").at(-1);
  assert.equal(file("playArtworkPath(21, 2)"), "22_taxi_flip_vehicle.webp");
  assert.equal(file("playArtworkPath(21, 3)"), "22_taxi_flip_robot.webp");
  assert.equal(file("playArtworkPath(21, 4)"), "22_taxi_super_robot.webp");
  assert.equal(file("playArtworkPath(0, 2)"), "01_patrol_car_vehicle.webp");
  const movie = (k) => plain(app.get(`acquisitionMoviePaths(21, ${k})`)).slice(1, 5).map((name) => name.includes("_flip_"));
  assert.deepEqual(movie(0), [true, false, false, false]);
  assert.deepEqual(movie(4), [true, false, false, false]);
  assert.deepEqual(movie(5), [true, true, false, true]);
  assert.ok(plain(app.get("acquisitionMoviePaths(0, 5)")).every((name) => !name.includes("_flip_")));
});

// ---------------------------------------------------------------------------
// Copies that are still written outside the master. Each must agree with it.
// ---------------------------------------------------------------------------

test("character-info.js: the vehicle and buddy titles are the names of the master, for every vehicle and form", () => {
  const entries = loadWindowScript("character-info.js").MQCharacterInfo;
  const forms = plain(runApp({ take:["characterInfoOrder"], page:false }).get("characterInfoOrder"));
  master.vehicles.forEach((vehicle, index) => {
    for (const form of forms) assert.ok(entries[`${index}:${form}`], `${label(index)}: no text for ${form}`);
    assert.equal(entries[`${index}:vehicle`].title, vehicle.nameJa, `${label(index)}: vehicle title`);
    assert.equal(entries[`${index}:buddy`].title, vehicle.buddy.name, `${label(index)}: buddy title`);
  });
  assert.equal(Object.keys(entries).length, master.vehicles.length * forms.length, "no text for a vehicle that is not in the master");
});

test("index.html: the three cars of the startup screen are the first three vehicles of the master", () => {
  // The startup screen runs before any script file is read, so its small script inside index.html
  // cannot use the master. Run it with every kind of draw and see which cars drive in.
  const cars = new Set(), { document } = createPage();
  const own = document.querySelectorAll("script").filter((script) => !script.getAttribute("src") && script.textContent.includes("startup-loader-car"));
  assert.equal(own.length, 1);
  document.documentElement = document.createElement("html"); // As in production: without the Preview mark of MQ-208.
  for (let step = 0; step < 60; step += 1) {
    const math = Object.create(Math), idle = () => 0;
    math.random = () => (step + 0.5) / 60;
    const window = { innerWidth:1024, matchMedia:() => ({ matches:true }), dispatchEvent:idle };
    vm.runInNewContext(own[0].textContent, { window, document, Math:math, performance:{ now:idle }, setTimeout:idle, Image:function Image() { return {}; }, Event:class {}, console });
    cars.add(document.getElementById("startup-loader-car").src);
  }
  assert.deepEqual([...cars], [0, 1, 2].map((index) => data.vehicles[index].paths.vehicle));
});

test("app.js: the garage has a place for every vehicle, and the one-off placements name vehicles that exist", () => {
  const app = runApp({ take:["vehicles", "rarityConfig", "vehicleCollectionRows", "medalCollectionSlots", "beastPoses", "equippedSuperRobotDetailX",
    "superRobotDisplaySettings", "equippedSuperRobotEyeScale"], page:false });
  const count = master.vehicles.length;
  assert.deepEqual(plain(app.get("vehicleCollectionRows")).flatMap((row) => row.ids).toSorted((a, b) => a - b), master.displayOrder.map((_, index) => index + 1), "one vehicle place per vehicle on show");
  assert.equal(app.get("medalCollectionSlots.length"), master.displayOrder.length, "one medal place per vehicle");
  for (const key of Object.keys(plain(app.get("beastPoses")))) assert.ok(Number(key) < count, `beastPoses[${key}] is not a vehicle`);
  // MQ-14 and MQ-62: only these, whose equipment reaches past the right edge, stand further left.
  const nudged = master.vehicles.filter((vehicle) => app.get(`equippedSuperRobotDetailX(${vehicle.index})`) !== app.get("equippedSuperRobotDetailX(-1)"));
  assert.deepEqual(nudged.map((vehicle) => vehicle.stem), ["05_mail_van", "22_taxi", "23_excavator"]);
});

test("asset pipeline records: every vehicle they list has the number, slug and names of the master", () => {
  // The equipment name the child sees is the title in character-info.js.
  const entries = loadWindowScript("character-info.js").MQCharacterInfo;
  const byStem = new Map(master.vehicles.map((vehicle) => [vehicle.stem, vehicle]));
  const rows = fs.readFileSync(path.join(root, "docs/asset-pipeline/vehicle_master.csv"), "utf8").replace(/^\uFEFF/, "").trim().split(/\r?\n/).map((line) => line.split(","));
  const column = (name) => rows[0].indexOf(name);
  assert.ok(rows.length > 1);
  for (const row of rows.slice(1)) {
    const vehicle = byStem.get(`${row[column("vehicle_no")]}_${row[column("slug")]}`);
    assert.ok(vehicle, `vehicle_master.csv: ${row[0]}_${row[1]} is not in the master`);
    assert.equal(row[column("vehicle_name_ja_reference_only")], vehicle.nameJa);
    assert.equal(row[column("vehicle_name_en")], vehicle.nameEn);
    assert.equal(row[column("equipment_name_ja")], entries[`${vehicle.index}:equipment`].title);
  }
  const manifest = Object.keys(JSON.parse(fs.readFileSync(path.join(root, "docs/asset-pipeline/asset_manifest.json"), "utf8")));
  assert.deepEqual(manifest.filter((stem) => !byStem.has(stem)), [], "asset_manifest.json");
});
