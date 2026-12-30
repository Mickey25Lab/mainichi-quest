// MQ-165: reads everything the app derives from the vehicle master, by running the real code.
//
//   const data = captureVehicleData();
//   data.vehicles[4].record.nameJa   // "郵便車" — the entry of app.js `vehicles`
//   data.vehicles[4].buddy           // what window.BuddyHatch.get(4) answers
//   data.vehicles[4].paths.robot     // what robotArtworkPath(4) answers
//   data.displayOrder                // app.js `collectionDisplayOrder`
//
// `root` is the top of a checkout. It defaults to this one; the baseline in
// tests/vehicle-master-baseline.json was made by pointing it at origin/main.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const pathFunctions = Object.freeze({
  background:"playBackgroundPath", vehicle:"vehicleArtworkPath", robot:"robotArtworkPath", superRobot:"superRobotArtworkPath",
  superRobotEquipped:"equippedSuperRobotArtworkPath", equipment:"equipmentArtworkPath", logoTitle:"vehicleLogoTitlePath",
  medal:"masterMedalArtworkPath", egg:"eggArtworkPath", beast:"beastPath"
});
const appParts = ["rarityConfig", "vehicles", "collectionDisplayOrder", ...Object.values(pathFunctions),
  "rewardVisualPaths", "rewardBackplates", "rewardArtwork", "rewardArtworkSuffix",
  "answerArtworkPath", "answerArtFolders", "answerArtSuffixes", "isFused"];

function loadVehicleScripts(root = path.resolve(__dirname, "..")) {
  const scripts = path.join(root, "dist/scripts");
  const window = {};
  // Before MQ-165 there was no vehicle-master.js; the data was inside app.js and buddy-hatch.js.
  if (fs.existsSync(path.join(scripts, "vehicle-master.js"))) window.MQVehicleMaster = require(path.join(scripts, "vehicle-master.js"));
  Function("window", fs.readFileSync(path.join(scripts, "buddy-hatch.js"), "utf8"))(window);
  return window;
}

function captureVehicleData(root = path.resolve(__dirname, "..")) {
  const { runApp, plain } = require(path.join(root, "tests/app-runtime-helper.cjs"));
  const window = loadVehicleScripts(root);
  // A grown, not yet fused vehicle: every path function answers its own picture.
  const globals = () => ({ windowProperties:window, vehicleProgress:() => ({ discovered:true, stage:5 }) });
  return runApp({ take:appParts, globals, page:false }, (app) => {
    assert.deepEqual(app.autoNames, [], "every name the vehicle code needs is real code or supplied here");
    const count = app.get("vehicles.length");
    const call = (name, ...args) => plain(app.get(`${name}(${args.join(",")})`));
    return {
      displayOrder:plain(app.get("collectionDisplayOrder")),
      vehicles:Array.from({ length:count }, (_, index) => ({
        record:plain(app.get(`vehicles[${index}]`)),
        buddy:plain(window.BuddyHatch.get(index)),
        paths:{
          ...Object.fromEntries(Object.entries(pathFunctions).map(([key, name]) => [key, call(name, index)])),
          reward:[1, 2, 3, 4].map((stage) => call("rewardVisualPaths", stage, index)),
          answer:[2, 3, 4, 5].map((stage) => call("answerArtworkPath", index, stage))
        }
      }))
    };
  });
}

module.exports = { captureVehicleData, loadVehicleScripts };
