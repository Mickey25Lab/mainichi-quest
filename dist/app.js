(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const appVersion = "0.3.52";
  const adminPin = "3710";
  // Separate parent and admin PIN settings intentionally. They happen to share
  // the same digits today, but can diverge later without changing either flow.
  const parentPin = "3710";
  // One entry per learning mode: the single place that decides the mode's
  // order, names, mode-select button and how a tap starts it.
  //   button        … the button's id is "mode-select-" + button
  //   look          … the button's CSS class is "mode-select-" + look
  //   start         … key of modeLaunchers (how a tap starts the mode)
  //   phonicsLesson … video lesson id, only for start:"phonics-video"
  const parentModeDefinitions = Object.freeze([
    Object.freeze({ id:"numbercards", label:"すうじあつめ", detail:"", button:"number-cards", look:"number-cards", start:"game" }),
    Object.freeze({ id:"counting1", label:"かずかぞえ1", detail:"", button:"counting-1", look:"counting-1", start:"game" }),
    Object.freeze({ id:"counting2", label:"かずかぞえ2", detail:"", button:"counting-2", look:"counting-2", start:"game" }),
    Object.freeze({ id:"addition1", label:"たし算", detail:"パート1", button:"addition1", look:"multiplication", start:"game" }),
    Object.freeze({ id:"addition2", label:"たし算", detail:"パート2", button:"addition2", look:"multiplication", start:"game" }),
    Object.freeze({ id:"subtraction1", label:"ひき算", detail:"パート1", button:"subtraction1", look:"multiplication", start:"game" }),
    Object.freeze({ id:"subtraction2", label:"ひき算", detail:"パート2", button:"subtraction2", look:"multiplication", start:"game" }),
    Object.freeze({ id:"subtraction", label:"ひき算ひっ算", detail:"まとめ その1", button:"subtraction", look:"multiplication", start:"game" }),
    Object.freeze({ id:"multiplication", label:"かけ算ひっ算", detail:"2けた×1けた", button:"multiplication", look:"multiplication", start:"game" }),
    Object.freeze({ id:"multiplication2x2", label:"かけ算ひっ算", detail:"2けた×2けた その1（ヒントつき）", button:"multiplication-2x2", look:"multiplication-2x2", start:"game" }),
    Object.freeze({ id:"multiplication2x2-unguided", label:"かけ算ひっ算", detail:"2けた×2けた その2", button:"multiplication-2x2-unguided", look:"multiplication-2x2", start:"game" }),
    Object.freeze({ id:"multiplication2x2-zero", label:"かけ算ひっ算", detail:"2けた×2けた その3（2段目に0あり）", button:"multiplication-2x2-zero", look:"multiplication-2x2", start:"game" }),
    Object.freeze({ id:"multiplication3x2", label:"かけ算ひっ算", detail:"3けた×2けた その1（ヒントつき）", button:"multiplication-3x2", look:"multiplication-2x2", start:"game" }),
    Object.freeze({ id:"normal", label:"わり算計算", detail:"", button:"normal", look:"normal", start:"game" }),
    Object.freeze({ id:"longdivision", label:"わり算ひっ算", detail:"", button:"long-division", look:"long-division", start:"game" }),
    Object.freeze({ id:"phonics-part-1", label:"フォニックス", detail:"パート1　A〜F", button:"phonics-part-1", look:"phonics", start:"phonics-video", phonicsLesson:"part-1" }),
    Object.freeze({ id:"phonics-part-2", label:"フォニックス", detail:"パート2　G〜K", button:"phonics-part-2", look:"phonics", start:"phonics-video", phonicsLesson:"part-2" }),
    Object.freeze({ id:"phonics-part-3", label:"フォニックス", detail:"パート3　L〜P", button:"phonics-part-3", look:"phonics", start:"phonics-video", phonicsLesson:"part-3" }),
    Object.freeze({ id:"phonics-part-4", label:"フォニックス", detail:"パート4　Q〜U", button:"phonics-part-4", look:"phonics", start:"phonics-video", phonicsLesson:"part-4" }),
    Object.freeze({ id:"phonics-part-5", label:"フォニックス", detail:"パート5　V〜Z", button:"phonics-part-5", look:"phonics", start:"phonics-video", phonicsLesson:"part-5" }),
    Object.freeze({ id:"phonics-review", label:"フォニックス", detail:"まとめ　A〜Z", button:"phonics-review", look:"phonics", start:"phonics-video", phonicsLesson:"review" }),
    Object.freeze({ id:"phonics-words", label:"フォニックスでよんでみよう", detail:"", button:"phonics-words", look:"phonics", start:"phonics-words" }),
    Object.freeze({ id:"dolch-basic", label:"えいごのことば", detail:"パート１　きほんの名詞　12 words", button:"dolch-basic", look:"phonics", start:"word-lesson" }),
    Object.freeze({ id:"dolch-part2", label:"えいごのことば", detail:"パート２　きほんの名詞　16 words", button:"dolch-part2", look:"phonics", start:"word-lesson" }),
    Object.freeze({ id:"dolch-part3", label:"えいごのことば", detail:"パート３　きほんの名詞　20 words", button:"dolch-part3", look:"phonics", start:"word-lesson" }),
    Object.freeze({ id:"english-talk-part1", label:"えいごで おはなし", detail:"あいさつ Part 1", button:"english-talk-part1", look:"phonics", start:"english-talk" })
  ]);
  // The mode-select buttons are made from the table above, before anything
  // else looks them up. The markup (including whitespace) is kept identical to
  // the buttons that used to be written by hand in index.html.
  function modeSelectButtonsMarkup(definitions) {
    const spans = '<span class="mode-select-name"></span><span class="mode-select-remaining"></span><span class="mode-select-energy"></span>';
    return "\n" + definitions.map((mode) => {
      const lesson = mode.phonicsLesson ? ` data-phonics-lesson="${mode.phonicsLesson}"` : "";
      const open = `<button class="mode-select-choice mode-select-${mode.look}" id="mode-select-${mode.button}" type="button" data-mode="${mode.id}"${lesson}>`;
      return `          ${open}\n            ${spans}\n          </button>\n`;
    }).join("") + "        ";
  }
  $("mode-select-list").innerHTML = modeSelectButtonsMarkup(parentModeDefinitions);
  const parentEnergyLevels = Object.freeze([
    Object.freeze({ id:"almost-zero", label:"ほぼ0" }),
    Object.freeze({ id:"small", label:"小" }),
    Object.freeze({ id:"medium", label:"中" }),
    Object.freeze({ id:"large", label:"大" })
  ]);
  const screens = ["start-screen", "mode-select-screen", "phonics-intro-screen", "phonics-youtube-screen", "phonics-words-screen", "word-lesson-screen", "dolch-test-screen", "english-talk-screen", "play-screen", "transition-screen", "reward-screen", "result-screen", "collection-screen", "collection-detail-screen"];
  const fanfareSoundPaths = ["./assets/audio/correct-grand-fanfare.wav", "./assets/audio/correct-arcade-celebration.wav", "./assets/audio/correct-applause-cheer.wav"];
  const startSoundPath = "./assets/audio/warizan-start-powerup.wav";
  const startKeyVisualPath = "./assets/ui/top/top_key_visual.webp";
  const topBackgroundPath = "./assets/ui/top/top_background.webp";
  const topStartButtonPath = "./assets/ui/top/top_button_start.webp";
  const topCollectionButtonPath = "./assets/ui/top/top_button_collection.webp";
  const topCollectionUsedButtonPath = "./assets/ui/top/top_button_no_collection.webp";
  const modeSelectPath = "./assets/ui/top/mode_select_background.webp";
  // This is a playback-only technical proof of concept. It deliberately has no
  // score, progress, reward, storage, or collection integration.
  // Saved global settings from the rhythm review tool. A-1 is the only
  // manually adjusted exception; every other A-2-to-Z-2 frame is mechanical.
  const phonicsFrameSettings = Object.freeze({
    a1FrameSeconds: 4.59,
    followingFrameSeconds: 5.05,
    jumpEndOffsetSeconds: 0,
    jumpStartOffsetSeconds: 0.39,
    frameCount: 52
  });
  function roundPhonicsTime(seconds) { return Number(seconds.toFixed(2)); }
  function phonicsFrameAt(globalIndex, letter) {
    const start = globalIndex === 0
      ? 0
      : roundPhonicsTime(phonicsFrameSettings.a1FrameSeconds + (globalIndex - 1) * phonicsFrameSettings.followingFrameSeconds);
    const end = roundPhonicsTime(start + phonicsFrameSettings.followingFrameSeconds);
    return Object.freeze({
      id: `${letter}-${(globalIndex % 2) + 1}`,
      letter,
      start,
      jumpEnd: end,
      jumpStart: roundPhonicsTime(start + phonicsFrameSettings.jumpStartOffsetSeconds),
      end
    });
  }
  function phonicsFramesForLetters(letters, firstGlobalIndex) {
    return Object.freeze(letters.flatMap((letter, letterIndex) => [
      phonicsFrameAt(firstGlobalIndex + letterIndex * 2, letter),
      phonicsFrameAt(firstGlobalIndex + letterIndex * 2 + 1, letter)
    ]));
  }
  const phonicsPart1Frames = Object.freeze([
    // The review tool saved A-1 as -0.40 / 4.84 / 0.00 / 4.84. YouTube cannot
    // seek before zero, so playback begins at 0 while retaining the saved end.
    Object.freeze({ id:"A-1", letter:"A", sourceStart:-0.4, start:0, jumpEnd:4.84, jumpStart:0, end:4.84 }),
    ...phonicsFramesForLetters(["A", "B", "C", "D", "E", "F"], 0).slice(1)
  ]);
  const phonicsYoutubeLessons = Object.freeze({
    "part-1": Object.freeze({ id:"part-1", title:"フォニックス パート1（A〜F）", letters:"A〜F", frames:phonicsPart1Frames }),
    "part-2": Object.freeze({ id:"part-2", title:"フォニックス パート2（G〜K）", letters:"G〜K", frames:phonicsFramesForLetters(["G", "H", "I", "J", "K"], 12) }),
    "part-3": Object.freeze({ id:"part-3", title:"フォニックス パート3（L〜P）", letters:"L〜P", frames:phonicsFramesForLetters(["L", "M", "N", "O", "P"], 22) }),
    "part-4": Object.freeze({ id:"part-4", title:"フォニックス パート4（Q〜U）", letters:"Q〜U", frames:phonicsFramesForLetters(["Q", "R", "S", "T", "U"], 32) }),
    "part-5": Object.freeze({ id:"part-5", title:"フォニックス パート5（V〜Z）", letters:"V〜Z", frames:phonicsFramesForLetters(["V", "W", "X", "Y", "Z"], 42) }),
    "review": Object.freeze({ id:"review", title:"フォニックス まとめ（A〜Z）", letters:"A〜Z", uninterrupted:true, frames:Object.freeze([...phonicsPart1Frames, ...phonicsFramesForLetters("GHIJKLMNOPQRSTUVWXYZ".split(""), 12)]) })
  });
  let activePhonicsYoutubeLesson = phonicsYoutubeLessons["part-2"];
  const phonicsYoutubeConfig = Object.freeze({
    videoId: "ChqnN3cKzXQ",
    iframeApiUrl: "https://www.youtube.com/iframe_api",
    lessons: phonicsYoutubeLessons
  });
  const rewardNextVehicleOverlayPath = "./assets/ui/reward_popup/vehicle_transition_next.webp";
  const vehicleTransitionFiveClearPath = "./assets/ui/reward_popup/vehicle_transition_five_clear.webp";
  const discoveryBubblePath = "./assets/ui/speech_bubble/stage1_no_vehicle_speech_bubble.webp";
  const rewardNextVehicleOverlayDurationMs = 2000;
  const incorrectNextVehicleNoticeDurationMs = 2000;
  const retryStartDelayMs = 3000;
  const idleGuideDelayMs = 60 * 1000;
  const collectionEndTransitionDurationMs = 1000 * 3;
  const correctFeedbackDurationMs = 560 * 1.5;
  const progressGainHoldDurationMs = 0;
  const rewardSparkleDelayMs = 100;
  const timeBonusHoldDurationMs = 100;
  const normalCollectionDurationMs = 60000;
  const missionCollectionDurationMs = 120000;
  const progressGainAnimationDurationMs = 1180;
  const pinkFlightDelayMs = 800;
  const pinkFlightDurationMs = 850;
  const progressGainTotalDurationMs = progressGainHoldDurationMs + progressGainAnimationDurationMs;
  const progressGainCleanupDurationMs = 40;
  const vehicleDustCleanupMs = 980;
  const gaugeFillDurationMs = 320;
  // MQ-130: a full gauge sparkles this long before its acquisition starts.
  const fullGaugeFlashDurationMs = 1500;
  // Temporary, Minato-only rule.  Keep the thresholds, amount, modes, and
  // copy together so the whole feature can be removed or tuned in one place.
  const timeBonusConfig = Object.freeze({
    enabled: true,
    amount: 1,
    label: "タイムボーナス +1",
    modes: Object.freeze(["addition1", "addition2", "subtraction1", "subtraction2", "subtraction", "normal", "longdivision", "multiplication", "multiplication2x2", "multiplication2x2-unguided", "multiplication2x2-zero", "multiplication3x2"]),
    limitMsByAnswerDigits: Object.freeze({ 1: 4000, 2: 5000, 3: 10000, 4: 15000, 5: 20000 })
  });
  // All screens share one preference and one Web Audio controller. Screens only
  // select a music group; the controller owns loading, switching, looping, and volume.
  const bgmConfig = Object.freeze({
    storageKey: "warizan-robot:bgm-enabled-v1",
    rewardDuckMultiplier: 0.30,
    transitionDurationSeconds: 0.5,
    tracks: Object.freeze({
      game: Object.freeze({ filePath: "./assets/audio/bgm_pynchon.mp3", normalVolume: 0.15 }),
      // The file repeats 0.5s of the loop on both sides so the seam does not depend
      // on MP3 decoder delay. Generated by scripts/encode-loop-bgm.sh.
      heroic: Object.freeze({
        filePath: "./assets/audio/heroic_loop.mp3", normalVolume: 0.08,
        loop: Object.freeze({ startSeconds: 0.5, durationSeconds: 66.782604 })
      }),
      collection: Object.freeze({ filePath: "./assets/audio/collection_sci_fi_loop.mp3", normalVolume: 0.08 })
    }),
    screenGroups: Object.freeze({
      "start-screen": "heroic",
      "mode-select-screen": "heroic",
      "phonics-intro-screen": "heroic",
      "play-screen": "game",
      "transition-screen": "game",
      "reward-screen": "game",
      "result-screen": "heroic",
      "collection-screen": "collection",
      "collection-detail-screen": "collection"
    })
  });
  const wrongFeedbackDurationMs = 500;
  const wrongAnswerReviewDurationMs = 10000;
  let wrongAnswerReview = null;
  let resultTimerId = null;
  let pendingIncorrectNextVehicleVisuals = null;
  const revealedAnswerDurationMs = 2000 * 2;
  // All interactive scenes use the native size of the delivered backgrounds.
  // Keeping this in one place avoids a second coordinate system creeping back
  // into play, phonics, or the collection garage.
  const stageCanvasWidth = 1400;
  const stageCanvasHeight = 1050;
  const collectionCategoryBackgroundPaths = Object.freeze({
    vehicle: "./assets/collection/category_backgrounds/01_vehicle_collection_background.webp",
    robot: "./assets/collection/category_backgrounds/02_robot_collection_background.webp",
    "super-robot": "./assets/collection/category_backgrounds/03_super_robot_collection_background.webp",
    equipment: "./assets/collection/category_backgrounds/05_special_equipment_collection_background.webp",
    medal: "./assets/collection/category_backgrounds/06_master_medal_collection_background.webp",
    // One background per page. Every page of a category shares the same platform coordinates.
    buddy: Object.freeze(["11_buddy_01_meadow", "11_buddy_02_forest"].map(collectionPageBackgroundPath)),
    beast: Object.freeze(["12_beast_01_canyon", "12_beast_02_jungle", "12_beast_03_ocean", "12_beast_04_snow", "12_beast_05_sky"].map(collectionPageBackgroundPath))
  });
  function collectionPageBackgroundPath(name) { return `./assets/collection/category_backgrounds/${name}_collection_background.webp`; }
  function collectionCategoryBackgroundPath(category, page = 0) {
    const path = collectionCategoryBackgroundPaths[category];
    return Array.isArray(path) ? path[page % path.length] : path;
  }
  // Paged categories load only the backgrounds of the pages this child has reached.
  function collectionCategoryBackgroundsInUse(category) {
    const path = collectionCategoryBackgroundPaths[category];
    if (!Array.isArray(path)) return [path];
    const owned = vehicles.filter((_, index) => collectionSceneQualifies(index, category)).length;
    return path.slice(0, Math.ceil(owned / collectionCategoryPageSize(category)));
  }
  const vehicleCollectionRows = Object.freeze([
    Object.freeze({ ids:[16,17,18,19,20], size:160, contactY:360, centers:[354.4,527.2,700,872.8,1045.6] }),
    Object.freeze({ ids:[11,12,13,14,15], size:190, contactY:508, centers:[289.6,494.8,700,905.2,1110.4] }),
    Object.freeze({ ids:[6,7,8,9,10], size:220, contactY:689.3, centers:[224.8,462.4,700,937.6,1175.2] }),
    Object.freeze({ ids:[1,2,3,4,5], size:250, contactY:921.7, centers:[160,430,700,970,1240] })
  ]);
  const robotCollectionRows = Object.freeze([
    Object.freeze({ localIds:[9,10], size:205, contactY:349, centers:[520,880] }),
    Object.freeze({ localIds:[6,7,8], size:250, contactY:499, centers:[325,700,1075] }),
    Object.freeze({ localIds:[4,5], size:295, contactY:676, centers:[460,940] }),
    Object.freeze({ localIds:[1,2,3], size:340, contactY:908, centers:[250,700,1150] })
  ]);
  // The feet of every buddy and beast sit at 93.8% of its square canvas.
  const buddyCollectionRows = Object.freeze([
    Object.freeze({ localIds:[9,10], size:190, contactY:381, anchorY:.938, shadowWidth:112, centers:[520,880] }),
    Object.freeze({ localIds:[6,7,8], size:220, contactY:487, anchorY:.938, shadowWidth:130, centers:[342,700,1058] }),
    Object.freeze({ localIds:[4,5], size:255, contactY:626, anchorY:.938, shadowWidth:152, centers:[491,909] }),
    Object.freeze({ localIds:[1,2,3], size:315, contactY:822, anchorY:.938, shadowWidth:190, centers:[288,700,1112] })
  ]);
  // Beasts that break the shared stance everywhere they are shown: the racing bike, helicopter
  // and jet fly above the ground, and the giraffe is drawn larger so that it towers.
  // rise is a fraction of the artwork size; zoom multiplies the shared size, feet in place.
  const beastPoses = Object.freeze({
    7:Object.freeze({ rise:0, listZoom:1.2, detailZoom:1.17 }),
    16:Object.freeze({ rise:.13, listZoom:1, detailZoom:1 }),
    18:Object.freeze({ rise:.13, listZoom:1, detailZoom:1 }),
    19:Object.freeze({ rise:.13, listZoom:1, detailZoom:1 })
  });
  const beastCollectionSlots = Object.freeze([
    Object.freeze({ x:357, contactY:838, size:480, anchorY:.938, shadowWidth:400, shadowHeight:70, shadowOffsetY:-26, shadowVariant:"front" }),
    Object.freeze({ x:1047, contactY:838, size:480, anchorY:.938, shadowWidth:400, shadowHeight:70, shadowOffsetY:-26, shadowVariant:"front" }),
    Object.freeze({ x:386, contactY:453, size:360, anchorY:.938, shadowWidth:290, shadowHeight:40, shadowOffsetY:-16, shadowVariant:"rear" }),
    Object.freeze({ x:1016, contactY:453, size:360, anchorY:.938, shadowWidth:290, shadowHeight:40, shadowOffsetY:-16, shadowVariant:"rear" })
  ]);
  const superRobotCollectionSlots = Object.freeze([
    Object.freeze({ x:250, contactY:690, size:595, anchorY:.9338, shadowWidth:387, shadowHeight:54, shadowOffsetY:-7, shadowVariant:"front" }),
    Object.freeze({ x:870, contactY:690, size:595, anchorY:.9338, shadowWidth:387, shadowHeight:54, shadowOffsetY:-7, shadowVariant:"front", flip:true }),
    Object.freeze({ x:545, contactY:545, size:351, anchorY:.9338, shadowWidth:228, shadowHeight:32, shadowOffsetY:-7, shadowVariant:"rear" }),
    Object.freeze({ x:1180, contactY:545, size:351, anchorY:.9338, shadowWidth:228, shadowHeight:32, shadowOffsetY:-7, shadowVariant:"rear", flip:true })
  ]);
  const equipmentCollectionSlots = Object.freeze([
    Object.freeze({ x:385, contactY:700, size:430, anchorY:.5, shadowWidth:330, shadowHeight:120, shadowOffsetY:0 }),
    Object.freeze({ x:1015, contactY:700, size:430, anchorY:.5, shadowWidth:330, shadowHeight:120, shadowOffsetY:0 }),
    Object.freeze({ x:385, contactY:330, size:430, anchorY:.5, shadowWidth:330, shadowHeight:120, shadowOffsetY:0 }),
    Object.freeze({ x:1015, contactY:330, size:430, anchorY:.5, shadowWidth:330, shadowHeight:120, shadowOffsetY:0 })
  ]);
  const medalCollectionSlots = Object.freeze([805,615,420,230].flatMap((centerY) =>
    [230,465,700,935,1170].map((x) => Object.freeze({ x, contactY:centerY, size:140, anchorY:.5 }))
  ));
  const questionTimeoutMs = 5 * 60 * 1000;
  const idleBgmTimeoutMs = 5 * 60 * 1000;
  const rarityConfig = Object.freeze({
    normal: { label: "ノーマル", stars: "★", weight: 100, fivePlusWeight: 50 },
    special: { label: "スペシャル", stars: "★★", weight: 30, fivePlusWeight: 100 },
    rare: { label: "レア", stars: "★★★", weight: 5, fivePlusWeight: 30 },
    "super-rare": { label: "スーパーレア", stars: "★★★★", weight: 1, fivePlusWeight: 10 }
  });
  const profileStore = window.MQProfileStorage.createProfileStorage(window.localStorage);
  let capsuleSpendPending = false;
  const vehicles = [
    ["Patrol Car", "パトカー", "01_Patrol_Car.webp", "01_patrol_car.webp", "#28aaff", "normal", "blue"],
    ["Fire Engine", "消防車", "02_Fire_Engine.webp", "02_fire_engine.webp", "#ff453a", "normal", "red"],
    ["Ambulance", "救急車", "03_Ambulance.webp", "03_ambulance.webp", "#ff6b6b", "normal", "red"],
    ["Delivery Truck", "宅配車", "04_Delivery_Truck.webp", "04_delivery_truck.webp", "#35d471", "normal", "green"],
    ["Mail Van", "郵便車", "05_Mail_Van.webp", "05_mail_van.webp", "#ef4450", "normal", "red"],
    ["Garbage Truck", "ごみ収集車", "06_Garbage_Truck.webp", "06_garbage_truck.webp", "#168fe5", "normal", "blue"],
    ["Tow Truck", "レッカー車", "07_Tow_Truck.webp", "07_tow_truck.webp", "#ffd42a", "normal", "blue"],
    ["Crane Truck", "クレーン車", "08_Crane_Truck.webp", "08_crane_truck.webp", "#41d66c", "special", "green"],
    ["Concrete Mixer", "ミキサー車", "09_Concrete_Mixer.webp", "09_concrete_mixer.webp", "#27de75", "special", "orange"],
    ["Bulldozer", "ブルドーザー", "10_Bulldozer.webp", "10_bulldozer.webp", "#f4b21b", "special", "orange"],
    ["Road Roller", "ロードローラー", "11_Road_Roller.webp", "11_road_roller.webp", "#f0a515", "special", "orange"],
    ["Tank Lorry", "タンクローリー", "12_Tank_Lorry.webp", "12_tank_lorry.webp", "#ff8c22", "special", "orange"],
    ["Watering Truck", "散水車", "13_Watering_Truck.webp", "13_watering_truck.webp", "#27afff", "normal", "blue"],
    ["Kindergarten Bus", "幼稚園バス", "14_Kindergarten_Bus.webp", "14_kindergarten_bus.webp", "#ffd322", "normal", "orange"],
    ["Sightseeing Bus", "観光バス", "15_Sightseeing_Bus.webp", "15_sightseeing_bus.webp", "#f04b42", "normal", "red"],
    ["Formula Racer", "フォーミュラカー", "16_Formula_Racer.webp", "16_formula_racer.webp", "#ca54ff", "super-rare", "black"],
    ["Racing Bike", "レーシングバイク", "17_Racing_Bike.webp", "17_racing_bike.webp", "#ffd524", "rare", "gold"],
    ["Snowmobile", "スノーモービル", "18_Snowmobile.webp", "18_snowmobile.webp", "#63cfff", "rare", "gold"],
    ["Helicopter", "ヘリコプター", "19_Helicopter.webp", "19_helicopter.webp", "#f44943", "rare", "black"],
    ["Airplane", "ジェット機", "20_Airplane.webp", "20_airplane.webp", "#44a9ff", "super-rare", "gold"]
  ].map(([nameEn, nameJa, image, stemFile, color, rarity, eggColor], index) => ({
    index, eggColor, nameEn, nameJa, image: `./assets/collection/09_complete/detail/${image}`,
    stem: stemFile.replace(/\.webp$/, ""), color, rarity,
    rarityLabel: rarityConfig[rarity].label, rarityStars: rarityConfig[rarity].stars, weight: rarityConfig[rarity].weight
  }));
  // Keep stable vehicle IDs for saved progress.  The garage uses this explicit
  // display order instead of reordering the persistent vehicles array.
  const collectionDisplayOrder = Object.freeze([0, 1, 2, 3, 4, 5, 6, 13, 14, 12, 11, 8, 7, 9, 10, 15, 16, 17, 18, 19]);
  const rewardTitles = ["", "のりもの発見！", "ロボットに進化！", "スーパーロボット！", "スペシャル装備をゲット！", "マスターメダルをゲット！"];
  const rewardLabels = ["", "のりもの", "ロボット", "スーパーロボット", "スペシャル装備", "マスターメダル"];
  const rewardBackplates = [null, "reward_stage01_vehicle.webp", "reward_stage02_robot.webp", "reward_stage03_super_robot.webp", "reward_stage04_special_equipment.webp"];
  const rewardArtwork = [null, "assets/collection/01_vehicle", "assets/collection/02_robot", "assets/collection/03_super_robot", "assets/collection/05_equipment"];
  const rewardArtworkSuffix = [null, "vehicle", "robot", "super_robot", "equipment"];
  const imagePreparationTimeoutMs = 8000;
  const backgroundReadAheadLimit = 20;
  const answerArtFolders = [null, "", "assets/collection/01_vehicle", "assets/collection/02_robot", "assets/collection/03_super_robot", "assets/collection/04_super_robot_equipped"];
  const answerArtSuffixes = [null, "", "vehicle", "robot", "super_robot", "super_robot_equipped"];
  const answerBubbleFiles = [null, null, "stage2_vehicle_speech_bubble.webp", "stage3_robot_speech_bubble.webp", "stage4_super_robot_speech_bubble.webp", "stage5_super_robot_equipped_speech_bubble.webp"];
  const answerBubblePositions = [null, null, { top:305, width:400 }, { top:235, width:410 }, { top:null, width:420 }, { top:null, width:420 }];
  const answerArtCanvasScales = [0, 0, 0.39, 0.36];
  // Patrol-car measurement on the 768 canvas: (768 - 170.8708134) / (768 - 229.0526316).
  // This one factor is shared by all equipped-super-robot display surfaces.
  const equippedSuperRobotEyeScale = 1.1079545454545456;
  document.documentElement.style.setProperty("--equipped-super-robot-eye-scale", String(equippedSuperRobotEyeScale));
  // These settings plus the one shared eye scale are the only placement inputs
  // for the two super-robot series. They deliberately describe the full square
  // image canvas; visible alpha bounds never participate. The only per-vehicle
  // exception is the horizontal nudge in equippedSuperRobotDetailX (MQ-14).
  const superRobotDisplaySettings = Object.freeze({
    answer: Object.freeze({
      superRobot: Object.freeze({ scale:0.65, x:58.15, y:227.9 }),
      superRobotEquipped: Object.freeze({ scale:0.65, x:58.15, y:227.9 })
    }),
    collectionDetail: Object.freeze({
      superRobot: Object.freeze({ scale:2, x:"10.5%", y:"8%" }),
      superRobotEquipped: Object.freeze({ scale:2 * equippedSuperRobotEyeScale, x:"10.5%", y:"8%" }),
      // Small enough to keep the whole beast, tail included, inside the picture.
      beast: Object.freeze({ scale:1.77 * equippedSuperRobotEyeScale, x:"2.3%", y:"8%" })
    })
  });
  // MQ-14: the mail van's cannon reaches past the right edge, so only it stands further left.
  const equippedSuperRobotDetailX = (vehicleIndex) => vehicleIndex === 4 ? "-4%" : superRobotDisplaySettings.collectionDetail.superRobotEquipped.x;
  const listedTwoDigitQuotientProblems = [
    [20, 2], [22, 2], [24, 2], [26, 2], [28, 2], [40, 2], [42, 2], [44, 2], [46, 2], [48, 2],
    [60, 2], [62, 2], [64, 2], [66, 2], [68, 2], [80, 2], [82, 2], [84, 2], [86, 2], [88, 2],
    [30, 3], [33, 3], [36, 3], [39, 3], [60, 3], [63, 3], [66, 3], [69, 3],
    [90, 3], [93, 3], [96, 3], [99, 3], [40, 4], [44, 4], [48, 4], [80, 4], [84, 4], [88, 4]
  ];

  const state = {
    questions: [], queue: [], current: null, phase: "start", initialIndex: 0, initialCorrect: 0,
    missed: [], startedAt: 0, finalElapsedMs: 0, timerId: null, timerPaused: false, timerPausedAt: 0, pausedTimerMs: 0,
    transitioning: false, confirmingAnswer: false, confirmingQuit: false, runId: 0,
    inputMode: "quotient", quotientInput: "", remainderInput: "", fanfareSoundBuffers: [],
    fanfareSoundsLoading: null, lastFanfareSoundIndex: -1, startSound: null,
    collection: Array(20).fill(0), rewardProgress: [], currentVehicleIndex: 0, currentStage: 1, preparedInitialVehicleIndex: null,
    recentVehicleHistory: [], sessionUnlocks: [0, 0, 0, 0, 0, 0], sessionResultGets: [], resultStartProgress: [], collectionNewVehicleIndexes: new Set(), collectionUsed: false, collectionShowSessionMarkers: true,
    collectionDeadline: 0, collectionTimerId: null, collectionClosing: false, detailVehicleIndex: 0, detailMode: "beast", detailOrigin: null, preparedNextQuestionVisual: null, rewardCurtain: null, gaugeFlashUntil: 0,
    questionDeadline: 0, questionTimeoutId: null, idleGuideTimer: null, retryAutoStartTimer: null, correctStreak: 0, vehicleChallengeQuestionCount: 0,
    energyDisplayOverride: null, collectionCategory: "summary", collectionCategoryPage: 0, collectionSwipeStartX: null, collectionNewCategoryKeys: new Set(),
    collectionMode: "browse", rewardCardInputLocked: false, rewardScreenInputLocked: false, phonicsRewardSelectedVehicleIndex: null, phonicsLastRewardVehicleIndex: null, phonicsScanInProgress: false,
    mode: "normal", longDivision: null, numberCards: null, multiplication: null, multiplication2x2: null,
    bgmBuffers: Object.create(null), bgmBufferPromises: Object.create(null), bgmSource: null, bgmGain: null, bgmEnabled: true, bgmDucked: false, bgmGroup: null, desiredBgmGroup: null, bgmRequestId: 0, bgmTransitionId: 0, bgmFadeTimer: null
  };

  function emptyVehicleProgress() { return { discovered: false, friendship: 0, friendly: false, stage: 1, energy: 0, masterMedal: false }; }
  function collectionStageForProgress(progress) {
    if (!progress?.discovered) return 0;
    if (progress.masterMedal) return 5;
    return Math.max(1, Math.min(4, (Number(progress.stage) || 2) - 1));
  }
  function normalizeVehicleProgress(value) {
    const fresh = emptyVehicleProgress();
    if (!value || typeof value !== "object") return fresh;
    const discovered = Boolean(value.discovered);
    const stage = discovered ? Math.max(2, Math.min(5, Number(value.stage) || 2)) : 1;
    const hasEgg = discovered && value.masterMedal && value.egg === true;
    return {
      discovered, friendship: discovered ? Math.max(0, Math.min(5, Number(value.friendship) || 0)) : 0,
      friendly: discovered && Boolean(value.friendly), stage,
      energy: Math.min(hasEgg ? 200 : Infinity, Math.max(0, Number(value.energy) || 0)), masterMedal: discovered && Boolean(value.masterMedal),
      ...(hasEgg ? { egg: true } : {}),
      ...(hasEgg && value.hatched === true && Number(value.energy) >= 200 ? {
        hatched: true,
        ...(Number(value.fusionEnergy) > 0 ? { fusionEnergy: Math.min(300, Math.floor(Number(value.fusionEnergy))) } : {}),
        ...(Number(value.fusionEnergy) >= 300 && Number.isFinite(value.beastEnergy) ? { beastEnergy: Math.max(0, Math.min(1000, Math.floor(value.beastEnergy))) } : {})
      } : {})
    };
  }
  // 保存済みの一覧を、この版の乗り物の台数にそろえる。台数が違っても、保存済みを捨てない。
  // 短いとき（乗り物が増えた）は、足りない末尾を「まだ出会っていない」で補う。
  // 長いとき（新しい版で保存したデータ）は、知っている範囲だけを使う。
  // 知らない末尾は profile-storage.js が保存のたびに元のまま残す。
  function isSavedVehicleList(saved) { return Array.isArray(saved) && saved.length > 0; }
  function fitSavedVehicleList(saved, normalize) {
    return Array.from({ length: vehicles.length }, (_, index) => normalize(saved[index]));
  }
  function loadRewardProgress() {
    incubatorPending = null;
    state.rewardProgress = Array.from({ length: vehicles.length }, emptyVehicleProgress);
    try {
      const qaSaved = qaProgressModeEnabled() ? profileStore.getActiveQaState().timeEnergyRewardProgress : null;
      const saved = isSavedVehicleList(qaSaved) ? qaSaved : profileStore.getRewardProgress();
      if (isSavedVehicleList(saved)) state.rewardProgress = fitSavedVehicleList(saved, normalizeVehicleProgress);
      else {
        const legacyCollection = profileStore.getCollectionStages();
        if (isSavedVehicleList(legacyCollection) && legacyCollection.some((value) => Number(value) > 0)) {
          const converted = window.MQProfileStorage.rewardProgressFromCollectionStages(legacyCollection);
          state.rewardProgress = fitSavedVehicleList(converted, normalizeVehicleProgress);
          profileStore.setRewardProgress(state.rewardProgress);
      const currentQa = profileStore.getActiveQaState();
      if (currentQa.timeEnergyRewardProgress) profileStore.setActiveQaState({ ...currentQa, timeEnergyRewardProgress:state.rewardProgress });
        }
      }
    } catch (_) {}
    syncCollectionFromRewardProgress();
  }
  // Unfinished rounds modify only the in-memory working state.
  let roundTransaction = null;
  function discardRoundTransaction() {
    if (!roundTransaction) return;
    state.rewardProgress = roundTransaction.rewardProgress;
    state.collection = roundTransaction.collection;
    state.recentVehicleHistory = roundTransaction.recentVehicleHistory;
    incubatorPending = null;
    roundTransaction = null;
    capsuleSpendPending = false;
  }
  function beginRoundTransaction() {
    discardRoundTransaction();
    roundTransaction = {
      profileId: profileStore.getActiveProfileId(),
      rewardProgress: state.rewardProgress.map((entry) => ({ ...entry })),
      collection: [...state.collection],
      recentVehicleHistory: [...state.recentVehicleHistory],
      acquisitionHistory: [],
      timeEnergyAmount: 0,
      incubatorEarned: 0,
      timeEnergyEventId: "round-" + (globalThis.crypto?.randomUUID?.() || Date.now() + "-" + Math.random().toString(36).slice(2))
    };
  }
  function commitRoundTransaction() {
    const pending = roundTransaction;
    if (!pending) return;
    if (pending.profileId !== profileStore.getActiveProfileId()) {
      discardRoundTransaction();
      throw new Error("Active profile changed during a round");
    }
    // Persist the round using the existing transaction gate. If a required
    // write fails, retain the pending receipt so retry uses the same event ID.
    roundTransaction = null;
    try {
      if (!pending.incubatorApplied) {
        pending.incubatorRewards = applyIncubatorSession(pending.incubatorEarned + pending.timeEnergyAmount, pending.rewardProgress) || [];
        if (pending.incubatorTrigger) markIncubatorTrigger();
        pending.incubatorApplied = true;
      }
      saveCollectionProgress();
      saveRecentVehicles();
      for (const acquisition of pending.acquisitionHistory) {
        try { profileStore.appendAcquisitionHistory(acquisition); }
        catch (error) { console.error("Acquisition history save failed", error); }
      }
      if (pending.timeEnergyAmount > 0) {
        profileStore.creditTimeEnergy(pending.timeEnergyAmount, pending.timeEnergyEventId);
      }
      return pending.incubatorRewards || [];
    } catch (error) {
      roundTransaction = pending;
      throw error;
    }
  }
  let timeEnergySelecting = false;
  let timeEnergyTimer = null;
  let timeEnergyScanRunning = false;
  // The time-energy selection uses the existing garage cards and confirmation.
  // Its persisted deadline is independent of the 60-second browse timer.
  function clearTimeEnergyTimer() {
    if (timeEnergyTimer !== null) window.clearInterval(timeEnergyTimer);
    timeEnergyTimer = null;
  }
  // Keep reward cards locked across scan, charge, acquisition and handoff.
  function rewardCardsLocked() {
    return state.collectionMode === "phonics-reward-select" &&
      (state.rewardCardInputLocked || !(questBonusSelecting || timeEnergySelecting));
  }
  function setRewardScreenInputLock(locked) {
    state.rewardScreenInputLocked = locked;
    let shield = document.getElementById("reward-input-shield");
    if (locked && !shield) {
      shield = document.createElement("div");
      shield.id = "reward-input-shield";
      shield.setAttribute("aria-hidden", "true");
      shield.style.cssText = "position:fixed;inset:0;z-index:2147482999;touch-action:none;user-select:none;-webkit-user-select:none;pointer-events:auto;background:transparent";
      document.body.append(shield);
    } else if (!locked) shield?.remove();
  }
  function blockRewardScreenInput(event) {
    if (!state.rewardScreenInputLocked || event.target?.closest?.("#egg-discovery")) return;
    if (event.cancelable) event.preventDefault();
    event.stopImmediatePropagation();
  }
  function lockRewardCards() {
    state.rewardCardInputLocked = true;
    setRewardScreenInputLock(true);
    $("collection-grid").querySelectorAll(".collection-card").forEach(card => {
      card.disabled = true;
      card.setAttribute("aria-disabled", "true");
    });
  }
  function timeEnergyAllocation() { return profileStore.getTimeEnergy().allocation; }
  // Shared post-selection presentation for time bonus and quest reward.
  // Phonics scanner keeps its existing search but uses the same charged-showcase handoff.
  // MQ-64: clones inherit the previous question's gauge, not the selected
  // vehicle's progress. Initialize before attaching; paint the number and
  // fill on the same frame without a second CSS interpolation.
  function energyCapsuleHeight(needed) {
    return ({ 30:194, 50:254, 100:314, 200:374, 300:374, 500:374, 1000:374 })[needed] || 194;
  }
  function prepareChargeProgressPanel(panel, progress) {
    if (!progress.friendly) {
      const hearts = [...panel.querySelectorAll(".friendship-heart")];
      hearts.forEach((heart, i) => heart.classList.toggle("is-filled", i >= 5 - Math.min(5, progress.friendship)));
      return null;
    }
    const needed = requiredEnergyForProgress(progress);
    const initial = Math.max(0, Math.min(needed, activeEnergy(progress)));
    const capsule = panel.querySelector(".energy-capsule");
    const fill = panel.querySelector(".energy-fill");
    const current = panel.querySelector(".energy-value span");
    const required = panel.querySelector(".energy-value span:last-child");
    if (capsule) capsule.style.setProperty("--capsule-height", `${energyCapsuleHeight(needed)}px`);
    if (required) required.textContent = String(needed);
    if (fill) fill.style.transition = "none";
    const paint = value => {
      const visible = Math.max(0, Math.min(needed, Math.round(value)));
      if (fill) fill.style.height = (needed > 0 ? visible / needed * 100 : 0) + "%";
      if (current) current.textContent = String(visible);
    };
    paint(initial);
    return {needed, initial, paint};
  }
  // Retain the completed frame until the garage movie covers the selection.
  async function showChargeScene(target, vehicleIndex, amounts, kind) {
    const progress = vehicleProgress(vehicleIndex);
    const panel = $(progress.friendly ? "energy-progress" : "friendship-progress").cloneNode(true);
    panel.hidden = false;
    panel.removeAttribute("id");
    panel.classList.remove("is-gauge-full");
    panel.querySelectorAll("[id]").forEach(node => node.removeAttribute("id"));
    const holder = document.createElement("div");
    holder.className = "phonics-scan-progress";
    holder.append(panel);
    const gauge = prepareChargeProgressPanel(panel, progress);
    const hearts = [...panel.querySelectorAll(".friendship-heart")];
    const amount = kind === "time" || gauge ? amounts.energy : amounts.friendship;
    const gain = gauge ? amount : amounts.friendship;
    const paint = delta => {
      if (gauge) gauge.paint(gauge.initial + delta);
      else hearts.forEach((heart, i) => heart.classList.toggle("is-filled",
        i >= 5 - Math.min(5, progress.friendship + delta)));
      // MQ-135: a Beast gauge has no acquisition after it, so it never sparkles.
      if (gauge ? !isFused(progress) && gauge.initial + delta >= gauge.needed : progress.friendship + delta >= 5) panel.classList.add("is-gauge-full");
    };
    const clock = makeTimeEnergyHourglass();
    clock.classList.add("time-energy-discharge");
    const egg = target.querySelector(".card-egg");
    const art = egg || target.querySelector(".card-vehicle");
    const form = progress.masterMedal ? 5 : Math.max(2, Math.min(5, progress.stage));
    // MQ-140: with or without equipment the robot itself is one size. "foot" is where the feet are in the picture.
    const large = egg ? null : isFused(progress) ? { size:.76, foot:.937 }
      : form === 4 ? { size:.74, foot:.932 } : form === 5 ? { size:.74 * equippedSuperRobotEyeScale, foot:.927 } : null;
    try {
      await window.MQCharge({
        kind, amount, label: gauge ? String(gain) : "♥" + gain,
        art: art?.src || answerArtworkPath(vehicleIndex, form),
        artHeight: egg ? .43 : [0, 0, .435, .41][form], large,
        medalPath: progress.masterMedal && !egg && !isFused(progress) ? masterMedalArtworkPath(vehicleIndex) : null,
        logoPath: vehicleLogoTitlePath(vehicleIndex), holder, clock, paint,
        getAudio: audioContext, stageScaleFor
      });
    } catch (error) {
      console.error("Charge animation failed", error);
    }
  }
  async function animateSelectedVehicleCharge(vehicleIndex, amounts, commit) {
    if (state.phonicsScanInProgress) return;
    const stage = $("collection-stage");
    const target = [...$("collection-grid").querySelectorAll(".collection-card")]
      .find(card => Number(card.dataset.vehicle) === vehicleIndex);
    if (!target) return;
    state.phonicsScanInProgress = true;
    lockRewardCards();
    $("phonics-grow-confirm").hidden = true;
    clearTimeEnergyTimer();
    const cover = document.createElement("div");
    cover.className = cover.id = "phonics-reward-scrim";
    stage.append(cover);
    try {
      await showChargeScene(target, vehicleIndex, amounts, timeEnergySelecting ? "time" : "quest");
    } catch (error) {
      console.error("Charge presentation failed", error);
      cover.remove();
    } finally {
      state.phonicsScanInProgress = false;
    }
    // Never retry a commit if the subsequent screen throws.
    commit();
  }
  function endTimeEnergyAllocationUi() {
    clearTimeEnergyTimer();
    $("collection-screen").classList.remove("is-time-bonus-select");
    timeEnergySelecting = false;
    timeEnergyScanRunning = false;
    state.collectionClosing = false;
    $("phonics-grow-confirm").hidden = true;
  }
  function applyTimeEnergyCharge(vehicleIndex) {
    const allocation = timeEnergyAllocation();
    if (!allocation || !Number.isInteger(vehicleIndex)) return false;
    const eligible = state.rewardProgress[vehicleIndex]?.discovered;
    if (!eligible) return false;
    const locked = profileStore.lockTimeEnergyVehicle(allocation.id, vehicleIndex);
    if (!locked || locked.vehicleIndex !== vehicleIndex) return false;
    const next = state.rewardProgress.map((item) => ({ ...item }));
    const progress = next[vehicleIndex];
    if (!progress.friendly) {
      progress.friendship = Math.min(5, progress.friendship + Math.min(locked.amount, 5));
      if (progress.friendship === 5) progress.friendly = true;
    } else if (progress.masterMedal) {
      chargeMedalOrEgg(progress, locked.amount);
    } else {
      const required = requiredEnergyForProgress(progress);
      progress.energy = Math.min(required, progress.energy + locked.amount);
      if (progress.energy >= required && !progress.masterMedal) {
        progress.energy = 0;
        if (progress.stage === 5) progress.masterMedal = true;
        else progress.stage += 1;
      }
    }
    try {
      const before = state.rewardProgress[vehicleIndex];
      const chargedEggOrBuddy = (!before.egg && progress.egg) || (before.egg && !isFused(before) && (activeEnergy(progress) > activeEnergy(before) || (!before.hatched && progress.hatched) || isFused(progress)));
      const model = window.MQIncubator.unlock(window.MQIncubator.reconcile(incubatorState(), state.rewardProgress, next), next, chargedEggOrBuddy);
      const committed = profileStore.commitTimeEnergyAllocation(locked.id, next, before, { incubator:model });
      if (!committed) return false;
      state.rewardProgress = next;
      incubatorPending = null;
      state.collection = next.map(collectionStageForProgress);
      // No second progress save: the time-energy commit already persisted it.
      state.phonicsLastRewardVehicleIndex = vehicleIndex;
      let acquisitionType = null;
      let stage = null;
      if (!before.friendly && progress.friendly) { acquisitionType = "friendship_complete"; stage = 1; }
      else if (!before.masterMedal && progress.masterMedal) { acquisitionType = "master_medal"; stage = 5; }
      else if (progress.stage > before.stage) {
        stage = before.stage;
        acquisitionType = ({ 2:"robot", 3:"super_robot", 4:"super_robot_equipped" })[stage];
      }
      if (acquisitionType) {
        const definition = acquisitionDefinitions[acquisitionType];
        if (definition) {
          recordCommittedAcquisition({ vehicleIndex, acquisitionType, source:"time_energy", definition });
          state.sessionUnlocks[stage] += 1;
        }
      }
      endTimeEnergyAllocationUi();
      if ((!before.egg && progress.egg) || (!before.hatched && progress.hatched) || (!isFused(before) && isFused(progress))) {
        showReward(eggReward(vehicleIndex, progress.hatched), false, dailyBonusFlow ? finishDailyTimeBonusFlow : openNormalCollectionAfterPhonicsReward);
      } else if (acquisitionType) {
        const definition = acquisitionDefinitions[acquisitionType];
        if (definition) showReward({
          stage, vehicleIndex, isNew:true, kind:definition.rewardKind
        }, false, dailyBonusFlow ? finishDailyTimeBonusFlow : openNormalCollectionAfterPhonicsReward);
      } else if (dailyBonusFlow) finishDailyTimeBonusFlow();
      else openNormalCollectionAfterPhonicsReward();
      return true;
    } catch (error) {
      console.error("Time energy allocation was not committed", error);
      return false;
    }
  }
  // Timeout only chooses an eligible vehicle. Manual and automatic choices
  // then enter exactly the same charge flow, with no searchlight animation.
  function selectDailyBonusVehicle(vehicleIndex) {
    if (rewardCardsLocked() || !Number.isInteger(vehicleIndex) || !vehicleProgress(vehicleIndex).discovered) return;
    if (timeEnergySelecting) {
      const allocation = timeEnergyAllocation();
      if (!allocation || timeEnergyScanRunning) return;
      const locked = profileStore.lockTimeEnergyVehicle(allocation.id, vehicleIndex);
      if (!locked || locked.vehicleIndex !== vehicleIndex) return;
      timeEnergyScanRunning = true;
      clearTimeEnergyTimer();
      state.phonicsRewardSelectedVehicleIndex = locked.vehicleIndex;
      void animateSelectedVehicleCharge(locked.vehicleIndex, {friendship:Math.min(locked.amount,5),energy:locked.amount}, () => applyTimeEnergyCharge(locked.vehicleIndex));
      return;
    }
    if (questBonusSelecting) {
      stopQuestBonusTimer();
      state.phonicsRewardSelectedVehicleIndex = vehicleIndex;
      const amounts = phonicsGrowthAmounts();
      void animateSelectedVehicleCharge(vehicleIndex, amounts, () => applyPhonicsRewardGrowth(vehicleIndex,openNormalCollectionAfterPhonicsReward));
    }
  }
  function selectTimeEnergyVehicleOnTimeout() {
    if (!timeEnergySelecting || timeEnergyScanRunning || rewardCardsLocked()) return;
    const allocation = timeEnergyAllocation();
    if (!allocation) return;
    const candidates = collectionDisplayOrder.filter(index => vehicleProgress(index).discovered);
    if (!candidates.length) { clearTimeEnergyTimer(); return; }
    const chosen = allocation.vehicleIndex === null
      ? candidates[Math.floor(Math.random()*candidates.length)] : allocation.vehicleIndex;
    selectDailyBonusVehicle(chosen);
  }
  function updateTimeEnergyClock() {
    if (!timeEnergySelecting || timeEnergyScanRunning) return;
    const allocation = timeEnergyAllocation();
    if (!allocation) { clearTimeEnergyTimer(); return; }
    const seconds = Math.max(0,Math.ceil((allocation.deadline - Date.now())/1000));
    $("collection-seconds").textContent = String(seconds);
    $("detail-seconds").textContent = String(seconds);
    if (seconds === 0) selectTimeEnergyVehicleOnTimeout();
  }
  async function openTimeEnergyAllocation() {
    let allocation = timeEnergyAllocation();
    if (!allocation) allocation = profileStore.beginTimeEnergyAllocation(
      "time-energy-" + profileStore.getActiveProfileId() + "-" + Date.now(), Date.now() + 30000);
    if (!allocation) return;
    clearTimeEnergyTimer();
    timeEnergySelecting = true;
    timeEnergyScanRunning = false;
    await openPhonicsRewardSelection({ quest:true });
    if (!timeEnergySelecting) return;
    $("collection-screen").classList.add("is-time-bonus-select");
    $("collection-header-title").replaceChildren(document.createTextNode("タイムボーナス +" + allocation.amount), document.createElement("br"), document.createTextNode("のりものをえらぼう！"));
    $("collection-seconds").textContent = String(Math.max(0,Math.ceil((allocation.deadline-Date.now())/1000)));
    updateTimeEnergyClock();
    if (!timeEnergyScanRunning && timeEnergySelecting) timeEnergyTimer = window.setInterval(updateTimeEnergyClock,200);
  }
  function qaDailyBonusScenario() {
    const qa = profileStore.getActiveQaState();
    return qa.qaEnabled && qa.dailyBonusScenario?.date === japanDateKey()
      ? qa.dailyBonusScenario : null;
  }
  function questBonusClaimedDate() {
    const scenario = qaDailyBonusScenario();
    return scenario ? scenario.questClaimDate || null : profileStore.getQuestBonusClaimDate();
  }
  function vehicleRarityBadge(index) {
    return { label: vehicles[index].rarityLabel, stars: vehicles[index].rarityStars };
  }
  async function playFusion(index, retainFrame = null) {
    if ($("beast-fusion")) return;
    stopBackgroundMusic({ clearDesired:false });
    try {
      await window.BeastFusion.play({
        name: vehicles[index].nameJa,
        rarity: vehicleRarityBadge(index),
        urls: [equippedSuperRobotArtworkPath(index), window.BuddyHatch.get(index).src,
          beastPath(index), vehicleLogoTitlePath(index)],
        options: vehicles[index].fusionOptions,
        audioContext, decodeAudio, retainFrame
      });
    } finally {
      startBackgroundMusic();
    }
  }
  function setupTimeEnergyQaControls() {
    const qaButton = $("admin-qa-toggle");
    if (!qaButton || !$("admin-qa-toggle").parentElement) return;
    const menu = document.createElement("div");
    menu.id = "qa-scenarios";
    menu.hidden = !qaProgressModeEnabled();
    qaButton.parentElement.after(menu);
    const picker = document.createElement("select");
    picker.id = "qa-fusion-vehicle";
    picker.setAttribute("aria-label", "ビースト合体の車種");
    picker.style.cssText = "width:100%;padding:10px;font-size:18px;border-radius:10px";
    for (const index of collectionDisplayOrder) {
      const vehicle = vehicles[index];
      picker.add(new Option(vehicle.nameJa + " × " + window.BuddyHatch.get(vehicle.index).name, vehicle.index));
    }
    const fusion = document.createElement("button");
    fusion.type = "button";
    fusion.textContent = "QA：選んだ車種のビースト合体を再生（14秒）";
    fusion.addEventListener("click", () => {
      if (!menu.hidden) playFusion(Number(picker.value));
    });
    menu.append(picker, fusion);
    const exportVotes = document.createElement("button");
    exportVotes.type = "button";
    exportVotes.textContent = "運営用：この端末の投票データをJSON出力";
    exportVotes.addEventListener("click", () => {
      try {
        const data = window.MQVehicleRequest.exportData(localStorage);
        const url = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)], {type:"application/json"}));
        const a = document.createElement("a"); a.href=url; a.download="maique-vehicle-votes.json"; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (error) { console.error(error); setAdminActionStatus("投票データを出力できませんでした。"); }
    });
    menu.append(exportVotes);
    for (const [sample, label] of [[{ rounds:0 }, "1回目（3回ずつまねする）"], [{ rounds:3 }, "4回目（1回ずつまねして、テスト）"], [{ rounds:3, testFirstOn:"sample" }, "テストから始める段階"]]) {
      const words = document.createElement("button");
      words.type = "button";
      words.textContent = "QA：えいごのことば パート3 " + label;
      words.addEventListener("click", () => {
        if (menu.hidden) return;
        closeAdminPanel();
        startWordLessonMode("dolch-part3", sample);
      });
      menu.append(words);
    }

    const scenarios = {
      "vehicle-request": "QA：のりものリクエスト・ランキング",
      "character-info": "QA：説明パネル（全車種）",
      normal: "QA：通常QA",
      "garage-photo": "QA：ガレージキャプチャ",
      time: "QA：タイムボーナス +8 → 30秒割り当て",
      daily: "QA：ミッションぜんぶクリア → ボーナスをもらう！（タイム＋8・クエスト）",
      egg: "QA：たまご（500・499・育成中）→ タイム＋8",
      hatch: "QA：バディ孵化（全車195）→ タイム＋8",
      fusion: "QA：ビースト合体（295/300）→ タイム＋8",
      buddy: "QA：孵化済みバディ → 計算画面（わり算）",
      "incubator-key": "QA：インキュベーター初回解放（鍵）",
      "incubator-blue": "QA：青インキュベーター解放済み",
      "incubator-purple": "QA：紫インキュベーター解放直前",
      "incubator-gold": "QA：金インキュベーター解放直前",
      "incubator-all": "QA：インキュベーター全3台解放済み",
      "incubator-growth": "QA：インキュベーター孵化・合体直前",
      "fusion-lab-invite": "QA：合体研究所の招待状が とどく",
      "fusion-lab-0": "QA：合体研究所 光0 → ボーナスをもらう！",
      "fusion-lab-3": "QA：合体研究所 光3 → ボーナスをもらう！",
      "fusion-lab-6": "QA：合体研究所 光6 → ボーナスをもらう！（完成）",
      "fusion-lab-lost": "QA：合体研究所 休んで光が消えた日"
    };
    for (const [key, label] of Object.entries(scenarios)) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.qaScenario = key;
      button.textContent = label;
      button.addEventListener("click", () => {
        const qa = profileStore.getActiveQaState();
        // Preserve the original profile snapshot when switching samples.
        profileStore.setActiveQaState({
          qaEnabled: true, launchScenario: key,
          backupInitialized: qa.backupInitialized,
          progressBackup: qa.progressBackup,
          rewardProgressBackup: qa.rewardProgressBackup
        });
        window.location.reload();
      });
      menu.append(button);
    }
    const qa = profileStore.getActiveQaState();
    const key = qa.launchScenario;
    if (qa.qaEnabled && qa.backupInitialized && Object.hasOwn(scenarios, key)) {
      delete qa.launchScenario;
      profileStore.setActiveQaState(qa);
      const launch = () => {
        if (key === "normal") return;
        if (!qaProgressModeEnabled()) return;
        const qa = profileStore.getActiveQaState();
        if (key === "garage-photo") {
          state.resultStartProgress = state.rewardProgress.map(item => ({...item}));
          for (const slot of [1, 13]) state.resultStartProgress[collectionDisplayOrder[slot - 1]].energy -= 4;
          state.collectionNewVehicleIndexes = new Set([5, 9].map(slot => collectionDisplayOrder[slot - 1]));
          $("collection-medal-count-block").style.setProperty("display", "none", "important");
          void openCollection();
          return;
        }
        if (key === "vehicle-request") { openVehicleRequest(true); return; }
        if (key.startsWith("fusion-lab-")) {
          const today = japanDateKey(), charge = /[0-6]$/.test(key);
          profileStore.setActiveQaState({ ...qa, fusionLab:window.MQFusionLab.qaScenario(key, today), fusionLabLevel:window.MQFusionLab.REQUIRED_LEVEL,
            timeEnergy:{ balance:0, allocation:null, completed:[] }, ...(charge ? { dailyBonusScenario:{ date:today, questClaimDate:null } } : {}) });
          if (!charge) { void openCollection({ showSessionMarkers:false, durationMs:300000 }); return; }
          dailyBonusFlow = false;
          endToModeSelect();
          return;
        }
        if (key.startsWith("incubator-")) {
          const preset = window.MQIncubator.qaScenario(key);
          profileStore.setActiveQaState({ ...qa, timeEnergyRewardProgress:preset.progress, incubator:preset.state, timeEnergy:{balance:0,allocation:null,completed:[]} });
          state.rewardProgress = preset.progress;
          incubatorPending = null;
          syncCollectionFromRewardProgress();
          if (preset.charge) {
            profileStore.creditTimeEnergy(preset.charge, "qa-incubator-"+Date.now());
            void openTimeEnergyAllocation();
          } else {
            void openCollection({showSessionMarkers:false,durationMs:300000});
          }
          return;
        }
        if (key === "character-info") {
          const sample=vehicles.map((_,i)=>({discovered:true,friendship:5,friendly:true,stage:5,masterMedal:true,energy:0,...(i%4===1?{egg:true}:i%4===2?{egg:true,hatched:true,fusionEnergy:0}:i%4===3?{egg:true,hatched:true,fusionEnergy:300}:{})}));
          // Eggs, buddies and beasts only exist past the unlock, so all three incubators are open.
          profileStore.setActiveQaState({...qa,incubator:window.MQIncubator.qaScenario("incubator-all").state});
          incubatorPending=null;
          state.rewardProgress=sample;state.collection=sample.map(collectionStageForProgress);
          void openCollection({showSessionMarkers:false,durationMs:300000});
          return;
        }
        if (key === "daily") {
          profileStore.setActiveQaState({ ...qa, dailyBonusScenario: { date:japanDateKey(), questClaimDate:null }, timeEnergy: { balance:0, allocation:null, completed:[] } });
          profileStore.creditTimeEnergy(8, "qa-daily-bonus-" + japanDateKey());
          dailyBonusFlow = false;
          endToModeSelect();
          return;
        }
        if (["egg", "hatch", "buddy", "fusion"].includes(key)) {
          const sample = vehicles.map(({ index }) => ({
            discovered: true, friendship: 5, friendly: true, stage: 5, masterMedal: true,
            energy: key === "buddy" || key === "fusion" ? 200 : key === "egg" && index < 2 ? 500 - index : 195,
            ...(key !== "egg" || index > 1 ? { egg:true } : {}),
            ...(key === "fusion" ? { hatched:true, fusionEnergy:295 } : key === "buddy" ? { hatched:true } : {})
          }));
          profileStore.setActiveQaState({ ...qa, timeEnergyRewardProgress: sample });
          state.rewardProgress = sample;
          syncCollectionFromRewardProgress();
        }
        if (key === "buddy") {
          state.previewQaInitialVehicleIndex = 0;
          prepareInitialVehicle();
          beginRound("normal");
          return;
        }
        profileStore.creditTimeEnergy(8, "qa-" + Date.now());
        void openTimeEnergyAllocation();
      };
      if ($("startup-loader")?.hidden !== false) launch();
      else window.addEventListener("mique-startup-finished", launch, { once:true });
      return;
    }
    const pending = timeEnergyAllocation();
    if (pending && qaProgressModeEnabled())
      window.setTimeout(() => { if (qaProgressModeEnabled()) void openTimeEnergyAllocation(); },1500);
  }
  let dailyBonusFlow = false;
  let questBonusSelecting = false;
  let questBonusClaimPendingDate = null;
  let questBonusSelectionDate = null;
  let questBonusSelectionProfileId = null;
  let questBonusTimerId = null;
  let questBonusDeadline = 0;
  function stopQuestBonusTimer() {
    if (questBonusTimerId !== null) window.clearInterval(questBonusTimerId);
    questBonusTimerId = null;
    questBonusDeadline = 0;
  }
  function updateQuestBonusTimer() {
    if (!questBonusSelecting || questBonusDeadline === 0) { stopQuestBonusTimer(); return; }
    const remaining = Math.max(0, Math.ceil((questBonusDeadline - Date.now()) / 1000));
    const displayed = remaining <= 10 ? remaining : Math.ceil(remaining / 10) * 10;
    $("collection-seconds").textContent = String(displayed);
    if (remaining !== 0) return;
    stopQuestBonusTimer();
    const candidates = collectionDisplayOrder.filter(index => vehicleProgress(index).discovered);
    if (!candidates.length) return;
    const choice = candidates[Math.floor(Math.random() * candidates.length)];
    selectDailyBonusVehicle(choice);
  }
  function startQuestBonusTimer() {
    stopQuestBonusTimer();
    questBonusDeadline = Date.now() + 30000;
    updateQuestBonusTimer();
    questBonusTimerId = window.setInterval(updateQuestBonusTimer, 200);
  }
  function saveRewardProgress() {
    if (roundTransaction) return;
    // The crystal light is saved together with the day's quest claim.
    const fusionLight = questBonusClaimPendingDate ? window.MQFusionLab.light(savedFusionLab(), questBonusClaimPendingDate) : null;
    // QA presets must never become permanent player points.
    if (qaProgressModeEnabled()) {
      const qa = profileStore.getActiveQaState();
      if (!qa.garagePhoto) profileStore.setRewardProgress(state.rewardProgress);
      const qaNext = { ...qa, timeEnergyRewardProgress:state.rewardProgress };
      if (incubatorPending !== null) qaNext.incubator = incubatorPending;
      if (fusionLight) qaNext.fusionLab = fusionLight.state;
      if (questBonusClaimPendingDate && qaDailyBonusScenario()) {
        Object.assign(qaNext, { dailyBonusScenario:{ ...qa.dailyBonusScenario, questClaimDate:questBonusClaimPendingDate } });
      }
      profileStore.setActiveQaState(qaNext);
      if (fusionLight) fusionLightToShow = fusionLight;
      incubatorPending = null;
      questBonusClaimPendingDate = null;
      capsuleSpendPending = false; // QA capsules are virtual and never deducted.
      return;
    }
    profileStore.commitRewardProgressWithPoints(state.rewardProgress, { consumeEnergyCapsule: capsuleSpendPending, questBonusClaimDate: questBonusClaimPendingDate, incubator: incubatorPending ?? undefined, fusionLab: fusionLight?.state });
    if (fusionLight) fusionLightToShow = fusionLight;
    incubatorPending = null;
    questBonusClaimPendingDate = null;
    capsuleSpendPending = false;
  }
  function syncCollectionFromRewardProgress() {
    state.collection = state.rewardProgress.map(collectionStageForProgress);
    saveCollection();
  }
  function vehicleProgress(vehicleIndex) { return state.rewardProgress[vehicleIndex] || emptyVehicleProgress(); }
  function currentStageForVehicle(vehicleIndex) {
    const progress = vehicleProgress(vehicleIndex);
    return progress.discovered ? progress.stage : 1;
  }
  const energyRequirementsByStage = Object.freeze({ 2: 30, 3: 50, 4: 100, 5: 200, 6: 500, 7: 200, 8: 300, 9: 1000 });
  function requiredEnergyForStage(stage) { return energyRequirementsByStage[stage] || 0; }
  function isFused(progress) { return Boolean(progress.hatched && progress.fusionEnergy >= 300); }
  // After fusion a separate 0-1000 gauge starts; fusionEnergy stays 300 as proof of the Beast.
  function isBeastEnergyFull(progress) { return isFused(progress) && progress.beastEnergy >= 1000; }
  function activeEnergy(progress) { return isFused(progress) ? progress.beastEnergy || 0 : progress.hatched ? progress.fusionEnergy || 0 : progress.energy; }
  function beastPath(index) {
    return window.BuddyHatch.get(index).src.replace("/11_beast_pet/", "/12_beast_mode/").replace(".webp", "_beast_mode.webp");
  }
  function energyStageForProgress(progress) { return isFused(progress) ? 9 : progress.hatched ? 8 : progress.egg ? 7 : progress.masterMedal ? 6 : progress.stage; }
  function requiredEnergyForProgress(progress) { return requiredEnergyForStage(energyStageForProgress(progress)); }
  function energyStageForRequired(required) { return ({ 30: 2, 50: 3, 100: 4, 200: 5 })[required] || 0; }
  function progressSpeechBubbleSpec(vehicleIndex) {
    const progress = vehicleProgress(vehicleIndex);
    if (!progress.discovered || !progress.friendly || progress.masterMedal) return null;
    const visualEnergy = state.energyDisplayOverride?.vehicleIndex === vehicleIndex ? state.energyDisplayOverride : null;
    const required = visualEnergy?.required ?? requiredEnergyForProgress(progress);
    const energy = visualEnergy?.energy ?? activeEnergy(progress);
    const stage = visualEnergy ? energyStageForRequired(required) : progress.stage;
    const threshold = Math.floor(required * 0.8);
    if (!required || stage < 2 || stage > 5 || energy < threshold) return null;
    return { stage, energy, required, threshold, path: `./assets/ui/speech_bubble/${answerBubbleFiles[stage]}` };
  }
  function loadCollection() {
    try {
      const saved = profileStore.getCollectionStages();
      if (isSavedVehicleList(saved)) state.collection = fitSavedVehicleList(saved, (value) => Math.max(0, Math.min(5, Number(value) || 0)));
    } catch (_) {}
  }
  function saveCollection() {
    if (roundTransaction) return;
    try { if (profileStore.getActiveQaState().garagePhoto) return; } catch (_) { return; }
    try { profileStore.setCollectionStages(state.collection); } catch (_) {}
  }
  function qaProgressModeEnabled() {
    return profileStore.getActiveQaState().qaEnabled === true;
  }
  function availableEnergyCapsuleCount() {
    if (!qaProgressModeEnabled()) return profileStore.getEnergyCapsuleCount();
    return profileStore.getActiveQaState().garagePhoto ? 3 : 10;
  }
  function updateAdminQaToggle() {
    const toggle = $("admin-qa-toggle");
    const enabled = qaProgressModeEnabled();
    toggle.setAttribute("aria-checked", String(enabled));
    toggle.querySelector("span").textContent = enabled ? "ON" : "選択";
    $("qa-scenarios").hidden = !enabled;
  }
  function restoreQaProgressBackup() {
    qaCollectionManualOrders.delete(profileStore.getActiveProfileId());
    try {
      const qaState = profileStore.getActiveQaState();
      if (!qaState.backupInitialized) { profileStore.setActiveQaState({}); return; }
      const snapshot = qaState.progressBackup || {
        rewardProgress: qaState.rewardProgressBackup ?? null,
        collection: null
      };
      profileStore.restoreProgressSnapshot(snapshot);
      profileStore.setActiveQaState({});
    } catch (_) {}
  }
  function toggleQaProgressMode() {
    if (qaProgressModeEnabled()) {
      restoreQaProgressBackup();
    } else {
      const menu = $("qa-scenarios");
      menu.hidden = !menu.hidden;
      if (!menu.hidden) menu.querySelector("button").focus();
      return;
    }
    window.location.reload();
  }
  function seedPreviewQaProgressPreset() {
    if (!qaProgressModeEnabled()) return null;
    try {
      const qaState = profileStore.getActiveQaState();
      if (!qaState.backupInitialized) {
        qaState.backupInitialized = true;
        qaState.progressBackup = profileStore.getProgressSnapshot();
        profileStore.setActiveQaState(qaState);
      }
      if (qaState.presetApplied) return null;
      if (qaState.launchScenario === "garage-photo") {
        // Display order, not vehicle IDs. Stage 1 denotes friendship hearts.
        const slots = [
          [3,36], [4,57], [2,23], [2,7], [1,4],
          [2,26], [3,12], null, [1,1], [3,43],
          [2,9], null, [3,28], [2,21], null,
          null, [1,2], null
        ];
        const progress = vehicles.map(emptyVehicleProgress);
        slots.forEach((slot, position) => {
          if (!slot) return;
          const [stage, amount] = slot;
          progress[collectionDisplayOrder[position]] = normalizeVehicleProgress({
            discovered:true, stage:Math.max(2, stage), friendly:stage > 1,
            friendship:stage === 1 ? amount : 5, energy:stage === 1 ? 0 : amount
          });
        });
        profileStore.setActiveQaState({...qaState, garagePhoto:true, presetApplied:true, timeEnergyRewardProgress:progress});
        return collectionDisplayOrder[0];
      }
      const preset = Array.from({ length: vehicles.length }, emptyVehicleProgress);
      const qaVehicleIndexes = collectionDisplayOrder.slice(0, 20);
      const progressStates = [
        null,
        { discovered: true, friendship: 4, friendly: false, stage: 2, energy: 0, masterMedal: false },
        { discovered: true, friendship: 5, friendly: true, stage: 2, energy: 23, masterMedal: false },
        { discovered: true, friendship: 5, friendly: true, stage: 3, energy: 39, masterMedal: false },
        { discovered: true, friendship: 5, friendly: true, stage: 4, energy: 79, masterMedal: false },
        { discovered: true, friendship: 5, friendly: true, stage: 5, energy: 179, masterMedal: false },
        { discovered: true, friendship: 5, friendly: true, stage: 5, energy: 100, masterMedal: true }
      ];
      qaVehicleIndexes.forEach((vehicleIndex, displayIndex) => {
        const progress = progressStates[displayIndex % progressStates.length];
        if (progress) preset[vehicleIndex] = progress;
      });
      profileStore.setRewardProgress(preset);
      qaState.presetApplied = true;
      profileStore.setActiveQaState(qaState);
      return qaVehicleIndexes[3];
    } catch (_) { return null; }
  }
  function loadRecentVehicles() {
    try {
      const saved = profileStore.getRecentVehicles();
      if (Array.isArray(saved)) state.recentVehicleHistory = saved.filter((id) => Number.isInteger(id) && id >= 0 && id < vehicles.length).slice(-3);
    } catch (_) {}
  }
  function saveRecentVehicles() {
    if (roundTransaction) return;
    try { profileStore.setRecentVehicles(state.recentVehicleHistory); } catch (_) {}
  }
  function getBestTime() {
    try {
      const value = Number(profileStore.getBestTime());
      return Number.isFinite(value) && value > 0 ? value : null;
    } catch (_) { return null; }
  }
  function saveBestTime(ms) {
    try { profileStore.setBestTime(ms); } catch (_) {}
  }
  function japanDateKey(date = new Date()) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(date);
    const values = Object.fromEntries(parts.filter(({ type }) => type !== "literal").map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
  }
  function topCollectionAlreadyUsedToday() {
    if (qaProgressModeEnabled()) return false;
    try { return profileStore.getTopCollectionLastUsedJst() === japanDateKey(); } catch (_) { return false; }
  }
  function updateTopCollectionButton() {
    const button = $("top-collection-button");
    const used = topCollectionAlreadyUsedToday();
    button.disabled = used;
    button.setAttribute("aria-label", used ? "今日はもう見たよ" : "コレクションを見る");
    const image = $("top-collection-button-image");
    image.src = used ? topCollectionUsedButtonPath : topCollectionButtonPath;
    image.alt = used ? "今日はもう見たよ" : "コレクションを見る";
  }
  function openTopCollection() {
    if (state.collectionUsed || topCollectionAlreadyUsedToday()) { updateTopCollectionButton(); return; }
    try { profileStore.setTopCollectionLastUsedJst(japanDateKey()); } catch (_) {}
    const button = $("top-collection-button");
    button.disabled = true;
    openCollection({ showSessionMarkers: false, durationMs: 60000 });
  }
  // MQ-86: show at once that a quest tap was accepted, and ignore further taps
  // while it is being prepared. Every screen change ends this state; the time
  // limit keeps the list usable even if a preparation never finishes.
  let questStartTimer = null;
  function endQuestStart() {
    if (questStartTimer === null) return;
    window.clearTimeout(questStartTimer);
    questStartTimer = null;
    document.querySelectorAll(".mode-select-choice.is-starting").forEach((button) => button.classList.remove("is-starting"));
  }
  function acceptQuestStart(mode) {
    if (questStartTimer !== null) return false;
    document.querySelector(`.mode-select-choice[data-mode="${mode}"]`)?.classList.add("is-starting");
    questStartTimer = window.setTimeout(endQuestStart, 10000);
    return true;
  }
  function showScreen(id) {
    endQuestStart();
    closeCharacterInfo();
    if (id !== "result-screen") stopResultTimer();
    if (id !== "collection-screen") closeFusionLabVisit();
    if (id !== "collection-screen" && id !== "reward-screen") setRewardScreenInputLock(false);
    if (id !== "collection-screen") cancelCollectionDrag({ restore:true });
    recordBgmDiagnostic("screen-change-request", { screenId: id });
    screens.forEach((screenId) => $(screenId).classList.toggle("active", screenId === id));
    clearRewardCurtain();
    if (id === "start-screen" && gameInitialized) {
      prepareLevelCelebration();
      // The next TOP visit, including navigation back from another screen,
      // acknowledges a newly reached level without requiring an app restart.
      // Initial loading still waits for the startup-finished event.
      if ($("startup-loader")?.hidden) openPendingLevelCelebration();
    }
    setDesiredBgmGroup(bgmConfig.screenGroups[id] || null);
    checkIdleBgmTimeout();
    recordVisualDiagnostic("show-screen", { screenId: id });
  }
  // MQ-130: the last acquisition picture covers the finished vehicle's play
  // screen until showScreen reveals whatever comes next.
  function holdRewardCurtain(node = null) {
    clearRewardCurtain();
    let curtain = node;
    if (!node || node.tagName !== "DIALOG") {
      curtain = document.createElement("div");
      curtain.id = "reward-curtain";
      if (node) curtain.append(node);
      document.body.append(curtain);
    }
    state.rewardCurtain = curtain;
    return curtain;
  }
  function clearRewardCurtain() {
    const curtain = state.rewardCurtain;
    state.rewardCurtain = null;
    if (!curtain) return;
    if (curtain.open) curtain.close();
    curtain.remove();
  }
  function showRewardOverPlay() {
    screens.forEach((screenId) => $(screenId).classList.toggle("active", screenId === "play-screen" || screenId === "reward-screen"));
    setDesiredBgmGroup("game");
  }
  function showRewardOverCollection() {
    screens.forEach((screenId) => $(screenId).classList.toggle("active", screenId === "collection-screen" || screenId === "reward-screen"));
    setDesiredBgmGroup("collection");
  }
  const phonicsYoutube = {
    player: null, apiPromise: null, checkpointPollId: 0,
    started: false, ready: false, autoStartPending: false,
    frameIndex: 0, pass: "first", activeModeId: null, backgroundPath: null, rewardAlmostZero: false,
    introMinimumElapsed: false, introTimerId: 0,
    countdownTimerId: 0, countdownValue: 0
  };
  function phonicsYoutubeActive() { return $("phonics-youtube-screen").classList.contains("active"); }
  function setPhonicsYoutubeStatus(message, practice = false) {
    const status = $("phonics-youtube-status");
    status.textContent = message;
    status.classList.toggle("is-practice", practice);
  }
  function stopPhonicsYoutubePolling() {
    if (phonicsYoutube.checkpointPollId) window.clearInterval(phonicsYoutube.checkpointPollId);
    phonicsYoutube.checkpointPollId = 0;
  }
  function cancelPhonicsYoutubePrompt() {
    $("phonics-youtube-status").classList.remove("is-practice");
  }
  function youtubePlayerState(name) { return window.YT?.PlayerState?.[name]; }
  function currentPhonicsYoutubeFrame() { return activePhonicsYoutubeLesson.frames[phonicsYoutube.frameIndex] || null; }
  function phonicsYoutubeFrameMessage(frame, pass = phonicsYoutube.pass) {
    if (activePhonicsYoutubeLesson.uninterrupted) return "A〜Zをつづけて再生しています。";
    if (!frame) return "";
    return pass === "first"
      ? `${frame.id} を再生しています。`
      : `${frame.id} をもう一度再生しています。`;
  }
  function finishPhonicsYoutubeSequence() {
    stopPhonicsYoutubePolling();
    phonicsYoutube.started = false;
    phonicsYoutube.pass = "complete";
    try { phonicsYoutube.player?.pauseVideo?.(); } catch (_) {}
    setPhonicsYoutubeStatus(`${activePhonicsYoutubeLesson.title}が終わりました。`);
    $("phonics-youtube-start").hidden = true;
    $("phonics-youtube-end").hidden = false;
    $("phonics-youtube-end").classList.remove("is-pending");
    // The video has really ended, so the "is it over?" question is settled.
    if (phonicsYoutubeConfirmKind === "finished") closePhonicsYoutubeConfirm();
  }
  function runPhonicsYoutubeCheckpointPoll() {
    stopPhonicsYoutubePolling();
    if (activePhonicsYoutubeLesson.uninterrupted) return; // Full A-Z: no seek, pause or repeat.
    phonicsYoutube.checkpointPollId = window.setInterval(() => {
      const player = phonicsYoutube.player;
      if (!player || !phonicsYoutubeActive() || !phonicsYoutube.started) return;
      if (player.getPlayerState?.() !== youtubePlayerState("PLAYING")) return;
      const currentTime = Number(player.getCurrentTime?.()) || 0;

      const frame = currentPhonicsYoutubeFrame();
      if (!frame) { finishPhonicsYoutubeSequence(); return; }

      if (phonicsYoutube.pass === "first" && currentTime >= frame.jumpEnd) {
        // Only the repeat uses a seek. The second pass deliberately continues
        // into the next frame without pausing or seeking, preserving the chant.
        phonicsYoutube.pass = "second";
        player.seekTo?.(frame.jumpStart, true);
        setPhonicsYoutubeStatus(phonicsYoutubeFrameMessage(frame), true);
        return;
      }
      if (phonicsYoutube.pass === "second" && currentTime >= frame.end) {
        phonicsYoutube.frameIndex += 1;
        if (!currentPhonicsYoutubeFrame()) { finishPhonicsYoutubeSequence(); return; }
        phonicsYoutube.pass = "first";
        setPhonicsYoutubeStatus(phonicsYoutubeFrameMessage(currentPhonicsYoutubeFrame()));
      }
    }, 50);
  }
  function onPhonicsYoutubeStateChange(event) {
    const stateCode = event.data;
    if (stateCode === youtubePlayerState("PLAYING")) {
      if (phonicsYoutube.started) {
        setPhonicsYoutubeStatus(phonicsYoutubeFrameMessage(currentPhonicsYoutubeFrame()));
        runPhonicsYoutubeCheckpointPoll();
      }
      return;
    }
    if (stateCode === youtubePlayerState("PAUSED")) {
      stopPhonicsYoutubePolling();
      if (phonicsYoutube.started) setPhonicsYoutubeStatus("一時停止中です。プレーヤーの再生ボタンで続けられます。");
      return;
    }
    if (stateCode === youtubePlayerState("ENDED")) {
      finishPhonicsYoutubeSequence();
    }
  }
  function loadPhonicsYoutubeApi() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (phonicsYoutube.apiPromise) return phonicsYoutube.apiPromise;
    phonicsYoutube.apiPromise = new Promise((resolve, reject) => {
      const previousReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previousReady?.();
        if (window.YT?.Player) resolve(window.YT);
        else reject(new Error("YouTube IFrame Player API did not provide a player."));
      };
      const script = document.createElement("script");
      script.src = phonicsYoutubeConfig.iframeApiUrl;
      script.async = true;
      script.onerror = () => reject(new Error("YouTube IFrame Player API could not be loaded."));
      document.head.appendChild(script);
    });
    return phonicsYoutube.apiPromise;
  }
  function createPhonicsYoutubePlayer() {
    if (phonicsYoutube.player) return Promise.resolve(phonicsYoutube.player);
    setPhonicsYoutubeStatus("動画を準備しています…");
    $("phonics-youtube-start").disabled = true;
    return loadPhonicsYoutubeApi().then(() => new Promise((resolve) => {
      phonicsYoutube.player = new window.YT.Player("phonics-youtube-player", {
        videoId: phonicsYoutubeConfig.videoId,
        host: "https://www.youtube-nocookie.com",
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          playsinline: 1,
          rel: 0,
          enablejsapi: 1,
          start: activePhonicsYoutubeLesson.frames[0].start,
          origin: window.location.origin
        },
        events: {
          onReady: () => {
            phonicsYoutube.ready = true;
            $("phonics-youtube-start").disabled = false;
            updatePhonicsIntroReadyState();
            const iframe = phonicsYoutube.player?.getIframe?.();
            iframe?.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture");
            resolve(phonicsYoutube.player);
            if (phonicsYoutubeActive() && phonicsYoutube.autoStartPending) {
              startPhonicsYoutubeAutomatically();
            } else {
              setPhonicsYoutubeStatus("動画の準備ができました。");
            }
          },
          onStateChange: onPhonicsYoutubeStateChange,
          onAutoplayBlocked: () => {
            if (!phonicsYoutubeActive()) return;
            phonicsYoutube.autoStartPending = false;
            setPhonicsYoutubeStatus("自動再生がブロックされました。「再生する」を押してください。");
            $("phonics-youtube-start").hidden = false;
          }
        }
      });
    })).catch((error) => {
      console.error("Phonics YouTube player setup failed", error);
      setPhonicsYoutubeStatus("動画を準備できませんでした。ネットワーク設定を確認してください。");
      $("phonics-youtube-start").disabled = true;
      if ($("phonics-intro-screen").classList.contains("active")) {
        $("phonics-intro-status").textContent = "動画を準備できませんでした。もう一度やりなおしてね。";
      }
    });
  }
  function preparePhonicsYoutubePlayback() {
    createPhonicsYoutubePlayer();
  }
  function beginPhonicsYoutubePlayback() {
    if (!phonicsYoutube.player) return;
    phonicsYoutube.started = true;
    phonicsYoutube.autoStartPending = false;
    phonicsYoutube.frameIndex = 0;
    phonicsYoutube.pass = "first";
    $("phonics-youtube-start").hidden = true;
    $("phonics-youtube-end").hidden = false;
    $("phonics-youtube-end").classList.add("is-pending");
    setPhonicsYoutubeStatus(phonicsYoutubeFrameMessage(currentPhonicsYoutubeFrame()));
    phonicsYoutube.player.seekTo?.(activePhonicsYoutubeLesson.frames[0].start, true);
    phonicsYoutube.player.playVideo();
  }
  function startPhonicsYoutubeAutomatically() {
    if (!phonicsYoutubeActive()) return;
    if (!phonicsYoutube.player || !phonicsYoutube.ready) {
      phonicsYoutube.autoStartPending = true;
      setPhonicsYoutubeStatus("動画を準備しています…");
      createPhonicsYoutubePlayer();
      return;
    }
    beginPhonicsYoutubePlayback();
  }
  function selectPhonicsYoutubeLesson(lessonId) {
    const lesson = phonicsYoutubeConfig.lessons[lessonId];
    if (!lesson) return false;
    activePhonicsYoutubeLesson = lesson;
    $("phonics-youtube-screen").setAttribute("aria-label", lesson.title);
    return true;
  }
  function phonicsLessonLetters() {
    const seen = [];
    activePhonicsYoutubeLesson.frames.forEach((frame) => {
      if (!seen.includes(frame.letter)) seen.push(frame.letter);
    });
    return seen;
  }
  function phonicsLessonLettersText() {
    return phonicsLessonLetters().join("、");
  }
  function renderPhonicsIntroLetters() {
    const container = $("phonics-intro-letters");
    // The full A-Z review needs a compact heading instead of 26 oversized chips.
    const letters = activePhonicsYoutubeLesson.uninterrupted ? ["A〜Z"] : phonicsLessonLetters();
    container.replaceChildren();
    letters.forEach((letter, index) => {
      const value = document.createElement("span");
      value.className = "phonics-intro-letter";
      value.textContent = letter;
      container.append(value);
    });
    container.setAttribute("aria-label", letters.join("、"));
  }
  function clearPhonicsIntroTimer() {
    if (phonicsYoutube.introTimerId) window.clearTimeout(phonicsYoutube.introTimerId);
    phonicsYoutube.introTimerId = 0;
  }
  function clearPhonicsCountdown() {
    if (phonicsYoutube.countdownTimerId) window.clearTimeout(phonicsYoutube.countdownTimerId);
    phonicsYoutube.countdownTimerId = 0;
    phonicsYoutube.countdownValue = 0;
    const overlay = $("phonics-countdown");
    if (overlay) overlay.hidden = true;
  }
  function renderPhonicsCountdownTick(value) {
    const overlay = $("phonics-countdown");
    const number = $("phonics-countdown-number");
    const progress = $("phonics-countdown-progress");
    overlay.hidden = false;
    number.textContent = String(value);
    progress.classList.remove("is-running");
    void progress.getBoundingClientRect();
    progress.classList.add("is-running");
  }
  function finishPhonicsIntroCountdown() {
    clearPhonicsCountdown();
    showScreen("phonics-youtube-screen");
    $("phonics-youtube-start").hidden = true;
    $("phonics-youtube-end").hidden = false;
    $("phonics-youtube-end").classList.add("is-pending");
    $("phonics-youtube-start").disabled = false;
    $("phonics-youtube-status").classList.remove("is-practice");
    beginPhonicsYoutubePlayback();
  }
  function startPhonicsIntroCountdown() {
    clearPhonicsCountdown();
    phonicsYoutube.countdownValue = 3;
    renderPhonicsCountdownTick(3);
    const advance = () => {
      phonicsYoutube.countdownValue -= 1;
      if (phonicsYoutube.countdownValue <= 0) {
        finishPhonicsIntroCountdown();
        return;
      }
      renderPhonicsCountdownTick(phonicsYoutube.countdownValue);
      phonicsYoutube.countdownTimerId = window.setTimeout(advance, 1000);
    };
    phonicsYoutube.countdownTimerId = window.setTimeout(advance, 1000);
  }
  function updatePhonicsIntroReadyState() {
    const button = $("phonics-intro-start");
    const status = $("phonics-intro-status");
    if (!button || !status) return;
    const ready = phonicsYoutube.introMinimumElapsed && phonicsYoutube.ready && Boolean(phonicsYoutube.player);
    button.disabled = !ready;
    button.textContent = ready ? "やってみる！" : "ちょっとまってね";
    status.textContent = "";
  }
  function showPhonicsIntro(lessonId, modeId) {
    if (!isModeAvailableForMission(modeId)) { renderModeSelectMission(); return; }
    if (!acceptQuestStart(modeId)) return;
    if (!selectPhonicsYoutubeLesson(lessonId)) { endQuestStart(); return; }
    phonicsYoutube.activeModeId = modeId;
    const introRequestId = ++visualRequestId;
    beginDailyMissionAttempt(modeId);
    const missionAtStart = missionOverview();
    phonicsYoutube.rewardAlmostZero = missionAtStart.allComplete
      && missionAtStart.freePlayEnabled
      && missionAtStart.freePlayEnergyMode === "almost-zero";
    phonicsYoutube.introMinimumElapsed = false;
    clearPhonicsIntroTimer();
    $("phonics-intro-kicker").textContent = activePhonicsYoutubeLesson.title.replace(/（.*$/, "");
    renderPhonicsIntroLetters();
    const phonicsBackgroundPath = playBackgroundPath(Math.floor(Math.random() * vehicles.length));
    phonicsYoutube.backgroundPath = phonicsBackgroundPath;
    // Preload and decode the shared stage background before revealing the intro.
    const introBackground = $("phonics-intro-background");
    const videoBackground = document.querySelector(".phonics-youtube-background");
    const introBackgroundReady = preloadDecodedImage(phonicsBackgroundPath)
      .then(() => Promise.all([decodeImageElement(introBackground, phonicsBackgroundPath), decodeImageElement(videoBackground, phonicsBackgroundPath)]));
    $("phonics-intro-start").disabled = true;
    $("phonics-intro-start").textContent = "ちょっとまってね";
    $("phonics-intro-status").textContent = "";
    preparePhonicsYoutubePlayback();
    void introBackgroundReady.then(() => {
      if (introRequestId !== visualRequestId || phonicsYoutube.activeModeId !== modeId || phonicsYoutube.backgroundPath !== phonicsBackgroundPath) return;
      showScreen("phonics-intro-screen");
      schedulePlayStageSize("phonics-intro");
    }).catch((error) => {
      console.warn("Phonics intro background failed to load", error);
      if (introRequestId !== visualRequestId || phonicsYoutube.activeModeId !== modeId || phonicsYoutube.backgroundPath !== phonicsBackgroundPath) return;
      // Keep the previous screen visible rather than showing an incomplete background.
      phonicsYoutube.introMinimumElapsed = false;
      clearPhonicsIntroTimer();
      cancelDailyMissionAttempt();
      phonicsYoutube.activeModeId = null;
      renderModeSelectMission();
      showFixedScreenWhenReady("mode-select-screen");
    });
    preloadFanfareSounds();
    phonicsYoutube.introTimerId = window.setTimeout(() => {
      phonicsYoutube.introTimerId = 0;
      phonicsYoutube.introMinimumElapsed = true;
      updatePhonicsIntroReadyState();
    }, 3000);
  }
  function startPhonicsFromIntroGesture() {
    if (!phonicsYoutube.ready || !phonicsYoutube.player || !phonicsYoutube.introMinimumElapsed) return;
    clearPhonicsIntroTimer();
    // Prime the iframe while this click still counts as a user gesture on iPad Safari.
    // The actual lesson remains hidden and paused until the silent 3-2-1 countdown ends.
    try {
      phonicsYoutube.player.seekTo?.(activePhonicsYoutubeLesson.frames[0].start, true);
      phonicsYoutube.player.playVideo?.();
      phonicsYoutube.player.pauseVideo?.();
    } catch (_) {}
    phonicsYoutube.started = false;
    startPhonicsIntroCountdown();
  }
  function leavePhonicsIntro() {
    clearPhonicsIntroTimer();
    clearPhonicsCountdown();
    phonicsYoutube.introMinimumElapsed = false;
    phonicsYoutube.activeModeId = null;
    renderModeSelectMission();
    showFixedScreenWhenReady("mode-select-screen");
  }
  function startPhonicsYoutubeFromGesture() {
    beginPhonicsYoutubePlayback();
  }
  function stopAndDestroyPhonicsYoutube() {
    clearPhonicsIntroTimer();
    clearPhonicsCountdown();
    stopPhonicsYoutubePolling();
    cancelPhonicsYoutubePrompt();
    closePhonicsYoutubeConfirm();
    if (phonicsYoutube.player) {
      try { phonicsYoutube.player.stopVideo?.(); phonicsYoutube.player.destroy?.(); } catch (_) {}
    }
    phonicsYoutube.player = null;
    phonicsYoutube.started = false;
    phonicsYoutube.ready = false;
    phonicsYoutube.autoStartPending = false;
    phonicsYoutube.frameIndex = 0;
    phonicsYoutube.pass = "first";
    $("phonics-youtube-player").replaceChildren();
  }
  function leavePhonicsYoutube() {
    cancelDailyMissionAttempt();
    stopAndDestroyPhonicsYoutube();
    phonicsYoutube.activeModeId = null;
    renderModeSelectMission();
    showFixedScreenWhenReady("mode-select-screen");
    // Recreate and preload the player for the next phonics entry. Without this,
    // the second visit has to create the iframe after the mode tap, so Safari
    // sees playVideo() after the user-gesture window has expired and blocks it.
    preparePhonicsYoutubePlayback();
  }
  // MQ-117: confirm before leaving an English word lesson, like arithmetic.
  let lessonQuit = null;
  function openLessonQuitConfirmation(lesson) {
    if (lessonQuit) return;
    lessonQuit = lesson;
    lesson.pause?.();
    $("lesson-quit-confirm").hidden = false;
    $("lesson-quit-continue").focus();
  }
  function closeLessonQuitConfirmation() {
    const lesson = lessonQuit;
    lessonQuit = null;
    $("lesson-quit-confirm").hidden = true;
    lesson?.resume?.();
  }
  function confirmLessonQuit() {
    const lesson = lessonQuit;
    closeLessonQuitConfirmation();
    lesson?.quit();
  }
  // The video keeps playing: this panel sits below the player and never covers it.
  let phonicsYoutubeConfirmKind = null;
  function openPhonicsYoutubeConfirm(kind) {
    phonicsYoutubeConfirmKind = kind;
    const finished = kind === "finished";
    $("phonics-youtube-finished-question").hidden = !finished;
    $("phonics-youtube-quit-question").hidden = finished;
    // The safe choice is where the tapped button was, so a double tap cannot leave.
    $("phonics-youtube-confirm").classList.toggle("is-quit", !finished);
    $("phonics-youtube-confirm-leave").textContent = finished ? "おわったよ" : "やめる";
    $("phonics-youtube-confirm").hidden = false;
    $("phonics-youtube-confirm-stay").focus();
  }
  function closePhonicsYoutubeConfirm() {
    phonicsYoutubeConfirmKind = null;
    $("phonics-youtube-confirm").hidden = true;
  }
  function leaveFromPhonicsYoutubeConfirm() {
    const kind = phonicsYoutubeConfirmKind;
    closePhonicsYoutubeConfirm();
    if (kind === "finished") completePhonicsYoutubeAndLeave();
    else if (kind === "quit") leavePhonicsYoutube();
  }
  function pressPhonicsYoutubeEnd() {
    if ($("phonics-youtube-end").classList.contains("is-pending")) openPhonicsYoutubeConfirm("finished");
    else completePhonicsYoutubeAndLeave();
  }
  function startPhonicsWordMode() {
    const modeId = "phonics-words";
    if (!isModeAvailableForMission(modeId)) { renderModeSelectMission(); return; }
    if (!acceptQuestStart(modeId)) return;
    beginDailyMissionAttempt(modeId);
    const wordsRequestId = ++visualRequestId;
    const backgroundPath = playBackgroundPath(Math.floor(Math.random() * vehicles.length));
    const wordBackground = $("phonics-words-background");
    void preloadDecodedImage(backgroundPath).then(() => decodeImageElement(wordBackground, backgroundPath))
      .catch((error) => {
        console.warn("Phonics word background failed to load", error);
        if (wordsRequestId === visualRequestId) {
          window.MQPhonicsWords.quit();
        }
        return false;
      })
      .then(async (loaded) => {
        if (loaded === false || wordsRequestId !== visualRequestId) return;
        await readingFontsReady;
        if (wordsRequestId !== visualRequestId || !wordBackground.isConnected || !window.MQPhonicsWords) return;
        showScreen("phonics-words-screen");
        schedulePlayStageSize("phonics-words");
      });
    const readingFontsReady = window.MQPhonicsWords.start({
      onComplete: () => {
        completeDailyMissionRound(modeId);
        openPhonicsRewardSelection();
      },
      onQuitRequest: () => openLessonQuitConfirmation(window.MQPhonicsWords),
      onQuit: () => {
        cancelDailyMissionAttempt();
        renderModeSelectMission();
        showFixedScreenWhenReady("mode-select-screen");
      }
    });
  }
  // えいごのことば：まねする練習とテストを word-lesson.js が続けて進める。
  // sample（進み具合の見本）は確認用（QA）。記録もミッションの達成も残さない。
  // jumped はPreviewの×の横のボタンで先の段階に移ったとき。学習の記録は残さず、その後は本物と同じ流れで育成まで進む。
  const wordLessonParts = Object.freeze({ "dolch-basic":"part1", "dolch-part2":"part2", "dolch-part3":"part3" });
  function startWordLessonMode(modeId, sample = null, jumped = false) {
    const qa = Boolean(sample) && !jumped;
    if (!sample) {
      if (!isModeAvailableForMission(modeId)) { renderModeSelectMission(); return; }
      if (!acceptQuestStart(modeId)) return;
      beginDailyMissionAttempt(modeId);
    }
    const requestId = ++visualRequestId;
    const backgroundPath = playBackgroundPath(Math.floor(Math.random() * vehicles.length));
    const artworkReady = window.MQWordLesson.start({
      part:wordLessonParts[modeId],
      profileId:profileStore.getActiveProfileId(),
      today:japanDateKey(),
      sample,
      onJump:$("app-version").classList.contains("is-preview") ? (target) => startWordLessonMode(modeId, target, !qa) : null,
      show:(screenId) => {
        showScreen(screenId);
        schedulePlayStageSize(screenId);
      },
      onComplete:() => {
        if (qa) { renderModeSelectMission(); showFixedScreenWhenReady("start-screen"); return; }
        completeDailyMissionRound(modeId);
        openPhonicsRewardSelection();
      },
      onQuitRequest:() => openLessonQuitConfirmation(window.MQWordLesson),
      onQuit:() => {
        cancelDailyMissionAttempt();
        renderModeSelectMission();
        showFixedScreenWhenReady(qa ? "start-screen" : "mode-select-screen");
      }
    });
    void preloadDecodedImage(backgroundPath)
      .then(() => Promise.all(["word-lesson-background", "dolch-test-background"].map((id) => decodeImageElement($(id), backgroundPath))))
      .then(async () => {
        await artworkReady;
        if (requestId === visualRequestId) window.MQWordLesson.begin();
      })
      .catch((error) => {
        console.warn("Word lesson background failed", error);
        if (requestId === visualRequestId) window.MQWordLesson.quit();
      });
  }
  // 最後の画面で応援する絵。獲得済みの乗り物とバディから選ぶ。読むだけで、記録は変えない。
  // 1台もないときは、起動画面と同じ3台から選ぶ。
  function englishTalkFriends() {
    const owned = vehicles.map((_, index) => index).filter((index) => vehicleProgress(index).discovered);
    if (!owned.length) return [0, 1, 2].map(vehicleArtworkPath);
    return [...owned.map(vehicleArtworkPath), ...owned.filter((index) => vehicleProgress(index).hatched).map((index) => window.BuddyHatch.get(index).src)];
  }
  // えいごで おはなし（MQ-22）：問いかけ・まね・おはなしは english-talk.js が続けて進める。
  function startEnglishTalkMode() {
    const modeId = "english-talk-part1";
    if (!isModeAvailableForMission(modeId)) { renderModeSelectMission(); return; }
    if (!acceptQuestStart(modeId)) return;
    beginDailyMissionAttempt(modeId);
    const requestId = ++visualRequestId;
    const backgroundPath = playBackgroundPath(Math.floor(Math.random() * vehicles.length));
    const artworkReady = window.MQEnglishTalk.start({
      friends:englishTalkFriends(),
      show:(screenId) => {
        showScreen(screenId);
        schedulePlayStageSize(screenId);
      },
      onComplete:() => {
        completeDailyMissionRound(modeId);
        openPhonicsRewardSelection();
      },
      onQuitRequest:() => openLessonQuitConfirmation(window.MQEnglishTalk),
      onQuit:() => {
        cancelDailyMissionAttempt();
        renderModeSelectMission();
        showFixedScreenWhenReady("mode-select-screen");
      }
    });
    void preloadDecodedImage(backgroundPath)
      .then(() => decodeImageElement($("english-talk-background"), backgroundPath))
      .then(async () => {
        await artworkReady;
        if (requestId === visualRequestId) window.MQEnglishTalk.begin();
      })
      .catch((error) => {
        console.warn("English talk background failed", error);
        if (requestId === visualRequestId) window.MQEnglishTalk.quit();
      });
  }
  function completePhonicsYoutubeAndLeave() {
    if (phonicsYoutube.activeModeId) completeDailyMissionRound(phonicsYoutube.activeModeId);
    stopAndDestroyPhonicsYoutube();
    phonicsYoutube.activeModeId = null;
    openPhonicsRewardSelection();
  }
  function pausePhonicsYoutubeForLifecycle() {
    if (!phonicsYoutubeActive() || !phonicsYoutube.player) return;
    cancelPhonicsYoutubePrompt();
    stopPhonicsYoutubePolling();
    if (phonicsYoutube.player.getPlayerState?.() === youtubePlayerState("PLAYING")) {
      phonicsYoutube.player.pauseVideo();
      setPhonicsYoutubeStatus("一時停止中です。戻ったらプレーヤーの再生ボタンで続けられます。");
    }
  }
  function stageScaleFor(width, height) {
    return Math.min(width / stageCanvasWidth, height / stageCanvasHeight);
  }
  function sizeStages({ width, height, includePlay = false, includeCollection = false }) {
    const scale = stageScaleFor(width, height);
    if (includePlay) {
      $("mode-select-screen").style.setProperty("--mode-dialog-scale", String(scale));
      document.querySelector(".start-layer")?.style.setProperty("--stage-scale", String(scale));
      document.querySelector(".mode-select-stage")?.style.setProperty("--stage-scale", String(scale));
      document.querySelector(".collection-detail-stage")?.style.setProperty("--stage-scale", String(scale));
      document.querySelector(".collection-detail-stage")?.style.setProperty("--stage-scale-inverse", String(scale > 0 ? 1 / scale : 1));
      $("play-stage").style.setProperty("--stage-scale", String(scale));
      $("phonics-intro-stage")?.style.setProperty("--stage-scale", String(scale));
      document.querySelectorAll(".phonics-words-stage").forEach((stage) => stage.style.setProperty("--stage-scale", String(scale)));
      document.querySelector(".dt-stage")?.style.setProperty("--stage-scale", String(scale));
      $("phonics-youtube-stage")?.style.setProperty("--stage-scale", String(scale));
    }
    if (includeCollection) {
      // Navigation sits beside, not inside, the scaled canvas. Give both
      // collection screens the same validated scale as the main stage.
      document.querySelectorAll(".collection-screen, .collection-detail-screen").forEach(screen => {
        screen.style.setProperty("--collection-nav-scale", String(scale));
      });
      const stage = $("collection-stage");
      stage.style.setProperty("--stage-scale", String(scale));
      // Temporary aliases keep an older cached stylesheet at the same scale.
      stage.style.setProperty("--collection-scale", String(scale));
      // The collection timer intentionally keeps its existing on-screen size.
      const inverse = String(scale > 0 ? 1 / scale : 1);
      stage.style.setProperty("--stage-scale-inverse", inverse);
      stage.style.setProperty("--collection-scale-inverse", inverse);
    }
    return scale;
  }
  // All game canvases use one validated viewport and one resize scheduler.
  // Keep these wrappers for existing collection callers; never bypass the
  // Safari visualViewport zoom guard when sizing the garage.
  function sizeCollectionStage() {
    return sizePlayStage();
  }
  function scheduleCollectionStageSize() {
    schedulePlayStageSize("collection");
  }
  function setNeutralBackground() {
    $("app").style.setProperty("--background-image", "none");
    $("app").classList.add("fixed-background");
    $("play-background").hidden = true;
    $("play-background-next").hidden = true;
  }
  const imagePreloads = new Map();
  const imagePreloadPriorities = new Map();
  const decodeQueues = { high: [], low: [] };
  const queuedDecodeTasks = new Map();
  let activeDecodes = 0;
  const maxConcurrentDecodes = 2;
  let visualRequestId = 0;
  const visualDiagnosticsEnabled = new URLSearchParams(window.location.search).get("visual-diagnostics") === "1";
  const visualDiagnosticsStorageKey = "mq-001:visual-diagnostics-v1";
  let visualDiagnostics = [];
  let visualDiagnosticSequence = 0;
  function visualPathKind(path) {
    if (!path) return "unknown";
    if (path.includes("/backgrounds/play/")) return "play background";
    if (path.includes("/collection/01_vehicle/")) return "01_vehicle";
    if (path.includes("/collection/02_robot/")) return "02_robot";
    if (path.includes("/collection/03_super_robot/")) return "03_super_robot";
    if (path.includes("/collection/04_super_robot_equipped/")) return "04_super_robot_equipped";
    if (path.includes("/speech_bubble/")) return "speech bubble";
    if (path.includes("mode_select_background")) return "mode select background";
    return "other";
  }
  function visualQueueSnapshot() {
    return { highQueue: decodeQueues.high.length, lowQueue: decodeQueues.low.length, activeDecodes, maxConcurrentDecodes };
  }
  function recordVisualDiagnostic(event, detail = {}) {
    if (!visualDiagnosticsEnabled) return;
    const entry = { sequence: ++visualDiagnosticSequence, ts: new Date().toISOString(), elapsedMs: Math.round(performance.now()), event, ...detail, queue: visualQueueSnapshot() };
    visualDiagnostics.push(entry);
    if (visualDiagnostics.length > 800) visualDiagnostics = visualDiagnostics.slice(-800);
    try { localStorage.setItem(visualDiagnosticsStorageKey, JSON.stringify(visualDiagnostics)); } catch (_) {}
  }
  function recordVisualError(event, error, detail = {}) {
    recordVisualDiagnostic(event, { ...detail, errorName: error?.name || "Error", errorMessage: error?.message || String(error) });
  }
  function visualVehicleSnapshot(vehicleIndex = state.currentVehicleIndex) {
    const vehicle = vehicles[vehicleIndex];
    return {
      vehicleIndex,
      vehicleStem: vehicle?.stem || null,
      vehicleNameJa: vehicle?.nameJa || null,
      currentStage: state.currentStage,
      savedProgressStage: Number.isInteger(vehicleIndex) ? currentStageForVehicle(vehicleIndex) : null,
      preparedInitialVehicleIndex: state.preparedInitialVehicleIndex,
      previewQaInitialVehicleIndex: state.previewQaInitialVehicleIndex
    };
  }
  function setupVisualDiagnostics() {
    if (!visualDiagnosticsEnabled) return;
    try {
      const stored = JSON.parse(localStorage.getItem(visualDiagnosticsStorageKey) || "[]");
      if (Array.isArray(stored)) visualDiagnostics = stored.slice(-800);
    } catch (_) {}
    visualDiagnosticSequence = visualDiagnostics.reduce((max, entry) => Math.max(max, Number(entry.sequence) || 0), 0);
    const style = document.createElement("style");
    style.textContent = ".visual-diagnostics-button{position:fixed;right:8px;top:8px;z-index:2147483647;padding:6px 8px;border:1px solid #fff;border-radius:6px;background:#152238;color:#fff;font:700 12px sans-serif}.visual-diagnostics-panel{position:fixed;inset:44px 8px 8px;z-index:2147483647;display:flex;flex-direction:column;padding:8px;border:1px solid #fff;border-radius:8px;background:rgba(8,16,28,.97);color:#fff;font:12px/1.35 ui-monospace,monospace}.visual-diagnostics-panel[hidden]{display:none}.visual-diagnostics-actions{display:flex;gap:6px;margin-bottom:6px}.visual-diagnostics-actions button{font:inherit}.visual-diagnostics-output{flex:1;min-height:0;margin:0;overflow:auto;white-space:pre-wrap;word-break:break-word}";
    document.head.appendChild(style);
    const button = document.createElement("button");
    button.type = "button"; button.className = "visual-diagnostics-button"; button.textContent = "VISUAL LOG";
    const panel = document.createElement("section");
    panel.className = "visual-diagnostics-panel"; panel.hidden = true;
    const actions = document.createElement("div"); actions.className = "visual-diagnostics-actions";
    const latest = document.createElement("button"); latest.type = "button"; latest.textContent = "Latest Log";
    const all = document.createElement("button"); all.type = "button"; all.textContent = "Full Log";
    const copy = document.createElement("button"); copy.type = "button"; copy.textContent = "Copy Log";
    const clear = document.createElement("button"); clear.type = "button"; clear.textContent = "Clear Log";
    const close = document.createElement("button"); close.type = "button"; close.textContent = "Close";
    const output = document.createElement("pre"); output.className = "visual-diagnostics-output";
    let showingAll = false;
    const render = () => { output.textContent = JSON.stringify(showingAll ? visualDiagnostics : visualDiagnostics.slice(-160), null, 2); };
    latest.addEventListener("click", () => { showingAll = false; render(); });
    all.addEventListener("click", () => { showingAll = true; render(); });
    copy.addEventListener("click", async () => { const text = JSON.stringify(visualDiagnostics, null, 2); try { await navigator.clipboard.writeText(text); copy.textContent = "Copied"; window.setTimeout(() => { copy.textContent = "Copy Log"; }, 1200); } catch (_) { window.prompt("VISUAL LOG", text); } });
    clear.addEventListener("click", () => { visualDiagnostics = []; try { localStorage.removeItem(visualDiagnosticsStorageKey); } catch (_) {} render(); recordVisualDiagnostic("log-cleared"); render(); });
    close.addEventListener("click", () => { panel.hidden = true; });
    button.addEventListener("click", () => { panel.hidden = false; render(); });
    actions.append(latest, all, copy, clear, close); panel.append(actions, output); document.body.append(button, panel);
    recordVisualDiagnostic("diagnostics-enabled", { href: window.location.href, ...visualVehicleSnapshot() });
  }
  function imageCacheKey(path) { return new URL(path, document.baseURI).href; }
  function hasPreloadedImage(path) { return imagePreloads.has(imageCacheKey(path)); }
  function runDecodeQueue() {
    while (activeDecodes < maxConcurrentDecodes) {
      const task = decodeQueues.high.shift() || decodeQueues.low.shift();
      if (!task) return;
      task.started = true;
      activeDecodes += 1;
      task.decodeStartedAt = performance.now();
      recordVisualDiagnostic("decode-start", { path: task.path, kind: visualPathKind(task.path), priority: task.priority, taskStartedAtMs: Math.round(task.decodeStartedAt) });
      Promise.resolve().then(() => task.image.decode ? task.image.decode() : undefined)
        .then((image) => {
          recordVisualDiagnostic("decode-success", { path: task.path, kind: visualPathKind(task.path), priority: task.priority, durationMs: Math.round(performance.now() - task.decodeStartedAt) });
          task.resolve(image);
        }, (error) => {
          recordVisualError("decode-error", error, { path: task.path, kind: visualPathKind(task.path), priority: task.priority, durationMs: Math.round(performance.now() - task.decodeStartedAt) });
          task.reject(error);
        })
        .finally(() => { activeDecodes -= 1; recordVisualDiagnostic("decode-finish", { path: task.path, kind: visualPathKind(task.path), priority: task.priority, taskEndedAtMs: Math.round(performance.now()) }); runDecodeQueue(); });
    }
  }
  function promoteQueuedDecode(path) {
    const task = queuedDecodeTasks.get(path);
    if (!task || task.started || task.priority === "high") return;
    const index = decodeQueues.low.indexOf(task);
    if (index >= 0) decodeQueues.low.splice(index, 1);
    task.priority = "high";
    decodeQueues.high.push(task);
    recordVisualDiagnostic("decode-promoted", { path, kind: visualPathKind(path), priority: "high" });
  }
  function queueImageDecode(path, image) {
    return new Promise((resolve, reject) => {
      const priority = imagePreloadPriorities.get(path) || "high";
      const task = { path, image, resolve, reject, priority };
      queuedDecodeTasks.set(path, task);
      (priority === "low" ? decodeQueues.low : decodeQueues.high).push(task);
      recordVisualDiagnostic("decode-queue-enter", { path, kind: visualPathKind(path), priority });
      runDecodeQueue();
    });
  }
  function preloadImage(path, priority = "high") {
    const key = imageCacheKey(path);
    const requestedAt = performance.now();
    recordVisualDiagnostic("preload-request", { path, key, kind: visualPathKind(path), priority });
    if (imagePreloads.has(key)) {
      if (priority === "high") { imagePreloadPriorities.set(key, "high"); promoteQueuedDecode(key); }
      recordVisualDiagnostic("preload-cache-hit", { path, key, kind: visualPathKind(path), priority });
      return imagePreloads.get(key);
    }
    imagePreloadPriorities.set(key, priority);
    const promise = new Promise((resolve, reject) => {
      const image = new Image();
      image.decoding = "async";
      image.onload = () => {
        recordVisualDiagnostic("load-success", { path, key, kind: visualPathKind(path), durationMs: Math.round(performance.now() - requestedAt) });
        queueImageDecode(key, image).then(resolve, reject);
      };
      image.onerror = () => { const error = new Error(`Image failed to load: ${path}`); recordVisualError("load-error", error, { path, key, kind: visualPathKind(path), durationMs: Math.round(performance.now() - requestedAt) }); reject(error); };
      recordVisualDiagnostic("image-src-set", { path, key, kind: visualPathKind(path) });
      recordVisualDiagnostic("load-start", { path, key, kind: visualPathKind(path) });
      image.src = path;
    });
    imagePreloads.set(key, promise);
    promise.then(() => { recordVisualDiagnostic("preload-complete", { path, key, kind: visualPathKind(path), durationMs: Math.round(performance.now() - requestedAt) }); queuedDecodeTasks.delete(key); }, (error) => { recordVisualError("preload-error", error, { path, key, kind: visualPathKind(path), durationMs: Math.round(performance.now() - requestedAt) }); imagePreloads.delete(key); imagePreloadPriorities.delete(key); queuedDecodeTasks.delete(key); });
    return promise;
  }
  function withTimeout(promise, timeoutMs, label) {
    return new Promise((resolve, reject) => {
      const timeoutId = window.setTimeout(() => { const error = new Error(`${label} timed out`); recordVisualError("timeout", error, { label, timeoutMs }); reject(error); }, timeoutMs);
      promise.then(
        (value) => { window.clearTimeout(timeoutId); resolve(value); },
        (error) => { window.clearTimeout(timeoutId); reject(error); }
      );
    });
  }
  function rewardVisualPaths(stage, vehicleIndex, kind = "evolution") {
    const vehicle = vehicles[vehicleIndex];
    if (!vehicle || stage < 1 || stage > 4) return null;
    const stem = vehicle.stem;
    return {
      backplatePath: `./assets/ui/reward_popup/${kind === "friendship" ? "reward_stage01_nakayoshi.webp" : rewardBackplates[stage]}`,
      artworkPath: stage === 1 ? vehicleArtworkPath(vehicleIndex) : `./${rewardArtwork[stage]}/${stem}_${rewardArtworkSuffix[stage]}.webp`
    };
  }
  function preloadDecodedImage(path, priority = "high") {
    return withTimeout(preloadImage(path, priority), imagePreparationTimeoutMs, `Image preparation: ${path}`);
  }
  function preloadRewardVisuals(stage, vehicleIndex, kind = "evolution") {
    const paths = rewardVisualPaths(stage, vehicleIndex, kind);
    if (!paths) return Promise.reject(new Error(`Unsupported reward stage: ${stage}`));
    return Promise.all([paths.backplatePath, paths.artworkPath].map(preloadDecodedImage)).then(() => paths);
  }
  function preloadPotentialReward(question) {
    // Stage evolution now depends on accumulated energy, so it cannot be
    // predicted from a question alone. Reward assets are prepared only when a
    // threshold is actually reached.
    void question;
  }
  function decodeImageElement(element, path) {
    const decodeStartedAt = performance.now();
    recordVisualDiagnostic("element-decode-start", { path, kind: visualPathKind(path), elementId: element.id });
    element.loading = "eager"; // decode() never settles for a lazy image on a hidden screen.
    element.src = path;
    let ready;
    if (typeof element.decode === "function") ready = element.decode();
    else if (element.complete) ready = element.naturalWidth > 0 ? Promise.resolve() : Promise.reject(new Error(`Image failed to load: ${path}`));
    else ready = new Promise((resolve, reject) => {
      element.addEventListener("load", resolve, { once: true });
      element.addEventListener("error", () => reject(new Error(`Image failed to load: ${path}`)), { once: true });
    });
    return withTimeout(ready.then(() => {
      if (!element.naturalWidth) throw new Error(`Image is not drawable: ${path}`);
      recordVisualDiagnostic("element-decode-success", { path, kind: visualPathKind(path), elementId: element.id, durationMs: Math.round(performance.now() - decodeStartedAt) });
    }).catch((error) => { recordVisualError("element-decode-error", error, { path, kind: visualPathKind(path), elementId: element.id, durationMs: Math.round(performance.now() - decodeStartedAt) }); throw error; }), imagePreparationTimeoutMs, `Image element decode: ${path}`);
  }
  function playBackgroundPath(vehicleIndex) {
    const stem = vehicles[vehicleIndex].stem;
    return `./assets/backgrounds/play/${stem}_background.webp`;
  }
  function vehicleArtworkPath(vehicleIndex) {
    const stem = vehicles[vehicleIndex].stem;
    return `./assets/collection/01_vehicle/${stem}_vehicle.webp`;
  }
  function robotArtworkPath(vehicleIndex) {
    const stem = vehicles[vehicleIndex].stem;
    return `./assets/collection/02_robot/${stem}_robot.webp`;
  }
  function superRobotArtworkPath(vehicleIndex) {
    const stem = vehicles[vehicleIndex].stem;
    return `./assets/collection/03_super_robot/${stem}_super_robot.webp`;
  }
  function equippedSuperRobotArtworkPath(vehicleIndex) {
    const stem = vehicles[vehicleIndex].stem;
    return `./assets/collection/04_super_robot_equipped/${stem}_super_robot_equipped.webp`;
  }
  function equipmentArtworkPath(vehicleIndex) {
    const stem = vehicles[vehicleIndex].stem;
    return `./assets/collection/05_equipment/${stem}_equipment.webp`;
  }
  function vehicleLogoTitlePath(vehicleIndex) {
    const stem = vehicles[vehicleIndex].stem;
    return `./assets/collection/07_vehicle_logo_title/${stem}_vehicle_logo_title.webp`;
  }
  function eggArtworkPath(index) {
    return `./assets/collection/10_egg/egg_${vehicles[index].eggColor}.webp`;
  }
  function updateEgg(parent, className, index, visible, showAfterFusion = false) {
    const existing = parent.querySelector("." + className);
    if (!visible || (isFused(vehicleProgress(index)) && !showAfterFusion)) { existing?.remove(); return; }
    const egg = existing || document.createElement("img");
    // Progress refresh runs on impact. Preserve the active absorption animation.
    if (!existing) {
      egg.className = className;
      egg.alt = "";
    }
    egg.classList.toggle("is-buddy", Boolean(vehicleProgress(index).hatched));
    const path = vehicleProgress(index).hatched ? window.BuddyHatch.get(index).src : eggArtworkPath(index);
    if (egg.getAttribute("src") !== path) egg.src = path;
    if (!existing) parent.append(egg);
  }
  function masterMedalArtworkPath(vehicleIndex) {
    const stem = vehicles[vehicleIndex].stem;
    return `./assets/collection/06_medal/${stem}_master_medal.webp`;
  }
  function answerArtworkPath(vehicleIndex, stage) {
    if (stage === 5 && isFused(vehicleProgress(vehicleIndex))) return beastPath(vehicleIndex);
    if (stage < 2) return null;
    if (stage === 2) return vehicleArtworkPath(vehicleIndex).replace(/^\.\//, "");
    const stem = vehicles[vehicleIndex].stem;
    return `${answerArtFolders[stage]}/${stem}_${answerArtSuffixes[stage]}.webp`;
  }
  function superRobotSeriesForStage(stage) {
    if (stage === 4) return "superRobot";
    if (stage === 5) return "superRobotEquipped";
    return null;
  }
  function isEquippedSuperRobotArtwork(path) {
    return Boolean(path && path.includes("/collection/04_super_robot_equipped/"));
  }
  function preloadVehicleVisuals(vehicleIndex, stage) {
    const bubblePath = stage >= 2 ? `./assets/ui/speech_bubble/${answerBubbleFiles[stage]}` : null;
    const paths = [playBackgroundPath(vehicleIndex), answerArtworkPath(vehicleIndex, stage), bubblePath].filter(Boolean);
    paths.forEach((path) => preloadDecodedImage(path).catch(() => {}));
  }
  function preloadStage5RewardVisuals(vehicleIndex) {
    return Promise.all([
      playBackgroundPath(vehicleIndex),
      vehicleLogoTitlePath(vehicleIndex),
      vehicleArtworkPath(vehicleIndex),
      robotArtworkPath(vehicleIndex),
      equippedSuperRobotArtworkPath(vehicleIndex),
      masterMedalArtworkPath(vehicleIndex),
      "./assets/ui/collection_detail/master_medal_hologram_pedestal.webp",
      "./assets/ui/reward_popup/reward_stage05_master-medal-get-overlay.webp"
    ].map(preloadDecodedImage));
  }
  // Reuse the collection vehicle-detail DOM, positions, and drawing order for
  // Stage 5. The only extra visual is the existing GET overlay above it.
  function buildStage5CollectionComposition(vehicleIndex) {
    const scene = $("detail-picture").cloneNode(true);
    scene.removeAttribute("id");
    scene.classList.add("reward-complete-detail");
    scene.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
    scene.querySelectorAll("button").forEach((node) => node.remove());
    scene.querySelectorAll("img").forEach((image) => { image.loading = "eager"; }); // Decoded before it is attached.
    scene.querySelector(".detail-background").src = playBackgroundPath(vehicleIndex);
    const logo = scene.querySelector(".detail-vehicle-logo");
    logo.hidden = false;
    logo.style.visibility = "";
    logo.src = vehicleLogoTitlePath(vehicleIndex);
    const medal = scene.querySelector(".detail-master-medal-display");
    medal.hidden = false;
    medal.style.visibility = "";
    medal.querySelector(".detail-master-medal-art").src = masterMedalArtworkPath(vehicleIndex);
    // Reuse the existing reward-dimmer component inside the copied collection
    // scene: background, logo and evolution forms are behind it, medal above it.
    scene.appendChild($("reward-screen").querySelector(".reward-dimmer").cloneNode(false));
    const layout = scene.querySelector(".detail-evolution-layout");
    layout.hidden = false;
    layout.style.visibility = "";
    layout.className = "detail-evolution-layout is-three-up has-equipped-super-robot";
    layout.querySelector(".detail-slot-super").hidden = false;
    layout.querySelector(".detail-chevron-two").hidden = false;
    scene.querySelector(".detail-vehicle-art, .detail-slot-vehicle img").src = vehicleArtworkPath(vehicleIndex);
    scene.querySelector(".detail-slot-robot img").src = robotArtworkPath(vehicleIndex);
    const superArt = scene.querySelector(".detail-slot-super img");
    superArt.src = equippedSuperRobotArtworkPath(vehicleIndex);
    superArt.className = "detail-character is-equipped-super-robot";
    const shared = superRobotDisplaySettings.collectionDetail.superRobotEquipped;
    superArt.dataset.displaySeries = "superRobotEquipped";
    superArt.style.setProperty("--detail-super-scale", String(shared.scale));
    superArt.style.setProperty("--detail-super-x", equippedSuperRobotDetailX(vehicleIndex));
    superArt.style.setProperty("--detail-super-y", shared.y);
    return scene;
  }
  // MQ-1: one at a time, so the picture a child is waiting for is never queued behind a
  // batch. A hit only saves a wait: preloadVehicleVisuals and preloadQuestionVisuals still
  // load whatever this has not reached. The limit keeps traffic flat as vehicles are added.
  async function readAheadQuestionBackgrounds() {
    const paths = shuffle(vehicles.filter((vehicle) => vehicle.rarity === "normal"))
      .map((vehicle) => playBackgroundPath(vehicle.index))
      .filter((path) => !hasPreloadedImage(path))
      .slice(0, backgroundReadAheadLimit);
    for (const path of paths) await preloadImage(path, "low").catch(() => {});
  }
  function preloadRemainingVehicleArtwork() {
    vehicles.forEach((vehicle) => {
      const path = vehicleArtworkPath(vehicle.index);
      if (!hasPreloadedImage(path)) preloadDecodedImage(path, "low").catch(() => {});
    });
  }
  function preloadCollectionVehicleArtwork() {
    const categoryBackgrounds = Object.keys(collectionCategoryBackgroundPaths).flatMap(collectionCategoryBackgroundsInUse);
    categoryBackgrounds.forEach((path) => preloadDecodedImage(path, "low").catch(() => null));
    const artwork = vehicles.flatMap((vehicle) => {
      const progress = vehicleProgress(vehicle.index);
      const formStage = progress.masterMedal ? 5 : Math.max(2, Math.min(5, progress.stage));
      const paths = [vehicleArtworkPath(vehicle.index)];
      if (progress.discovered && progress.stage >= 3) paths.push(robotArtworkPath(vehicle.index));
      if (progress.discovered) paths.push(answerArtworkPath(vehicle.index, formStage));
      if (progress.masterMedal) paths.push(
        resultArtworkPath(vehicle.index, formStage, true),
        masterMedalArtworkPath(vehicle.index),
        "./assets/ui/collection_detail/master_medal_hologram_pedestal.webp"
      );
      return paths.filter(Boolean);
    });
    return Promise.all(artwork.map((path) => preloadDecodedImage(path).catch(() => null)));
  }
  // Some browsers never settle document.fonts.ready while a picture of the page is stalled, so
  // the wait ends with one shared limit, counted from the first call (right after startup).
  let modeSelectFontsTimedOut = null;
  function loadModeSelectFonts() {
    if (!document.fonts) return Promise.resolve();
    modeSelectFontsTimedOut ??= new Promise((resolve) => window.setTimeout(resolve, imagePreparationTimeoutMs));
    const loaded = (async () => {
      await window.__modeFontStylesReady;
      const sample = $("mode-select-screen").textContent;
      await Promise.allSettled([400,700,800,900].map(weight => document.fonts.load(`${weight} 16px "Noto Sans JP"`, sample)));
      await document.fonts.ready;
    })();
    return Promise.race([loaded, modeSelectFontsTimedOut]);
  }
  function showFixedScreenWhenReady(screenId, extraPaths = [], onShown = null) {
    const requestId = ++visualRequestId;
    const runId = state.runId;
    const fixedBackgroundPath = screenId === "start-screen" ? startKeyVisualPath : screenId === "mode-select-screen" ? modeSelectPath : screenId === "result-screen" ? topBackgroundPath : null;
    const paths = fixedBackgroundPath ? [fixedBackgroundPath, ...extraPaths] : extraPaths;
    const transitionStartedAt = performance.now();
    recordVisualDiagnostic("fixed-screen-prepare-start", { screenId, paths, requestId });
    return Promise.all(paths.map(preloadDecodedImage)).then(async () => {
      if (requestId !== visualRequestId || runId !== state.runId) return false;
      if (screenId === "start-screen") {
        updateTopCollectionButton();
        await Promise.all([
          decodeImageElement($("start-title"), startKeyVisualPath),
          decodeImageElement($("top-start-button-image"), topStartButtonPath),
          decodeImageElement($("top-collection-button-image"), topCollectionAlreadyUsedToday() ? topCollectionUsedButtonPath : topCollectionButtonPath)
        ]);
      }
      if (screenId === "mode-select-screen") {
        await decodeImageElement($("mode-select-image"), modeSelectPath);
        await loadModeSelectFonts();
      }
      if (screenId === "result-screen") await decodeImageElement($("result-background"), topBackgroundPath);
      if (requestId !== visualRequestId || runId !== state.runId) return false;
      setNeutralBackground();
      if (screenId === "start-screen") updateTopCollectionButton();
      showScreen(screenId);
      recordVisualDiagnostic("fixed-screen-visible", { screenId, requestId, durationMs: Math.round(performance.now() - transitionStartedAt) });
      if (onShown) onShown();
      return true;
    }).catch((error) => {
      recordVisualError("fixed-screen-error", error, { screenId, requestId, durationMs: Math.round(performance.now() - transitionStartedAt) });
      console.error(`Fixed screen failed to load: ${screenId}`, error);
      if (requestId !== visualRequestId || runId !== state.runId) return false;
      setNeutralBackground();
      if (screenId === "start-screen") updateTopCollectionButton();
      showScreen(screenId);
      recordVisualDiagnostic("fixed-screen-visible-after-error", { screenId, requestId, durationMs: Math.round(performance.now() - transitionStartedAt) });
      if (onShown) onShown();
      return true;
    });
  }
  function resetResultScrollPosition() {
    const resultScreen = $("result-screen");
    const reset = () => {
      resultScreen.scrollTop = 0;
      if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
      window.scrollTo(0, 0);
    };
    reset();
    window.requestAnimationFrame(reset);
  }
  function shuffle(items) {
    const shuffled = [...items];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    return shuffled;
  }
  // MQ-1: the startup screen loads only what the next screen shows. Everything else
  // waits here until it has closed, in the order a child is likely to need it.
  function startupScreenActive() { return $("startup-loader")?.hidden === false; }
  function whenStartupFinished(callback) {
    if (startupScreenActive()) window.addEventListener("mique-startup-finished", callback, { once:true });
    else callback();
  }
  // Pictures of hidden screens are marked loading="lazy" in index.html. Load them one by
  // one before their screen opens, so they do not pop in.
  async function loadDeferredScreenImages() {
    for (const image of document.querySelectorAll('img[loading="lazy"][src]')) {
      image.loading = "eager";
      await image.decode().catch(() => {});
    }
  }
  // The music file is large. On a slow connection it must not delay the quest list for a
  // child who taps はじめる at once, so it starts after what the first quest needs.
  let backgroundMusicMayLoad = false;
  async function preloadAfterStartup() {
    const firstQuest = Promise.all([...[modeSelectPath, discoveryBubblePath].map((path) => preloadImage(path).catch(() => {})), loadModeSelectFonts()]);
    await withTimeout(firstQuest, imagePreparationTimeoutMs, "First quest preparation").catch(() => {});
    backgroundMusicMayLoad = true;
    syncBackgroundMusicForActiveScreen();
    preloadStartSound();
    await loadDeferredScreenImages();
    const paths = [topBackgroundPath, topCollectionButtonPath, topCollectionUsedButtonPath, "./assets/ui/reward_popup/reward_stage01_nakayoshi.webp",
      ...rewardBackplates.slice(1).map((file) => `./assets/ui/reward_popup/${file}`)];
    for (const path of paths) await preloadImage(path, "low").catch(() => {});
    await readAheadQuestionBackgrounds();
  }
  let lastStableAppScale = null;
  let lastStableLandscapeViewport = null;
  let scaleUpdateRequest = 0;
  const viewportDiagnosticsPreferenceKey = "mq-001:viewport-diagnostics-enabled-v1";
  const viewportDiagnosticsStorageKey = "mq-001:viewport-diagnostics-v1";
  let viewportDiagnosticsEnabled = false;
  let viewportDiagnosticsButton = null;
  function loadViewportDiagnosticsEnabled() {
    try { return localStorage.getItem(viewportDiagnosticsPreferenceKey) === "1"; } catch (_) { return false; }
  }
  function saveViewportDiagnosticsEnabled(enabled) {
    try { localStorage.setItem(viewportDiagnosticsPreferenceKey, enabled ? "1" : "0"); } catch (_) {}
  }
  // B-line preview auto-deploy verification: no runtime behavior change.
  let viewportDiagnostics = [];
  function viewportSnapshot() {
    const visualViewport = window.visualViewport;
    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      clientWidth: document.documentElement.clientWidth,
      clientHeight: document.documentElement.clientHeight,
      visualViewportWidth: visualViewport?.width ?? null,
      visualViewportHeight: visualViewport?.height ?? null,
      visualViewportScale: visualViewport?.scale ?? null,
      visualViewportOffsetLeft: visualViewport?.offsetLeft ?? null,
      visualViewportOffsetTop: visualViewport?.offsetTop ?? null
    };
  }
  // MQ-001 captures geometry rather than learning/profile data. Every field is
  // safe to keep on-device and survives a standalone-PWA restart.
  function diagnosticViewportSnapshot() {
    const visualViewport = window.visualViewport;
    const app = $("app");
    const playStage = $("play-stage");
    const rect = (element) => {
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return { x: box.x, y: box.y, width: box.width, height: box.height };
    };
    const root = document.documentElement;
    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      clientWidth: root.clientWidth,
      clientHeight: root.clientHeight,
      screenWidth: window.screen.width,
      screenHeight: window.screen.height,
      // Read both orientation APIs and the CSS media query independently.
      // On older iPadOS they can disagree during standalone PWA rotation.
      screenOrientationType: window.screen.orientation?.type ?? null,
      screenOrientationAngle: Number.isFinite(window.screen.orientation?.angle) ? window.screen.orientation.angle : null,
      legacyWindowOrientation: typeof window.orientation === "number" ? window.orientation : null,
      mediaQueryLandscape: window.matchMedia?.("(orientation: landscape)").matches ?? null,
      displayModeStandalone: window.matchMedia?.("(display-mode: standalone)").matches ?? null,
      navigatorStandalone: typeof navigator.standalone === "boolean" ? navigator.standalone : null,
      devicePixelRatio: window.devicePixelRatio,
      visualViewportWidth: visualViewport?.width ?? null,
      visualViewportHeight: visualViewport?.height ?? null,
      visualViewportScale: visualViewport?.scale ?? null,
      visualViewportOffsetLeft: visualViewport?.offsetLeft ?? null,
      visualViewportOffsetTop: visualViewport?.offsetTop ?? null,
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      visibilityState: document.visibilityState,
      appRect: rect(app),
      stageRect: rect(playStage),
      appTransform: app ? getComputedStyle(app).transform : null,
      stageTransform: playStage ? getComputedStyle(playStage).transform : null,
      stageScale: playStage?.style.getPropertyValue("--stage-scale").trim() || null
    };
  }
  // MQ-001: keep a small normal tail, plus recent SS and mismatch windows.
  // Previous 180-entry logs are migrated on read; never grow without limit.
  const viewportNormalLogLimit = 60;
  const viewportTotalLogLimit = 150;
  const viewportSsWindowBeforeMs = 30000;
  const viewportSsWindowAfterMs = 10000;
  let viewportSsButton = null;
  let viewportLastSsAt = 0;
  function isViewportAnomaly(entry) {
    return /^(orientation-viewport-mismatch|orientation-recovery-|orientation-layout-)/.test(entry.event)
      || (entry.snapshot?.innerHeight > entry.snapshot?.innerWidth
        && /landscape/.test(entry.snapshot?.screenOrientationType || ""));
  }
  function compactViewportDiagnostics() {
    const entries = viewportDiagnostics.filter((entry) => entry && Number.isFinite(Date.parse(entry.ts)));
    const markerEvents = entries.filter((entry) => entry.event === "screenshot-marker").slice(-3);
    const anomalyEvents = entries.filter(isViewportAnomaly).filter((entry) =>
      /^(orientation-viewport-mismatch|orientation-recovery-start)$/.test(entry.event)).slice(-2);
    const windows = [...markerEvents, ...anomalyEvents].map((entry) => Date.parse(entry.ts));
    const selected = new Set(entries.slice(-viewportNormalLogLimit));
    for (const entry of entries) {
      const time = Date.parse(entry.ts);
      if (windows.some((anchor) => time >= anchor - viewportSsWindowBeforeMs
        && time <= anchor + viewportSsWindowAfterMs)) selected.add(entry);
    }
    // Protect markers and event-order evidence first; trim other entries.
    const protectedEntries = entries.filter((entry) => selected.has(entry)
      && (entry.event === "screenshot-marker" || isViewportAnomaly(entry)));
    const tail = entries.filter((entry) => selected.has(entry) && !protectedEntries.includes(entry));
    const remaining = Math.max(0, viewportTotalLogLimit - protectedEntries.length);
    const keep = new Set([...protectedEntries.slice(-viewportTotalLogLimit), ...tail.slice(-remaining || tail.length)]);
    viewportDiagnostics = entries.filter((entry) => keep.has(entry)).slice(-viewportTotalLogLimit);
    viewportLastSsAt = Math.max(0, ...viewportDiagnostics.filter((entry) =>
      entry.event === "screenshot-marker").map((entry) => Date.parse(entry.ts)));
  }
  function recordViewportDiagnostic(event, detail = {}) {
    if (!viewportDiagnosticsEnabled) return;
    const entry = { ts: new Date().toISOString(), event, ...detail, snapshot: diagnosticViewportSnapshot() };
    viewportDiagnostics.push(entry);
    compactViewportDiagnostics();
    try { localStorage.setItem(viewportDiagnosticsStorageKey, JSON.stringify(viewportDiagnostics)); } catch (_) {}
  }
  function updateViewportDiagnosticsButton() {
    if (viewportDiagnosticsButton) viewportDiagnosticsButton.hidden = !viewportDiagnosticsEnabled;
    if (viewportSsButton) viewportSsButton.hidden = !viewportDiagnosticsEnabled;
  }
  function updateAdminViewportDiagnosticsToggle() {
    const toggle = $("admin-viewport-diagnostics-toggle");
    if (!toggle) return;
    toggle.setAttribute("aria-checked", String(viewportDiagnosticsEnabled));
    toggle.querySelector("span").textContent = viewportDiagnosticsEnabled ? "ON" : "OFF";
  }
  function toggleViewportDiagnostics() {
    viewportDiagnosticsEnabled = !viewportDiagnosticsEnabled;
    saveViewportDiagnosticsEnabled(viewportDiagnosticsEnabled);
    updateViewportDiagnosticsButton();
    updateAdminViewportDiagnosticsToggle();
    setAdminActionStatus(viewportDiagnosticsEnabled ? "画面拡大診断をONにしました。" : "画面拡大診断をOFFにしました。");
  }
  function setupViewportDiagnostics() {
    viewportDiagnosticsEnabled = loadViewportDiagnosticsEnabled();
    try {
      const stored = JSON.parse(localStorage.getItem(viewportDiagnosticsStorageKey) || "[]");
      if (Array.isArray(stored)) viewportDiagnostics = stored;
    } catch (_) {}
    compactViewportDiagnostics();
    const button = document.createElement("button");
    viewportDiagnosticsButton = button;
    button.type = "button";
    button.textContent = "LOG";
    Object.assign(button.style, {
      position: "fixed",
      left: "4px",
      top: "4px",
      width: "41.6px",
      height: "18px",
      boxSizing: "border-box",
      whiteSpace: "nowrap",
      zIndex: "2147483647",
      fontSize: "10px",
      lineHeight: "1",
      padding: "0 1px",
      opacity: "0.85"
    });
    button.addEventListener("click", async () => {
      if (button.disabled) return;
      button.disabled = true;
      try {
        // Copy directly within the user gesture (iPad Safari clipboard policy).
        // SS's following ten seconds are recorded asynchronously for later copies.
        const text = JSON.stringify(viewportDiagnostics);
        try {
          await navigator.clipboard.writeText(text);
          button.textContent = "COPIED";
          window.setTimeout(() => { button.textContent = "LOG"; }, 1400);
        } catch (_) {
          window.prompt("MQ-001 viewport log", text);
        }
      } finally {
        button.disabled = false;
      }
    });
    document.body.appendChild(button);
    const ssButton = document.createElement("button");
    viewportSsButton = ssButton;
    ssButton.type = "button";
    ssButton.textContent = "SS";
    ssButton.setAttribute("aria-label", "スクリーンショット撮影直後の時刻を記録");
    Object.assign(ssButton.style, {
      position: "fixed",
      left: "4px",
      top: "24px",
      width: "41.6px",
      height: "18px",
      boxSizing: "border-box",
      whiteSpace: "nowrap",
      zIndex: "2147483647",
      fontSize: "10px",
      lineHeight: "1",
      padding: "0 1px",
      opacity: "0.85"
    });
    ssButton.addEventListener("click", () => {
      recordViewportDiagnostic("screenshot-marker", { source: "manual-ss-button" });
      const markedAt = viewportLastSsAt;
      window.setTimeout(() => {
        if (viewportDiagnosticsEnabled && viewportLastSsAt === markedAt) {
          recordViewportDiagnostic("screenshot-window-end");
        }
      }, viewportSsWindowAfterMs);
      ssButton.textContent = "OK";
      window.setTimeout(() => { ssButton.textContent = "SS"; }, 900);
    });
    document.body.appendChild(ssButton);
    updateViewportDiagnosticsButton();
    if (viewportDiagnosticsEnabled) recordViewportDiagnostic("diagnostics-start");
    // Sample geometry every 5 seconds; a normal baseline is needed at most once
    // every five minutes. Event-triggered snapshots remain detailed.
    let lastGeometry = null;
    let lastBaselineAt = 0;
    window.setInterval(() => {
      if (!viewportDiagnosticsEnabled || document.hidden) return;
      const snapshot = diagnosticViewportSnapshot();
      const signature = JSON.stringify([
        snapshot.innerWidth, snapshot.innerHeight,
        snapshot.clientWidth, snapshot.clientHeight,
        snapshot.visualViewportWidth, snapshot.visualViewportHeight,
        snapshot.visualViewportScale, snapshot.visualViewportOffsetLeft,
        snapshot.visualViewportOffsetTop,
        snapshot.screenOrientationType, snapshot.screenOrientationAngle,
        snapshot.legacyWindowOrientation, snapshot.mediaQueryLandscape,
        snapshot.appRect, snapshot.stageRect,
        snapshot.stageScale, snapshot.scrollX, snapshot.scrollY
      ]);
      const now = Date.now();
      if (signature !== lastGeometry || now - lastBaselineAt >= 300000) {
        recordViewportDiagnostic(signature !== lastGeometry ? "geometry-change" : "geometry-baseline");
        lastGeometry = signature;
        lastBaselineAt = now;
      }
    }, 5000);
  }
  async function updateVersionLabelWithPreviewMetadata() {
    const versionLabel = $("app-version");
    versionLabel.textContent = `Version ${appVersion}`;
    versionLabel.classList.remove("is-preview");
    if (location.hostname.endsWith(".pages.dev")) try {
      const releaseResponse = await fetch("./release-meta.json", { cache: "no-store" });
      if (releaseResponse.ok) {
        const release = await releaseResponse.json();
        if (/^[a-f0-9]{40}$/.test(String(release.commit || "")) &&
            /^\d+\.\d+\.\d+$/.test(String(release.version || "")) &&
            ["production", "preview"].includes(release.environment)) {
          versionLabel.textContent = `Version ${release.version}${release.environment === "preview" ? "_P" : ""} | ${release.commit.slice(0, 7)}`;
          versionLabel.classList.toggle("is-preview", release.environment === "preview");
          return;
        }
      }
    } catch (_) {
      // Older static deployments do not provide release metadata.
    }
    try {
      const response = await fetch("./preview-meta.json", { cache: "no-store" });
      if (!response.ok) return;
      const metadata = await response.json();
      if (metadata?.environment !== "preview") return;
      const branch = String(metadata.branch || "branch").slice(0, 15);
      const commit = String(metadata.shortCommit || metadata.commit || "").slice(0, 7);
      versionLabel.textContent = `Version ${appVersion}_P_${branch}${commit ? `_${commit}` : ""}`;
      versionLabel.classList.add("is-preview");
    } catch (_) {
      // GitHub Pages / local builds do not generate preview metadata.
    }
  }
  const stableViewportMetaContent = "width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";
  const resetViewportMetaContent = "width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no";
  let viewportRecoveryInProgress = false;
  function recoverAbnormalPwaZoom(reason) {
    const visualViewport = window.visualViewport;
    const scale = visualViewport?.scale;
    if (viewportRecoveryInProgress || !Number.isFinite(scale) || Math.abs(scale - 1) <= 0.01) return false;
    const viewportMeta = document.querySelector('meta[name="viewport"]');
    if (!viewportMeta) return false;
    viewportRecoveryInProgress = true;
    recordViewportDiagnostic("viewport-recovery-start", { reason, detectedScale: scale });
    viewportMeta.setAttribute("content", resetViewportMetaContent);
    // Force WebKit to consume the temporary constraint before restoring
    // viewport-fit=cover. This targets the standalone-PWA resume zoom bug.
    void document.documentElement.offsetWidth;
    window.setTimeout(() => {
      viewportMeta.setAttribute("content", stableViewportMetaContent);
      window.scrollTo(0, 0);
      window.setTimeout(() => {
        viewportRecoveryInProgress = false;
          schedulePlayStageSize("viewport-recovery");
        scheduleCollectionStageSize();
      }, 120);
    }, 60);
    return true;
  }

  function isNormalViewport(snapshot) {
    const viewportScale = snapshot.visualViewportScale;
    if (Number.isFinite(viewportScale) && Math.abs(viewportScale - 1) > 0.01) return false;
    const widthTolerance = Math.max(2, snapshot.clientWidth * 0.02);
    const heightTolerance = Math.max(2, snapshot.clientHeight * 0.02);
    return Math.abs(snapshot.innerWidth - snapshot.clientWidth) <= widthTolerance
      && Math.abs(snapshot.innerHeight - snapshot.clientHeight) <= heightTolerance;
  }
  function viewportIsStable(first, second) {
    return Math.abs(first.innerWidth - second.innerWidth) <= 1
      && Math.abs(first.innerHeight - second.innerHeight) <= 1
      && Math.abs(first.clientWidth - second.clientWidth) <= 1
      && Math.abs(first.clientHeight - second.clientHeight) <= 1
      && (!Number.isFinite(first.visualViewportScale)
        || !Number.isFinite(second.visualViewportScale)
        || Math.abs(first.visualViewportScale - second.visualViewportScale) <= 0.005);
  }
  // Keep the last real landscape frame intact when standalone WebKit reports
  // 768x1004 while the independent orientation API still says landscape.
  // This prevents app CSS and the 1400x1050 stage from reflowing to portrait.
  // A true portrait rotation clears the lock. We never mutate saved progress.
  function syncLandscapeViewportLayout(snapshot = viewportSnapshot()) {
    const root = document.documentElement;
    const isContradiction = snapshot.innerHeight > snapshot.innerWidth
      && physicalLandscapeSignal()
      && (!Number.isFinite(snapshot.visualViewportScale)
        || Math.abs(snapshot.visualViewportScale - 1) <= 0.01);
    if (isContradiction && lastStableLandscapeViewport) {
      root.style.setProperty("--mq-locked-viewport-width", lastStableLandscapeViewport.width + "px");
      root.style.setProperty("--mq-locked-viewport-height", lastStableLandscapeViewport.height + "px");
      if (!root.classList.contains("mq-viewport-landscape-pinned")) {
        root.classList.add("mq-viewport-landscape-pinned");
        recordViewportDiagnostic("orientation-layout-pinned", { width: lastStableLandscapeViewport.width, height: lastStableLandscapeViewport.height });
      }
      return true;
    }
    if (root.classList.contains("mq-viewport-landscape-pinned")) {
      root.classList.remove("mq-viewport-landscape-pinned");
      root.style.removeProperty("--mq-locked-viewport-width");
      root.style.removeProperty("--mq-locked-viewport-height");
      recordViewportDiagnostic("orientation-layout-unpinned");
    }
    return false;
  }
  function sizePlayStage(snapshot = viewportSnapshot()) {
    if (syncLandscapeViewportLayout(snapshot)) return false;
    if (!isNormalViewport(snapshot)) return false;
    if (snapshot.innerWidth > snapshot.innerHeight && physicalLandscapeSignal()) {
      lastStableLandscapeViewport = { width: snapshot.innerWidth, height: snapshot.innerHeight };
    }
    const scale = sizeStages({ width: snapshot.innerWidth, height: snapshot.innerHeight, includePlay: true, includeCollection: true });
    lastStableAppScale = scale;
    return true;
  }
  function schedulePlayStageSize(reason) {
    // Freeze before the next frame paints; requestAnimationFrame alone allows
    // a screenshot/lifecycle resize to lay out the wrong portrait CSS once.
    syncLandscapeViewportLayout();
    const requestId = ++scaleUpdateRequest;
    window.requestAnimationFrame(() => {
      const first = viewportSnapshot();
      window.requestAnimationFrame(() => {
        if (requestId !== scaleUpdateRequest) {
          return;
        }
        const second = viewportSnapshot();
        if (!viewportIsStable(first, second)) {
          return;
        }
        sizePlayStage(second);
      });
    });
  }
  // MQ-001: iPad standalone PWAs can report a portrait viewport while the
  // device orientation still reports landscape. Never force a landscape size
  // without an independent orientation signal: real rotations must work.
  let viewportOrientationRecoveryTimer = null;
  let viewportOrientationRecoveryPending = 0;
  let viewportOrientationRecoveryLastAttempt = 0;
  function physicalLandscapeSignal() {
    const modern = window.screen.orientation;
    if (modern && typeof modern.type === "string"
        && /^(landscape-primary|landscape-secondary)$/.test(modern.type)) return true;
    // iOS Safari exposes legacy window.orientation on many older iPads.
    const legacy = window.orientation;
    return typeof legacy === "number" && Math.abs(legacy) === 90;
  }
  function scheduleViewportOrientationRecovery(reason) {
    if (viewportOrientationRecoveryTimer !== null) window.clearTimeout(viewportOrientationRecoveryTimer);
    if (document.hidden) return;
    const first = viewportSnapshot();
    syncLandscapeViewportLayout(first);
    const unexpectedPortrait = first.innerHeight > first.innerWidth
      && physicalLandscapeSignal()
      && first.visualViewportScale !== null
      && Math.abs(first.visualViewportScale - 1) <= 0.01;
    if (!unexpectedPortrait) {
      if (viewportOrientationRecoveryPending) recordViewportDiagnostic("orientation-recovery-cleared", { reason });
      viewportOrientationRecoveryPending = 0;
      return;
    }
    const token = ++viewportOrientationRecoveryPending;
    recordViewportDiagnostic("orientation-viewport-mismatch", { reason, token });
    viewportOrientationRecoveryTimer = window.setTimeout(() => {
      viewportOrientationRecoveryTimer = null;
      if (document.hidden || token !== viewportOrientationRecoveryPending) return;
      const current = viewportSnapshot();
      if (!physicalLandscapeSignal() || !viewportIsStable(first, current)
          || current.innerHeight <= current.innerWidth) return;
      // Cooldown avoids continuous viewport-meta writes when WebKit does not
      // honor a re-layout request. No reload, navigation or profile mutation.
      const now = Date.now();
      if (now - viewportOrientationRecoveryLastAttempt < 30000 || viewportRecoveryInProgress) return;
      viewportOrientationRecoveryLastAttempt = now;
      viewportRecoveryInProgress = true;
      const meta = document.querySelector('meta[name="viewport"]');
      recordViewportDiagnostic("orientation-recovery-start", { reason });
      if (meta) {
        const original = meta.getAttribute("content") || stableViewportMetaContent;
        meta.setAttribute("content", resetViewportMetaContent);
        void document.documentElement.offsetWidth;
        window.setTimeout(() => {
          meta.setAttribute("content", original);
          viewportRecoveryInProgress = false;
          schedulePlayStageSize("orientation-recovery");
          window.setTimeout(() => {
            schedulePlayStageSize("orientation-recovery-verify");
            recordViewportDiagnostic("orientation-recovery-result", {
              recovered: window.innerWidth >= window.innerHeight,
              reason
            });
          }, 250);
        }, 60);
      } else {
        viewportRecoveryInProgress = false;
        recordViewportDiagnostic("orientation-recovery-unavailable", { reason });
      }
    }, 800);
  }
  function assignQuestionVisualContext(question) {
    if (question.vehicleIndex === undefined) question.vehicleIndex = state.currentVehicleIndex;
    question.answerStage = currentStageForVehicle(question.vehicleIndex);
  }
  function questionVisualSpec(question) {
    const stage = question.answerStage;
    const vehicle = vehicles[question.vehicleIndex];
    const progress = vehicleProgress(question.vehicleIndex);
    const backgroundPath = playBackgroundPath(question.vehicleIndex);
    const path = vehicle && progress.discovered ? answerArtworkPath(question.vehicleIndex, stage) : null;
    const bubbleSpec = progressSpeechBubbleSpec(question.vehicleIndex);
    const bubblePath = path && !question.isReview && !question.hintUsed && !question.answerRevealed && bubbleSpec?.stage === stage
      ? bubbleSpec.path : null;
    const spec = { stage, vehicle, backgroundPath, path, bubblePath, discoveryBubblePath, hasDiscoveryMessage: Boolean(vehicle && !progress.discovered) };
    recordVisualDiagnostic("question-visual-spec", { vehicleIndex: question.vehicleIndex, vehicleStem: vehicle?.stem || null, vehicleNameJa: vehicle?.nameJa || null, stage, backgroundPath, characterPath: path, bubblePath, discoveryBubblePath });
    return spec;
  }
  function preloadQuestionVisuals(question) {
    const spec = questionVisualSpec(question);
    const paths = [spec.backgroundPath, spec.path, spec.bubblePath, spec.hasDiscoveryMessage ? spec.discoveryBubblePath : null].filter(Boolean);
    const startedAt = performance.now();
    recordVisualDiagnostic("preload-question-visuals-start", { paths, stage: spec.stage, vehicleIndex: question.vehicleIndex });
    return Promise.all(paths.map(preloadDecodedImage)).then(() => { recordVisualDiagnostic("preload-question-visuals-end", { paths, stage: spec.stage, vehicleIndex: question.vehicleIndex, durationMs: Math.round(performance.now() - startedAt) }); return spec; });
  }
  function prepareStagedImage(element, path) {
    const startedAt = performance.now();
    recordVisualDiagnostic("prepare-staged-image-start", { path, kind: visualPathKind(path), elementId: element.id });
    element.hidden = false;
    element.style.visibility = "hidden";
    return decodeImageElement(element, path).then((value) => { recordVisualDiagnostic("prepare-staged-image-end", { path, kind: visualPathKind(path), elementId: element.id, durationMs: Math.round(performance.now() - startedAt) }); return value; });
  }
  function positionAnswerBubble(bubble, stage, character) {
    const position = answerBubblePositions[stage];
    if (!bubble || !position || !character) return;
    const characterLeft = Number.parseFloat(character.style.left);
    const characterWidth = Number.parseFloat(character.style.width);
    if (Number.isFinite(characterLeft) && Number.isFinite(characterWidth)) {
      bubble.style.left = `${characterLeft + characterWidth / 2 - position.width / 2}px`;
    }
    let top = position.top;
    if (stage >= 4) {
      const playStage = $("play-stage");
      const timer = $("elapsed-time");
      const stageRect = playStage?.getBoundingClientRect();
      const timerRect = timer?.getBoundingClientRect();
      const stageScale = stageRect?.width ? stageRect.width / stageCanvasWidth : 0;
      if (stageRect && timerRect && stageScale) {
        top = (timerRect.top + timerRect.height / 2 - stageRect.top) / stageScale;
      }
    }
    if (Number.isFinite(top)) bubble.style.top = `${top}px`;
    bubble.style.width = `${position.width}px`;
  }

  function clearCharacterMotion(element) {
    element.classList.remove("is-vehicle-entering", "is-vehicle-exiting", "is-robot-entering", "is-robot-exiting", "is-super-summoning");
  }
  function clearSuperRobotSummon() {
    const summon = $("super-robot-summon");
    if (!summon) return;
    summon.classList.remove("is-running", "is-stage5");
    summon.hidden = true;
  }
  function playSuperRobotSummon(character, stageNumber) {
    const summon = $("super-robot-summon"), playStage = $("play-stage");
    if (!summon || !playStage || character.hidden) return false;
    const stageRect = playStage.getBoundingClientRect();
    const characterRect = character.getBoundingClientRect();
    const scale = stageRect.width / stageCanvasWidth || 1;
    if (!stageRect.width || !characterRect.width || !characterRect.height || !scale) return false;
    const centerX = (characterRect.left - stageRect.left + characterRect.width / 2) / scale;
    const footY = Math.min(stageCanvasHeight, Math.max(120, (characterRect.bottom - stageRect.top) / scale));
    summon.style.setProperty("--summon-x", `${centerX.toFixed(1)}px`);
    summon.style.setProperty("--summon-foot-y", `${footY.toFixed(1)}px`);
    summon.classList.toggle("is-stage5", stageNumber === 5);
    summon.hidden = false;
    summon.classList.remove("is-running");
    void summon.offsetWidth;
    summon.classList.add("is-running");
    return true;
  }
  function clearRobotDissolveSparkle() {
    const sparkle = $("robot-dissolve-sparkle");
    if (!sparkle) return;
    sparkle.classList.remove("is-entering", "is-exiting");
    sparkle.replaceChildren();
    sparkle.hidden = true;
  }
  function playRobotDissolveSparkle(character, direction) {
    const sparkle = $("robot-dissolve-sparkle"), stage = $("play-stage");
    if (!sparkle || !stage || character.hidden) return;
    const stageRect = stage.getBoundingClientRect(), characterRect = character.getBoundingClientRect();
    const scale = stageRect.width / stageCanvasWidth || 1;
    if (!characterRect.width || !characterRect.height || !scale) return;
    sparkle.style.left = `${(characterRect.left - stageRect.left) / scale}px`;
    sparkle.style.top = `${(characterRect.top - stageRect.top) / scale}px`;
    sparkle.style.width = `${characterRect.width / scale}px`;
    sparkle.style.height = `${characterRect.height / scale}px`;
    sparkle.replaceChildren();
    // Dense but still restrained: roughly the same sparkle count as the
    // +3 / heart trail, scattered across the robot instead of marching in
    // a straight line. Entry rises from below; exit mirrors it downward.
    for (let index = 0; index < 78; index += 1) {
      const particle = document.createElement("i");
      const hash = (seed) => {
        const value = Math.sin((index + 1) * seed) * 43758.5453123;
        return value - Math.floor(value);
      };
      const x = -2 + hash(12.9898) * 104;
      const startY = direction === "enter"
        ? 60 + hash(78.233) * 38
        : -2 + hash(78.233) * 34;
      // Let the sparkle field visibly follow more of the robot's body:
      // entry rises from the feet toward just under the face, while exit
      // travels from the upper body down through roughly the knees.
      const travel = direction === "enter"
        ? 58 + hash(39.425) * 38
        : 50 + hash(39.425) * 34;
      const driftX = -18 + hash(91.117) * 36;
      const size = 5 + hash(51.913) * 12;
      const delay = hash(27.631) * (direction === "enter" ? 520 : 340);
      const duration = (direction === "enter" ? 680 : 560) + hash(63.719) * (direction === "enter" ? 520 : 380);
      particle.style.setProperty("--robot-spark-x", `${x.toFixed(1)}%`);
      particle.style.setProperty("--robot-spark-start-y", `${startY.toFixed(1)}%`);
      particle.style.setProperty("--robot-spark-travel", `${travel.toFixed(1)}%`);
      particle.style.setProperty("--robot-spark-drift-x", `${driftX.toFixed(1)}px`);
      particle.style.setProperty("--robot-spark-size", `${size.toFixed(1)}px`);
      particle.style.setProperty("--robot-spark-delay", `${delay.toFixed(0)}ms`);
      particle.style.setProperty("--robot-spark-duration", `${duration.toFixed(0)}ms`);
      sparkle.appendChild(particle);
    }
    sparkle.hidden = false;
    sparkle.classList.remove("is-entering", "is-exiting");
    void sparkle.offsetWidth;
    sparkle.classList.add(direction === "enter" ? "is-entering" : "is-exiting");
  }
  function waitForCharacterAnimation(element, className, fallbackDurationMs) {
    return new Promise((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        element.removeEventListener("animationend", onAnimationEnd);
        window.clearTimeout(fallbackTimer);
        element.classList.remove(className);
        resolve();
      };
      const onAnimationEnd = (event) => {
        if (event.target === element) finish();
      };
      const fallbackTimer = window.setTimeout(finish, fallbackDurationMs);
      element.addEventListener("animationend", onAnimationEnd);
      element.classList.add(className);
    });
  }
  function playVehicleDust(character, phase) {
    const stage = $("play-stage");
    if (!stage || !character || character.hidden) return null;
    const stageRect = stage.getBoundingClientRect();
    const charRect = character.getBoundingClientRect();
    const scale = stageRect.width / stageCanvasWidth || 1;
    const dust = document.createElement("div");
    dust.className = `vehicle-dust is-${phase}`;
    dust.setAttribute("aria-hidden", "true");
    for (let index = 0; index < 7; index += 1) {
      const plume = document.createElement("i");
      plume.style.setProperty("--dust-index", String(index));
      dust.appendChild(plume);
    }
    const charLeft = (charRect.left - stageRect.left) / scale;
    const charWidth = charRect.width / scale;
    const charBottom = (charRect.bottom - stageRect.top) / scale;
    const dustWidth = Math.max(360, charWidth * 0.72);
    const dustTipX = charLeft + charWidth * 0.36;
    dust.style.left = `${dustTipX - dustWidth}px`;
    dust.style.top = `${charBottom - 182}px`;
    dust.style.width = `${dustWidth}px`;
    stage.appendChild(dust);
    window.setTimeout(() => dust.remove(), vehicleDustCleanupMs);
    return dust;
  }

  function currentCharacterNeedsExit(prepared) {
    const currentCharacter = $("answer-character");
    const stagedCharacter = $("answer-character-next");
    return Boolean(!currentCharacter.hidden && currentCharacter.src && (!prepared.hasCharacter || currentCharacter.src !== stagedCharacter.src));
  }
  async function playCurrentCharacterExit(prepared) {
    if (!currentCharacterNeedsExit(prepared)) return;
    const currentCharacter = $("answer-character");
    const currentBubble = $("answer-bubble");
    const currentStage = Number(currentCharacter.dataset.answerStage || 0);
    // MQ-86: after leaving a quest the old character stays behind the hidden
    // play screen. Nobody can see its exit there, so never wait for it.
    // MQ-130: the same applies behind an acquisition's last picture.
    const onScreen = $("play-screen").classList.contains("active") && !state.rewardCurtain;
    if (onScreen && currentStage === 2) {
      playVehicleDust(currentCharacter, "exiting");
      await waitForCharacterAnimation(currentCharacter, "is-vehicle-exiting", 720);
    } else if (onScreen && currentStage === 3) {
      playRobotDissolveSparkle(currentCharacter, "exit");
      await waitForCharacterAnimation(currentCharacter, "is-robot-exiting", 780);
      clearRobotDissolveSparkle();
    }
    // The old character must be completely gone before any background peel
    // begins. Stages without an exit animation disappear immediately here.
    currentCharacter.hidden = true;
    currentBubble.hidden = true;
    // MQ-66: companion and medal belong to the outgoing character layer.
    $("play-stage").querySelector(".play-egg")?.remove();
    $("play-master-medal").hidden = true;
  }
  async function playPreparedCharacterEntry(prepared, shouldAnimate) {
    if (!prepared.hasCharacter || !shouldAnimate) return;
    const character = $("answer-character");
    if (prepared.characterStage === 2) {
      playVehicleDust(character, "entering");
      await waitForCharacterAnimation(character, "is-vehicle-entering", 920);
    } else if (prepared.characterStage === 3) {
      playRobotDissolveSparkle(character, "enter");
      await waitForCharacterAnimation(character, "is-robot-entering", 1020);
      clearRobotDissolveSparkle();
    } else if (prepared.characterStage === 4 || prepared.characterStage === 5) {
      clearSuperRobotSummon();
      const summonStarted = playSuperRobotSummon(character, prepared.characterStage);
      const reducedMotion = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
      const settleMs = reducedMotion ? 320 : 1120;
      const characterMotion = waitForCharacterAnimation(character, "is-super-summoning", settleMs + 120);
      if (summonStarted) {
        await Promise.all([
          characterMotion,
          new Promise((resolve) => window.setTimeout(resolve, settleMs))
        ]);
        clearSuperRobotSummon();
      } else {
        await characterMotion;
      }
    }
  }
  function prepareQuestionVisuals(question, allowFutureQuestion = false) {
    const stagedBackground = $("play-background-next"), stagedCharacter = $("answer-character-next"), stagedBubble = $("answer-bubble-next");
    const requestId = ++visualRequestId;
    const prepareStartedAt = performance.now();
    recordVisualDiagnostic("prepare-question-visuals-start", { requestId, allowFutureQuestion, ...visualVehicleSnapshot(question.vehicleIndex) });
    return preloadQuestionVisuals(question).then(async ({ stage, vehicle, backgroundPath, path, bubblePath, discoveryBubblePath, hasDiscoveryMessage }) => {
      if (requestId !== visualRequestId || (!allowFutureQuestion && state.current !== question)) return false;
      const discoveryBubble = $("answer-discovery-bubble");
      const elementPrepares = [prepareStagedImage(stagedBackground, backgroundPath)];
      if (hasDiscoveryMessage) elementPrepares.push(prepareStagedImage(discoveryBubble, discoveryBubblePath));
      else discoveryBubble.hidden = true;
      if (!path || !vehicle) {
        recordVisualDiagnostic("prepare-question-promise-all-start", { requestId, stage, vehicleIndex: question.vehicleIndex, paths: [backgroundPath, discoveryBubblePath].filter(Boolean) });
        await Promise.all(elementPrepares);
        recordVisualDiagnostic("prepare-question-promise-all-end", { requestId, stage, vehicleIndex: question.vehicleIndex, durationMs: Math.round(performance.now() - prepareStartedAt) });
        if (requestId !== visualRequestId || (!allowFutureQuestion && state.current !== question)) return false;
        recordVisualDiagnostic("prepare-question-visuals-success", { requestId, stage, vehicleIndex: question.vehicleIndex, durationMs: Math.round(performance.now() - prepareStartedAt), hasCharacter: false });
        return { backgroundPath, hasCharacter: false, hasBubble: false, hasDiscoveryMessage };
      }
      const characterPath = path.startsWith("./") ? path : `./${path}`;
      // Artwork may use a smaller encoded resolution, but every evolution image
      // keeps the approved 1254-square logical framing. Use that logical size
      // for common placement so encoded resolution does not alter screen size.
      const logicalCanvasSize = 1254;
      const superRobotSeries = superRobotSeriesForStage(stage);
      const sharedDisplay = superRobotSeries ? superRobotDisplaySettings.answer[superRobotSeries] : null;
      const scale = sharedDisplay?.scale ?? answerArtCanvasScales[stage];
      const flip = stage <= 3;
      stagedCharacter.alt = `${vehicle.nameJa}の${["", "", "乗り物", "ロボット", "スーパーロボット", "装備付きスーパーロボット"][stage]}`;
      stagedCharacter.style.width = `${logicalCanvasSize * scale}px`;
      if (sharedDisplay) {
        stagedCharacter.style.left = `${sharedDisplay.x}px`;
        stagedCharacter.style.top = `${sharedDisplay.y}px`;
      } else {
        // Preserve the existing vehicle and robot placement. Only the two
        // super-robot series use the explicit shared settings above.
        const keypadLeft = Number.parseFloat(window.getComputedStyle(document.querySelector(".game-area")).left);
        const characterCenterX = (Number.isFinite(keypadLeft) ? keypadLeft / 2 : 380) + 100;
        stagedCharacter.style.left = `${characterCenterX - logicalCanvasSize * scale / 2}px`;
        stagedCharacter.style.top = `${968 - logicalCanvasSize * scale}px`;
      }
      const staticTransform = flip ? "scaleX(-1)" : stage === 5 ? `scale(${equippedSuperRobotEyeScale})` : "none";
      stagedCharacter.style.setProperty("--character-static-transform", staticTransform);
      stagedCharacter.style.transform = "var(--character-static-transform)";
      stagedCharacter.classList.toggle("is-equipped-super-robot", stage === 5);
      stagedCharacter.dataset.answerStage = String(stage);
      clearCharacterMotion(stagedCharacter);
      elementPrepares.push(prepareStagedImage(stagedCharacter, characterPath));
      if (bubblePath) {
        positionAnswerBubble(stagedBubble, stage, stagedCharacter);
        elementPrepares.push(prepareStagedImage(stagedBubble, bubblePath));
      } else stagedBubble.hidden = true;
      recordVisualDiagnostic("prepare-question-promise-all-start", { requestId, stage, vehicleIndex: question.vehicleIndex, paths: [backgroundPath, characterPath, bubblePath].filter(Boolean) });
      await Promise.all(elementPrepares);
      recordVisualDiagnostic("prepare-question-promise-all-end", { requestId, stage, vehicleIndex: question.vehicleIndex, durationMs: Math.round(performance.now() - prepareStartedAt) });
      if (requestId !== visualRequestId || (!allowFutureQuestion && state.current !== question)) return false;
      recordVisualDiagnostic("prepare-question-visuals-success", { requestId, stage, vehicleIndex: question.vehicleIndex, durationMs: Math.round(performance.now() - prepareStartedAt) });
      return { backgroundPath, hasCharacter: true, characterStage: stage, hasBubble: Boolean(bubblePath), hasDiscoveryMessage: false };
    }).catch((error) => {
      console.error("Question visual failed to load", error);
      recordVisualError("prepare-question-visuals-catch", error, { requestId, stage: question.answerStage, vehicleIndex: question.vehicleIndex, vehicleStem: vehicles[question.vehicleIndex]?.stem || null, durationMs: Math.round(performance.now() - prepareStartedAt) });
      if (requestId !== visualRequestId || (!allowFutureQuestion && state.current !== question)) return false;
      // Retain the complete old visual rather than exposing a partial fallback on failure.
      recordVisualDiagnostic("prepare-question-preserve-current", { requestId, stage: question.answerStage, vehicleIndex: question.vehicleIndex });
      return { preserveCurrent: true };
    });
  }
  function swapVisualLayerIds() {
    const character = $("answer-character"), stagedCharacter = $("answer-character-next");
    const bubble = $("answer-bubble"), stagedBubble = $("answer-bubble-next");
    character.id = "answer-character-next"; stagedCharacter.id = "answer-character";
    bubble.id = "answer-bubble-next"; stagedBubble.id = "answer-bubble";
    character.setAttribute("aria-hidden", "true"); stagedCharacter.removeAttribute("aria-hidden");
    bubble.setAttribute("aria-hidden", "true"); stagedBubble.removeAttribute("aria-hidden");
  }
  function swapBackgroundLayerIds() {
    const background = $("play-background"), stagedBackground = $("play-background-next");
    background.id = "play-background-next"; stagedBackground.id = "play-background";
    background.setAttribute("aria-hidden", "true"); stagedBackground.removeAttribute("aria-hidden");
  }
  function waitForElementAnimation(element, className, fallbackDurationMs) {
    return new Promise((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        element.removeEventListener("animationend", onAnimationEnd);
        window.clearTimeout(fallbackTimer);
        element.classList.remove(className);
        resolve();
      };
      const onAnimationEnd = (event) => {
        if (event.target === element) finish();
      };
      const fallbackTimer = window.setTimeout(finish, fallbackDurationMs);
      element.addEventListener("animationend", onAnimationEnd);
      element.classList.remove(className);
      void element.offsetWidth;
      element.classList.add(className);
    });
  }
  async function transitionQuestionBackground(prepared) {
    if (prepared.preserveCurrent) return;
    const background = $("play-background"), stagedBackground = $("play-background-next");
    // A fixed/transition screen hides both play-background layers. If the
    // first retry happens to reuse the same image URL as the previous question,
    // URL equality alone must not skip the reveal or both layers remain hidden.
    const sameBackground = !background.hidden && background.src === stagedBackground.src;
    if (sameBackground) {
      stagedBackground.hidden = true;
      stagedBackground.style.visibility = "hidden";
      prepared.backgroundCommitted = true;
      return;
    }
    const hasOutgoingBackground = !state.rewardCurtain && !background.hidden && Boolean(background.src);
    stagedBackground.style.visibility = "";
    stagedBackground.hidden = false;
    stagedBackground.style.zIndex = "1";
    background.style.zIndex = "0";
    if (hasOutgoingBackground) {
      // Reveal the next background from bottom-left to top-right. The CSS
      // polygon keeps the moving reveal boundary as one straight segment
      // throughout the animation.
      await waitForElementAnimation(stagedBackground, "is-page-peeling-in", 900);
    }
    swapBackgroundLayerIds();
    const outgoingBackground = $("play-background-next");
    const incomingBackground = $("play-background");
    outgoingBackground.hidden = true;
    outgoingBackground.style.visibility = "hidden";
    outgoingBackground.style.zIndex = "";
    incomingBackground.style.zIndex = "";
    prepared.backgroundCommitted = true;
  }
  function commitQuestionVisuals(prepared) {
    if (prepared.preserveCurrent) return;
    const discoveryBubble = $("answer-discovery-bubble");
    discoveryBubble.hidden = !prepared.hasDiscoveryMessage;
    if (prepared.hasDiscoveryMessage) discoveryBubble.style.visibility = "";
    const background = $("play-background"), stagedBackground = $("play-background-next");
    const character = $("answer-character"), stagedCharacter = $("answer-character-next");
    const bubble = $("answer-bubble"), stagedBubble = $("answer-bubble-next");
    if (!prepared.backgroundCommitted) {
      const sameBackground = !background.hidden && background.src === stagedBackground.src;
      if (sameBackground) {
        stagedBackground.hidden = true;
        stagedBackground.style.visibility = "hidden";
      } else {
        stagedBackground.style.visibility = "";
        stagedBackground.hidden = false;
        stagedBackground.style.zIndex = "1";
        background.style.zIndex = "0";
        swapBackgroundLayerIds();
        const outgoingBackground = $("play-background-next");
        window.requestAnimationFrame(() => {
          outgoingBackground.hidden = true;
          outgoingBackground.style.zIndex = "";
          $("play-background").style.zIndex = "";
        });
      }
    }
    if (!prepared.hasCharacter) {
      character.hidden = true; stagedCharacter.hidden = true;
      bubble.hidden = true; stagedBubble.hidden = true;
      return;
    }
    character.hidden = true;
    bubble.hidden = true;
    stagedCharacter.style.visibility = "";
    stagedCharacter.hidden = false;
    if (prepared.hasBubble) {
      stagedBubble.style.visibility = "";
      stagedBubble.hidden = false;
    } else stagedBubble.hidden = true;
    swapVisualLayerIds();
  }
  function vehicleDrawWeight(vehicle, streak = state.correctStreak) {
    const config = rarityConfig[vehicle.rarity];
    const baseWeight = streak >= 5 ? config.fivePlusWeight : config.weight;
    return baseWeight * (vehicleProgress(vehicle.index).masterMedal ? 0.2 : 1);
  }
  function candidatesForDraw(streak, recentHistory = state.recentVehicleHistory, pool = vehicles, excludeCurrent = false) {
    const excluded = new Set([...recentHistory].slice(-3));
    return pool.filter((vehicle) => vehicleDrawWeight(vehicle, streak) > 0
      && !excluded.has(vehicle.index)
      && (!excludeCurrent || vehicle.index !== state.currentVehicleIndex));
  }
  function chooseNextVehicle({ excludeCurrent = false } = {}) {
    const candidates = candidatesForDraw(state.correctStreak, state.recentVehicleHistory, vehicles, excludeCurrent);
    const totalWeight = candidates.reduce((sum, vehicle) => sum + vehicleDrawWeight(vehicle), 0);
    if (totalWeight <= 0) throw new Error("No eligible vehicle for draw");
    let ticket = Math.random() * totalWeight;
    let selected = candidates[candidates.length - 1];
    for (const vehicle of candidates) {
      ticket -= vehicleDrawWeight(vehicle);
      if (ticket < 0) { selected = vehicle; break; }
    }
    state.currentVehicleIndex = selected.index;
    state.currentStage = currentStageForVehicle(selected.index);
    preloadVehicleVisuals(selected.index, state.currentStage);
    state.recentVehicleHistory.push(selected.index);
    state.recentVehicleHistory = state.recentVehicleHistory.slice(-3);
    saveRecentVehicles();
  }
  // A vehicle challenge is independent from its evolution stage.  Every new
  // challenge starts at question one and never inherits the previous count.
  function startNextVehicleChallenge() {
    chooseNextVehicle({ excludeCurrent: true });
    state.vehicleChallengeQuestionCount = 0;
  }
  function prepareInitialVehicle() {
    recordVisualDiagnostic("prepare-initial-vehicle-start", visualVehicleSnapshot());
    if (Number.isInteger(state.previewQaInitialVehicleIndex)) {
      state.currentVehicleIndex = state.previewQaInitialVehicleIndex;
      state.currentStage = currentStageForVehicle(state.currentVehicleIndex);
      state.preparedInitialVehicleIndex = state.currentVehicleIndex;
      state.previewQaInitialVehicleIndex = null;
      preloadVehicleVisuals(state.currentVehicleIndex, state.currentStage);
      recordVisualDiagnostic("prepare-initial-vehicle-preview-qa", visualVehicleSnapshot());
      return;
    }
    if (Number.isInteger(state.preparedInitialVehicleIndex)) { recordVisualDiagnostic("prepare-initial-vehicle-reused", visualVehicleSnapshot(state.preparedInitialVehicleIndex)); return; }
    state.currentVehicleIndex = -1;
    state.currentStage = 1;
    state.correctStreak = 0;
    chooseNextVehicle();
    state.vehicleChallengeQuestionCount = 0;
    state.preparedInitialVehicleIndex = state.currentVehicleIndex;
    preloadVehicleVisuals(state.preparedInitialVehicleIndex, state.currentStage);
    recordVisualDiagnostic("prepare-initial-vehicle-selected", visualVehicleSnapshot(state.preparedInitialVehicleIndex));
  }

  function makeQuestions() {
    const result = [], keys = new Set();
    function add(dividend, divisor) {
      const key = `${dividend}/${divisor}`;
      if (keys.has(key)) return false;
      keys.add(key);
      result.push({ dividend, divisor, quotient: Math.floor(dividend / divisor), remainder: dividend % divisor,
        hintUsed: false, answerRevealed: false, assistedCorrect: false, resultType: null, isReview: false });
      return true;
    }
    function addRegularWithRemainder() {
      for (let tries = 0; tries < 500; tries += 1) {
        const divisor = 2 + Math.floor(Math.random() * 8);
        const quotient = 1 + Math.floor(Math.random() * 9);
        const remainder = 1 + Math.floor(Math.random() * (divisor - 1));
        const dividend = divisor * quotient + remainder;
        if (dividend >= 10 && dividend <= 99 && add(dividend, divisor)) return;
      }
    }
    function addSingleDigitQuotientNoRemainder() {
      for (let tries = 0; tries < 500; tries += 1) {
        const divisor = 2 + Math.floor(Math.random() * 8);
        const minQ = Math.ceil(10 / divisor);
        const quotient = minQ + Math.floor(Math.random() * (10 - minQ));
        if (add(divisor * quotient, divisor)) return;
      }
    }
    add(0, 1 + Math.floor(Math.random() * 9));
    const smallDividend = 1 + Math.floor(Math.random() * 8);
    add(smallDividend, smallDividend + 1 + Math.floor(Math.random() * (9 - smallDividend)));
    for (let i = 0; i < 6; i += 1) addRegularWithRemainder();
    addSingleDigitQuotientNoRemainder();
    add(...listedTwoDigitQuotientProblems[Math.floor(Math.random() * listedTwoDigitQuotientProblems.length)]);
    return shuffle(result);
  }

  function analyzeLongDivisionCandidate(dividend, divisor) {
    const digits = String(dividend).split("").map(Number);
    const quotient = Math.floor(dividend / divisor);
    const remainder = dividend % divisor;
    if (digits.length === 2) {
      const [a, b] = digits;
      const r1 = a % divisor;
      return { dividend, divisor, quotient, remainder, digits, quotientDigits:String(quotient).length, r1, r2:remainder, firstGroupRemainder:r1, carryCount:r1 !== 0 ? 1 : 0 };
    }
    const [a, b, c] = digits;
    const r1 = a % divisor;
    const x2 = r1 * 10 + b;
    const r2 = x2 % divisor;
    const x3 = r2 * 10 + c;
    const r3 = x3 % divisor;
    const firstPair = a * 10 + b;
    return { dividend, divisor, quotient, remainder, digits, quotientDigits:String(quotient).length, r1, r2, r3, x2, x3, firstPair, firstGroupRemainder:firstPair % divisor, carryCount:(r1 !== 0 ? 1 : 0) + (r2 !== 0 ? 1 : 0) };
  }
  function makeLongDivisionCandidatePools() {
    const candidates = [];
    for (let dividend = 10; dividend <= 999; dividend += 1) {
      for (let divisor = 2; divisor <= 9; divisor += 1) candidates.push(analyzeLongDivisionCandidate(dividend, divisor));
    }
    const [question1, question2, question3, question4, question5, question6, question7, question8, question9, question10] = [
      (q) => q.digits.length === 2 && q.quotientDigits === 2 && q.remainder === 0 && q.digits[1] !== 0 && q.r1 === 0,
      (q) => q.digits.length === 2 && q.quotientDigits === 1 && q.remainder !== 0 && q.digits[1] !== 0,
      (q) => q.digits.length === 2 && q.quotientDigits === 2 && q.remainder === 0 && q.digits[1] === 0,
      (q) => q.digits.length === 2 && q.quotientDigits === 2 && q.remainder !== 0 && q.digits[1] !== 0 && q.r1 !== 0,
      (q) => q.digits.length === 2 && q.quotientDigits === 2 && q.remainder !== 0 && q.digits[1] !== 0 && q.r1 !== 0,
      (q) => q.digits.length === 3 && q.quotientDigits === 3 && q.remainder === 0 && (q.r1 !== 0 || q.r2 !== 0),
      (q) => q.digits.length === 3 && q.quotientDigits === 2 && q.remainder === 0 && q.digits[2] === 0,
      (q) => q.digits.length === 3 && q.quotientDigits === 2 && q.remainder !== 0 && q.firstGroupRemainder !== 0,
      (q) => q.digits.length === 3 && q.quotientDigits === 3 && q.r1 !== 0 && q.r2 !== 0 && q.r3 === 0,
      (q) => q.digits.length === 3 && q.quotientDigits === 2 && q.digits[1] === 0 && q.remainder !== 0 && q.firstGroupRemainder !== 0
    ];
    return [question1, question2, question3, question4, question5, question6, question7, question8, question9, question10].map((matches) => candidates.filter(matches));
  }
  function chooseLongDivisionCandidate(pool, usedExpressions, excludedDivisor = null) {
    const available = pool.filter((candidate) => !usedExpressions.has(`${candidate.dividend}/${candidate.divisor}`) && candidate.divisor !== excludedDivisor);
    if (available.length === 0) throw new Error("No valid long-division candidate is available for this question.");
    const selected = available[Math.floor(Math.random() * available.length)];
    usedExpressions.add(`${selected.dividend}/${selected.divisor}`);
    return selected;
  }
  function makeLongDivisionQuestions() {
    const pools = makeLongDivisionCandidatePools();
    const usedExpressions = new Set();
    const selected = [];
    pools.forEach((pool, index) => selected.push(chooseLongDivisionCandidate(pool, usedExpressions, index === 4 ? selected[3].divisor : null)));
    return selected.map(({ dividend, divisor, quotient, remainder }) => ({ dividend, divisor, quotient, remainder,
      hintUsed:false, answerRevealed:false, assistedCorrect:false, resultType:null, isReview:false }));
  }

  function makeNumberCardQuestions() {
    const ranges = [2, 3, 4, 5, 6, 7, 8, 9, 10, 10];
    const layouts = ["two-across", "three-across", "two-by-two", "dice-five", "two-two-two", "two-three-two", "three-two-three", "three-by-three", "three-four-three", "three-four-three"];
    return ranges.map((range, index) => ({
      kind:"numbercards", id:`number-card-${index + 1}`, range, layout:layouts[index], progressGain:1,
      hintUsed:false, answerRevealed:false, assistedCorrect:false, resultType:null, isReview:false
    }));
  }
  function makeCountingQuestions(maxValue = 10) {
    let values = [];
    if (maxValue === 5) {
      const baseValues = [...Array.from({ length: 5 }, (_, index) => index + 1), ...Array.from({ length: 5 }, (_, index) => index + 1)];
      for (let attempt = 0; attempt < 1000; attempt += 1) {
        values = [...baseValues];
        for (let index = values.length - 1; index > 0; index -= 1) {
          const swapIndex = Math.floor(Math.random() * (index + 1));
          [values[index], values[swapIndex]] = [values[swapIndex], values[index]];
        }
        const startsEasy = values[0] <= 3 && values[1] <= 3;
        const hasAdjacentRepeat = values.some((value, index) => index > 0 && value === values[index - 1]);
        if (startsEasy && !hasAdjacentRepeat) break;
      }
    } else {
      const easyValues = Array.from({ length: 5 }, (_, index) => index + 1);
      for (let index = easyValues.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        [easyValues[index], easyValues[swapIndex]] = [easyValues[swapIndex], easyValues[index]];
      }
      const firstThree = easyValues.slice(0, 3);
      const remaining = Array.from({ length: 10 }, (_, index) => index + 1).filter((value) => !firstThree.includes(value));
      for (let index = remaining.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        [remaining[index], remaining[swapIndex]] = [remaining[swapIndex], remaining[index]];
      }
      values = [...firstThree, ...remaining];
    }
    return values.map((value, index) => ({ kind: "counting", id: `counting-${maxValue}-${index + 1}-${value}`, value, quotient: value, remainder: 0 }));
  }

  function subtractionBorrowCount(a, b) {
    let count = 0, borrow = 0;
    while (a > 0 || b > 0) {
      borrow = a % 10 - borrow < b % 10 ? 1 : 0;
      count += borrow;
      a = Math.floor(a / 10); b = Math.floor(b / 10);
    }
    return count;
  }
  function subtractionBorrowsFromZero(a, b) {
    let count = 0, borrow = 0;
    while (a > 0 || b > 0) {
      borrow = a % 10 - borrow < b % 10 ? 1 : 0;
      if (borrow && Math.floor(a / 10) % 10 === 0) count += 1;
      a = Math.floor(a / 10); b = Math.floor(b / 10);
    }
    return count;
  }
  function makeAdditionQuestions() {
    const pairs = [];
    for (let a = 1; a <= 9; a++) {
      for (let b = 1; a + b <= 10; b++) pairs.push([a, b]);
    }
    return shuffle(pairs).slice(0, 10).map(([a, b], index) => {
      const product = a + b;
      return {kind:"addition", id:`addition1-${index+1}`, multiplicand:a, multiplier:b, product, quotient:product, remainder:0, hintUsed:false, answerRevealed:false, assistedCorrect:false, resultType:null, isReview:false};
    });
  }
  function makeBasicArithmeticQuestions(mode) {
    if (mode === "addition1") return makeAdditionQuestions();
    const addition = mode === "addition2";
    const max = mode === "subtraction1" ? 10 : 19;
    const pairs = [];
    for (let a = 1; a <= max; a++) {
      for (let b = 1; b <= max; b++) {
        const result = addition ? a + b : a - b;
        if (addition ? result >= 6 && result <= 19 : result >= 1) pairs.push([a,b]);
      }
    }
    return shuffle(pairs).slice(0,10).map(([a,b],index) => {
      const product = addition ? a+b : a-b;
      return {kind:addition ? "addition" : "basic-subtraction", id:`${mode}-${index+1}`, multiplicand:a, multiplier:b, product, quotient:product, remainder:0, hintUsed:false, answerRevealed:false, assistedCorrect:false, resultType:null, isReview:false};
    });
  }
  function makeSubtractionQuestions() {
    const rules = [[2,2,2,1,1],[3,2,3,1,1],[3,2,2,2,2],[3,3,3,2,2,"0",true],[3,3,3,2,2],[3,3,3,2,2,"00"],[4,3,4,1,2],[4,3,4,2,2,"0",true],[4,4,3,2,3],[4,4,4,3,3,"000"]];
    const fallback = [[83,47],[173,58],[105,76],[503,315],[624,386],[800,367],[4532,218],[3405,128],[2324,1856],[5000,1534]];
    const used = new Set();
    return rules.map(([ad,bd,answerDigits,min,max,zero,oneZeroBorrow], index) => {
      const valid = (a,b) => a>b && String(a).length === ad && String(b).length === bd && String(a-b).length === answerDigits && !used.has(`${a}-${b}`) && (!zero || (zero === "0" ? String(a).includes("0") : String(a).endsWith(zero))) && subtractionBorrowCount(a,b)>=min && subtractionBorrowCount(a,b)<=max && (!oneZeroBorrow || ((String(a).match(/0/g) || []).length === 1 && subtractionBorrowsFromZero(a,b) === 1));
      let a,b;
      for (let attempt=0; attempt<2000; attempt++) {
        const base = 10 ** (ad-1);
        a = base + Math.floor(Math.random()*9*base);
        if (zero && zero.length>1) a = Math.floor(a / 10**zero.length)*10**zero.length;
        const low = 10 ** (bd-1);
        b = low + Math.floor(Math.random()*9*low);
        if (valid(a,b)) break;
      }
      if (!valid(a,b)) {
        [a,b] = fallback[index];
        if (!valid(a,b)) {
          outer: for (a=10**(ad-1); a<10**ad; a++) {
            if (zero && (zero === "0" ? !String(a).includes("0") : !String(a).endsWith(zero))) continue;
            for (b=10**(bd-1); b<10**bd && b<a; b++) if (valid(a,b)) break outer;
          }
        }
      }
      if (!valid(a,b)) throw new Error("No valid subtraction problem");
      used.add(`${a}-${b}`);
      const product = a-b;
      return {kind:"subtraction", id:`subtraction-${index+1}`, multiplicand:a, multiplier:b, product, quotient:product, remainder:0, hintUsed:false, answerRevealed:false, assistedCorrect:false, resultType:null, isReview:false};
    });
  }
  function makeMultiplicationQuestions() {
    const digitCounts = [2, 2, 2, 2, 2, 3, 3, 3, 4, 4];
    const usedExpressions = new Set();
    let previousMultiplier = null;
    return digitCounts.map((digits, index) => {
      const minimum = 10 ** (digits - 1);
      const maximum = 10 ** digits - 1;
      let multiplicand, multiplier, key;
      for (let attempt = 0; attempt < 1000; attempt += 1) {
        multiplicand = minimum + Math.floor(Math.random() * (maximum - minimum + 1));
        multiplier = 2 + Math.floor(Math.random() * 8);
        key = `${multiplicand}*${multiplier}`;
        if (multiplier !== previousMultiplier && !usedExpressions.has(key)) break;
      }
      if (multiplier === previousMultiplier || usedExpressions.has(key)) throw new Error("No valid multiplication problem is available.");
      usedExpressions.add(key);
      previousMultiplier = multiplier;
      const product = multiplicand * multiplier;
      return {
        kind: "multiplication", id: `multiplication-${index + 1}`,
        multiplicand, multiplier, product, quotient: product, remainder: 0,
        hintUsed: false, answerRevealed: false, assistedCorrect: false, resultType: null, isReview: false
      };
    });
  }

  function makeThreeDigitGuidedMultiplicationQuestions() {
    // Same five-question, 1..5 digit and distinct multiplier digits as guided 2x2.
    const multipliers = [];
    for (let tens = 1; tens <= 5; tens += 1) {
      for (let ones = 1; ones <= 5; ones += 1) {
        if (tens !== ones) multipliers.push(tens * 10 + ones);
      }
    }
    const seen = new Set();
    const questions = [];
    while (questions.length < 5) {
      const multiplicand = (1 + Math.floor(Math.random() * 5)) * 100
        + Math.floor(Math.random() * 6) * 10 + Math.floor(Math.random() * 6);
      const multiplier = multipliers[Math.floor(Math.random() * multipliers.length)];
      const key = `${multiplicand}*${multiplier}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const partial1 = multiplicand * (multiplier % 10);
      const partial2 = multiplicand * Math.floor(multiplier / 10);
      const product = multiplicand * multiplier;
      questions.push({
        kind: "multiplication2x2", id: `multiplication3x2-${questions.length + 1}-${key}`,
        multiplicand, multiplier, partial1, partial2, product, quotient: product, remainder: 0,
        hintUsed: false, answerRevealed: false, assistedCorrect: false, resultType: null, isReview: false
      });
    }
    return questions;
  }

  function makeTwoDigitMultiplicationQuestions(unguided = false, zeroMode = false) {
    if (zeroMode) {
      const used = new Set();
      return Array.from({ length: 5 }, (_, index) => {
        let multiplicand, multiplier, key;
        do {
          multiplicand = 10 + Math.floor(Math.random() * 90);
          const ones = (index === 0 || index === 3) ? 0 : 1 + Math.floor(Math.random() * 9);
          // A multiplier of 10 is a trivial place-value shift; use 20..50 for ×0 questions.
          const tens = ones === 0 ? 2 + Math.floor(Math.random() * 4) : 1 + Math.floor(Math.random() * 9);
          multiplier = tens * 10 + ones;
          key = `${multiplicand}*${multiplier}`;
        } while (used.has(key));
        used.add(key);
        const partial1 = multiplicand * (multiplier % 10);
        const partial2 = multiplicand * Math.floor(multiplier / 10);
        const product = multiplicand * multiplier;
        return { kind: "multiplication2x2", id: `multiplication2x2-zero-${index + 1}-${key}`,
          multiplicand, multiplier, partial1, partial2, product, quotient: product, remainder: 0,
          hintUsed: false, answerRevealed: false, assistedCorrect: false, resultType: null, isReview: false };
      });
    }
    const maxDigit = unguided ? 6 : 5;
    const values = [];
    const multiplierValues = [];
    for (let tens = 1; tens <= maxDigit; tens += 1) {
      for (let ones = 0; ones <= maxDigit; ones += 1) values.push(tens * 10 + ones);
      // A repeated lower digit makes the two partial products indistinguishable
      // to a child who swaps the ones and tens places.  Keep every existing
      // range rule, and only remove those ambiguous multipliers for this mode.
      for (let ones = 1; ones <= maxDigit; ones += 1) {
        if (tens !== ones) multiplierValues.push(tens * 10 + ones);
      }
    }
    const pairs = [];
    const used = new Set();
    while (pairs.length < 5) {
      const multiplicand = values[Math.floor(Math.random() * values.length)];
      const multiplier = multiplierValues[Math.floor(Math.random() * multiplierValues.length)];
      const key = `${multiplicand}*${multiplier}`;
      if (used.has(key)) continue;
      used.add(key);
      const onesMultiplier = multiplier % 10;
      const tensMultiplier = Math.floor(multiplier / 10);
      const partial1 = multiplicand * onesMultiplier;
      const partial2 = multiplicand * tensMultiplier;
      const product = multiplicand * multiplier;
      pairs.push({
        kind: "multiplication2x2", id: `multiplication2x2-${pairs.length + 1}-${key}`,
        multiplicand, multiplier, partial1, partial2, product, quotient: product, remainder: 0,
        hintUsed: false, answerRevealed: false, assistedCorrect: false, resultType: null, isReview: false
      });
    }
    return pairs;
  }

  function setGameMode(mode) {
    const isLongDivision = mode === "longdivision";
    const isNumberCards = mode === "numbercards";
    const isMultiplication = mode === "multiplication" || mode === "subtraction" || mode === "addition1" || mode === "addition2" || mode === "subtraction1" || mode === "subtraction2";
    const isMultiplication2x2 = (mode === "multiplication3x2" || mode === "multiplication2x2" || mode === "multiplication2x2-unguided" || mode === "multiplication2x2-zero");
    const isCounting = mode === "counting1" || mode === "counting2";
    state.mode = isLongDivision ? "longdivision" : isNumberCards ? "numbercards" : isMultiplication ? mode : isMultiplication2x2 ? mode : isCounting ? mode : "normal";
    state.longDivision = null;
    state.numberCards = null;
    state.counting = null;
    state.multiplication = null;
    state.multiplication2x2 = null;
    state.inputMode = "quotient";
    state.quotientInput = "";
    state.remainderInput = "";
    $("long-division-panel").hidden = !isLongDivision;
    $("long-division-panel").classList.remove("is-assisted");
    $("long-division-slots").replaceChildren();
    $("long-division-divisor").textContent = "";
    $("long-division-dividend").replaceChildren();
    $("long-division-remainder-slot").textContent = "";
    $("long-division-panel").style.removeProperty("--long-division-line-width");
    $("number-card-panel").hidden = !isNumberCards;
    $("number-card-grid").hidden = !isNumberCards;
    $("number-card-grid").replaceChildren();
    $("counting-panel").hidden = !isCounting;
    $("counting-dots").replaceChildren();
    $("counting-keypad-grid").hidden = !isCounting;
    $("multiplication-panel").hidden = !isMultiplication;
    $("multiplication-panel").classList.toggle("is-horizontal-arithmetic", ["addition1","addition2","subtraction1","subtraction2"].includes(mode));
    $("multiplication-2x2-panel").hidden = !isMultiplication2x2;
    $("multiplication-2x2-multiplicand").replaceChildren();
    $("multiplication-2x2-multiplier").replaceChildren();
    $("multiplication-2x2-partial-1").replaceChildren();
    $("multiplication-2x2-partial-2").replaceChildren();
    $("multiplication-2x2-total").replaceChildren();
    $("multiplication-multiplicand").replaceChildren();
    $("multiplication-multiplier").replaceChildren();
    $("multiplication-answer-row").replaceChildren();
    ["--multiplication-grid-columns", "--multiplication-multiplicand-start", "--multiplication-operator-column", "--multiplication-answer-start", "--multiplication-answer-slots"].forEach((property) => {
      $("multiplication-panel").style.removeProperty(property);
    });
    $("question-answer-card").classList.toggle("long-division-mode", isLongDivision);
    $("question-answer-card").classList.toggle("number-card-mode", isNumberCards);
    $("question-answer-card").classList.toggle("multiplication-mode", isMultiplication);
    document.querySelector(".play-screen .game-area").classList.toggle("multiplication-2x2-layout", isMultiplication2x2);
    $("question-answer-card").classList.toggle("multiplication-2x2-mode", isMultiplication2x2);
    $("question-answer-card").classList.toggle("counting-mode", isCounting);
    $("question-answer-card").classList.toggle("counting1-mode", mode === "counting1");
    $("keypad").classList.toggle("long-division-mode", isLongDivision);
    $("keypad").classList.toggle("number-card-mode", isNumberCards);
    $("keypad").classList.toggle("multiplication-mode", isMultiplication);
    $("keypad").classList.toggle("multiplication-2x2-mode", isMultiplication2x2);
    $("keypad").classList.toggle("counting-mode", isCounting);
    $("keypad").classList.toggle("counting1-mode", mode === "counting1");
    $("long-division-skip-key").disabled = !isLongDivision;
  }
  function resetAnswerCard() {
    cancelWrongAnswerReview();
    $("question-answer-card").querySelectorAll(".time-bonus-fast-label").forEach(node => node.remove());
    $("question-answer-card").className = "question-answer-card";
    $("answer-card").className = "answer-card";
    $("answer-text").textContent = "";
    setGameMode(state.mode);
    setKeypadDisabled(false);
    updateAssistButton();
  }
  function setQuestionCardState(kind = "") {
    $("question-answer-card").querySelector(".time-bonus-fast-label")?.remove();
    $("question-answer-card").className = `question-answer-card${kind ? ` ${kind}` : ""}${state.mode === "longdivision" ? " long-division-mode" : ""}${state.mode === "numbercards" ? " number-card-mode" : ""}${(state.mode === "multiplication" || state.mode === "subtraction" || state.mode === "addition1" || state.mode === "addition2" || state.mode === "subtraction1" || state.mode === "subtraction2") ? " multiplication-mode" : ""}${((state.mode === "multiplication3x2" || state.mode === "multiplication2x2" || state.mode === "multiplication2x2-unguided" || state.mode === "multiplication2x2-zero")) ? " multiplication-2x2-mode" : ""}${(state.mode === "counting1" || state.mode === "counting2") ? " counting-mode" : ""}${state.mode === "counting1" ? " counting1-mode" : ""}`;
  }
  function setProgress() {
    const isRetry = state.phase === "retry";
    const number = isRetry ? state.retrySetPosition : state.initialIndex + 1;
    const total = isRetry ? state.retrySetTotal : ((state.mode === "multiplication3x2" || state.mode === "multiplication2x2" || state.mode === "multiplication2x2-unguided" || state.mode === "multiplication2x2-zero")) ? state.questions.length : 10;
    $("progress-mode").hidden = !isRetry;
    $("progress-badge").classList.toggle("is-retry", isRetry);
    $("progress-count").textContent = `${Math.min(number, total)} / ${total}`;
  }
  let gameplayFontsReadyPromise = null;
  function ensureGameplayFontsReady() {
    if (gameplayFontsReadyPromise) return gameplayFontsReadyPromise;
    if (!document.fonts?.load) return Promise.resolve();
    gameplayFontsReadyPromise = Promise.all([
      document.fonts.load('400 88px "Noto Sans JP"'),
      document.fonts.load('700 76px "Noto Sans JP"'),
      document.fonts.load('900 102px "Noto Sans JP"')
    ]).catch((error) => {
      console.warn("Gameplay font preload failed", error);
    });
    return gameplayFontsReadyPromise;
  }
  ensureGameplayFontsReady();

  function displayQuestion(question, onRevealed = null) {
    cancelWrongAnswerReview();
    // Keep the previous red correction through the blue grading mark and
    // any interim notice; remove it only as the next problem takes over.
    removeMultiplicationCorrectionOverlays();
    const displayStartedAt = performance.now();
    recordVisualDiagnostic("display-question-start", { vehicleIndex: question.vehicleIndex, ...visualVehicleSnapshot(question.vehicleIndex) });
    clearIdleGuide();
    clearRobotDissolveSparkle();
    state.current = question; state.confirmingAnswer = false;
    question.hintUsed = Boolean(question.hintUsed); question.answerRevealed = Boolean(question.answerRevealed);
    question.hadWrong = Boolean(question.hadWrong); question.progressPenalty = Boolean(question.progressPenalty);
    question.assistedCorrect = Boolean(question.assistedCorrect);
    question.resultType = question.resultType || null;
    question.isReview = state.phase === "retry";
    if (question.isReview) question.reviewAttempts = (question.reviewAttempts || 0) + 1;
    // Bind an initial-round question to a vehicle only when it is actually
    // about to be displayed.  This prevents speculative preloads from
    // consuming a challenge slot or leaving a question on the old vehicle.
    if (state.phase === "initial" && question.vehicleChallengePosition === undefined) {
      if (question.vehicleIndex === undefined) question.vehicleIndex = state.currentVehicleIndex;
      state.vehicleChallengeQuestionCount += 1;
      question.vehicleChallengePosition = state.vehicleChallengeQuestionCount;
    }
    assignQuestionVisualContext(question);
    preloadPotentialReward(question);
    const cachedVisual = state.preparedNextQuestionVisual;
    state.preparedNextQuestionVisual = null;
    const preparedVisualReady = cachedVisual && cachedVisual.question === question
      ? Promise.resolve(cachedVisual.prepared)
      : prepareQuestionVisuals(question);
    // Do not reveal the play screen while the tablet/browser is still swapping
    // from its fallback font to Noto Sans JP. This keeps problem digits and
    // number-card instructions visually stable from their first painted frame.
    const visualsReady = Promise.all([preparedVisualReady, ensureGameplayFontsReady()])
      .then(([prepared]) => prepared);
    const runId = state.runId;
    visualsReady.then(async (prepared) => {
      if (!prepared || runId !== state.runId || state.current !== question) return;
      // Keep the old complete scene in place while a vehicle drives away or a
      // robot dissolves.  The next scene has already been decoded by
      // prepareQuestionVisuals, so commitQuestionVisuals can remain atomic.
      const shouldAnimateCharacter = Boolean(prepared.hasCharacter && (currentCharacterNeedsExit(prepared) || $("answer-character").hidden));
      await playCurrentCharacterExit(prepared);
      if (runId !== state.runId || state.current !== question) return;
      await transitionQuestionBackground(prepared);
      recordVisualDiagnostic("display-question-background-ready", { vehicleIndex: question.vehicleIndex, backgroundPath: prepared.backgroundPath, durationMs: Math.round(performance.now() - displayStartedAt) });
      if (runId !== state.runId || state.current !== question) return;
      $("problem-card").textContent = question.kind === "numbercards" || (question.kind === "multiplication" || question.kind === "subtraction" || question.kind === "addition" || question.kind === "basic-subtraction") || question.kind === "multiplication2x2" || question.kind === "counting" ? "" : `${question.dividend} ÷ ${question.divisor}`;
      resetAnswerCard(); setProgress();
      if (state.mode === "longdivision") setupLongDivision(question);
      if (state.mode === "numbercards") setupNumberCards(question);
      if ((state.mode === "multiplication" || state.mode === "subtraction" || state.mode === "addition1" || state.mode === "addition2" || state.mode === "subtraction1" || state.mode === "subtraction2")) setupMultiplication(question);
      if (((state.mode === "multiplication3x2" || state.mode === "multiplication2x2" || state.mode === "multiplication2x2-unguided" || state.mode === "multiplication2x2-zero"))) setupTwoDigitMultiplication(question);
      if ((state.mode === "counting1" || state.mode === "counting2")) setupCounting(question);
      state.energyDisplayOverride = null;
      commitQuestionVisuals(prepared);
      recordVisualDiagnostic("display-question-character-ready", { vehicleIndex: question.vehicleIndex, characterStage: prepared.characterStage || null, durationMs: Math.round(performance.now() - displayStartedAt) });
      renderVehicleProgressUi(question.vehicleIndex, { immediate: true });
      $("incorrect-next-vehicle-notice").hidden = true;
      showScreen("play-screen");
      updateTimeEnergyHourglass();
      recordVisualDiagnostic("display-question-play-screen-visible", { vehicleIndex: question.vehicleIndex, durationMs: Math.round(performance.now() - displayStartedAt) });
      // Stage2/3 keep their current motion. Stage4/5 use the dedicated
      // lightweight summon sequence while preserving the same final placement.
      await playPreparedCharacterEntry(prepared, shouldAnimateCharacter);
      if (runId !== state.runId || state.current !== question) return;
      if (onRevealed) onRevealed();
      startQuestionTimeout();
      state.transitioning = false;
      recordVisualDiagnostic("display-question-transitioning-false", { vehicleIndex: question.vehicleIndex, durationMs: Math.round(performance.now() - displayStartedAt) });
      if (state.phase === "initial" || state.phase === "retry") startBackgroundMusic();
      // Start the per-question bonus clock only after the rendered question is
      // visible and the answer controls have been unlocked.
      question.timeBonusStartedAt = performance.now();
      // Number cards are initially rendered while the next-question transition is
      // locked. Reflect the unlock immediately, independently of hint rendering.
      if (state.mode === "numbercards") renderNumberCards();
      if ((state.mode === "counting1" || state.mode === "counting2")) renderCounting();
      updateAssistButton();
      resumeGameTimer();
      resetIdleGuideTimer();
    });
  }
  function beginRound(mode = state.mode || "normal") {
    stopResultTimer();
    cancelWrongAnswerReview();
    pendingIncorrectNextVehicleVisuals = null;
    $("incorrect-next-vehicle-notice").hidden = true;
    beginRoundTransaction();
    clearRetryAutoStartTimer(); clearIdleGuide();
    stopCollectionTimer();
    state.preparedNextQuestionVisual = null;
    setGameMode(mode); state.runId += 1; $("play-stage").querySelectorAll(".ws2-energy-orb, .ws2-time-hourglass, .reward-sparkle-only").forEach((node) => node.remove()); state.questions = state.mode === "longdivision" ? makeLongDivisionQuestions() : state.mode === "numbercards" ? makeNumberCardQuestions() : ["addition1","addition2","subtraction1","subtraction2"].includes(state.mode) ? makeBasicArithmeticQuestions(state.mode) : state.mode === "subtraction" ? makeSubtractionQuestions() : state.mode === "multiplication" ? makeMultiplicationQuestions() : state.mode === "multiplication3x2" ? makeThreeDigitGuidedMultiplicationQuestions() : (((state.mode === "multiplication3x2" || state.mode === "multiplication2x2" || state.mode === "multiplication2x2-unguided" || state.mode === "multiplication2x2-zero"))) ? makeTwoDigitMultiplicationQuestions(state.mode === "multiplication2x2-unguided", state.mode === "multiplication2x2-zero") : state.mode === "counting1" ? makeCountingQuestions(5) : state.mode === "counting2" ? makeCountingQuestions(10) : makeQuestions(); state.queue = []; state.phase = "initial";
    state.initialIndex = 0; state.initialCorrect = 0; state.missed = []; state.retrySetPosition = 0; state.retrySetTotal = 0; state.vehicleChallengeQuestionCount = 0;
    state.finalElapsedMs = 0; state.confirmingAnswer = false;
    state.sessionUnlocks = [0, 0, 0, 0, 0, 0];
    // A display-only baseline for the result screen. It never feeds back into
    // reward decisions or persisted progress.
    state.resultStartProgress = state.rewardProgress.map((progress) => ({ ...progress }));
    state.sessionResultGets = [];
    state.resultProgressBeforeIncubator = null;
    state.collectionNewVehicleIndexes = new Set();
    state.collectionUsed = false;
    const preparedVehicleIndex = state.preparedInitialVehicleIndex;
    state.currentVehicleIndex = -1; state.correctStreak = 0;
    if (Number.isInteger(preparedVehicleIndex)) {
      state.currentVehicleIndex = preparedVehicleIndex;
      state.currentStage = currentStageForVehicle(preparedVehicleIndex);
      state.preparedInitialVehicleIndex = null;
    } else chooseNextVehicle();
    state.startedAt = 0; state.timerPaused = false; state.timerPausedAt = 0; state.pausedTimerMs = 0; state.transitioning = true;
    // The timer starts only after the first question appears. Clear the previous
    // round's time now so it is never visible in the meantime.
    $("elapsed-time").textContent = formatTime(0);
    displayQuestion(state.questions[0], () => {
      state.startedAt = performance.now();
      startTimer();
    });
  }
  const childEnergyPresentation = Object.freeze({
    "almost-zero": Object.freeze({ label:"ほんのちょっと", multiplier:.2, level:1 }),
    small: Object.freeze({ label:"ちょっと", multiplier:.6, level:2 }),
    medium: Object.freeze({ label:"ふつう", multiplier:1, level:3 }),
    large: Object.freeze({ label:"いっぱい", multiplier:1.6, level:4 })
  });

  function activeLearningSettings() {
    const profileId = profileStore.getActiveProfileId();
    if (!profileId) return { enabledModes:{}, energyMultipliers:{}, dailyTargetCounts:{} };
    try { return profileStore.getProfileLearningSettings(profileId); }
    catch (_) { return { enabledModes:{}, energyMultipliers:{}, dailyTargetCounts:{} }; }
  }

  function normalizedMissionTarget(settings, modeId) {
    // Use the same legacy-phonics fallback as the parent settings screen.
    // Otherwise an untouched Part can look OFF in "おうちの人へ" but fall
    // back to the generic default of 1 in mode selection.
    return parentModeSetting(settings, modeId).target;
  }

  function dailyMissionState() {
    const today = japanDateKey();
    if (qaDailyBonusScenario()) {
      // The QA full-clear preview must not rewrite the real daily mission ledger.
      return { date:today, completedCounts:{}, questRewardLevel:levelSystem.levelAt(profileStore.getPointLedger()?.total || 0) };
    }
    let mission;
    try { mission = profileStore.getDailyMission(); } catch (_) { mission = null; }
    if (!mission || mission.date !== today || !mission.completedCounts || typeof mission.completedCounts !== "object") {
      mission = { date:today, completedCounts:{} };
      try { profileStore.setDailyMission(mission); } catch (_) {}
    }
    return mission;
  }

  function missionOverview() {
    const settings = activeLearningSettings();
    const mission = dailyMissionState();
    const items = parentModeDefinitions.map((mode) => {
      const target = normalizedMissionTarget(settings, mode.id);
      const completed = qaDailyBonusScenario() ? target : Math.max(0, Number(mission.completedCounts?.[mode.id]) || 0);
      const remaining = Math.max(0, target - completed);
      const energyId = childEnergyPresentation[settings.energyMultipliers?.[mode.id]]
        ? settings.energyMultipliers[mode.id]
        : "medium";
      return { ...mode, target, completed, remaining, energyId };
    }).filter((item) => item.target > 0);
    return {
      settings,
      mission,
      items,
      allComplete: items.length > 0 && items.every((item) => item.remaining === 0),
      freePlayEnabled: settings.freePlayEnabled === true,
      freePlayEnergyMode: settings.freePlayEnergyMode === "almost-zero" ? "almost-zero" : "normal"
    };
  }

  // The completion dialog must not be clipped or obscured by the iPad-scaled mode canvas.
  $("mode-select-screen").append($("mode-select-mission-complete"));
  function renderModeSelectMission() {
    // Single source of truth for parent settings and child mode-select labels.
    const modeById = new Map(parentModeDefinitions.map(mode => [mode.id, mode]));
    const overview = missionOverview();
    const freePlayActive = overview.allComplete && overview.freePlayEnabled;
    document.querySelectorAll(".mode-select-choice[data-mode]").forEach((button) => {
      const definition = modeById.get(button.dataset.mode);
      const name = button.querySelector(".mode-select-name");
      if (definition && name) {
        const title = document.createElement("b");
        title.textContent = definition.label;
        name.replaceChildren(title);
        if (definition.detail) {
          const detail = document.createElement("small");
          detail.textContent = definition.detail;
          name.append(detail);
        }
      }
      const item = overview.items.find((entry) => entry.id === button.dataset.mode);
      button.hidden = !item;
      if (!item) return;
      const completed = item.remaining === 0;
      button.disabled = completed && !freePlayActive;
      button.classList.toggle("is-complete", completed);
      button.classList.toggle("is-free-play", freePlayActive);
      const remaining = button.querySelector(".mode-select-remaining");
      remaining.innerHTML = completed
        ? '<strong class="mode-select-done-text">できた！</strong>'
        : `<span class="mode-select-remaining-prefix">あと</span><strong class="mode-select-remaining-number">${item.remaining}</strong><span class="mode-select-remaining-suffix">回</span>`;
      const energy = button.querySelector(".mode-select-energy");
      if (item.energyDisabled) {
        energy.className = "mode-select-energy energy-disabled";
        energy.innerHTML = "<span>なし</span>";
        energy.setAttribute("aria-label", "エネルギーのたまりやすさ なし");
      } else {
        const presentation = childEnergyPresentation[freePlayActive && overview.freePlayEnergyMode === "almost-zero" ? "almost-zero" : item.energyId];
        energy.className = `mode-select-energy energy-level-${presentation.level}`;
        energy.innerHTML = `<i aria-hidden="true"></i><span>${presentation.label}</span>`;
        energy.setAttribute("aria-label", `エネルギーのたまりやすさ ${presentation.label}`);
      }
    });
    const banner = $("mode-select-mission-complete");
    banner.hidden = !overview.allComplete;
    banner.classList.toggle("is-final", overview.allComplete && !overview.freePlayEnabled);
    const questButton = $("quest-bonus-continue");
    const questClaimedToday = questBonusClaimedDate() === japanDateKey();
    const questQaEnabled = qaProgressModeEnabled() && !qaDailyBonusScenario();
    const questAvailable = overview.allComplete && !questClaimedToday && !questQaEnabled;
    // The finished day and profile-specific claim determine visibility.
    // In-flight animation/transaction flags must never hide the earned action.
    const timeState = profileStore.getTimeEnergy();
    const bonusAvailable = overview.allComplete && !questQaEnabled
      && (questAvailable || timeState.balance > 0 || Boolean(timeState.allocation));
    questButton.hidden = !bonusAvailable;
    questButton.textContent = "ボーナスをもらう！";
    questButton.dataset.questReason = !overview.allComplete ? "incomplete"
      : questClaimedToday ? "claimed-today"
      : questQaEnabled ? "qa"
      : "available";
    questButton.dataset.questProfile = profileStore.getActiveProfileId() || "";
    questButton.dataset.questClaimDate = profileStore.getQuestBonusClaimDate() || "";
    // Explicitly distinguish an already-claimed day from a clipped CTA in QA.
    banner.dataset.bonusStatus = !overview.allComplete ? "incomplete"
      : questQaEnabled ? "qa"
      : bonusAvailable ? "claimable" : "already-claimed";
    if (overview.allComplete && !bonusAvailable && !questQaEnabled) {
      questButton.setAttribute("aria-label", "きょうのボーナスはうけとりずみ");
    } else questButton.removeAttribute("aria-label");
  }

  function isModeAvailableForMission(mode) {
    const overview = missionOverview();
    const item = overview.items.find((entry) => entry.id === mode);
    if (!item) return false;
    return (overview.allComplete && overview.freePlayEnabled) || item.remaining > 0;
  }

  // Internal-only completion signal. PR4/PR7 will consume this later.
  // Never persist a second flag: the date-scoped completedCounts is authoritative.
  let activeMissionAttempt = null;
  let lastDailyMissionCompletion = null;
  function beginDailyMissionAttempt(mode) {
    activeMissionAttempt = { mode, date: japanDateKey(), profileId: profileStore.getActiveProfileId() };
    lastDailyMissionCompletion = null;
  }
  function cancelDailyMissionAttempt() { activeMissionAttempt = null; }
  function dailyMissionCompletionTransition(items, completedMode) {
    if (!items.length) return false;
    const before = items.every((item) => item.remaining === 0);
    const item = items.find((entry) => entry.id === completedMode);
    if (!item || before || item.remaining <= 0) return false;
    return items.every((entry) => entry.id === completedMode ? entry.remaining === 1 : entry.remaining === 0);
  }
  function completeDailyMissionRound(mode) {
    const overview = missionOverview();
    const item = overview.items.find((entry) => entry.id === mode);
    const attempt = activeMissionAttempt;
    activeMissionAttempt = null;
    lastDailyMissionCompletion = null;
    if (!attempt || attempt.mode !== mode || attempt.date !== japanDateKey()
      || attempt.profileId !== profileStore.getActiveProfileId()
      || !item || overview.allComplete || item.remaining <= 0) return false;
    const isFinal = dailyMissionCompletionTransition(overview.items, mode);
    const mission = overview.mission;
    mission.completedCounts[mode] = item.completed + 1;
    if (isFinal && !mission.questRewardLevel) mission.questRewardLevel = levelSystem.levelAt(profileStore.getPointLedger()?.total || 0);
    try {
      profileStore.setDailyMission(mission);
    } catch (error) {
      console.error("Daily mission completion could not be saved", error);
      return false;
    }
    if (isFinal) lastDailyMissionCompletion = { date: attempt.date, profileId: attempt.profileId, mode };
    return isFinal;
  }

  function energyPresentationForMode(mode) {
    const settings = activeLearningSettings();
    const overview = missionOverview();
    if (overview.allComplete && overview.freePlayEnabled && overview.freePlayEnergyMode === "almost-zero") return childEnergyPresentation["almost-zero"];
    return childEnergyPresentation[settings.energyMultipliers?.[mode]] || childEnergyPresentation.medium;
  }

  function scaledEnergyGain(baseAmount, mode = state.mode) {
    const amount = Number(baseAmount) || 0;
    if (amount <= 0) return 0;
    return Math.max(1, Math.round(amount * energyPresentationForMode(mode).multiplier));
  }

  function questBonusAvailable() {
    if ((qaProgressModeEnabled() && !qaDailyBonusScenario()) || questBonusSelecting || roundTransaction) return false;
    const today = japanDateKey();
    return missionOverview().allComplete && questBonusClaimedDate() !== today;
  }
  function promptQuestBonusIfAvailable() {
    if (!questBonusAvailable()) return false;
    questBonusSelectionDate = japanDateKey();
    questBonusSelectionProfileId = profileStore.getActiveProfileId();
    const mission = dailyMissionState();
    if (!mission.questRewardLevel) {
      mission.questRewardLevel = levelSystem.levelAt(profileStore.getPointLedger()?.total || 0);
      profileStore.setDailyMission(mission);
    }
    questBonusSelecting = true;
    if (window.MQFusionLab.normalize(savedFusionLab()).invited) void window.MQFusionLabScene.preload();
    void openPhonicsRewardSelection({ quest: true });
    return true;
  }

  function openModeSelect() {
    recordVisualDiagnostic("top-start-tap", visualVehicleSnapshot());
    renderModeSelectMission();
    showFixedScreenWhenReady("mode-select-screen", [], resumeVehicleRequest);
    // Preload the YouTube player while the user is choosing a mode. This makes
    // the subsequent phonics-mode tap the only interaction needed before play.
    preparePhonicsYoutubePlayback();
  }
  function beginDailyBonusFlow() {
    if (dailyBonusFlow || (qaProgressModeEnabled() && !qaDailyBonusScenario()) || !missionOverview().allComplete) return;
    const time = profileStore.getTimeEnergy();
    if (!time.allocation && time.balance <= 0 && !questBonusAvailable()) return;
    dailyBonusFlow = true;
    if (time.allocation || time.balance > 0) {
      void openTimeEnergyAllocation().catch((error) => {
        console.error("Daily time bonus could not be opened", error);
        dailyBonusFlow = false;
        renderModeSelectMission();
      });
    } else finishDailyTimeBonusFlow();
  }
  function finishDailyTimeBonusFlow() {
    if (!dailyBonusFlow) return;
    document.getElementById("phonics-scan-showcase")?.remove();
    if (questBonusAvailable() && promptQuestBonusIfAvailable()) return;
    dailyBonusFlow = false;
    endToModeSelect();
  }
  $("quest-bonus-continue").addEventListener("click", beginDailyBonusFlow);
  function startGameFromGesture(mode) {
    if (!isModeAvailableForMission(mode)) { renderModeSelectMission(); return; }
    if (!acceptQuestStart(mode)) return;
    recordVisualDiagnostic("mode-select-tap", { mode, ...visualVehicleSnapshot() });
    beginDailyMissionAttempt(mode);
    primeBackgroundMusicFromGesture("game"); playStartSound(); audioContext(); preloadFanfareSounds(); beginRound(mode);
  }
  // How a tap on a mode-select button starts each kind of mode. Every launcher
  // checks today's mission and accepts only the first tap by itself.
  const modeLaunchers = Object.freeze({
    "game": (mode) => startGameFromGesture(mode.id),
    "phonics-video": (mode) => showPhonicsIntro(mode.phonicsLesson, mode.id),
    "phonics-words": () => startPhonicsWordMode(),
    "word-lesson": (mode) => startWordLessonMode(mode.id),
    "english-talk": () => startEnglishTalkMode()
  });
  function formatAnswer(answer) { return answer.usedRemainder ? `${answer.quotient}…${answer.remainder}` : String(answer.quotient); }
  function setKeypadDisabled(disabled) { $("keypad").setAttribute("aria-busy", disabled ? "true" : "false"); }
  function updateAssistButton() {
    if (state.mode === "numbercards" || (state.mode === "counting1" || state.mode === "counting2")) {
      $("assist-button").textContent = "ヒントを見る";
      $("assist-button").classList.remove("is-answer");
      $("assist-button").disabled = state.transitioning || state.confirmingAnswer;
      return;
    }
    if (((state.mode === "multiplication3x2" || state.mode === "multiplication2x2" || state.mode === "multiplication2x2-unguided" || state.mode === "multiplication2x2-zero"))) {
      const model = state.multiplication2x2;
      const showAnswer = Boolean(model && model.inputStep >= model.inputOrder.length);
      $("assist-button").textContent = showAnswer ? "答えを見る" : "ヒントを見る";
      $("assist-button").classList.toggle("is-answer", showAnswer);
      $("assist-button").disabled = state.transitioning || state.confirmingAnswer;
      return;
    }
    if ((state.mode === "multiplication" || state.mode === "subtraction" || state.mode === "addition1" || state.mode === "addition2" || state.mode === "subtraction1" || state.mode === "subtraction2")) {
      const model = state.multiplication;
      const showAnswer = Boolean(model && model.hintableIndexes?.every((index) => model.cells[index]));
      $("assist-button").textContent = showAnswer ? "答えを見る" : "ヒントを見る";
      $("assist-button").classList.toggle("is-answer", showAnswer);
      $("assist-button").disabled = state.transitioning || state.confirmingAnswer;
      return;
    }
    const showingAnswer = Boolean(state.current && state.current.hintUsed);
    $("assist-button").textContent = showingAnswer ? "答えを見る" : "ヒントを見る";
    $("assist-button").classList.toggle("is-answer", showingAnswer);
    $("assist-button").disabled = state.transitioning || state.confirmingAnswer;
  }
  function renderInput() {
    if ((state.mode === "counting1" || state.mode === "counting2")) return;
    if (state.mode === "numbercards") { renderNumberCards(); return; }
    if ((state.mode === "multiplication" || state.mode === "subtraction" || state.mode === "addition1" || state.mode === "addition2" || state.mode === "subtraction1" || state.mode === "subtraction2")) { renderMultiplication(); return; }
    if (((state.mode === "multiplication3x2" || state.mode === "multiplication2x2" || state.mode === "multiplication2x2-unguided" || state.mode === "multiplication2x2-zero"))) { renderTwoDigitMultiplication(); return; }
    if (state.mode === "longdivision") { renderLongDivision(); return; }
    if (!state.quotientInput) { $("answer-text").textContent = ""; return; }
    $("answer-text").textContent = state.inputMode === "remainder" ? `${state.quotientInput}…${state.remainderInput || "_"}` : state.quotientInput;
  }
  function setupCounting(question) {
    $("counting-panel").hidden = false;
    state.counting = { hinted: false };
    $("counting-dots").replaceChildren(...Array.from({ length: question.value }, () => {
      const dot = document.createElement("span");
      dot.className = "counting-dot";
      dot.setAttribute("aria-hidden", "true");
      return dot;
    }));
    $("counting-keypad-grid").hidden = false;
    renderCounting();
  }
  function renderCounting() {
    const model = state.counting; if (!model || !state.current) return;
    $("counting-keypad-grid").querySelectorAll(".counting-key").forEach((key) => {
      const number = Number(key.dataset.countingNumber);
      key.classList.toggle("is-hinted", model.hinted && number === state.current.value);
      key.disabled = state.transitioning;
    });
  }
  function inputCountingAnswer(value) {
    if (state.transitioning || !state.current) return;
    noteQuestionActivity();
    if (value === state.current.value) {
      judge({ quotient: value, remainder: 0, usedRemainder: false });
      return;
    }
    state.transitioning = true;
    state.current.resultType = "self_wrong";
    state.current.hadWrong = true;
    setQuestionCardState("wrong");
    playWrongSound();
    const runId = state.runId;
    window.setTimeout(() => {
      if (runId !== state.runId || !state.current) return;
      setQuestionCardState(); state.transitioning = false; renderCounting(); resetIdleGuideTimer();
    }, wrongFeedbackDurationMs);
  }
  function setupLongDivision(question) {
    const slots = String(question.dividend).length;
    state.longDivision = { slots, cells:Array(slots).fill(""), history:[], phase:"quotient", quotientDigits:0, remainderUnused:false };
    $("long-division-divisor").textContent = question.divisor;
    const holder = $("long-division-slots");
    holder.replaceChildren(...Array.from({ length:slots }, () => {
      const cell = document.createElement("span");
      cell.className = "long-division-slot";
      return cell;
    }));
    const dividend = $("long-division-dividend");
    dividend.replaceChildren(...String(question.dividend).split("").map((digit) => {
      const cell = document.createElement("span");
      cell.className = "long-division-digit";
      cell.textContent = digit;
      return cell;
    }));
    $("long-division-panel").style.setProperty("--long-division-line-width", `${54 + slots * 64 + (slots - 1) * 13 + 10}px`);
    renderLongDivision();
  }
  function numberCardPlacements(layout, range) {
    if (layout === "two-across") return [[1, 1], [1, 2]];
    if (layout === "three-across") return [[1, 1], [1, 2], [1, 3]];
    if (layout === "one-column") return Array.from({length:range}, (_, index) => [index + 1, 1]);
    if (layout === "two-by-two") return [[1, 1], [1, 2], [2, 1], [2, 2]];
    if (layout === "dice-five") return [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]];
    if (layout === "two-two-two") return [[1, 1], [1, 2], [2, 1], [2, 2], [3, 1], [3, 2]];
    if (layout === "two-three-two") return [[1, 1], [1, 3], [2, 1], [2, 2], [2, 3], [3, 1], [3, 3]];
    if (layout === "three-two-three") return [[1, 1], [1, 2], [1, 3], [2, 1], [2, 3], [3, 1], [3, 2], [3, 3]];
    if (layout === "three-by-three") return Array.from({length:range}, (_, index) => [Math.floor(index / 3) + 1, index % 3 + 1]);
    return [[1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3], [2, 4], [3, 2], [3, 3], [3, 4]];
  }
  function numberCardGridShape(layout) {
    if (layout === "two-across") return [2, 1];
    if (layout === "three-across") return [3, 1];
    if (layout === "one-column") return [1, 3];
    if (layout === "two-by-two") return [2, 2];
    if (layout === "two-two-two") return [2, 3];
    if (layout === "dice-five" || layout === "two-three-two" || layout === "three-two-three" || layout === "three-by-three") return [3, 3];
    return [4, 3];
  }
  function setupNumberCards(question) {
    const cards = shuffle(Array.from({length:question.range}, (_, index) => index + 1));
    state.numberCards = { range:question.range, layout:question.layout, cards, nextNumber:1, lastCorrectNumber:null, hinted:false, wrongNumber:null };
    const [columns, rows] = numberCardGridShape(question.layout);
    const grid = $("number-card-grid");
    grid.dataset.layout = question.layout;
    grid.style.setProperty("--number-card-columns", columns);
    grid.style.setProperty("--number-card-rows", rows);
    const placements = numberCardPlacements(question.layout, question.range);
    grid.replaceChildren(...cards.map((number, index) => {
      const card = document.createElement("button");
      card.className = "number-card";
      card.type = "button";
      card.dataset.number = String(number);
      const [row, column] = placements[index];
      card.style.gridRowStart = String(row);
      card.style.gridColumnStart = String(column);
      card.textContent = String(number);
      card.setAttribute("aria-label", `${number}`);
      card.addEventListener("click", () => chooseNumberCard(number));
      return card;
    }));
    renderNumberCards();
    speakNumberCardInstruction();
  }
  function renderNumberCards() {
    const model = state.numberCards; if (!model) return;
    $("number-card-grid").querySelectorAll(".number-card").forEach((card) => {
      const number = Number(card.dataset.number);
      const correct = number < model.nextNumber;
      card.classList.toggle("is-correct", correct);
      card.classList.toggle("is-last-correct", correct && number === model.lastCorrectNumber);
      card.classList.toggle("is-hinted", model.hinted && number === model.nextNumber);
      card.classList.toggle("is-wrong", number === model.wrongNumber);
      card.disabled = correct || state.transitioning || number === model.wrongNumber;
    });
  }
  function speakNumberCardInstruction() {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance("1から じゅんばんに おしてね！");
    utterance.lang = "ja-JP"; utterance.rate = .88;
    window.speechSynthesis.speak(utterance);
  }
  function chooseNumberCard(number) {
    const model = state.numberCards;
    if (!model || state.transitioning || number < model.nextNumber) return;
    noteQuestionActivity();
    if (number !== model.nextNumber) {
      state.current.hadWrong = true;
      playWrongSound();
      model.wrongNumber = number;
      renderNumberCards();
      window.setTimeout(() => {
        if (state.numberCards !== model || model.wrongNumber !== number) return;
        model.wrongNumber = null;
        renderNumberCards();
      }, 500);
      return;
    }
    playNumberCardCorrectSound();
    model.hinted = false;
    model.lastCorrectNumber = number;
    model.nextNumber += 1;
    renderNumberCards();
    if (model.nextNumber > model.range) completeNumberCardQuestion();
  }
  function completeNumberCardQuestion() {
    if (state.transitioning || !state.current) return;
    state.transitioning = true; stopQuestionTimeout(); setKeypadDisabled(true); renderNumberCards();
    setQuestionCardState("correct");
    const assistedCorrect = state.phase === "initial" && state.current.hintUsed;
    let reward = null, progression = null;
    state.current.resultType = assistedCorrect ? "hint_correct" : "self_correct";
    if (state.phase === "initial") {
      if (!assistedCorrect) {
        state.initialCorrect += 1;
        if (state.current.hadWrong) state.correctStreak = 0;
        else state.correctStreak += 1;
      }
      progression = progressCollectionForCorrect(state.current);
      reward = progression.reward;
      if (progression.friendshipGain) playProgressGainAnimation({ kind: "friendship", onArrive: () => {
        renderVehicleProgressUi(state.current?.vehicleIndex);
        if (reward) flashFullGauge("friendship");
      } });
      else if (progression.energyGain) playEnergyOrbFlight("blue", () => {
        // Same hold as calculation modes: never show the next stage's empty gauge first.
        if (progression.energyVisual) state.energyDisplayOverride = progression.energyVisual;
        renderVehicleProgressUi();
        if (reward) flashFullGauge();
      });
    }
    if (reward && reward.stage < 5) preloadRewardVisuals(reward.stage, reward.vehicleIndex, reward.kind).catch(() => {});
    playSimpleCorrectSound();
    const runId = state.runId;
    window.setTimeout(() => afterFullGaugeFlash(() => {
      if (runId !== state.runId) return;
      runAnswerTransition(() => {
        if (state.phase === "initial") finishInitialQuestion({ reward, challengeEnds: challengeMustEndAfterCorrect(state.current, reward) });
        else advance();
      });
    }), Math.max(correctFeedbackDurationMs, progressGainTotalDurationMs + rewardSparkleDelayMs + 160, fullGaugeWaitMs(progression, reward)));
  }

  function makeMultiplicationDigits(holder, value) {
    holder.replaceChildren(...String(value).split("").map((digit) => {
      const cell = document.createElement("span");
      cell.className = "multiplication-problem-digit";
      cell.textContent = digit;
      return cell;
    }));
  }
  function calculationInputOrder(resultValue, lowerPlaceCount) {
    const resultDigits = String(resultValue).length;
    const lowerCount = Math.max(0, Math.min(lowerPlaceCount, resultDigits - 1));
    const order = [];
    // Ordinary column results are written from right to left. When the final
    // calculation produces a multi-digit block (for example 10), that block is
    // written as one number from left to right.
    for (let index = resultDigits - 1; index >= resultDigits - lowerCount; index -= 1) order.push(index);
    for (let index = 0; index < resultDigits - lowerCount; index += 1) order.push(index);
    return order;
  }
  function multiplicationInputOrder(multiplicand, product) {
    return calculationInputOrder(product, String(multiplicand).length - 1);
  }
  function twoDigitTotalInputOrder(question) {
    const partial1Places = String(question.partial1).length;
    // The tens partial row is displayed one place to the left.
    const partial2Places = String(question.partial2).length + 1;
    const highestOccupiedPlace = Math.max(partial1Places, partial2Places) - 1;
    return calculationInputOrder(question.product, highestOccupiedPlace);
  }
  function setupMultiplication(question) {
    const answerSlots = String(question.product).length;
    const multiplicandDigits = String(question.multiplicand).length;
    const gridColumns = Math.max(answerSlots, multiplicandDigits + 1);
    const multiplicandStart = gridColumns - multiplicandDigits + 1;
    const operatorColumn = multiplicandStart - 1;
    const answerStart = gridColumns - answerSlots + 1;
    const inputOrder = (question.kind === "addition" || question.kind === "basic-subtraction") ? Array.from({length: answerSlots}, (_, i) => i) : question.kind === "subtraction" ? Array.from({length: answerSlots}, (_, i) => answerSlots - 1 - i) : multiplicationInputOrder(question.multiplicand, question.product);
    const lowerPlaceCount = Math.min(multiplicandDigits - 1, answerSlots - 1);
    state.multiplication = {
      answerSlots, cells: Array(answerSlots).fill(""), history: [],
      inputOrder, inputStep: 0, hinted: false, hintedIndexes: new Set(),
      // Lower-place digits are disclosed in the same order as written input.
      // The final multiplication's one or two leading digits remain hidden.
      hintableIndexes: inputOrder.slice(0, lowerPlaceCount)
    };
    makeMultiplicationDigits($("multiplication-multiplicand"), question.multiplicand);
    makeMultiplicationDigits($("multiplication-multiplier"), question.multiplier);
    const panel = $("multiplication-panel");
    panel.querySelector(".multiplication-operator").textContent = question.kind === "addition" ? "+" : (question.kind === "subtraction" || question.kind === "basic-subtraction") ? "−" : "×";
    $("multiplication-multiplier").style.gridColumn = `${gridColumns - String(question.multiplier).length + 1} / -1`;
    panel.style.setProperty("--multiplication-grid-columns", gridColumns);
    panel.style.setProperty("--multiplication-multiplicand-start", multiplicandStart);
    panel.style.setProperty("--multiplication-operator-column", operatorColumn);
    panel.style.setProperty("--multiplication-answer-start", answerStart);
    panel.style.setProperty("--multiplication-answer-slots", answerSlots);
    $("multiplication-answer-row").replaceChildren(...Array.from({ length: answerSlots }, () => {
      const slot = document.createElement("span");
      slot.className = "multiplication-answer-slot";
      return slot;
    }));
    renderMultiplication();
  }
  function renderMultiplication() {
    const model = state.multiplication; if (!model) return;
    model.cells.forEach((value, index) => {
      const slot = $("multiplication-answer-row").children[index];
      if (!slot) return;
      slot.textContent = value;
      const activeIndex = model.inputOrder[model.inputStep];
      slot.classList.toggle("is-active", index === activeIndex);
      slot.classList.toggle("is-hinted", model.hintedIndexes.has(index));
    });
  }
  function advanceMultiplicationInputStep(model) {
    while (model.inputStep < model.inputOrder.length && model.cells[model.inputOrder[model.inputStep]]) model.inputStep += 1;
  }
  function inputMultiplicationNumber(number) {
    const model = state.multiplication;
    if (!model || model.inputStep >= model.inputOrder.length) return;
    noteQuestionActivity();
    const index = model.inputOrder[model.inputStep];
    model.cells[index] = String(number);
    model.history.push(index);
    model.inputStep += 1;
    advanceMultiplicationInputStep(model);
    model.hinted = false;
    renderMultiplication();
    if (model.inputStep >= model.inputOrder.length) {
      judge({ quotient: Number(model.cells.join("")), remainder: 0, usedRemainder: false });
    }
  }
  function clearMultiplicationInput() {
    const model = state.multiplication;
    if (!model || !model.history.length) return;
    const index = model.history.pop();
    model.cells[index] = "";
    model.inputStep = 0;
    advanceMultiplicationInputStep(model);
    model.hinted = false;
    renderMultiplication();
  }

  function twoDigitRowOrder(multiplicand, value) {
    return multiplicationInputOrder(multiplicand, value);
  }
  function makeTwoDigitSlots(holder, count) {
    holder.replaceChildren(...Array.from({ length: count }, () => {
      const slot = document.createElement("span");
      slot.className = "multiplication-2x2-slot";
      return slot;
    }));
  }
  function setupTwoDigitMultiplication(question) {
    const partial1Text = String(question.partial1);
    const partial2Text = String(question.partial2);
    const totalText = String(question.product);
    const specialZero = state.mode === "multiplication2x2-zero" && question.multiplier % 10 === 0;
    const rows = [
      { key: "partial1", value: specialZero ? totalText : partial1Text, holder: $("multiplication-2x2-partial-1"), order: specialZero ? [totalText.length - 1, ...twoDigitRowOrder(question.multiplicand, question.partial2)] : twoDigitRowOrder(question.multiplicand, question.partial1) },
      { key: "partial2", value: partial2Text, holder: $("multiplication-2x2-partial-2"), order: twoDigitRowOrder(question.multiplicand, question.partial2) },
      { key: "total", value: totalText, holder: $("multiplication-2x2-total"), order: twoDigitTotalInputOrder(question) }
    ];
    rows.forEach((row) => makeTwoDigitSlots(row.holder, row.value.length));
    makeMultiplicationDigits($("multiplication-2x2-multiplicand"), question.multiplicand);
    makeMultiplicationDigits($("multiplication-2x2-multiplier"), question.multiplier);
    $("multiplication-2x2-panel").classList.toggle("is-three-digit", state.mode === "multiplication3x2");
    $("multiplication-2x2-panel").classList.toggle("is-zero-single-row", specialZero);
    $("multiplication-2x2-multiplier").lastElementChild?.classList.toggle("is-special-zero", specialZero);
    const columnEnd = state.mode === "multiplication3x2" ? 6 : 5;
    $("multiplication-2x2-partial-1").style.gridColumn = `${columnEnd - (specialZero ? totalText.length : partial1Text.length)} / ${columnEnd}`;
    $("multiplication-2x2-partial-2").style.gridColumn = `${columnEnd - 1 - partial2Text.length} / ${columnEnd - 1}`;
    $("multiplication-2x2-total").style.gridColumn = `${columnEnd - totalText.length} / ${columnEnd}`;
    const inputOrder = [];
    rows.forEach((row, rowIndex) => { if (specialZero && rowIndex > 0) return; row.order.forEach((cellIndex) => inputOrder.push({ rowIndex, cellIndex })); });
    state.multiplication2x2 = {
      rows: rows.map((row) => ({
        ...row,
        cells: Array(row.value.length).fill(""),
        hintedIndexes: new Set(),
        wrongIndexes: new Set(),
        feedback: null
      })),
      inputOrder, inputStep: 0, history: [], specialZero,
      guideStage: 1,
      shiftGuideVisible: false,
      sumOperatorVisible: false,
      sumTransitionPending: false
    };
    renderTwoDigitMultiplication();
  }
  function renderTwoDigitMultiplication() {
    const model = state.multiplication2x2; if (!model) return;
    const active = model.inputOrder[model.inputStep] || null;
    model.rows.forEach((row, rowIndex) => {
      row.holder.classList.toggle("is-step-wrong", row.feedback === "wrong");
      row.holder.querySelectorAll(".multiplication-2x2-slot").forEach((slot, cellIndex) => {
        slot.textContent = row.cells[cellIndex];
        slot.classList.toggle("is-active", Boolean(active && active.rowIndex === rowIndex && active.cellIndex === cellIndex));
        slot.classList.toggle("is-hinted", row.hintedIndexes.has(cellIndex));
        slot.classList.toggle("is-step-wrong-digit", row.wrongIndexes.has(cellIndex));
        slot.classList.toggle("is-special-zero", model.specialZero && rowIndex === 0 && cellIndex === row.value.length - 1);
        slot.classList.toggle("is-special-zero-wrong", model.specialZero && rowIndex === 0 && row.wrongIndexes.has(cellIndex));
      });
    });
    const operationGuide = $("multiplication-2x2-operation-guide");
    const unguided = state.mode === "multiplication2x2-unguided" || state.mode === "multiplication2x2-zero";
    const isGuidedMultiplicationRow = (model.specialZero && model.inputStep > 0) || (!unguided && (model.guideStage === 1 || model.guideStage === 2 || model.guideStage === 3));
    operationGuide.hidden = !isGuidedMultiplicationRow;
    operationGuide.dataset.stage = model.specialZero ? "tens" : (model.guideStage === 1 ? "ones" : model.guideStage === 3 ? "between" : "tens");
    $("multiplication-2x2-shift-guide").hidden = unguided || !model.shiftGuideVisible;
    const sumOperator = $("multiplication-2x2-sum-operator");
    sumOperator.hidden = unguided || !model.sumOperatorVisible;
    if (!unguided && model.sumOperatorVisible) positionTwoDigitSumOperator();
  }
  function positionTwoDigitSumOperator() {
    const panel = $("multiplication-2x2-panel");
    const partial2 = $("multiplication-2x2-partial-2");
    const operator = $("multiplication-2x2-sum-operator");
    // One full digit column (64px) plus its regular gap (12px) left of the
    // most-significant second partial digit.  Positioning it outside the panel
    // also keeps the three-digit partial-product case inside the card.
    const columnStep = 76;
    operator.style.left = `${panel.offsetLeft + partial2.offsetLeft - columnStep}px`;
    operator.style.top = `${panel.offsetTop + partial2.offsetTop + (partial2.offsetHeight / 2)}px`;
  }
  function playTwoDigitRowCorrectEffect(row) {
    if (!row?.holder) return;
    row.holder.querySelector(".multiplication-2x2-row-sparkles")?.remove();
    const trail = document.createElement("span");
    trail.className = "multiplication-2x2-row-sparkles";
    trail.setAttribute("aria-hidden", "true");
    trail.style.setProperty("--row-spark-distance", `${Math.max(105, row.holder.offsetWidth + 26)}px`);
    for (let index = 0; index < 28; index += 1) {
      const sparkle = document.createElement("i");
      sparkle.style.setProperty("--row-spark-y", `${-8 + (index % 5) * 4}px`);
      sparkle.style.setProperty("--row-spark-delay", `${index * 28}ms`);
      sparkle.style.setProperty("--row-spark-size", `${5 + (index % 4) * 2}px`);
      sparkle.style.setProperty("--row-spark-drift", `${(index % 3 - 1) * 6}px`);
      trail.appendChild(sparkle);
    }
    row.holder.appendChild(trail);
    window.setTimeout(() => trail.remove(), 760);
  }
  function showTwoDigitSecondRowGuides(model) {
    if (!model || model.guideStage !== 3) return;
    model.shiftGuideVisible = true;
    model.guideStage = 2;
    renderTwoDigitMultiplication();
  }
  function checkTwoDigitIntermediateRow(model, rowIndex) {
    if (!model || rowIndex < 0 || rowIndex >= model.rows.length - 1) return;
    const row = model.rows[rowIndex];
    if (row.cells.some((cell) => !cell)) return;
    const wrongIndexes = new Set();
    row.cells.forEach((digit, cellIndex) => {
      if (digit !== row.value[cellIndex]) wrongIndexes.add(cellIndex);
    });
    if (!wrongIndexes.size) {
      row.feedback = null;
      row.wrongIndexes.clear();
      // Keep the upper two-digit outline mounted between the multiplication rows.
      // Stage 3 shows only the upper outline while the lower digit guide switches.
      model.guideStage = rowIndex === 0 ? 3 : 0;
      renderTwoDigitMultiplication();
      playTwoDigitRowCorrectEffect(row);
      if (rowIndex === 0) {
        window.setTimeout(() => {
          if (state.multiplication2x2 !== model) return;
          showTwoDigitSecondRowGuides(model);
        }, 760);
      } else if (rowIndex === 1) {
        // Keep the final addition from starting in the brief interval before
        // the operator appears, so the child always sees why the next row is
        // an addition rather than another multiplication step.
        model.sumTransitionPending = true;
        window.setTimeout(() => {
          if (state.multiplication2x2 !== model) return;
          model.sumOperatorVisible = true;
          model.sumTransitionPending = false;
          renderTwoDigitMultiplication();
        }, 760);
      }
      return;
    }
    row.feedback = "wrong";
    row.wrongIndexes = wrongIndexes;
    if (state.current) {
      state.current.stepCorrectionUsed = true;
      state.current.progressPenalty = true;
    }
    renderTwoDigitMultiplication();
    playWrongSound();
  }
  function advanceTwoDigitMultiplicationStep(model) {
    while (model.inputStep < model.inputOrder.length) {
      const step = model.inputOrder[model.inputStep];
      if (!model.rows[step.rowIndex].cells[step.cellIndex]) break;
      model.inputStep += 1;
    }
  }
  function inputTwoDigitMultiplicationNumber(number) {
    const model = state.multiplication2x2;
    if (!model || model.inputStep >= model.inputOrder.length) return;
    if (model.sumTransitionPending && model.inputOrder[model.inputStep]?.rowIndex === 2) return;
    noteQuestionActivity();
    const step = model.inputOrder[model.inputStep];
    const row = model.rows[step.rowIndex];
    if (model.specialZero && step.rowIndex === 0 && step.cellIndex === row.value.length - 1 && String(number) !== "0") {
      row.wrongIndexes.add(step.cellIndex);
      if (state.current) { state.current.stepCorrectionUsed = true; state.current.progressPenalty = true; }
      renderTwoDigitMultiplication();
      playWrongSound();
      return;
    }
    row.cells[step.cellIndex] = String(number);
    row.wrongIndexes.delete(step.cellIndex);
    const confirmedSpecialZero = model.specialZero && step.rowIndex === 0 && step.cellIndex === row.value.length - 1;
    model.history.push({ ...step });
    model.inputStep += 1;
    advanceTwoDigitMultiplicationStep(model);
    renderTwoDigitMultiplication();
    if (confirmedSpecialZero) {
      const slot = row.holder.children[step.cellIndex];
      if (slot) {
        playTwoDigitRowCorrectEffect({ holder: slot });
        playSimpleCorrectSound();
      }
    }
    if (!model.specialZero && step.rowIndex < model.rows.length - 1 && row.cells.every(Boolean)) {
      checkTwoDigitIntermediateRow(model, step.rowIndex);
    }
    if (model.inputStep >= model.inputOrder.length) {
      const allRowsCorrect = model.specialZero ? model.rows[0].cells.join("") === model.rows[0].value : model.rows.every((currentRow) => currentRow.cells.join("") === currentRow.value);
      const total = Number(model.rows[model.specialZero ? 0 : 2].cells.join(""));
      judge({ quotient: allRowsCorrect ? total : total + 1, remainder: 0, usedRemainder: false });
    }
  }
  function clearTwoDigitMultiplicationInput() {
    const model = state.multiplication2x2;
    if (!model || !model.history.length) return;
    const step = model.history.pop();
    const row = model.rows[step.rowIndex];
    row.cells[step.cellIndex] = "";
    row.wrongIndexes.delete(step.cellIndex);
    model.inputStep = 0;
    advanceTwoDigitMultiplicationStep(model);
    renderTwoDigitMultiplication();
  }
  function fillTwoDigitMultiplicationAnswer(question) {
    const model = state.multiplication2x2; if (!model) return;
    const values = model.specialZero ? [String(question.product), String(question.partial2), String(question.product)] : [String(question.partial1), String(question.partial2), String(question.product)];
    model.rows.forEach((row, rowIndex) => { row.cells = values[rowIndex].split(""); });
    model.inputStep = model.inputOrder.length;
    renderTwoDigitMultiplication();
  }

  function longDivisionQuotient() { return (state.longDivision?.cells || []).filter(Boolean).join(""); }
  function renderLongDivision() {
    const model = state.longDivision; if (!model) return;
    state.quotientInput = longDivisionQuotient();
    const holder = $("long-division-slots");
    model.cells.forEach((value, index) => {
      const slot = holder.children[index];
      const skipped = model.history[index]?.kind === "skip";
      slot.textContent = value;
      slot.classList.toggle("is-active", model.phase === "quotient" && index === model.history.length);
      slot.classList.toggle("is-skipped-or-unused", skipped);
    });
    const remainder = $("long-division-remainder-slot"); remainder.textContent = model.phase === "remainder" ? (state.remainderInput || "") : "";
    remainder.classList.toggle("is-active", model.phase === "remainder");
    remainder.classList.toggle("is-skipped-or-unused", Boolean(model.remainderUnused));
    $("long-division-skip-key").disabled = model.quotientDigits > 0 || model.phase !== "quotient" || model.history.length >= model.slots;
  }
  function longDivisionCompleteQuotient() {
    const model=state.longDivision; return model && model.history.length === model.slots;
  }
  function inputLongDivisionNumber(number) {
    const model=state.longDivision; if (!model) return;
    if (model.phase === "remainder") {
      if (state.remainderInput) return;
      model.remainderUnused=false; state.remainderInput=number; renderLongDivision();
      judge({ quotient:Number(state.quotientInput), remainder:Number(state.remainderInput), usedRemainder:true }); return;
    }
    if (model.history.length >= model.slots) return;
    // MQ-134: a zero before the first quotient digit is not written; it skips the slot like the arrow key.
    if (number === "0" && model.history.length < model.slots - String(state.current.quotient).length && !model.quotientDigits) { skipLongDivisionSlot(); return; }
    model.remainderUnused=false; model.cells[model.history.length]=number; model.history.push({kind:"digit", value:number}); model.quotientDigits += 1;
    if (longDivisionCompleteQuotient()) model.phase="remainder";
    renderLongDivision();
  }
  function skipLongDivisionSlot() {
    const model=state.longDivision; if (!model || model.phase !== "quotient" || model.quotientDigits || model.history.length >= model.slots) return;
    noteQuestionActivity();
    model.remainderUnused=false; model.cells[model.history.length]=""; model.history.push({kind:"skip"});
    if (longDivisionCompleteQuotient()) model.phase="remainder";
    renderLongDivision();
  }
  function clearLongDivisionInput() {
    const model=state.longDivision; if (!model) return;
    if (model.phase === "remainder" && state.remainderInput) { model.remainderUnused=false; state.remainderInput=""; renderLongDivision(); return; }
    if (!model.history.length) return;
    const last=model.history.pop(); model.cells[model.history.length]=""; if (last.kind === "digit") model.quotientDigits -= 1;
    model.phase="quotient"; model.remainderUnused=false; state.remainderInput=""; renderLongDivision();
  }
  function updateAnswerAssistanceHighlight() {
    const isAssisted = Boolean(state.current && (state.current.hintUsed || state.current.answerRevealed));
    $("answer-card").classList.toggle("is-assisted", isAssisted);
    $("long-division-panel").classList.toggle("is-assisted", state.mode === "longdivision" && isAssisted);
  }
  function inputNumber(number) {
    if (state.transitioning) return;
    noteQuestionActivity();
    if ((state.mode === "multiplication" || state.mode === "subtraction" || state.mode === "addition1" || state.mode === "addition2" || state.mode === "subtraction1" || state.mode === "subtraction2")) { inputMultiplicationNumber(number); return; }
    if (((state.mode === "multiplication3x2" || state.mode === "multiplication2x2" || state.mode === "multiplication2x2-unguided" || state.mode === "multiplication2x2-zero"))) { inputTwoDigitMultiplicationNumber(number); return; }
    if (state.mode === "longdivision") { inputLongDivisionNumber(number); return; }
    if (state.current.hintUsed && state.inputMode === "quotient") {
      state.inputMode = "remainder"; state.remainderInput = number;
      renderInput();
      judge({ quotient: Number(state.quotientInput), remainder: Number(state.remainderInput), usedRemainder: true });
      return;
    }
    if (state.inputMode === "quotient") {
      if (state.quotientInput.length >= 2) return;
      if (state.quotientInput === "0") state.quotientInput = "";
      state.quotientInput += number; renderInput(); return;
    }
    if (state.remainderInput) return;
    state.remainderInput = number; renderInput();
    judge({ quotient: Number(state.quotientInput), remainder: Number(state.remainderInput), usedRemainder: true });
  }
  function chooseRemainder() {
    if (!state.quotientInput || state.transitioning) return;
    noteQuestionActivity();
    if (state.mode === "longdivision") { if (!longDivisionCompleteQuotient()) return; state.longDivision.phase="remainder"; state.remainderInput=""; renderLongDivision(); return; }
    state.inputMode = "remainder"; state.remainderInput = ""; renderInput();
  }
  function chooseNoRemainder() {
    if (!state.quotientInput || state.transitioning) return;
    noteQuestionActivity();
    if (state.mode === "longdivision" && !longDivisionCompleteQuotient()) return;
    judge({ quotient: Number(state.quotientInput), remainder: 0, usedRemainder: false });
  }
  function clearInput() {
    if (state.transitioning) return;
    noteQuestionActivity();
    if ((state.mode === "multiplication" || state.mode === "subtraction" || state.mode === "addition1" || state.mode === "addition2" || state.mode === "subtraction1" || state.mode === "subtraction2")) { clearMultiplicationInput(); return; }
    if (((state.mode === "multiplication3x2" || state.mode === "multiplication2x2" || state.mode === "multiplication2x2-unguided" || state.mode === "multiplication2x2-zero"))) { clearTwoDigitMultiplicationInput(); return; }
    if (state.mode === "longdivision") { clearLongDivisionInput(); return; }
    state.inputMode = "quotient"; state.quotientInput = state.current.hintUsed ? String(state.current.quotient) : ""; state.remainderInput = "";
    renderInput();
  }
  function fillLongDivisionQuotient(question) {
    const model=state.longDivision; if (!model) return;
    const digits=String(question.quotient); const blanks=model.slots-digits.length;
    model.cells=Array(blanks).fill("").concat([...digits]);
    model.history=Array.from({length:model.slots}, (_,index) => index < blanks ? {kind:"skip"} : {kind:"digit", value:digits[index-blanks]});
    model.quotientDigits=digits.length; model.phase="remainder"; model.remainderUnused=false; state.quotientInput=digits;
  }

  function questionKey(question) {
    if (question.kind === "numbercards" || (question.kind === "multiplication" || question.kind === "subtraction" || question.kind === "addition" || question.kind === "basic-subtraction") || question.kind === "multiplication2x2") return question.id;
    return `${question.dividend}/${question.divisor}`;
  }
  function makeReviewQuestion(question) {
    return { ...question, hintUsed: false, hadWrong: false, stepCorrectionUsed: false, progressPenalty: Boolean(question.progressPenalty || question.hintUsed || question.hadWrong || question.answerRevealed || question.stepCorrectionUsed), answerRevealed: false, assistedCorrect: false, resultType: null, isReview: true };
  }
  function enqueueReview(target, question) {
    const key = questionKey(question);
    if (!target.some((item) => questionKey(item) === key)) target.push(makeReviewQuestion(question));
  }
  function useHint() {
    if (state.transitioning || !state.current) return;
    if ((state.mode === "counting1" || state.mode === "counting2")) {
      state.current.hintUsed = true;
      state.counting.hinted = true;
      renderCounting();
      return;
    }
    if (state.mode === "numbercards") {
      state.current.hintUsed = true;
      state.numberCards.hinted = true;
      renderNumberCards();
      return;
    }
    if (((state.mode === "multiplication3x2" || state.mode === "multiplication2x2" || state.mode === "multiplication2x2-unguided" || state.mode === "multiplication2x2-zero"))) {
      const model = state.multiplication2x2;
      const step = model?.inputOrder[model.inputStep];
      if (model?.sumTransitionPending && step?.rowIndex === 2) return;
      state.current.hintUsed = true;
      if (!step) {
        if (state.current.isReview || state.phase === "retry") revealAnswer(); else openAnswerConfirmation();
        return;
      }
      const row = model.rows[step.rowIndex];
      row.cells[step.cellIndex] = row.value[step.cellIndex];
      row.hintedIndexes.add(step.cellIndex);
      row.wrongIndexes.delete(step.cellIndex);
      model.inputStep += 1;
      advanceTwoDigitMultiplicationStep(model);
      renderTwoDigitMultiplication();
      if (step.rowIndex < model.rows.length - 1 && row.cells.every(Boolean)) checkTwoDigitIntermediateRow(model, step.rowIndex);
      updateAssistButton();
      return;
    }
    if ((state.mode === "multiplication" || state.mode === "subtraction" || state.mode === "addition1" || state.mode === "addition2" || state.mode === "subtraction1" || state.mode === "subtraction2")) {
      state.current.hintUsed = true;
      const model = state.multiplication;
      const nextHintIndex = model.hintableIndexes.find((index) => !model.cells[index]);
      if (nextHintIndex === undefined) {
        if (state.current.isReview || state.phase === "retry") revealAnswer(); else openAnswerConfirmation();
        return;
      }
      model.cells[nextHintIndex] = String(state.current.product)[nextHintIndex];
      model.hintedIndexes.add(nextHintIndex);
      model.hinted = true;
      advanceMultiplicationInputStep(model);
      renderMultiplication();
      updateAssistButton();
      return;
    }
    state.current.hintUsed = true;
    $("answer-bubble").hidden = true;
    if (state.phase === "initial") enqueueReview(state.missed, state.current);
    if (state.mode === "longdivision") { fillLongDivisionQuotient(state.current); state.remainderInput=""; }
    else { state.quotientInput = String(state.current.quotient); state.remainderInput = ""; state.inputMode = "quotient"; }
    renderInput(); updateAnswerAssistanceHighlight(); updateAssistButton();
  }
  function openAnswerConfirmation() {
    state.confirmingAnswer = true; setKeypadDisabled(true); updateAssistButton();
    $("answer-confirm").hidden = false; $("answer-confirm-back").focus();
  }
  function closeAnswerConfirmation() {
    if (!state.confirmingAnswer) return;
    state.confirmingAnswer = false; $("answer-confirm").hidden = true; setKeypadDisabled(false); updateAssistButton();
    $("assist-button").focus();
  }
  function openQuitConfirmation() {
    if (state.transitioning || state.confirmingQuit) return;
    state.confirmingQuit = true;
    pauseGameTimer();
    stopQuestionTimeout();
    setKeypadDisabled(true);
    $("quit-confirm").hidden = false;
    $("quit-confirm-continue").focus();
  }
  function closeQuitConfirmation() {
    if (!state.confirmingQuit) return;
    state.confirmingQuit = false;
    $("quit-confirm").hidden = true;
    setKeypadDisabled(false);
    resumeGameTimer();
    if (state.current && (state.phase === "initial" || state.phase === "retry") && !state.transitioning) startQuestionTimeout();
    $("quit-button").focus();
  }
  function confirmQuitToModeSelect() {
    if (!state.confirmingQuit) return;
    state.confirmingQuit = false;
    $("quit-confirm").hidden = true;
    endToModeSelect();
  }
  function formatRevealedAnswer(question) {
    return question.remainder === 0 ? `${question.quotient}（あまりなし）` : `${question.quotient}…${question.remainder}`;
  }
  function renderRevealedAnswer(question) {
    if (((state.mode === "multiplication3x2" || state.mode === "multiplication2x2" || state.mode === "multiplication2x2-unguided" || state.mode === "multiplication2x2-zero"))) { fillTwoDigitMultiplicationAnswer(question); return; }
    if ((state.mode === "multiplication" || state.mode === "subtraction" || state.mode === "addition1" || state.mode === "addition2" || state.mode === "subtraction1" || state.mode === "subtraction2")) {
      const model = state.multiplication;
      if (model) {
        model.cells = String(question.product).split("");
        model.inputStep = model.inputOrder.length;
        renderMultiplication();
      }
      return;
    }
    if (state.mode === "longdivision") {
      fillLongDivisionQuotient(question);
      state.remainderInput = question.remainder ? String(question.remainder) : "";
      state.longDivision.remainderUnused = question.remainder === 0;
      renderLongDivision();
      return;
    }
    const answerCard = $("answer-card"), answerText = $("answer-text");
    answerCard.classList.remove("is-revealed-no-remainder");
    if (question.remainder !== 0) { answerText.textContent = formatRevealedAnswer(question); return; }
    answerCard.classList.add("is-revealed-no-remainder");
    answerText.replaceChildren(document.createTextNode(String(question.quotient)), Object.assign(document.createElement("span"), {
      className: "answer-no-remainder", textContent: "（あまりなし）"
    }));
  }
  function revealAnswer() {
    if (!state.current || state.transitioning) return;
    stopQuestionTimeout();
    const question = state.current, isReview = question.isReview || state.phase === "retry";
    state.confirmingAnswer = false; $("answer-confirm").hidden = true;
    question.answerRevealed = true; question.resultType = "answer_revealed"; state.transitioning = true;
    state.quotientInput = String(question.quotient); state.remainderInput = String(question.remainder);
    setQuestionCardState();
    $("answer-card").className = "answer-card";
    renderRevealedAnswer(question); updateAnswerAssistanceHighlight(); setKeypadDisabled(true); updateAssistButton();
    if (!isReview) {
      enqueueReview(state.missed, question);
      state.correctStreak = 0;
      if (!isFinalInitialQuestion()) startNextVehicleChallenge();
    }
    const runId = state.runId;
    window.setTimeout(() => { if (runId === state.runId) advance(); }, revealedAnswerDurationMs);
  }
  function useAssist() {
    if (state.transitioning || state.confirmingAnswer || !state.current) return;
    noteQuestionActivity();
    if (state.mode === "numbercards" || (state.mode === "counting1" || state.mode === "counting2") || (state.mode === "multiplication" || state.mode === "subtraction" || state.mode === "addition1" || state.mode === "addition2" || state.mode === "subtraction1" || state.mode === "subtraction2") || ((state.mode === "multiplication3x2" || state.mode === "multiplication2x2" || state.mode === "multiplication2x2-unguided" || state.mode === "multiplication2x2-zero"))) { useHint(); return; }
    if (!state.current.hintUsed) { useHint(); return; }
    if (state.current.isReview || state.phase === "retry") revealAnswer(); else openAnswerConfirmation();
  }

  let playGaugeFrame = null, playGaugeIdentity = null;
  function renderVehicleProgressUi(vehicleIndex = state.current?.vehicleIndex ?? state.currentVehicleIndex, { immediate = false } = {}) {
    if (playGaugeFrame !== null) cancelAnimationFrame(playGaugeFrame);
    if (immediate) [$("friendship-progress"), $("energy-progress")].forEach((panel) => panel.classList.remove("is-gauge-full"));
    playGaugeFrame = null;
    const root = $("vehicle-progress-ui"), friendship = $("friendship-progress"), energy = $("energy-progress");
    const progress = vehicleProgress(vehicleIndex);
    const frozen = state.energyDisplayOverride?.vehicleIndex === vehicleIndex && state.energyDisplayOverride.freezeEvolution;
    const playMedal = $("play-master-medal");
    updateEgg($("play-stage"), "play-egg", vehicleIndex, progress.egg && !frozen);
    playMedal.hidden = frozen || !progress.masterMedal;
    if (progress.egg) playMedal.hidden = false;
    if (!playMedal.hidden) {
      playMedal.src = masterMedalArtworkPath(vehicleIndex);
      playMedal.alt = `${vehicles[vehicleIndex].nameJa}のマスターメダル`;
    }
    root.hidden = !progress.discovered;
    const hourglass = $("ws2-time-hourglass");
    if (hourglass) hourglass.hidden = root.hidden;
    const showHearts = !progress.friendly
      || (state.energyDisplayOverride?.vehicleIndex === vehicleIndex && Boolean(state.energyDisplayOverride.friendshipComplete));
    friendship.hidden = !progress.discovered || !showHearts;
    energy.hidden = !progress.discovered || showHearts;
    if (!progress.discovered || showHearts) playGaugeIdentity = null;
    if (!progress.discovered) return;
    $("friendship-hearts").querySelectorAll(".friendship-heart").forEach((heart, index) => {
      heart.classList.toggle("is-filled", index >= 5 - progress.friendship);
    });
    if (showHearts) return;
    const visualEnergy = state.energyDisplayOverride?.vehicleIndex === vehicleIndex ? state.energyDisplayOverride : null;
    const needed = visualEnergy?.required ?? (requiredEnergyForProgress(progress));
    const currentEnergy = visualEnergy?.energy ?? activeEnergy(progress);
    const capsule = $("energy-capsule");
    capsule.style.setProperty("--capsule-height", `${energyCapsuleHeight(needed)}px`);
    const fill = $("energy-fill"), current = $("energy-current");
    const identity = vehicleIndex + ":" + needed;
    const previous = Number(current.textContent);
    const target = Math.max(0, Math.min(needed, currentEnergy));
    fill.style.transition = "none";
    $("energy-required").textContent = String(needed);
    const paint = value => {
      const visible = Math.round(value);
      fill.style.height = (needed > 0 ? visible / needed * 100 : 0) + "%";
      current.textContent = String(visible);
    };
    if (immediate || playGaugeIdentity !== identity || !Number.isFinite(previous) || previous >= target) {
      paint(target);
    } else {
      const start = performance.now();
      const tick = now => {
        const ratio = Math.min(1, (now - start) / gaugeFillDurationMs);
        paint(previous + (target - previous) * ratio);
        playGaugeFrame = ratio < 1 ? requestAnimationFrame(tick) : null;
      };
      paint(previous);
      playGaugeFrame = requestAnimationFrame(tick);
    }
    playGaugeIdentity = identity;
  }
  function showProgressSpeechBubbleForCurrentQuestion(vehicleIndex) {
    const question = state.current;
    if (!question || question.vehicleIndex !== vehicleIndex || question.isReview || question.hintUsed || question.stepCorrectionUsed || question.answerRevealed) return;
    const spec = progressSpeechBubbleSpec(vehicleIndex);
    if (!spec || spec.stage !== question.answerStage) return;
    const bubble = $("answer-bubble");
    const character = $("answer-character");
    if (!bubble || !character) return;
    positionAnswerBubble(bubble, spec.stage, character);
    const reveal = () => {
      if (state.current !== question) return;
      const currentSpec = progressSpeechBubbleSpec(vehicleIndex);
      if (!currentSpec || currentSpec.stage !== question.answerStage || question.hintUsed || question.stepCorrectionUsed || question.answerRevealed) return;
      bubble.style.visibility = "";
      bubble.hidden = false;
    };
    preloadDecodedImage(spec.path)
      .then(() => decodeImageElement(bubble, spec.path))
      .then(reveal)
      .catch(() => {});
  }

  // Sparkle the gauge that just became full, once its last units are painted.
  function flashFullGauge(kind = "energy") {
    const runId = state.runId, question = state.current;
    window.setTimeout(() => {
      if (runId !== state.runId || question !== state.current) return;
      const panel = $(kind === "friendship" ? "friendship-progress" : "energy-progress");
      panel.classList.remove("is-gauge-full");
      void panel.offsetWidth;
      panel.classList.add("is-gauge-full");
      state.gaugeFlashUntil = performance.now() + fullGaugeFlashDurationMs;
    }, kind === "friendship" ? 0 : gaugeFillDurationMs);
  }
  // A slow device may start the sparkle late; never cut it short.
  function afterFullGaugeFlash(step) {
    const remaining = state.gaugeFlashUntil - performance.now();
    if (remaining > 0) window.setTimeout(step, remaining);
    else step();
  }
  // From the correct answer until a full gauge has sparkled for its whole hold.
  function fullGaugeWaitMs(progression, reward) {
    if (!reward || !(progression?.friendshipGain || progression?.energyGain)) return 0;
    return progressGainTotalDurationMs + (progression.friendshipGain ? 0 : rewardSparkleDelayMs + gaugeFillDurationMs) + fullGaugeFlashDurationMs;
  }
  function playProgressGainAnimation({ kind, amount = null, completed = false, holdDurationMs = progressGainHoldDurationMs, onArrive = null, onComplete = null, sparkleOnly = false, flightDurationMs = progressGainAnimationDurationMs }) {
    const visualRun = state.runId;
    const visualQuestion = state.current;
    // Each gain owns its own element so a time bonus can overlap the normal
    // energy gain without replacing it midway through its flight.
    const gain = document.createElement("div");
    gain.className = "progress-gain-fly";
    gain.setAttribute("aria-hidden", "true");
    $("play-stage").appendChild(gain);
    const stage = $("play-stage");
    const source = document.querySelector(".answer-mark") || document.querySelector(".question-answer-card");
    let target = kind === "friendship" ? $("friendship-progress") : sparkleOnly ? (kind === "time-bonus" ? ensureTimeEnergyHourglass() : $("answer-character")) : $("energy-capsule");
    if (sparkleOnly && kind === "energy") target = stage.querySelector(".play-egg") || target;
    const stageRect = stage.getBoundingClientRect();
    const sourceRect = source?.getBoundingClientRect();
    const targetRect = target?.getBoundingClientRect();
    const scale = stageRect.width / stageCanvasWidth || 1;
    let dx = -875, dy = -150, waveAmplitude = 46;
    if (sourceRect && targetRect && scale > 0) {
      // Start just outside the lower-left of the correct mark, rather than
      // from its centre, so the gain visibly flies out toward the progress UI.
      let startX = (sourceRect.left + sourceRect.width * 0.14 - stageRect.left) / scale;
      let startY = (sourceRect.top + sourceRect.height * 0.78 - stageRect.top) / scale;
      if (sparkleOnly) {
        // Anchor the visible particle cluster (not its invisible heart glyph)
        // at the red circle's left edge, on the upper side of the keypad.
        const circle = getComputedStyle(source, "::before");
        const circleWidth = parseFloat(circle.width) || Math.min(sourceRect.width / scale * .42, 260);
        const border = parseFloat(circle.borderLeftWidth) || 0;
        const radius = circleWidth / 2 + (circle.boxSizing === "border-box" ? 0 : border);
        startX = (sourceRect.left + sourceRect.width / 2 - stageRect.left) / scale - radius;
        startY = (sourceRect.top + sourceRect.height / 2 - stageRect.top) / scale;
      }
      const endX = (targetRect.left + targetRect.width / 2 - stageRect.left) / scale;
      const endY = (targetRect.top + targetRect.height * (sparkleOnly && kind === "energy" ? (target.classList.contains("play-egg") ? .5 : characterAbsorptionY(target.dataset.answerStage)) : .5) - stageRect.top) / scale;
      gain.style.left = `${startX}px`;
      gain.style.top = `${startY}px`;
      dx = endX - startX;
      dy = endY - startY;
      waveAmplitude = Math.max(34, Math.min(58, Math.abs(dy) * 0.16 + 34));
      gain.style.setProperty("--gain-translate-x", `${dx}px`);
      gain.style.setProperty("--gain-translate-y", `${dy}px`);
    }
    gain.textContent = sparkleOnly ? "♥" : kind === "friendship" ? "♥" : kind === "time-bonus" ? timeBonusConfig.label : `+${amount}`;
    if (sparkleOnly) gain.classList.add("reward-sparkle-only", kind === "time-bonus" ? "pink" : "blue");
    gain.classList.toggle("is-heart", kind === "friendship");
    gain.classList.toggle("is-time-bonus", kind === "time-bonus");
    const sparkleTrail = document.createElement("span");
    sparkleTrail.className = "progress-gain-sparkle-trail";
    sparkleTrail.setAttribute("aria-hidden", "true");
    // Scatter the sparkles with a small deterministic hash instead of rows /
    // lanes. This keeps the trail visually random while remaining stable for
    // the duration of each flight.
    for (let index = 0; index < 60; index += 1) {
      const sparkle = document.createElement("i");
      const hash = (seed) => {
        const value = Math.sin((index + 1) * seed) * 43758.5453123;
        return value - Math.floor(value);
      };
      const nearOrigin = index % 5 < 2;
      const x = nearOrigin
        ? 2 + Math.pow(hash(12.9898), 1.65) * 74
        : 18 + Math.pow(hash(12.9898), 0.72) * 268;
      const y = -78 + hash(78.233) * 156;
      const size = 5 + hash(39.425) * 14;
      const delay = -(hash(91.117) * 620);
      const driftX = 18 + hash(51.913) * 34;
      const driftY = -18 + hash(27.631) * 34;
      sparkle.style.setProperty("--spark-x", `${x.toFixed(1)}px`);
      sparkle.style.setProperty("--spark-y", `${y.toFixed(1)}px`);
      sparkle.style.setProperty("--spark-size", `${size.toFixed(1)}px`);
      sparkle.style.setProperty("--spark-delay", `${delay.toFixed(0)}ms`);
      sparkle.style.setProperty("--spark-drift-x", `${driftX.toFixed(1)}px`);
      sparkle.style.setProperty("--spark-drift-y", `${driftY.toFixed(1)}px`);
      sparkle.style.setProperty("--spark-duration", `${(460 + hash(63.719) * 430).toFixed(0)}ms`);
      sparkleTrail.appendChild(sparkle);
    }
    gain.appendChild(sparkleTrail);
    if (sparkleOnly) {
      // The heart's trail sits to the right of its glyph; center its same
      // 60 particles on the flight anchor for the glyph-free reward.
      sparkleTrail.style.left = "-145px";
      sparkleTrail.style.top = "0";
    }
    void gain.offsetWidth;
    // Keep the gain beside the correct mark long enough to be recognised,
    // then send it to the shared left-side progress panel.
    let arrived = false;
    let fallbackTimer = null;
    let flightAnimation = null;
    const arrive = () => {
      if (arrived) return;
      arrived = true;
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      if (sparkleOnly && (visualRun !== state.runId || visualQuestion !== state.current || !$("play-screen").classList.contains("active"))) { gain.remove(); return; }
      if (sparkleOnly && kind === "energy") {
        // Only ordinary energy can trigger the character flash. Clear it
        // after its animation so later hourglass layout changes cannot replay it.
        target.classList.remove("ws2-energy-absorbed");
        void target.offsetWidth;
        target.classList.add("ws2-energy-absorbed");
        window.setTimeout(() => target.classList.remove("ws2-energy-absorbed"), 400);
      }
      if (onArrive) onArrive();
      else renderVehicleProgressUi();
      if (completed) flashFullGauge();
      window.setTimeout(() => { gain.remove(); if (onComplete) onComplete(); }, progressGainCleanupDurationMs);
    };
    const startFlight = () => {
      if (sparkleOnly && (visualRun !== state.runId || visualQuestion !== state.current || !$("play-screen").classList.contains("active"))) { gain.remove(); return; }
      gain.classList.add("is-flying");
      if (typeof gain.animate === "function") {
        const frames = Array.from({ length: 33 }, (_, index) => {
          const t = index / 32;
          // Constant forward progress prevents the object from ever pausing at
          // the wave crest/trough. One gentle sine wave is layered over that
          // uninterrupted right-to-left movement.
          const x = dx * t;
          const y = dy * t + Math.sin(t * Math.PI * 2) * waveAmplitude;
          const scaleValue = 1 - 0.78 * t;
          const opacity = t < 0.72 ? 1 : Math.max(0, 1 - (t - 0.72) / 0.28);
          return {
            offset: t,
            opacity,
            transform: `translate(${x}px,${y}px) scale(${scaleValue})`
          };
        });
        flightAnimation = gain.animate(frames, {
          duration: flightDurationMs,
          easing: "linear",
          fill: "forwards"
        });
        flightAnimation.finished.then(arrive, arrive);
      }
      fallbackTimer = window.setTimeout(arrive, flightDurationMs + 120);
    };
    if (holdDurationMs > 0) window.setTimeout(startFlight, holdDurationMs);
    else window.requestAnimationFrame(startFlight);
  }
  // WS2 PR6: visual-only flights. Reward calculations and round commits stay independent.
  function characterAbsorptionY(stage) { return Number(stage) <= 2 ? .5 : .36; }
  function makeTimeEnergyHourglass() {
    const node = document.createElement("div");
    node.className = "ws2-time-hourglass";
    const icon = document.createElement("span");
    icon.className = "time-energy-icon";
    icon.textContent = "⌛";
    const count = document.createElement("span");
    count.className = "time-energy-count";
    node.append(icon, count);
    return node;
  }
  function setTimeEnergyCount(node, amount) {
    const count = node.querySelector(".time-energy-count");
    count.textContent = amount > 0 ? String(amount) : "";
    node.setAttribute("aria-label", "タイムボーナス " + amount);
  }
  function ensureTimeEnergyHourglass() {
    let node = $("ws2-time-hourglass");
    if (!node) {
      node = makeTimeEnergyHourglass();
      node.id = "ws2-time-hourglass";
      $("play-stage").appendChild(node);
    }
    const panel = $("vehicle-progress-ui");
    const stage = $("play-stage");
    const scale = stage.getBoundingClientRect().width / stageCanvasWidth || 1;
    node.hidden = panel.hidden;
    node.style.top = "8px";
    const medal = $("play-master-medal");
    if (medal) medal.style.top = (132 + panel.getBoundingClientRect().height / scale + 12) + "px";
    return node;
  }
  function updateTimeEnergyHourglass(pendingVisual = 0, pulse = false) {
    const node = ensureTimeEnergyHourglass();
    node.style.setProperty("--time-count-font-size", getComputedStyle($("progress-count")).fontSize);
    const balance = profileStore.getTimeEnergy().balance || 0;
    setTimeEnergyCount(node, Math.max(0, balance + (roundTransaction?.timeEnergyAmount || 0) - pendingVisual));
    if (pulse) {
      node.classList.remove("ws2-energy-absorbed");
      void node.offsetWidth;
      node.classList.add("ws2-energy-absorbed");
    }
    return node;
  }
  // All calculation reward flights use the existing heart particle and motion engine.
  function playEnergyOrbFlight(kind, onArrive = null) {
    playProgressGainAnimation({
      kind: kind === "pink" ? "time-bonus" : "energy",
      sparkleOnly: true, holdDurationMs: kind === "blue" ? rewardSparkleDelayMs : 0,
      flightDurationMs: kind === "pink" ? pinkFlightDurationMs : progressGainAnimationDurationMs, onArrive
    });
  }
  function showTimeBonusFastLabel() {
    const card = $("question-answer-card");
    const mark = card.querySelector(".answer-mark");
    if (!mark || !card.classList.contains("correct")) return;
    card.querySelectorAll(".time-bonus-fast-label").forEach(node => node.remove());
    const label = document.createElement("span");
    label.className = "time-bonus-fast-label";
    label.textContent = "はやい！";
    label.style.setProperty("--time-count-font-size", getComputedStyle($("progress-count")).fontSize);
    card.append(label);
  }
  function timeBonusAnswerDigits(question) {
    if ((question.kind === "multiplication" || question.kind === "subtraction" || question.kind === "addition" || question.kind === "basic-subtraction") || question.kind === "multiplication2x2") return String(question.product).length;
    return String(question.quotient).length + (question.remainder === 0 ? 0 : String(question.remainder).length);
  }
  function twoDigitMultiplicationInputCellCount(question) {
    if (!question || question.kind !== "multiplication2x2") return 0;
    return String(question.partial1).length + String(question.partial2).length + String(question.product).length;
  }
  function getTimeBonusForCorrect(question = state.current) {
    if (!timeBonusConfig.enabled || state.phase !== "initial" || !question || question.isReview) return null;
    if (!timeBonusConfig.modes.includes(state.mode) || question.hintUsed || question.hadWrong || question.answerRevealed || question.progressPenalty) return null;
    const progress = vehicleProgress(question.vehicleIndex ?? state.currentVehicleIndex);
    if (!progress.friendly || isBeastEnergyFull(progress)) return null;
    const answerDigits = timeBonusAnswerDigits(question);
    const inputCellCount = twoDigitMultiplicationInputCellCount(question);
    const limitMs = question.kind === "multiplication2x2"
      ? inputCellCount * 2000
      : timeBonusConfig.limitMsByAnswerDigits[answerDigits];
    const startedAt = Number(question.timeBonusStartedAt);
    const elapsedMs = performance.now() - startedAt;
    if (!limitMs || !Number.isFinite(startedAt) || startedAt <= 0) return null;
    if (question.kind === "multiplication2x2" ? elapsedMs >= limitMs : elapsedMs > limitMs) return null;
    return { amount: timeBonusConfig.amount, answerDigits, inputCellCount, limitMs, elapsedMs };
  }
  const acquisitionDefinitions = Object.freeze({
    vehicle_discovered: Object.freeze({ rewardStage: 1, rewardKind: "discovery", displayForm: "vehicle", endsChallenge: false }),
    friendship_complete: Object.freeze({ rewardStage: 1, rewardKind: "friendship", displayForm: "vehicle", endsChallenge: true }),
    robot: Object.freeze({ rewardStage: 2, rewardKind: "evolution", displayForm: "robot", endsChallenge: true }),
    super_robot: Object.freeze({ rewardStage: 3, rewardKind: "evolution", displayForm: "super_robot", endsChallenge: true }),
    super_robot_equipped: Object.freeze({ rewardStage: 4, rewardKind: "evolution", displayForm: "super_robot_equipped", endsChallenge: true }),
    master_medal: Object.freeze({ rewardStage: 5, rewardKind: "evolution", displayForm: "master_medal", endsChallenge: true })
  });
  function addCompletedRewardToSession(reward) {
    // Session GET rendering only. Persistence is committed before this is called.
    if (!reward?.isNew) return;
    const key = `${reward.vehicleIndex}:${reward.stage}:${reward.kind}`;
    if (!state.sessionResultGets.some((item) => `${item.vehicleIndex}:${item.stage}:${item.kind}` === key)) state.sessionResultGets.push({ ...reward });
    state.collectionNewVehicleIndexes.add(reward.vehicleIndex);
  }
  function recordCommittedAcquisition({ vehicleIndex, acquisitionType, source, definition }) {
    // QA, migration, fallback, and UI replay never invoke commitAcquisition.
    if (qaProgressModeEnabled()) return;
    const vehicle = vehicles[vehicleIndex];
    if (!vehicle) return;
    const acquisition = {
        vehicleId: vehicle.stem,
        mode: state.mode,
        source,
        acquisitionType,
        displayForm: definition.displayForm,
        displayStage: currentStageForVehicle(vehicleIndex)
      };
    if (roundTransaction) { roundTransaction.acquisitionHistory.push(acquisition); return; }
    try { profileStore.appendAcquisitionHistory(acquisition); } catch (_) {}
  }
  function commitAcquisition({ vehicleIndex, acquisitionType, stage, source = "normal" }) {
    const definition = acquisitionDefinitions[acquisitionType];
    const progress = vehicleProgress(vehicleIndex);
    if (!definition || definition.rewardStage !== stage || !progress) return null;
    if (acquisitionType === "vehicle_discovered") {
      if (progress.discovered) return null;
      progress.discovered = true; progress.stage = 2; progress.friendship = 0; progress.friendly = false; progress.energy = 0;
    } else if (acquisitionType === "friendship_complete") {
      if (!progress.discovered || progress.friendly || progress.friendship < 5) return null;
      progress.friendship = 5; progress.friendly = true;
      state.sessionUnlocks[1] += 1;
    } else {
      const expectedStage = stage;
      if (!progress.friendly || progress.masterMedal || progress.stage !== expectedStage) return null;
      progress.energy = 0;
      if (acquisitionType === "master_medal") progress.masterMedal = true;
      else progress.stage += 1;
      state.sessionUnlocks[stage] += 1;
    }
    if (vehicleIndex === state.currentVehicleIndex) state.currentStage = currentStageForVehicle(vehicleIndex);
    const reward = { stage, vehicleIndex, isNew: true, kind: definition.rewardKind, endsChallenge: definition.endsChallenge };
    recordCommittedAcquisition({ vehicleIndex, acquisitionType, source, definition });
    addCompletedRewardToSession(reward);
    saveCollectionProgress();
    return reward;
  }
  function saveCollectionProgress() {
    saveRewardProgress();
    syncCollectionFromRewardProgress();
  }
  function completeEnergyStage(progress, vehicleIndex, source = "normal") {
    const stage = progress.stage;
    const acquisitionType = ({ 2: "robot", 3: "super_robot", 4: "super_robot_equipped", 5: "master_medal" })[stage];
    return acquisitionType ? commitAcquisition({ vehicleIndex, acquisitionType, stage, source }) : null;
  }
  function chargeMedalOrEgg(progress, amount) {
    const required = requiredEnergyForProgress(progress);
    const appliedEnergy = Math.min(required, activeEnergy(progress) + amount);
    if (isFused(progress)) {
      progress.beastEnergy = appliedEnergy;
      return { acquired:false, hatched:false, fused:false, required, appliedEnergy };
    }
    if (progress.hatched) {
      const fused = amount > 0 && appliedEnergy >= required;
      progress.fusionEnergy = appliedEnergy;
      if (fused) progress.beastEnergy = 0;
      return { acquired:false, hatched:false, fused, required, appliedEnergy };
    }
    const acquired = !progress.egg && amount > 0 && appliedEnergy >= required;
    const hatched = Boolean(progress.egg && !progress.hatched && amount > 0 && appliedEnergy >= required);
    if (hatched) progress.hatched = true;
    if (acquired) progress.egg = true;
    progress.energy = acquired ? 0 : appliedEnergy;
    return { acquired, hatched, required, appliedEnergy };
  }
  function eggReward(vehicleIndex, hatched = false) {
    if (isFused(vehicleProgress(vehicleIndex))) return { stage: 8, vehicleIndex, isNew: true, kind: "fusion", endsChallenge: true };
    if (hatched) return { stage: 7, vehicleIndex, isNew: true, kind: "buddy", endsChallenge: true };
    return { stage: 6, vehicleIndex, isNew: true, kind: "egg", endsChallenge: true };
  }
  function saveEggAcquisition(vehicleIndex) {
    // Checkpoint only this vehicle. The rest of an unfinished round still rolls back.
    if (roundTransaction && !roundTransaction.deferEggCheckpoint) {
      if (roundTransaction.profileId !== profileStore.getActiveProfileId()) throw new Error("Profile changed during egg acquisition");
      const checkpoint = roundTransaction.rewardProgress.slice();
      checkpoint[vehicleIndex] = { ...vehicleProgress(vehicleIndex) };
      const incubatorCheckpoint = window.MQIncubator.unlock(incubatorState(), checkpoint, true);
      if (qaProgressModeEnabled()) profileStore.setActiveQaState({ ...profileStore.getActiveQaState(), timeEnergyRewardProgress: checkpoint, incubator:incubatorCheckpoint });
      else profileStore.commitRewardProgressWithPoints(checkpoint, { incubator:incubatorCheckpoint });
      incubatorPending = null;
      roundTransaction.rewardProgress = checkpoint;
    } else saveCollectionProgress();
    const reward = eggReward(vehicleIndex, vehicleProgress(vehicleIndex).hatched);
    addCompletedRewardToSession(reward);
    return reward;
  }
  function applyEnergyGain(progress, vehicleIndex, amount, { completeStage = true, source = "normal" } = {}) {
    if (progress.masterMedal) {
      if (!completeStage && !progress.hatched) {
        const required = requiredEnergyForProgress(progress);
        const before = progress.energy;
        progress.energy = Math.min(required, progress.energy + amount);
        if (progress.egg && progress.energy > before) markIncubatorTrigger();
        return { required, appliedEnergy: progress.energy, reward: null };
      }
      const wasEgg = progress.egg && !isFused(progress);
      const beforeEnergy = activeEnergy(progress);
      const gain = chargeMedalOrEgg(progress, amount);
      if (gain.fused) releaseIncubatorTarget(vehicleIndex);
      if (gain.acquired || (wasEgg && gain.appliedEnergy > beforeEnergy)) markIncubatorTrigger();
      return { ...gain, reward: gain.acquired || gain.hatched || gain.fused ? saveEggAcquisition(vehicleIndex) : null };
    }
    const required = requiredEnergyForProgress(progress);
    progress.energy = Math.min(required, progress.energy + amount);
    const appliedEnergy = progress.energy;
    const reward = completeStage && !progress.masterMedal && progress.energy >= required ? completeEnergyStage(progress, vehicleIndex, source) : null;
    return { reward, required, appliedEnergy };
  }
  function finishDeferredTimeBonusProgress(deferred) {
    const progress = vehicleProgress(deferred.vehicleIndex);
    const gain = applyEnergyGain(progress, deferred.vehicleIndex, deferred.timeBonus.amount, { completeStage: progress.masterMedal });
    const { required, appliedEnergy } = gain;
    const reward = gain.reward || (!progress.masterMedal && progress.energy >= required ? completeEnergyStage(progress, deferred.vehicleIndex, "time_bonus") : null);
    if (!reward) saveCollectionProgress();
    return { reward, energyVisual: { vehicleIndex: deferred.vehicleIndex, energy: appliedEnergy, required, freezeEvolution: Boolean(reward?.stage >= 2) } };
  }
  function playTimeBonusSequence(deferred, onResolved) {
    const runId = state.runId;
    let timeBonusReward = null;
    playProgressGainAnimation({ kind: "energy", amount: deferred.energyGain, onArrive: () => {
      if (runId !== state.runId) return;
      const progress = vehicleProgress(deferred.vehicleIndex);
      const gain = applyEnergyGain(progress, deferred.vehicleIndex, deferred.energyGain, { completeStage: false });
      state.energyDisplayOverride = { vehicleIndex: deferred.vehicleIndex, energy: gain.appliedEnergy, required: gain.required };
      renderVehicleProgressUi(deferred.vehicleIndex);
      showProgressSpeechBubbleForCurrentQuestion(deferred.vehicleIndex);
    }});
    // Show the longer time-bonus label still for 0.4 seconds before it flies.
    window.setTimeout(() => playProgressGainAnimation({
      kind: "time-bonus", amount: deferred.timeBonus.amount, holdDurationMs: timeBonusHoldDurationMs,
      onArrive: () => {
        if (runId !== state.runId) return;
        const resolved = finishDeferredTimeBonusProgress(deferred);
        timeBonusReward = resolved.reward;
        state.energyDisplayOverride = resolved.energyVisual;
        renderVehicleProgressUi(deferred.vehicleIndex);
        showProgressSpeechBubbleForCurrentQuestion(deferred.vehicleIndex);
        if (timeBonusReward) flashFullGauge();
      },
      onComplete: () => {
        if (runId !== state.runId) return;
        window.setTimeout(() => {
          if (runId === state.runId) onResolved(timeBonusReward);
        }, timeBonusReward ? gaugeFillDurationMs + fullGaugeFlashDurationMs : 0);
      }
    }), 600);
  }
  function progressCollectionForCorrect(question = state.current) {
    const vehicleIndex = question.vehicleIndex ?? state.currentVehicleIndex;
    const progress = vehicleProgress(vehicleIndex);
    let reward = null, energyGain = 0, friendshipGain = 0, deferredTimeBonus = null, energyVisual = null, pinkGain = 0;
    if (!progress.discovered) {
      reward = commitAcquisition({ vehicleIndex, acquisitionType: "vehicle_discovered", stage: 1 });
    } else if (!progress.friendly) {
      progress.friendship = Math.min(5, progress.friendship + 1);
      friendshipGain = 1;
      if (progress.friendship === 5) {
        // Friendship itself awards the vehicle. Energy starts on the next
        // encounter, never on this fifth-heart answer.
        reward = commitAcquisition({ vehicleIndex, acquisitionType: "friendship_complete", stage: 1 });
        // The saved progress is already friendly. Keep the five filled hearts on
        // screen until the next question's visuals replace them.
        if (reward) state.energyDisplayOverride = { vehicleIndex, friendshipComplete: true };
      }
    } else if (!isBeastEnergyFull(progress)) {
      const assistedOrPenalized = question.hintUsed || question.hadWrong || question.progressPenalty;
      const baseEnergyGain = assistedOrPenalized ? 1 : question.kind === "multiplication2x2" ? 5 : 3;
      energyGain = scaledEnergyGain(baseEnergyGain, state.mode);
      if (roundTransaction) roundTransaction.incubatorEarned += energyGain;
      const timeBonus = getTimeBonusForCorrect(question);
      // Time-qualified answers earn pink time energy, never an extra blue +1.
      // Do not credit persistent balance until the entire round (including retry) ends.
      if (timeBonus && roundTransaction) { roundTransaction.timeEnergyAmount += timeBonus.amount; pinkGain = timeBonus.amount; }
      const gain = applyEnergyGain(progress, vehicleIndex, energyGain);
      reward = gain.reward;
      energyVisual = { vehicleIndex, energy: gain.appliedEnergy, required: gain.required, freezeEvolution: Boolean(reward?.stage >= 2) };
    }
    if (vehicleIndex === state.currentVehicleIndex) state.currentStage = currentStageForVehicle(vehicleIndex);
    // Ordinary point gains remain progress-only; acquisitions persist inside
    // commitAcquisition together with history and session GET data.
    if (!deferredTimeBonus && !reward) saveCollectionProgress();
    return { reward, energyGain, friendshipGain, deferredTimeBonus, energyVisual, pinkGain };
  }
  function isFinalInitialQuestion() {
    return state.phase === "initial" && state.initialIndex >= state.questions.length - 1;
  }
  function challengeMustEndAfterCorrect(question, reward) {
    if (state.phase !== "initial") return false;
    return Boolean(reward?.endsChallenge) || Boolean(question.hadWrong) || state.vehicleChallengeQuestionCount >= 5;
  }
  function finishInitialQuestion({ reward = null, challengeEnds = false } = {}) {
    const finalQuestion = isFinalInitialQuestion();
    if (reward) {
      // The reward screen itself prepares exactly one next vehicle only when
      // another initial question exists.  On the final question it returns
      // directly to the existing retry/result flow without the search overlay.
      showReward(reward, !finalQuestion && challengeEnds);
      return;
    }
    if (!finalQuestion && challengeEnds) {
      if (state.current?.hadWrong && state.mode !== "numbercards" && (state.mode !== "counting1" && state.mode !== "counting2")) { showIncorrectNextVehicleNotice(); return; }
      if (state.vehicleChallengeQuestionCount >= 5) { showFiveQuestionClearTransition(); return; }
      startNextVehicleChallenge();
    }
    advance();
  }
  function runAnswerTransition(step) {
    try { step(); } catch (error) { state.transitioning = false; console.error("Answer transition failed", error); }
  }

  function removeMultiplicationCorrectionOverlays() {
    $("play-stage").querySelectorAll(".multiplication-correction-overlay, .multiplication-addition-hint").forEach((node) => node.remove());
  }
  // Partial product 2 starts at the tens column. For every wrong final-row
  // digit, compare the *entered* value with multiplication of the two aligned
  // partial-product digits, not the correct sum (which may include a carry).
  // Only highlight one mistake: the rightmost matching column.
  function findMultiplicationInsteadOfAdditionIndex(model) {
    if (!model || model.specialZero || model.rows.length < 3) return -1;
    const [upper, lower, total] = model.rows;
    for (let i = total.cells.length - 1; i >= 0; i -= 1) {
      if (total.cells[i] === total.value[i]) continue;
      const place = total.cells.length - 1 - i;
      const upperIndex = upper.cells.length - 1 - place;
      const lowerIndex = lower.cells.length - place; // lower row shifted one place left
      if (upperIndex < 0 || lowerIndex < 0 ||
          upperIndex >= upper.cells.length || lowerIndex >= lower.cells.length) continue;
      const upperDigit = upper.cells[upperIndex];
      const lowerDigit = lower.cells[lowerIndex];
      if (!/^[0-9]$/.test(upperDigit) || !/^[0-9]$/.test(lowerDigit) ||
          upperDigit !== upper.value[upperIndex] || lowerDigit !== lower.value[lowerIndex]) continue;
      const multiplied = Number(upperDigit) * Number(lowerDigit);
      // A two-digit product also means a multiplication slip when its ones
      // digit matches this cell; disregard carries from any neighboring column.
      if (total.cells[i] === String(multiplied % 10)) return i;
    }
    return -1;
  }
  function showMultiplicationAdditionHint(model) {
    const index = findMultiplicationInsteadOfAdditionIndex(model);
    if (index < 0) return;
    const slot = model.rows[2].holder.querySelectorAll(".multiplication-2x2-slot")[index];
    if (!slot) return;
    const stage = $("play-stage");
    const stageRect = stage.getBoundingClientRect();
    const slotRect = slot.getBoundingClientRect();
    const keypadRect = $("keypad").getBoundingClientRect();
    const scale = stageRect.width / stageCanvasWidth || 1;
    const width = (keypadRect.width / scale) * 0.8;
    const anchorX = (slotRect.left + slotRect.width / 2 - stageRect.left) / scale;
    const top = (slotRect.bottom - stageRect.top) / scale + 110;
    const left = Math.max(12, Math.min(stageCanvasWidth - width - 12, anchorX - width / 2));
    const bubble = document.createElement("div");
    bubble.className = "multiplication-addition-hint";
    bubble.setAttribute("role", "note");
    bubble.textContent = "かけざんしちゃってない？";
    bubble.style.width = width + "px";
    bubble.style.left = left + "px";
    bubble.style.top = top + "px";
    bubble.style.setProperty("--addition-tip-x", (anchorX - left) + "px");
    stage.appendChild(bubble);
  }
  // Find the rightmost borrow whose lending digit was originally zero.
  // The prefix above that column loses one as a single number.
  function subtractionZeroBorrowHint(a, b) {
    let borrow = 0;
    for (let place = 1; place <= a; place *= 10) {
      const digit = Math.floor(a / place) % 10;
      const lower = Math.floor(b / place) % 10;
      borrow = digit - borrow < lower ? 1 : 0;
      const prefix = Math.floor(a / (place * 10));
      if (borrow && prefix > 0 && prefix % 10 === 0) {
        return { before: String(prefix), after: String(prefix - 1) };
      }
    }
    return null;
  }
  function clearSubtractionBorrowHint() {
    $("play-stage").querySelectorAll(".subtraction-borrow-hint").forEach(node => node.remove());
    $("multiplication-multiplicand").querySelectorAll(".is-borrow-highlight").forEach(node => node.classList.remove("is-borrow-highlight"));
  }
  function showSubtractionBorrowHint(question) {
    clearSubtractionBorrowHint();
    if (question?.kind !== "subtraction") return;
    const hint = subtractionZeroBorrowHint(question.multiplicand, question.multiplier);
    if (!hint) return;
    const digits = Array.from($("multiplication-multiplicand").children).slice(0, hint.before.length);
    if (!digits.length) return;
    digits.forEach(node => node.classList.add("is-borrow-highlight"));
    const stage = $("play-stage");
    const stageRect = stage.getBoundingClientRect();
    const first = digits[0].getBoundingClientRect();
    const last = digits[digits.length - 1].getBoundingClientRect();
    const scale = stageRect.width / stageCanvasWidth || 1;
    const width = ($("keypad").getBoundingClientRect().width / scale) * 0.8;
    const anchorX = ((first.left + last.right) / 2 - stageRect.left) / scale;
    const left = Math.max(12, Math.min(stageCanvasWidth - width - 12, anchorX - width / 2));
    const bubble = document.createElement("div");
    bubble.className = "multiplication-addition-hint subtraction-borrow-hint";
    bubble.setAttribute("role", "note");
    bubble.textContent = `1を かりたから ${hint.before} → ${hint.after}`;
    bubble.style.width = width + "px";
    bubble.style.left = left + "px";
    bubble.style.setProperty("--addition-tip-x", (anchorX - left) + "px");
    stage.appendChild(bubble);
    const height = bubble.getBoundingClientRect().height / scale;
    bubble.style.top = ((first.top - stageRect.top) / scale - height - 22) + "px";
  }
  function addMultiplicationCorrectionOverlay(slot, expected) {
    // Preserve the original inline correction's exact position, font and size.
    // Only move its rendering outside the paint-contained multiplication panel.
    const inlineCorrection = slot.querySelector(".incorrect-digit-correction");
    if (!inlineCorrection) return;
    const stage = $("play-stage");
    const stageRect = stage.getBoundingClientRect();
    const correctionRect = inlineCorrection.getBoundingClientRect();
    const scale = stageRect.width / stageCanvasWidth || 1;
    const typography = window.getComputedStyle(inlineCorrection);
    const overlay = document.createElement("span");
    overlay.className = "multiplication-correction-overlay";
    overlay.textContent = expected;
    overlay.style.left = ((correctionRect.left + correctionRect.width / 2 - stageRect.left) / scale) + "px";
    overlay.style.top = ((correctionRect.top - stageRect.top) / scale) + "px";
    overlay.style.fontSize = typography.fontSize;
    overlay.style.lineHeight = typography.lineHeight;
    overlay.style.fontWeight = typography.fontWeight;
    stage.appendChild(overlay);
    inlineCorrection.remove();
  }
  function cancelWrongAnswerReview() {
    clearSubtractionBorrowHint();
    if (wrongAnswerReview) {
      window.clearTimeout(wrongAnswerReview.timeout);
      window.clearTimeout(wrongAnswerReview.markTimeout);
      window.clearInterval(wrongAnswerReview.interval);
      wrongAnswerReview = null;
    }
    $("wrong-answer-countdown").hidden = true;
    $("wrong-answer-next").hidden = true;
    $("keypad").classList.remove("is-reviewing-wrong-answer");
    $("question-answer-card").classList.remove("wrong-mark-hidden");
  }
  function prepareIncorrectNextVehicleDuringReview() {
    if (state.phase !== "initial" || isFinalInitialQuestion()) return;
    if (pendingIncorrectNextVehicleVisuals?.runId === state.runId) return;
    const runId = state.runId;
    const nextQuestion = state.questions[state.initialIndex + 1];
    startNextVehicleChallenge();
    const ready = nextQuestion
      ? (assignQuestionVisualContext(nextQuestion),
        prepareQuestionVisuals(nextQuestion, true).then((prepared) => {
          if (prepared && runId === state.runId) state.preparedNextQuestionVisual = { question: nextQuestion, prepared };
          return prepared;
        }).catch((error) => { console.error("Incorrect next-question preload failed", error); return null; }))
      : Promise.resolve(null);
    pendingIncorrectNextVehicleVisuals = { runId, ready };
  }
  function startWrongAnswerReview(next) {
    cancelWrongAnswerReview();
    const countdown = $("wrong-answer-countdown");
    const button = $("wrong-answer-next");
    const deadline = performance.now() + wrongAnswerReviewDurationMs;
    const review = { timeout: null, markTimeout: null, interval: null, finished: false };
    wrongAnswerReview = review;
    countdown.hidden = false;
    // Show the large × first. Uncover つぎへ with the left-side notice.
    button.hidden = true;
    $("keypad").classList.add("is-reviewing-wrong-answer");
    function renderCountdown() {
      if (wrongAnswerReview !== review) return;
      countdown.textContent = "あと " + Math.max(0, Math.ceil((deadline - performance.now()) / 1000)) + " 秒";
    }
    function finish() {
      if (wrongAnswerReview !== review || review.finished) return;
      review.finished = true;
      // Fast taps before the × fades should still skip the extra notice delay.
      if (state.phase === "initial" && !isFinalInitialQuestion() &&
          !pendingIncorrectNextVehicleVisuals) {
        $("incorrect-next-vehicle-notice").hidden = false;
        prepareIncorrectNextVehicleDuringReview();
      }
      cancelWrongAnswerReview();
      next();
    }
    review.finish = finish;
    renderCountdown();
    review.markTimeout = window.setTimeout(() => {
      if (wrongAnswerReview !== review) return;
      $("question-answer-card").classList.add("wrong-mark-hidden");
      if (state.mode === "subtraction") showSubtractionBorrowHint(state.current);
      button.hidden = false;
      if (state.phase === "initial" && !isFinalInitialQuestion()) {
        $("incorrect-next-vehicle-notice").hidden = false;
        prepareIncorrectNextVehicleDuringReview();
      }
    }, wrongFeedbackDurationMs);
    review.interval = window.setInterval(renderCountdown, 100);
    review.timeout = window.setTimeout(() => { renderCountdown(); finish(); }, wrongAnswerReviewDurationMs);
  }
  function showWrongDigitCorrections() {
    const question = state.current;
    if (!question || ["numbercards", "counting1", "counting2"].includes(state.mode)) return;
    const markDigit = (slot, expected, placement) => {
      if (!slot || slot.textContent.trim() === String(expected)) return;
      const original = document.createElement("span");
      original.textContent = slot.textContent.trim() || "＿";
      original.className = "incorrect-digit";
      const cross = document.createElement("span");
      cross.className = "incorrect-digit-cross";
      cross.setAttribute("aria-hidden", "true");
      const correction = document.createElement("span");
      correction.className = "incorrect-digit-correction " + placement;
      correction.textContent = String(expected);
      slot.replaceChildren(original, cross, correction);
      slot.classList.add("has-digit-correction");
    };
    if ((state.mode === "multiplication" || state.mode === "subtraction" || state.mode === "addition1" || state.mode === "addition2" || state.mode === "subtraction1" || state.mode === "subtraction2") && state.multiplication) {
      const expected = String(question.product ?? question.quotient);
      removeMultiplicationCorrectionOverlays();
      Array.from($("multiplication-answer-row").children).forEach((slot, i) => {
        if (state.multiplication.cells[i] !== expected[i]) {
          markDigit(slot, expected[i] ?? "", "below");
          // Corrections in the grid are clipped by ancestor paint containment.
          // Mount the red answer directly in the scaled play stage instead.
          addMultiplicationCorrectionOverlay(slot, expected[i] ?? "");
        }
      });
    } else if (((state.mode === "multiplication3x2" || state.mode === "multiplication2x2" || state.mode === "multiplication2x2-unguided" || state.mode === "multiplication2x2-zero")) && state.multiplication2x2) {
      removeMultiplicationCorrectionOverlays();
      const multiplicationModel = state.multiplication2x2;
      const additionHintIndex = findMultiplicationInsteadOfAdditionIndex(multiplicationModel);
      multiplicationModel.rows.forEach((row, rowIndex) => {
        // The ×0 layout has only one editable/visible result row.
        if (multiplicationModel.specialZero && rowIndex > 0) return;
        Array.from(row.holder.querySelectorAll(".multiplication-2x2-slot")).forEach((slot, i) => {
          if (row.cells[i] !== row.value[i]) {
            markDigit(slot, row.value[i], "below");
            addMultiplicationCorrectionOverlay(slot, row.value[i]);
          }
        });
      });
      if (additionHintIndex >= 0) showMultiplicationAdditionHint(multiplicationModel);
    } else if (state.mode === "longdivision" && state.longDivision) {
      const slots = Array.from($("long-division-slots").children);
      const expected = String(question.quotient).padStart(slots.length, " ");
      slots.forEach((slot, i) => {
        if (expected[i] !== " " && state.longDivision.cells[i] !== expected[i]) markDigit(slot, expected[i], "above");
      });
      if (Number(state.remainderInput || 0) !== question.remainder)
        markDigit($("long-division-remainder-slot"), question.remainder, "above");
    } else if (state.mode === "normal") {
      const holder = $("answer-text");
      const entered = holder.textContent;
      const parts = entered.split("…");
      const expectedQuotient = String(question.quotient);
      const expectedRemainder = Number(question.remainder);
      const digits = document.createDocumentFragment();
      const addPart = (value, target, side) => {
        const span = document.createElement("span");
        span.className = "inline-answer-part";
        span.textContent = value;
        digits.appendChild(span);
        if (value !== target) markDigit(span, target, side);
      };
      addPart(parts[0] || "", expectedQuotient, "left");
      if (parts.length > 1) {
        digits.appendChild(document.createTextNode("…"));
        addPart(parts[1] || "", String(expectedRemainder), "right");
      } else if (expectedRemainder !== 0) {
        const missing = document.createElement("span");
        missing.className = "missing-remainder-correction";
        missing.textContent = "…" + expectedRemainder;
        missing.setAttribute("aria-label", "正しいあまり " + expectedRemainder);
        digits.appendChild(missing);
      }
      holder.replaceChildren(digits);
    }
  }
  function judge(answer) {
    if (state.transitioning) return;
    state.transitioning = true;
    try {
    if (state.current.answerRevealed) { state.transitioning = false; return; }
    stopQuestionTimeout(); setKeypadDisabled(true); if (state.mode === "longdivision") renderLongDivision(); else $("answer-text").textContent = formatAnswer(answer);
    const hintInputTypeMatches = !state.current.hintUsed || Boolean(answer.usedRemainder) === (state.current.remainder !== 0);
    const correct = answer.quotient === state.current.quotient && answer.remainder === state.current.remainder && hintInputTypeMatches;
    const assistedCorrect = correct && state.phase === "initial" && (state.current.hintUsed || state.current.stepCorrectionUsed);
    let reward = null, progression = null;
    if (correct) {
      setQuestionCardState("correct");
      state.current.resultType = assistedCorrect ? "hint_correct" : "self_correct";
      if (assistedCorrect) { state.current.assistedCorrect = true; enqueueReview(state.missed, state.current); }
      if (state.phase === "initial") {
        if (!assistedCorrect) {
          state.initialCorrect += 1;
          if (state.current.hadWrong) state.correctStreak = 0;
          else state.correctStreak += 1;
        }
        progression = progressCollectionForCorrect(state.current);
        reward = progression.reward;
        if (progression.friendshipGain) playProgressGainAnimation({ kind: "friendship", onArrive: () => {
          renderVehicleProgressUi(state.current?.vehicleIndex);
          if (reward) flashFullGauge("friendship");
        } });
        else if (progression.energyGain && !progression.deferredTimeBonus) {
          const visualRun = state.runId;
          if (progression.pinkGain) {
            updateTimeEnergyHourglass(progression.pinkGain);
            const visualQuestion = state.current;
            window.setTimeout(() => {
              if (visualRun === state.runId && visualQuestion === state.current && $("play-screen").classList.contains("active")) showTimeBonusFastLabel();
            }, rewardSparkleDelayMs);
          }
          playEnergyOrbFlight("blue", () => {
            if (progression.energyVisual) state.energyDisplayOverride = progression.energyVisual;
            renderVehicleProgressUi(state.current.vehicleIndex);
            showProgressSpeechBubbleForCurrentQuestion(state.current.vehicleIndex);
            if (reward) flashFullGauge();
          });
          if (progression.pinkGain) {
            const visualQuestion = state.current;
            window.setTimeout(() => {
              if (visualRun === state.runId && visualQuestion === state.current && $("play-screen").classList.contains("active")) {
                playEnergyOrbFlight("pink", () => updateTimeEnergyHourglass(0, true));
              }
            }, pinkFlightDelayMs);
          }
        }
      }
      if (reward && reward.stage < 5) preloadRewardVisuals(reward.stage, reward.vehicleIndex, reward.kind).catch(() => {});
      playSimpleCorrectSound();
    } else {
      state.current.resultType = state.current.hintUsed ? "hint_wrong" : "self_wrong";
      state.current.hadWrong = true;
      setQuestionCardState("wrong");
      showWrongDigitCorrections();
      playWrongSound();
      if (state.phase === "initial") {
        enqueueReview(state.missed, state.current);
        state.correctStreak = 0;
      } else if (state.current.reviewAttempts < 3) enqueueReview(state.queue, state.current);
    }
    if (correct && progression?.deferredTimeBonus) {
      playTimeBonusSequence(progression.deferredTimeBonus, (timeBonusReward) => {
        if (timeBonusReward && timeBonusReward.stage < 5) preloadRewardVisuals(timeBonusReward.stage, timeBonusReward.vehicleIndex, timeBonusReward.kind).catch(() => {});
        runAnswerTransition(() => finishInitialQuestion({
          reward: timeBonusReward,
          challengeEnds: challengeMustEndAfterCorrect(state.current, timeBonusReward)
        }));
      });
      return;
    }
    const runId = state.runId;
    const next = () => afterFullGaugeFlash(() => {
      if (runId !== state.runId) return;
      runAnswerTransition(() => {
        if (state.phase === "initial") {
          finishInitialQuestion({ reward, challengeEnds: correct ? challengeMustEndAfterCorrect(state.current, reward) : true });
        } else advance();
      });
    });
    if (!correct && !["numbercards", "counting1", "counting2"].includes(state.mode)) {
      startWrongAnswerReview(next);
    } else {
      window.setTimeout(next, correct ? Math.max(
        correctFeedbackDurationMs,
        (progression?.pinkGain ? Math.max(rewardSparkleDelayMs + progressGainTotalDurationMs, pinkFlightDelayMs + pinkFlightDurationMs) + 240 : progressGainTotalDurationMs + (progression?.energyGain ? rewardSparkleDelayMs + 160 : 0)),
        fullGaugeWaitMs(progression, reward)
      ) : wrongFeedbackDurationMs);
    }
    } catch (error) { state.transitioning = false; throw error; }
  }
  function loadNextVehicleOverlay() {
    const overlay = new Image();
    overlay.className = "reward-next-vehicle-overlay";
    overlay.alt = "さあ、新しいのりものをさがしに行こう!!";
    overlay.src = rewardNextVehicleOverlayPath;
    return overlay.decode().then(() => overlay)
      .catch((error) => { console.error("Next vehicle overlay failed to load", error); return null; });
  }
  function showEggDiscovery(vehicleIndex, prepareNextVisuals, finishAfter, onDone) {
    const dialog = document.createElement("dialog");
    dialog.id = "egg-discovery";
    dialog.className = "time-up";
    dialog.innerHTML = '<strong>おや？ なにかがおちているぞ？</strong><img alt="たまご"><button type="button">ひろってみる</button><p hidden>エネルギーをためて、たまごをそだてよう！</p>';
    dialog.querySelector("img").src = eggArtworkPath(vehicleIndex);
    dialog.oncancel = event => event.preventDefault();
    document.body.append(dialog);
    dialog.showModal();
    if (!onDone) pauseGameTimer();
    const button = dialog.querySelector("button");
    const run = state.runId;
    const ready = preloadFanfareSounds().catch(() => []);
    const autoPickup = window.setTimeout(pickUpEgg, 5000);
    dialog.addEventListener("close", () => window.clearTimeout(autoPickup), { once:true });
    button.onclick = pickUpEgg;
    async function pickUpEgg() {
      if (button.disabled || !dialog.open || run !== state.runId) return;
      window.clearTimeout(autoPickup);
      button.disabled = button.hidden = true;
      dialog.classList.add("picked");
      dialog.querySelector("strong").textContent = vehicles[vehicleIndex].nameJa + "のたまご ゲット！";
      setBackgroundMusicDucked(true);
      ready.then(() => { if (dialog.open && run === state.runId) playFanfareSound(); });
      async function showGrowingTip() {
        await scanPause(2000);
        if (!dialog.open || run !== state.runId) return;
        dialog.querySelector("p").hidden = false;
        await scanPause(1500);
      }
      const nextVisualsReady = prepareNextVisuals();
      await Promise.all([showGrowingTip(), nextVisualsReady]);
      setBackgroundMusicDucked(false);
      if (!onDone && dialog.open && run === state.runId) {
        // Leave the egg on screen; the next question replaces it directly.
        holdRewardCurtain(dialog);
        finishAfter(0, nextVisualsReady);
        return;
      }
      dialog.close();
      dialog.remove();
      if (run === state.runId && onDone) onDone();
    }
  }
  function showReward({ stage, vehicleIndex, isNew, replay = false, kind = "evolution", incubatorSlot = null }, drawAfterReward = false, onDone = null) {
    const vehicle = vehicles[vehicleIndex];
    const runId = state.runId;
    const hasNextInitialQuestion = state.phase === "initial" && state.initialIndex + 1 < state.questions.length;
    const nextVehicleOverlayReady = (isNew || replay) && drawAfterReward && hasNextInitialQuestion
      ? loadNextVehicleOverlay() : Promise.resolve(null);
    // Every acquisition over the play screen leaves its last picture in place.
    const keepLastPicture = (canvas) => {
      if (onDone || runId !== state.runId) return false;
      canvas.removeAttribute("id");
      canvas.style.position = "absolute";
      canvas.style.zIndex = "auto";
      holdRewardCurtain(canvas);
      return true;
    };
    if (kind === "buddy" || kind === "fusion") {
      if (!onDone) pauseGameTimer();
      setBackgroundMusicDucked(true);
      return (kind === "fusion" ? playFusion(vehicleIndex, keepLastPicture) : window.BuddyHatch.play(vehicleIndex, vehicle.nameJa, eggArtworkPath(vehicleIndex), audioContext, decodeAudio, vehicleRarityBadge(vehicleIndex), keepLastPicture))
        .catch(error => console.warn("Buddy animation unavailable", error))
        .finally(() => {
          setBackgroundMusicDucked(false);
          if (runId === state.runId) finishAfter(0, prepareNextVisuals());
        });
    }
    if (kind === "egg") return showEggDiscovery(vehicleIndex, prepareNextVisuals, finishAfter, onDone);
    const rewardMeta = $("reward-vehicle-meta");
    const useMovie = (isNew || replay) && stage >= 1 && stage <= 5 && window.AcquisitionMovie;
    rewardMeta.hidden = Boolean(useMovie) || stage === 5;
    if (!onDone && !replay && isNew && stage >= 2) {
      // The committed progress is already advanced; keep the previous play gauge full
      // until the next question visual is committed. Do not change persisted rewards.
      const required = requiredEnergyForStage(stage);
      state.energyDisplayOverride = { vehicleIndex, energy: required, required, freezeEvolution:true };
      renderVehicleProgressUi(vehicleIndex);
    }
    if (rewardMeta.hidden) {
      $("reward-vehicle-name").textContent = "";
      $("reward-vehicle-rarity").textContent = "";
    } else {
      $("reward-vehicle-name").textContent = vehicle.nameJa;
      $("reward-vehicle-rarity").textContent = `${vehicle.rarityLabel} ${vehicle.rarityStars}`;
    }
    $("reward-stage").dataset.stage = String(stage);
    $("reward-stage").dataset.rewardKind = kind;
    $("reward-image").alt = `${vehicle.nameJa}の獲得演出`;
    $("reward-screen").classList.toggle("reward-overlay", stage <= 5);
    $("reward-screen").classList.toggle("phonics-reward-overlay", Boolean(onDone) && state.collectionMode === "phonics-reward-select");
    $("reward-screen").classList.toggle("is-movie-over-play", Boolean(useMovie) && !onDone);
    // Every acquisition uses the same decoded fanfares, including collection rewards.
    const fanfareReady = (isNew || replay) ? preloadFanfareSounds().catch(() => []) : Promise.resolve([]);
    function prepareNextVisuals() {
      if (!drawAfterReward || runId !== state.runId) return Promise.resolve();
      // Every acquisition/evolution closes its vehicle challenge.  Pick the
      // successor once here, after the reward has finished, and prepare it
      // behind the current scene before the single visual swap.
      startNextVehicleChallenge();
      const nextQuestion = state.phase === "initial" ? state.questions[state.initialIndex + 1] : null;
      if (nextQuestion) {
        assignQuestionVisualContext(nextQuestion);
        return prepareQuestionVisuals(nextQuestion, true).then((prepared) => {
          if (prepared && runId === state.runId) state.preparedNextQuestionVisual = { question: nextQuestion, prepared };
          return prepared;
        }).catch(() => null);
      }
      return preloadImage(startKeyVisualPath).catch(() => null);
    }
    function finishAfter(duration, nextVisualsReady) {
      window.setTimeout(async () => {
        const overlay = await nextVehicleOverlayReady;
        if (runId !== state.runId) return;
        if (overlay) {
          (state.rewardCurtain || holdRewardCurtain()).append(overlay);
          await scanPause(rewardNextVehicleOverlayDurationMs);
        }
        await nextVisualsReady;
        if (runId !== state.runId) return;
        if (onDone) onDone();
        else runAnswerTransition(advance);
      }, duration);
    }
    if (useMovie) {
      const k = stage === 1 && kind === "discovery" ? 0 : stage;
      const paths = [playBackgroundPath, vehicleArtworkPath, robotArtworkPath,
        superRobotArtworkPath, equippedSuperRobotArtworkPath, equipmentArtworkPath,
        masterMedalArtworkPath].map(path => path(vehicleIndex));
      paths.push(collectionCategoryBackgroundPaths["super-robot"], collectionCategoryBackgroundPaths.equipment,
        collectionCategoryBackgroundPaths.medal, vehicleLogoTitlePath(vehicleIndex),
        "./assets/ui/reward_popup/reward_stage05_master-medal-get-overlay.webp");
      pauseGameTimer();
      setBackgroundMusicDucked(true);
      $("reward-backplate").hidden = true;
      $("reward-image").hidden = true;
      $("reward-complete-composition").hidden = true;
      rewardMeta.hidden = true;
      if (onDone) showRewardOverCollection();
      else showRewardOverPlay();
      const outgoing = onDone && document.querySelector("#collection-screen.active .mq-charge");
      return window.AcquisitionMovie.play({k, paths, name:vehicle.nameJa, rarity:vehicleRarityBadge(vehicleIndex), index:vehicleIndex,
        retainFrame(canvas) {
          if (keepLastPicture(canvas)) return;
          if (!outgoing?.isConnected || state.runId !== runId) return;
          canvas.removeAttribute("id");
          canvas.style.position = "absolute";
          outgoing.replaceChildren(canvas);
          $("reward-screen").classList.remove("active");
        },
        context:audioContext, decode:decodeAudio, current:()=>runId === state.runId})
        .catch(error => console.warn("Acquisition animation unavailable", error))
        .finally(() => {
          setBackgroundMusicDucked(false);
          if (runId === state.runId) finishAfter(0, prepareNextVisuals());
        });
    }
    if (stage === 5) {
      const backplate = $("reward-backplate"), artwork = $("reward-image");
      const composition = $("reward-complete-composition");
      const scene = buildStage5CollectionComposition(vehicleIndex);
      const artworkPath = "./assets/ui/reward_popup/reward_stage05_master-medal-get-overlay.webp";
      backplate.hidden = true;
      artwork.style.visibility = "hidden";
      artwork.hidden = replay;
      composition.replaceChildren();
      composition.hidden = true;
      preloadStage5RewardVisuals(vehicleIndex)
        .then(() => Promise.all([
          ...Array.from(scene.querySelectorAll("img[src]"), (image) => image.decode()),
          replay ? Promise.resolve() : decodeImageElement(artwork, artworkPath),
          fanfareReady
        ]))
        .then(() => {
          if (runId !== state.runId) return;
          composition.replaceChildren(scene);
          composition.hidden = false;
          if (!replay) { artwork.hidden = false; artwork.style.visibility = ""; }
          pauseGameTimer();
          // Keep the prepared play scene mounted beneath Stage 5 as well, so
          // its dismissal can reveal the next vehicle without a blank frame.
          setBackgroundMusicDucked(true);
          if (onDone) showRewardOverCollection();
          else showRewardOverPlay();
          if (isNew || replay) playFanfareSound();
          window.requestAnimationFrame(() => finishAfter((isNew || replay) ? 5000 : 1400, prepareNextVisuals()));
        }).catch((error) => {
          if (runId !== state.runId) return;
          console.error("Stage 5 reward visual failed to load", error);
          prepareNextVisuals().then(() => {
            if (runId !== state.runId) return;
            if (onDone) onDone();
            else runAnswerTransition(advance);
          });
        });
      return;
    }

    const backplate = $("reward-backplate"), artwork = $("reward-image");
    $("reward-complete-composition").hidden = true;
    $("reward-complete-composition").replaceChildren();
    backplate.hidden = false;
    artwork.hidden = false;
    backplate.style.visibility = "hidden";
    artwork.style.visibility = "hidden";
    preloadRewardVisuals(stage, vehicleIndex, kind).then((paths) => {
      if (runId !== state.runId) return false;
      return Promise.all([
        decodeImageElement(backplate, paths.backplatePath),
        decodeImageElement(artwork, paths.artworkPath),
        fanfareReady
      ]).then(() => true);
    }).then((ready) => {
      if (!ready || runId !== state.runId) return;
      backplate.style.visibility = "";
      artwork.style.visibility = "";
      pauseGameTimer();
      setBackgroundMusicDucked(true);
      if (onDone) showRewardOverCollection();
      else showRewardOverPlay();
      if (isNew || replay) playFanfareSound();
      window.requestAnimationFrame(() => {
        if (runId !== state.runId) return;
        const nextVisualsReady = new Promise((resolve) => {
          window.requestAnimationFrame(() => prepareNextVisuals().then(resolve));
        });
        finishAfter(isNew ? 3000 : 1400, nextVisualsReady);
      });
    }).catch((error) => {
      if (runId !== state.runId) return;
      console.error("Reward visual failed to load", error);
      prepareNextVisuals().then(() => {
        if (runId !== state.runId) return;
        if (onDone) onDone();
        else runAnswerTransition(advance);
      });
    });
  }
  function showIncorrectNextVehicleNotice() {
    const runId = state.runId;
    const notice = $("incorrect-next-vehicle-notice");
    const preloaded = pendingIncorrectNextVehicleVisuals?.runId === runId
      ? pendingIncorrectNextVehicleVisuals : null;
    pendingIncorrectNextVehicleVisuals = null;
    setQuestionCardState("");
    pauseGameTimer();
    notice.hidden = false;
    // The notice has already been shown while reviewing the correction.
    // Advance immediately after the preloaded visuals are ready; no extra hold.
    if (preloaded) {
      preloaded.ready.then(() => {
        if (runId === state.runId) runAnswerTransition(advance);
      });
      return;
    }
    // Preserve the earlier flow for callers without an active review.
    startNextVehicleChallenge();
    const nextQuestion = state.questions[state.initialIndex + 1];
    const nextVisualsReady = nextQuestion
      ? (assignQuestionVisualContext(nextQuestion),
        prepareQuestionVisuals(nextQuestion, true).then((prepared) => {
          if (prepared && runId === state.runId) state.preparedNextQuestionVisual = { question: nextQuestion, prepared };
        }).catch(() => null))
      : Promise.resolve();
    window.setTimeout(() => {
      if (runId !== state.runId) return;
      nextVisualsReady.then(() => {
        if (runId === state.runId) runAnswerTransition(advance);
      });
    }, incorrectNextVehicleNoticeDurationMs);
  }
  function showFiveQuestionClearTransition() {
    const runId = state.runId;
    const overlay = $("vehicle-transition-five-clear");
    pauseGameTimer();
    const prepareNextVisuals = () => {
      startNextVehicleChallenge();
      const nextQuestion = state.questions[state.initialIndex + 1];
      if (!nextQuestion) return Promise.resolve(null);
      assignQuestionVisualContext(nextQuestion);
      return prepareQuestionVisuals(nextQuestion, true).then((prepared) => {
        if (prepared && runId === state.runId) state.preparedNextQuestionVisual = { question: nextQuestion, prepared };
        return prepared;
      }).catch(() => null);
    };
    const nextVisualsReady = prepareNextVisuals();
    preloadDecodedImage(vehicleTransitionFiveClearPath)
      .then(() => decodeImageElement(overlay, vehicleTransitionFiveClearPath))
      .catch((error) => { console.error("Five-question transition overlay failed to load", error); })
      .then(() => {
        if (runId !== state.runId) return;
        overlay.hidden = false;
        window.setTimeout(() => {
          if (runId !== state.runId) return;
          overlay.hidden = true;
          nextVisualsReady.then(() => {
            if (runId === state.runId) runAnswerTransition(advance);
          });
        }, rewardNextVehicleOverlayDurationMs);
      });
  }
  function advance() {
    if (state.phase === "initial") {
      state.initialIndex += 1;
      if (state.initialIndex < state.questions.length) {
        displayQuestion(state.questions[state.initialIndex]); return;
      }
      if (state.mode === "numbercards" || (state.mode === "counting1" || state.mode === "counting2")) { finishRound(); return; }
      if (state.missed.length === 0) { finishRound(); return; }
      state.phase = "retry"; state.queue = [...state.missed]; state.retrySetPosition = 1; state.retrySetTotal = state.queue.length;
      $("retry-count").textContent = `あと${state.queue.length}問！`;
      showFixedScreenWhenReady("transition-screen", [topBackgroundPath], scheduleRetryAutoStart);
      return;
    }
    if (state.retrySetPosition >= state.retrySetTotal) {
      if (state.queue.length === 0) { finishRound(); return; }
      state.retrySetTotal = state.queue.length; state.retrySetPosition = 1;
    } else state.retrySetPosition += 1;
    if (state.queue.length === 0) { finishRound(); return; }
    displayQuestion(state.queue.shift());
  }
  function stopResultTimer() {
    if (resultTimerId !== null) window.clearInterval(resultTimerId);
    resultTimerId = null;
    $("result-countdown").hidden = true;
  }
  function startResultTimer() {
    stopResultTimer();
    const deadline = Date.now() + 30000, runId = state.runId;
    const panel = $("result-countdown");
    const tick = () => {
      if (runId !== state.runId || !$("result-screen").classList.contains("active") || state.collectionUsed) { stopResultTimer(); return; }
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      $("result-seconds").textContent = String(remaining);
      if (remaining === 0) { stopResultTimer(); $("collection-button").click(); }
    };
    panel.hidden = false;
    tick();
    if (!panel.hidden) resultTimerId = window.setInterval(tick, 200);
  }
  function finishRound() {
    const incubatorRewards = commitRoundTransaction() || [];
    completeDailyMissionRound(state.mode);
    state.transitioning = true; state.phase = "result"; state.finalElapsedMs = getElapsedTime(); stopQuestionTimeout(); stopTimer();
    $("elapsed-time").textContent = formatTime(state.finalElapsedMs); $("result-time").textContent = formatTime(state.finalElapsedMs);
    const previousBest = getBestTime();
    if (previousBest === null) {
      saveBestTime(state.finalElapsedMs);
    } else if (state.finalElapsedMs < previousBest) {
      saveBestTime(state.finalElapsedMs);
    }
    playIncubatorAchievements(incubatorRewards, presentFinishedRound);
  }
  function presentFinishedRound() {
    renderResultSummary();
    $("collection-button").disabled = false;
    $("collection-button").innerHTML = '<svg class="ui-icon collection-gem" aria-hidden="true"><use href="./assets/ui/icons/ui-icons.svg#gem"></use></svg><span class="collection-copy">コレクションを見る</span>';
    showFixedScreenWhenReady("result-screen", [], () => {
      resetResultScrollPosition();
      playFinishSound(); state.transitioning = false;
      startResultTimer();
      preloadRemainingVehicleArtwork();
    });
  }
  function resultArtworkPath(vehicleIndex, stage, masterMedal = false) {
    const vehicle = vehicles[vehicleIndex];
    if (!vehicle) return "";
    if (masterMedal) return equippedSuperRobotArtworkPath(vehicleIndex);
    const path = answerArtworkPath(vehicleIndex, Math.max(2, Math.min(5, stage)));
    return path ? `./${path.replace(/^\.\//, "")}` : vehicleArtworkPath(vehicleIndex);
  }
  function resultRewardLabel(item) {
    if (item.kind === "fusion") return "ビーストモード";
    if (item.kind === "buddy") return window.BuddyHatch.get(item.vehicleIndex).name;
    if (item.kind === "egg") return "たまご";
    if (item.kind === "discovery") return "のりもの発見！";
    if (item.kind === "friendship") return "なかよしになったよ！";
    return ({ 2: "ロボットに進化！", 3: "スーパーロボットに進化！", 4: "スペシャル装備GET!", 5: "マスターメダルGET!" })[item.stage] || "GET!";
  }
  function renderResultSummary() {
    const progressItems = vehicles.map((vehicle) => {
      const before = state.resultStartProgress[vehicle.index] || emptyVehicleProgress();
      const after = state.resultProgressBeforeIncubator?.[vehicle.index] || vehicleProgress(vehicle.index);
      const gotReward = state.sessionResultGets.some((item) => item.vehicleIndex === vehicle.index && item.incubatorSlot == null);
      if (gotReward) return null;
      if (!after.friendly && after.friendship > before.friendship) {
        return { vehicle, after, type: "friendship", from: before.friendship, to: after.friendship };
      }
      if (after.friendly) {
        // Evolution resets energy. If the current stage gained energy later in
        // this play, show only that stage and highlight its new portion.
        const from = energyStageForProgress(after) === energyStageForProgress(before) ? activeEnergy(before) : 0;
        if (activeEnergy(after) > from) return { vehicle, after, type: "energy", from, to: activeEnergy(after), required: requiredEnergyForProgress(after) };
      }
      return null;
    }).filter(Boolean);
    const progressSection = $("result-progress-section");
    progressSection.hidden = progressItems.length === 0;
    $("result-progress-list").innerHTML = progressItems.map((item) => {
      const p = item.after, index = item.vehicle.index;
      const image = isFused(p) ? beastPath(index) : p.hatched ? window.BuddyHatch.get(index).src : p.egg ? eggArtworkPath(index) : resultArtworkPath(index, p.stage, p.masterMedal);
      const imageClass = isEquippedSuperRobotArtwork(image) ? " class=\"is-equipped-super-robot\"" : "";
      const meter = item.type === "friendship"
        ? `<div class="result-new-hearts" aria-label="なかよし ${item.to} / 5">${[5,4,3,2,1].map((level) => `<span class="${level <= item.to ? "is-earned" : ""} ${level > item.from && level <= item.to ? "is-gained" : ""}">♥</span>`).join("")}</div>`
        : `<div class="result-new-energy" aria-label="エネルギー ${item.to} / ${item.required}"><div class="result-new-energy-tank"><span class="result-new-energy-stack${item.from ? "" : " is-only-gain"}"><i style="height:${Math.min(100, item.from / item.required * 100)}%"></i><b style="height:${Math.min(100, Math.max(0, item.to - item.from) / item.required * 100)}%"></b></span></div><strong>${item.to}<small>/ ${item.required}</small></strong></div>`;
      return `<article class="result-new-progress-card"><div class="result-new-progress-vehicle"><img${imageClass} src="${image}" alt="${item.vehicle.nameJa}" decoding="async"><span>${item.vehicle.nameEn}</span></div><div class="result-new-meter"><b>${item.type === "friendship" ? "なかよし" : "エネルギー"}</b>${meter}</div></article>`;
    }).join("");
    const getSection = $("result-gets-section");
    const visibleGets = state.sessionResultGets.filter(item => item.incubatorSlot == null);
    getSection.hidden = visibleGets.length === 0;
    $("result-gets-list").innerHTML = visibleGets.map((item) => {
      const vehicle = vehicles[item.vehicleIndex];
      const master = item.stage === 5;
      const image = item.kind === "fusion" ? beastPath(item.vehicleIndex) : item.kind === "buddy" ? window.BuddyHatch.get(item.vehicleIndex).src : item.kind === "egg" ? eggArtworkPath(item.vehicleIndex) : resultArtworkPath(item.vehicleIndex, Math.min(5, item.stage + 1), master);
      const imageClass = isEquippedSuperRobotArtwork(image) ? " class=\"is-equipped-super-robot\"" : "";
      return `<article class="result-new-get-card"><img${imageClass} src="${image}" alt="${vehicle.nameJa}" decoding="async"><div><span>${resultRewardLabel(item)}</span><strong>GET!</strong></div><i aria-hidden="true">✦</i></article>`;
    }).join("");
    $("result-correct-count").textContent = `${state.initialCorrect} / ${state.questions.length}`;
  }
  function formatTime(ms) {
    const totalSeconds = Math.floor(ms / 1000), minutes = Math.floor(totalSeconds / 60), seconds = totalSeconds % 60;
    return minutes > 0 ? `${minutes}分${seconds}秒` : `${seconds}秒`;
  }
  function getElapsedTime(now = performance.now()) {
    if (!state.startedAt) return 0;
    const currentPauseMs = state.timerPaused ? now - state.timerPausedAt : 0;
    return Math.max(0, now - state.startedAt - state.pausedTimerMs - currentPauseMs);
  }
  function updateElapsedTime() {
    if (state.startedAt && state.phase !== "start" && state.phase !== "result") $("elapsed-time").textContent = formatTime(getElapsedTime());
  }
  function startTimer() { stopTimer(); updateElapsedTime(); state.timerId = window.setInterval(updateElapsedTime, 250); }
  function stopTimer() { if (state.timerId !== null) { window.clearInterval(state.timerId); state.timerId = null; } }
  function pauseGameTimer() {
    if (!state.startedAt || state.timerPaused) return;
    updateElapsedTime();
    state.timerPaused = true;
    state.timerPausedAt = performance.now();
    stopTimer();
  }
  function resumeGameTimer() {
    if (!state.timerPaused) return;
    state.pausedTimerMs += performance.now() - state.timerPausedAt;
    state.timerPaused = false;
    state.timerPausedAt = 0;
    if (state.startedAt && state.phase !== "start" && state.phase !== "result") startTimer();
  }
  function startQuestionTimeout() {
    stopQuestionTimeout();
    state.questionDeadline = Date.now() + questionTimeoutMs;
    const runId = state.runId;
    state.questionTimeoutId = window.setTimeout(() => {
      if (runId === state.runId) checkQuestionTimeout();
    }, questionTimeoutMs + 50);
  }
  function stopQuestionTimeout() {
    if (state.questionTimeoutId !== null) { window.clearTimeout(state.questionTimeoutId); state.questionTimeoutId = null; }
    state.questionDeadline = 0;
  }
  function clearRetryAutoStartTimer() {
    if (state.retryAutoStartTimer !== null) { window.clearTimeout(state.retryAutoStartTimer); state.retryAutoStartTimer = null; }
  }
  function scheduleRetryAutoStart() {
    clearRetryAutoStartTimer();
    const runId = state.runId;
    state.retryAutoStartTimer = window.setTimeout(() => {
      state.retryAutoStartTimer = null;
      if (runId !== state.runId || state.phase !== "retry" || !state.transitioning || state.queue.length === 0) return;
      runAnswerTransition(() => displayQuestion(state.queue.shift()));
    }, retryStartDelayMs);
  }
  function clearIdleGuide() {
    if (state.idleGuideTimer !== null) { window.clearTimeout(state.idleGuideTimer); state.idleGuideTimer = null; }
    const guide = $("idle-guide");
    if (guide) guide.hidden = true;
  }
  function showIdleGuide() {
    state.idleGuideTimer = null;
    if (!state.current || state.transitioning || state.confirmingAnswer || !$("play-screen").classList.contains("active")) return;
    const stage = $("play-stage");
    const target = state.mode === "numbercards"
      ? $("number-card-grid").querySelector(`.number-card[data-number="${state.numberCards?.nextNumber}"]`)
      : (state.mode === "counting1" || state.mode === "counting2")
        ? $("counting-keypad-grid").querySelector(`.counting-key[data-counting-number="${state.current?.value}"]`)
        : $("assist-button");
    if (!target || target.disabled) return;
    const stageRect = stage.getBoundingClientRect(), targetRect = target.getBoundingClientRect();
    const scale = stageRect.width / stageCanvasWidth || 1;
    const guide = $("idle-guide");
    const targetCenterX = (targetRect.left + targetRect.width / 2 - stageRect.left) / scale;
    const targetCenterY = (targetRect.top + targetRect.height / 2 - stageRect.top) / scale;
    guide.style.left = `${targetCenterX + 74}px`;
    guide.style.top = `${Math.max(74, targetCenterY - 46)}px`;
    guide.hidden = false;
  }
  function resetIdleGuideTimer() {
    clearIdleGuide();
    if (!state.current || state.transitioning || state.confirmingAnswer || (state.phase !== "initial" && state.phase !== "retry")) return;
    state.idleGuideTimer = window.setTimeout(showIdleGuide, idleGuideDelayMs);
  }
  function noteQuestionActivity() {
    clearIdleGuide();
    if (!state.transitioning && state.current) resetIdleGuideTimer();
  }
  function checkQuestionTimeout() {
    if (!state.questionDeadline || Date.now() < state.questionDeadline) return;
    if ((state.phase !== "initial" && state.phase !== "retry") || state.transitioning || !state.current) return;
    handleQuestionTimeout();
  }
  function handleQuestionTimeout() {
    stopQuestionTimeout(); saveCollection();
    silenceBackgroundMusicForIdle();
    state.preparedNextQuestionVisual = null;
    state.runId += 1; state.phase = "start"; state.transitioning = false; state.startedAt = 0; state.timerPaused = false; state.timerPausedAt = 0; state.pausedTimerMs = 0; state.current = null;
    state.confirmingAnswer = false; state.quotientInput = ""; state.remainderInput = ""; state.inputMode = "quotient";
    state.preparedInitialVehicleIndex = null;
    prepareInitialVehicle();
    clearRetryAutoStartTimer(); clearIdleGuide(); stopTimer(); stopCollectionTimer(); state.collectionUsed = false; setKeypadDisabled(false);
    $("answer-confirm").hidden = true; $("quit-confirm").hidden = true; $("time-up").hidden = true;
    showFixedScreenWhenReady("start-screen");
  }
  function endToStart({ keepTimeUp = false } = {}) {
    resetCapsuleDialog();
    state.preparedNextQuestionVisual = null;
    state.runId += 1; state.phase = "start"; clearRetryAutoStartTimer(); clearIdleGuide(); stopQuestionTimeout(); stopTimer(); stopCollectionTimer(); state.startedAt = 0; state.timerPaused = false; state.timerPausedAt = 0; state.pausedTimerMs = 0;
    state.confirmingAnswer = false; state.confirmingQuit = false; state.current = null; state.collectionUsed = false; state.collectionNewVehicleIndexes = new Set(); state.preparedInitialVehicleIndex = null;
    setCollectionPresentationMode("browse");
    window.speechSynthesis?.cancel();
    prepareInitialVehicle();
    $("answer-confirm").hidden = true; $("quit-confirm").hidden = true;
    if (!keepTimeUp) $("time-up").hidden = true;
    showFixedScreenWhenReady("start-screen", [], () => {
      if (keepTimeUp) $("time-up").hidden = true;
      state.collectionClosing = false;
    });
  }

  function endToModeSelect() {
    cancelDailyMissionAttempt();
    discardRoundTransaction();
    const request = vehicleRequestHandoff;
    vehicleRequestHandoff = null;
    closeIncubatorRoom();
    const keepTimeUp = !$("time-up").hidden;
    $("collection-exit-confirm").hidden = true;
    stopResultTimer();
    resetCapsuleDialog();
    state.preparedNextQuestionVisual = null;
    state.runId += 1; state.phase = "start"; clearRetryAutoStartTimer(); clearIdleGuide(); stopQuestionTimeout(); stopTimer(); stopCollectionTimer(); state.startedAt = 0; state.timerPaused = false; state.timerPausedAt = 0; state.pausedTimerMs = 0;
    state.confirmingAnswer = false; state.confirmingQuit = false; state.current = null; state.collectionUsed = false; state.collectionNewVehicleIndexes = new Set(); state.preparedInitialVehicleIndex = null;
    window.speechSynthesis?.cancel();
    prepareInitialVehicle();
    $("answer-confirm").hidden = true; $("quit-confirm").hidden = true;
    if (!keepTimeUp) $("time-up").hidden = true;
    renderModeSelectMission();
    showFixedScreenWhenReady("mode-select-screen", [], () => {
      $("time-up").hidden = true;
      state.collectionClosing = false;
      if (request && request.profileId === profileStore.getActiveProfileId() && request.date === japanDateKey() && request.qa === qaProgressModeEnabled()) openVehicleRequest(request.qa);
      else resumeVehicleRequest();
    });
  }

  function resumeVehicleRequest() {
    if (qaProgressModeEnabled() || questBonusClaimedDate() !== japanDateKey()) return;
    try {
      if (window.MQVehicleRequest.hasPending(localStorage, profileStore.getActiveProfileId(), japanDateKey())) openVehicleRequest();
    } catch (error) { console.error("Vehicle request resume failed", error); }
  }

  function openVehicleRequest(qa = false) {
    const profileId = profileStore.getActiveProfileId(), date = japanDateKey();
    if (!profileId || (!qa && (qaProgressModeEnabled() || questBonusClaimedDate() !== date))) return;
    window.MQVehicleRequest.open({ profileId, playerName:profileStore.getActiveProfile()?.displayName || "ぷれいやー", date, qa, onClose:() => { renderModeSelectMission(); showFixedScreenWhenReady("mode-select-screen", []); }, valid:() => profileId === profileStore.getActiveProfileId() && date === japanDateKey() && qa === qaProgressModeEnabled() });
  }

  function renderCollectionBaseTitle() {
    const profile = profileStore.getActiveProfile();
    const playerName = profile?.displayName || "プレイヤー";
    const title = $("collection-header-title");
    const ruby = document.createElement("ruby");
    ruby.append(document.createTextNode("秘密基地"));
    const rt = document.createElement("rt");
    rt.textContent = "ひみつきち";
    ruby.append(rt);
    title.replaceChildren(document.createTextNode(`${playerName}のロボット`), ruby);
  }
  function setCollectionPresentationMode(mode = "browse") {
    state.collectionMode = mode;
    closeIncubatorRoom();
    refreshIncubatorButton();
    state.rewardCardInputLocked = false;
    setRewardScreenInputLock(false);
    const selectionMode = mode === "phonics-reward-select";
    // Use the regular garage background in both modes.
    $("collection-screen").classList.toggle("is-phonics-reward-select", selectionMode);
    if (!selectionMode) $("collection-screen").classList.remove("is-quest-reward-select");
    if (selectionMode) $("collection-header-title").innerHTML = "どののりものが<ruby>育<rt>そだ</rt></ruby>つかな？";
    else renderCollectionBaseTitle();
    if (!selectionMode) {
      $("phonics-grow-confirm").hidden = true;
      $("phonics-reward-intro").hidden = true;
      $("collection-screen").classList.remove("is-phonics-reward-intro-open");
      state.phonicsRewardSelectedVehicleIndex = null;
      state.phonicsScanInProgress = false;
      document.getElementById("phonics-cross-scan")?.remove();
      document.getElementById("phonics-reward-scrim")?.remove();
      document.getElementById("phonics-scan-showcase")?.remove();
      $("collection-screen").classList.remove("is-phonics-scanning","is-phonics-winner-selected","is-phonics-reward-handoff-pending");
      $("reward-screen").classList.remove("phonics-reward-overlay");
    }
  }
  function seedPatrolCarForPhonicsRewardIfNeeded() {
    if (state.rewardProgress.some((progress) => progress?.discovered)) return;
    const progress = vehicleProgress(0);
    progress.discovered = true;
    progress.stage = 2;
    progress.friendship = 0;
    progress.friendly = false;
    progress.energy = 0;
    progress.masterMedal = false;
    saveCollectionProgress();
    try {
      profileStore.appendAcquisitionHistory({
        vehicleId: vehicles[0].stem,
        mode: "phonics",
        source: "phonics_fallback",
        acquisitionType: "vehicle_discovered",
        displayForm: "vehicle",
        displayStage: 2
      });
    } catch (_) {}
  }

  // Pick from all discovered vehicles, regardless of rarity.
  function randomPhonicsRewardVehicleIndex() {
    const eligible = vehicles.filter((vehicle) => vehicleProgress(vehicle.index).discovered);
    return (eligible[Math.floor(Math.random() * eligible.length)] || vehicles[0]).index;
  }
  function scanPause(ms) { return new Promise((resolve) => window.setTimeout(resolve, ms)); }
  async function runPhonicsCrossScan({selectedVehicleIndex = null, skipSearch = false} = {}) {
    if (state.collectionMode !== "phonics-reward-select" || state.phonicsScanInProgress) return;
    state.phonicsScanInProgress = true;
    lockRewardCards();
    stopCollectionTimer();
    $("phonics-reward-intro").hidden = true;
    $("collection-screen").classList.remove("is-phonics-reward-intro-open");
    const vehicleIndex = Number.isInteger(selectedVehicleIndex) ? selectedVehicleIndex : randomPhonicsRewardVehicleIndex();
    state.phonicsRewardSelectedVehicleIndex = vehicleIndex;
    if (skipSearch) {
      stopQuestBonusTimer();
      $("phonics-grow-confirm").hidden = true;
    }
    const grid = $("collection-grid");
    const cards = [...grid.querySelectorAll(".collection-card")];
    const target = cards.find((card) => Number(card.dataset.vehicle) === vehicleIndex);
    if (!target) { state.phonicsScanInProgress = false; applyPhonicsRewardGrowth(vehicleIndex); return; }
    const stage = $("collection-stage");
    const stageRect = stage.getBoundingClientRect(), targetRect = target.getBoundingClientRect();
    // Convert viewport coordinates into stage CSS pixels (the stage is scaled on iPad).
    const scaleX = stageRect.width / stage.offsetWidth, scaleY = stageRect.height / stage.offsetHeight;
    const stageWidth = stage.offsetWidth, stageHeight = stage.offsetHeight;
    const x=(targetRect.left-stageRect.left)/scaleX, y=(targetRect.top-stageRect.top)/scaleY;
    const w=targetRect.width/scaleX, h=targetRect.height/scaleY;
    const centerX=x+w/2, centerY=y+h/2;
    const overlay=document.createElement("div");
    overlay.id="phonics-cross-scan";
    overlay.className="phonics-cross-scan";
    overlay.setAttribute("aria-hidden","true");
    overlay.innerHTML='<div class="phonics-scan-darkness"></div><div class="phonics-scan-beam phonics-scan-column"></div><div class="phonics-scan-beam phonics-scan-row"></div><div class="phonics-scan-impact"></div>';
    stage.append(overlay);
    $("collection-screen").classList.add("is-phonics-scanning");
    const darkness=overlay.querySelector(".phonics-scan-darkness");
    const column=overlay.querySelector(".phonics-scan-column"), row=overlay.querySelector(".phonics-scan-row"), impact=overlay.querySelector(".phonics-scan-impact");
    // One animation clock drives BOTH the beam and its reveal aperture.
    // No asynchronous WAAPI-vs-requestAnimationFrame tracking lag.
    const paintMask=(axis,center,radius)=>{
      const direction=axis==="X"?"right":"bottom";
      const moving=`linear-gradient(to ${direction},black ${center-radius}px,transparent ${center}px,black ${center+radius}px)`;
      const gradient=axis==="Y" ? `linear-gradient(to right,black ${centerX-w*.9}px,transparent ${centerX}px,black ${centerX+w*.9}px),${moving}` : moving;
      darkness.style.maskImage=gradient;
      darkness.style.webkitMaskImage=gradient;
    };
    const move=(beam,axis,targetCenter,dimension)=>new Promise(resolve=>{
      const span=axis==="X"?stageWidth:stageHeight;
      const size=dimension*1.25, radius=dimension*.9;
      beam.style[axis==="X"?"width":"height"]=size+"px";
      beam.style[axis==="X"?"height":"width"]="100%";
      // Beam CENTER reaches the actual full-stage boundaries before reversing.
      const stops=[0,span,0,targetCenter];
      const duration=6200, segments=[0,.32,.64,1];
      const started=performance.now();
      const tick=now=>{
        const progress=Math.min(1,(now-started)/duration);
        let segment=0;
        while(segment<2&&progress>segments[segment+1])segment++;
        const fraction=Math.max(0,Math.min(1,(progress-segments[segment])/(segments[segment+1]-segments[segment])));
        const eased=fraction*fraction*(3-2*fraction);
        const center=stops[segment]+(stops[segment+1]-stops[segment])*eased;
        beam.style.transform=axis==="X"
          ?`translate3d(${center-size/2}px,0,0)`
          :`translate3d(0,${center-size/2}px,0)`;
        paintMask(axis,center,radius);
        if(progress<1)window.requestAnimationFrame(tick);
        else resolve();
      };
      window.requestAnimationFrame(tick);
    });
    try {
      // Two bounces: far edge, near edge, then selected column.
      if (!skipSearch) {
      await move(column,"X",centerX,w);
      column.classList.add("is-locked");
      // Preserve the already-selected column while searching for the row.
      // Keep the chosen column visible throughout the half-second pause.
      paintMask("X",centerX,w*.9);
      darkness.classList.add("is-column-locked");
      darkness.style.setProperty("--locked-column-center",centerX+"px");
      darkness.style.setProperty("--locked-column-radius",w*.9+"px");
      await scanPause(500);
      // Two bounces: bottom, top, then selected row.
      await move(row,"Y",centerY,h);
      row.classList.add("is-locked");
      await scanPause(290);
      }
      // Flash ONLY after the row and column are both fully resolved.
      Object.assign(impact.style,{left:x+"px",top:y+"px",width:w+"px",height:h+"px"});
      impact.classList.add("is-revealed");
      target.classList.add("is-phonics-scan-winner");
      $("collection-screen").classList.add("is-phonics-winner-selected");
      darkness.style.opacity="1";
      darkness.style.webkitMaskImage="none";
      darkness.style.maskImage="none";
      column.style.opacity="0";
      row.style.opacity="0";
      await scanPause(skipSearch ? 400 : 900);
      await showChargeScene(target, vehicleIndex, phonicsGrowthAmounts(), "search");
      // Keep the same neutral darkness throughout all reward phases.
      // Install before the scan darkness goes away, so no bright frame leaks.
      if (!document.getElementById("phonics-reward-scrim")) {
        const scrim=document.createElement("div");
        scrim.id="phonics-reward-scrim";
        scrim.className="phonics-reward-scrim";
        stage.append(scrim);
      }
    } catch (error) {
      console.error("Scan presentation failed", error);
    } finally {
      overlay.remove();
      $("collection-screen").classList.remove("is-phonics-scanning");
      target.classList.remove("is-phonics-scan-winner");
      state.phonicsScanInProgress = false;
    }
    if (state.collectionMode === "phonics-reward-select") {
      $("collection-screen").classList.add("is-phonics-reward-handoff-pending");
      applyPhonicsRewardGrowth(vehicleIndex, openNormalCollectionAfterPhonicsReward);
    }
  }
  function phonicsGrowthAmounts() {
    if (questBonusSelecting) return { friendship:5, energy:9 + (dailyMissionState().questRewardLevel || levelSystem.levelAt(profileStore.getPointLedger()?.total || 0)) };
    return phonicsYoutube.rewardAlmostZero
      ? { friendship:1, energy:5 }
      : { friendship:5, energy:15 };
  }
  function phonicsGrowthAmountLabel(vehicleIndex) {
    const progress = vehicleProgress(vehicleIndex);
    const amounts = phonicsGrowthAmounts();
    return timeEnergySelecting ? (progress.friendly ? `タイムボーナス\nエネルギー +${timeEnergyAllocation()?.amount || 0}` : `タイムボーナス\n♥ +${Math.min(timeEnergyAllocation()?.amount || 0, 5)}`) : (progress.friendly ? `エネルギー +${amounts.energy}` : `${questBonusSelecting ? "ハート" : "♥"} +${amounts.friendship}`);
  }
  function openPhonicsGrowConfirm(vehicleIndex) {
    const progress = vehicleProgress(vehicleIndex);
    if (!progress.discovered || state.collectionMode !== "phonics-reward-select" || rewardCardsLocked()) return;
    state.phonicsRewardSelectedVehicleIndex = vehicleIndex;
    $("phonics-grow-vehicle-name").textContent = vehicles[vehicleIndex].nameJa;
    $("phonics-grow-amount").textContent = phonicsGrowthAmountLabel(vehicleIndex);
    $("phonics-grow-confirm").hidden = false;
    $("phonics-grow-accept").focus();
  }
  function closePhonicsGrowConfirm() {
    $("phonics-grow-confirm").hidden = true;
    state.phonicsRewardSelectedVehicleIndex = null;
  }
  // A browse session starts only after the entry movie and its fade.
  let garageEntryPending = null;
  let garageEntryBgmBlocked = false;
  function playGarageEntryMovie(prepare, durationMs, coverScene = null) {
    if (garageEntryPending) return garageEntryPending;
    garageEntryPending = (async()=>{
      let unlockScene=null, invitation=null;
      try {
        const runId=state.runId;
        await playGarageEntryTransition(async()=>{
          if(runId!==state.runId)return;
          // Prepare the entire notification before the garage is exposed, even
          // if the movie cannot play. A single in-stage layer owns scrim and panel.
          unlockScene=prepareIncubatorUnlock(runId);
          // One notice at a time: the invitation waits for a later visit.
          const inviting=unlockScene?null:prepareFusionInvitation();
          await prepare();
          invitation=await inviting;
        },{coverScrim:coverScene,beforeReveal:()=>Boolean(unlockScene),protectUnlock:incubatorState().unlocked>incubatorState().announced});
        coverScene?.remove();
        if(unlockScene)await announceIncubatorUnlock(runId,unlockScene);
        if(invitation&&runId===state.runId)await runFusionScene(invitation);
        if(runId!==state.runId||activeScreenId()!=="collection-screen")return;
        state.collectionDeadline=Date.now()+durationMs;
        updateCollectionClock();
        state.collectionTimerId=window.setInterval(updateCollectionClock,200);
      }finally{coverScene?.remove();invitation?.remove();unlockScene?.scrim.remove();garageEntryPending=null;}
    })();
    return garageEntryPending;
  }
  // The doors are fully lost in the light at 1.7s of the 2s movie. The garage
  // starts to appear there, while the movie and its sound play to the end.
  const garageEntryRevealAtSeconds = 1.7;
  const garageEntryFadeMs = 900;
  async function playGarageEntryTransition(prepare,{beforeReveal,coverDialog,coverScrim,protectUnlock=false}={}) {
    const runId = state.runId;
    const layer = document.createElement("div");
    layer.id = "garage-entry-movie";
    layer.setAttribute("aria-hidden", "true");
    // Keep the outgoing screen visible until the browser presents a decoded frame.
    Object.assign(layer.style, {position:"absolute",inset:"0",zIndex:"2147483646",background:"transparent",opacity:"0",overflow:"hidden",touchAction:"none"});
    const video = document.createElement("video");
    video.src = "./assets/movies/garage/garage_entry.mp4";
    video.preload = "auto";
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    Object.assign(video.style, {position:"absolute",inset:"0",display:"block",width:"100%",height:"100%",minWidth:"0",minHeight:"0",maxWidth:"none",maxHeight:"none",objectFit:"cover",objectPosition:"center",pointerEvents:"none"});
    if(protectUnlock){
      // Cover the garage even before the first decoded video frame. Keep the
      // video hidden until it is ready so the browser cannot expose the grid.
      layer.style.background="#050c1b";
      layer.style.opacity="1";
      video.style.visibility="hidden";
    }
    layer.append(video);
    $("app").append(layer);
    const block = e => { e.preventDefault(); e.stopImmediatePropagation(); };
    const events = ["click","pointerdown","pointerup","touchstart","touchmove","touchend","keydown"];
    events.forEach(type => window.addEventListener(type, block, {capture:true,passive:false}));
    let ready = null;
    let revealed = false;
    garageEntryBgmBlocked = true;
    if (state.bgmGroup === "collection" || state.desiredBgmGroup === "collection") stopBackgroundMusic({ clearDesired: true });
    const prepareOnce = () => ready || (ready = Promise.resolve().then(prepare));
    // Freeze the actual final frame, not an approximated white color.
    // This retains its exact light gradient and color through the reveal.
    const freezeFinalFrame = () => {
      try {
        const light = document.createElement("canvas");
        light.width = video.videoWidth;
        light.height = video.videoHeight;
        const ctx = light.getContext("2d");
        if (!ctx || !light.width || !light.height) throw new Error("Final frame unavailable");
        ctx.drawImage(video, 0, 0);
        light.style.cssText = video.style.cssText;
        layer.append(light);
        video.style.visibility = "hidden";
      } catch (_) {
        // A paused video frame is the fallback if canvas is unavailable.
      }
    };
      try {
        await new Promise(resolve => {
          let done = false;
          let frameId = null;
          let rafId = null;
          let lightRafId = null;
          const watchLight = () => {
            if (done) return;
            if (video.currentTime >= garageEntryRevealAtSeconds) finish(true);
            else lightRafId = window.requestAnimationFrame(watchLight);
          };
          const reveal = () => {
            if (done || revealed || video.readyState < 2 || document.hidden) return;
            revealed = true;
            video.style.visibility="visible";
            layer.style.opacity = "1";
            // Safari can composite the transparent video layer one frame late.
            // Keep the outgoing scene mounted through the first visible paint.
            coverScrim?.remove();
            if(coverDialog?.open)coverDialog.close();
            // The unlock notice cuts in without a fade, so it waits for the end.
            if (!protectUnlock) watchLight();
            rafId = requestAnimationFrame(() => {
              rafId = requestAnimationFrame(() => {
                if (!done && runId === state.runId) void prepareOnce();
              });
            });
          };
          const onPlaying = () => {
            if (typeof video.requestVideoFrameCallback === "function") {
              frameId = video.requestVideoFrameCallback(reveal);
            } else {
              rafId = window.requestAnimationFrame(() => {
                rafId = window.requestAnimationFrame(reveal);
              });
            }
          };
          const finish = (success = false) => {
            if (done) return;
            done = true;
            clearTimeout(timeout);
            document.removeEventListener("visibilitychange", onVisibility);
            video.removeEventListener("playing", onPlaying);
            if (frameId !== null) video.cancelVideoFrameCallback?.(frameId);
            if (rafId !== null) window.cancelAnimationFrame(rafId);
            if (lightRafId !== null) window.cancelAnimationFrame(lightRafId);
            if (!(success && revealed)) video.pause();
            resolve();
          };
          const onVisibility = () => { if (document.hidden) finish(); };
          const timeout = window.setTimeout(finish, 3500);
          document.addEventListener("visibilitychange", onVisibility);
          video.addEventListener("playing", onPlaying, {once:true});
          video.addEventListener("ended", () => {
            if (revealed) freezeFinalFrame();
            finish(true);
          }, {once:true});
          video.addEventListener("error", () => finish(), {once:true});
          video.muted = document.hidden || audioMutedForBackground;
          if (document.hidden) finish();
          else video.play().catch(() => { if (!done) { video.muted = true; video.play().catch(() => finish()); } });
        });
        // In the playback failure path, retain an opaque cover while preparing.
        if(!revealed){layer.style.background="#050c1b";layer.style.opacity="1";}
        await prepareOnce();
        if (runId !== state.runId) return;
        if(coverDialog?.open)coverDialog.close();
        coverScrim?.remove();
        const hasUnlock=beforeReveal?.()===true;
        if(hasUnlock){
          // Commit the complete garage + scrim + notification under the final
          // video frame before releasing it. No native top-layer handoff.
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          if(runId!==state.runId)return;
          layer.remove();
        }else if (revealed) {
          // Commit the opaque light before animating to transparent.
          layer.style.transition = `opacity ${garageEntryFadeMs}ms ease-out`;
          void layer.offsetWidth;
          layer.style.opacity = "0";
          await new Promise(resolve => window.setTimeout(resolve, garageEntryFadeMs));
        }
        if (runId !== state.runId) return;
        garageEntryBgmBlocked = false;
        if (activeScreenId() === "collection-screen") syncBackgroundMusicForActiveScreen();
        events.forEach(type => window.removeEventListener(type, block, true));
        layer.remove();
      } finally {
        garageEntryBgmBlocked = false;
        video.pause();
        layer.remove();
        events.forEach(type => window.removeEventListener(type, block, true));
      }
  }
  function openNormalCollectionAfterPhonicsReward(durationMs = normalCollectionDurationMs, coverScene = null) {
    if (garageEntryPending) { coverScene?.remove(); return; }
    return playGarageEntryMovie(() => {
      stopCollectionTimer();
      state.collectionClosing = false;
      setBackgroundMusicDucked(false);
      setCollectionPresentationMode("browse");
      document.getElementById("phonics-reward-scrim")?.remove();
      $("collection-screen").classList.remove("is-phonics-reward-handoff-pending","is-phonics-winner-selected");
      $("reward-screen").classList.remove("phonics-reward-overlay");
      resetCapsuleDialog();
      state.collectionDeadline = 0;
      updateCapsuleHeader();
      state.collectionShowSessionMarkers = true;
      prepareCollectionCategoryTabs();
      setCollectionCategory("summary");
      // Keep the existing garage cards mounted to avoid flashing empty images.
      $("collection-grid").querySelectorAll(".collection-card").forEach((card) => {
        // Reward selection may disable cards; browsing must restore their detail links.
        card.disabled = false;
        card.removeAttribute("aria-disabled");
        // Remaining-to-next-stage badges belong only to bonus selection.
        card.querySelector(".card-bonus-remaining")?.remove();
        const idx = Number(card.dataset.vehicle);
        const progress = vehicleProgress(idx);
        const status = card.querySelector(".collection-card-status");
        if (status?.classList.contains("collection-card-energy")) {
          const max = requiredEnergyForProgress(progress);
          const fill = status.querySelector("i");
          if (fill) fill.style.height = Math.min(100, activeEnergy(progress) / max * 100)+"%";
          status.setAttribute("aria-label", `エネルギー ${activeEnergy(progress)} / ${max}`);
        }
        if (idx === state.phonicsLastRewardVehicleIndex) {
          card.classList.add("is-up");
          const hearts = card.querySelector(".collection-card-hearts");
          if (hearts) {
            hearts.setAttribute("aria-label", `なかよし ${progress.friendship} / 5`);
            hearts.querySelectorAll("i").forEach((heart, i) => heart.classList.toggle("is-earned", 5-i <= progress.friendship));
          }
          if (progress.friendly && hearts) {
            hearts.remove();
            const energy = document.createElement("span");
            energy.className = "collection-card-status collection-card-energy";
            energy.setAttribute("aria-label", `エネルギー ${activeEnergy(progress)} / ${requiredEnergyForProgress(progress)}`);
            const bar = document.createElement("i");
            bar.style.height = Math.min(100,activeEnergy(progress) / requiredEnergyForProgress(progress)*100)+"%";
            energy.append(bar);
            card.append(energy);
          }
          updateEgg(card, "card-egg", idx, progress.egg);
          updateCardMode(card, progress);
          const correctStage = progress.masterMedal ? 5 : Math.max(2,Math.min(5,progress.stage));
          if (Number(card.dataset.stage) !== correctStage) {
            card.dataset.stage = String(correctStage);
            const art = card.querySelector(".card-vehicle");
            if (art) art.src = answerArtworkPath(idx,correctStage);
          }
          card.querySelector(".card-vehicle")?.classList.toggle("is-pre-friendship",!progress.friendly && correctStage === 2);
        }
      });
      sizeCollectionStage();
      showScreen("collection-screen");
    }, durationMs, coverScene);
  }
  let vehicleRequestHandoff = null;
  function finishDailyQuestBonusToCollection() {
    vehicleRequestHandoff = { profileId:profileStore.getActiveProfileId(), date:japanDateKey(), qa:qaProgressModeEnabled() };
    if (!vehicleRequestHandoff.qa) {
      try { window.MQVehicleRequest.markPending(localStorage, vehicleRequestHandoff); } catch (error) { console.error("Vehicle request pending save failed", error); }
    }
    dailyBonusFlow = false;
    const light = fusionLightToShow;
    fusionLightToShow = null;
    if (!light) { openNormalCollectionAfterPhonicsReward(missionCollectionDurationMs); return; }
    void playFusionLight(light).then(scene => openNormalCollectionAfterPhonicsReward(missionCollectionDurationMs, scene));
  }
  function applyPhonicsRewardGrowth(vehicleIndex, onFinished = () => openNormalCollectionAfterPhonicsReward()) {
    if (!Number.isInteger(vehicleIndex)) return;
    const progress = vehicleProgress(vehicleIndex);
    if (!progress.discovered) return;
    state.collectionClosing = true;
    stopCollectionTimer();
    if (questBonusSelecting) stopQuestBonusTimer();
    $("phonics-grow-confirm").hidden = true;
    state.phonicsRewardSelectedVehicleIndex = null;
    state.phonicsLastRewardVehicleIndex = vehicleIndex;
    const amounts = phonicsGrowthAmounts();
    if (questBonusSelecting) {
      stopQuestBonusTimer();
      if (questBonusSelectionDate !== japanDateKey()) {
        // The quest reward expires at the Japan-day boundary; never credit yesterday's quest.
        questBonusSelecting = false;
        dailyBonusFlow = false;
        questBonusClaimPendingDate = null;
        endToModeSelect();
        return;
      }
      if (!questBonusSelectionDate || questBonusSelectionProfileId !== profileStore.getActiveProfileId()
        || questBonusClaimedDate() === questBonusSelectionDate) return;
      questBonusClaimPendingDate = questBonusSelectionDate;
    }
    // The normal reward, incubator gains and quest claim share one progress commit.
    beginRoundTransaction();
    roundTransaction.deferEggCheckpoint = true;
    let reward = null, incubatorRewards = [];
    if (!progress.friendly) {
      progress.friendship = Math.min(5, progress.friendship + amounts.friendship);
      if (progress.friendship === 5) {
        reward = commitAcquisition({ vehicleIndex, acquisitionType: "friendship_complete", stage: 1, source: "phonics" });
      }
      if (!reward) saveCollectionProgress();
    } else {
      const gain = applyEnergyGain(progress, vehicleIndex, amounts.energy);
      reward = gain.reward;
      roundTransaction.incubatorEarned = amounts.energy;
    }
    incubatorRewards = commitRoundTransaction() || [];
    // The selected quest charge and its once-per-day claim are saved together.
    const completedQuestBonus = questBonusSelecting;
    if (questBonusSelecting) { questBonusSelecting = false; questBonusSelectionDate = null; questBonusSelectionProfileId = null; }
    if (completedQuestBonus) onFinished = finishDailyQuestBonusToCollection;
    // Retain the existing card DOM and artwork; only patch progress indicators.
    const finishWithIncubator = () => playIncubatorAchievements(incubatorRewards, onFinished);
    if (reward) {
      showReward(reward, false, finishWithIncubator);
      return;
    }
    finishWithIncubator();
  }
  function startPhonicsRewardVehicleSelection() {
    void runPhonicsCrossScan();
  }
  function cancelPhonicsRewardSelection() {
    $("phonics-reward-intro").hidden = true;
    $("collection-screen").classList.remove("is-phonics-reward-intro-open");
    setCollectionPresentationMode("browse");
    endToModeSelect();
  }
  async function openPhonicsRewardSelection({ quest = false } = {}) {
    // Start decoding during target selection, rather than at the popup.
    void preloadFanfareSounds().catch(() => []);
    // Starting another bonus selection must release the previous charge animation's
    // dark scrim/showcase. These are not part of the selection screen.
    document.getElementById("phonics-reward-scrim")?.remove();
    document.getElementById("phonics-scan-showcase")?.remove();
    $("collection-screen").classList.remove("is-phonics-reward-handoff-pending", "is-phonics-winner-selected", "is-phonics-scanning");
    $("reward-screen").classList.remove("phonics-reward-overlay");
    stopQuestBonusTimer();
    stopCollectionTimer();
    state.collectionClosing = false;
    state.collectionUsed = true;
    seedPatrolCarForPhonicsRewardIfNeeded();
    state.collectionNewVehicleIndexes = new Set();
    state.resultStartProgress = state.rewardProgress.map((progress) => ({ ...progress }));
    await preloadCollectionVehicleArtwork();
    setCollectionPresentationMode("phonics-reward-select");
    state.collectionDeadline = 0;
    state.collectionShowSessionMarkers = false;
    setCollectionCategory("summary");
    renderCollectionGrid({ showSessionMarkers: false });
    sizeCollectionStage();
    $("collection-seconds").textContent = "60";
    $("detail-seconds").textContent = "60";
    showScreen("collection-screen");
    $("collection-screen").classList.add("is-phonics-reward-intro-open");
    $("phonics-reward-intro").hidden = quest;
    $("collection-screen").classList.toggle("is-quest-reward-select", quest);
    if (quest) {
      $("collection-screen").classList.remove("is-phonics-reward-intro-open");
      $("collection-header-title").innerHTML = `クエスト<ruby>達成<rt>たっせい</rt></ruby>！ ＋${phonicsGrowthAmounts().energy}エネルギー！`;
      if (!timeEnergySelecting) startQuestBonusTimer();
    } else $("phonics-reward-intro-continue").focus();
  }

  // Inventory opens within the 60-second collection session. Only choosing a
  // capsule target pauses that session and starts a separate 30-second clock.
  let capsuleSelecting = false;
  let capsuleChoiceTimer = null;
  let capsuleChoiceDeadline = 0;
  let capsuleCollectionRemainingMs = 0;
  let capsuleToastTimer = null;
  function capsuleEligibleIndexes() {
    return collectionDisplayOrder.filter((index) => {
      const progress = vehicleProgress(index);
      return progress.discovered && progress.friendly;
    });
  }

  // Incubator data is stored alongside reward progress; never use QA data to unlock live slots.
  let incubatorPending = null;
  function incubatorState() {
    const saved = qaProgressModeEnabled() ? profileStore.getActiveQaState().incubator : profileStore.getIncubator();
    return window.MQIncubator.normalize(incubatorPending ?? saved);
  }
  function persistIncubatorState(value) {
    if (qaProgressModeEnabled()) profileStore.setActiveQaState({ ...profileStore.getActiveQaState(), incubator:value });
    else profileStore.setIncubator(value);
    incubatorPending = null;
  }
  function releaseIncubatorTarget(vehicleIndex) {
    const model = incubatorState();
    model.targets = model.targets.map(t => t === vehicleIndex ? null : t);
    incubatorPending = model;
  }
  function markIncubatorTrigger() {
    if (roundTransaction) { roundTransaction.incubatorTrigger = true; return; }
    incubatorPending = window.MQIncubator.unlock(incubatorState(), state.rewardProgress, true);
  }
  function playIncubatorAchievements(rewards, done) {
    const queue = [...(rewards || [])].sort((a,b)=>a.incubatorSlot-b.incubatorSlot);
    if(!queue.length){done();return;}
    const runId=state.runId, profileId=profileStore.getActiveProfileId();
    const valid=()=>runId===state.runId&&profileId===profileStore.getActiveProfileId();
    const room=$("incubator-room");
    const originalScreen=activeScreenId(), originalInputLock=state.rewardScreenInputLocked;
    // A temporary scene snapshot restores the just-completed targets for the
    // explanation only. Persisted progress and released slots are never rolled back.
    let sceneModel={...incubatorState(),targets:[...incubatorState().targets]};
    let sceneProgress=state.rewardProgress.map(p=>({...p}));
    for(const reward of queue){
      sceneModel.targets[reward.incubatorSlot]=reward.vehicleIndex;
      const p=sceneProgress[reward.vehicleIndex];
      if(reward.kind==="buddy"){p.hatched=false;p.energy=200;}
      else{p.hatched=true;p.fusionEnergy=300;}
    }
    const next=async()=>{
      if(!valid())return;
      const reward=queue.shift();
      if(!reward){
        closeIncubatorRoom();
        if(originalScreen&&activeScreenId()!==originalScreen)showScreen(originalScreen);
        setRewardScreenInputLock(originalInputLock);
        done();return;
      }
      // The preceding screen stays visible until the entire room is decoded.
      const ready=await renderIncubatorRoom({model:sceneModel,progress:sceneProgress,highlightSlot:reward.incubatorSlot});
      if(!valid())return;
      if(ready){
        sizeCollectionStage();setIncubatorRoomVisible(true);showScreen("collection-screen");
        setRewardScreenInputLock(true);
        // Keep the focused scene visible for four full seconds after paint.
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        if(!valid())return;
        playIncubatorAchievementSound();
        await new Promise(resolve=>window.setTimeout(resolve,4000));
      }
      if(!valid())return;
      if(reward.kind==="buddy"){sceneProgress[reward.vehicleIndex].hatched=true;}else{sceneModel.targets[reward.incubatorSlot]=null;}
      // The movie overlays the current room; keep it mounted through loading
      // and the following reward. Restore the original screen only once.
      showReward(reward,false,()=>{void next();});
    };
    void next();
  }
  function applyIncubatorSession(earned, previous) {
    const before = window.MQIncubator.reconcile(incubatorState(), previous, state.rewardProgress);
    const result = window.MQIncubator.distribute(before, state.rewardProgress, earned);
    incubatorPending = window.MQIncubator.unlock(result.state, result.progress, earned > 0 && before.targets.some((t,i)=>t!==null && Math.floor(earned*window.MQIncubator.slots[i].rate/100)>0));
    // Capture the pre-incubator progress for result rendering only.
    state.resultProgressBeforeIncubator = state.rewardProgress.map(p => ({...p}));
    state.rewardProgress = result.progress;
    result.rewards.forEach(addCompletedRewardToSession);
    return result.rewards;
  }
  const incubatorAsset = "./assets/ui/collection/incubator/";
  function refreshIncubatorButton() {
    const button = $("incubator-room-button");
    if (button) button.hidden = !incubatorState().unlocked || state.collectionMode !== "browse";
    refreshFusionLabButton();
  }
  // MQ-80: fusion lab. The rules are in fusion-lab.js, the drawing in fusion-lab-scene.js.
  let fusionLightToShow = null;
  let fusionLabOpening = false;
  function savedFusionLab() {
    return qaProgressModeEnabled() ? profileStore.getActiveQaState().fusionLab : profileStore.getFusionLab();
  }
  function saveFusionLab(value) {
    if (qaProgressModeEnabled()) profileStore.setActiveQaState({ ...profileStore.getActiveQaState(), fusionLab:value });
    else profileStore.setFusionLab(value);
    refreshFusionLabButton();
  }
  function refreshFusionLabButton() {
    const button = $("fusion-lab-button");
    if (button) button.hidden = !window.MQFusionLab.normalize(savedFusionLab()).invited || state.collectionMode !== "browse";
  }
  function fusionLabLevel() {
    if (qaProgressModeEnabled()) return profileStore.getActiveQaState().fusionLabLevel || 0;
    return levelSystem.levelAt(profileStore.getPointLedger()?.total || 0);
  }
  function mountFusionScene(options, parent = $("app")) {
    return window.MQFusionLabScene.mount(parent, { audio:audioContext, doneToday:questBonusClaimedDate() === japanDateKey(), ...options });
  }
  async function runFusionScene(scene) {
    setBackgroundMusicDucked(true);
    try { await scene.begin(); await scene.fadeOut(); }
    catch (error) { console.error("Fusion lab scene stopped", error); }
    finally { scene.remove(); setBackgroundMusicDucked(false); }
  }
  // If the pictures are not ready in time, the invitation simply comes on the next visit.
  async function prepareFusionInvitation() {
    if (!window.MQFusionLab.canInvite(savedFusionLab(), fusionLabLevel())) return null;
    if (!await window.MQFusionLabScene.ready(6000)) return null;
    const profileId = profileStore.getActiveProfileId();
    return mountFusionScene({ kind:"invite", lights:0, onInvited() {
      if (profileId === profileStore.getActiveProfileId()) saveFusionLab(window.MQFusionLab.invite());
    } });
  }
  // Later visits are part of the garage: its clock keeps running and stays on show,
  // so the scene sits inside the garage stage, below the clock and the exit question.
  let fusionLabVisit = null;
  function closeFusionLabVisit() {
    const visit = fusionLabVisit;
    fusionLabVisit = null;
    $("collection-screen").classList.remove("is-fusion-lab");
    visit?.remove();
  }
  async function openFusionLab() {
    const open = () => !state.collectionClosing && state.collectionMode === "browse" && !capsuleSelecting
      && activeScreenId() === "collection-screen" && Date.now() < state.collectionDeadline;
    const saved = window.MQFusionLab.normalize(savedFusionLab());
    const runId = state.runId;
    if (fusionLabOpening || fusionLabVisit || !saved.invited || !open()) return;
    fusionLabOpening = true;
    try {
      if (!await window.MQFusionLabScene.ready(10000) || runId !== state.runId || !open()) return;
      const today = japanDateKey(), shown = window.MQFusionLab.view(saved, today);
      cancelCollectionDrag({ restore:true });
      $("collection-screen").classList.add("is-fusion-lab");
      fusionLabVisit = mountFusionScene({ kind:"visit", lights:shown.lights, lost:shown.lost, onExit:exitCollection, onArrived() {
        if (shown.lost) saveFusionLab(window.MQFusionLab.acknowledgeLoss(saved, today));
      } }, $("collection-stage"));
      await runFusionScene(fusionLabVisit);
    } finally { fusionLabOpening = false; closeFusionLabVisit(); }
  }
  // The light is already saved, so a picture that cannot load only skips the scene.
  async function playFusionLight({ from }) {
    if (!await window.MQFusionLabScene.ready(4000)) return null;
    const scene = mountFusionScene({ kind:"charge", lights:from });
    setBackgroundMusicDucked(true);
    try { await scene.begin(); }
    catch (error) { console.error("Fusion lab scene stopped", error); }
    finally { setBackgroundMusicDucked(false); }
    return scene; // It covers the bonus screen until the garage movie starts.
  }
  let incubatorViewed = null;
  function setIncubatorRoomVisible(visible) {
    $("incubator-room").hidden = !visible;
    $("collection-screen").classList.toggle("is-incubator-room", visible);
  }
  function closeIncubatorRoom() {
    const room = $("incubator-room");
    if(incubatorViewed){
      const view=incubatorViewed;incubatorViewed=null;
      if(view.profileId===profileStore.getActiveProfileId()&&view.qa===qaProgressModeEnabled()){
        const model=incubatorState();
        persistIncubatorState({...model,seen:{...model.seen,...view.seen}});
      }
    }
    if (room) { room.querySelector(".incubator-picker")?.remove();room.classList.remove("is-incubator-achievement");room.querySelector(".incubator-achievement-caption")?.remove();setIncubatorRoomVisible(false); }
  }
  async function renderIncubatorRoom({model=incubatorState(),progress=state.rewardProgress,highlightSlot=null}={}) {
    const room = $("incubator-room");
    const root = room.querySelector(".incubator-slots");
    const fragment=document.createDocumentFragment();
    const runId=state.runId;
    window.MQIncubator.slots.forEach((slot,index)=>{
      const card = document.createElement("section"); card.className="incubator-slot";
      const unlocked=index<model.unlocked, target=model.targets[index], p=target===null?null:progress[target];
      card.classList.toggle("is-locked",!unlocked);
      card.classList.toggle("is-incubator-muted",highlightSlot!==null&&index!==highlightSlot);
      card.classList.toggle("is-incubator-highlighted",highlightSlot===index);
      const chamber=document.createElement("button"); chamber.className="incubator-chamber";chamber.type="button";
      chamber.setAttribute("aria-label",unlocked?slot.rate+"%の育成対象をえらぶ":slot.eggs+"個目の卵で解放されるインキュベーター");
      chamber.onclick=()=>unlocked?openIncubatorPicker(index):showLockedIncubator(index);
      const img=document.createElement("img"); img.className="incubator-machine"; img.src=incubatorAsset+"incubator-"+slot.color+(unlocked?"":"-locked")+".webp"; img.alt=unlocked?"":"未解放"; chamber.append(img);
      if(unlocked){const rate=document.createElement("strong");rate.className="incubator-rate";rate.textContent=slot.rate+"%";chamber.append(rate);}
      if(unlocked&&p&&(window.MQIncubator.eligible(p)||highlightSlot!==null)){
        const shadow=document.createElement("span");shadow.className="incubator-target-shadow";shadow.setAttribute("aria-hidden","true");chamber.append(shadow);
        const art=document.createElement("img");art.className="incubator-target"+(p.hatched?" is-buddy":" is-egg");art.src=p.hatched?window.BuddyHatch.get(target).src:eggArtworkPath(target);art.alt=vehicles[target].nameJa;chamber.append(art);
        if(!p.hatched){
          const vehicle=document.createElement("img");vehicle.className="incubator-mini-vehicle";vehicle.src=vehicleArtworkPath(target);vehicle.alt=vehicles[target].nameJa;chamber.append(vehicle);
        }
        const status=document.createElement("span");status.className="incubator-energy-digital";const incubated=p.hatched?p.fusionEnergy||0:p.energy, incubationMax=requiredEnergyForStage(p.hatched?8:7);status.setAttribute("aria-label",incubated+"/"+incubationMax);
        const numerator=document.createElement("span");numerator.textContent=String(incubated);
        const denominator=document.createElement("span");denominator.textContent=String(incubationMax);
        const before=window.MQIncubator.previousEnergy(model,target,p);
        if(before!==null){
          const previous=document.createElement("span");previous.className="incubator-energy-previous";previous.textContent=String(before);
          const arrow=document.createElement("span");arrow.className="incubator-energy-arrow";arrow.textContent="▼";arrow.setAttribute("aria-hidden","true");
          status.classList.add("has-growth");status.setAttribute("aria-label",before+" → "+incubated+"/"+incubationMax);
          status.append(previous,arrow);
        }
        numerator.className="incubator-energy-current";denominator.className="incubator-energy-max";
        status.append(numerator,denominator);chamber.append(status);card.append(chamber);
      }else card.append(chamber);
      if(highlightSlot===index){
        const glints=document.createElement("span");glints.className="incubator-achievement-glints";glints.setAttribute("aria-hidden","true");
        const positions=[[9,18],[25,8],[74,9],[91,22],[95,48],[87,76],[69,87],[29,87],[10,69],[5,43],[42,6],[57,91]];
        positions.forEach(([x,y],n)=>{const point=document.createElement("i");point.style.setProperty("--x",x+"%");point.style.setProperty("--y",y+"%");point.style.setProperty("--delay",(-n*.29)+"s");point.style.setProperty("--size",(13+n%4*5)+"px");glints.append(point);});
        chamber.append(glints);
      }
      fragment.append(card);
    });
    const background=new Image();background.className="incubator-room-background";background.alt="";background.setAttribute("aria-hidden","true");background.src=incubatorAsset+"incubator-room.webp";
    const assets=[background,...fragment.querySelectorAll("img")];
    const results=await Promise.allSettled(assets.map(img=>img.decode()));
    if(runId!==state.runId)return false;
    if(results.some(result=>result.status==="rejected"))return false;
    // Reuse the exact decoded element for the visible background, not a separate CSS URL.
    room.querySelector(".incubator-room-backdrop").replaceChildren(background);
    root.replaceChildren(fragment);
    if(highlightSlot===null&&!state.collectionClosing&&Date.now()<state.collectionDeadline){
      const seen=window.MQIncubator.remember(model,progress).seen;
      incubatorViewed={profileId:profileStore.getActiveProfileId(),qa:qaProgressModeEnabled(),seen};
    }
    room.classList.toggle("is-incubator-achievement",highlightSlot!==null);
    room.querySelector(".incubator-achievement-caption")?.remove();
    if(highlightSlot!==null){
      const caption=document.createElement("strong");caption.className="incubator-achievement-caption";caption.textContent="インキュベーターでエネルギーがたまったよ！";room.append(caption);
    }
    return true;
  }
  // Shared by the first tap on an incubator and the "つかいかた" button of its picker (MQ-74).
  // The collection clock stops while the guide is open and resumes with the same time left.
  async function playIncubatorTutorial(rate, firstTime) {
    if(state.collectionClosing||Date.now()>=state.collectionDeadline||incubatorTutorialActive||$("incubator-room").hidden)return false;
    const runId=state.runId, profileId=profileStore.getActiveProfileId();
    const remaining=Math.max(0,state.collectionDeadline-Date.now());
    stopCollectionTimer();
    incubatorTutorialActive=true;
    try {
      if(!await showIncubatorTutorial(runId,rate))return false;
      if(runId!==state.runId||profileId!==profileStore.getActiveProfileId())return false;
      if(firstTime)persistIncubatorState({...incubatorState(),tutorialPending:false});
    }finally{
      incubatorTutorialActive=false;
      if(runId===state.runId&&profileId===profileStore.getActiveProfileId()&&!state.collectionClosing){
        state.collectionDeadline=Date.now()+remaining;
        updateCollectionClock();
        if(state.collectionTimerId===null)state.collectionTimerId=window.setInterval(updateCollectionClock,200);
      }
    }
    return runId===state.runId&&!state.collectionClosing&&!$("incubator-room").hidden;
  }
  async function openIncubatorPicker(index) {
    if(state.collectionClosing||Date.now()>=state.collectionDeadline||incubatorTutorialActive)return;
    const model=incubatorState(), room=$("incubator-room");
    if(index>=model.unlocked)return;
    const rate=window.MQIncubator.slots[index].rate;
    if(model.tutorialPending&&!await playIncubatorTutorial(rate,true))return;
    const panel=document.createElement("section");panel.className="incubator-picker";panel.setAttribute("role","dialog");panel.setAttribute("aria-label","そだてるたまご・バディ");
    const heading=document.createElement("h3");heading.textContent=rate+"%インキュベーター";panel.append(heading);
    const instruction=document.createElement("p");instruction.className="incubator-picker-instruction";instruction.textContent="そだてるたまご・バディをえらぼう";panel.append(instruction);
    const back=$("incubator-room-back");
    const close=back.cloneNode(true);close.removeAttribute("id");close.className="collection-back-icon incubator-picker-close";close.setAttribute("aria-label","インキュベータールームへもどる");
    close.onclick=()=>panel.remove();panel.append(close);
    const guide=document.createElement("button");guide.type="button";guide.className="incubator-guide-button";guide.textContent="つかいかた";
    guide.onclick=()=>void playIncubatorTutorial(rate,false);panel.append(guide);
    const grid=document.createElement("div");grid.className="incubator-picker-grid";panel.append(grid);
    let picking=false;
    const pick=async target=>{
      if(picking||state.collectionClosing||Date.now()>=state.collectionDeadline)return;
      picking=true;
      const current=incubatorState();
      persistIncubatorState(window.MQIncubator.select(current,index,current.targets[index]===target?null:target,state.rewardProgress));
      await renderIncubatorRoom();
      panel.remove();
    };
    state.rewardProgress.forEach((entry,i)=>{
      if(!window.MQIncubator.eligible(entry)||model.targets.some((t,j)=>j!==index&&t===i))return;
      const button=document.createElement("button");button.type="button";button.className="incubator-picker-card";
      button.setAttribute("aria-pressed",String(model.targets[index]===i));
      const art=document.createElement("img");art.src=entry.hatched?window.BuddyHatch.get(i).src:eggArtworkPath(i);art.alt="";
      const name=document.createElement("span");name.textContent=entry.hatched?window.BuddyHatch.get(i).name:vehicles[i].nameJa;
      const gauge=document.createElement("small");gauge.textContent=activeEnergy(entry)+"/"+requiredEnergyForProgress(entry);
      button.append(art,name,gauge);button.onclick=()=>pick(i);grid.append(button);
    });
    room.querySelector(".incubator-picker")?.remove();room.append(panel);
  }
  let incubatorRoomOpening=false;
  async function openIncubatorRoom() {
    if(incubatorRoomOpening||state.collectionClosing||state.collectionMode!=="browse"||capsuleSelecting||Date.now()>=state.collectionDeadline||!incubatorState().unlocked)return;
    incubatorRoomOpening=true;
    try{if(await renderIncubatorRoom()&&!state.collectionClosing&&Date.now()<state.collectionDeadline&&activeScreenId()==="collection-screen")setIncubatorRoomVisible(true);}
    finally{incubatorRoomOpening=false;}
  }
  let incubatorTutorialActive=false;
  function createIncubatorDialog(kind) {
    const dialog=document.createElement("dialog");dialog.className="incubator-unlock "+kind;
    dialog.innerHTML='<div class="incubator-unlock-art"></div><h2></h2><p></p><button type="button"></button>';
    document.body.append(dialog);
    return dialog;
  }
  function waitIncubatorDialog(dialog) {
    return new Promise(resolve=>{
      const button=dialog.querySelector("button");
      const done=()=>{dialog.removeEventListener("cancel",cancel);button.onclick=null;resolve();};
      const cancel=e=>{e.preventDefault();};
      button.onclick=done;dialog.addEventListener("cancel",cancel);
    });
  }
  function setIncubatorDialog(dialog,heading,message,label) {
    dialog.querySelector("h2").innerHTML=heading;
    dialog.querySelector("p").innerHTML=message;
    dialog.querySelector("button").innerHTML=label;
  }
  async function showLockedIncubator(index) {
    if(state.collectionClosing||incubatorTutorialActive||$("incubator-room").hidden||index<incubatorState().unlocked)return;
    const slot=window.MQIncubator.slots[index];if(!slot)return;
    const runId=state.runId,profileId=profileStore.getActiveProfileId();
    const remaining=Math.max(0,state.collectionDeadline-Date.now());
    if(!remaining)return;
    stopCollectionTimer();incubatorTutorialActive=true;
    const dialog=createIncubatorDialog("incubator-tutorial incubator-locked-dialog");
    dialog.querySelector(".incubator-unlock-art").innerHTML='<img alt="" src="./assets/ui/collection/garage_icons/icon_incubator.webp">';
    const count=index===1?"5つ":"10<ruby>個<rt>こ</rt></ruby>";
    setIncubatorDialog(dialog,"まだ<ruby>使<rt>つか</rt></ruby>えないよ！",count+"<ruby>目<rt>め</rt></ruby>の<ruby>卵<rt>たまご</rt></ruby>をゲットしたら<br><ruby>使<rt>つか</rt></ruby>えるようになるよ！","OK");
    try{dialog.showModal();await waitIncubatorDialog(dialog);}
    finally{
      if(dialog.open)dialog.close();dialog.remove();incubatorTutorialActive=false;
      if(runId===state.runId&&profileId===profileStore.getActiveProfileId()&&!$("incubator-room").hidden){
        state.collectionDeadline=Date.now()+remaining;updateCollectionClock();state.collectionTimerId=window.setInterval(updateCollectionClock,200);
      }
    }
  }
  // Two pages: what setting an egg or buddy does, then what this incubator's own percentage means.
  async function showIncubatorTutorial(runId, rate) {
    const dialog=createIncubatorDialog("incubator-tutorial");
    dialog.querySelector(".incubator-unlock-art").innerHTML='<img alt="" src="./assets/ui/collection/garage_icons/icon_incubator.webp">';
    try{
      setIncubatorDialog(dialog,"<ruby>育<rt>そだ</rt></ruby>てたい <ruby>卵<rt>たまご</rt></ruby>やバディをセットしよう！","いつものクエストで エネルギーをゲットすると、<br>インキュベーターにセットした<ruby>卵<rt>たまご</rt></ruby>やバディにも、<br><ruby>自動<rt>じどう</rt></ruby>でエネルギーがたまるんだ！","つぎへ");
      dialog.showModal();await waitIncubatorDialog(dialog);if(runId!==state.runId)return false;
      setIncubatorDialog(dialog,rate+"%のエネルギーが たまるよ！",rate+"％（パーセントとよむよ）のインキュベーターだから、<br>いつものクエストでエネルギーを100ゲットすると、<br>ここにも「"+rate+"エネルギー」がたまるよ！<br><br>インキュベーターを<ruby>上手<rt>じょうず</rt></ruby>に<ruby>使<rt>つか</rt></ruby>って、<br>お<ruby>気<rt>き</rt></ruby>に<ruby>入<rt>い</rt></ruby>りのバディを<ruby>育<rt>そだ</rt></ruby>てよう！","OK");
      await waitIncubatorDialog(dialog);return runId===state.runId;
    }finally{if(dialog.open)dialog.close();dialog.remove();}
  }
  function prepareIncubatorUnlock(runId) {
    const model=incubatorState();if(model.unlocked<=model.announced)return null;
    const first=model.announced===0,profileId=profileStore.getActiveProfileId();
    const scrim=document.createElement("div");scrim.className="incubator-unlock-scene-scrim";
    const dialog=document.createElement("section");dialog.className="incubator-unlock "+(first?"incubator-key-dialog":"incubator-slot-dialog");
    dialog.setAttribute("role","dialog");dialog.setAttribute("aria-modal","true");dialog.setAttribute("aria-labelledby","incubator-unlock-title");
    dialog.innerHTML='<div class="incubator-unlock-art"></div><h2 id="incubator-unlock-title"></h2><p></p><button type="button"></button>';
      if(first){
        dialog.querySelector(".incubator-unlock-art").innerHTML='<svg class="incubator-key" viewBox="0 0 128 128" aria-label="かぎ" role="img"><path d="M50 14a35 35 0 1 0 21 62l14 14v13h13v13h16V94L78 58A35 35 0 0 0 50 14Zm0 17a13 13 0 1 1 0 26 13 13 0 0 1 0-26Z" fill="#ffdd69" stroke="#fff2bd" stroke-width="4"/></svg>';
        setIncubatorDialog(dialog,"インキュベータールームの<ruby>鍵<rt>かぎ</rt></ruby> ゲット！","はかせが「インキュベーター」を<ruby>作<rt>つく</rt></ruby>ってくれたよ！<br><br>この<ruby>鍵<rt>かぎ</rt></ruby>で<ruby>部屋<rt>へや</rt></ruby>に<ruby>入<rt>はい</rt></ruby>ってみよう！","<span class=\"incubator-key-button-label\"><ruby>部屋<rt>へや</rt></ruby>に<ruby>入<rt>はい</rt></ruby>る</span>");
      }else{
        dialog.querySelector(".incubator-unlock-art").innerHTML='<img alt="" src="./assets/ui/collection/garage_icons/icon_incubator.webp">';
        setIncubatorDialog(dialog,"<ruby>新<rt>あたら</rt></ruby>しいインキュベーター ゲット！","すごいインキュベーターを<br>はかせが<ruby>作<rt>つく</rt></ruby>ってくれたよ！","<span class=\"incubator-key-button-label\">インキュベータールームに<ruby>行<rt>い</rt></ruby>く</span>");
      }

    scrim.append(dialog);
    $("app").append(scrim);
    return {model,first,profileId,scrim,dialog,runId};
  }
  async function announceIncubatorUnlock(runId,scene) {
    const {model,first,profileId,scrim,dialog}=scene;
    try{
      if(runId!==state.runId||profileId!==profileStore.getActiveProfileId())return;
      await waitIncubatorDialog(dialog);
      if(runId!==state.runId||profileId!==profileStore.getActiveProfileId())return;
      dialog.querySelector("button").disabled=true;
      persistIncubatorState({...incubatorState(),announced:model.unlocked,...(first?{tutorialPending:true}:{})});
      refreshIncubatorButton();
      await playGarageEntryTransition(async()=>{if(await renderIncubatorRoom()&&runId===state.runId)setIncubatorRoomVisible(true);},{coverScrim:scrim});
    }finally{scrim.remove();}
  }
  document.addEventListener("click",event=>{
    if(event.target.closest("#incubator-room-button"))openIncubatorRoom();
    if(event.target.closest("#fusion-lab-button"))void openFusionLab();
    if(event.target.closest("#incubator-room-back"))closeIncubatorRoom();
    if(event.target.closest("#incubator-room-exit")&&!$("incubator-room").classList.contains("is-incubator-achievement"))exitCollection();
  });

  function updateCapsuleHeader() {
    refreshIncubatorButton();
    const count = availableEnergyCapsuleCount();
    $("collection-item-count").textContent = String(count);
    $("collection-item-count").setAttribute("data-empty", String(count === 0));
    $("collection-item-button").setAttribute("aria-label", `アイテム（${count}個）`);
    $("collection-item-owned").textContent = "× " + count;
    $("collection-item-use").disabled = !count || !capsuleEligibleIndexes().length;
  }
  function clearCapsuleChoiceTimer() {
    if (capsuleChoiceTimer !== null) window.clearInterval(capsuleChoiceTimer);
    capsuleChoiceTimer = null;
  }
  function resetCapsuleDialog() {
    clearCapsuleChoiceTimer();
    if (capsuleToastTimer !== null) window.clearTimeout(capsuleToastTimer);
    capsuleToastTimer = null;
    $("collection-item-toast").hidden = true;
    capsuleSelecting = false;
    $("collection-screen").classList.remove("is-capsule-select");
    $("collection-capsule-time").hidden = true;
    capsuleChoiceDeadline = 0;
    capsuleCollectionRemainingMs = 0;
    $("collection-item-dialog").hidden = true;
    $("collection-item-panel").hidden = false;
    $("collection-item-target-panel").hidden = true;
  }
  function openCapsuleInventory() {
    if (state.collectionMode !== "browse" || state.collectionClosing
      || !$("collection-screen").classList.contains("active")) return;
    $("collection-item-dialog").hidden = false;
    $("collection-item-panel").hidden = false;
    $("collection-item-target-panel").hidden = true;
    $("collection-item-status").textContent = capsuleEligibleIndexes().length
      ? "" : "つかえるのりものがまだいないよ";
    updateCapsuleHeader();
    $("collection-item-back").focus();
  }
  function closeCapsuleInventory() {
    if (capsuleSelecting) return; // Selection is explicitly canceled with the back button.
    $("collection-item-dialog").hidden = true;
    $("collection-item-button").focus();
  }
  function resumeCapsuleCollectionClock() {
    if (!capsuleCollectionRemainingMs) return;
    if (!state.collectionClosing && state.collectionUsed) {
      state.collectionDeadline = Date.now() + capsuleCollectionRemainingMs;
      updateCollectionClock();
      if (state.collectionTimerId === null) state.collectionTimerId = window.setInterval(updateCollectionClock, 200);
    }
    capsuleCollectionRemainingMs = 0;
  }
  function cancelCapsuleSelection() {
    if (!capsuleSelecting) return;
    capsuleSelecting = false;
    clearCapsuleChoiceTimer();
    finishCapsuleSelectionUi();
    // The vehicle choice hides the whole dialog; canceling always returns to the item panel.
    $("collection-item-dialog").hidden = false;
    $("collection-item-panel").hidden = false;
    $("collection-item-status").textContent = "つかうのをやめたよ";
    updateCapsuleHeader();
    resumeCapsuleCollectionClock();
  }
  function useCapsuleOnVehicle(index) {
    if (!capsuleSelecting) return;
    const eligible = capsuleEligibleIndexes();
    if (!eligible.length) { cancelCapsuleSelection(); return; }
    const chosen = index === null ? eligible[Math.floor(Math.random() * eligible.length)] : index;
    if (!eligible.includes(chosen) || !availableEnergyCapsuleCount()) return;
    // Lock input before storage and progression updates, including timer callbacks.
    capsuleSelecting = false;
    clearCapsuleChoiceTimer();
    try {
      if (!availableEnergyCapsuleCount()) throw new Error("capsule inventory empty");
      capsuleSpendPending = true;
      const progress = vehicleProgress(chosen);
      const result = applyEnergyGain(progress, chosen, 20, { source: "energy_capsule" });
      if (!result.reward) saveCollectionProgress();
      if (capsuleSpendPending) throw new Error("capsule change was not saved");
      const toast = $("collection-item-toast");
      toast.textContent = vehicles[chosen].nameJa + " に\nエネルギーを20チャージ！";
      toast.hidden = false;
      $("collection-item-dialog").hidden = true;
      if (capsuleToastTimer !== null) window.clearTimeout(capsuleToastTimer);
      capsuleToastTimer = window.setTimeout(() => {
        toast.hidden = true;
        capsuleToastTimer = null;
        if (result.reward) {
          // ShowReward already invokes playFanfareSound() for newly earned evolutions.
          // Await the actual MP3 decoding so it cannot fall back to the short tone.
          preloadFanfareSounds().then(() => showReward(result.reward, false, () => {
            showScreen("collection-screen");
            updateCapsuleHeader();
            resumeCapsuleCollectionClock();
          }));
        } else {
          resumeCapsuleCollectionClock();
        }
      }, 2000);
    } catch (error) {
      capsuleSpendPending = false;
      // Reload persistent progress if a write failed before it committed.
      loadRewardProgress();
      console.error("Energy capsule use failed", error);
      $("collection-item-status").textContent = "うまくつかえなかったよ。おうちの人にみせてね";
    } finally {
      finishCapsuleSelectionUi();
      $("collection-item-panel").hidden = false;
      updateCapsuleHeader();
      // The normal clock resumes after the acquisition popup, not behind it.
      // Refresh only the target's visible energy meter; other names never remount.
      const chargedCard = document.querySelector(`#collection-grid .collection-card[data-vehicle="${chosen}"]`);
      if (chargedCard) {
        const current = vehicleProgress(chosen);
        const formStage = current.masterMedal ? 5 : Math.max(2, Math.min(5, current.stage));
        chargedCard.dataset.stage = String(formStage);
        const image = chargedCard.querySelector(".card-vehicle");
        if (image) {
          image.src = answerArtworkPath(chosen, formStage);
          image.classList.remove("is-vehicle-form", "is-evolved-form", "is-robot-form", "is-equipped-super-robot");
          image.classList.add(...(formStage === 2 ? ["is-vehicle-form"] : formStage === 3 ? ["is-evolved-form", "is-robot-form"] : formStage === 5 ? ["is-evolved-form", "is-equipped-super-robot"] : ["is-evolved-form"]));
        }
        if (!current.hatched || isFused(current)) updateEgg(chargedCard, "card-egg", chosen, current.egg);
        updateCardMode(chargedCard, current);
        const meter = chargedCard.querySelector(".collection-card-energy");
        if (meter) {
          const maxEnergy = requiredEnergyForProgress(current);
          const fill = meter.querySelector("i");
          meter.setAttribute("aria-label", `エネルギー ${activeEnergy(current)} / ${maxEnergy}`);
          if (fill) fill.style.height = `${Math.min(100, activeEnergy(current) / maxEnergy * 100)}%`;
        }
      }
      if (chargedCard) {
        chargedCard.classList.remove("is-capsule-charged");
        void chargedCard.offsetWidth;
        chargedCard.classList.add("is-capsule-charged");
        window.setTimeout(() => chargedCard.classList.remove("is-capsule-charged"), 2000);
      }
      if (!capsuleToastTimer) resumeCapsuleCollectionClock();
    }
  }
  let capsulePreviousCategory = "summary";
  function finishCapsuleSelectionUi() {
    $("collection-screen").classList.remove("is-capsule-select");
    $("collection-capsule-time").hidden = true;
    $("collection-item-target-panel").hidden = true;
    renderCollectionBaseTitle();
    setCollectionCategory(capsulePreviousCategory);
    // Preserve the existing card nodes and their labels; only the charged
    // card needs a fresh render, avoiding a 20-card typography relayout.
    document.querySelectorAll("#collection-grid .collection-card").forEach((card) => {
      card.classList.remove("is-capsule-disabled");
      card.disabled = false;
      card.removeAttribute("aria-disabled");
    });
  }
  function startCapsuleSelection() {
    if (capsuleSelecting || !state.collectionUsed || state.collectionClosing
      || state.collectionMode !== "browse"
      || !availableEnergyCapsuleCount()) return;
    if (!capsuleEligibleIndexes().length) {
      $("collection-item-status").textContent = "つかえるのりものがまだいないよ";
      return;
    }
    capsuleSelecting = true;
    preloadFanfareSounds(); // Prepare one of the three acquisition fanfares before a capsule can trigger evolution.
    capsulePreviousCategory = state.collectionCategory;
    capsuleCollectionRemainingMs = Math.max(1, state.collectionDeadline - Date.now());
    stopCollectionTimer();
    $("collection-item-panel").hidden = true;
    $("collection-item-target-panel").hidden = false;
    $("collection-item-cancel").focus();
  }
  function beginCapsuleVehicleChoice() {
    if (!capsuleSelecting) return;
    $("collection-item-dialog").hidden = true;
    $("collection-screen").classList.add("is-capsule-select");
    $("collection-header-title").textContent = "どののりものにチャージする？";
    setCollectionCategory("summary");
    renderCollectionGrid({ showSessionMarkers: false });
    $("collection-capsule-time").hidden = true;
    $("collection-seconds").textContent = "30";
    capsuleChoiceDeadline = Date.now() + 30000;
    $("collection-item-target-seconds").textContent = "30";
    capsuleChoiceTimer = window.setInterval(() => {
      if (!capsuleSelecting) return;
      const remaining = Math.max(0, Math.ceil((capsuleChoiceDeadline - Date.now()) / 1000));
      $("collection-seconds").textContent = String(remaining);
      if (remaining === 0) useCapsuleOnVehicle(null);
    }, 100);
  }

  async function openCollection({ showSessionMarkers = true, durationMs = normalCollectionDurationMs } = {}) {
    if (state.collectionUsed || state.collectionClosing) return;
    stopResultTimer();
    setCollectionPresentationMode("browse");
    state.collectionUsed = true;
    // collectionUsed already blocks duplicate calls; keep the outgoing button
    // visually unchanged until the garage movie covers the result screen.
    const runId = state.runId;
    return playGarageEntryMovie(async () => {
      await preloadCollectionVehicleArtwork();
      if (runId !== state.runId || !state.collectionUsed) return;
      state.collectionDeadline = 0;
      updateCapsuleHeader();
      state.collectionShowSessionMarkers = showSessionMarkers;
      prepareCollectionCategoryTabs();
      setCollectionCategory("summary"); renderCollectionGrid({ showSessionMarkers }); sizeCollectionStage(); showScreen("collection-screen");
    }, durationMs);
  }
  function updateCollectionClock() {
    const seconds = Math.max(0, Math.ceil((state.collectionDeadline - Date.now()) / 1000));
    const displaySeconds = seconds <= 10 ? seconds : Math.ceil(seconds / 10) * 10;
    $("collection-seconds").textContent = String(displaySeconds); $("detail-seconds").textContent = String(displaySeconds);
    if (seconds === 0) collectionTimeUp();
  }
  function collectionTimeUp() {
    closeIncubatorRoom();
    $("collection-exit-confirm").hidden = true;
    closeCharacterInfo();
    cancelCollectionDrag({ restore:true });
    if (state.collectionClosing) return;
    if (state.collectionMode === "phonics-reward-select") {
      return; // The scanner commits the reward; never roll from a timer.
      return;
    }
    state.collectionClosing = true;
    resetCapsuleDialog();
    acknowledgeCollectionCategoryTabs();
    stopCollectionTimer(); playCollectionEndSound(); $("time-up").hidden = false;
    window.setTimeout(() => endToModeSelect(), collectionEndTransitionDurationMs);
  }
  function stopCollectionTimer() {
    cancelCollectionDrag({ restore:true });
    if (state.collectionTimerId !== null) { window.clearInterval(state.collectionTimerId); state.collectionTimerId = null; }
  }
  function setCollectionCategory(category) {
    closeCharacterInfo();
    cancelCollectionDrag({ restore:true });
    clearCollectionPageSlide();
    const requestedCategory = category || "summary";
    const normalizedCategory = requestedCategory === "summary" || collectionCategoryAvailable(requestedCategory) ? requestedCategory : "summary";
    if (normalizedCategory !== state.collectionCategory) state.collectionCategoryPage = 0;
    state.collectionCategory = normalizedCategory;
    renderCollectionCategoryTabs();
    document.querySelectorAll(".category-button").forEach((button) => {
      const selected = button.dataset.category === normalizedCategory;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    const categoryView = normalizedCategory !== "summary";
    $("collection-stage").classList.toggle("is-category-view", categoryView);
    $("collection-grid").hidden = categoryView;
    $("collection-category-scene").hidden = !categoryView;
    if (categoryView) {
      collectionCategoryBackgroundsInUse(normalizedCategory).forEach((path) => preloadDecodedImage(path).catch(() => null));
      renderCollectionCategoryScene(normalizedCategory);
      void showCollectionGuide();
    }
  }
  // MQ-58: once every 7 days, the first category list a child opens explains its three touches.
  const collectionGuideIntervalDays = 7;
  const collectionGuideShownThisLaunch = new Map();
  let collectionGuideActive = false;
  function collectionGuideDue() {
    const key = profileStore.getActiveProfileId() + (qaProgressModeEnabled() ? ":qa" : "");
    let last = collectionGuideShownThisLaunch.get(key) || null;
    // Developer mode never writes to the child's record.
    if (!last && !qaProgressModeEnabled()) try { last = profileStore.getCollectionGuideLastShownJst(); } catch (_) {}
    const days = last ? (Date.parse(japanDateKey()) - Date.parse(last)) / 86400000 : NaN;
    return !(days >= 0 && days < collectionGuideIntervalDays);
  }
  function rememberCollectionGuide() {
    const today = japanDateKey(), qa = qaProgressModeEnabled();
    collectionGuideShownThisLaunch.set(profileStore.getActiveProfileId() + (qa ? ":qa" : ""), today);
    if (!qa) try { profileStore.setCollectionGuideLastShownJst(today); } catch (_) {}
  }
  function collectionGuideAllowed(runId, profileId) {
    return runId === state.runId && profileId === profileStore.getActiveProfileId() && activeScreenId() === "collection-screen"
      && state.collectionMode === "browse" && state.collectionCategory !== "summary" && !state.collectionClosing
      && state.collectionTimerId !== null && Date.now() < state.collectionDeadline && !capsuleSelecting
      && !characterInfoDialog && !collectionDrag && $("collection-exit-confirm").hidden;
  }
  async function showCollectionGuide() {
    if (collectionGuideActive || state.collectionMode !== "browse" || !collectionGuideDue()) return;
    if (qaProgressModeEnabled() && profileStore.getActiveQaState().garagePhoto) return;
    collectionGuideActive = true;
    const runId = state.runId, profileId = profileStore.getActiveProfileId();
    const dialog = document.createElement("dialog");
    dialog.className = "collection-guide";
    dialog.setAttribute("aria-labelledby", "collection-guide-title");
    const art = (path, name) => `<img class="${name}" alt="" src="${path}">`;
    const hand = '<svg class="guide-hand" viewBox="-3 0 104 128" aria-hidden="true"><path d="M30 6c7 0 12 5 12 12v34l30 7c9 2 14 9 13 18l-4 26c-2 11-9 17-20 17H42c-8 0-13-3-18-9L4 86c-4-6-3-12 2-15 5-4 11-3 15 1l-3-3V18C18 11 23 6 30 6z"/></svg>';
    const ring = '<i class="guide-ring"></i>';
    dialog.innerHTML = `<h2 id="collection-guide-title">のりものを <b>さわって</b> みよう！</h2><div class="guide-cards">
      <section class="is-tap"><h3>1かい タッチ</h3><div class="guide-art">${art(vehicleArtworkPath(0), "guide-main")}${ring}${hand}</div><p>せつめいが<br>よめるよ！</p></section>
      <section class="is-double"><h3>トントンと 2かい</h3><div class="guide-art">${art(vehicleArtworkPath(1), "guide-main")}${art(robotArtworkPath(1), "guide-after")}<svg class="guide-chevron" viewBox="0 0 40 44" aria-hidden="true"><path d="M4 4l14 18L4 40M20 4l14 18-14 18"/></svg>${ring}<i class="guide-ring is-outer"></i>${hand}</div><p>へんしんの ページに<br>いけるよ！</p></section>
      <section class="is-drag"><h3>ながく おして ひっぱる</h3><div class="guide-art">${art(vehicleArtworkPath(2), "guide-from")}${art(vehicleArtworkPath(2), "guide-main")}${art(vehicleArtworkPath(0), "guide-after")}<svg class="guide-path" viewBox="0 0 300 190" aria-hidden="true"><path class="guide-line" d="M62 168Q140 206 226 176"/><path class="guide-head" d="M216 160l24 11-19 19z"/></svg>${hand}</div><p>ばしょを<br>いれかえられるよ！</p></section>
    </div><button type="button">わかった！</button>`;
    let remaining = null;
    try {
      await Promise.allSettled([...dialog.querySelectorAll("img")].map(image => image.decode()));
      if (!collectionGuideAllowed(runId, profileId)) return;
      cancelCharacterInfoTap();
      // Reading the guide never uses up the child's viewing time.
      remaining = state.collectionDeadline - Date.now();
      stopCollectionTimer();
      document.body.append(dialog);
      dialog.showModal();
      rememberCollectionGuide();
      await waitIncubatorDialog(dialog);
    } finally {
      if (dialog.open) dialog.close();
      dialog.remove();
      collectionGuideActive = false;
      if (remaining !== null && runId === state.runId && profileId === profileStore.getActiveProfileId() && !state.collectionClosing) {
        state.collectionDeadline = Date.now() + remaining;
        updateCollectionClock();
        if (state.collectionTimerId === null) state.collectionTimerId = window.setInterval(updateCollectionClock, 200);
      }
    }
  }
  function collectionSceneSlots(rows, idKey) {
    return [...rows].reverse().flatMap((row) => row[idKey].map((id, slotIndex) => ({
      ...row, slotId:id, x:row.centers[slotIndex]
    })));
  }
  const vehicleCollectionSlots = Object.freeze(collectionSceneSlots(vehicleCollectionRows, "ids"));
  const robotCollectionSlots = Object.freeze(collectionSceneSlots(robotCollectionRows, "localIds"));
  const buddyCollectionSlots = Object.freeze(collectionSceneSlots(buddyCollectionRows, "localIds"));
  const collectionSceneOrderKeys = Object.freeze(["vehicle", "robot", "super-robot", "equipment", "medal", "buddy", "beast"]);

  function collectionSceneQualifies(vehicleIndex, kind) {
    const progress = vehicleProgress(vehicleIndex);
    if (kind === "vehicle") return progress.discovered;
    if (kind === "robot") return progress.discovered && progress.stage >= 3;
    if (kind === "super-robot") return progress.discovered && progress.stage >= 4;
    if (kind === "equipment") return progress.discovered && progress.stage >= 5;
    if (kind === "medal") return progress.discovered && progress.masterMedal;
    if (kind === "buddy") return Boolean(progress.discovered && progress.hatched);
    if (kind === "beast") return progress.discovered && isFused(progress);
    return false;
  }
  function collectionCategoryAvailable(category) {
    return collectionSceneOrderKeys.includes(category) && vehicles.some((_, index) => collectionSceneQualifies(index, category));
  }
  function availableCollectionCategoryKeys() {
    return collectionSceneOrderKeys.filter(collectionCategoryAvailable);
  }
  function renderCollectionCategoryTabs() {
    const available = new Set(availableCollectionCategoryKeys());
    document.querySelectorAll(".category-button").forEach((button) => {
      const category = button.dataset.category;
      const visible = category === "summary" || available.has(category);
      button.hidden = !visible;
      button.classList.toggle("is-new-category", visible && state.collectionNewCategoryKeys.has(category));
    });
  }
  function prepareCollectionCategoryTabs() {
    if (profileStore.getActiveQaState().garagePhoto && qaProgressModeEnabled()) {
      state.collectionNewCategoryKeys = new Set();
      renderCollectionCategoryTabs();
      return;
    }
    const available = availableCollectionCategoryKeys();
    let seen = null;
    try { seen = profileStore.getCollectionCategorySeen(); } catch (_) {}
    if (seen === null) {
      // Profiles saved before category tabs became progressive already knew their
      // current categories. Seed those as seen so an update does not mark every tab red.
      try { profileStore.setCollectionCategorySeen(available); } catch (_) {}
      state.collectionNewCategoryKeys = new Set();
    } else {
      const seenSet = new Set(seen);
      state.collectionNewCategoryKeys = new Set(available.filter((category) => !seenSet.has(category)));
    }
    renderCollectionCategoryTabs();
  }
  function acknowledgeCollectionCategoryTabs() {
    const available = availableCollectionCategoryKeys();
    if (state.collectionNewCategoryKeys.size) {
      let seen = [];
      try { seen = profileStore.getCollectionCategorySeen() || []; } catch (_) {}
      try { profileStore.setCollectionCategorySeen([...seen, ...available]); } catch (_) {}
    }
    state.collectionNewCategoryKeys = new Set();
    renderCollectionCategoryTabs();
  }
  function collectionSceneAcquisitionType(kind) {
    return ({ vehicle:"vehicle_discovered", robot:"robot", "super-robot":"super_robot", equipment:"super_robot_equipped", medal:"master_medal", buddy:"buddy", beast:"beast" })[kind];
  }
  function emptyCollectionSceneOrder() {
    return { vehicle:[], robot:[], "super-robot":[], equipment:[], medal:[], buddy:[], beast:[] };
  }
  function automaticCollectionSceneOrder(kind) {
    const qualified = vehicles.map((_, index) => index).filter((index) => collectionSceneQualifies(index, kind));
    let saved;
    try { saved = profileStore.getCollectionSceneOrder(); } catch (_) { saved = emptyCollectionSceneOrder(); }
    const current = Array.isArray(saved?.[kind]) ? saved[kind].filter((index, position, values) => Number.isInteger(index) && index >= 0 && index < vehicles.length && values.indexOf(index) === position) : [];
    const placed = new Set(current);
    const missing = qualified.filter((index) => !placed.has(index));
    if (missing.length) {
      let history = [];
      try { history = profileStore.getAcquisitionHistory(); } catch (_) {}
      const acquisitionType = collectionSceneAcquisitionType(kind);
      const sequenceByVehicle = new Map();
      history.forEach((entry) => {
        if (entry?.acquisitionType !== acquisitionType) return;
        const index = vehicles.findIndex((vehicle) => vehicle.stem === entry.vehicleId);
        if (index >= 0 && !sequenceByVehicle.has(index)) sequenceByVehicle.set(index, Number(entry.sequence) || Number.MAX_SAFE_INTEGER);
      });
      // Existing items with no trustworthy timing are seeded by stable vehicle ID.
      // Items with a recorded acquisition event follow in actual acquisition order.
      const unknown = missing.filter((index) => !sequenceByVehicle.has(index)).sort((a,b) => a - b);
      const known = missing.filter((index) => sequenceByVehicle.has(index)).sort((a,b) => sequenceByVehicle.get(a) - sequenceByVehicle.get(b) || a - b);
      current.push(...unknown, ...known);
      try {
        const next = Object.fromEntries(collectionSceneOrderKeys.map((key) => [key, [...(saved?.[key] || [])]]));
        next[kind] = current;
        profileStore.setCollectionSceneOrder(next);
      } catch (_) {}
    }
    const visible = current.filter((index) => collectionSceneQualifies(index, kind));
    if (kind !== "vehicle") {
      // Keep persisted acquisition order intact; sort the rendered scene by the
      // newest relevant event. Equipping a super robot makes it newest again.
      let recentHistory = [];
      try { recentHistory = profileStore.getAcquisitionHistory(); } catch (_) {}
      const eligibleTypes = kind === "super-robot"
        ? new Set(["super_robot", "super_robot_equipped"])
        : new Set([collectionSceneAcquisitionType(kind)]);
      const latestSequence = new Map();
      recentHistory.forEach((entry) => {
        if (!eligibleTypes.has(entry?.acquisitionType)) return;
        const index = vehicles.findIndex((vehicle) => vehicle.stem === entry.vehicleId);
        const sequence = Number(entry.sequence);
        if (index < 0 || !Number.isFinite(sequence)) return;
        latestSequence.set(index, Math.max(latestSequence.get(index) ?? -1, sequence));
      });
      const originalPosition = new Map(visible.map((index, position) => [index, position]));
      return visible.sort((a, b) =>
        (latestSequence.get(b) ?? -1) - (latestSequence.get(a) ?? -1)
        || originalPosition.get(b) - originalPosition.get(a));
    }
    let history = [];
    try { history = profileStore.getAcquisitionHistory(); } catch (_) {}
    const friendshipOrder = new Map();
    history.forEach((entry) => {
      if (entry?.acquisitionType !== "friendship_complete") return;
      const index = vehicles.findIndex((vehicle) => vehicle.stem === entry.vehicleId);
      if (index >= 0 && !friendshipOrder.has(index)) friendshipOrder.set(index, Number(entry.sequence) || Number.MAX_SAFE_INTEGER);
    });
    const discoveryOrder = new Map(visible.map((index, position) => [index, position]));
    return visible.sort((a, b) => {
      const aFriendly = vehicleProgress(a).friendly;
      const bFriendly = vehicleProgress(b).friendly;
      if (aFriendly !== bFriendly) return aFriendly ? -1 : 1;
      if (!aFriendly) return discoveryOrder.get(b) - discoveryOrder.get(a);
      return (friendshipOrder.get(b) ?? -1) - (friendshipOrder.get(a) ?? -1)
        || discoveryOrder.get(b) - discoveryOrder.get(a);
    });
  }
  // Manual ordering is a display-only snapshot. New relevant acquisition events
  // move just the affected entries to the front; all other relative order survives.
  function mergeManualCollectionOrder(automatic, manual, events) {
    if (!manual) return automatic;
    const available = new Set(automatic);
    const previous = [...new Set(manual.order)].filter(id => available.has(id));
    const latest = new Map();
    events.filter(event => event.sequence > manual.sequence).forEach(event => latest.set(event.id, Math.max(latest.get(event.id) || 0, event.sequence)));
    const known = new Set(previous);
    const incoming = automatic.filter(id => !known.has(id) || latest.has(id));
    incoming.sort((a,b) => (latest.get(b) || 0) - (latest.get(a) || 0));
    return [...incoming, ...previous.filter(id => !latest.has(id))];
  }
  function collectionOrderEvents(kind) {
    const types = kind === "vehicle" ? ["vehicle_discovered", "friendship_complete"]
      : kind === "super-robot" ? ["super_robot", "super_robot_equipped"] : [collectionSceneAcquisitionType(kind)];
    return profileStore.getAcquisitionHistory().filter(event => types.includes(event.acquisitionType))
      .map(event => ({ id: vehicles.findIndex(vehicle => vehicle.stem === event.vehicleId), sequence: Number(event.sequence) }));
  }
  var collectionDrag = null;
  let suppressCollectionClick = false;
  const qaCollectionManualOrders = new Map();
  function collectionSceneOrder(kind) {
    if (collectionDrag?.active && collectionDrag.kind === kind) return collectionDrag.order;
    const automatic = automaticCollectionSceneOrder(kind);
    if (!collectionSceneOrderKeys.includes(kind)) return automatic;
    try {
      const manual = qaProgressModeEnabled() ? qaCollectionManualOrders.get(profileStore.getActiveProfileId())?.[kind] : profileStore.getCollectionManualOrder()[kind];
      return mergeManualCollectionOrder(automatic, manual, collectionOrderEvents(kind));
    } catch (_) { return automatic; }
  }
  function moveCollectionItem(order, id, destination) {
    const next = order.slice();
    const source = next.indexOf(id);
    if (source < 0 || !Number.isInteger(destination) || destination < 0 || destination >= next.length) return next;
    [next[source], next[destination]] = [next[destination], next[source]];
    return next;
  }
  function collectionDragAllowed(drag) {
    return state.collectionMode === "browse" && !state.collectionClosing
      && state.collectionDeadline > Date.now() && $("collection-screen").classList.contains("active")
      && $("collection-exit-confirm").hidden && state.collectionCategory === drag.kind
      && profileStore.getActiveProfileId() === drag.profileId;
  }
  function cancelCollectionDrag({ restore = false } = {}) {
    const drag = collectionDrag;
    if (!drag) return;
    collectionDrag = null;
    clearTimeout(drag.holdTimer);
    clearTimeout(drag.pageTimer);
    drag.ghost?.remove();
    const scene = $("collection-category-scene");
    scene.classList.remove("is-reordering", "is-drag-edge-left", "is-drag-edge-right");
    clearCollectionDropTarget(drag);
    clearCollectionPageSlide();
    if (drag.active) {
      suppressCollectionClick = true;
      state.collectionSwipeStartX = null;
      if (scene.hasPointerCapture?.(drag.pointerId)) scene.releasePointerCapture(drag.pointerId);
      if (restore && state.collectionCategory === drag.kind) {
        state.collectionCategoryPage = drag.initialPage;
        renderCollectionCategoryScene(drag.kind);
      }
    }
  }
  function updateCollectionDragGhost(drag, x, y) {
    drag.x = x; drag.y = y;
    drag.ghost.style.left = x + "px";
    drag.ghost.style.top = y + "px";
  }
  function collectionDragPageDirection(x, y) {
    const scene = $("collection-category-scene").getBoundingClientRect();
    if (y < scene.top || y > scene.bottom || x < scene.left || x > scene.right) return 0;
    for (const [id, direction] of [["collection-series-prev", -1], ["collection-series-next", 1]]) {
      const button = $(id);
      if (button.hidden) continue;
      const rect = button.getBoundingClientRect();
      if (direction < 0 ? x <= rect.right : x >= rect.left) return direction;
    }
    return 0;
  }
  function clearCollectionDropTarget(drag) {
    drag.destination = null;
  }
  function updateCollectionDragDestination(drag) {
    if (!collectionDragAllowed(drag)) { cancelCollectionDrag({ restore:true }); return; }
    const scene = $("collection-category-scene");
    const direction = collectionDragPageDirection(drag.x, drag.y);
    if (direction !== drag.direction) {
      clearTimeout(drag.pageTimer);
      drag.direction = direction;
      scene.classList.toggle("is-drag-edge-left", direction === -1);
      scene.classList.toggle("is-drag-edge-right", direction === 1);
      if (direction) {
        const advance = () => {
          if (collectionDrag !== drag || !collectionDragAllowed(drag) || drag.direction !== direction) return;
          const count = collectionCategoryPageCount(drag.kind);
          if (count < 2) return;
          clearCollectionDropTarget(drag);
          // The cooldown is shared across both edges, including direction changes.
          const remaining = drag.pageReadyAt - Date.now();
          if (remaining > 0) { drag.pageTimer = setTimeout(advance, remaining + 550); return; }
          slideCollectionCategoryPage(wrapCollectionPage(state.collectionCategoryPage + direction, count), direction);
          const slideDuration = scene.classList.contains("is-page-sliding") ? 300 : 0;
          drag.pageReadyAt = Date.now() + slideDuration + 1000;
          drag.pageTimer = setTimeout(advance, slideDuration + 1000 + 550);
        };
        drag.pageTimer = setTimeout(advance, Math.max(0, drag.pageReadyAt - Date.now()) + 550);
      }
    }
    if (direction || scene.classList.contains("is-page-sliding")) { clearCollectionDropTarget(drag); return; }
    const rect = scene.getBoundingClientRect();
    if (drag.x < rect.left || drag.x > rect.right || drag.y < rect.top || drag.y > rect.bottom) { clearCollectionDropTarget(drag); return; }
    const cards = [...$("collection-category-items").querySelectorAll(".collection-scene-item")];
    if (!cards.length) { clearCollectionDropTarget(drag); return; }
    // Drop only onto an actual occupied character slot (including another page).
    const target = document.elementsFromPoint(drag.x, drag.y)
      .map(element => {
        const hit=element.closest(".collection-super-hit");
        return hit ? cards.find(card=>card.dataset.vehicle===hit.dataset.vehicle) : element.closest(".collection-scene-item");
      })
      .find(card => card && cards.includes(card));
    clearCollectionDropTarget(drag);
    if (!target || Number(target.dataset.vehicle) === drag.id) return;
    const destination = drag.order.indexOf(Number(target.dataset.vehicle));
    if (destination >= 0) drag.destination = destination;
  }
  function beginCollectionDrag(event) {
    suppressCollectionClick = false;
    if (collectionDrag || !event.isPrimary || event.button !== 0) return;
    const hit = event.target.closest(".collection-super-hit");
    const card = hit ? $("collection-category-items").querySelector('.collection-scene-item[data-vehicle="'+hit.dataset.vehicle+'"]') : event.target.closest(".collection-scene-item");
    const kind = state.collectionCategory;
    if (!card || !collectionSceneOrderKeys.includes(kind)) return;
    const drag = { pointerId:event.pointerId, kind, id:Number(card.dataset.vehicle), profileId:profileStore.getActiveProfileId(),
      initialPage:state.collectionCategoryPage, x:event.clientX, y:event.clientY, startX:event.clientX, startY:event.clientY, active:false, direction:0, pageReadyAt:0 };
    if (!collectionDragAllowed(drag)) return;
    collectionDrag = drag;
    drag.holdTimer = setTimeout(() => {
      if (collectionDrag !== drag || !collectionDragAllowed(drag) || !card.isConnected) { cancelCollectionDrag(); return; }
      drag.order = collectionSceneOrder(kind).slice();
      drag.active = true;
      state.collectionSwipeStartX = null;
      const rect = card.getBoundingClientRect();
      drag.ghost = card.querySelector(".collection-scene-art").cloneNode(true);
      drag.ghost.className = "collection-drag-ghost" + (drag.ghost.classList.contains("is-pre-friendship") ? " is-pre-friendship" : "");
      drag.ghost.style.width = rect.width + "px";
      drag.ghost.style.height = rect.height + "px";
      document.body.append(drag.ghost);
      updateCollectionDragGhost(drag, drag.x, drag.y);
      const scene = $("collection-category-scene");
      scene.classList.add("is-reordering");
      scene.setPointerCapture?.(drag.pointerId);
      card.classList.add("is-drag-source");
      updateCollectionDragDestination(drag);
    }, 400);
  }
  function moveCollectionDrag(event) {
    const drag = collectionDrag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.active) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 12) cancelCollectionDrag();
      return;
    }
    event.preventDefault();
    updateCollectionDragGhost(drag, event.clientX, event.clientY);
    updateCollectionDragDestination(drag);
  }
  function finishCollectionDrag(event) {
    const drag = collectionDrag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.active) { cancelCollectionDrag(); return; }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!collectionDragAllowed(drag)) { cancelCollectionDrag({ restore:true }); return; }
    updateCollectionDragGhost(drag, event.clientX, event.clientY);
    updateCollectionDragDestination(drag);
    const valid = collectionDrag === drag && Number.isInteger(drag.destination);
    if (valid) {
      drag.order = moveCollectionItem(drag.order, drag.id, drag.destination);
      try {
        const sequence = Math.max(0, ...profileStore.getAcquisitionHistory().map(entry => Number(entry.sequence) || 0));
        if (qaProgressModeEnabled()) {
          const existing = qaCollectionManualOrders.get(drag.profileId) || {};
          qaCollectionManualOrders.set(drag.profileId, { ...existing, [drag.kind]:{ order:drag.order, sequence } });
        } else profileStore.setCollectionManualOrder(drag.kind, { order:drag.order, sequence });
      } catch (_) { cancelCollectionDrag({ restore:true }); return; }
    }
    cancelCollectionDrag({ restore:!valid });
    if (valid) {
      state.collectionCategoryPage = Math.floor(drag.order.indexOf(drag.id) / collectionCategoryPageSize(drag.kind));
      renderCollectionCategoryScene(drag.kind);
    }
  }
  function collectionCategoryPageSize(category) {
    return ({ robot:10, "super-robot":4, equipment:4, buddy:10, beast:4 })[category] || 20;
  }
  function collectionCategoryPageCount(category) {
    return Math.max(1, Math.ceil(collectionSceneOrder(category).length / collectionCategoryPageSize(category)));
  }

  function collectionItemMarkup(vehicleIndex, kind, layout, grayscale = false) {
    const vehicle = vehicles[vehicleIndex];
    const artworkPath = ({
      vehicle:vehicleArtworkPath,
      robot:robotArtworkPath,
      "super-robot":(index) => vehicleProgress(index).stage >= 5 ? equippedSuperRobotArtworkPath(index) : superRobotArtworkPath(index),
      equipment:equipmentArtworkPath,
      medal:masterMedalArtworkPath,
      buddy:(index) => window.BuddyHatch.get(index).src,
      beast:beastPath
    })[kind](vehicleIndex);
    const anchorY = layout.anchorY ?? (kind === "vehicle" ? .925 : .955);
    const shadowWidth = layout.shadowWidth ?? (kind === "vehicle" ? layout.size * .70 : layout.size * .88);
    const shadowHeight = layout.shadowHeight ?? (kind === "vehicle" ? layout.size * .075 : Math.max(16, layout.size * .13));
    const shadowY = layout.contactY + (layout.shadowOffsetY ?? (kind === "vehicle" ? 0 : -7));
    const top = layout.contactY - layout.size * anchorY - (layout.rise || 0);
    const rowDepth = Math.round(layout.contactY);
    const newKinds = { vehicle: ["vehicle_discovered", "friendship_complete"], robot: ["robot"], "super-robot": ["super_robot", "super_robot_equipped"], equipment: ["super_robot_equipped"], medal: ["master_medal"] };
    const sessionKind = ({ buddy:"buddy", beast:"fusion" })[kind];
    const isNew = state.collectionShowSessionMarkers && state.sessionResultGets.some((item) => item.vehicleIndex === vehicleIndex && (sessionKind ? item.kind === sessionKind : newKinds[kind].includes((item.stage === 1 ? item.kind === "discovery" ? "vehicle_discovered" : "friendship_complete" : ({ 2:"robot", 3:"super_robot", 4:"super_robot_equipped", 5:"master_medal" })[item.stage]))));
    const shadow = kind === "medal" ? "" : '<span class="collection-scene-shadow"></span>';
    const artClasses = `collection-scene-art${grayscale ? " is-pre-friendship" : ""}${layout.flip ? " is-flipped" : ""}`;
    const shadowClass = layout.shadowVariant ? ` is-${layout.shadowVariant}` : "";
    return `<button class="collection-scene-item collection-scene-item-${kind}${shadowClass}${isNew ? " is-new" : ""}" data-vehicle="${vehicleIndex}" aria-label="${vehicle.nameJa}" style="z-index:${rowDepth};--item-x:${layout.x}px;--item-y:${top}px;--item-size:${layout.size}px;--shadow-x:${layout.x}px;--shadow-y:${shadowY}px;--shadow-width:${shadowWidth}px;--shadow-height:${shadowHeight}px">${shadow}<img class="${artClasses}" src="${artworkPath}" alt="" decoding="async">${isNew ? '<span class="collection-scene-new-orb" aria-hidden="true">NEW</span>' : ""}</button>`;
  }
  function renderVehicleCollectionScene() {
    return collectionSceneOrder("vehicle").slice(0, vehicleCollectionSlots.length).map((vehicleIndex, position) => {
      const progress = vehicleProgress(vehicleIndex);
      return collectionItemMarkup(vehicleIndex, "vehicle", vehicleCollectionSlots[position], !progress.friendly);
    }).join("");
  }
  function renderRobotCollectionScene() {
    const order = collectionSceneOrder("robot"), pageSize = 10;
    const pageItems = order.slice(state.collectionCategoryPage * pageSize, state.collectionCategoryPage * pageSize + pageSize);
    return pageItems.map((vehicleIndex, position) => collectionItemMarkup(vehicleIndex, "robot", robotCollectionSlots[position])).join("");
  }
  function renderBuddyCollectionScene() {
    const first = state.collectionCategoryPage * buddyCollectionSlots.length;
    return collectionSceneOrder("buddy").slice(first, first + buddyCollectionSlots.length)
      .map((vehicleIndex, position) => collectionItemMarkup(vehicleIndex, "buddy", buddyCollectionSlots[position])).join("");
  }
  function renderFourUpCollectionScene(category, slots) {
    const order = collectionSceneOrder(category), pageSize = 4;
    const pageItems = order.slice(state.collectionCategoryPage * pageSize, state.collectionCategoryPage * pageSize + pageSize);
    return pageItems.map((vehicleIndex, position) => {
      const slot = slots[position], pose = category === "beast" && beastPoses[vehicleIndex];
      return collectionItemMarkup(vehicleIndex, category, pose ? { ...slot, size:slot.size * pose.listZoom, rise:slot.size * pose.rise } : slot);
    }).join("");
  }
  function renderMedalCollectionScene() {
    return collectionSceneOrder("medal").slice(0, medalCollectionSlots.length)
      .map((vehicleIndex, position) => collectionItemMarkup(vehicleIndex, "medal", medalCollectionSlots[position])).join("");
  }
  function renderCollectionPageIndicator(category, pageCount) {
    const indicator = $("collection-page-indicator");
    const labels = { robot:"ロボット", "super-robot":"スーパーロボット", equipment:"スペシャル装備", buddy:"バディ", beast:"ビースト" };
    indicator.setAttribute("dir", "ltr");
    indicator.setAttribute("aria-label", `${labels[category] || "一覧"}のページ`);
    indicator.innerHTML = Array.from({ length:pageCount }, (_, page) =>
      `<button type="button" data-collection-page="${page}" aria-label="${page + 1}ページ目"${page === state.collectionCategoryPage ? ' class="selected" aria-current="page"' : ' aria-current="false"'}></button>`
    ).join("");
    indicator.querySelectorAll("button").forEach((button) => button.addEventListener("click", () => setCollectionCategoryPage(button.dataset.collectionPage)));
  }
  // Only reveal image art after all images for this view have decoded.
  // Frames/backgrounds and controls stay visible; each rerender cancels stale reveals.
  function revealCollectionArtworkTogether(container, imagesSelector) {
    const serial = String((Number(container.dataset.artRevealSerial) || 0) + 1);
    container.dataset.artRevealSerial = serial;
    container.classList.add("is-art-loading");
    const images = [...container.querySelectorAll(imagesSelector)];
    if (!images.length) { container.classList.remove("is-art-loading"); return; }
    Promise.allSettled(images.map((img) => {
      if (typeof img.decode === "function") return img.decode();
      if (img.complete) return Promise.resolve();
      return new Promise((resolve) => {
        img.addEventListener("load", resolve, { once:true });
        img.addEventListener("error", resolve, { once:true });
      });
    })).then(() => {
      if (container.dataset.artRevealSerial !== serial || !container.isConnected) return;
      container.classList.remove("is-art-loading");
    });
  }
  function renderCollectionCategoryScene(category) {
    const scene = $("collection-category-scene");
    const items = $("collection-category-items");
    const indicator = $("collection-page-indicator");
    scene.dataset.category = category;
    const pageCount = collectionCategoryPageCount(category);
    if (state.collectionCategoryPage >= pageCount) state.collectionCategoryPage = 0;
    scene.style.backgroundImage = `url("${collectionCategoryBackgroundPath(category, state.collectionCategoryPage)}")`;
    items.style.backgroundImage = scene.style.backgroundImage;
    items.classList.add("is-art-loading");
    items.innerHTML = category === "vehicle" ? renderVehicleCollectionScene()
      : category === "robot" ? renderRobotCollectionScene()
      : category === "super-robot" ? renderFourUpCollectionScene(category, superRobotCollectionSlots)
      : category === "equipment" ? renderFourUpCollectionScene(category, equipmentCollectionSlots)
      : category === "medal" ? renderMedalCollectionScene()
      : category === "buddy" ? renderBuddyCollectionScene()
      : category === "beast" ? renderFourUpCollectionScene(category, beastCollectionSlots)
      : "";
    const paged = ["robot", "super-robot", "equipment", "buddy", "beast"].includes(category) && pageCount > 1;
    indicator.hidden = !paged;
    if (paged) renderCollectionPageIndicator(category, pageCount);
    else indicator.innerHTML = "";
    $("collection-series-prev").hidden = !paged;
    $("collection-series-next").hidden = !paged;
    items.querySelectorAll(".collection-scene-item").forEach((item) => item.addEventListener("click", () => { const index=Number(item.dataset.vehicle); activateCharacterInfo(index,category,() => openVehicleDetail(index),"collection-screen"); }));
    if (category === "super-robot" || category === "beast") {
      for (const item of items.querySelectorAll(".collection-scene-item")) {
        const hit = document.createElement("span");
        hit.className = "collection-super-hit " + (item.classList.contains("is-rear") ? "is-rear" : "is-front");
        hit.dataset.vehicle = item.dataset.vehicle;
        hit.setAttribute("aria-hidden", "true");
        for (const name of ["--item-x","--item-y","--item-size"]) hit.style.setProperty(name,item.style.getPropertyValue(name));
        hit.addEventListener("click",()=>item.click());
        items.append(hit);
      }
    }
    if (collectionDrag?.active) {
      items.classList.remove("is-art-loading");
      items.querySelectorAll(".collection-scene-item").forEach(card => card.classList.toggle("is-drag-source", Number(card.dataset.vehicle) === collectionDrag.id));
    } else revealCollectionArtworkTogether(items, ".collection-scene-art");
  }
  function wrapCollectionPage(page, count) {
    return ((page % count) + count) % count;
  }
  function clearCollectionPageSlide() {
    const scene = $("collection-category-scene");
    scene.querySelectorAll(".collection-page-outgoing").forEach(layer => layer.remove());
    const items = $("collection-category-items");
    items.getAnimations?.().forEach(animation => animation.cancel());
    scene.classList.remove("is-page-sliding");
  }
  function slideCollectionCategoryPage(nextPage, direction) {
    const category = state.collectionCategory;
    const scene = $("collection-category-scene");
    const items = $("collection-category-items");
    clearCollectionPageSlide();
    const outgoing = items.cloneNode(true);
    outgoing.removeAttribute("id");
    outgoing.classList.add("collection-page-outgoing");
    outgoing.setAttribute("aria-hidden", "true");
    outgoing.inert = true;
    outgoing.style.backgroundImage = scene.style.backgroundImage;
    scene.insertBefore(outgoing, items);
    state.collectionCategoryPage = nextPage;
    renderCollectionCategoryScene(category);
    items.style.backgroundImage = scene.style.backgroundImage;
    if (!items.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      outgoing.remove();
      return;
    }
    scene.classList.add("is-page-sliding");
    const options = { duration:300, easing:"ease-out", fill:"none" };
    outgoing.animate([{transform:"translateX(0)"},{transform:"translateX(" + (-direction * 100) + "%)"}], options);
    const incoming = items.animate([{transform:"translateX(" + (direction * 100) + "%)"},{transform:"translateX(0)"}], options);
    incoming.finished.catch(() => {}).then(() => {
      outgoing.remove();
      if (!scene.querySelector(".collection-page-outgoing")) scene.classList.remove("is-page-sliding");
      if (collectionDrag?.active) updateCollectionDragDestination(collectionDrag);
    });
  }
  function setCollectionCategoryPage(page) {
    cancelCollectionDrag({ restore:true });
    const pageCount = collectionCategoryPageCount(state.collectionCategory);
    if (pageCount < 2) {
      state.collectionCategoryPage = 0;
      renderCollectionCategoryScene(state.collectionCategory);
      return;
    }
    const rawPage = Number(page) || 0;
    const nextPage = wrapCollectionPage(rawPage, pageCount);
    if (nextPage === state.collectionCategoryPage) return;
    slideCollectionCategoryPage(nextPage, rawPage > state.collectionCategoryPage ? 1 : -1);
  }
  function openCollectionCategoryFromDetail(category) {
    const index = state.detailVehicleIndex;
    if (!collectionCategoryAvailable(category)) return;
    setCollectionCategory(category);
    const position = collectionSceneOrder(category).indexOf(index);
    if (position >= 0) {
      state.collectionCategoryPage = Math.floor(position / collectionCategoryPageSize(category));
      renderCollectionCategoryScene(category);
    }
    sizeCollectionStage();
    showScreen("collection-screen");
  }
  // QA-only information overlay. Category order is independent of vehicle navigation.
  const characterInfoEntries = Object.freeze({"0:vehicle":{"title":"パトカー","text":"<ruby>毎日<rt>まいにち</rt></ruby>まちをパトロールして、みんなの<ruby>安全<rt>あんぜん</rt></ruby>を<ruby>守<rt>まも</rt></ruby>る<ruby>車<rt>くるま</rt></ruby>。<ruby>事件<rt>じけん</rt></ruby>が<ruby>起<rt>お</rt></ruby>きると、サイレンを<ruby>鳴<rt>な</rt></ruby>らしてすぐにかけつけるぞ！","titleHtml":"パトカー"},"0:robot":{"title":"ロボット","text":"パトカーが<ruby>変形<rt>へんけい</rt></ruby>したロボット。<ruby>正<rt>ただ</rt></ruby>しいことを<ruby>大切<rt>たいせつ</rt></ruby>にし、こまっている<ruby>人<rt>ひと</rt></ruby>を<ruby>見<rt>み</rt></ruby>つけると、<ruby>危険<rt>きけん</rt></ruby>な<ruby>場所<rt>ばしょ</rt></ruby>でも<ruby>勇気<rt>ゆうき</rt></ruby>を<ruby>出<rt>だ</rt></ruby>して<ruby>助<rt>たす</rt></ruby>けに<ruby>向<rt>む</rt></ruby>かうぞ！","titleHtml":"ロボット"},"0:super-robot":{"title":"スーパーロボット","text":"<ruby>大<rt>おお</rt></ruby>きなトラックもかるがると<ruby>持<rt>も</rt></ruby>ち<ruby>上<rt>あ</rt></ruby>げるほどの<ruby>強<rt>つよ</rt></ruby>い<ruby>力<rt>ちから</rt></ruby>を<ruby>持<rt>も</rt></ruby>つ。どんなに<ruby>強<rt>つよ</rt></ruby>い<ruby>敵<rt>てき</rt></ruby>が<ruby>現<rt>あらわ</rt></ruby>れても、まちの<ruby>平和<rt>へいわ</rt></ruby>を<ruby>守<rt>まも</rt></ruby>るために<ruby>立<rt>た</rt></ruby>ち<ruby>向<rt>む</rt></ruby>かうぞ！","titleHtml":"スーパーロボット"},"0:equipment":{"title":"スターポリス・シールド","label":"スペシャル装備","text":"<ruby>強力<rt>きょうりょく</rt></ruby>な<ruby>攻撃<rt>こうげき</rt></ruby>を<ruby>受<rt>う</rt></ruby>け<ruby>止<rt>と</rt></ruby>める<ruby>特別<rt>とくべつ</rt></ruby>なたて。エネルギーを<ruby>解放<rt>かいほう</rt></ruby>すると<ruby>大<rt>おお</rt></ruby>きなバリアが<ruby>広<rt>ひろ</rt></ruby>がり、たくさんの<ruby>仲間<rt>なかま</rt></ruby>を<ruby>一度<rt>いちど</rt></ruby>に<ruby>守<rt>まも</rt></ruby>ることができるぞ！","titleHtml":"スターポリス・シールド"},"0:medal":{"title":"マスターメダル","text":"<ruby>正義<rt>せいぎ</rt></ruby>と<ruby>勇気<rt>ゆうき</rt></ruby>のしるしとなる<ruby>伝説<rt>でんせつ</rt></ruby>のメダル。どんな<ruby>困難<rt>こんなん</rt></ruby>にも<ruby>負<rt>ま</rt></ruby>けず、<ruby>努力<rt>どりょく</rt></ruby>を<ruby>続<rt>つづ</rt></ruby>けた<ruby>君<rt>きみ</rt></ruby>が<ruby>手<rt>て</rt></ruby>に<ruby>入<rt>い</rt></ruby>れた、<ruby>最高<rt>さいこう</rt></ruby>の<ruby>守<rt>まも</rt></ruby>り<ruby>手<rt>て</rt></ruby>の<ruby>証<rt>あかし</rt></ruby>として<ruby>光<rt>ひか</rt></ruby>るぞ！","titleHtml":"マスターメダル"},"1:vehicle":{"title":"消防車","text":"<ruby>火事<rt>かじ</rt></ruby>がおきると、<ruby>消防士<rt>しょうぼうし</rt></ruby>を<ruby>乗<rt>の</rt></ruby>せてかけつける<ruby>車<rt>くるま</rt></ruby>。ポンプで<ruby>水<rt>みず</rt></ruby>を<ruby>出<rt>だ</rt></ruby>し、<ruby>消火<rt>しょうか</rt></ruby>の<ruby>仕事<rt>しごと</rt></ruby>をするぞ！","titleHtml":"<ruby>消防車<rt>しょうぼうしゃ</rt></ruby>"},"2:vehicle":{"title":"救急車","text":"<ruby>病気<rt>びょうき</rt></ruby>やけがをした<ruby>人<rt>ひと</rt></ruby>を<ruby>病院<rt>びょういん</rt></ruby>へ<ruby>運<rt>はこ</rt></ruby>ぶ<ruby>車<rt>くるま</rt></ruby>。<ruby>救急隊<rt>きゅうきゅうたい</rt></ruby>が<ruby>車<rt>くるま</rt></ruby>の<ruby>中<rt>なか</rt></ruby>で<ruby>手当<rt>てあ</rt></ruby>てをしながら、できるだけ<ruby>早<rt>はや</rt></ruby>くかけつけるぞ！","titleHtml":"<ruby>救急車<rt>きゅうきゅうしゃ</rt></ruby>"},"3:vehicle":{"title":"宅配車","text":"お<ruby>店<rt>みせ</rt></ruby>やそうこから<ruby>荷物<rt>にもつ</rt></ruby>を<ruby>受<rt>う</rt></ruby>け<ruby>取<rt>と</rt></ruby>り、<ruby>待<rt>ま</rt></ruby>っている<ruby>人<rt>ひと</rt></ruby>の<ruby>家<rt>いえ</rt></ruby>までとどける<ruby>車<rt>くるま</rt></ruby>。<ruby>配達先<rt>はいたつさき</rt></ruby>をたしかめながら、<ruby>毎日<rt>まいにち</rt></ruby>まちを<ruby>走<rt>はし</rt></ruby>るぞ！","titleHtml":"<ruby>宅配車<rt>たくはいしゃ</rt></ruby>"},"4:vehicle":{"title":"郵便車","text":"ポストや<ruby>郵便局<rt>ゆうびんきょく</rt></ruby>から<ruby>手紙<rt>てがみ</rt></ruby>や<ruby>荷物<rt>にもつ</rt></ruby>を<ruby>集<rt>あつ</rt></ruby>める<ruby>車<rt>くるま</rt></ruby>。<ruby>遠<rt>とお</rt></ruby>くに<ruby>住<rt>す</rt></ruby>む<ruby>人<rt>ひと</rt></ruby>のもとにも、<ruby>手紙<rt>てがみ</rt></ruby>をとどけるぞ！","titleHtml":"<ruby>郵便車<rt>ゆうびんしゃ</rt></ruby>"},"5:vehicle":{"title":"ごみ収集車","text":"<ruby>家<rt>いえ</rt></ruby>やお<ruby>店<rt>みせ</rt></ruby>から<ruby>出<rt>で</rt></ruby>るゴミを<ruby>集<rt>あつ</rt></ruby>め、<ruby>処理<rt>しょり</rt></ruby>する<ruby>場所<rt>ばしょ</rt></ruby>へ<ruby>運<rt>はこ</rt></ruby>ぶ<ruby>車<rt>くるま</rt></ruby>。まちをきれいにして、みんなの<ruby>生活<rt>せいかつ</rt></ruby>をささえるぞ！","titleHtml":"ごみ<ruby>収集車<rt>しゅうしゅうしゃ</rt></ruby>"},"6:vehicle":{"title":"レッカー車","text":"<ruby>故障<rt>こしょう</rt></ruby>や<ruby>事故<rt>じこ</rt></ruby>で<ruby>動<rt>うご</rt></ruby>けない<ruby>車<rt>くるま</rt></ruby>を<ruby>助<rt>たす</rt></ruby>けるぞ。フックで<ruby>引<rt>ひ</rt></ruby>いて、<ruby>車<rt>くるま</rt></ruby>をなおすところまで<ruby>運<rt>はこ</rt></ruby>ぶんだ！","titleHtml":"レッカー<ruby>車<rt>しゃ</rt></ruby>"},"13:vehicle":{"title":"幼稚園バス","text":"<ruby>子<rt>こ</rt></ruby>どもたちを<ruby>園<rt>えん</rt></ruby>まで<ruby>送<rt>おく</rt></ruby>りむかえするバス。<ruby>決<rt>き</rt></ruby>められた<ruby>場所<rt>ばしょ</rt></ruby>を<ruby>順番<rt>じゅんばん</rt></ruby>に<ruby>回<rt>まわ</rt></ruby>り、みんなが<ruby>安心<rt>あんしん</rt></ruby>して<ruby>乗<rt>の</rt></ruby>れるように<ruby>走<rt>はし</rt></ruby>るぞ！","titleHtml":"<ruby>幼稚園<rt>ようちえん</rt></ruby>バス"},"14:vehicle":{"title":"観光バス","text":"<ruby>旅行<rt>りょこう</rt></ruby>をする<ruby>人<rt>ひと</rt></ruby>たちを<ruby>観光地<rt>かんこうち</rt></ruby>まで<ruby>運<rt>はこ</rt></ruby>ぶバス。<ruby>大<rt>おお</rt></ruby>きなまどから<ruby>外<rt>そと</rt></ruby>の<ruby>景色<rt>けしき</rt></ruby>を<ruby>楽<rt>たの</rt></ruby>しみながら、<ruby>思<rt>おも</rt></ruby>い<ruby>出<rt>だ</rt></ruby>にのこる<ruby>旅<rt>たび</rt></ruby>ができるぞ！","titleHtml":"<ruby>観光<rt>かんこう</rt></ruby>バス"},"12:vehicle":{"title":"散水車","text":"タンクの<ruby>水<rt>みず</rt></ruby>を<ruby>道路<rt>どうろ</rt></ruby>や<ruby>工事<rt>こうじ</rt></ruby>の<ruby>場所<rt>ばしょ</rt></ruby>にまく<ruby>車<rt>くるま</rt></ruby>。ほこりが<ruby>広<rt>ひろ</rt></ruby>がるのをふせぎ、<ruby>暑<rt>あつ</rt></ruby>い<ruby>日<rt>ひ</rt></ruby>の<ruby>地面<rt>じめん</rt></ruby>をひやす<ruby>仕事<rt>しごと</rt></ruby>をするぞ！","titleHtml":"<ruby>散水車<rt>さんすいしゃ</rt></ruby>"},"11:vehicle":{"title":"タンクローリー","text":"<ruby>大<rt>おお</rt></ruby>きなタンクに<ruby>燃料<rt>ねんりょう</rt></ruby>や<ruby>水<rt>みず</rt></ruby>を<ruby>入<rt>い</rt></ruby>れて<ruby>運<rt>はこ</rt></ruby>ぶ<ruby>車<rt>くるま</rt></ruby>。<ruby>中<rt>なか</rt></ruby>の<ruby>液体<rt>えきたい</rt></ruby>がこぼれないように<ruby>気<rt>き</rt></ruby>をつけながら、<ruby>待<rt>ま</rt></ruby>っている<ruby>人<rt>ひと</rt></ruby>のもとへ<ruby>走<rt>はし</rt></ruby>るぞ！","titleHtml":"タンクローリー"},"8:vehicle":{"title":"ミキサー車","text":"<ruby>生<rt>なま</rt></ruby>コンクリートを<ruby>工事<rt>こうじ</rt></ruby>の<ruby>場所<rt>ばしょ</rt></ruby>へ<ruby>運<rt>はこ</rt></ruby>ぶ<ruby>車<rt>くるま</rt></ruby>。<ruby>大<rt>おお</rt></ruby>きなドラムを<ruby>回<rt>まわ</rt></ruby>して<ruby>材料<rt>ざいりょう</rt></ruby>をまぜ、<ruby>道路<rt>どうろ</rt></ruby>などを<ruby>作<rt>つく</rt></ruby>る<ruby>人<rt>ひと</rt></ruby>にとどけるぞ！","titleHtml":"ミキサー<ruby>車<rt>しゃ</rt></ruby>"},"7:vehicle":{"title":"クレーン車","text":"<ruby>長<rt>なが</rt></ruby>いアームとフックで<ruby>重<rt>おも</rt></ruby>い<ruby>物<rt>もの</rt></ruby>を<ruby>上<rt>あ</rt></ruby>げる<ruby>車<rt>くるま</rt></ruby>。<ruby>工事<rt>こうじ</rt></ruby>で<ruby>鉄骨<rt>てっこつ</rt></ruby>を<ruby>運<rt>はこ</rt></ruby>び、<ruby>家<rt>いえ</rt></ruby>を<ruby>作<rt>つく</rt></ruby>る<ruby>人<rt>ひと</rt></ruby>をしっかり<ruby>助<rt>たす</rt></ruby>けるぞ！","titleHtml":"クレーン<ruby>車<rt>しゃ</rt></ruby>"},"9:vehicle":{"title":"ブルドーザー","text":"<ruby>前<rt>まえ</rt></ruby>の<ruby>大<rt>おお</rt></ruby>きな<ruby>板<rt>いた</rt></ruby>で<ruby>土<rt>つち</rt></ruby>やすなをおして、<ruby>地面<rt>じめん</rt></ruby>を<ruby>整<rt>ととの</rt></ruby>える<ruby>工事<rt>こうじ</rt></ruby>の<ruby>車<rt>くるま</rt></ruby>。ベルトのような<ruby>足<rt>あし</rt></ruby>で、でこぼこの<ruby>土地<rt>とち</rt></ruby>も<ruby>力強<rt>ちからづよ</rt></ruby>く<ruby>進<rt>すす</rt></ruby>むぞ！","titleHtml":"ブルドーザー"},"10:vehicle":{"title":"ロードローラー","text":"<ruby>重<rt>おも</rt></ruby>いローラーをころがして<ruby>地面<rt>じめん</rt></ruby>をかためる<ruby>工事<rt>こうじ</rt></ruby>の<ruby>車<rt>くるま</rt></ruby>。<ruby>道路<rt>どうろ</rt></ruby>を<ruby>平<rt>たい</rt></ruby>らにして、<ruby>車<rt>くるま</rt></ruby>が<ruby>安全<rt>あんぜん</rt></ruby>に<ruby>走<rt>はし</rt></ruby>れる<ruby>道<rt>みち</rt></ruby>を<ruby>作<rt>つく</rt></ruby>るぞ！","titleHtml":"ロードローラー"},"15:vehicle":{"title":"フォーミュラカー","text":"<ruby>速<rt>はや</rt></ruby>さを<ruby>競<rt>きそ</rt></ruby>うために<ruby>作<rt>つく</rt></ruby>られたレーシングカー。<ruby>空気<rt>くうき</rt></ruby>の<ruby>流<rt>なが</rt></ruby>れを<ruby>考<rt>かんが</rt></ruby>えた<ruby>形<rt>かたち</rt></ruby>とレース<ruby>用<rt>よう</rt></ruby>のタイヤで、コースを<ruby>全速力<rt>ぜんそくりょく</rt></ruby>で<ruby>走<rt>はし</rt></ruby>るぞ！","titleHtml":"フォーミュラカー"},"16:vehicle":{"title":"レーシングバイク","text":"レースで<ruby>速<rt>はや</rt></ruby>さを<ruby>競<rt>きそ</rt></ruby>う<ruby>二<rt>ふた</rt></ruby>つのタイヤの<ruby>乗<rt>の</rt></ruby>り<ruby>物<rt>もの</rt></ruby>。カーブでは<ruby>体<rt>からだ</rt></ruby>をかたむけ、まっすぐな<ruby>道<rt>みち</rt></ruby>では<ruby>一気<rt>いっき</rt></ruby>に<ruby>加速<rt>かそく</rt></ruby>して<ruby>走<rt>はし</rt></ruby>るぞ！","titleHtml":"レーシングバイク"},"17:vehicle":{"title":"スノーモービル","text":"<ruby>雪<rt>ゆき</rt></ruby>の<ruby>上<rt>うえ</rt></ruby>を<ruby>走<rt>はし</rt></ruby>るために<ruby>作<rt>つく</rt></ruby>られた<ruby>乗<rt>の</rt></ruby>り<ruby>物<rt>もの</rt></ruby>。<ruby>前<rt>まえ</rt></ruby>のスキーと<ruby>後<rt>うし</rt></ruby>ろのベルトのような<ruby>足<rt>あし</rt></ruby>で、<ruby>深<rt>ふか</rt></ruby>い<ruby>雪道<rt>ゆきみち</rt></ruby>も<ruby>力強<rt>ちからづよ</rt></ruby>く<ruby>進<rt>すす</rt></ruby>めるぞ！","titleHtml":"スノーモービル"},"18:vehicle":{"title":"ヘリコプター","text":"<ruby>頭<rt>あたま</rt></ruby>の<ruby>上<rt>うえ</rt></ruby>のプロペラで<ruby>空<rt>そら</rt></ruby>をとぶ<ruby>乗<rt>の</rt></ruby>り<ruby>物<rt>もの</rt></ruby>。<ruby>空中<rt>くうちゅう</rt></ruby>で<ruby>止<rt>と</rt></ruby>まれるので、<ruby>救助<rt>きゅうじょ</rt></ruby>をしたり<ruby>荷物<rt>にもつ</rt></ruby>を<ruby>運<rt>はこ</rt></ruby>んだりできるぞ！","titleHtml":"ヘリコプター"},"19:vehicle":{"title":"ジェット機","text":"<ruby>大<rt>おお</rt></ruby>きな<ruby>羽<rt>はね</rt></ruby>とエンジンの<ruby>力<rt>ちから</rt></ruby>で<ruby>空<rt>そら</rt></ruby>をとぶ<ruby>乗<rt>の</rt></ruby>り<ruby>物<rt>もの</rt></ruby>。<ruby>人<rt>ひと</rt></ruby>や<ruby>荷物<rt>にもつ</rt></ruby>を<ruby>乗<rt>の</rt></ruby>せ、<ruby>海<rt>うみ</rt></ruby>をこえて<ruby>遠<rt>とお</rt></ruby>い<ruby>国<rt>くに</rt></ruby>へ<ruby>短<rt>みじか</rt></ruby>い<ruby>時間<rt>じかん</rt></ruby>でとどけるぞ！","titleHtml":"ジェット<ruby>機<rt>き</rt></ruby>"},"0:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"0:buddy":{"title":"テリー","text":"<ruby>勇気<rt>ゆうき</rt></ruby>いっぱいのオオカミのバディ、テリー。<ruby>耳<rt>みみ</rt></ruby>と<ruby>鼻<rt>はな</rt></ruby>がよく、<ruby>遠<rt>とお</rt></ruby>くの<ruby>危険<rt>きけん</rt></ruby>にも<ruby>気<rt>き</rt></ruby>づくぞ。パトカーといっしょに<ruby>見回<rt>みまわ</rt></ruby>るのが<ruby>大好<rt>だいす</rt></ruby>きだ！","label":"バディ","titleHtml":"テリー"},"0:beast":{"title":"ビーストモード","text":"スーパーロボットとテリーが<ruby>合体<rt>がったい</rt></ruby>した<ruby>姿<rt>すがた</rt></ruby>。オオカミの<ruby>鋭<rt>するど</rt></ruby>い<ruby>感覚<rt>かんかく</rt></ruby>とすばやさを<ruby>手<rt>て</rt></ruby>に<ruby>入<rt>い</rt></ruby>れ、<ruby>険<rt>けわ</rt></ruby>しい<ruby>山道<rt>やまみち</rt></ruby>も<ruby>全速力<rt>ぜんそくりょく</rt></ruby>で<ruby>走<rt>はし</rt></ruby>りぬける。にげる<ruby>敵<rt>てき</rt></ruby>は<ruby>見<rt>み</rt></ruby>のがさないぞ！","titleHtml":"ビーストモード"},"1:robot":{"title":"ロボット","text":"<ruby>仲間<rt>なかま</rt></ruby>を<ruby>助<rt>たす</rt></ruby>けるために、すぐに<ruby>行動<rt>こうどう</rt></ruby>する<ruby>熱<rt>あつ</rt></ruby>い<ruby>心<rt>こころ</rt></ruby>のロボット。<ruby>毎日<rt>まいにち</rt></ruby>、<ruby>消火<rt>しょうか</rt></ruby>や<ruby>救助<rt>きゅうじょ</rt></ruby>の<ruby>訓練<rt>くんれん</rt></ruby>をして、いつでも<ruby>出動<rt>しゅつどう</rt></ruby>できるようにしているぞ！","titleHtml":"ロボット"},"1:super-robot":{"title":"スーパーロボット","text":"<ruby>高温<rt>こうおん</rt></ruby>に<ruby>強<rt>つよ</rt></ruby>い<ruby>体<rt>からだ</rt></ruby>を<ruby>持<rt>も</rt></ruby>ち、<ruby>火<rt>ひ</rt></ruby>が<ruby>広<rt>ひろ</rt></ruby>がる<ruby>建物<rt>たてもの</rt></ruby>にも<ruby>仲間<rt>なかま</rt></ruby>を<ruby>助<rt>たす</rt></ruby>けに<ruby>入<rt>はい</rt></ruby>る。けむりの<ruby>中<rt>なか</rt></ruby>でも<ruby>冷静<rt>れいせい</rt></ruby>に<ruby>考<rt>かんが</rt></ruby>え、<ruby>安全<rt>あんぜん</rt></ruby>に<ruby>外<rt>そと</rt></ruby>へ<ruby>出<rt>で</rt></ruby>る<ruby>道<rt>みち</rt></ruby>を<ruby>作<rt>つく</rt></ruby>るぞ！","titleHtml":"スーパーロボット"},"1:equipment":{"title":"レスキュー・ブレード","text":"<ruby>炎<rt>ほのお</rt></ruby>の<ruby>力<rt>ちから</rt></ruby>をまとった<ruby>大<rt>おお</rt></ruby>きな<ruby>剣<rt>つるぎ</rt></ruby>。<ruby>一<rt>ひと</rt></ruby>ふりで<ruby>火<rt>ひ</rt></ruby>のエネルギーを<ruby>放<rt>はな</rt></ruby>ち、<ruby>敵<rt>てき</rt></ruby>のかたい<ruby>体<rt>からだ</rt></ruby>を<ruby>切<rt>き</rt></ruby>りさくぞ！<ruby>救助<rt>きゅうじょ</rt></ruby>のじゃまになる<ruby>物<rt>もの</rt></ruby>も<ruby>取<rt>と</rt></ruby>りのぞける。","label":"スペシャル装備","titleHtml":"レスキュー・ブレード"},"1:medal":{"title":"マスターメダル","text":"<ruby>勇気<rt>ゆうき</rt></ruby>を<ruby>出<rt>だ</rt></ruby>して<ruby>人<rt>ひと</rt></ruby>を<ruby>助<rt>たす</rt></ruby>ける<ruby>心<rt>こころ</rt></ruby>を<ruby>表<rt>あらわ</rt></ruby>すメダル。どんなに<ruby>大変<rt>たいへん</rt></ruby>な<ruby>時<rt>とき</rt></ruby>も、<ruby>救助<rt>きゅうじょ</rt></ruby>のために<ruby>努力<rt>どりょく</rt></ruby>を<ruby>続<rt>つづ</rt></ruby>けた<ruby>君<rt>きみ</rt></ruby>の<ruby>強<rt>つよ</rt></ruby>い<ruby>心<rt>こころ</rt></ruby>にこたえて<ruby>光<rt>ひか</rt></ruby>るぞ！","titleHtml":"マスターメダル"},"1:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"1:buddy":{"title":"レオ","text":"ライオンのバディ、レオ。<ruby>大<rt>おお</rt></ruby>きな<ruby>鳴<rt>な</rt></ruby>き<ruby>声<rt>こえ</rt></ruby>で<ruby>仲間<rt>なかま</rt></ruby>を<ruby>元気<rt>げんき</rt></ruby>づけるぞ。<ruby>毎日<rt>まいにち</rt></ruby>ロボットと<ruby>訓練<rt>くんれん</rt></ruby>して、<ruby>力<rt>ちから</rt></ruby>をつけるのが<ruby>得意<rt>とくい</rt></ruby>だ！","label":"バディ","titleHtml":"レオ"},"1:beast":{"title":"ビーストモード","text":"レオと<ruby>合体<rt>がったい</rt></ruby>し、ライオンの<ruby>力強<rt>ちからづよ</rt></ruby>さを<ruby>手<rt>て</rt></ruby>に<ruby>入<rt>い</rt></ruby>れた<ruby>姿<rt>すがた</rt></ruby>。<ruby>背中<rt>せなか</rt></ruby>の<ruby>装置<rt>そうち</rt></ruby>から<ruby>大量<rt>たいりょう</rt></ruby>の<ruby>水<rt>みず</rt></ruby>を<ruby>放<rt>はな</rt></ruby>ち、<ruby>炎<rt>ほのお</rt></ruby>をおさえて<ruby>仲間<rt>なかま</rt></ruby>の<ruby>救助<rt>きゅうじょ</rt></ruby>に<ruby>向<rt>む</rt></ruby>かうぞ！","titleHtml":"ビーストモード"},"2:robot":{"title":"ロボット","text":"<ruby>仲間<rt>なかま</rt></ruby>の<ruby>小<rt>ちい</rt></ruby>さな<ruby>変化<rt>へんか</rt></ruby>にも<ruby>気<rt>き</rt></ruby>づく、<ruby>思<rt>おも</rt></ruby>いやりのあるロボット。<ruby>元気<rt>げんき</rt></ruby>がない<ruby>仲間<rt>なかま</rt></ruby>のそばにいて、<ruby>笑顔<rt>えがお</rt></ruby>になれるように<ruby>助<rt>たす</rt></ruby>けてくれるぞ。","titleHtml":"ロボット"},"2:super-robot":{"title":"スーパーロボット","text":"<ruby>特別<rt>とくべつ</rt></ruby>なセンサーで<ruby>仲間<rt>なかま</rt></ruby>の<ruby>体<rt>からだ</rt></ruby>の<ruby>異常<rt>いじょう</rt></ruby>をすぐに<ruby>見<rt>み</rt></ruby>つける。どんな<ruby>時<rt>とき</rt></ruby>も<ruby>落<rt>お</rt></ruby>ち<ruby>着<rt>つ</rt></ruby>いて<ruby>救助<rt>きゅうじょ</rt></ruby>し、こわれたロボットを<ruby>直<rt>なお</rt></ruby>すぞ！","titleHtml":"スーパーロボット"},"2:equipment":{"title":"メディカル・ニードル","text":"<ruby>先<rt>さき</rt></ruby>の<ruby>部分<rt>ぶぶん</rt></ruby>にエネルギーを<ruby>集中<rt>しゅうちゅう</rt></ruby>させ、<ruby>敵<rt>てき</rt></ruby>のかたい<ruby>体<rt>からだ</rt></ruby>をつらぬくニードル。<ruby>力<rt>ちから</rt></ruby>を<ruby>切<rt>き</rt></ruby>りかえると、<ruby>故障<rt>こしょう</rt></ruby>した<ruby>仲間<rt>なかま</rt></ruby>を<ruby>修理<rt>しゅうり</rt></ruby>することもできるぞ！","label":"スペシャル装備","titleHtml":"メディカル・ニードル"},"2:medal":{"title":"マスターメダル","text":"<ruby>命<rt>いのち</rt></ruby>を<ruby>大切<rt>たいせつ</rt></ruby>にする<ruby>心<rt>こころ</rt></ruby>と<ruby>思<rt>おも</rt></ruby>いやりを<ruby>表<rt>あらわ</rt></ruby>すメダル。<ruby>仲間<rt>なかま</rt></ruby>を<ruby>救<rt>すく</rt></ruby>うために<ruby>努力<rt>どりょく</rt></ruby>を<ruby>続<rt>つづ</rt></ruby>けた<ruby>君<rt>きみ</rt></ruby>のやさしさにこたえ、<ruby>温<rt>あたた</rt></ruby>かな<ruby>光<rt>ひかり</rt></ruby>を<ruby>放<rt>はな</rt></ruby>つぞ！","titleHtml":"マスターメダル"},"2:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"2:buddy":{"title":"フィン","text":"イルカのバディ、フィン。<ruby>音<rt>おと</rt></ruby>がはね<ruby>返<rt>かえ</rt></ruby>る<ruby>力<rt>ちから</rt></ruby>を<ruby>使<rt>つか</rt></ruby>い、<ruby>周<rt>まわ</rt></ruby>りの<ruby>様子<rt>ようす</rt></ruby>を<ruby>知<rt>し</rt></ruby>るのが<ruby>得意<rt>とくい</rt></ruby>だ。こまった<ruby>仲間<rt>なかま</rt></ruby>を<ruby>見<rt>み</rt></ruby>つけると<ruby>知<rt>し</rt></ruby>らせてくれるぞ！","label":"バディ","titleHtml":"フィン"},"2:beast":{"title":"ビーストモード","text":"フィンと<ruby>合体<rt>がったい</rt></ruby>した<ruby>水中救助<rt>すいちゅうきゅうじょ</rt></ruby>の<ruby>名人<rt>めいじん</rt></ruby>。<ruby>音<rt>おと</rt></ruby>の<ruby>反響<rt>はんきょう</rt></ruby>を<ruby>使<rt>つか</rt></ruby>って<ruby>暗<rt>くら</rt></ruby>い<ruby>水<rt>みず</rt></ruby>の<ruby>中<rt>なか</rt></ruby>でも<ruby>仲間<rt>なかま</rt></ruby>を<ruby>見<rt>み</rt></ruby>つけ、<ruby>力強<rt>ちからづよ</rt></ruby>いひれで<ruby>流<rt>なが</rt></ruby>れの<ruby>速<rt>はや</rt></ruby>い<ruby>場所<rt>ばしょ</rt></ruby>にも<ruby>向<rt>む</rt></ruby>かうぞ！","titleHtml":"ビーストモード"},"3:robot":{"title":"ロボット","text":"<ruby>約束<rt>やくそく</rt></ruby>を<ruby>守<rt>まも</rt></ruby>ることを<ruby>大切<rt>たいせつ</rt></ruby>にするロボット。<ruby>荷物<rt>にもつ</rt></ruby>をていねいにあつかい、<ruby>遠<rt>とお</rt></ruby>くの<ruby>仲間<rt>なかま</rt></ruby>にも<ruby>笑顔<rt>えがお</rt></ruby>をとどけるぞ。<ruby>道<rt>みち</rt></ruby>を<ruby>覚<rt>おぼ</rt></ruby>えるのも<ruby>上手<rt>じょうず</rt></ruby>だ。","titleHtml":"ロボット"},"3:super-robot":{"title":"スーパーロボット","text":"たくさんの<ruby>物資<rt>ぶっし</rt></ruby>を<ruby>運<rt>はこ</rt></ruby>べる<ruby>力持<rt>ちからも</rt></ruby>ち。<ruby>災害<rt>さいがい</rt></ruby>で<ruby>道<rt>みち</rt></ruby>が<ruby>通<rt>とお</rt></ruby>れなくなっても、<ruby>仲間<rt>なかま</rt></ruby>のために<ruby>食料<rt>しょくりょう</rt></ruby>や<ruby>部品<rt>ぶひん</rt></ruby>をとどけるぞ！","titleHtml":"スーパーロボット"},"3:equipment":{"title":"パーセル・ランチャー","text":"12の<ruby>発射口<rt>はっしゃこう</rt></ruby>からエネルギーの<ruby>玉<rt>たま</rt></ruby>を<ruby>連続<rt>れんぞく</rt></ruby>で<ruby>放<rt>はな</rt></ruby>つランチャー。たくさんの<ruby>敵<rt>てき</rt></ruby>を<ruby>一気<rt>いっき</rt></ruby>にむかえうち、<ruby>仲間<rt>なかま</rt></ruby>に<ruby>救助用<rt>きゅうじょよう</rt></ruby>のカプセルもとどけるぞ！","label":"スペシャル装備","titleHtml":"パーセル・ランチャー"},"3:medal":{"title":"マスターメダル","text":"<ruby>信頼<rt>しんらい</rt></ruby>と<ruby>責任<rt>せきにん</rt></ruby>を<ruby>大切<rt>たいせつ</rt></ruby>にする<ruby>心<rt>こころ</rt></ruby>を<ruby>表<rt>あらわ</rt></ruby>すメダル。あずかった<ruby>物<rt>もの</rt></ruby>を<ruby>必<rt>かなら</rt></ruby>ずとどけるという<ruby>約束<rt>やくそく</rt></ruby>を<ruby>守<rt>まも</rt></ruby>り<ruby>続<rt>つづ</rt></ruby>けた<ruby>君<rt>きみ</rt></ruby>に、<ruby>感謝<rt>かんしゃ</rt></ruby>の<ruby>光<rt>ひかり</rt></ruby>を<ruby>送<rt>おく</rt></ruby>るぞ！","titleHtml":"マスターメダル"},"3:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"3:buddy":{"title":"ベアード","text":"クマのバディ、ベアード。<ruby>力持<rt>ちからも</rt></ruby>ちだけどおだやかで、<ruby>荷物<rt>にもつ</rt></ruby>をそっと<ruby>運<rt>はこ</rt></ruby>ぶのが<ruby>得意<rt>とくい</rt></ruby>だ。<ruby>配達<rt>はいたつ</rt></ruby>を<ruby>手伝<rt>てつだ</rt></ruby>うのが<ruby>大好<rt>だいす</rt></ruby>きだぞ！","label":"バディ","titleHtml":"ベアード"},"3:beast":{"title":"ビーストモード","text":"ベアードと<ruby>合体<rt>がったい</rt></ruby>し、<ruby>巨大<rt>きょだい</rt></ruby>な<ruby>荷物<rt>にもつ</rt></ruby>も<ruby>運<rt>はこ</rt></ruby>べる<ruby>力<rt>ちから</rt></ruby>を<ruby>手<rt>て</rt></ruby>に<ruby>入<rt>い</rt></ruby>れた<ruby>姿<rt>すがた</rt></ruby>。<ruby>強<rt>つよ</rt></ruby>い<ruby>両<rt>りょう</rt></ruby>うでと<ruby>安定<rt>あんてい</rt></ruby>した<ruby>足取<rt>あしど</rt></ruby>りで、<ruby>険<rt>けわ</rt></ruby>しい<ruby>山道<rt>やまみち</rt></ruby>にも<ruby>救助<rt>きゅうじょ</rt></ruby>の<ruby>物資<rt>ぶっし</rt></ruby>をとどけるぞ！","titleHtml":"ビーストモード"},"4:robot":{"title":"ロボット","text":"<ruby>手紙<rt>てがみ</rt></ruby>にこめられた<ruby>気持<rt>きも</rt></ruby>ちを<ruby>大切<rt>たいせつ</rt></ruby>にするロボット。<ruby>仲間<rt>なかま</rt></ruby>からの<ruby>伝言<rt>でんごん</rt></ruby>を<ruby>正確<rt>せいかく</rt></ruby>にとどけるため、<ruby>知<rt>し</rt></ruby>らない<ruby>場所<rt>ばしょ</rt></ruby>でも<ruby>道<rt>みち</rt></ruby>を<ruby>見<rt>み</rt></ruby>つけるぞ！","titleHtml":"ロボット"},"4:super-robot":{"title":"スーパーロボット","text":"<ruby>遠<rt>とお</rt></ruby>くの<ruby>仲間<rt>なかま</rt></ruby>と<ruby>通信<rt>つうしん</rt></ruby>できる<ruby>特別<rt>とくべつ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>を<ruby>持<rt>も</rt></ruby>つ。<ruby>声<rt>こえ</rt></ruby>がとどかない<ruby>場所<rt>ばしょ</rt></ruby>にも<ruby>出<rt>で</rt></ruby>かけ、<ruby>集<rt>あつ</rt></ruby>めた<ruby>情報<rt>じょうほう</rt></ruby>を<ruby>伝<rt>つた</rt></ruby>えてみんなを<ruby>助<rt>たす</rt></ruby>けるぞ！","titleHtml":"スーパーロボット"},"4:equipment":{"title":"レター・ビームライフル","text":"<ruby>強<rt>つよ</rt></ruby>いエネルギーのビームを<ruby>放<rt>はな</rt></ruby>つライフル。<ruby>遠<rt>とお</rt></ruby>くの<ruby>敵<rt>てき</rt></ruby>にも<ruby>正確<rt>せいかく</rt></ruby>に<ruby>攻撃<rt>こうげき</rt></ruby>できるぞ！ビームに<ruby>情報<rt>じょうほう</rt></ruby>をのせて<ruby>仲間<rt>なかま</rt></ruby>に<ruby>伝言<rt>でんごん</rt></ruby>を<ruby>送<rt>おく</rt></ruby>ることもできる。","label":"スペシャル装備","titleHtml":"レター・ビームライフル"},"4:medal":{"title":"マスターメダル","text":"<ruby>遠<rt>とお</rt></ruby>くにいる<ruby>仲間<rt>なかま</rt></ruby>との<ruby>絆<rt>きずな</rt></ruby>を<ruby>大切<rt>たいせつ</rt></ruby>にするメダル。どんな<ruby>時<rt>とき</rt></ruby>も<ruby>思<rt>おも</rt></ruby>いをとどけ、<ruby>約束<rt>やくそく</rt></ruby>を<ruby>守<rt>まも</rt></ruby>り<ruby>続<rt>つづ</rt></ruby>けた<ruby>君<rt>きみ</rt></ruby>の<ruby>心<rt>こころ</rt></ruby>にこたえて<ruby>光<rt>ひか</rt></ruby>るぞ！","titleHtml":"マスターメダル"},"4:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"4:buddy":{"title":"メル","text":"ハトのバディ、メル。<ruby>方向<rt>ほうこう</rt></ruby>を<ruby>覚<rt>おぼ</rt></ruby>えるのが<ruby>上手<rt>じょうず</rt></ruby>で、<ruby>遠<rt>とお</rt></ruby>くへ<ruby>飛<rt>と</rt></ruby>んでも<ruby>帰<rt>かえ</rt></ruby>り<ruby>道<rt>みち</rt></ruby>が<ruby>分<rt>わ</rt></ruby>かるぞ。<ruby>郵便<rt>ゆうびん</rt></ruby>のお<ruby>手<rt>て</rt></ruby>つだいが<ruby>好<rt>す</rt></ruby>きだ！","label":"バディ","titleHtml":"メル"},"4:beast":{"title":"ビーストモード","text":"メルと<ruby>合体<rt>がったい</rt></ruby>し、<ruby>空<rt>そら</rt></ruby>から<ruby>知<rt>し</rt></ruby>らせをとどける<ruby>姿<rt>すがた</rt></ruby>。<ruby>方向感覚<rt>ほうこうかんかく</rt></ruby>と<ruby>大<rt>おお</rt></ruby>きな<ruby>翼<rt>つばさ</rt></ruby>を<ruby>使<rt>つか</rt></ruby>い、<ruby>地上<rt>ちじょう</rt></ruby>の<ruby>道<rt>みち</rt></ruby>が<ruby>通<rt>とお</rt></ruby>れない<ruby>時<rt>とき</rt></ruby>も<ruby>仲間<rt>なかま</rt></ruby>のもとへ<ruby>飛<rt>と</rt></ruby>んでいくぞ！","titleHtml":"ビーストモード"},"5:robot":{"title":"ロボット","text":"きれい<ruby>好<rt>す</rt></ruby>きで、<ruby>使<rt>つか</rt></ruby>える<ruby>物<rt>もの</rt></ruby>を<ruby>大切<rt>たいせつ</rt></ruby>にするロボット。こわれた<ruby>道具<rt>どうぐ</rt></ruby>を<ruby>直<rt>なお</rt></ruby>すのが<ruby>上手<rt>じょうず</rt></ruby>で、<ruby>仲間<rt>なかま</rt></ruby>にゴミの<ruby>分別<rt>ぶんべつ</rt></ruby>を<ruby>教<rt>おし</rt></ruby>えるぞ！","titleHtml":"ロボット"},"5:super-robot":{"title":"スーパーロボット","text":"いらなくなった<ruby>物<rt>もの</rt></ruby>から<ruby>再利用<rt>さいりよう</rt></ruby>できる<ruby>資源<rt>しげん</rt></ruby>を<ruby>見<rt>み</rt></ruby>つける<ruby>力<rt>ちから</rt></ruby>を<ruby>持<rt>も</rt></ruby>つ。<ruby>災害<rt>さいがい</rt></ruby>の<ruby>後<rt>あと</rt></ruby>にはがれきを<ruby>集<rt>あつ</rt></ruby>め、まちを<ruby>元気<rt>げんき</rt></ruby>にするぞ！","titleHtml":"スーパーロボット"},"5:equipment":{"title":"リサイクル・キャノン","text":"いらなくなった<ruby>材料<rt>ざいりょう</rt></ruby>をエネルギーに<ruby>変<rt>か</rt></ruby>え、<ruby>光<rt>ひかり</rt></ruby>の<ruby>玉<rt>たま</rt></ruby>を<ruby>放<rt>はな</rt></ruby>つキャノン。<ruby>強<rt>つよ</rt></ruby>い<ruby>力<rt>ちから</rt></ruby>で<ruby>敵<rt>てき</rt></ruby>の<ruby>守<rt>まも</rt></ruby>りを<ruby>破<rt>やぶ</rt></ruby>り、<ruby>仲間<rt>なかま</rt></ruby>にエネルギーを<ruby>補給<rt>ほきゅう</rt></ruby>することもできるぞ！","label":"スペシャル装備","titleHtml":"リサイクル・キャノン"},"5:medal":{"title":"マスターメダル","text":"<ruby>資源<rt>しげん</rt></ruby>を<ruby>大切<rt>たいせつ</rt></ruby>にする<ruby>心<rt>こころ</rt></ruby>と<ruby>工夫<rt>くふう</rt></ruby>を<ruby>表<rt>あらわ</rt></ruby>すメダル。いらないと<ruby>思<rt>おも</rt></ruby>われた<ruby>物<rt>もの</rt></ruby>にも<ruby>使<rt>つか</rt></ruby>い<ruby>道<rt>みち</rt></ruby>を<ruby>見<rt>み</rt></ruby>つけ、<ruby>未来<rt>みらい</rt></ruby>のために<ruby>努力<rt>どりょく</rt></ruby>した<ruby>君<rt>きみ</rt></ruby>の<ruby>心<rt>こころ</rt></ruby>をたたえるぞ！","titleHtml":"マスターメダル"},"5:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"5:buddy":{"title":"クルル","text":"アライグマのバディ、クルル。<ruby>器用<rt>きよう</rt></ruby>な<ruby>前足<rt>まえあし</rt></ruby>で<ruby>小<rt>ちい</rt></ruby>さな<ruby>部品<rt>ぶひん</rt></ruby>をひろうのが<ruby>上手<rt>じょうず</rt></ruby>だ。<ruby>使<rt>つか</rt></ruby>える<ruby>物<rt>もの</rt></ruby>を<ruby>見<rt>み</rt></ruby>つけるのが<ruby>大好<rt>だいす</rt></ruby>きだぞ！","label":"バディ","titleHtml":"クルル"},"5:beast":{"title":"ビーストモード","text":"クルルと<ruby>合体<rt>がったい</rt></ruby>し、<ruby>器用<rt>きよう</rt></ruby>な<ruby>動<rt>うご</rt></ruby>きと<ruby>回収<rt>かいしゅう</rt></ruby>する<ruby>力<rt>ちから</rt></ruby>を<ruby>手<rt>て</rt></ruby>に<ruby>入<rt>い</rt></ruby>れた<ruby>姿<rt>すがた</rt></ruby>。<ruby>大<rt>おお</rt></ruby>きなしっぽの<ruby>装置<rt>そうち</rt></ruby>で<ruby>散<rt>ち</rt></ruby>らばった<ruby>物<rt>もの</rt></ruby>を<ruby>集<rt>あつ</rt></ruby>め、せまい<ruby>場所<rt>ばしょ</rt></ruby>でも<ruby>資源<rt>しげん</rt></ruby>を<ruby>見<rt>み</rt></ruby>つけるぞ！","titleHtml":"ビーストモード"},"6:robot":{"title":"ロボット","text":"<ruby>仲間<rt>なかま</rt></ruby>にたよられるとうれしいロボット。<ruby>動<rt>うご</rt></ruby>けなくなった<ruby>仲間<rt>なかま</rt></ruby>を<ruby>見<rt>み</rt></ruby>つけるとすぐに<ruby>手<rt>て</rt></ruby>をかし、<ruby>最後<rt>さいご</rt></ruby>まで<ruby>責任<rt>せきにん</rt></ruby>を<ruby>持<rt>も</rt></ruby>って<ruby>助<rt>たす</rt></ruby>けるぞ！","titleHtml":"ロボット"},"6:super-robot":{"title":"スーパーロボット","text":"<ruby>重<rt>おも</rt></ruby>い<ruby>車<rt>くるま</rt></ruby>を<ruby>引<rt>ひ</rt></ruby>き<ruby>上<rt>あ</rt></ruby>げる<ruby>強<rt>つよ</rt></ruby>い<ruby>力<rt>ちから</rt></ruby>と、<ruby>安定<rt>あんてい</rt></ruby>した<ruby>足<rt>あし</rt></ruby>を<ruby>持<rt>も</rt></ruby>つ。ぬかるみや<ruby>急<rt>きゅう</rt></ruby>な<ruby>坂道<rt>さかみち</rt></ruby>でも、<ruby>動<rt>うご</rt></ruby>けなくなった<ruby>仲間<rt>なかま</rt></ruby>を<ruby>安全<rt>あんぜん</rt></ruby>な<ruby>場所<rt>ばしょ</rt></ruby>へ<ruby>引<rt>ひ</rt></ruby>きもどすぞ！","titleHtml":"スーパーロボット"},"6:equipment":{"title":"レスキューフック・ランス","text":"<ruby>二本<rt>にほん</rt></ruby>のフックで<ruby>敵<rt>てき</rt></ruby>をつかまえ、<ruby>強<rt>つよ</rt></ruby>い<ruby>力<rt>ちから</rt></ruby>で<ruby>引<rt>ひ</rt></ruby>きよせる<ruby>装備<rt>そうび</rt></ruby>。<ruby>左右<rt>さゆう</rt></ruby>のフックを<ruby>自由<rt>じゆう</rt></ruby>に<ruby>動<rt>うご</rt></ruby>かし、<ruby>動<rt>うご</rt></ruby>けなくなった<ruby>仲間<rt>なかま</rt></ruby>を<ruby>救出<rt>きゅうしゅつ</rt></ruby>することもできるぞ！","label":"スペシャル装備","titleHtml":"レスキューフック・ランス"},"6:medal":{"title":"マスターメダル","text":"<ruby>仲間<rt>なかま</rt></ruby>を<ruby>見<rt>み</rt></ruby>すてない<ruby>強<rt>つよ</rt></ruby>い<ruby>心<rt>こころ</rt></ruby>を<ruby>表<rt>あらわ</rt></ruby>すメダル。どんなに<ruby>困難<rt>こんなん</rt></ruby>な<ruby>救助<rt>きゅうじょ</rt></ruby>でも、<ruby>最後<rt>さいご</rt></ruby>まであきらめずにやりとげた<ruby>君<rt>きみ</rt></ruby>の<ruby>努力<rt>どりょく</rt></ruby>にこたえて<ruby>光<rt>ひか</rt></ruby>るぞ！","titleHtml":"マスターメダル"},"6:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"6:buddy":{"title":"ロックス","text":"サイのバディ、ロックス。かたい<ruby>体<rt>からだ</rt></ruby>と<ruby>力強<rt>ちからづよ</rt></ruby>い<ruby>足<rt>あし</rt></ruby>が<ruby>自<rt>じ</rt></ruby>まんだ。<ruby>仲間<rt>なかま</rt></ruby>と<ruby>協力<rt>きょうりょく</rt></ruby>するのが<ruby>好<rt>す</rt></ruby>きで、レッカー<ruby>車<rt>くるま</rt></ruby>の<ruby>荷物<rt>にもつ</rt></ruby>を<ruby>後<rt>うし</rt></ruby>ろからささえるぞ！","label":"バディ","titleHtml":"ロックス"},"6:beast":{"title":"ビーストモード","text":"ロックスと<ruby>合体<rt>がったい</rt></ruby>し、<ruby>強<rt>つよ</rt></ruby>い<ruby>足<rt>あし</rt></ruby>とフックのような<ruby>角<rt>つの</rt></ruby>を<ruby>手<rt>て</rt></ruby>に<ruby>入<rt>い</rt></ruby>れた<ruby>姿<rt>すがた</rt></ruby>。<ruby>背中<rt>せなか</rt></ruby>の<ruby>巻<rt>ま</rt></ruby>き<ruby>取<rt>と</rt></ruby>り<ruby>装置<rt>そうち</rt></ruby>も<ruby>使<rt>つか</rt></ruby>って、<ruby>巨大<rt>きょだい</rt></ruby>な<ruby>車<rt>くるま</rt></ruby>を<ruby>安全<rt>あんぜん</rt></ruby>な<ruby>場所<rt>ばしょ</rt></ruby>へ<ruby>引<rt>ひ</rt></ruby>きよせるぞ！","titleHtml":"ビーストモード"},"13:robot":{"title":"ロボット","text":"<ruby>子<rt>こ</rt></ruby>どもたちと<ruby>遊<rt>あそ</rt></ruby>ぶのが<ruby>大好<rt>だいす</rt></ruby>きなロボット。<ruby>泣<rt>な</rt></ruby>いている<ruby>子<rt>こ</rt></ruby>を<ruby>楽<rt>たの</rt></ruby>しい<ruby>話<rt>はなし</rt></ruby>で<ruby>元気<rt>げんき</rt></ruby>づけ、みんなが<ruby>仲良<rt>なかよ</rt></ruby>くなれるように<ruby>見守<rt>みまも</rt></ruby>るぞ！","titleHtml":"ロボット"},"13:super-robot":{"title":"スーパーロボット","text":"<ruby>広<rt>ひろ</rt></ruby>い<ruby>場所<rt>ばしょ</rt></ruby>のきけんに<ruby>気<rt>き</rt></ruby>づき、<ruby>仲間<rt>なかま</rt></ruby>を<ruby>守<rt>まも</rt></ruby>る<ruby>力<rt>ちから</rt></ruby>を<ruby>持<rt>も</rt></ruby>つ。<ruby>強<rt>つよ</rt></ruby>い<ruby>力<rt>ちから</rt></ruby>を<ruby>受<rt>う</rt></ruby>けても<ruby>仲間<rt>なかま</rt></ruby>をかばい、<ruby>安全<rt>あんぜん</rt></ruby>な<ruby>場所<rt>ばしょ</rt></ruby>へ<ruby>案内<rt>あんない</rt></ruby>するぞ！","titleHtml":"スーパーロボット"},"13:equipment":{"title":"ハッピー・ガードウイング","text":"<ruby>大<rt>おお</rt></ruby>きな<ruby>羽<rt>はね</rt></ruby>を<ruby>広<rt>ひろ</rt></ruby>げると<ruby>光<rt>ひかり</rt></ruby>のかべができ、<ruby>敵<rt>てき</rt></ruby>の<ruby>攻撃<rt>こうげき</rt></ruby>を<ruby>防<rt>ふせ</rt></ruby>ぐ<ruby>装備<rt>そうび</rt></ruby>。<ruby>羽<rt>はね</rt></ruby>の<ruby>力<rt>ちから</rt></ruby>で<ruby>空<rt>そら</rt></ruby>を<ruby>飛<rt>と</rt></ruby>び、<ruby>仲間<rt>なかま</rt></ruby>を<ruby>安全<rt>あんぜん</rt></ruby>な<ruby>所<rt>ところ</rt></ruby>へ<ruby>運<rt>はこ</rt></ruby>ぶぞ！","label":"スペシャル装備","titleHtml":"ハッピー・ガードウイング"},"13:medal":{"title":"マスターメダル","text":"<ruby>安心<rt>あんしん</rt></ruby>と<ruby>笑顔<rt>えがお</rt></ruby>を<ruby>大切<rt>たいせつ</rt></ruby>にする<ruby>心<rt>こころ</rt></ruby>を<ruby>表<rt>あらわ</rt></ruby>すメダル。<ruby>小<rt>ちい</rt></ruby>さな<ruby>仲間<rt>なかま</rt></ruby>の<ruby>成長<rt>せいちょう</rt></ruby>を<ruby>喜<rt>よろこ</rt></ruby>び、いつもやさしく<ruby>見守<rt>みまも</rt></ruby>ってきた<ruby>君<rt>きみ</rt></ruby>の<ruby>心<rt>こころ</rt></ruby>にこたえて<ruby>温<rt>あたた</rt></ruby>かく<ruby>光<rt>ひか</rt></ruby>るぞ！","titleHtml":"マスターメダル"},"13:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"13:buddy":{"title":"パンタ","text":"パンダのバディ、パンタ。のんびりした<ruby>性格<rt>せいかく</rt></ruby>で、<ruby>仲間<rt>なかま</rt></ruby>と<ruby>遊<rt>あそ</rt></ruby>んだり<ruby>休<rt>やす</rt></ruby>んだりするのが<ruby>大好<rt>だいす</rt></ruby>きだ。<ruby>子<rt>こ</rt></ruby>どもたちを<ruby>笑顔<rt>えがお</rt></ruby>にしてくれるぞ！","label":"バディ","titleHtml":"パンタ"},"13:beast":{"title":"ビーストモード","text":"パンタと<ruby>合体<rt>がったい</rt></ruby>し、かたい<ruby>体<rt>からだ</rt></ruby>と<ruby>高<rt>たか</rt></ruby>い<ruby>防御力<rt>ぼうぎょりょく</rt></ruby>を<ruby>手<rt>て</rt></ruby>に<ruby>入<rt>い</rt></ruby>れた<ruby>姿<rt>すがた</rt></ruby>。<ruby>大<rt>おお</rt></ruby>きな<ruby>体<rt>からだ</rt></ruby>で<ruby>仲間<rt>なかま</rt></ruby>をかばい、きけんな<ruby>場所<rt>ばしょ</rt></ruby>からの<ruby>避難<rt>ひなん</rt></ruby>を<ruby>助<rt>たす</rt></ruby>けるぞ！","titleHtml":"ビーストモード"},"14:robot":{"title":"ロボット","text":"<ruby>初<rt>はじ</rt></ruby>めての<ruby>場所<rt>ばしょ</rt></ruby>へ<ruby>出<rt>で</rt></ruby>かけるのが<ruby>大好<rt>だいす</rt></ruby>きなロボット。<ruby>新<rt>あたら</rt></ruby>しい<ruby>発見<rt>はっけん</rt></ruby>にわくわくし、まちの<ruby>歴史<rt>れきし</rt></ruby>や<ruby>景色<rt>けしき</rt></ruby>を<ruby>仲間<rt>なかま</rt></ruby>に<ruby>教<rt>おし</rt></ruby>えるぞ！","titleHtml":"ロボット"},"14:super-robot":{"title":"スーパーロボット","text":"<ruby>広<rt>ひろ</rt></ruby>い<ruby>土地<rt>とち</rt></ruby>の<ruby>地形<rt>ちけい</rt></ruby>を<ruby>覚<rt>おぼ</rt></ruby>え、<ruby>安全<rt>あんぜん</rt></ruby>な<ruby>道<rt>みち</rt></ruby>を<ruby>見<rt>み</rt></ruby>つける<ruby>力<rt>ちから</rt></ruby>を<ruby>持<rt>も</rt></ruby>つ。<ruby>仲間<rt>なかま</rt></ruby>が<ruby>知<rt>し</rt></ruby>らない<ruby>場所<rt>ばしょ</rt></ruby>でまよっても、<ruby>目的地<rt>もくてきち</rt></ruby>まで<ruby>案内<rt>あんない</rt></ruby>するぞ！","titleHtml":"スーパーロボット"},"14:equipment":{"title":"ガイディング・シールド","text":"<ruby>敵<rt>てき</rt></ruby>の<ruby>力<rt>ちから</rt></ruby>を<ruby>受<rt>う</rt></ruby>け<ruby>止<rt>と</rt></ruby>め、<ruby>衝撃<rt>しょうげき</rt></ruby>を<ruby>吸収<rt>きゅうしゅう</rt></ruby>するたて。まわりの<ruby>地形<rt>ちけい</rt></ruby>を<ruby>映<rt>うつ</rt></ruby>し<ruby>出<rt>だ</rt></ruby>し、<ruby>戦<rt>たたか</rt></ruby>いの<ruby>中<rt>なか</rt></ruby>でも<ruby>仲間<rt>なかま</rt></ruby>を<ruby>安全<rt>あんぜん</rt></ruby>な<ruby>所<rt>ところ</rt></ruby>へみちびくぞ！","label":"スペシャル装備","titleHtml":"ガイディング・シールド"},"14:medal":{"title":"マスターメダル","text":"<ruby>新<rt>あたら</rt></ruby>しい<ruby>発見<rt>はっけん</rt></ruby>や<ruby>冒険<rt>ぼうけん</rt></ruby>を<ruby>楽<rt>たの</rt></ruby>しむ<ruby>心<rt>こころ</rt></ruby>を<ruby>表<rt>あらわ</rt></ruby>すメダル。<ruby>知<rt>し</rt></ruby>らない<ruby>世界<rt>せかい</rt></ruby>へ<ruby>勇気<rt>ゆうき</rt></ruby>を<ruby>出<rt>だ</rt></ruby>して<ruby>進<rt>すす</rt></ruby>み、その<ruby>楽<rt>たの</rt></ruby>しさを<ruby>仲間<rt>なかま</rt></ruby>と<ruby>分<rt>わ</rt></ruby>け<ruby>合<rt>あ</rt></ruby>った<ruby>君<rt>きみ</rt></ruby>のために<ruby>光<rt>ひか</rt></ruby>るぞ！","titleHtml":"マスターメダル"},"14:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"14:buddy":{"title":"ジュエル","text":"クジャクのバディ、ジュエル。<ruby>美<rt>うつく</rt></ruby>しい<ruby>羽<rt>はね</rt></ruby>を<ruby>広<rt>ひろ</rt></ruby>げて<ruby>仲間<rt>なかま</rt></ruby>を<ruby>楽<rt>たの</rt></ruby>しませるぞ。<ruby>観光<rt>かんこう</rt></ruby>バスと<ruby>旅<rt>たび</rt></ruby>をして、めずらしい<ruby>景色<rt>けしき</rt></ruby>を<ruby>見<rt>み</rt></ruby>つけるのが<ruby>大好<rt>だいす</rt></ruby>き！","label":"バディ","titleHtml":"ジュエル"},"14:beast":{"title":"ビーストモード","text":"ジュエルと<ruby>合体<rt>がったい</rt></ruby>し、<ruby>美<rt>うつく</rt></ruby>しい<ruby>尾羽<rt>おば</rt></ruby>を<ruby>広<rt>ひろ</rt></ruby>げた<ruby>姿<rt>すがた</rt></ruby>。<ruby>色<rt>いろ</rt></ruby>とりどりの<ruby>光<rt>ひかり</rt></ruby>を<ruby>放<rt>はな</rt></ruby>って<ruby>遠<rt>とお</rt></ruby>くからも<ruby>見<rt>み</rt></ruby>える<ruby>目印<rt>めじるし</rt></ruby>を<ruby>作<rt>つく</rt></ruby>り、<ruby>迷<rt>まよ</rt></ruby>った<ruby>仲間<rt>なかま</rt></ruby>を<ruby>集合場所<rt>しゅうごうばしょ</rt></ruby>へ<ruby>案内<rt>あんない</rt></ruby>するぞ！","titleHtml":"ビーストモード"},"12:robot":{"title":"ロボット","text":"<ruby>植物<rt>しょくぶつ</rt></ruby>や<ruby>水辺<rt>みずべ</rt></ruby>の<ruby>生<rt>い</rt></ruby>き<ruby>物<rt>もの</rt></ruby>が<ruby>大好<rt>だいす</rt></ruby>きなロボット。<ruby>元気<rt>げんき</rt></ruby>のない<ruby>花<rt>はな</rt></ruby>に<ruby>水<rt>みず</rt></ruby>をとどけるぞ。<ruby>水<rt>みず</rt></ruby>を<ruby>大切<rt>たいせつ</rt></ruby>に<ruby>使<rt>つか</rt></ruby>う<ruby>工夫<rt>くふう</rt></ruby>も<ruby>上手<rt>じょうず</rt></ruby>だ！","titleHtml":"ロボット"},"12:super-robot":{"title":"スーパーロボット","text":"<ruby>水<rt>みず</rt></ruby>の<ruby>量<rt>りょう</rt></ruby>や<ruby>流<rt>なが</rt></ruby>れを<ruby>自由<rt>じゆう</rt></ruby>に<ruby>調整<rt>ちょうせい</rt></ruby>できる<ruby>力<rt>ちから</rt></ruby>を<ruby>持<rt>も</rt></ruby>つ。<ruby>広<rt>ひろ</rt></ruby>い<ruby>土地<rt>とち</rt></ruby>を<ruby>冷<rt>ひ</rt></ruby>やしたり、かわいた<ruby>場所<rt>ばしょ</rt></ruby>に<ruby>水<rt>みず</rt></ruby>をとどけたりして<ruby>自然<rt>しぜん</rt></ruby>を<ruby>守<rt>まも</rt></ruby>るぞ！","titleHtml":"スーパーロボット"},"12:equipment":{"title":"アクアノズル・キャノン","text":"<ruby>二<rt>ふた</rt></ruby>つのノズルから<ruby>強<rt>つよ</rt></ruby>い<ruby>水流<rt>すいりゅう</rt></ruby>を<ruby>放<rt>はな</rt></ruby>ち、<ruby>敵<rt>てき</rt></ruby>を<ruby>一気<rt>いっき</rt></ruby>にふき<ruby>飛<rt>と</rt></ruby>ばすキャノン。<ruby>水<rt>みず</rt></ruby>の<ruby>勢<rt>いきお</rt></ruby>いを<ruby>調整<rt>ちょうせい</rt></ruby>して、<ruby>火災<rt>かさい</rt></ruby>の<ruby>火<rt>ひ</rt></ruby>を<ruby>消<rt>け</rt></ruby>したりどろを<ruby>洗<rt>あら</rt></ruby>ったりできるぞ！","label":"スペシャル装備","titleHtml":"アクアノズル・キャノン"},"12:medal":{"title":"マスターメダル","text":"<ruby>自然<rt>しぜん</rt></ruby>を<ruby>守<rt>まも</rt></ruby>り、<ruby>水<rt>みず</rt></ruby>を<ruby>大切<rt>たいせつ</rt></ruby>にする<ruby>心<rt>こころ</rt></ruby>を<ruby>表<rt>あらわ</rt></ruby>すメダル。<ruby>限<rt>かぎ</rt></ruby>りある<ruby>水<rt>みず</rt></ruby>をむだにせず、<ruby>緑豊<rt>みどりゆた</rt></ruby>かな<ruby>場所<rt>ばしょ</rt></ruby>を<ruby>守<rt>まも</rt></ruby>り<ruby>続<rt>つづ</rt></ruby>けた<ruby>君<rt>きみ</rt></ruby>の<ruby>努力<rt>どりょく</rt></ruby>にこたえて<ruby>光<rt>ひか</rt></ruby>るぞ！","titleHtml":"マスターメダル"},"12:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"12:buddy":{"title":"ケロ","text":"カエルのバディ、ケロ。<ruby>高<rt>たか</rt></ruby>く<ruby>飛<rt>と</rt></ruby>び<ruby>上<rt>あ</rt></ruby>がるのが<ruby>得意<rt>とくい</rt></ruby>で、<ruby>水<rt>みず</rt></ruby>たまりで<ruby>遊<rt>あそ</rt></ruby>ぶと<ruby>大<rt>おお</rt></ruby>よろこびだ。<ruby>植物<rt>しょくぶつ</rt></ruby>に<ruby>水<rt>みず</rt></ruby>をとどけるのも<ruby>好<rt>す</rt></ruby>きだぞ！","label":"バディ","titleHtml":"ケロ"},"12:beast":{"title":"ビーストモード","text":"ケロと<ruby>合体<rt>がったい</rt></ruby>し、<ruby>大<rt>おお</rt></ruby>きなジャンプ<ruby>力<rt>ちから</rt></ruby>を<ruby>手<rt>て</rt></ruby>に<ruby>入<rt>い</rt></ruby>れた<ruby>姿<rt>すがた</rt></ruby>。<ruby>高<rt>たか</rt></ruby>い<ruby>段差<rt>だんさ</rt></ruby>も<ruby>飛<rt>と</rt></ruby>びこえ、<ruby>背中<rt>せなか</rt></ruby>の<ruby>二<rt>ふた</rt></ruby>つのノズルで<ruby>近<rt>ちか</rt></ruby>づきにくい<ruby>場所<rt>ばしょ</rt></ruby>にも<ruby>放水<rt>ほうすい</rt></ruby>できるぞ！","titleHtml":"ビーストモード"},"11:robot":{"title":"ロボット","text":"<ruby>仲間<rt>なかま</rt></ruby>が<ruby>元気<rt>げんき</rt></ruby>に<ruby>動<rt>うご</rt></ruby>けるよう<ruby>気<rt>き</rt></ruby>を<ruby>配<rt>くば</rt></ruby>るロボット。エネルギーを<ruby>確認<rt>かくにん</rt></ruby>し、<ruby>旅<rt>たび</rt></ruby>に<ruby>出<rt>で</rt></ruby>る<ruby>仲間<rt>なかま</rt></ruby>の<ruby>準備<rt>じゅんび</rt></ruby>を<ruby>手<rt>て</rt></ruby>つだうぞ！","titleHtml":"ロボット"},"11:super-robot":{"title":"スーパーロボット","text":"<ruby>大<rt>おお</rt></ruby>きなタンクにたくさんのエネルギーをためる<ruby>力<rt>ちから</rt></ruby>を<ruby>持<rt>も</rt></ruby>つ。<ruby>長<rt>なが</rt></ruby>い<ruby>時間<rt>じかん</rt></ruby><ruby>活動<rt>かつどう</rt></ruby>してつかれた<ruby>仲間<rt>なかま</rt></ruby>に<ruby>力<rt>ちから</rt></ruby>を<ruby>補給<rt>ほきゅう</rt></ruby>し、<ruby>救助<rt>きゅうじょ</rt></ruby>の<ruby>仕事<rt>しごと</rt></ruby>を<ruby>支<rt>ささ</rt></ruby>えるぞ！","titleHtml":"スーパーロボット"},"11:equipment":{"title":"フューエル・キャノン","text":"ためたエネルギーを<ruby>一気<rt>いっき</rt></ruby>に<ruby>解放<rt>かいほう</rt></ruby>し、<ruby>大<rt>おお</rt></ruby>きな<ruby>光<rt>ひかり</rt></ruby>の<ruby>玉<rt>たま</rt></ruby>を<ruby>放<rt>はな</rt></ruby>つキャノン。<ruby>強<rt>つよ</rt></ruby>い<ruby>威力<rt>いりょく</rt></ruby>で<ruby>敵<rt>てき</rt></ruby>の<ruby>守<rt>まも</rt></ruby>りを<ruby>破<rt>やぶ</rt></ruby>り、<ruby>仲間<rt>なかま</rt></ruby>に<ruby>力<rt>ちから</rt></ruby>を<ruby>補給<rt>ほきゅう</rt></ruby>することもできるぞ！","label":"スペシャル装備","titleHtml":"フューエル・キャノン"},"11:medal":{"title":"マスターメダル","text":"<ruby>仲間<rt>なかま</rt></ruby>を<ruby>支<rt>ささ</rt></ruby>える<ruby>力<rt>ちから</rt></ruby>と<ruby>持久力<rt>じきゅうりょく</rt></ruby>を<ruby>表<rt>あらわ</rt></ruby>すメダル。<ruby>自分<rt>じぶん</rt></ruby>のためだけでなく、<ruby>仲間<rt>なかま</rt></ruby>のためにも<ruby>力<rt>ちから</rt></ruby>をため、<ruby>必要<rt>ひつよう</rt></ruby>な<ruby>時<rt>とき</rt></ruby>に<ruby>分<rt>わ</rt></ruby>け<ruby>合<rt>あ</rt></ruby>った<ruby>君<rt>きみ</rt></ruby>の<ruby>心<rt>こころ</rt></ruby>にこたえるぞ！","titleHtml":"マスターメダル"},"11:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"11:buddy":{"title":"バルーン","text":"クジラのバディ、バルーン。<ruby>遠<rt>とお</rt></ruby>くまでひびく<ruby>歌声<rt>うたごえ</rt></ruby>が<ruby>自<rt>じ</rt></ruby>まんだ。おだやかな<ruby>性格<rt>せいかく</rt></ruby>で、つかれた<ruby>仲間<rt>なかま</rt></ruby>を<ruby>歌<rt>うた</rt></ruby>で<ruby>元気<rt>げんき</rt></ruby>づけるぞ！","label":"バディ","titleHtml":"バルーン"},"11:beast":{"title":"ビーストモード","text":"バルーンと<ruby>合体<rt>がったい</rt></ruby>した<ruby>海<rt>うみ</rt></ruby>の<ruby>補給<rt>ほきゅう</rt></ruby>ロボット。クジラの<ruby>持久力<rt>じきゅうりょく</rt></ruby>と<ruby>大<rt>おお</rt></ruby>きなタンクを<ruby>生<rt>い</rt></ruby>かして<ruby>長<rt>なが</rt></ruby>い<ruby>距離<rt>きょり</rt></ruby>を<ruby>泳<rt>およ</rt></ruby>ぎ、<ruby>海<rt>うみ</rt></ruby>の<ruby>仲間<rt>なかま</rt></ruby>にエネルギーをとどけるぞ！","titleHtml":"ビーストモード"},"8:robot":{"title":"ロボット","text":"<ruby>物作<rt>ものづく</rt></ruby>りが<ruby>大好<rt>だいす</rt></ruby>きなロボット。<ruby>材料<rt>ざいりょう</rt></ruby>の<ruby>組<rt>く</rt></ruby>み<ruby>合<rt>あ</rt></ruby>わせを<ruby>考<rt>かんが</rt></ruby>え、<ruby>仲間<rt>なかま</rt></ruby>と<ruby>協力<rt>きょうりょく</rt></ruby>して<ruby>家<rt>いえ</rt></ruby>を<ruby>作<rt>つく</rt></ruby>るぞ。<ruby>完成<rt>かんせい</rt></ruby>するととてもうれしそうだ！","titleHtml":"ロボット"},"8:super-robot":{"title":"スーパーロボット","text":"<ruby>特別<rt>とくべつ</rt></ruby>な<ruby>建築材料<rt>けんちくざいりょう</rt></ruby>をすばやく<ruby>作<rt>つく</rt></ruby>る<ruby>力<rt>ちから</rt></ruby>を<ruby>持<rt>も</rt></ruby>つ。こわれた<ruby>道路<rt>どうろ</rt></ruby>を<ruby>修理<rt>しゅうり</rt></ruby>し、<ruby>仲間<rt>なかま</rt></ruby>が<ruby>安心<rt>あんしん</rt></ruby>して<ruby>歩<rt>ある</rt></ruby>ける<ruby>道<rt>みち</rt></ruby>を<ruby>作<rt>つく</rt></ruby>るぞ！","titleHtml":"スーパーロボット"},"8:equipment":{"title":"セメント・ハンマー","text":"<ruby>地面<rt>じめん</rt></ruby>がゆれるほどの<ruby>強<rt>つよ</rt></ruby>い<ruby>一撃<rt>いちげき</rt></ruby>を<ruby>放<rt>はな</rt></ruby>つ<ruby>大<rt>おお</rt></ruby>きなハンマー。<ruby>敵<rt>てき</rt></ruby>のかたい<ruby>体<rt>からだ</rt></ruby>も<ruby>打<rt>う</rt></ruby>ちこわせるぞ！<ruby>力<rt>ちから</rt></ruby>を<ruby>調整<rt>ちょうせい</rt></ruby>して<ruby>材料<rt>ざいりょう</rt></ruby>や<ruby>地面<rt>じめん</rt></ruby>を<ruby>整<rt>ととの</rt></ruby>えることもできる。","label":"スペシャル装備","titleHtml":"セメント・ハンマー"},"8:medal":{"title":"マスターメダル","text":"<ruby>物<rt>もの</rt></ruby>を<ruby>作<rt>つく</rt></ruby>る<ruby>喜<rt>よろこ</rt></ruby>びと、<ruby>最後<rt>さいご</rt></ruby>まで<ruby>続<rt>つづ</rt></ruby>ける<ruby>心<rt>こころ</rt></ruby>を<ruby>表<rt>あらわ</rt></ruby>すメダル。<ruby>小<rt>ちい</rt></ruby>さな<ruby>材料<rt>ざいりょう</rt></ruby>を<ruby>積<rt>つ</rt></ruby>み<ruby>重<rt>かさ</rt></ruby>ね、<ruby>大<rt>おお</rt></ruby>きな<ruby>物<rt>もの</rt></ruby>を<ruby>完成<rt>かんせい</rt></ruby>させた<ruby>君<rt>きみ</rt></ruby>の<ruby>努力<rt>どりょく</rt></ruby>をたたえて<ruby>光<rt>ひか</rt></ruby>るぞ！","titleHtml":"マスターメダル"},"8:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"8:buddy":{"title":"マルボン","text":"アルマジロのバディ、マルボン。かたいせなかで<ruby>体<rt>からだ</rt></ruby>を<ruby>守<rt>まも</rt></ruby>り、せまい<ruby>場所<rt>ばしょ</rt></ruby>を<ruby>探検<rt>たんけん</rt></ruby>するのが<ruby>大好<rt>だいす</rt></ruby>きだ。<ruby>工事<rt>こうじ</rt></ruby>を<ruby>見学<rt>けんがく</rt></ruby>するのも<ruby>好<rt>す</rt></ruby>きだぞ！","label":"バディ","titleHtml":"マルボン"},"8:beast":{"title":"ビーストモード","text":"マルボンと<ruby>合体<rt>がったい</rt></ruby>し、かたい<ruby>装甲<rt>そうこう</rt></ruby>を<ruby>手<rt>て</rt></ruby>に<ruby>入<rt>い</rt></ruby>れた<ruby>姿<rt>すがた</rt></ruby>。<ruby>背中<rt>せなか</rt></ruby>を<ruby>丸<rt>まる</rt></ruby>めて<ruby>身<rt>み</rt></ruby>を<ruby>守<rt>まも</rt></ruby>り、<ruby>工事<rt>こうじ</rt></ruby>へ<ruby>材料<rt>ざいりょう</rt></ruby>を<ruby>運<rt>はこ</rt></ruby>んで<ruby>復旧<rt>ふっきゅう</rt></ruby>を<ruby>助<rt>たす</rt></ruby>けるぞ！","titleHtml":"ビーストモード"},"7:robot":{"title":"ロボット","text":"<ruby>細<rt>こま</rt></ruby>かな<ruby>作業<rt>さぎょう</rt></ruby>に<ruby>集中<rt>しゅうちゅう</rt></ruby>できるロボット。<ruby>荷物<rt>にもつ</rt></ruby>や<ruby>仲間<rt>なかま</rt></ruby>の<ruby>動<rt>うご</rt></ruby>きをよく<ruby>見<rt>み</rt></ruby>て、みんなと<ruby>協力<rt>きょうりょく</rt></ruby>して<ruby>安全<rt>あんぜん</rt></ruby>に<ruby>仕事<rt>しごと</rt></ruby>をするぞ！","titleHtml":"ロボット"},"7:super-robot":{"title":"スーパーロボット","text":"<ruby>遠<rt>とお</rt></ruby>くや<ruby>高<rt>たか</rt></ruby>い<ruby>場所<rt>ばしょ</rt></ruby>へ<ruby>正確<rt>せいかく</rt></ruby>に<ruby>力<rt>ちから</rt></ruby>を<ruby>伝<rt>つた</rt></ruby>えることができる。<ruby>大<rt>おお</rt></ruby>きな<ruby>建物<rt>たてもの</rt></ruby>の<ruby>部品<rt>ぶひん</rt></ruby>を<ruby>運<rt>はこ</rt></ruby>び、<ruby>手<rt>て</rt></ruby>がとどかない<ruby>場所<rt>ばしょ</rt></ruby>にいる<ruby>仲間<rt>なかま</rt></ruby>の<ruby>救出<rt>きゅうしゅつ</rt></ruby>もするぞ！","titleHtml":"スーパーロボット"},"7:equipment":{"title":"パワークレーン・アーム","text":"<ruby>長<rt>なが</rt></ruby>くのびるアームで<ruby>遠<rt>とお</rt></ruby>くの<ruby>敵<rt>てき</rt></ruby>をつかまえ、<ruby>力強<rt>ちからづよ</rt></ruby>く<ruby>投<rt>な</rt></ruby>げ<ruby>飛<rt>と</rt></ruby>ばす<ruby>装備<rt>そうび</rt></ruby>。<ruby>細<rt>こま</rt></ruby>かな<ruby>力<rt>ちから</rt></ruby>の<ruby>調整<rt>ちょうせい</rt></ruby>もでき、<ruby>高<rt>たか</rt></ruby>い<ruby>場所<rt>ばしょ</rt></ruby>にいる<ruby>仲間<rt>なかま</rt></ruby>の<ruby>救出<rt>きゅうしゅつ</rt></ruby>にも<ruby>役立<rt>やくだ</rt></ruby>つぞ！","label":"スペシャル装備","titleHtml":"パワークレーン・アーム"},"7:medal":{"title":"マスターメダル","text":"<ruby>正確<rt>せいかく</rt></ruby>な<ruby>仕事<rt>しごと</rt></ruby>と<ruby>協力<rt>きょうりょく</rt></ruby>する<ruby>心<rt>こころ</rt></ruby>を<ruby>表<rt>あらわ</rt></ruby>すメダル。<ruby>大<rt>おお</rt></ruby>きな<ruby>仕事<rt>しごと</rt></ruby>にも<ruby>落<rt>お</rt></ruby>ち<ruby>着<rt>つ</rt></ruby>いて<ruby>取<rt>と</rt></ruby>り<ruby>組<rt>く</rt></ruby>み、<ruby>仲間<rt>なかま</rt></ruby>と<ruby>力<rt>ちから</rt></ruby>を<ruby>合<rt>あ</rt></ruby>わせて<ruby>完成<rt>かんせい</rt></ruby>させた<ruby>君<rt>きみ</rt></ruby>の<ruby>技術<rt>ぎじゅつ</rt></ruby>をたたえるぞ！","titleHtml":"マスターメダル"},"7:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"7:buddy":{"title":"キッキー","text":"キリンのバディ、キッキー。<ruby>長<rt>なが</rt></ruby>い<ruby>首<rt>くび</rt></ruby>で<ruby>遠<rt>とお</rt></ruby>くの<ruby>様子<rt>ようす</rt></ruby>を<ruby>見<rt>み</rt></ruby>わたすのが<ruby>上手<rt>じょうず</rt></ruby>だ。クレーン<ruby>車<rt>くるま</rt></ruby>が<ruby>高<rt>たか</rt></ruby>い<ruby>場所<rt>ばしょ</rt></ruby>で<ruby>作業<rt>さぎょう</rt></ruby>する<ruby>時<rt>とき</rt></ruby>に<ruby>見守<rt>みまも</rt></ruby>るぞ！","label":"バディ","titleHtml":"キッキー"},"7:beast":{"title":"ビーストモード","text":"キッキーと<ruby>合体<rt>がったい</rt></ruby>し、<ruby>高<rt>たか</rt></ruby>い<ruby>場所<rt>ばしょ</rt></ruby>での<ruby>作業<rt>さぎょう</rt></ruby>が<ruby>上手<rt>じょうず</rt></ruby>になった<ruby>姿<rt>すがた</rt></ruby>。<ruby>長<rt>なが</rt></ruby>い<ruby>首<rt>くび</rt></ruby>で<ruby>遠<rt>とお</rt></ruby>くを<ruby>確認<rt>かくにん</rt></ruby>し、しっぽのクレーンで<ruby>物<rt>もの</rt></ruby>を<ruby>運<rt>はこ</rt></ruby>んで<ruby>仲間<rt>なかま</rt></ruby>を<ruby>助<rt>たす</rt></ruby>けるぞ！","titleHtml":"ビーストモード"},"9:robot":{"title":"ロボット","text":"<ruby>力持<rt>ちからも</rt></ruby>ちで、むずかしい<ruby>仕事<rt>しごと</rt></ruby>にもねばり<ruby>強<rt>つよ</rt></ruby>く<ruby>取<rt>と</rt></ruby>り<ruby>組<rt>く</rt></ruby>むロボット。<ruby>大<rt>おお</rt></ruby>きな<ruby>石<rt>いし</rt></ruby>や<ruby>土<rt>つち</rt></ruby>を<ruby>動<rt>うご</rt></ruby>かし、<ruby>仲間<rt>なかま</rt></ruby>が<ruby>通<rt>とお</rt></ruby>れる<ruby>道<rt>みち</rt></ruby>を<ruby>作<rt>つく</rt></ruby>るのが<ruby>得意<rt>とくい</rt></ruby>だ！","titleHtml":"ロボット"},"9:super-robot":{"title":"スーパーロボット","text":"たくさんの<ruby>土<rt>つち</rt></ruby>やすなを<ruby>動<rt>うご</rt></ruby>かせる<ruby>強<rt>つよ</rt></ruby>い<ruby>力<rt>ちから</rt></ruby>を<ruby>持<rt>も</rt></ruby>つ。<ruby>道<rt>みち</rt></ruby>をふさぐ<ruby>障害物<rt>しょうがいぶつ</rt></ruby>を<ruby>取<rt>と</rt></ruby>りのぞき、<ruby>災害<rt>さいがい</rt></ruby>で<ruby>道<rt>みち</rt></ruby>がなくなった<ruby>場所<rt>ばしょ</rt></ruby>にも<ruby>進<rt>すす</rt></ruby>めるぞ！","titleHtml":"スーパーロボット"},"9:equipment":{"title":"ドーザー・ブレード","text":"<ruby>二枚<rt>にまい</rt></ruby>のブレードで<ruby>敵<rt>てき</rt></ruby>の<ruby>攻撃<rt>こうげき</rt></ruby>を<ruby>受<rt>う</rt></ruby>け<ruby>流<rt>なが</rt></ruby>し、<ruby>強<rt>つよ</rt></ruby>い<ruby>力<rt>ちから</rt></ruby>でおし<ruby>飛<rt>と</rt></ruby>ばす<ruby>装備<rt>そうび</rt></ruby>。たくさんの<ruby>土砂<rt>どしゃ</rt></ruby>やじゃまな<ruby>物<rt>もの</rt></ruby>を<ruby>取<rt>と</rt></ruby>りのぞき、<ruby>道<rt>みち</rt></ruby>を<ruby>作<rt>つく</rt></ruby>れるぞ！","label":"スペシャル装備","titleHtml":"ドーザー・ブレード"},"9:medal":{"title":"マスターメダル","text":"<ruby>新<rt>あたら</rt></ruby>しい<ruby>道<rt>みち</rt></ruby>を<ruby>切<rt>き</rt></ruby>り<ruby>開<rt>ひら</rt></ruby>く<ruby>勇気<rt>ゆうき</rt></ruby>を<ruby>表<rt>あらわ</rt></ruby>すメダル。どんな<ruby>困難<rt>こんなん</rt></ruby>にもくじけず、<ruby>仲間<rt>なかま</rt></ruby>のために<ruby>道<rt>みち</rt></ruby>を<ruby>作<rt>つく</rt></ruby>り<ruby>続<rt>つづ</rt></ruby>けた<ruby>君<rt>きみ</rt></ruby>のねばり<ruby>強<rt>つよ</rt></ruby>さをたたえるぞ！","titleHtml":"マスターメダル"},"9:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"9:buddy":{"title":"カブト","text":"カブトムシのバディ、カブト。<ruby>大<rt>おお</rt></ruby>きな<ruby>角<rt>つの</rt></ruby>で<ruby>物<rt>もの</rt></ruby>を<ruby>持<rt>も</rt></ruby>ち<ruby>上<rt>あ</rt></ruby>げるのが<ruby>得意<rt>とくい</rt></ruby>だ。<ruby>小<rt>ちい</rt></ruby>さな<ruby>体<rt>からだ</rt></ruby>でも<ruby>力持<rt>ちからも</rt></ruby>ちで、ブルドーザーと<ruby>力比<rt>ちからくら</rt></ruby>べをするのが<ruby>大好<rt>だいす</rt></ruby>き！","label":"バディ","titleHtml":"カブト"},"9:beast":{"title":"ビーストモード","text":"カブトと<ruby>合体<rt>がったい</rt></ruby>し、<ruby>大<rt>おお</rt></ruby>きな<ruby>角<rt>つの</rt></ruby>と<ruby>六本<rt>ろっぽん</rt></ruby>の<ruby>力強<rt>ちからづよ</rt></ruby>い<ruby>足<rt>あし</rt></ruby>を<ruby>手<rt>て</rt></ruby>に<ruby>入<rt>い</rt></ruby>れた<ruby>姿<rt>すがた</rt></ruby>。<ruby>固<rt>かた</rt></ruby>い<ruby>障害物<rt>しょうがいぶつ</rt></ruby>を<ruby>持<rt>も</rt></ruby>ち<ruby>上<rt>あ</rt></ruby>げ、<ruby>背中<rt>せなか</rt></ruby>の<ruby>大<rt>おお</rt></ruby>きな<ruby>板<rt>いた</rt></ruby>で<ruby>険<rt>けわ</rt></ruby>しい<ruby>土地<rt>とち</rt></ruby>に<ruby>新<rt>あたら</rt></ruby>しい<ruby>道<rt>みち</rt></ruby>を<ruby>作<rt>つく</rt></ruby>るぞ！","titleHtml":"ビーストモード"},"10:robot":{"title":"ロボット","text":"ゆっくりでもていねいに<ruby>仕事<rt>しごと</rt></ruby>を<ruby>進<rt>すす</rt></ruby>めるロボット。でこぼこの<ruby>場所<rt>ばしょ</rt></ruby>を<ruby>見<rt>み</rt></ruby>つけると、<ruby>仲間<rt>なかま</rt></ruby>が<ruby>歩<rt>ある</rt></ruby>きやすいように<ruby>地面<rt>じめん</rt></ruby>を<ruby>平<rt>たい</rt></ruby>らにするぞ！","titleHtml":"ロボット"},"10:super-robot":{"title":"スーパーロボット","text":"<ruby>地面<rt>じめん</rt></ruby>の<ruby>固<rt>かた</rt></ruby>さを<ruby>感<rt>かん</rt></ruby>じ<ruby>取<rt>と</rt></ruby>り、<ruby>力<rt>ちから</rt></ruby>を<ruby>調整<rt>ちょうせい</rt></ruby>して<ruby>広<rt>ひろ</rt></ruby>い<ruby>土地<rt>とち</rt></ruby>を<ruby>固<rt>かた</rt></ruby>める。<ruby>重<rt>おも</rt></ruby>い<ruby>仲間<rt>なかま</rt></ruby>が<ruby>通<rt>とお</rt></ruby>ってもしずみにくい、しっかりした<ruby>道路<rt>どうろ</rt></ruby>を<ruby>作<rt>つく</rt></ruby>るぞ！","titleHtml":"スーパーロボット"},"10:equipment":{"title":"ローリング・ブレイカー","text":"<ruby>高速回転<rt>こうそくかいてん</rt></ruby>する<ruby>大<rt>おお</rt></ruby>きなローラーで<ruby>敵<rt>てき</rt></ruby>のかたい<ruby>体<rt>からだ</rt></ruby>を<ruby>打<rt>う</rt></ruby>ちこわす<ruby>装備<rt>そうび</rt></ruby>。<ruby>回転<rt>かいてん</rt></ruby>の<ruby>勢<rt>いきお</rt></ruby>いを<ruby>調整<rt>ちょうせい</rt></ruby>すれば、でこぼこの<ruby>地面<rt>じめん</rt></ruby>を<ruby>平<rt>たい</rt></ruby>らに<ruby>整<rt>ととの</rt></ruby>えられるぞ！","label":"スペシャル装備","titleHtml":"ローリング・ブレイカー"},"10:medal":{"title":"マスターメダル","text":"ていねいな<ruby>仕事<rt>しごと</rt></ruby>と<ruby>確<rt>たし</rt></ruby>かな<ruby>土台<rt>どだい</rt></ruby>を<ruby>表<rt>あらわ</rt></ruby>すメダル。<ruby>目立<rt>めだ</rt></ruby>たない<ruby>場所<rt>ばしょ</rt></ruby>でも<ruby>手<rt>て</rt></ruby>をぬかず、みんなの<ruby>安全<rt>あんぜん</rt></ruby>を<ruby>支<rt>ささ</rt></ruby>えてきた<ruby>君<rt>きみ</rt></ruby>の<ruby>努力<rt>どりょく</rt></ruby>をたたえて<ruby>光<rt>ひか</rt></ruby>るぞ！","titleHtml":"マスターメダル"},"10:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"10:buddy":{"title":"ジャンボ","text":"ゾウのバディ、ジャンボ。<ruby>長<rt>なが</rt></ruby>い<ruby>鼻<rt>はな</rt></ruby>で<ruby>物<rt>もの</rt></ruby>をつかむのが<ruby>得意<rt>とくい</rt></ruby>で、<ruby>落<rt>お</rt></ruby>ち<ruby>着<rt>つ</rt></ruby>いた<ruby>性格<rt>せいかく</rt></ruby>だ。まちの<ruby>道<rt>みち</rt></ruby>をきれいにするのが<ruby>好<rt>す</rt></ruby>きだぞ！","label":"バディ","titleHtml":"ジャンボ"},"10:beast":{"title":"ビーストモード","text":"ジャンボと<ruby>合体<rt>がったい</rt></ruby>した<ruby>大<rt>おお</rt></ruby>きく<ruby>力強<rt>ちからづよ</rt></ruby>い<ruby>姿<rt>すがた</rt></ruby>。<ruby>長<rt>なが</rt></ruby>い<ruby>鼻<rt>はな</rt></ruby>で<ruby>作業<rt>さぎょう</rt></ruby>のじゃまになる<ruby>物<rt>もの</rt></ruby>を<ruby>移動<rt>いどう</rt></ruby>させ、<ruby>前足<rt>まえあし</rt></ruby>の<ruby>大<rt>おお</rt></ruby>きなローラーで<ruby>地面<rt>じめん</rt></ruby>を<ruby>固<rt>かた</rt></ruby>めるぞ！","titleHtml":"ビーストモード"},"15:robot":{"title":"ロボット","text":"<ruby>負<rt>ま</rt></ruby>けずぎらいで、<ruby>新<rt>あたら</rt></ruby>しい<ruby>記録<rt>きろく</rt></ruby>にいどむのが<ruby>大好<rt>だいす</rt></ruby>きなロボット。<ruby>失敗<rt>しっぱい</rt></ruby>しても<ruby>練習<rt>れんしゅう</rt></ruby>を<ruby>続<rt>つづ</rt></ruby>け、<ruby>速<rt>はや</rt></ruby>さも<ruby>動<rt>うご</rt></ruby>きも<ruby>上手<rt>じょうず</rt></ruby>になっていくぞ！","titleHtml":"ロボット"},"15:super-robot":{"title":"スーパーロボット","text":"ものすごい<ruby>加速力<rt>かそくりょく</rt></ruby>とすばやい<ruby>反応<rt>はんのう</rt></ruby>が<ruby>得意<rt>とくい</rt></ruby>だ。<ruby>動<rt>うご</rt></ruby>きの<ruby>速<rt>はや</rt></ruby>い<ruby>相手<rt>あいて</rt></ruby>にもすぐに<ruby>対応<rt>たいおう</rt></ruby>し、<ruby>急<rt>いそ</rt></ruby>いでいる<ruby>仲間<rt>なかま</rt></ruby>のもとへかけつけるぞ！","titleHtml":"スーパーロボット"},"15:equipment":{"title":"ターボ・ツインソード","text":"<ruby>二本<rt>にほん</rt></ruby>のソードを<ruby>高速<rt>こうそく</rt></ruby>でふり、いなずまのような<ruby>光<rt>ひかり</rt></ruby>の<ruby>力<rt>ちから</rt></ruby>を<ruby>放<rt>はな</rt></ruby>つ<ruby>装備<rt>そうび</rt></ruby>。<ruby>連続攻撃<rt>れんぞくこうげき</rt></ruby>が<ruby>得意<rt>とくい</rt></ruby>で、<ruby>飛<rt>と</rt></ruby>んでくるエネルギーの<ruby>玉<rt>たま</rt></ruby>もはじき<ruby>返<rt>かえ</rt></ruby>すぞ！","label":"スペシャル装備","titleHtml":"ターボ・ツインソード"},"15:medal":{"title":"マスターメダル","text":"<ruby>挑戦<rt>ちょうせん</rt></ruby>する<ruby>心<rt>こころ</rt></ruby>と、もっと<ruby>上手<rt>じょうず</rt></ruby>になりたい<ruby>気持<rt>きも</rt></ruby>ちを<ruby>表<rt>あらわ</rt></ruby>すメダル。<ruby>勝<rt>か</rt></ruby>つだけでなく、<ruby>自分<rt>じぶん</rt></ruby>の<ruby>限界<rt>げんかい</rt></ruby>をこえるために<ruby>努力<rt>どりょく</rt></ruby>した<ruby>君<rt>きみ</rt></ruby>の<ruby>心<rt>こころ</rt></ruby>にこたえるぞ！","titleHtml":"マスターメダル"},"15:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"15:buddy":{"title":"ライトニング","text":"チーターのバディ、ライトニング。<ruby>走<rt>はし</rt></ruby>り<ruby>出<rt>だ</rt></ruby>した<ruby>時<rt>とき</rt></ruby>の<ruby>加速力<rt>かそくりょく</rt></ruby>が<ruby>自<rt>じ</rt></ruby>まんだ。<ruby>短<rt>みじか</rt></ruby>いきょりのかけっこが<ruby>大好<rt>だいす</rt></ruby>きで、フォーミュラカーと<ruby>競走<rt>きょうそう</rt></ruby>するぞ！","label":"バディ","titleHtml":"ライトニング"},"15:beast":{"title":"ビーストモード","text":"ライトニングと<ruby>合体<rt>がったい</rt></ruby>し、チーターのしなやかな<ruby>体<rt>からだ</rt></ruby>とすごい<ruby>加速力<rt>かそくりょく</rt></ruby>を<ruby>手<rt>て</rt></ruby>に<ruby>入<rt>い</rt></ruby>れた<ruby>姿<rt>すがた</rt></ruby>。<ruby>急<rt>きゅう</rt></ruby>に<ruby>方向<rt>ほうこう</rt></ruby>を<ruby>変<rt>か</rt></ruby>えながら、<ruby>全速力<rt>ぜんそくりょく</rt></ruby>で<ruby>走<rt>はし</rt></ruby>り<ruby>続<rt>つづ</rt></ruby>けるぞ！","titleHtml":"ビーストモード"},"16:robot":{"title":"ロボット","text":"<ruby>身軽<rt>みがる</rt></ruby>で<ruby>集中力<rt>しゅうちゅうりょく</rt></ruby>のあるロボット。せまい<ruby>場所<rt>ばしょ</rt></ruby>をすばやく<ruby>通<rt>とお</rt></ruby>り、<ruby>仲間<rt>なかま</rt></ruby>と<ruby>練習<rt>れんしゅう</rt></ruby>を<ruby>重<rt>かさ</rt></ruby>ねて<ruby>新<rt>あたら</rt></ruby>しい<ruby>技<rt>わざ</rt></ruby>を<ruby>身<rt>み</rt></ruby>につけるぞ！","titleHtml":"ロボット"},"16:super-robot":{"title":"スーパーロボット","text":"すぐれたバランス<ruby>感覚<rt>かんかく</rt></ruby>で、<ruby>速<rt>はや</rt></ruby>く<ruby>動<rt>うご</rt></ruby>いても<ruby>正確<rt>せいかく</rt></ruby>に<ruby>行動<rt>こうどう</rt></ruby>できる。じゃまな<ruby>物<rt>もの</rt></ruby>が<ruby>多<rt>おお</rt></ruby>い<ruby>場所<rt>ばしょ</rt></ruby>もすばやく<ruby>進<rt>すす</rt></ruby>み、<ruby>仲間<rt>なかま</rt></ruby>の<ruby>救助<rt>きゅうじょ</rt></ruby>に<ruby>向<rt>む</rt></ruby>かうぞ！","titleHtml":"スーパーロボット"},"16:equipment":{"title":"スピード・スピア","text":"<ruby>両<rt>りょう</rt></ruby>はしにエネルギーを<ruby>集中<rt>しゅうちゅう</rt></ruby>させ、すばやくつくことができるやり。<ruby>高速回転<rt>こうそくかいてん</rt></ruby>させれば、<ruby>敵<rt>てき</rt></ruby>の<ruby>攻撃<rt>こうげき</rt></ruby>から<ruby>仲間<rt>なかま</rt></ruby>を<ruby>守<rt>まも</rt></ruby>れるぞ！","label":"スペシャル装備","titleHtml":"スピード・スピア"},"16:medal":{"title":"マスターメダル","text":"<ruby>集中力<rt>しゅうちゅうりょく</rt></ruby>と<ruby>技<rt>わざ</rt></ruby>を<ruby>大切<rt>たいせつ</rt></ruby>にする<ruby>心<rt>こころ</rt></ruby>を<ruby>表<rt>あらわ</rt></ruby>すメダル。<ruby>速<rt>はや</rt></ruby>さだけにたよらず、<ruby>一<rt>ひと</rt></ruby>つ<ruby>一<rt>ひと</rt></ruby>つの<ruby>動<rt>うご</rt></ruby>きを<ruby>練習<rt>れんしゅう</rt></ruby>し、<ruby>挑戦<rt>ちょうせん</rt></ruby>を<ruby>続<rt>つづ</rt></ruby>けた<ruby>君<rt>きみ</rt></ruby>の<ruby>努力<rt>どりょく</rt></ruby>をたたえるぞ！","titleHtml":"マスターメダル"},"16:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"16:buddy":{"title":"ファルク","text":"ハヤブサのバディ、ファルク。<ruby>空<rt>そら</rt></ruby>から<ruby>急降下<rt>きゅうこうか</rt></ruby>する<ruby>速<rt>はや</rt></ruby>さが<ruby>自<rt>じ</rt></ruby>まんだ。<ruby>動<rt>うご</rt></ruby>く<ruby>物<rt>もの</rt></ruby>を<ruby>見<rt>み</rt></ruby>つけるのが<ruby>上手<rt>じょうず</rt></ruby>で、レーシングバイクと<ruby>競走<rt>きょうそう</rt></ruby>するぞ！","label":"バディ","titleHtml":"ファルク"},"16:beast":{"title":"ビーストモード","text":"ファルクと<ruby>合体<rt>がったい</rt></ruby>し、<ruby>空中<rt>くうちゅう</rt></ruby>で<ruby>急加速<rt>きゅうかそく</rt></ruby>できる<ruby>姿<rt>すがた</rt></ruby>。<ruby>高<rt>たか</rt></ruby>い<ruby>空<rt>そら</rt></ruby>から<ruby>目的地<rt>もくてきち</rt></ruby>を<ruby>見<rt>み</rt></ruby>つけ、すばやく<ruby>方向<rt>ほうこう</rt></ruby>を<ruby>変<rt>か</rt></ruby>えながら<ruby>風<rt>かぜ</rt></ruby>を<ruby>切<rt>き</rt></ruby>って<ruby>仲間<rt>なかま</rt></ruby>のもとへ<ruby>飛<rt>と</rt></ruby>ぶぞ！","titleHtml":"ビーストモード"},"17:robot":{"title":"ロボット","text":"<ruby>寒<rt>さむ</rt></ruby>さに<ruby>強<rt>つよ</rt></ruby>く、<ruby>雪<rt>ゆき</rt></ruby>の<ruby>世界<rt>せかい</rt></ruby>が<ruby>大好<rt>だいす</rt></ruby>きなロボット。<ruby>雪<rt>ゆき</rt></ruby>が<ruby>強<rt>つよ</rt></ruby>くふる<ruby>日<rt>ひ</rt></ruby>も<ruby>仲間<rt>なかま</rt></ruby>を<ruby>気<rt>き</rt></ruby>にかけ、うもれた<ruby>物<rt>もの</rt></ruby>をさがして<ruby>安全<rt>あんぜん</rt></ruby>な<ruby>道<rt>みち</rt></ruby>を<ruby>教<rt>おし</rt></ruby>えるぞ！","titleHtml":"ロボット"},"17:super-robot":{"title":"スーパーロボット","text":"とても<ruby>寒<rt>さむ</rt></ruby>い<ruby>場所<rt>ばしょ</rt></ruby>でも<ruby>力<rt>ちから</rt></ruby>を<ruby>発揮<rt>はっき</rt></ruby>するロボット。<ruby>深<rt>ふか</rt></ruby>い<ruby>雪<rt>ゆき</rt></ruby>を<ruby>進<rt>すす</rt></ruby>み、<ruby>動<rt>うご</rt></ruby>けなくなった<ruby>仲間<rt>なかま</rt></ruby>を<ruby>見<rt>み</rt></ruby>つけて<ruby>安全<rt>あんぜん</rt></ruby>な<ruby>場所<rt>ばしょ</rt></ruby>へ<ruby>運<rt>はこ</rt></ruby>ぶぞ！","titleHtml":"スーパーロボット"},"17:equipment":{"title":"フロスト・スラスター","text":"<ruby>二<rt>ふた</rt></ruby>つの<ruby>装備<rt>そうび</rt></ruby>から<ruby>冷気<rt>れいき</rt></ruby>をふき<ruby>出<rt>だ</rt></ruby>し、<ruby>敵<rt>てき</rt></ruby>の<ruby>体<rt>からだ</rt></ruby>をこおらせて<ruby>動<rt>うご</rt></ruby>けなくするぞ！<ruby>冷気<rt>れいき</rt></ruby>を<ruby>放<rt>はな</rt></ruby>つ<ruby>力<rt>ちから</rt></ruby>で、<ruby>雪<rt>ゆき</rt></ruby>や<ruby>氷<rt>こおり</rt></ruby>の<ruby>上<rt>うえ</rt></ruby>を<ruby>高速<rt>こうそく</rt></ruby>で<ruby>走<rt>はし</rt></ruby>ることもできる。","label":"スペシャル装備","titleHtml":"フロスト・スラスター"},"17:medal":{"title":"マスターメダル","text":"<ruby>寒<rt>さむ</rt></ruby>さに<ruby>負<rt>ま</rt></ruby>けない<ruby>心<rt>こころ</rt></ruby>と<ruby>助<rt>たす</rt></ruby>け<ruby>合<rt>あ</rt></ruby>う<ruby>気持<rt>きも</rt></ruby>ちを<ruby>表<rt>あらわ</rt></ruby>すメダル。どんなに<ruby>厳<rt>きび</rt></ruby>しい<ruby>時<rt>とき</rt></ruby>も<ruby>希望<rt>きぼう</rt></ruby>を<ruby>失<rt>うしな</rt></ruby>わず、<ruby>仲間<rt>なかま</rt></ruby>を<ruby>守<rt>まも</rt></ruby>り<ruby>続<rt>つづ</rt></ruby>けた<ruby>君<rt>きみ</rt></ruby>の<ruby>勇気<rt>ゆうき</rt></ruby>にこたえて<ruby>光<rt>ひか</rt></ruby>るぞ！","titleHtml":"マスターメダル"},"17:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"17:buddy":{"title":"ブラン","text":"ホッキョクグマのバディ、ブラン。<ruby>寒<rt>さむ</rt></ruby>さに<ruby>強<rt>つよ</rt></ruby>く、<ruby>雪<rt>ゆき</rt></ruby>の<ruby>中<rt>なか</rt></ruby>で<ruby>遊<rt>あそ</rt></ruby>ぶのが<ruby>大好<rt>だいす</rt></ruby>きだ。<ruby>鼻<rt>はな</rt></ruby>がよく、<ruby>雪<rt>ゆき</rt></ruby>にかくれた<ruby>物<rt>もの</rt></ruby>を<ruby>発見<rt>はっけん</rt></ruby>して<ruby>知<rt>し</rt></ruby>らせるぞ！","label":"バディ","titleHtml":"ブラン"},"17:beast":{"title":"ビーストモード","text":"ブランと<ruby>合体<rt>がったい</rt></ruby>し、<ruby>雪<rt>ゆき</rt></ruby>の<ruby>中<rt>なか</rt></ruby>での<ruby>救助<rt>きゅうじょ</rt></ruby>が<ruby>得意<rt>とくい</rt></ruby>になった<ruby>姿<rt>すがた</rt></ruby>。<ruby>広<rt>ひろ</rt></ruby>い<ruby>足<rt>あし</rt></ruby>とベルトのような<ruby>足回<rt>あしまわ</rt></ruby>りで<ruby>深<rt>ふか</rt></ruby>い<ruby>雪<rt>ゆき</rt></ruby>を<ruby>進<rt>すす</rt></ruby>み、すぐれた<ruby>鼻<rt>はな</rt></ruby>で<ruby>仲間<rt>なかま</rt></ruby>を<ruby>探<rt>さが</rt></ruby>し<ruby>出<rt>だ</rt></ruby>すぞ！","titleHtml":"ビーストモード"},"18:robot":{"title":"ロボット","text":"<ruby>高<rt>たか</rt></ruby>い<ruby>場所<rt>ばしょ</rt></ruby>から<ruby>仲間<rt>なかま</rt></ruby>を<ruby>見守<rt>みまも</rt></ruby>るロボット。<ruby>観察力<rt>かんさつりょく</rt></ruby>があり、<ruby>危険<rt>きけん</rt></ruby>に<ruby>気<rt>き</rt></ruby>づくとすぐに<ruby>知<rt>し</rt></ruby>らせるぞ。<ruby>空中<rt>くうちゅう</rt></ruby>で<ruby>細<rt>こま</rt></ruby>かく<ruby>動<rt>うご</rt></ruby>くのも<ruby>上手<rt>じょうず</rt></ruby>だ！","titleHtml":"ロボット"},"18:super-robot":{"title":"スーパーロボット","text":"<ruby>空中<rt>くうちゅう</rt></ruby>で<ruby>安定<rt>あんてい</rt></ruby>した<ruby>動<rt>うご</rt></ruby>きをしながら<ruby>広<rt>ひろ</rt></ruby>い<ruby>場所<rt>ばしょ</rt></ruby>を<ruby>調査<rt>ちょうさ</rt></ruby>できる。<ruby>地上<rt>ちじょう</rt></ruby>から<ruby>近<rt>ちか</rt></ruby>づけない<ruby>場所<rt>ばしょ</rt></ruby>でも<ruby>仲間<rt>なかま</rt></ruby>を<ruby>見<rt>み</rt></ruby>つけ、<ruby>助<rt>たす</rt></ruby>けに<ruby>向<rt>む</rt></ruby>かうぞ！","titleHtml":"スーパーロボット"},"18:equipment":{"title":"スカイ・シューター","text":"<ruby>二<rt>ふた</rt></ruby>つの<ruby>発射口<rt>はっしゃこう</rt></ruby>からビームを<ruby>連続<rt>れんぞく</rt></ruby>で<ruby>放<rt>はな</rt></ruby>ち、<ruby>空<rt>そら</rt></ruby>の<ruby>敵<rt>てき</rt></ruby>をむかえうつ<ruby>装備<rt>そうび</rt></ruby>。<ruby>暗<rt>くら</rt></ruby>い<ruby>所<rt>ところ</rt></ruby>を<ruby>照<rt>て</rt></ruby>らし、<ruby>仲間<rt>なかま</rt></ruby>に<ruby>合図<rt>あいず</rt></ruby>も<ruby>送<rt>おく</rt></ruby>れるぞ！","label":"スペシャル装備","titleHtml":"スカイ・シューター"},"18:medal":{"title":"マスターメダル","text":"<ruby>観察<rt>かんさつ</rt></ruby>する<ruby>力<rt>ちから</rt></ruby>と<ruby>冷静<rt>れいせい</rt></ruby>に<ruby>考<rt>かんが</rt></ruby>える<ruby>心<rt>こころ</rt></ruby>を<ruby>表<rt>あらわ</rt></ruby>すメダル。<ruby>周<rt>まわ</rt></ruby>りをよく<ruby>見<rt>み</rt></ruby>て<ruby>危険<rt>きけん</rt></ruby>に<ruby>気<rt>き</rt></ruby>づき、<ruby>仲間<rt>なかま</rt></ruby>を<ruby>守<rt>まも</rt></ruby>るために<ruby>行動<rt>こうどう</rt></ruby>した<ruby>君<rt>きみ</rt></ruby>の<ruby>力<rt>ちから</rt></ruby>をたたえて<ruby>光<rt>ひか</rt></ruby>るぞ！","titleHtml":"マスターメダル"},"18:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"18:buddy":{"title":"アクセル","text":"トンボのバディ、アクセル。<ruby>空中<rt>くうちゅう</rt></ruby>で<ruby>急<rt>きゅう</rt></ruby>に<ruby>止<rt>と</rt></ruby>まったり<ruby>方向<rt>ほうこう</rt></ruby>を<ruby>変<rt>か</rt></ruby>えたりするのが<ruby>上手<rt>じょうず</rt></ruby>だ。ヘリコプターと<ruby>飛<rt>と</rt></ruby>びながら<ruby>仲間<rt>なかま</rt></ruby>を<ruby>見守<rt>みまも</rt></ruby>るぞ！","label":"バディ","titleHtml":"アクセル"},"18:beast":{"title":"ビーストモード","text":"アクセルと<ruby>合体<rt>がったい</rt></ruby>し、<ruby>四枚<rt>よんまい</rt></ruby>の<ruby>羽<rt>はね</rt></ruby>で<ruby>自由<rt>じゆう</rt></ruby>に<ruby>飛<rt>と</rt></ruby>ぶ<ruby>姿<rt>すがた</rt></ruby>。<ruby>空中<rt>くうちゅう</rt></ruby>で<ruby>急停止<rt>きゅうていし</rt></ruby>や<ruby>方向転換<rt>ほうこうてんかん</rt></ruby>ができ、せまい<ruby>所<rt>ところ</rt></ruby>でも<ruby>仲間<rt>なかま</rt></ruby>を<ruby>助<rt>たす</rt></ruby>けるぞ！","titleHtml":"ビーストモード"},"19:robot":{"title":"ロボット","text":"<ruby>広<rt>ひろ</rt></ruby>い<ruby>世界<rt>せかい</rt></ruby>にあこがれる<ruby>旅<rt>たび</rt></ruby><ruby>好<rt>ず</rt></ruby>きのロボット。<ruby>地図<rt>ちず</rt></ruby>を<ruby>見<rt>み</rt></ruby>て<ruby>新<rt>あたら</rt></ruby>しい<ruby>行<rt>い</rt></ruby>き<ruby>先<rt>さき</rt></ruby>を<ruby>考<rt>かんが</rt></ruby>え、<ruby>遠<rt>とお</rt></ruby>くの<ruby>仲間<rt>なかま</rt></ruby>に<ruby>会<rt>あ</rt></ruby>いに<ruby>行<rt>い</rt></ruby>くのを<ruby>楽<rt>たの</rt></ruby>しみにしているぞ！","titleHtml":"ロボット"},"19:super-robot":{"title":"スーパーロボット","text":"<ruby>強<rt>つよ</rt></ruby>い<ruby>飛行能力<rt>ひこうのうりょく</rt></ruby>で<ruby>長<rt>なが</rt></ruby>いきょりを<ruby>一気<rt>いっき</rt></ruby>に<ruby>移動<rt>いどう</rt></ruby>できる。<ruby>広<rt>ひろ</rt></ruby>い<ruby>空<rt>そら</rt></ruby>から<ruby>周<rt>まわ</rt></ruby>りを<ruby>見<rt>み</rt></ruby>わたし、<ruby>遠<rt>とお</rt></ruby>くで<ruby>仲間<rt>なかま</rt></ruby>がこまった<ruby>時<rt>とき</rt></ruby>も<ruby>助<rt>たす</rt></ruby>けに<ruby>向<rt>む</rt></ruby>かうぞ！","titleHtml":"スーパーロボット"},"19:equipment":{"title":"ジェット・ニンジャスター","text":"<ruby>高速回転<rt>こうそくかいてん</rt></ruby>しながら<ruby>空<rt>そら</rt></ruby>を<ruby>飛<rt>と</rt></ruby>び、<ruby>敵<rt>てき</rt></ruby>のかたい<ruby>体<rt>からだ</rt></ruby>を<ruby>切<rt>き</rt></ruby>りさく<ruby>手裏剣<rt>しゅりけん</rt></ruby>。<ruby>空中<rt>くうちゅう</rt></ruby>で<ruby>方向<rt>ほうこう</rt></ruby>を<ruby>変<rt>か</rt></ruby>え、<ruby>仲間<rt>なかま</rt></ruby>に<ruby>向<rt>む</rt></ruby>かう<ruby>敵<rt>てき</rt></ruby>の<ruby>力<rt>ちから</rt></ruby>をはじくこともできるぞ！","label":"スペシャル装備","titleHtml":"ジェット・ニンジャスター"},"19:medal":{"title":"マスターメダル","text":"<ruby>自由<rt>じゆう</rt></ruby>な<ruby>心<rt>こころ</rt></ruby>と<ruby>大<rt>おお</rt></ruby>きな<ruby>夢<rt>ゆめ</rt></ruby>を<ruby>表<rt>あらわ</rt></ruby>すメダル。<ruby>広<rt>ひろ</rt></ruby>い<ruby>世界<rt>せかい</rt></ruby>へ<ruby>勇気<rt>ゆうき</rt></ruby>を<ruby>出<rt>だ</rt></ruby>して<ruby>進<rt>すす</rt></ruby>み、<ruby>遠<rt>とお</rt></ruby>くの<ruby>仲間<rt>なかま</rt></ruby>とのつながりを<ruby>大切<rt>たいせつ</rt></ruby>にした<ruby>君<rt>きみ</rt></ruby>の<ruby>心<rt>こころ</rt></ruby>にこたえて<ruby>光<rt>ひか</rt></ruby>るぞ！","titleHtml":"マスターメダル"},"19:egg":{"title":"ふしぎなたまご","text":"<ruby>不思議<rt>ふしぎ</rt></ruby>な<ruby>力<rt>ちから</rt></ruby>をひめたたまご。エネルギーを<ruby>送<rt>おく</rt></ruby>ると、<ruby>中<rt>なか</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>命<rt>いのち</rt></ruby>の<ruby>音<rt>おと</rt></ruby>が<ruby>聞<rt>き</rt></ruby>こえてくる。どんななかまが<ruby>生<rt>う</rt></ruby>まれるかな？","titleHtml":"ふしぎなたまご"},"19:buddy":{"title":"スカイホーク","text":"ワシのバディ、スカイホーク。<ruby>高<rt>たか</rt></ruby>い<ruby>空<rt>そら</rt></ruby>から<ruby>小<rt>ちい</rt></ruby>さな<ruby>物<rt>もの</rt></ruby>を<ruby>見<rt>み</rt></ruby>つける<ruby>視力<rt>しりょく</rt></ruby>が<ruby>自<rt>じ</rt></ruby>まんだ。<ruby>雲<rt>くも</rt></ruby>の<ruby>上<rt>うえ</rt></ruby>を<ruby>飛<rt>と</rt></ruby>び、<ruby>新<rt>あたら</rt></ruby>しい<ruby>景色<rt>けしき</rt></ruby>をさがすのが<ruby>好<rt>す</rt></ruby>きだ！","label":"バディ","titleHtml":"スカイホーク"},"19:beast":{"title":"ビーストモード","text":"スカイホークと<ruby>合体<rt>がったい</rt></ruby>した<ruby>大空<rt>おおぞら</rt></ruby>の<ruby>守<rt>まも</rt></ruby>り<ruby>手<rt>て</rt></ruby>。<ruby>大<rt>おお</rt></ruby>きな<ruby>翼<rt>つばさ</rt></ruby>とジェットの<ruby>力<rt>ちから</rt></ruby>で<ruby>高<rt>たか</rt></ruby>く<ruby>舞<rt>ま</rt></ruby>い<ruby>上<rt>あ</rt></ruby>がり、すぐれた<ruby>視力<rt>しりょく</rt></ruby>で<ruby>遠<rt>とお</rt></ruby>くの<ruby>危険<rt>きけん</rt></ruby>を<ruby>見<rt>み</rt></ruby>つけて<ruby>救助<rt>きゅうじょ</rt></ruby>に<ruby>向<rt>む</rt></ruby>かうぞ！","titleHtml":"ビーストモード"}});
  const characterInfoOrder = Object.freeze(["vehicle","robot","super-robot","equipment","medal","egg","buddy","beast"]);
  const characterInfoPanelPath="./assets/ui/collection/character_info_panel.webp";
  let characterInfoPending=null, characterInfoDialog=null, characterInfoRequest=0, characterInfoPointerInput=true;
  document.addEventListener("pointerdown",()=>{characterInfoPointerInput=true;},true);
  document.addEventListener("keydown",event=>{if(event.key==="Tab")characterInfoPointerInput=false;},true);
  function cancelCharacterInfoTap(){if(characterInfoPending)clearTimeout(characterInfoPending.timer);characterInfoPending=null;}
  function removeCharacterDialog(){
    if(!characterInfoDialog)return;
    const timer=characterInfoDialog.querySelector(".collection-time-panel");
    if(timer) characterInfoDialog.timerAnchor.replaceWith(timer);
    restoreCollectionExitDialog();
    characterInfoDialog.close();
    characterInfoDialog.remove();
    characterInfoDialog=null;
  }
  function closeCharacterInfo(){
    ++characterInfoRequest;cancelCharacterInfoTap();
    const hadDialog=Boolean(characterInfoDialog);
    if(hadDialog)document.activeElement?.blur?.();
    removeCharacterDialog();
    document.querySelectorAll(".mq-info-underlying").forEach(el=>el.classList.remove("mq-info-underlying"));
    if(hadDialog && characterInfoPointerInput)document.activeElement?.blur?.();
  }
  const characterInfoDoubleTapMs = 500;
  function characterInfoTap(key,single,double){
    if(characterInfoPending?.key===key){cancelCharacterInfoTap();double();return;}
    cancelCharacterInfoTap();
    characterInfoPending={key,timer:setTimeout(()=>{characterInfoPending=null;single();},characterInfoDoubleTapMs)};
  }
  function characterInfoOverlayTap(navigate){
    const key="overlay";
    if(characterInfoPending?.key===key){closeCharacterInfo();if(!state.collectionClosing)navigate();return;}
    cancelCharacterInfoTap();
    characterInfoPending={key,timer:setTimeout(()=>{characterInfoPending=null;closeCharacterInfo();},characterInfoDoubleTapMs)};
  }
  function characterInfoEligible(index,category){
    const p=vehicleProgress(index);
    const acquired=category==="egg"?p.egg:category==="buddy"?p.hatched:category==="beast"?isFused(p):collectionSceneQualifies(index,category);
    return state.collectionMode==="browse" && !state.collectionClosing && !capsuleSelecting && acquired && Boolean(characterInfoEntries[index+":"+category]);
  }
  function characterInfoArt(index,category){
    return ({vehicle:vehicleArtworkPath,robot:robotArtworkPath,"super-robot":i=>vehicleProgress(i).stage>=5?equippedSuperRobotArtworkPath(i):superRobotArtworkPath(i),equipment:equipmentArtworkPath,medal:masterMedalArtworkPath,egg:eggArtworkPath,buddy:i=>window.BuddyHatch.get(i).src,beast:beastPath})[category](index);
  }
  function characterInfoNavigate(index,category,sourceScreen){
    closeCharacterInfo();
    if(state.collectionClosing)return;
    if(sourceScreen==="collection-detail-screen"){if(collectionSceneOrderKeys.includes(category))openCollectionCategoryFromDetail(category);}
    else openVehicleDetail(index);
  }
  function positionCharacterInfo(dialog,stage){
    const rect=stage.getBoundingClientRect();
    dialog.style.left=rect.left+"px";dialog.style.top=rect.top+"px";
    dialog.style.width=rect.width+"px";dialog.style.height=rect.height+"px";
    dialog.style.setProperty("--mq-scale",String(rect.width/1400));
  }
  async function openCharacterInfo(index,category,navigate,sourceScreen){
    if(!characterInfoEligible(index,category)||!$(sourceScreen).classList.contains("active"))return;
    const request=++characterInfoRequest;
    const entry=characterInfoEntries[index+":"+category];
    const stage=sourceScreen==="collection-detail-screen"?document.querySelector(".collection-detail-stage"):$("collection-stage");
    const dialog=document.createElement("dialog");
    dialog.className="mq-character-info";
    if(category==="vehicle")dialog.classList.add("mq-info-vehicle");
    dialog.setAttribute("aria-label",entry.title);
    dialog.style.cssText="position:fixed;inset:auto;margin:0;max-width:none;max-height:none;border:0;padding:0;background:rgba(0,19,48,.84);color:white;overflow:hidden;touch-action:pan-y;";
    dialog.innerHTML='<style>.mq-character-info::backdrop{background:transparent}.mq-info-underlying{visibility:hidden!important}.mq-info-canvas{position:absolute;left:0;top:0;width:1400px;height:1050px;transform:scale(var(--mq-scale));transform-origin:top left}.mq-info-art{position:absolute;left:12%;top:-1%;width:76%;height:70%;object-fit:contain;touch-action:pan-y;cursor:pointer}.mq-info-panel{position:absolute;left:12%;bottom:4%;width:76%;height:33%;box-sizing:border-box;padding:23px 49px 35px;display:flex;flex-direction:column;gap:12px;text-shadow:0 2px 3px #000}.mq-info-frame{position:absolute;inset:0;width:100%;height:100%;z-index:-1}.mq-info-panel{isolation:isolate}.mq-info-heading{display:flex;align-items:center;gap:12px;height:70px;flex:none;border-bottom:2px solid #41bfff;padding-bottom:2px}.mq-info-logo{width:40%;height:100%;object-fit:contain;object-position:right bottom;order:2}.mq-info-title{font-size:39px;font-weight:900;line-height:1.15;white-space:nowrap;flex:1;text-align:left;min-width:0}.mq-info-title small{font-size:23px;margin-right:10px}.mq-character-info.mq-info-vehicle .mq-info-heading{position:relative}.mq-character-info.mq-info-vehicle .mq-info-title{position:absolute;left:50%;transform:translateX(-50%);text-align:center;flex:none}.mq-character-info.mq-info-vehicle .mq-info-logo{margin-left:auto}.mq-info-body{font-size:32px;font-weight:700;text-align:center;line-height:1.93;word-break:normal;overflow-wrap:normal}.mq-info-body rt{font-size:.48em;line-height:1}.mq-info-length{position:absolute;left:28px;top:28px;background:#102b50;color:white;border:1px solid #9bdfff;border-radius:8px;font-weight:bold;font-size:19px;padding:10px;cursor:pointer}.mq-info-canvas .mq-info-arrow{z-index:10001}.mq-info-canvas .mq-info-arrow:disabled{visibility:hidden}</style><div class="mq-info-canvas"><img class="mq-info-art" alt=""><section class="mq-info-panel"><img class="mq-info-frame" alt=""><header class="mq-info-heading"><img class="mq-info-logo" alt=""><div class="mq-info-title"></div></header><div class="mq-info-body"></div></section><button class="collection-nav-chevron collection-nav-chevron-left detail-nav-chevron mq-info-arrow prev" type="button" aria-label="前のキャラクター"><span aria-hidden="true"></span></button><button class="collection-nav-chevron collection-nav-chevron-right detail-nav-chevron mq-info-arrow next" type="button" aria-label="次のキャラクター"><span aria-hidden="true"></span></button><button class="collection-close-icon mq-info-exit" type="button" aria-label="コレクションを見るのをやめる"><span aria-hidden="true"></span></button><button class="collection-back-icon mq-info-close" type="button" aria-label="前の画面へもどる"></button><button class="mq-info-length" type="button">QA 80文字</button></div>';
    const art=dialog.querySelector(".mq-info-art"),logo=dialog.querySelector(".mq-info-logo"),frame=dialog.querySelector(".mq-info-frame");
    const title=dialog.querySelector(".mq-info-title");
    if(entry.label){const small=document.createElement("small");small.innerHTML=category==="equipment"?"スペシャル<ruby>装備<rt>そうび</rt></ruby>":"バディ（あいぼう）";title.append(small);}
    title.insertAdjacentHTML("beforeend",entry.titleHtml);
    const body=dialog.querySelector(".mq-info-body");body.innerHTML=entry.text;
    art.alt=vehicles[index].nameJa+" "+entry.title;
    const artScale=({vehicle:.7,robot:.7,"super-robot":1.1,medal:.72,egg:.5,buddy:.6,beast:1.1})[category]||1;
    art.style.transform="scale("+artScale+")";art.style.transformOrigin="center center";
    // Align the smaller companion canvases to the vehicle artwork baseline.
    if(category==="egg"||category==="buddy")art.style.top=`calc(-1% + ${(0.7-artScale)*35}%)`;
    if(category==="robot")art.style.top="calc(-1% + 50px)";
    const button=dialog.querySelector(".mq-info-length");
    const testText="<ruby>大<rt>おお</rt></ruby>きなトラックも<ruby>軽々<rt>かるがる</rt></ruby>と<ruby>持<rt>も</rt></ruby>ち<ruby>上<rt>あ</rt></ruby>げられるほどの<ruby>力<rt>ちから</rt></ruby>を<ruby>持<rt>も</rt></ruby>つ。どんなに<ruby>強大<rt>きょうだい</rt></ruby>な<ruby>敵<rt>てき</rt></ruby>が<ruby>現<rt>あらわ</rt></ruby>れても、まちの<ruby>平和<rt>へいわ</rt></ruby>を<ruby>守<rt>まも</rt></ruby>るため、<ruby>決<rt>けっ</rt></ruby>して<ruby>逃<rt>に</rt></ruby>げずに<ruby>立<rt>た</rt></ruby>ち<ruby>向<rt>む</rt></ruby>かうぞ！<ruby>仲間<rt>なかま</rt></ruby>を<ruby>守<rt>まも</rt></ruby>るため<ruby>今日<rt>きょう</rt></ruby>も<ruby>戦<rt>たたか</rt></ruby>うんだ！";
    button.hidden=!qaProgressModeEnabled()||index!==0||category!=="super-robot";
    let long=false;button.addEventListener("click",()=>{long=!long;body.innerHTML=long?testText:entry.text;button.textContent=long?"QA 通常文":"QA 80文字";});
    const sequence=sourceScreen==="collection-detail-screen"
      ? characterInfoOrder.filter(c=>characterInfoEligible(index,c)).map(c=>({index,category:c}))
      : collectionSceneOrder(category).filter(i=>characterInfoEligible(i,category)).map(i=>({index:i,category}));
    const pos=sequence.findIndex(item=>item.index===index&&item.category===category);
    const step=offset=>{
      if(sequence.length<2||pos<0)return;
      const next=sequence[(pos+offset+sequence.length)%sequence.length];
      void openCharacterInfo(next.index,next.category,()=>characterInfoNavigate(next.index,next.category,sourceScreen),sourceScreen);
    };
    for(const [selector,offset] of [[".prev",-1],[".next",1]]){
      const arrow=dialog.querySelector(selector);
      arrow.disabled=sequence.length<2;
      arrow.addEventListener("click",()=>step(offset));
    }
    let swipeStart=null,suppressClickUntil=0;
    dialog.addEventListener("pointerdown",event=>{
      if(!event.isPrimary||event.button!==0||event.target.closest("button,#collection-exit-confirm"))return;
      swipeStart={id:event.pointerId,x:event.clientX,y:event.clientY};
    });
    dialog.addEventListener("pointercancel",()=>{swipeStart=null;});
    dialog.addEventListener("pointerup",event=>{
      if(!swipeStart||swipeStart.id!==event.pointerId)return;
      const dx=event.clientX-swipeStart.x,dy=event.clientY-swipeStart.y;
      swipeStart=null;
      if(Math.abs(dx)<45||Math.abs(dx)<Math.abs(dy)*1.4)return;
      cancelCharacterInfoTap();suppressClickUntil=performance.now()+500;
      step(dx<0?1:-1);
    });
    dialog.addEventListener("click",event=>{
      if(performance.now()<suppressClickUntil){event.preventDefault();event.stopImmediatePropagation();}
    },true);
    dialog.addEventListener("pointerup",event=>{
      if(characterInfoPointerInput&&event.target.closest("button"))event.target.closest("button").blur();
    });
    art.addEventListener("click",()=>characterInfoOverlayTap(navigate));
    dialog.querySelector(".mq-info-close").innerHTML=$("collection-back").innerHTML;
    dialog.querySelector(".mq-info-close").addEventListener("click",closeCharacterInfo);
    dialog.querySelector(".mq-info-exit").addEventListener("click",exitCollection);
    dialog.addEventListener("click",event=>{if(event.target===dialog||event.target.classList.contains("mq-info-canvas"))closeCharacterInfo();});
    dialog.addEventListener("cancel",event=>{event.preventDefault();if(dialog.contains($("collection-exit-confirm")))closeCollectionExit();else closeCharacterInfo();});
    try{
      await Promise.all([decodeImageElement(art,characterInfoArt(index,category)),decodeImageElement(logo,vehicleLogoTitlePath(index)),decodeImageElement(frame,characterInfoPanelPath),document.fonts?.ready]);
    }catch(error){recordVisualError("character-info-preparation",error);return;}
    if(request!==characterInfoRequest||!characterInfoEligible(index,category)||!$(sourceScreen).classList.contains("active"))return;
    positionCharacterInfo(dialog,stage);
    removeCharacterDialog();
    // A modal dialog lives in the top layer. Keep the original live timer inside it.
    const timer=stage.querySelector(".collection-time-panel:not(.collection-capsule-time)");
    if(timer){
      dialog.timerAnchor=document.createComment("collection timer");
      timer.replaceWith(dialog.timerAnchor);
      dialog.querySelector(".mq-info-canvas").append(timer);
    }
    if(characterInfoPointerInput)document.activeElement?.blur?.();
    document.body.append(dialog);characterInfoDialog=dialog;dialog.showModal();
    if(characterInfoPointerInput)document.activeElement?.blur?.();
    stage.querySelectorAll(".collection-close-icon,.collection-back-icon,.detail-nav-chevron").forEach(el=>el.classList.add("mq-info-underlying"));
  }
  function activateCharacterInfo(index,category,navigate,sourceScreen){
    if(!characterInfoEligible(index,category)){navigate();return;}
    if(characterInfoPointerInput)document.activeElement?.blur?.();
    characterInfoTap(index+":"+category+":"+sourceScreen,()=>void openCharacterInfo(index,category,navigate,sourceScreen),()=>{
      if(characterInfoEligible(index,category)&&$(sourceScreen).classList.contains("active")){closeCharacterInfo();navigate();}
    });
  }
  window.addEventListener("resize",()=>{if(characterInfoDialog){const stage=$("collection-detail-screen").classList.contains("active")?document.querySelector(".collection-detail-stage"):$("collection-stage");requestAnimationFrame(()=>{if(characterInfoDialog)positionCharacterInfo(characterInfoDialog,stage);});}});
  function attachDetailCategoryLink(element, category) {
    element.setAttribute("role", "button");
    element.setAttribute("tabindex", "0");
    element.setAttribute("aria-label", `${category === "medal" ? "マスターメダル" : category === "super-robot" ? "スーパーロボット" : category === "robot" ? "ロボット" : "乗り物"}一覧を見る`);
    const activate = () => {
      if (element.hidden || element.closest("[hidden]")) return;
      openCollectionCategoryFromDetail(category);
    };
    element.addEventListener("click", event => {
      if(performance.now()<detailSwipeSuppressUntil)return;
      const i=state.detailVehicleIndex,p=vehicleProgress(i);
      const companion=event.target.closest(".detail-egg");
      const kind=companion?(p.hatched?"buddy":"egg"):category==="super-robot"&&detailShowsBeast(i)?"beast":category;
      if(companion){if(characterInfoEligible(i,kind))activateCharacterInfo(i,kind,()=>characterInfoNavigate(i,kind,"collection-detail-screen"),"collection-detail-screen");return;}
      activateCharacterInfo(i,kind,kind==="beast"?()=>openCollectionCategoryFromDetail(kind):activate,"collection-detail-screen");
    });
    element.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      activate();
    });
  }
  function detailCategoryForVehicle(index) {
    const progress = vehicleProgress(index);
    if (progress.masterMedal) return "medal";
    if (progress.stage >= 5) return "equipment";
    if (progress.stage >= 4) return "super-robot";
    if (progress.stage >= 3) return "robot";
    return "vehicle";
  }
  // The exit confirmation is one shared element. It moves to the visible surface
  // and must return to the collection stage before a temporary surface is removed.
  function restoreCollectionExitDialog() {
    const dialog = $("collection-exit-confirm");
    if (!characterInfoDialog?.contains(dialog)) return;
    dialog.hidden = true;
    $("collection-stage").append(dialog);
  }
  function exitCollection() {
    cancelCollectionDrag({ restore:true });
    if (state.collectionMode === "phonics-reward-select" || state.collectionClosing) return;
    // A pending single tap must not open an information sheet over the confirmation.
    ++characterInfoRequest; cancelCharacterInfoTap();
    const dialog = $("collection-exit-confirm");
    const stage = characterInfoDialog?.querySelector(".mq-info-canvas")
      || (activeScreenId() === "collection-detail-screen" ? document.querySelector(".collection-detail-stage") : $("collection-stage"));
    stage.append(dialog);
    dialog.hidden = false; $("collection-exit-no").focus();
  }
  function closeCollectionExit() {
    restoreCollectionExitDialog();
    $("collection-exit-confirm").hidden = true;
    const exit = characterInfoDialog ? characterInfoDialog.querySelector(".mq-info-exit")
      : $(activeScreenId() === "collection-detail-screen" ? "detail-exit" : !$("incubator-room").hidden ? "incubator-room-exit" : !$("collection-item-dialog").hidden ? "collection-item-exit" : "collection-exit");
    exit.focus();
  }
  // Back always returns one step: vehicle choice -> items, detail -> its source, list -> garage top.
  function goBackInCollection() {
    if (state.collectionMode !== "browse" || state.collectionClosing) return;
    if (capsuleSelecting) { cancelCapsuleSelection(); return; }
    const origin = activeScreenId() === "collection-detail-screen" ? state.detailOrigin : null;
    setCollectionCategory(origin?.category || "summary");
    if (origin && state.collectionCategory === origin.category && origin.category !== "summary") {
      state.collectionCategoryPage = origin.page;
      renderCollectionCategoryScene(origin.category);
    }
    sizeCollectionStage();
    showScreen("collection-screen");
  }
  function bonusRemainingLabel(progress) {
    if (!progress.discovered || !(questBonusSelecting || timeEnergySelecting) || state.collectionMode !== "phonics-reward-select") return "";
    const terminal = isBeastEnergyFull(progress);
    const remaining = terminal ? 0 : Math.max(0, progress.friendly ? requiredEnergyForProgress(progress) - activeEnergy(progress) : 5 - progress.friendship);
    const amounts = phonicsGrowthAmounts();
    const available = timeEnergySelecting ? (timeEnergyAllocation()?.amount || 0) : progress.friendly ? amounts.energy : amounts.friendship;
    return `<span class="card-bonus-remaining${!terminal && available > 0 && available >= remaining ? " is-reachable" : ""}">あと${remaining}</span>`;
  }
  // One small medal per mode reached after the master medal, stacked from the top left.
  function cardModeMedals(progress) {
    return isFused(progress) ? '<span class="card-mode-medals"><i role="img" aria-label="ビースト"><img src="./assets/ui/collection_tabs/collection_tab_beast.png" alt=""></i></span>' : "";
  }
  // Garage portrait of each beast, by vehicle index: size against the shared 0.72 canvas, and how
  // far down the artwork (0 to 1) the name band cuts it. Tuned by eye so that the face clears the
  // band and the master medal behind stays readable. Unlisted beasts keep the shared portrait.
  // The flying beasts sit one name-band height (30px) higher.
  const beastCardPortraits = Object.freeze({
    2:[.97,.6], 5:[.94,.69], 6:[.97,.68], 7:[1.35,.71], 8:[.84,.8], 9:[.88,.8], 10:[.94,.62], 11:[.92,.72],
    12:[.96,.62], 13:[.95,.6], 14:[.8,.8], 15:[.92,.72], 16:[.82,.86,30], 18:[.92,.75,30], 19:[1,.64,30]
  });
  function cardPortrait(index, progress) {
    const [size, cut, rise = 0] = (isFused(progress) && beastCardPortraits[index]) || [];
    return size ? { "--summary-canvas-scale":(.72 * size).toFixed(4), "--summary-canvas-bottom-offset":`${((cut - 1) * 166.8 * size + rise).toFixed(1)}px` } : {};
  }
  function updateCardMode(card, progress) {
    Object.entries(cardPortrait(Number(card.dataset.vehicle), progress)).forEach(([name, value]) => card.style.setProperty(name, value));
    card.querySelector(".card-mode-medals")?.remove();
    card.insertAdjacentHTML("beforeend", cardModeMedals(progress));
  }
  function renderCollectionGrid({ showSessionMarkers = true } = {}) {
    $("collection-grid").classList.add("is-art-loading");
    $("medal-count").textContent = `${state.collection.filter((stage) => stage === 5).length} / 20`;
    $("collection-grid").innerHTML = collectionDisplayOrder.map((vehicleIndex) => {
      const vehicle = vehicles[vehicleIndex];
      const progress = vehicleProgress(vehicle.index);
      const discovered = progress.discovered, complete = progress.masterMedal;
      const formStage = complete ? 5 : Math.max(2, Math.min(5, progress.stage));
      const status = !discovered ? "" : !progress.friendly
        ? `<span class="collection-card-status collection-card-hearts" aria-label="なかよし ${progress.friendship} / 5">${[5,4,3,2,1].map((level) => `<i class="${level <= progress.friendship ? "is-earned" : ""}">♥</i>`).join("")}</span>`
        : `<span class="collection-card-status collection-card-energy" aria-label="エネルギー ${activeEnergy(progress)} / ${requiredEnergyForProgress(progress)}"><i style="height:${Math.min(100, activeEnergy(progress) / (requiredEnergyForProgress(progress)) * 100)}%"></i></span>`;
      const artPath = discovered ? answerArtworkPath(vehicle.index, formStage) : vehicleArtworkPath(0);
      const formClass = formStage === 2 ? "is-vehicle-form" : formStage === 3 ? "is-evolved-form is-robot-form" : formStage === 5 ? "is-evolved-form is-equipped-super-robot" : "is-evolved-form";
      const grayscaleClass = formStage === 2 && !progress.friendly ? " is-pre-friendship" : "";
      const artwork = discovered ? `<img class="card-vehicle ${formClass}${grayscaleClass}" src="${artPath}" alt="" decoding="async">`
        : `<img class="card-vehicle card-silhouette-image" src="${vehicleArtworkPath(0)}" alt="" decoding="async">`;
      // Stage 5 summary: standalone equipment in front, with a transparent bust
      // of its unequipped super robot behind. Master-medal cards keep their
      // equipped robot and medal composition instead.
      const equipmentComposition = discovered && formStage === 5 && !complete
        ? `<img class="card-super-robot-ghost" src="${superRobotArtworkPath(vehicle.index)}" alt="" decoding="async"><img class="card-equipment-feature" src="${equipmentArtworkPath(vehicle.index)}" alt="" decoding="async">`
        : "";
      const medal = complete ? `<img class="card-master-medal-bg" src="${masterMedalArtworkPath(vehicle.index)}" alt="" decoding="async">` : "";
      const isNew = showSessionMarkers && state.collectionNewVehicleIndexes.has(vehicle.index);
      const before = state.resultStartProgress[vehicle.index] || emptyVehicleProgress();
      const friendshipGrew = progress.friendship > before.friendship;
      const energyGrew = progress.stage === before.stage && (activeEnergy(progress) > activeEnergy(before) || (before.hatched && !isFused(before) && isFused(progress)));
      const isUp = showSessionMarkers && !isNew && (friendshipGrew || energyGrew);
      const capsuleDisabled = capsuleSelecting && !capsuleEligibleIndexes().includes(vehicle.index);
      const selectionDisabled = rewardCardsLocked() || (state.collectionMode === "phonics-reward-select" && !discovered) || capsuleDisabled;
      return `<button class="collection-card ${discovered ? "" : "locked"} ${complete ? "complete" : ""} ${isNew ? "is-new" : ""} ${isUp ? "is-up" : ""} ${capsuleDisabled ? "is-capsule-disabled" : ""}" data-vehicle="${vehicle.index}" data-stage="${formStage}" aria-label="${discovered ? `${vehicle.nameJa}、進捗${formStage}` : "未発見"}" ${selectionDisabled ? 'disabled aria-disabled="true"' : ""} style="--card-color:${vehicle.color};${Object.entries(cardPortrait(vehicle.index, progress)).map(([name, value]) => `${name}:${value}`).join(";")}">
        <span class="card-garage"></span><span class="vehicle-area">${medal}${equipmentComposition || artwork}</span>
        ${progress.egg && !isFused(progress) ? `<img class="card-egg${progress.hatched ? " is-buddy" : ""}" src="${progress.hatched ? window.BuddyHatch.get(vehicle.index).src : eggArtworkPath(vehicle.index)}" alt="">` : ""}
        <span class="name-band"><span class="name-band-text">${discovered ? vehicle.nameJa : "???"}</span></span>
        ${discovered ? `<span class="card-rarity rarity-${vehicle.rarityStars.length}" aria-label="レアリティ ${vehicle.rarityStars.length}つ星">${[...vehicle.rarityStars].map(() => `<i aria-hidden="true">★</i>`).join("")}</span>` : ""}${status}${cardModeMedals(progress)}${bonusRemainingLabel(progress)}${isNew ? '<span class="collection-card-new-ribbon"><i>NEW</i></span>' : isUp ? '<span class="collection-card-up-ribbon"><i>UP</i></span>' : ""}</button>`;
    }).join("");
    revealCollectionArtworkTogether($("collection-grid"), ".card-vehicle, .card-master-medal-bg, .card-silhouette-image, .card-super-robot-ghost, .card-equipment-feature");
    document.querySelectorAll(".collection-card").forEach((card) => card.addEventListener("click", () => {
      if (rewardCardsLocked()) return;
      const vehicleIndex = Number(card.dataset.vehicle);
      if (capsuleSelecting) { if (capsuleEligibleIndexes().includes(vehicleIndex)) useCapsuleOnVehicle(vehicleIndex); }
      else if (state.collectionMode === "phonics-reward-select") {
        if (questBonusSelecting || timeEnergySelecting) openPhonicsGrowConfirm(vehicleIndex);
        return;
      }
      else openVehicleDetail(vehicleIndex);
    }));
  }
  // Clone the original answer-screen panels so the design stays identical.
  // These panels are read-only and use the selected vehicle's saved progress.
  function renderDetailProgressUi(progress) {
    const holder = $("detail-progress-ui");
    holder.replaceChildren();
    holder.hidden = !progress.discovered;
    if (!progress.discovered) return;
    const source = $(progress.friendly ? "energy-progress" : "friendship-progress");
    const panel = source.cloneNode(true);
    panel.removeAttribute("id");
    panel.removeAttribute("hidden");
    // MQ-135: the play gauge keeps its sparkle until the next question; never copy it here.
    panel.classList.remove("is-gauge-full");
    panel.querySelectorAll("[id]").forEach(node => node.removeAttribute("id"));
    if (progress.friendly) {
      const needed = requiredEnergyForProgress(progress);
      panel.querySelector(".energy-capsule").style.setProperty("--capsule-height", `${energyCapsuleHeight(needed)}px`);
      panel.querySelector(".energy-fill").style.height = `${Math.max(0,Math.min(100,activeEnergy(progress) / needed * 100))}%`;
      const values = panel.querySelectorAll(".energy-value span");
      values[0].textContent = String(activeEnergy(progress));
      values[values.length - 1].textContent = String(needed);
    } else {
      panel.querySelectorAll(".friendship-heart").forEach((heart, index) => {
        heart.classList.toggle("is-filled", index >= 5 - progress.friendship);
      });
    }
    holder.append(panel);
  }
  let vehicleDetailRenderRequestId = 0;
  function openVehicleDetail(index) {
    if (activeScreenId() !== "collection-detail-screen") state.detailOrigin = { category:state.collectionCategory, page:state.collectionCategoryPage };
    state.detailVehicleIndex = index;
    state.detailMode = "beast";
    setCollectionCategory(null);
    renderVehicleDetail();
    showScreen("collection-detail-screen");
  }
  function detailShowsBeast(index) { return isFused(vehicleProgress(index)) && state.detailMode === "beast"; }
  // MQ-30: the robot and buddy merge into the beast (or split again) in under a second. The artwork is
  // decoded during the first half and swapped under the flash; the last of several quick taps wins.
  let detailFormSwitchId = 0;
  async function setDetailMode(mode) {
    const index = state.detailVehicleIndex;
    if (state.collectionClosing || mode === state.detailMode || !isFused(vehicleProgress(index))) return;
    cancelCharacterInfoTap();
    state.detailMode = mode;
    renderDetailModeSwitch(index);
    const switchId = ++detailFormSwitchId;
    const layout = $("detail-evolution-layout");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!still) layout.dataset.formSwitch = `${mode}-out`;
    const paths = mode === "beast" ? [beastPath(index)] : [equippedSuperRobotArtworkPath(index), window.BuddyHatch.get(index).src];
    await Promise.all([...paths.map((path) => preloadDecodedImage(path).catch(() => null)), new Promise((resolve) => window.setTimeout(resolve, still ? 0 : 380))]);
    if (switchId !== detailFormSwitchId || index !== state.detailVehicleIndex || activeScreenId() !== "collection-detail-screen") return;
    await renderVehicleDetail({ keepVisible:true });
    if (switchId !== detailFormSwitchId || !layout.dataset.formSwitch) return;
    layout.dataset.formSwitch = `${mode}-in`;
    window.setTimeout(() => { if (switchId === detailFormSwitchId) delete layout.dataset.formSwitch; }, 480);
  }
  function renderDetailModeSwitch(index) {
    const group = $("detail-mode-switch");
    group.hidden = !isFused(vehicleProgress(index));
    group.querySelectorAll("button").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.detailMode === state.detailMode)));
  }
  async function renderVehicleDetail({ keepVisible = false } = {}) {
    const requestId = ++vehicleDetailRenderRequestId;
    const vehicleIndex = state.detailVehicleIndex;
    const vehicle = vehicles[vehicleIndex];
    const progress = vehicleProgress(vehicleIndex);
    const discovered = progress.discovered;
    const threeUp = discovered && progress.stage >= 4;
    const picture = $("detail-picture");
    const layout = $("detail-evolution-layout");
    const logo = $("detail-vehicle-logo");
    const medalDisplay = $("detail-master-medal-display");
    if (!keepVisible) {
      medalDisplay.classList.remove("is-animated");
      detailFormSwitchId += 1;
      delete layout.dataset.formSwitch;
    }
    renderDetailProgressUi(progress);
    renderDetailModeSwitch(vehicleIndex);
    const showsBeast = detailShowsBeast(vehicleIndex);
    const medalHologram = medalDisplay.querySelector(".detail-master-medal-hologram");
    const medalArt = $("detail-master-medal-art");
    const vehicleArt = $("detail-vehicle-art");
    const robotArt = $("detail-robot-art");
    const superArt = $("detail-super-art");
    const background = $("detail-background");

    // The background may appear immediately. Keep every foreground element
    // hidden until all required artwork has loaded and decoded, then reveal
    // the whole foreground composition in one frame.
    background.src = playBackgroundPath(vehicleIndex);
    background.alt = `${vehicle.nameJa}の背景`;
    picture.className = `detail-picture ${threeUp ? "is-three-up" : "is-two-up"}${discovered ? "" : " is-undiscovered"}`;
    if (!keepVisible) [logo, layout, medalDisplay].forEach((element) => { element.style.visibility = "hidden"; });
    logo.hidden = !discovered;
    layout.hidden = !discovered;
    medalDisplay.hidden = !discovered || !progress.masterMedal;
    if (!discovered) return;

    const equippedSuperRobotVisible = threeUp && progress.stage >= 5;
    layout.className = `detail-evolution-layout ${threeUp ? "is-three-up" : "is-two-up"}${equippedSuperRobotVisible ? " has-equipped-super-robot" : ""}${progress.stage >= 3 ? " has-robot" : ""}${showsBeast ? " shows-beast" : ""}`;
    vehicleArt.alt = vehicle.nameJa;
    vehicleArt.className = `detail-character${progress.friendly ? "" : " is-grayscale"}`;
    robotArt.alt = `${vehicle.nameJa}のロボット`;
    robotArt.className = `detail-character${progress.stage >= 3 ? "" : " is-silhouette"}`;
    superArt.className = `detail-character${equippedSuperRobotVisible ? " is-equipped-super-robot" : ""}`;
    superArt.classList.toggle("is-beast-mode", showsBeast);
    updateEgg(superArt.parentElement, "detail-egg", vehicleIndex, progress.egg && !showsBeast, true);
    layout.querySelector(".detail-slot-super .detail-evolution-label span").textContent = showsBeast ? "ビーストモード" : "スーパーロボット";
    layout.querySelector(".detail-slot-super").hidden = !threeUp;
    layout.querySelector(".detail-chevron-two").hidden = !threeUp;

    const logoPath = vehicleLogoTitlePath(vehicleIndex);
    const vehiclePath = vehicleArtworkPath(vehicleIndex);
    const robotPath = robotArtworkPath(vehicleIndex);
    const superPath = threeUp
      ? (showsBeast ? beastPath(vehicleIndex) : progress.stage >= 5 ? equippedSuperRobotArtworkPath(vehicleIndex) : superRobotArtworkPath(vehicleIndex))
      : null;
    const medalPath = progress.masterMedal ? masterMedalArtworkPath(vehicleIndex) : null;
    const medalHologramPath = progress.masterMedal
      ? "./assets/ui/collection_detail/master_medal_hologram_pedestal.webp"
      : null;
    logo.alt = vehicle.nameEn;
    if (progress.masterMedal) medalArt.alt = `${vehicle.nameJa}のマスターメダル`;
    else {
      medalArt.removeAttribute("src");
      medalArt.alt = "";
    }
    if (threeUp) superArt.alt = showsBeast ? `${vehicle.nameJa}のビースト` : progress.stage >= 5
      ? `${vehicle.nameJa}のスペシャル装備付きスーパーロボット`
      : `${vehicle.nameJa}のスーパーロボット`;
    if (threeUp) {
      const superRobotSeries = showsBeast ? "beast" : progress.stage >= 5 ? "superRobotEquipped" : "superRobot";
      const sharedDisplay = superRobotDisplaySettings.collectionDetail[superRobotSeries];
      superArt.dataset.displaySeries = superRobotSeries;
      const pose = showsBeast && beastPoses[vehicleIndex];
      superArt.style.setProperty("--detail-super-scale", String(sharedDisplay.scale * (pose ? pose.detailZoom : 1)));
      superArt.style.setProperty("--detail-super-x", superRobotSeries === "superRobotEquipped" ? equippedSuperRobotDetailX(vehicleIndex) : sharedDisplay.x);
      superArt.style.setProperty("--detail-super-y", pose ? `calc(${sharedDisplay.y} - ${pose.rise * 100}%)` : sharedDisplay.y);
    } else {
      delete superArt.dataset.displaySeries;
      superArt.style.removeProperty("--detail-super-scale");
      superArt.style.removeProperty("--detail-super-x");
      superArt.style.removeProperty("--detail-super-y");
    }

    const foregroundPaths = [logoPath, vehiclePath, robotPath, superPath, medalPath, medalHologramPath].filter(Boolean);
    try {
      await Promise.all(foregroundPaths.map((path) => preloadDecodedImage(path)));
      if (requestId !== vehicleDetailRenderRequestId || vehicleIndex !== state.detailVehicleIndex) return;
      await Promise.all([
        decodeImageElement(logo, logoPath),
        decodeImageElement(vehicleArt, vehiclePath),
        decodeImageElement(robotArt, robotPath),
        threeUp ? decodeImageElement(superArt, superPath) : Promise.resolve(),
        progress.masterMedal ? decodeImageElement(medalArt, medalPath) : Promise.resolve(),
        progress.masterMedal ? decodeImageElement(medalHologram, medalHologramPath) : Promise.resolve()
      ]);
      if (requestId !== vehicleDetailRenderRequestId || vehicleIndex !== state.detailVehicleIndex) return;
      window.requestAnimationFrame(() => {
        if (requestId !== vehicleDetailRenderRequestId || vehicleIndex !== state.detailVehicleIndex) return;
        logo.style.visibility = "";
        layout.style.visibility = "";
        // MQ-30: restart the relay from the vehicle on every open and form switch.
        layout.classList.remove("is-animated");
        void layout.offsetWidth;
        layout.classList.add("is-animated");
        if (progress.masterMedal && !keepVisible) {
          medalDisplay.style.visibility = "";
          // Reset the shared 20-second medal animation on every detail open.
          void medalDisplay.offsetWidth;
          medalDisplay.classList.add("is-animated");
        }
      });
    } catch (error) {
      if (requestId !== vehicleDetailRenderRequestId || vehicleIndex !== state.detailVehicleIndex) return;
      console.error("Collection detail foreground failed to load", error);
    }
  }
  function moveVehicleDetail(direction) {
    closeCharacterInfo();
    state.detailVehicleIndex = (state.detailVehicleIndex + direction + vehicles.length) % vehicles.length;
    renderVehicleDetail();
  }

  // Opt-in BGM loss diagnostics. Only snapshots are recorded; playback behavior
  // is never modified. Entries survive a PWA refresh for later inspection.
  const bgmDiagnosticPreferenceKey = "mq:bgm-loss-diagnostics-enabled-v1";
  const bgmDiagnosticStorageKey = "mq:bgm-loss-diagnostics-log-v1";
  let bgmDiagnosticsEnabled = false;
  let bgmDiagnostics = [];
  let bgmDiagnosticButton = null;
  let bgmDiagnosticLastSignature = "";
  let bgmDiagnosticPollCount = 0;
  function bgmDiagnosticSnapshot(event, detail = {}) {
    const ctx = state.audio;
    return {
      at: new Date().toISOString(), event, ...detail, hidden: document.hidden,
      screen: activeScreenId(), contextState: ctx?.state || "none",
      currentTime: ctx?.currentTime ?? null, bgmEnabled: state.bgmEnabled,
      bgmGroup: state.bgmGroup, desiredBgmGroup: state.desiredBgmGroup,
      activeBgmGroup: activeBgmGroup(), sourcePresent: Boolean(state.bgmSource),
      gain: state.bgmGain?.gain?.value ?? null, mutedForBackground: audioMutedForBackground,
      suspendTimerPending: audioVisibilitySuspendTimer !== null,
      transitionTimerPending: state.bgmFadeTimer !== null,
      requestId: state.bgmRequestId, transitionId: state.bgmTransitionId,
      audioSessionType: navigator.audioSession?.type ?? null,
      pendingResume: Boolean(audioResumePromise)
    };
  }
  function recordBgmDiagnostic(event, detail = {}) {
    if (!bgmDiagnosticsEnabled) return;
    bgmDiagnostics.push(bgmDiagnosticSnapshot(event, detail));
    if (bgmDiagnostics.length > 120) bgmDiagnostics.splice(0, bgmDiagnostics.length - 120);
    try { localStorage.setItem(bgmDiagnosticStorageKey, JSON.stringify(bgmDiagnostics)); } catch (_) {}
  }
  function updateAdminBgmDiagnosticsToggle() {
    const toggle = $("admin-bgm-diagnostics-toggle");
    if (!toggle) return;
    toggle.setAttribute("aria-checked", String(bgmDiagnosticsEnabled));
    toggle.querySelector("span").textContent = bgmDiagnosticsEnabled ? "ON" : "OFF";
    if (bgmDiagnosticButton) bgmDiagnosticButton.hidden = !bgmDiagnosticsEnabled;
  }
  function toggleBgmDiagnostics() {
    bgmDiagnosticsEnabled = !bgmDiagnosticsEnabled;
    try { localStorage.setItem(bgmDiagnosticPreferenceKey, bgmDiagnosticsEnabled ? "1" : "0"); } catch (_) {}
    updateAdminBgmDiagnosticsToggle();
    recordBgmDiagnostic("diagnostics-enabled");
    setAdminActionStatus(bgmDiagnosticsEnabled ? "BGM消失診断をONにしました。" : "BGM消失診断をOFFにしました。");
  }
  function setupBgmDiagnostics() {
    try {
      bgmDiagnosticsEnabled = localStorage.getItem(bgmDiagnosticPreferenceKey) === "1";
      const saved = JSON.parse(localStorage.getItem(bgmDiagnosticStorageKey) || "[]");
      if (Array.isArray(saved)) bgmDiagnostics = saved.slice(-120);
    } catch (_) {}
    const button = document.createElement("button");
    bgmDiagnosticButton = button;
    button.type = "button";
    button.textContent = "BGM LOG";
    Object.assign(button.style, {
      position: "fixed", left: "8px", bottom: "8px", zIndex: "2147483647",
      fontSize: "12px", padding: "6px 8px", opacity: "0.85"
    });
    button.addEventListener("click", async () => {
      recordBgmDiagnostic("manual-log");
      const report = JSON.stringify(bgmDiagnostics, null, 2);
      try {
        await navigator.clipboard.writeText(report);
        button.textContent = "LOG COPIED";
        window.setTimeout(() => { button.textContent = "BGM LOG"; }, 1400);
      } catch (_) { window.prompt("BGM loss diagnostic log", report); }
    });
    document.body.appendChild(button);
    updateAdminBgmDiagnosticsToggle();
    recordBgmDiagnostic("startup");
    window.setInterval(() => {
      if (!bgmDiagnosticsEnabled) return;
      const ctx = state.audio;
      const shouldPlay = !document.hidden && state.bgmEnabled && Boolean(activeBgmGroup());
      const unexpected = shouldPlay && (ctx?.state === "suspended" || (
        !state.bgmSource && !state.bgmFadeTimer && Boolean(state.desiredBgmGroup)
      ) || (
        state.bgmSource && (state.bgmGain?.gain?.value ?? 1) < 0.0005 && !state.bgmFadeTimer
      ));
      const signature = unexpected ? [ctx?.state, state.bgmGroup, audioMutedForBackground].join(":") : "";
      if (unexpected && signature !== bgmDiagnosticLastSignature) recordBgmDiagnostic("possible-silence");
      bgmDiagnosticLastSignature = signature;
      // Periodic snapshots also capture silent output without a detectable state change.
      if (++bgmDiagnosticPollCount % 5 === 0) recordBgmDiagnostic("audio-heartbeat");
    }, 2000);
  }
  let audioVisibilitySuspendTimer = null;
  let audioResumePromise = null;
  let audioMutedForBackground = false;
  function restoreAudioGainAfterVisibility() {
    const ctx = state.audio, gain = state.bgmGain;
    if (!audioMutedForBackground || !ctx || ctx.state !== "running" || document.hidden || !gain) return;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), ctx.currentTime);
    gain.gain.linearRampToValueAtTime(backgroundMusicVolume(), ctx.currentTime + 0.06);
    audioMutedForBackground = false;
  }
  function resumeAudioContext() {
    const ctx = state.audio;
    if (!ctx || ctx.state === "running" || ctx.state === "closed" || document.hidden) return;
    try {
      const attempt = Promise.resolve(ctx.resume()).catch(() => null);
      audioResumePromise = attempt;
      return attempt.finally(() => {
        if (audioResumePromise === attempt) audioResumePromise = null;
      });
    } catch (_) {
      audioResumePromise = null;
    }
  }
  // One owner for the pending background suspension timer. Keeping the
  // cancellation and clearing logic together avoids stale timer handles.
  function clearAudioVisibilitySuspendTimer() {
    if (audioVisibilitySuspendTimer === null) return;
    window.clearTimeout(audioVisibilitySuspendTimer);
    audioVisibilitySuspendTimer = null;
  }
  function scheduleAudioVisibilitySuspend(requireHidden, suspendDelayMs) {
    audioVisibilitySuspendTimer = window.setTimeout(() => {
      audioVisibilitySuspendTimer = null;
      if ((requireHidden && !document.hidden) || !state.audio || state.audio.state === "closed" || state.audio.state === "suspended") return;
      try { state.audio.suspend(); } catch (_) {}
    }, suspendDelayMs);
  }
  function suspendAudioForBackground(reason, { requireHidden = true, fadeMs = 80, suspendDelayMs = 100 } = {}) {
    const ctx = state.audio;
    recordBgmDiagnostic("background-suspend", { reason });
    if (!ctx || ctx.state === "closed") return;
    clearAudioVisibilitySuspendTimer();

    // Background handoff owns the audio lifecycle. Cancel every pending
    // screen-to-screen BGM transition first so no delayed BufferSource.stop()
    // or late async start can fire while iOS is suspending Web Audio.
    cancelBgmTransitionForLifecycle();

    if (state.bgmGain && ctx.state === "running") {
      const gain = state.bgmGain.gain;
      cancelBgmGainAutomation(ctx, state.bgmGain);
      gain.setValueAtTime(Math.max(0.0001, gain.value), ctx.currentTime);
      gain.linearRampToValueAtTime(0.0001, ctx.currentTime + fadeMs / 1000);
      audioMutedForBackground = true;
    }
    scheduleAudioVisibilitySuspend(requireHidden, suspendDelayMs);
  }
  // Keep foreground restoration in one place. The AudioContext may still be
  // suspended when focus/pageshow fires; its statechange listener also retries
  // gain restoration as soon as Web Audio actually becomes running.
  function restoreForegroundBackgroundMusic() {
    restoreAudioGainAfterVisibility();
    if (!document.hidden) syncBackgroundMusicForActiveScreen();
  }
  function resumeAudioAfterVisible(reason) {
    recordBgmDiagnostic("foreground-resume", { reason });
    clearAudioVisibilitySuspendTimer();
    const resumed = resumeAudioContext(reason);
    Promise.resolve(resumed).finally(restoreForegroundBackgroundMusic);
  }
  // iPad silent mode mutes Web Audio (BGM and sound effects) but not <audio>
  // or <video>. Declare this page as media playback so silent mode treats them
  // alike. Browsers without the Audio Session API keep their default behavior.
  function allowAudioInSilentMode() {
    try {
      const session = navigator.audioSession;
      if (session && session.type !== "playback") session.type = "playback";
    } catch (_) { /* Audio setup must never block the app. */ }
  }
  function audioContext() {
    if (!state.audio) {
      state.audio = new (window.AudioContext || window.webkitAudioContext)();
      state.audio.addEventListener?.("statechange", () => {
        recordBgmDiagnostic("audio-context-statechange");
        if (state.audio?.state === "running" && !document.hidden) restoreForegroundBackgroundMusic();
      });
    }
    return state.audio;
  }
  function loadBgmEnabledPreference() {
    try { return localStorage.getItem(bgmConfig.storageKey) !== "false"; } catch (_) { return true; }
  }
  function activeScreenId() {
    return screens.find((screenId) => $(screenId).classList.contains("active")) || null;
  }
  function activeBgmGroup() {
    const group = bgmConfig.screenGroups[activeScreenId()] || null;
    return garageEntryBgmBlocked && group === "collection" ? null : group;
  }
  // Temporary silence is independent of the persistent parent BGM preference.
  let idleBgmSilenced = false;
  let lastIdleInteractionAt = Date.now();
  let lastIdleScreenId = null;
  function isIdleBgmScreen(id = activeScreenId()) {
    return id === "start-screen" || id === "mode-select-screen";
  }
  function silenceBackgroundMusicForIdle() {
    if (idleBgmSilenced) return;
    idleBgmSilenced = true;
    stopBackgroundMusic({ clearDesired: false });
    recordBgmDiagnostic("idle-bgm-silenced");
  }
  function recordIdleBgmInteraction() {
    lastIdleInteractionAt = Date.now();
    if (!idleBgmSilenced) return;
    idleBgmSilenced = false;
    recordBgmDiagnostic("idle-bgm-resume");
    if (state.bgmEnabled && isIdleBgmScreen()) primeBackgroundMusicFromGesture(activeBgmGroup());
  }
  function checkIdleBgmTimeout() {
    const screenId = activeScreenId();
    if (!isIdleBgmScreen(screenId)) {
      lastIdleScreenId = null;
      return;
    }
    if (screenId !== lastIdleScreenId) {
      lastIdleScreenId = screenId;
      if (!idleBgmSilenced) lastIdleInteractionAt = Date.now();
    }
    if (!idleBgmSilenced && Date.now() - lastIdleInteractionAt >= idleBgmTimeoutMs) silenceBackgroundMusicForIdle();
  }
  function bgmTrack(group = state.bgmGroup || state.desiredBgmGroup) {
    return group ? bgmConfig.tracks[group] || null : null;
  }
  function backgroundMusicVolume(group = state.bgmGroup || state.desiredBgmGroup) {
    const track = bgmTrack(group);
    if (!track) return 0;
    return track.normalVolume * (state.bgmDucked ? bgmConfig.rewardDuckMultiplier : 1);
  }
  function bgmLoopBounds(buffer, group) {
    const loop = bgmTrack(group)?.loop;
    const end = loop ? loop.startSeconds + loop.durationSeconds : Infinity;
    return end <= buffer.duration ? { start: loop.startSeconds, end } : detectBgmLoopBounds(buffer);
  }
  function detectBgmLoopBounds(buffer) {
    const sampleRate = buffer.sampleRate;
    const maxTrimSamples = Math.min(Math.floor(sampleRate * 0.35), Math.floor(buffer.length * 0.08));
    const threshold = 0.0015;
    let first = 0, last = buffer.length;
    outerStart:
    for (let i = 0; i < maxTrimSamples; i += 1) {
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        if (Math.abs(buffer.getChannelData(channel)[i]) >= threshold) { first = Math.max(0, i - 32); break outerStart; }
      }
    }
    outerEnd:
    for (let i = buffer.length - 1; i >= buffer.length - maxTrimSamples; i -= 1) {
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        if (Math.abs(buffer.getChannelData(channel)[i]) >= threshold) { last = Math.min(buffer.length, i + 33); break outerEnd; }
      }
    }
    if (last - first < sampleRate) return { start: 0, end: buffer.duration };
    return { start: first / sampleRate, end: last / sampleRate };
  }
  function ensureBackgroundMusic(group = state.desiredBgmGroup) {
    const track = bgmTrack(group);
    if (!track) return Promise.resolve(null);
    if (state.bgmBuffers[group]) return Promise.resolve(state.bgmBuffers[group]);
    if (state.bgmBufferPromises[group]) return state.bgmBufferPromises[group];
    const ctx = audioContext();
    state.bgmBufferPromises[group] = fetch(track.filePath)
      .then((response) => { if (!response.ok) throw new Error(track.filePath); return response.arrayBuffer(); })
      .then((arrayBuffer) => decodeAudio(ctx, arrayBuffer))
      .then((buffer) => { state.bgmBuffers[group] = buffer; return buffer; })
      .catch((error) => {
        // Forget the failed request so the next tap or screen change can retry.
        delete state.bgmBufferPromises[group];
        console.error(`BGM failed to load: ${group}`, error);
        return null;
      });
    return state.bgmBufferPromises[group];
  }
  function ensureBgmGain() {
    if (state.bgmGain) return state.bgmGain;
    const ctx = audioContext();
    const gain = ctx.createGain();
    gain.gain.value = backgroundMusicVolume();
    gain.connect(ctx.destination);
    state.bgmGain = gain;
    return gain;
  }
  function cancelBgmGainAutomation(ctx, gain = state.bgmGain) {
    if (!gain) return;
    const parameter = gain.gain;
    if (typeof parameter.cancelAndHoldAtTime === "function") parameter.cancelAndHoldAtTime(ctx.currentTime);
    else {
      const currentValue = parameter.value;
      parameter.cancelScheduledValues(ctx.currentTime);
      parameter.setValueAtTime(currentValue, ctx.currentTime);
    }
  }
  function clearBgmFadeTimer() {
    if (state.bgmFadeTimer === null) return;
    window.clearTimeout(state.bgmFadeTimer);
    state.bgmFadeTimer = null;
  }
  // Invalidate pending BGM fade callbacks before changing audio lifecycle.
  // Screen changes and background handoff share this cancellation path.
  function invalidateBgmFadeTransition() {
    state.bgmTransitionId += 1;
    clearBgmFadeTimer();
    return state.bgmTransitionId;
  }
  function cancelBgmTransitionForLifecycle() {
    state.bgmRequestId += 1;
    invalidateBgmFadeTransition();
  }
  function disconnectBackgroundMusicSource() {
    const source = state.bgmSource;
    state.bgmSource = null;
    state.bgmGroup = null;
    document.documentElement.dataset.bgmGroup = "";
    if (!source) return;
    try { source.stop(); } catch (_) {}
    try { source.disconnect(); } catch (_) {}
  }
  function startDecodedBackgroundMusic(buffer, group) {
    if (!buffer || !canPlayBackgroundMusic(group) || state.desiredBgmGroup !== group) return;
    if (state.bgmSource && state.bgmGroup === group) return;
    if (state.bgmSource) { transitionBackgroundMusic(group); return; }
    const ctx = audioContext();
    const gain = ensureBgmGain();
    cancelBgmGainAutomation(ctx, gain);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(backgroundMusicVolume(group), ctx.currentTime + bgmConfig.transitionDurationSeconds);
    const source = ctx.createBufferSource();
    const bounds = bgmLoopBounds(buffer, group);
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = bounds.start;
    source.loopEnd = bounds.end;
    source.connect(gain);
    source.onended = () => {
      if (state.bgmSource === source) {
        state.bgmSource = null;
        state.bgmGroup = null;
      }
    };
    state.bgmSource = source;
    state.bgmGroup = group;
    document.documentElement.dataset.bgmGroup = group;
    source.start(0, bounds.start);
  }
  function updateBgmToggleButton() {
    document.querySelectorAll("[data-bgm-toggle]").forEach((button) => {
      button.textContent = state.bgmEnabled ? "🔊" : "🔇";
      button.setAttribute("aria-pressed", String(state.bgmEnabled));
      button.setAttribute("aria-label", state.bgmEnabled ? "BGMをオフにする" : "BGMをオンにする");
    });
  }
  function stopBackgroundMusic({ clearDesired = true } = {}) {
    cancelBgmTransitionForLifecycle();
    if (state.bgmGain) cancelBgmGainAutomation(audioContext());
    disconnectBackgroundMusicSource();
    state.bgmDucked = false;
    if (clearDesired) state.desiredBgmGroup = null;
    if (state.bgmGain) state.bgmGain.gain.value = backgroundMusicVolume();
  }
  function isBgmTransitionObsolete(transitionId) {
    return transitionId !== state.bgmTransitionId || document.hidden || audioMutedForBackground;
  }
  function isBgmStartRequestObsolete(requestId, group) {
    return requestId !== state.bgmRequestId || state.desiredBgmGroup !== group;
  }
  function transitionBackgroundMusic(nextGroup) {
    if (!state.bgmSource || state.bgmGroup === nextGroup) {
      if (nextGroup) startBackgroundMusic(nextGroup);
      return;
    }
    state.bgmRequestId += 1;
    const transitionId = invalidateBgmFadeTransition();
    const ctx = audioContext();
    const gain = ensureBgmGain();
    if (nextGroup) ensureBackgroundMusic(nextGroup);
    cancelBgmGainAutomation(ctx, gain);
    gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + bgmConfig.transitionDurationSeconds);
    state.bgmFadeTimer = window.setTimeout(() => {
      if (isBgmTransitionObsolete(transitionId)) return;
      state.bgmFadeTimer = null;
      disconnectBackgroundMusicSource();
      if (nextGroup && state.desiredBgmGroup === nextGroup && state.bgmEnabled) startBackgroundMusic(nextGroup);
    }, bgmConfig.transitionDurationSeconds * 1000);
  }
  function setBackgroundMusicDucked(ducked) {
    state.bgmDucked = Boolean(ducked);
    if (state.bgmGain) {
      const ctx = audioContext();
      state.bgmGain.gain.cancelScheduledValues(ctx.currentTime);
      state.bgmGain.gain.setTargetAtTime(backgroundMusicVolume(), ctx.currentTime, 0.025);
    }
  }
  function canPlayBackgroundMusic(group = state.desiredBgmGroup) {
    if (document.getElementById("beast-fusion")) return false;
    if (!group || document.hidden || !state.bgmEnabled || idleBgmSilenced || activeBgmGroup() !== group) return false;
    if (group !== "game") return true;
    return (state.phase === "initial" || state.phase === "retry") && Boolean(state.current);
  }
  function startBackgroundMusic(group = state.desiredBgmGroup) {
    if (!backgroundMusicMayLoad) return; // MQ-1: preloadAfterStartup starts the music.
    if (!canPlayBackgroundMusic(group)) return;
    if (state.bgmSource && state.bgmGroup === group) return;
    const requestId = ++state.bgmRequestId;
    setBackgroundMusicDucked(false);
    ensureBackgroundMusic(group).then((buffer) => {
      if (isBgmStartRequestObsolete(requestId, group)) return;
      startDecodedBackgroundMusic(buffer, group);
    });
  }
  function setDesiredBgmGroup(group) {
    const normalized = bgmTrack(group) && !(garageEntryBgmBlocked && group === "collection") ? group : null;
    state.desiredBgmGroup = normalized;
    document.documentElement.dataset.bgmDesiredGroup = normalized || "";
    if (state.bgmSource && state.bgmGroup === normalized && state.bgmFadeTimer !== null) {
      invalidateBgmFadeTransition();
      const ctx = audioContext();
      const gain = ensureBgmGain();
      cancelBgmGainAutomation(ctx, gain);
      gain.gain.linearRampToValueAtTime(backgroundMusicVolume(normalized), ctx.currentTime + bgmConfig.transitionDurationSeconds);
      return;
    }
    if (state.bgmSource && state.bgmGroup !== normalized) { transitionBackgroundMusic(normalized); return; }
    if (!normalized || !state.bgmEnabled || idleBgmSilenced) return;
    startBackgroundMusic(normalized);
  }
  function syncBackgroundMusicForActiveScreen() {
    setDesiredBgmGroup(activeBgmGroup());
  }
  function primeBackgroundMusicFromGesture(group = state.desiredBgmGroup || activeBgmGroup()) {
    if (!state.bgmEnabled || idleBgmSilenced || !group) return;
    if (state.desiredBgmGroup !== group) setDesiredBgmGroup(group);
    audioContext();
    resumeAudioContext();
    startBackgroundMusic(group);
  }
  function setBgmEnabled(enabled) {
    state.bgmEnabled = Boolean(enabled);
    try { localStorage.setItem(bgmConfig.storageKey, String(state.bgmEnabled)); } catch (_) {}
    updateBgmToggleButton();
    if (!state.bgmEnabled) stopBackgroundMusic({ clearDesired: false });
    else {
      idleBgmSilenced = false;
      lastIdleInteractionAt = Date.now();
      primeBackgroundMusicFromGesture(state.desiredBgmGroup || activeBgmGroup());
    }
  }
  function toggleBackgroundMusic() { setBgmEnabled(!state.bgmEnabled); }
  function tone(frequency, start, duration, type = "sine", volume = .17) {
    const ctx = audioContext(), oscillator = ctx.createOscillator(), gain = ctx.createGain();
    oscillator.type = type; oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, ctx.currentTime + start);
    gain.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + start + duration);
    oscillator.connect(gain).connect(ctx.destination); oscillator.start(ctx.currentTime + start); oscillator.stop(ctx.currentTime + start + duration);
  }
  function decodeAudio(ctx, arrayBuffer) { return new Promise((resolve, reject) => ctx.decodeAudioData(arrayBuffer, resolve, reject)); }
  function preloadFanfareSounds() {
    if (state.fanfareSoundsLoading) return state.fanfareSoundsLoading;
    const ctx = audioContext();
    state.fanfareSoundsLoading = Promise.all(fanfareSoundPaths.map(async (path) => {
      const response = await fetch(path); if (!response.ok) throw new Error(path); return decodeAudio(ctx, await response.arrayBuffer());
    })).then((buffers) => { state.fanfareSoundBuffers = buffers; return buffers; }).catch(() => { state.fanfareSoundsLoading = null; return []; });
    return state.fanfareSoundsLoading;
  }
  function preloadStartSound() { state.startSound = new Audio(startSoundPath); state.startSound.preload = "auto"; state.startSound.load(); }
  function playStartSound() { if (!state.startSound) preloadStartSound(); state.startSound.currentTime = 0; state.startSound.play().catch(() => {}); }
  function playIncubatorAchievementSound() {
    try{
      if(document.hidden||audioContext().state!=="running")return;
      // A rising, bright bell arpeggio with soft shimmering overtones;
      // independent of the acquisition fanfare.
      [523.25,659.25,783.99,1046.5,1318.5,1567.98,2093].forEach((hz,n)=>{
        tone(hz,n*.105,.62,"sine",.085);
        tone(hz*2,n*.105+.025,.32,"sine",.022);
      });
      [1046.5,1318.5,1567.98].forEach((hz,n)=>tone(hz,.85+n*.075,.85,"sine",.048));
    }catch(_) {}
  }
  function playFanfareSound() {
    const buffers = state.fanfareSoundBuffers;
    if (buffers.length !== fanfareSoundPaths.length) { preloadFanfareSounds(); tone(660, 0, .15, "sine", .18); tone(880, .16, .3, "sine", .18); return; }
    let index = Math.floor(Math.random() * buffers.length);
    if (buffers.length > 1 && index === state.lastFanfareSoundIndex) index = (index + 1) % buffers.length;
    state.lastFanfareSoundIndex = index;
    const ctx = audioContext(), source = ctx.createBufferSource(), gain = ctx.createGain(), compressor = ctx.createDynamicsCompressor();
    source.buffer = buffers[index]; gain.gain.value = 0.20; compressor.threshold.value = -10; compressor.ratio.value = 4;
    source.connect(gain).connect(compressor).connect(ctx.destination); source.start();
  }
  // Original C-style hybrid pulse: a falling fundamental, a softer
  // second harmonic and a short high-frequency accent. One pulse per orb.
  function playTimeEnergyPulseSound(index) {
    try {
      const ctx = audioContext();
      if (ctx.state !== "running") return;
      const now = ctx.currentTime;
      const shift = 1 + ((index % 5) - 2) * .012;
      const layers = [
        {start:1100*shift,end:760*shift,volume:.13,decay:.09},
        {start:2200*shift,end:1520*shift,volume:.046,decay:.09},
        {start:1600*shift,end:1600*shift,volume:.035,decay:.055}
      ];
      for (const layer of layers) {
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(layer.start,now);
        osc.frequency.linearRampToValueAtTime(layer.end,now+.11);
        gain.gain.setValueAtTime(.0001,now);
        gain.gain.linearRampToValueAtTime(layer.volume,now+.004);
        gain.gain.exponentialRampToValueAtTime(.001,now+layer.decay);
        gain.gain.linearRampToValueAtTime(0,now+.12);
        osc.connect(gain).connect(ctx.destination);
        osc.onended=()=>{osc.disconnect();gain.disconnect();};
        osc.start(now); osc.stop(now+.12);
      }
    } catch (_) { /* Audio failure must never interrupt reward delivery. */ }
  }
  function playSimpleCorrectSound() { tone(880, 0, .12, "sine", .234); tone(1320, .14, .18, "sine", .234); }
  function playWrongSound() { tone(170, 0, .42, "sawtooth", .143); }
  // 数字カード専用の、各カードを押した瞬間の軽い入力フィードバック。
  // 問題クリアや他モードの正誤SEとは分離している。
  function playNumberCardCorrectSound() { tone(620, 0, .12, "sine", .238); tone(880, .065, .12, "sine", .179); }
  function playFinishSound() { tone(523, 0, .14); tone(659, .14, .14); tone(784, .28, .3); }
  function playCollectionEndSound() { tone(660, 0, .22, "sine", .12); tone(523, .2, .24, "sine", .12); tone(392, .4, .35, "sine", .1); }
  let adminResetInProgress = false;
  let gameInitialized = false;
  let parentSettingsProfileId = null;
  let parentSettingsDrafts = new Map();
  function setProfileError(element, message) {
    element.textContent = message || "";
    element.hidden = !message;
  }
  const levelSystem = window.MiqueLevelSystem;
  let pendingLevelCelebration = null;
  let levelFanfareDeferred = false;
  function refreshTopLevel() {
    const ledger = profileStore.getPointLedger();
    const panel = $("top-level-panel");
    panel.hidden = !ledger;
    if (!ledger) return;
    const currentLevel = levelSystem.levelAt(ledger.total);
    $("top-level-value").textContent = `レベル${currentLevel}`;
    $("top-level-title").innerHTML = levelSystem.titleHtml(currentLevel);
    $("top-points-value").textContent = levelSystem.formatPoints(ledger.total);
    $("top-next-level").textContent = currentLevel >= 50
      ? "さいこうレベル！"
      : `つぎのレベルまで あと${(levelSystem.requiredPoints(currentLevel + 1) - ledger.total).toLocaleString("ja-JP")}ポイント`;
  }
  function prepareLevelCelebration() {
    refreshTopLevel();
    if (qaProgressModeEnabled()) return;
    const ledger = profileStore.getPointLedger();
    if (!ledger) return;
    const current = levelSystem.levelAt(ledger.total);
    const previous = profileStore.getLevelAcknowledged();
    const capsulesAdded = profileStore.awardEnergyCapsulesThroughLevel(current);
    // prepareLevelCelebration can run again before a pending popup is opened.
    // Preserve the award notice without granting the item a second time.
    const previousAward = pendingLevelCelebration?.previous === previous && pendingLevelCelebration?.current === current
      ? pendingLevelCelebration.awardedCapsules : 0;
    const awardNoticeCount = capsulesAdded || previousAward;
    const awardLabel = $("level-up-capsule-award");
    awardLabel.hidden = !awardNoticeCount;
    awardLabel.textContent = awardNoticeCount ? "エネルギーカプセル +" + awardNoticeCount + " ゲット！" : "";
    if (previous === null) {
      profileStore.setLevelAcknowledged(current); // First install: existing points are baseline, not a new level-up.
      return;
    }
    if (current <= previous) return;
    pendingLevelCelebration = { previous, current, points: ledger.total, awardedCapsules: awardNoticeCount };
    $("level-up-from").textContent = `レベル${previous}`;
    $("level-up-to").textContent = `レベル${current}`;
    $("level-up-old-title").innerHTML = levelSystem.titleHtml(previous);
    $("level-up-new-title").innerHTML = levelSystem.titleHtml(current);
    $("level-up-points-value").textContent = levelSystem.formatPoints(ledger.total);
    preloadFanfareSounds();
  }
  function openPendingLevelCelebration() {
    if (!pendingLevelCelebration || qaProgressModeEnabled() || !$("level-up-overlay").hidden) return;
    $("level-up-overlay").hidden = false;
    $("level-up-close").focus();
    // Safari may require a gesture before audio; retry on the dismissal gesture.
    levelFanfareDeferred = true;
    preloadFanfareSounds().then(() => {
      if (!pendingLevelCelebration || $("level-up-overlay").hidden) return;
      try {
        const context = audioContext();
        if (context.state === "running") {
          playFanfareSound();
          levelFanfareDeferred = false;
        } else {
          context.resume().then(() => {
            if (context.state === "running" && pendingLevelCelebration && !$("level-up-overlay").hidden && levelFanfareDeferred) {
              playFanfareSound();
              levelFanfareDeferred = false;
            }
          }).catch(() => {});
        }
      } catch (_) {}
    });
  }
  function closeLevelCelebration() {
    if (!pendingLevelCelebration) return;
    if (levelFanfareDeferred) { try { playFanfareSound(); } catch (_) {} }
    try {
      profileStore.setLevelAcknowledged(pendingLevelCelebration.current);
      pendingLevelCelebration = null;
      levelFanfareDeferred = false;
      $("level-up-overlay").hidden = true;
    } catch (error) { console.error("Level notice save failed",error); }
  }
  window.addEventListener("mique-startup-finished", openPendingLevelCelebration);
  function updateActiveProfileUi() {
    const profile = profileStore.getActiveProfile();
    const button = $("profile-switch-button");
    button.hidden = !profile;
    $("active-profile-name").textContent = profile?.displayName || "";
  }
  function renderProfileList() {
    const list = $("profile-list");
    const activeId = profileStore.getActiveProfileId();
    list.replaceChildren();
    profileStore.listProfiles().forEach((profile) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = profile.displayName;
      button.dataset.profileId = profile.profileId;
      button.setAttribute("aria-current", profile.profileId === activeId ? "true" : "false");
      button.addEventListener("click", () => {
        if (profile.profileId === activeId) { $("profile-manager-overlay").hidden = true; return; }
        profileStore.setActiveProfile(profile.profileId);
        window.location.reload();
      });
      list.append(button);
    });
  }
  function openProfileManager() {
    renderProfileList();
    setProfileError($("profile-manager-error"), "");
    $("profile-manager-overlay").hidden = false;
    document.querySelector('#profile-list [aria-current="true"]')?.focus();
  }
  function openAdminPin() {
    $("admin-pin-input").value = "";
    setProfileError($("admin-pin-error"), "");
    $("admin-pin-overlay").hidden = false;
    document.querySelector("[data-admin-pin-digit]")?.focus();
  }

  // 「よもう」と「テスト」は1つにまとめた。どちらかの回数が設定されていれば引き継ぐ（MQ-77）。
  const mergedModeIds = Object.freeze({ "dolch-basic":"dolch-basic-test", "dolch-part2":"dolch-part2-test", "dolch-part3":"dolch-part3-test" });
  function parentModeSetting(settings, modeId) {
    const own = storedModeSetting(settings, modeId);
    if (!mergedModeIds[modeId]) return own;
    const target = Math.max(own.target, storedModeSetting(settings, mergedModeIds[modeId]).target);
    return { ...own, enabled:target > 0, target };
  }
  function storedModeSetting(settings, modeId) {
    const legacyPhonicsSetting = modeId.startsWith("phonics-part-")
      && settings.dailyTargetCounts?.[modeId] === undefined
      && settings.enabledModes?.[modeId] === undefined;
    const settingsKey = legacyPhonicsSetting ? "phonics" : modeId;
    const storedEnergy = settings.energyMultipliers?.[settingsKey];
    const energy = parentEnergyLevels.some((level) => level.id === storedEnergy) ? storedEnergy : "medium";
    const rawTarget = Number(settings.dailyTargetCounts?.[settingsKey]);
    const hasStoredTarget = Number.isInteger(rawTarget);
    // Newly introduced modes must not silently add a daily requirement to existing children.
    const newModeUnconfigured = (modeId === "addition1" || modeId === "addition2" || modeId === "subtraction1" || modeId === "subtraction2" || modeId === "subtraction" || modeId === "multiplication3x2" || modeId === "multiplication2x2-zero" || modeId === "phonics-words" || modeId === "dolch-basic" || modeId === "dolch-part2" || modeId === "dolch-part3" || modeId === "dolch-part2-test" || modeId === "dolch-part3-test" || modeId === "english-talk-part1")
      && settings.enabledModes?.[settingsKey] === undefined;
    const target = hasStoredTarget
      ? Math.max(0, Math.min(9, rawTarget))
      : settings.enabledModes?.[settingsKey] === false || newModeUnconfigured ? 0 : 1;
    return { enabled: target > 0, energy, target };
  }

  function cloneParentSettings(settings) {
    return JSON.parse(JSON.stringify(settings || { enabledModes:{}, energyMultipliers:{}, dailyTargetCounts:{} }));
  }

  function initializeParentSettingsDrafts() {
    parentSettingsDrafts = new Map();
    profileStore.listProfiles().forEach((profile) => {
      parentSettingsDrafts.set(profile.profileId, cloneParentSettings(profileStore.getProfileLearningSettings(profile.profileId)));
    });
  }

  function parentDraftForProfile(profileId) {
    if (!profileId) return null;
    if (!parentSettingsDrafts.has(profileId)) {
      parentSettingsDrafts.set(profileId, cloneParentSettings(profileStore.getProfileLearningSettings(profileId)));
    }
    return parentSettingsDrafts.get(profileId);
  }

  function renderParentProfileTabs() {
    const profiles = profileStore.listProfiles();
    const activeId = profileStore.getActiveProfileId();
    if (!parentSettingsProfileId || !profiles.some((profile) => profile.profileId === parentSettingsProfileId)) {
      parentSettingsProfileId = profiles.some((profile) => profile.profileId === activeId) ? activeId : profiles[0]?.profileId || null;
    }
    const tabs = $("parent-profile-tabs");
    tabs.replaceChildren();
    profiles.forEach((profile) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = profile.displayName;
      button.dataset.profileId = profile.profileId;
      const selected = profile.profileId === parentSettingsProfileId;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
      button.addEventListener("click", () => {
        parentSettingsProfileId = profile.profileId;
        $("parent-collection-reset-status").textContent = "";
        renderParentProfileTabs();
        renderParentModeSettings();
        renderParentFreePlaySettings();
      });
      tabs.append(button);
    });
  }

  function renderParentModeSettings() {
    const container = $("parent-mode-settings");
    container.replaceChildren();
    if (!parentSettingsProfileId) return;
    const settings = parentDraftForProfile(parentSettingsProfileId);
    parentModeDefinitions.forEach((mode) => {
      const current = parentModeSetting(settings, mode.id);
      const row = document.createElement("div");
      row.className = "parent-mode-row";
      row.dataset.mode = mode.id;
      row.classList.toggle("is-off", !current.enabled);

      const name = document.createElement("div");
      name.className = "parent-mode-name";
      const strong = document.createElement("strong");
      strong.textContent = mode.label;
      name.append(strong);
      if (mode.detail) {
        const small = document.createElement("small");
        const graduated = wordLessonParts[mode.id] && window.MQWordLesson.isGraduated(parentSettingsProfileId, wordLessonParts[mode.id]);
        small.textContent = mode.detail + (graduated ? "　そつぎょう！" : "");
        name.append(small);
      }

      const target = document.createElement("div");
      target.className = "parent-target-control";
      const minus = document.createElement("button");
      minus.type = "button";
      minus.textContent = "−";
      minus.setAttribute("aria-label", mode.label + "の目標回数を減らす");
      minus.disabled = current.target <= 0;
      const value = document.createElement("strong");
      value.textContent = current.target === 0 ? "OFF" : current.target + "回";
      const plus = document.createElement("button");
      plus.type = "button";
      plus.textContent = "＋";
      plus.setAttribute("aria-label", mode.label + "の目標回数を増やす");
      plus.disabled = current.target >= 9;
      minus.addEventListener("click", () => changeParentTarget(mode.id, -1));
      plus.addEventListener("click", () => changeParentTarget(mode.id, 1));
      target.append(minus, value, plus);

      const energy = document.createElement("div");
      energy.className = "parent-energy-options";
      energy.classList.toggle("disabled", Boolean(mode.energyDisabled));
      energy.setAttribute("aria-label", mode.label + "のエネルギー");
      if (mode.energyDisabled) {
        const unavailable = document.createElement("span");
        unavailable.className = "parent-energy-unavailable";
        unavailable.textContent = "なし";
        energy.append(unavailable);
      } else {
        parentEnergyLevels.forEach((level) => {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = level.label;
          button.dataset.energy = level.id;
          button.disabled = !current.enabled;
          const selected = current.energy === level.id;
          button.classList.toggle("selected", selected);
          button.setAttribute("aria-pressed", String(selected));
          button.addEventListener("click", () => setParentEnergy(mode.id, level.id));
          energy.append(button);
        });
      }

      row.append(name, target, energy);
      container.append(row);
    });
  }

  function renderParentFreePlaySettings() {
    const settings = parentDraftForProfile(parentSettingsProfileId);
    const enabled = settings?.freePlayEnabled === true;
    const energyMode = settings?.freePlayEnergyMode === "almost-zero" ? "almost-zero" : "normal";
    const toggle = $("parent-free-play-toggle");
    toggle.setAttribute("aria-checked", String(enabled));
    toggle.querySelector("span").textContent = enabled ? "ON" : "選択";
    $("qa-scenarios").hidden = !enabled;
    const options = $("parent-free-play-energy");
    options.hidden = !enabled;
    options.querySelectorAll("[data-free-play-energy]").forEach((button) => {
      const selected = button.dataset.freePlayEnergy === energyMode;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  function updateParentDraftModeSetting(modeId, updater) {
    if (!parentSettingsProfileId) return;
    const settings = parentDraftForProfile(parentSettingsProfileId);
    const current = parentModeSetting(settings, modeId);
    const next = updater(current);
    for (const id of [modeId, mergedModeIds[modeId]].filter(Boolean)) {
      settings.enabledModes[id] = next.target > 0;
      settings.energyMultipliers[id] = next.energy;
      settings.dailyTargetCounts[id] = next.target;
    }
    renderParentModeSettings();
  }

  function setParentEnergy(modeId, energy) {
    if (!parentEnergyLevels.some((level) => level.id === energy)) return;
    updateParentDraftModeSetting(modeId, (current) => ({ ...current, energy }));
  }

  function changeParentTarget(modeId, delta) {
    updateParentDraftModeSetting(modeId, (current) => ({
      ...current,
      target: Math.max(0, Math.min(9, current.target + delta))
    }));
  }

  function setAllParentTargetsToZero() {
    if (!parentSettingsProfileId) return;
    const settings = parentDraftForProfile(parentSettingsProfileId);
    // Explicit zeros override default targets and legacy shared phonics settings.
    for (const mode of parentModeDefinitions) {
      settings.dailyTargetCounts[mode.id] = 0;
      settings.enabledModes[mode.id] = false;
      if (!mergedModeIds[mode.id]) continue;
      settings.dailyTargetCounts[mergedModeIds[mode.id]] = 0;
      settings.enabledModes[mergedModeIds[mode.id]] = false;
    }
    renderParentModeSettings();
  }

  function saveParentSettings() {
    parentSettingsDrafts.forEach((settings, profileId) => {
      profileStore.setProfileLearningSettings(profileId, settings);
    });
    closeParentSettings();
    // Recalculate completed / remaining counts against the newly saved goals.
    // In particular, raising a completed goal by one must show 「あと1回」.
    renderModeSelectMission();
  }

  function openParentPin() {
    $("parent-pin-input").value = "";
    setProfileError($("parent-pin-error"), "");
    $("parent-pin-overlay").hidden = false;
    document.querySelector("[data-parent-pin-digit]")?.focus();
  }

  function submitParentPin() {
    const input = $("parent-pin-input");
    const pin = input.value;
    if (!/^\d{4}$/.test(pin)) return;
    if (pin !== parentPin) {
      setProfileError($("parent-pin-error"), "PINがちがいます。");
      input.value = "";
      document.querySelector("[data-parent-pin-digit]")?.focus();
      return;
    }
    setProfileError($("parent-pin-error"), "");
    $("parent-pin-overlay").hidden = true;
    openParentSettings();
  }

  function appendParentPinDigit(digit) {
    const input = $("parent-pin-input");
    if (input.value.length >= 4) return;
    input.value += digit;
    setProfileError($("parent-pin-error"), "");
    if (input.value.length === 4) submitParentPin();
  }

  function closeParentPin() {
    $("parent-pin-overlay").hidden = true;
    $("parent-settings-button").focus();
  }

  function openParentSettings() {
    $("parent-collection-reset-status").textContent = "";
    parentSettingsProfileId = profileStore.getActiveProfileId() || profileStore.listProfiles()[0]?.profileId || null;
    initializeParentSettingsDrafts();
    renderParentProfileTabs();
    renderParentModeSettings();
    renderParentFreePlaySettings();
    $("parent-settings-overlay").hidden = false;
    $("parent-settings-close").focus();
  }

  function closeParentSettings() {
    $("parent-settings-overlay").hidden = true;
    parentSettingsDrafts = new Map();
    $("parent-settings-button").focus();
  }

  async function reloadApplication() {
    const button = $("top-reload-button");
    if (button.disabled) return;
    button.disabled = true;
    button.setAttribute("aria-label", "再読み込み中");
    try {
      const registration = await navigator.serviceWorker?.getRegistration?.();
      await registration?.update?.();
    } catch (error) {
      console.warn("PWA update check failed; reloading current app", error);
    }
    window.location.reload();
  }
  function submitAdminPin() {
    const input = $("admin-pin-input");
    const pin = input.value;
    if (!/^\d{4}$/.test(pin)) return;
    if (pin !== adminPin) {
      setProfileError($("admin-pin-error"), "PINがちがいます。");
      input.value = "";
      document.querySelector("[data-admin-pin-digit]")?.focus();
      return;
    }
    setProfileError($("admin-pin-error"), "");
    $("admin-pin-overlay").hidden = true;
    openAdminPanel();
  }
  function appendAdminPinDigit(digit) {
    const input = $("admin-pin-input");
    if (input.value.length >= 4) return;
    input.value += digit;
    setProfileError($("admin-pin-error"), "");
    if (input.value.length === 4) submitAdminPin();
  }
  function closeAdminPin() {
    $("admin-pin-overlay").hidden = true;
    $("admin-settings-button").focus();
  }
  function setAdminActionStatus(message) {
    const status = $("admin-action-status");
    status.textContent = message || "";
    status.hidden = !message;
  }
  function openAdminPanel() {
    updateAdminQaToggle();
    updateAdminViewportDiagnosticsToggle();
    setAdminActionStatus("");
    $("admin-panel-overlay").hidden = false;
    $("admin-qa-toggle").focus();
  }
  function openPointsDiagnostics() {
    const active = profileStore.getActiveProfile();
    const ledger = profileStore.getPointLedger();
    $("admin-points-profile").textContent = active ? `プレイヤー：${active.displayName}` : "プレイヤーが見つかりません";
    const isQaPreview = qaProgressModeEnabled();
    const snapshot = Array.isArray(active?.progress?.rewardProgressPhase1) ? active.progress.rewardProgressPhase1 : [];
    const referenceTotal = snapshot.reduce((sum, progress) => sum + profileStore.calculateVehiclePointValue(progress), 0);
    $("admin-points-total").textContent = isQaPreview
      ? `QAテスト参考合計：${referenceTotal.toLocaleString("ja-JP")} pt（仮データ・未加算）`
      : ledger ? `確定済み累計：${ledger.total.toLocaleString("ja-JP")} pt` : "ポイント台帳未作成";
    $("admin-points-qa-note").hidden = !isQaPreview;
    $("admin-points-migration").textContent = ledger
      ? `初回移行：${ledger.initialPoints.toLocaleString("ja-JP")} pt ／ 記録イベント数（保持分）：${ledger.recentEvents?.length || 0}`
      : "このプレイヤーにはまだ累計ポイント記録がありません";
    const rows = $("admin-points-rows");
    rows.replaceChildren();
    vehicles.forEach((vehicle, index) => {
      const state = snapshot[index] || emptyVehicleProgress();
      const tr = document.createElement("tr");
      const cells = [vehicle.nameJa,
        !state.discovered ? "未発見" : isFused(state) ? "ビーストモード・エネルギー" + activeEnergy(state) + "/1000" : state.hatched ? window.BuddyHatch.get(index).name + "・エネルギー" + activeEnergy(state) + "/300" : state.egg ? `たまご・エネルギー${state.energy}/200` : state.masterMedal ? `メダル・エネルギー${state.energy}/500`
          : !state.friendly ? `ハート${state.friendship}/5` : `段階${state.stage}・エネルギー${state.energy}/${requiredEnergyForProgress(state)}`,
        String(profileStore.calculateVehiclePointValue(state))];
      cells.forEach((value) => { const td = document.createElement("td"); td.textContent = value; tr.appendChild(td); });
      rows.appendChild(tr);
    });
    $("admin-panel-overlay").hidden = true;
    $("admin-points-overlay").hidden = false;
    $("admin-points-close").focus();
  }
  function closePointsDiagnostics() {
    $("admin-points-overlay").hidden = true;
    $("admin-panel-overlay").hidden = false;
    $("admin-points-open").focus();
  }
  function closeAdminPanel() {
    $("admin-panel-overlay").hidden = true;
    setAdminActionStatus("");
    $("admin-settings-button").focus();
  }
  function reenableTopCollectionForActiveProfile() {
    try {
      if (!parentSettingsProfileId) return;
      profileStore.setTopCollectionLastUsedJst(null, parentSettingsProfileId);
      if (parentSettingsProfileId === profileStore.getActiveProfileId()) {
        state.collectionUsed = false;
        updateTopCollectionButton();
      }
      $("parent-collection-reset-status").textContent = "このプレイヤーは、今日もう一度コレクションを見られます。";
    } catch (error) {
      console.error("Collection daily reset failed", error);
      $("parent-collection-reset-status").textContent = "コレクションの利用状態をリセットできませんでした。";
    }
  }
  function reenableOpeningMovieForActiveProfile() {
    try {
      profileStore.setOpeningMovieLastPlayedJst(null);
      setAdminActionStatus("このプレイヤーの開始時ムービー再生済み状態をリセットしました。");
    } catch (error) {
      console.error("Opening movie daily reset failed", error);
      setAdminActionStatus("開始時ムービーの利用状態をリセットできませんでした。");
    }
  }
  function initializeGameForActiveProfile() {
    if (gameInitialized) return;
    gameInitialized = true;
    updateActiveProfileUi();
    const previewQaInitialVehicleIndex = seedPreviewQaProgressPreset();
    loadRewardProgress();
    if (!qaProgressModeEnabled()) profileStore.initializePointLedger(state.rewardProgress);
    prepareLevelCelebration();
    loadRecentVehicles();
    state.previewQaInitialVehicleIndex = previewQaInitialVehicleIndex;
    setNeutralBackground();
    prepareInitialVehicle();
    updateTopCollectionButton();
    schedulePlayStageSize("initial");
  }
  function beginProfileExperience() {
    if (profileStore.listProfiles().length) {
      profileStore.ensureActiveProfile();
      initializeGameForActiveProfile();
      return;
    }
    const hasLegacyData = profileStore.hasLegacyChildData();
    $("profile-setup-message").textContent = hasLegacyData
      ? "いままでのきろくを、このプレイヤーにひきつぎます"
      : "なまえをいれてね";
    $("profile-setup-overlay").hidden = false;
    $("profile-setup-name").focus();
  }
  function closeAdminResetConfirm() {
    if (adminResetInProgress) return;
    $("admin-reset-confirm-overlay").hidden = true;
    $("admin-reset-button").focus();
  }
  function resetActiveProfileFromAdmin() {
    if (adminResetInProgress) return;
    adminResetInProgress = true;
    $("admin-reset-confirm").disabled = true;
    $("admin-reset-cancel").disabled = true;
    try {
      profileStore.resetActiveProfileData();
      profileStore.setActiveQaState({});
    } catch (error) {
      console.error("Active profile data reset failed", error);
      adminResetInProgress = false;
      $("admin-reset-confirm").disabled = false;
      $("admin-reset-cancel").disabled = false;
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.delete("qa");
    url.searchParams.delete("reset");
    window.location.assign(url.toString());
  }

  setupVisualDiagnostics();
  setupViewportDiagnostics();
  // Set before the first AudioContext or media element starts playing.
  allowAudioInSilentMode();
  window.MQEnglishVoice.connect(audioContext);
  setupBgmDiagnostics();
  state.bgmEnabled = loadBgmEnabledPreference();
  updateBgmToggleButton();
  syncBackgroundMusicForActiveScreen();
  updateVersionLabelWithPreviewMetadata();
  beginProfileExperience();
  whenStartupFinished(() => { void preloadAfterStartup(); });
  window.setInterval(updateTopCollectionButton, 60000);
  window.setInterval(checkIdleBgmTimeout, 1000);
  // Shared five-minute, user-input-based timeout across every activity screen.
  // Automated speech, videos, timers, and screen transitions never count as input.
  let lastModeInputAt = Date.now();
  let wasOnActivityScreen = false;
  function isActivityScreen(id = activeScreenId()) {
    return Boolean(id && id !== "start-screen" && id !== "mode-select-screen");
  }
  function recordModeInput() {
    lastModeInputAt = Date.now();
  }
  function checkAllModeIdleTimeout() {
    const active = isActivityScreen();
    if (!active) {
      wasOnActivityScreen = false;
      return;
    }
    if (!wasOnActivityScreen) {
      wasOnActivityScreen = true;
      lastModeInputAt = Date.now();
      return;
    }
    if (Date.now() - lastModeInputAt < questionTimeoutMs) return;
    lastModeInputAt = Date.now();
    // Invalidate in-flight lesson artwork before it can reopen an abandoned mode.
    ++visualRequestId;
    closeLessonQuitConfirmation();
    if (["word-lesson-screen", "dolch-test-screen"].includes(activeScreenId())) window.MQWordLesson?.quit();
    if (activeScreenId() === "phonics-words-screen") window.MQPhonicsWords?.quit();
    if (activeScreenId() === "english-talk-screen") window.MQEnglishTalk?.quit();
    stopAndDestroyPhonicsYoutube();
    phonicsYoutube.activeModeId = null;
    clearPhonicsIntroTimer();
    clearPhonicsCountdown();
    cancelDailyMissionAttempt();
    discardRoundTransaction();
    endToStart();
    silenceBackgroundMusicForIdle();
  }
  window.setInterval(checkAllModeIdleTimeout, 1000);
  document.addEventListener("pointerdown", recordModeInput, { passive:true });
  document.addEventListener("touchstart", recordModeInput, { passive:true });
  document.addEventListener("keydown", recordModeInput);

  window.addEventListener("resize", () => {
    recordViewportDiagnostic("window.resize");
    schedulePlayStageSize("resize");
    scheduleViewportOrientationRecovery("resize");
  });
  window.addEventListener("resize", scheduleCollectionStageSize);
  window.addEventListener("pageshow", (event) => {
    recordViewportDiagnostic("pageshow", { persisted: Boolean(event.persisted) });
    resumeAudioAfterVisible("pageshow");
    syncBackgroundMusicForActiveScreen();
    if (!recoverAbnormalPwaZoom("pageshow")) schedulePlayStageSize("pageshow");
    scheduleViewportOrientationRecovery("pageshow");
  });
  window.addEventListener("pageshow", scheduleCollectionStageSize);
  window.addEventListener("pagehide", (event) => {
    recordViewportDiagnostic("pagehide", { persisted: Boolean(event.persisted) });
    // Do not stop/disconnect the BufferSource during iOS app handoff.
    // An abrupt source.stop() here can create a short click/beep before the OS
    // suspends Web Audio. Reuse the same short fade+suspend path as blur.
    suspendAudioForBackground("pagehide", { requireHidden: false, fadeMs: 24, suspendDelayMs: 40 });
    pausePhonicsYoutubeForLifecycle();
  });
  // Capture before global gesture/BGM listeners and before any card hit handlers.
  for (const type of ["pointerdown","pointermove","pointerup","pointercancel","touchstart","touchmove","touchend","touchcancel","mousedown","mousemove","mouseup","click","dblclick","contextmenu","wheel","gesturestart","gesturechange","gestureend","keydown","keyup"]) {
    window.addEventListener(type, blockRewardScreenInput, { capture:true, passive:false });
  }
  window.addEventListener("pointerdown", () => primeBackgroundMusicFromGesture(), { capture: true, passive: true });
  window.addEventListener("touchstart", () => primeBackgroundMusicFromGesture(), { capture: true, passive: true });
  // Touch activation on WebKit can arrive at release, not at touchstart.
  // Retry synchronously within the trusted gesture, without requiring a game sound.
  window.addEventListener("pointerup", event => {
    if (event.isTrusted && event.pointerType !== "mouse") primeBackgroundMusicFromGesture();
  }, { capture: true, passive: true });
  window.addEventListener("touchend", event => {
    if (event.isTrusted) primeBackgroundMusicFromGesture();
  }, { capture: true, passive: true });
  window.addEventListener("click", event => {
    if (event.isTrusted) primeBackgroundMusicFromGesture();
  }, { capture: true, passive: true });
  window.addEventListener("keydown", () => primeBackgroundMusicFromGesture(), { capture: true });
  window.addEventListener("orientationchange", () => {
    recordViewportDiagnostic("orientationchange");
    schedulePlayStageSize("orientationchange");
    scheduleViewportOrientationRecovery("orientationchange");
  });
  window.visualViewport?.addEventListener("resize", () => {
    recordViewportDiagnostic("visualViewport.resize");
    if (!recoverAbnormalPwaZoom("visualViewport.resize")) schedulePlayStageSize("visualViewport.resize");
    scheduleViewportOrientationRecovery("visualViewport.resize");
  });
  window.visualViewport?.addEventListener("scroll", () => recordViewportDiagnostic("visualViewport.scroll"));
  $("start-button").addEventListener("click", openModeSelect); $("mode-select-back").addEventListener("click", () => showFixedScreenWhenReady("start-screen"));
  parentModeDefinitions.forEach((mode) => $("mode-select-" + mode.button).addEventListener("click", () => modeLaunchers[mode.start](mode)));
  $("phonics-intro-start").addEventListener("click", startPhonicsFromIntroGesture); $("phonics-intro-back").addEventListener("click", leavePhonicsIntro); $("phonics-youtube-start").addEventListener("click", startPhonicsYoutubeFromGesture); $("phonics-youtube-back").addEventListener("click", () => openPhonicsYoutubeConfirm("quit")); $("phonics-youtube-end").addEventListener("click", pressPhonicsYoutubeEnd);
  $("phonics-youtube-confirm-stay").addEventListener("click", closePhonicsYoutubeConfirm);
  $("phonics-youtube-confirm-leave").addEventListener("click", leaveFromPhonicsYoutubeConfirm); $("again-button").addEventListener("click", () => {
    stopResultTimer();
    const mode = state.mode || "normal";
    if (!isModeAvailableForMission(mode)) { renderModeSelectMission(); showFixedScreenWhenReady("mode-select-screen"); return; }
    primeBackgroundMusicFromGesture("game"); beginRound(mode);
  });
  $("wrong-answer-next").addEventListener("click", () => wrongAnswerReview?.finish?.());
  $("top-collection-button").addEventListener("click", openTopCollection);
  $("finish-button").addEventListener("click", endToModeSelect); $("quit-button").addEventListener("click", openQuitConfirmation); $("bgm-toggle-button").addEventListener("click", toggleBackgroundMusic);
  $("collection-button").addEventListener("click", openCollection); $("collection-exit").addEventListener("click", exitCollection);
  $("collection-back").addEventListener("click", goBackInCollection);
  $("collection-item-button").addEventListener("click", openCapsuleInventory);
  $("collection-item-back").addEventListener("click", closeCapsuleInventory);
  $("collection-item-exit").addEventListener("click", exitCollection);
  $("collection-item-use").addEventListener("click", startCapsuleSelection);
  $("collection-item-select-start").addEventListener("click", beginCapsuleVehicleChoice);
  $("collection-item-cancel").addEventListener("click", cancelCapsuleSelection);
  $("admin-settings-button").addEventListener("click", openAdminPin);
  $("parent-settings-button").addEventListener("click", openParentPin);
  $("top-reload-button").addEventListener("click", reloadApplication);
  $("parent-pin-form").addEventListener("submit", (event) => event.preventDefault());
  document.querySelectorAll("[data-parent-pin-digit]").forEach((button) => button.addEventListener("click", () => appendParentPinDigit(button.dataset.parentPinDigit)));
  $("parent-pin-clear").addEventListener("click", () => {
    $("parent-pin-input").value = "";
    setProfileError($("parent-pin-error"), "");
  });
  $("parent-pin-backspace").addEventListener("click", () => {
    $("parent-pin-input").value = $("parent-pin-input").value.slice(0, -1);
    setProfileError($("parent-pin-error"), "");
  });
  $("parent-pin-cancel").addEventListener("click", closeParentPin);
  $("parent-settings-close").addEventListener("click", closeParentSettings);
  $("parent-settings-cancel").addEventListener("click", closeParentSettings);
  $("parent-all-modes-off").addEventListener("click", setAllParentTargetsToZero);
  $("parent-settings-save").addEventListener("click", saveParentSettings);
  $("admin-pin-form").addEventListener("submit", (event) => event.preventDefault());
  document.querySelectorAll("[data-admin-pin-digit]").forEach((button) => button.addEventListener("click", () => appendAdminPinDigit(button.dataset.adminPinDigit)));
  $("admin-pin-clear").addEventListener("click", () => {
    $("admin-pin-input").value = "";
    setProfileError($("admin-pin-error"), "");
  });
  $("admin-pin-backspace").addEventListener("click", () => {
    $("admin-pin-input").value = $("admin-pin-input").value.slice(0, -1);
    setProfileError($("admin-pin-error"), "");
  });
  $("admin-pin-cancel").addEventListener("click", closeAdminPin);
  $("admin-panel-close").addEventListener("click", closeAdminPanel);
  $("admin-points-open").addEventListener("click", openPointsDiagnostics);
  $("admin-points-close").addEventListener("click", closePointsDiagnostics);
  $("admin-qa-toggle").addEventListener("click", toggleQaProgressMode);
  setupTimeEnergyQaControls();
  $("parent-free-play-toggle").addEventListener("click", () => {
    const settings = parentDraftForProfile(parentSettingsProfileId);
    if (!settings) return;
    settings.freePlayEnabled = settings.freePlayEnabled === false;
    renderParentFreePlaySettings();
  });
  document.querySelectorAll("[data-free-play-energy]").forEach((button) => button.addEventListener("click", () => {
    const settings = parentDraftForProfile(parentSettingsProfileId);
    if (!settings) return;
    settings.freePlayEnergyMode = button.dataset.freePlayEnergy;
    renderParentFreePlaySettings();
  }));
  $("admin-viewport-diagnostics-toggle").addEventListener("click", toggleViewportDiagnostics);
  $("admin-bgm-diagnostics-toggle").addEventListener("click", toggleBgmDiagnostics);
  $("parent-reenable-collection").addEventListener("click", reenableTopCollectionForActiveProfile);
  $("admin-reenable-opening-movie").addEventListener("click", reenableOpeningMovieForActiveProfile);
  $("admin-reset-button").addEventListener("click", () => { $("admin-reset-confirm-overlay").hidden = false; $("admin-reset-cancel").focus(); });
  $("admin-reset-cancel").addEventListener("click", closeAdminResetConfirm);
  $("admin-reset-confirm").addEventListener("click", resetActiveProfileFromAdmin);
  $("level-up-close").addEventListener("click", closeLevelCelebration);
  $("profile-switch-button").addEventListener("click", openProfileManager);
  $("profile-manager-close").addEventListener("click", () => { $("profile-manager-overlay").hidden = true; });
  // Only taps on the backdrop dismiss a dialog; taps within its card never do.
  // Dismiss every nested dialog so the app returns to the underlying top screen.
  const dismissibleOverlays = [
    "profile-manager-overlay", "admin-pin-overlay", "parent-pin-overlay",
    "admin-panel-overlay", "parent-settings-overlay",
    "admin-points-overlay", "admin-reset-confirm-overlay"
  ];
  dismissibleOverlays.forEach((id) => {
    $(id).addEventListener("click", (event) => {
      if (event.target !== event.currentTarget || adminResetInProgress) return;
      if (!$("parent-settings-overlay").hidden) closeParentSettings();
      if (!$("parent-pin-overlay").hidden) closeParentPin();
      if (!$("admin-reset-confirm-overlay").hidden) closeAdminResetConfirm();
      if (!$("admin-points-overlay").hidden) closePointsDiagnostics();
      if (!$("admin-panel-overlay").hidden) closeAdminPanel();
      if (!$("admin-pin-overlay").hidden) closeAdminPin();
      $("profile-manager-overlay").hidden = true;
    });
  });
  const createNewPlayer = (name, store = profileStore) => store.createProfile(name, { initialModeIds:parentModeDefinitions.filter(mode => !["addition1","addition2","subtraction1","subtraction2"].includes(mode.id)).map(mode => mode.id) });
  window.MQCreatePlayer = createNewPlayer; // family-account.js が同じ初期設定で使う
  $("profile-setup-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = $("profile-setup-name").value;
    try {
      if (profileStore.hasLegacyChildData()) profileStore.migrateLegacyProfile(name);
      else createNewPlayer(name);
      setProfileError($("profile-setup-error"), "");
      $("profile-setup-overlay").hidden = true;
      initializeGameForActiveProfile();
    } catch (error) {
      console.error("Profile setup failed", error);
      setProfileError($("profile-setup-error"), "プロフィールを作れませんでした。もう一度ためしてください。");
    }
  });
  $("profile-add-form").addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      createNewPlayer($("profile-add-name").value);
      window.location.reload();
    } catch (error) {
      console.error("Profile creation failed", error);
      setProfileError($("profile-manager-error"), "プロフィールを作れませんでした。なまえを確認してください。");
    }
  });
  $("phonics-reward-intro-cancel").addEventListener("click", cancelPhonicsRewardSelection);
  $("phonics-reward-intro-continue").addEventListener("click", startPhonicsRewardVehicleSelection);
  $("phonics-grow-cancel").addEventListener("click", closePhonicsGrowConfirm);
  $("phonics-grow-accept").addEventListener("click", () => {
    if (rewardCardsLocked()) return;
    const index=state.phonicsRewardSelectedVehicleIndex;
    if (timeEnergySelecting || questBonusSelecting) {
      selectDailyBonusVehicle(index);
      return;
    }
    applyPhonicsRewardGrowth(index,openNormalCollectionAfterPhonicsReward);
  });
  $("collection-exit-no").addEventListener("click", closeCollectionExit);
  $("collection-exit-yes").addEventListener("click", () => { $("collection-exit-confirm").hidden = true; acknowledgeCollectionCategoryTabs(); endToModeSelect(); });
  document.querySelectorAll(".category-button").forEach((button) => button.addEventListener("click", () => {
    const category = button.dataset.category;
    setCollectionCategory(category);
    sizeCollectionStage();
    showScreen("collection-screen");
  }));
  $("collection-series-prev").addEventListener("click", () => {
    setCollectionCategoryPage(state.collectionCategoryPage - 1);
  });
  $("collection-series-next").addEventListener("click", () => {
    setCollectionCategoryPage(state.collectionCategoryPage + 1);
  });
  const collectionDragScene = $("collection-category-scene");
  collectionDragScene.addEventListener("pointerdown", beginCollectionDrag);
  collectionDragScene.addEventListener("pointermove", moveCollectionDrag, { passive:false });
  collectionDragScene.addEventListener("pointerup", finishCollectionDrag, true);
  collectionDragScene.addEventListener("pointercancel", () => { cancelCollectionDrag({ restore:true }); state.collectionSwipeStartX = null; });
  collectionDragScene.addEventListener("lostpointercapture", () => cancelCollectionDrag({ restore:true }));
  collectionDragScene.addEventListener("contextmenu", event => { if (event.target.closest(".collection-scene-item")) event.preventDefault(); });
  collectionDragScene.addEventListener("click", event => {
    if (suppressCollectionClick) { suppressCollectionClick = false; event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);
  window.addEventListener("blur", () => cancelCollectionDrag({ restore:true }));
  document.addEventListener("visibilitychange", () => { if (document.hidden) cancelCollectionDrag({ restore:true }); });
  $("collection-category-scene").addEventListener("pointerdown", (event) => {
    if (collectionCategoryPageCount(state.collectionCategory) > 1) state.collectionSwipeStartX = event.clientX;
  });
  $("collection-category-scene").addEventListener("pointerup", (event) => {
    if (state.collectionSwipeStartX === null || collectionCategoryPageCount(state.collectionCategory) < 2) return;
    const deltaX = event.clientX - state.collectionSwipeStartX;
    state.collectionSwipeStartX = null;
    if (Math.abs(deltaX) < 70) return;
    suppressCollectionClick=true;
    cancelCharacterInfoTap();
    setCollectionCategoryPage(deltaX < 0 ? state.collectionCategoryPage + 1 : state.collectionCategoryPage - 1);
  });
  attachDetailCategoryLink(document.querySelector(".detail-slot-vehicle"), "vehicle");
  attachDetailCategoryLink(document.querySelector(".detail-slot-robot"), "robot");
  attachDetailCategoryLink(document.querySelector(".detail-slot-super"), "super-robot");
  attachDetailCategoryLink($("detail-master-medal-display"), "medal");
  document.querySelectorAll("[data-detail-mode]").forEach((button) => button.addEventListener("click", () => { void setDetailMode(button.dataset.detailMode); }));
  $("detail-prev").addEventListener("click", () => moveVehicleDetail(-1));
  $("detail-next").addEventListener("click", () => moveVehicleDetail(1));
  $("detail-exit").addEventListener("click", exitCollection);
  $("detail-back").addEventListener("click", goBackInCollection);
  document.querySelectorAll(".number-key").forEach((button) => button.addEventListener("click", () => inputNumber(button.dataset.number)));
  document.querySelectorAll(".counting-key").forEach((button) => button.addEventListener("click", () => inputCountingAnswer(Number(button.dataset.countingNumber))));
  $("clear-key").addEventListener("click", clearInput); $("long-division-skip-key").addEventListener("click", skipLongDivisionSlot); $("remainder-key").addEventListener("click", chooseRemainder); $("no-remainder-key").addEventListener("click", chooseNoRemainder);
  $("assist-button").addEventListener("click", useAssist);
  $("answer-confirm-back").addEventListener("click", closeAnswerConfirmation);
  $("answer-confirm-proceed").addEventListener("click", revealAnswer);
  $("quit-confirm-cancel").addEventListener("click", confirmQuitToModeSelect);
  $("quit-confirm-continue").addEventListener("click", closeQuitConfirmation);
  $("lesson-quit-cancel").addEventListener("click", confirmLessonQuit);
  $("lesson-quit-continue").addEventListener("click", closeLessonQuitConfirmation);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (state.confirmingQuit) closeQuitConfirmation();
    else if (lessonQuit) closeLessonQuitConfirmation();
    else if (phonicsYoutubeConfirmKind) closePhonicsYoutubeConfirm();
    else if (state.confirmingAnswer) closeAnswerConfirmation();
  });
  document.addEventListener("visibilitychange", () => {
    recordViewportDiagnostic("visibilitychange", { hidden: document.hidden });
    if (document.hidden) {
      suspendAudioForBackground("visibilitychange:hidden");
      pausePhonicsYoutubeForLifecycle();
    } else {
      resumeAudioAfterVisible("visibilitychange:visible");
      if (!recoverAbnormalPwaZoom("visibilitychange:visible")) schedulePlayStageSize("visibilitychange:visible");
      updateTopCollectionButton();
      checkQuestionTimeout();
      checkIdleBgmTimeout();
    }
  });
  window.addEventListener("blur", () => {
    // iOS can interrupt Web Audio before visibilitychange fires when switching
    // to another app. Fade and suspend on blur first so the OS handoff is silent.
    suspendAudioForBackground("blur", { requireHidden: false, fadeMs: 24, suspendDelayMs: 40 });
  });
  window.addEventListener("focus", () => {
    recordViewportDiagnostic("focus");
    resumeAudioAfterVisible("focus");
    recoverAbnormalPwaZoom("focus");
    checkQuestionTimeout();
    checkIdleBgmTimeout();
  });
  // WebKit can leave double-tap smart zoom enabled on non-interactive hit targets
  // even when touch-action: manipulation is applied. A no-op click listener on
  // the app root keeps the full app surface in the interactive hit-test path.
  $("app").addEventListener("click", () => {});
  document.addEventListener("pointerdown", () => {
    recordIdleBgmInteraction();
    resumeAudioAfterVisible("pointerdown");
  }, { passive: true });
  document.addEventListener("touchstart", () => {
    recordIdleBgmInteraction();
    resumeAudioAfterVisible("touchstart");
  }, { passive: true });
  let detailSwipeSuppressUntil = 0;
  let touchStartX = 0;
  $("detail-picture").addEventListener("touchstart", (event) => { touchStartX = event.changedTouches[0].clientX; }, { passive: true });
  $("detail-picture").addEventListener("touchend", (event) => {
    const delta = event.changedTouches[0].clientX - touchStartX;
    if (Math.abs(delta) > 55) { detailSwipeSuppressUntil=performance.now()+500; cancelCharacterInfoTap(); moveVehicleDetail(delta > 0 ? -1 : 1); }
  }, { passive: true });
})();
