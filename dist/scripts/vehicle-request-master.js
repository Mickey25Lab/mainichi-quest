(function(root){
  const candidates = [
  {
    "id": "request:覆面パトカー",
    "group": "まちをまもる車",
    "name": "覆面パトカー",
    "reading": "ふくめんパトカー",
    "feature": "車内から現れる赤色灯",
    "image": "002_unmarked_police_car.webp"
  },
  {
    "id": "request:はしご消防車",
    "group": "まちをまもる車",
    "name": "はしご消防車",
    "reading": "はしごしょうぼうしゃ",
    "feature": "長く伸びるはしご",
    "image": "003_ladder_fire_truck.webp"
  },
  {
    "id": "request:空港消防車",
    "group": "まちをまもる車",
    "name": "空港消防車",
    "reading": "くうこうしょうぼうしゃ",
    "feature": "巨大な車体と放水砲",
    "image": "004_airport_fire_truck.webp"
  },
  {
    "id": "request:レスキュー車",
    "group": "まちをまもる車",
    "name": "レスキュー車",
    "reading": "レスキューしゃ",
    "feature": "救助用の特殊装備",
    "image": "005_rescue_truck.webp"
  },
  {
    "id": "request:ドクターカー",
    "group": "まちをまもる車",
    "name": "ドクターカー",
    "reading": "ドクターカー",
    "feature": "医療用の特殊車両",
    "image": "006_doctor_car.webp"
  },
  {
    "id": "request:ダンプカー",
    "group": "こうじげんばの車",
    "name": "ダンプカー",
    "reading": "ダンプカー",
    "feature": "持ち上がる荷台",
    "image": "008_dump_truck.webp"
  },
  {
    "id": "request:ホイールローダー",
    "group": "こうじげんばの車",
    "name": "ホイールローダー",
    "reading": "ホイールローダー",
    "feature": "大きなショベルとタイヤ",
    "image": "009_wheel_loader.webp"
  },
  {
    "id": "request:クローラークレーン",
    "group": "こうじげんばの車",
    "name": "クローラークレーン",
    "reading": "クローラークレーン",
    "feature": "キャタピラと長い鉄骨アーム",
    "image": "010_crawler_crane.webp"
  },
  {
    "id": "request:タワークレーン",
    "group": "こうじげんばの車",
    "name": "タワークレーン",
    "reading": "タワークレーン",
    "feature": "巨大なタワー",
    "image": "011_tower_crane.webp"
  },
  {
    "id": "request:アスファルトフィニッシャー",
    "group": "こうじげんばの車",
    "name": "アスファルトフィニッシャー",
    "reading": "アスファルトフィニッシャー",
    "feature": "道路を舗装する特殊な形状",
    "image": "012_asphalt_paver.webp"
  },
  {
    "id": "request:モーターグレーダー",
    "group": "こうじげんばの車",
    "name": "モーターグレーダー",
    "reading": "モーターグレーダー",
    "feature": "車体中央の大きなブレード",
    "image": "013_motor_grader.webp"
  },
  {
    "id": "request:高所作業車",
    "group": "こうじげんばの車",
    "name": "高所作業車",
    "reading": "こうしょさぎょうしゃ",
    "feature": "伸びる作業台",
    "image": "014_aerial_work_platform.webp"
  },
  {
    "id": "request:コンクリートポンプ車",
    "group": "こうじげんばの車",
    "name": "コンクリートポンプ車",
    "reading": "コンクリートポンプしゃ",
    "feature": "折りたたみ式の長いアーム",
    "image": "015_concrete_pump_truck.webp"
  },
  {
    "id": "request:ボトルカー",
    "group": "にもつをはこぶ車",
    "name": "ボトルカー",
    "reading": "ボトルカー",
    "feature": "飲料を運ぶ専用荷台",
    "image": "016_beverage_truck.webp"
  },
  {
    "id": "request:コンテナトレーラー",
    "group": "にもつをはこぶ車",
    "name": "コンテナトレーラー",
    "reading": "コンテナトレーラー",
    "feature": "巨大なコンテナ",
    "image": "017_container_trailer.webp"
  },
  {
    "id": "request:キャリアカー",
    "group": "にもつをはこぶ車",
    "name": "キャリアカー",
    "reading": "キャリアカー",
    "feature": "自動車を何台も積載",
    "image": "018_car_carrier.webp"
  },
  {
    "id": "request:木材運搬車",
    "group": "にもつをはこぶ車",
    "name": "木材運搬車",
    "reading": "もくざいうんぱんしゃ",
    "feature": "丸太と積載用クレーン",
    "image": "019_logging_truck.webp"
  },
  {
    "id": "request:タンクローリー",
    "group": "にもつをはこぶ車",
    "name": "タンクローリー",
    "reading": "タンクローリー",
    "feature": "ガソリンなどをはこぶ丸いタンク",
    "image": "066_tank_lorry.webp"
  },
  {
    "id": "request:フォークリフト",
    "group": "にもつをはこぶ車",
    "name": "フォークリフト",
    "reading": "フォークリフト",
    "feature": "上下に動くフォーク",
    "image": "020_forklift.webp"
  },
  {
    "id": "request:路線バス",
    "group": "ひとをはこぶ車",
    "name": "路線バス",
    "reading": "ろせんバス",
    "feature": "大きな窓と行先表示",
    "image": "022_city_bus.webp"
  },
  {
    "id": "request:2階建てバス",
    "group": "ひとをはこぶ車",
    "name": "2階建てバス",
    "reading": "にかいだてバス",
    "feature": "背の高い2階建て車体",
    "image": "023_double_decker_bus.webp"
  },
  {
    "id": "request:連節バス",
    "group": "ひとをはこぶ車",
    "name": "連節バス",
    "reading": "れんせつバス",
    "feature": "蛇腹で連結された車体",
    "image": "024_articulated_bus.webp"
  },
  {
    "id": "request:観光バス",
    "group": "ひとをはこぶ車",
    "name": "観光バス",
    "reading": "かんこうバス",
    "feature": "屋根のない2階の席",
    "image": "067_sightseeing_bus.webp"
  },
  {
    "id": "request:水陸両用バス",
    "group": "ひとをはこぶ車",
    "name": "水陸両用バス",
    "reading": "すいりくりょうようバス",
    "feature": "水の上も走れるバス",
    "image": "025_amphibious_bus.webp"
  },
  {
    "id": "request:道路清掃車",
    "group": "まちではたらく車",
    "name": "道路清掃車",
    "reading": "どうろせいそうしゃ",
    "feature": "回転するブラシ",
    "image": "026_street_sweeper.webp"
  },
  {
    "id": "request:散水車",
    "group": "まちではたらく車",
    "name": "散水車",
    "reading": "さんすいしゃ",
    "feature": "道路に水をまくタンク",
    "image": "068_watering_truck.webp"
  },
  {
    "id": "request:バキュームカー",
    "group": "まちではたらく車",
    "name": "バキュームカー",
    "reading": "バキュームカー",
    "feature": "吸引ホースとタンク",
    "image": "027_vacuum_truck.webp"
  },
  {
    "id": "request:除雪車",
    "group": "まちではたらく車",
    "name": "除雪車",
    "reading": "じょせつしゃ",
    "feature": "大きな除雪ブレード",
    "image": "028_snowplow.webp"
  },
  {
    "id": "request:ロータリー除雪車",
    "group": "まちではたらく車",
    "name": "ロータリー除雪車",
    "reading": "ロータリーじょせつしゃ",
    "feature": "雪を吹き飛ばす回転装置",
    "image": "029_rotary_snowblower.webp"
  },
  {
    "id": "request:道路パトロールカー",
    "group": "まちではたらく車",
    "name": "道路パトロールカー",
    "reading": "どうろパトロールカー",
    "feature": "黄色い車体と警告灯",
    "image": "030_road_patrol_car.webp"
  },
  {
    "id": "request:キッチンカー",
    "group": "まちではたらく車",
    "name": "キッチンカー",
    "reading": "キッチンカー",
    "feature": "開閉式の販売スペース",
    "image": "031_food_truck.webp"
  },
  {
    "id": "request:トラクター",
    "group": "のうじょうの車",
    "name": "トラクター",
    "reading": "トラクター",
    "feature": "巨大な後輪",
    "image": "032_tractor.webp"
  },
  {
    "id": "request:コンバイン",
    "group": "のうじょうの車",
    "name": "コンバイン",
    "reading": "コンバイン",
    "feature": "大きな収穫装置",
    "image": "033_combine_harvester.webp"
  },
  {
    "id": "request:田植え機",
    "group": "のうじょうの車",
    "name": "田植え機",
    "reading": "たうえき",
    "feature": "苗を植える特殊な機構",
    "image": "034_rice_transplanter.webp"
  },
  {
    "id": "request:スーパーカー",
    "group": "かっこいい車",
    "name": "スーパーカー",
    "reading": "スーパーカー",
    "feature": "低く鋭い車体",
    "image": "035_supercar.webp"
  },
  {
    "id": "request:オープンカー",
    "group": "かっこいい車",
    "name": "オープンカー",
    "reading": "オープンカー",
    "feature": "屋根のない車体",
    "image": "036_convertible.webp"
  },
  {
    "id": "request:ラリーカー",
    "group": "かっこいい車",
    "name": "ラリーカー",
    "reading": "ラリーカー",
    "feature": "大型ライトと悪路走行装備",
    "image": "037_rally_car.webp"
  },
  {
    "id": "request:モンスタートラック",
    "group": "かっこいい車",
    "name": "モンスタートラック",
    "reading": "モンスタートラック",
    "feature": "規格外の巨大タイヤ",
    "image": "038_monster_truck.webp"
  },
  {
    "id": "request:オフロードバギー",
    "group": "かっこいい車",
    "name": "オフロードバギー",
    "reading": "オフロードバギー",
    "feature": "むき出しのフレーム",
    "image": "039_off_road_buggy.webp"
  },
  {
    "id": "request:レーシングカート",
    "group": "かっこいい車",
    "name": "レーシングカート",
    "reading": "レーシングカート",
    "feature": "小型で低いレーシング車体",
    "image": "040_racing_kart.webp"
  },
  {
    "id": "request:キャンピングカー",
    "group": "かっこいい車",
    "name": "キャンピングカー",
    "reading": "キャンピングカー",
    "feature": "家のような大型車体",
    "image": "041_camper_van.webp"
  },
  {
    "id": "request:モトクロスバイク",
    "group": "かっこいい車",
    "name": "モトクロスバイク",
    "reading": "モトクロスバイク",
    "feature": "悪路走行用の大型サスペンション",
    "image": "042_motocross_bike.webp"
  },
  {
    "id": "request:大型輸送車",
    "group": "とくべつな車",
    "name": "大型輸送車",
    "reading": "おおがたゆそうしゃ",
    "feature": "大型の車体と複数のタイヤ",
    "image": "043_heavy_haul_truck.webp"
  },
  {
    "id": "request:装甲車",
    "group": "とくべつな車",
    "name": "装甲車",
    "reading": "そうこうしゃ",
    "feature": "頑丈な装甲と大きなタイヤ",
    "image": "044_armored_vehicle.webp"
  },
  {
    "id": "request:戦車",
    "group": "とくべつな車",
    "name": "戦車",
    "reading": "せんしゃ",
    "feature": "キャタピラと回転する砲塔",
    "image": "045_tank.webp"
  },
  {
    "id": "request:プロペラ機",
    "group": "そらののりもの",
    "name": "プロペラ機",
    "reading": "プロペラき",
    "feature": "大きな回転プロペラ",
    "image": "046_propeller_airplane.webp"
  },
  {
    "id": "request:戦闘機",
    "group": "そらののりもの",
    "name": "戦闘機",
    "reading": "せんとうき",
    "feature": "鋭い翼と機体",
    "image": "047_fighter_jet.webp"
  },
  {
    "id": "request:水上飛行機",
    "group": "そらののりもの",
    "name": "水上飛行機",
    "reading": "すいじょうひこうき",
    "feature": "水面に着陸できるフロート",
    "image": "048_seaplane.webp"
  },
  {
    "id": "request:熱気球",
    "group": "そらののりもの",
    "name": "熱気球",
    "reading": "ねつききゅう",
    "feature": "巨大なバルーン",
    "image": "049_hot_air_balloon.webp"
  },
  {
    "id": "request:飛行船",
    "group": "そらののりもの",
    "name": "飛行船",
    "reading": "ひこうせん",
    "feature": "大きな葉巻型の機体",
    "image": "050_airship.webp"
  },
  {
    "id": "request:ドローン",
    "group": "そらののりもの",
    "name": "ドローン",
    "reading": "ドローン",
    "feature": "複数の回転プロペラ",
    "image": "051_drone.webp"
  },
  {
    "id": "request:潜水艦",
    "group": "うみののりもの",
    "name": "潜水艦",
    "reading": "せんすいかん",
    "feature": "細長い流線型の船体・潜望鏡・スクリュー",
    "image": "052_submarine.webp"
  },
  {
    "id": "request:豪華客船",
    "group": "うみののりもの",
    "name": "豪華客船",
    "reading": "ごうかきゃくせん",
    "feature": "巨大な多層デッキ",
    "image": "053_cruise_ship.webp"
  },
  {
    "id": "request:コンテナ船",
    "group": "うみののりもの",
    "name": "コンテナ船",
    "reading": "コンテナせん",
    "feature": "大量のコンテナ",
    "image": "054_container_ship.webp"
  },
  {
    "id": "request:消防艇",
    "group": "うみののりもの",
    "name": "消防艇",
    "reading": "しょうぼうてい",
    "feature": "大型の放水装置",
    "image": "055_fireboat.webp"
  },
  {
    "id": "request:巡視船",
    "group": "うみののりもの",
    "name": "巡視船",
    "reading": "じゅんしせん",
    "feature": "海上のパトロール船",
    "image": "056_patrol_ship.webp"
  },
  {
    "id": "request:砕氷船",
    "group": "うみののりもの",
    "name": "砕氷船",
    "reading": "さいひょうせん",
    "feature": "氷を砕く頑丈な船首",
    "image": "057_icebreaker.webp"
  },
  {
    "id": "request:海賊船",
    "group": "うみののりもの",
    "name": "海賊船",
    "reading": "かいぞくせん",
    "feature": "ドクロの旗・帆・イカリ",
    "image": "058_pirate_ship.webp"
  },
  {
    "id": "request:深海探査艇",
    "group": "うみののりもの",
    "name": "深海探査艇",
    "reading": "しんかいたんさてい",
    "feature": "丸みのある小型機体・丸い窓・ライト・ロボットアーム",
    "image": "059_deep_sea_submersible.webp"
  },
  {
    "id": "request:ヨット",
    "group": "うみののりもの",
    "name": "ヨット",
    "reading": "ヨット",
    "feature": "大きな三角形の帆",
    "image": "060_sailing_yacht.webp"
  },
  {
    "id": "request:外輪船",
    "group": "うみののりもの",
    "name": "外輪船",
    "reading": "がいりんせん",
    "feature": "船体側面の巨大な水車",
    "image": "061_paddle_steamer.webp"
  },
  {
    "id": "request:ロケット",
    "group": "うちゅうののりもの",
    "name": "ロケット",
    "reading": "ロケット",
    "feature": "巨大な推進エンジン",
    "image": "062_rocket.webp"
  },
  {
    "id": "request:スペースシャトル",
    "group": "うちゅうののりもの",
    "name": "スペースシャトル",
    "reading": "スペースシャトル",
    "feature": "宇宙を飛ぶ翼付き機体",
    "image": "063_space_shuttle.webp"
  },
  {
    "id": "request:月面探査車",
    "group": "うちゅうののりもの",
    "name": "月面探査車",
    "reading": "げつめんたんさしゃ",
    "feature": "宇宙用の特殊タイヤ",
    "image": "064_lunar_rover.webp"
  },
  {
    "id": "request:月着陸船",
    "group": "うちゅうののりもの",
    "name": "月着陸船",
    "reading": "つきちゃくりくせん",
    "feature": "特徴的な着陸脚",
    "image": "065_lunar_lander.webp"
  }
];
  if(typeof module==="object" && module.exports) module.exports=candidates;
  else root.MQVehicleRequestMaster=candidates;
})(typeof globalThis!=="undefined"?globalThis:this);
