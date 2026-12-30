// 車種マスタ（MQ-165）。のりもの1台ごとの情報を、この1か所に書く。
// app.js の vehicles・collectionDisplayOrder と、buddy-hatch.js のバディ一覧は、ここから作る。
// 人が読む一覧は docs/master/game/車種マスタ.md。食い違うと自動チェックが失敗する。
//
// 並び順が車種ID（上から 01, 02, …）。保存データと画像の番号に結びつくので、
// 行を並べ替えない・途中に入れない・消さない。増やすときは末尾に足す。
//   slug         画像ファイル名に使う名前。保存データにも残るので、表示名を変えても変えない。
//   displayOrder コレクションの最初の並び順（1から）。車種IDとは別。
//   buddy.slug   バディとビーストモードの画像ファイル名に使う動物の名前。
(function(root){
  "use strict";
  const rows = [
    { nameEn:"Patrol Car", nameJa:"パトカー", slug:"patrol_car", rarity:"normal", eggColor:"blue", color:"#28aaff", displayOrder:1, buddy:{ animal:"オオカミ", name:"テリー", slug:"wolf" } },
    { nameEn:"Fire Engine", nameJa:"消防車", slug:"fire_engine", rarity:"normal", eggColor:"red", color:"#ff453a", displayOrder:2, buddy:{ animal:"ライオン", name:"レオ", slug:"lion" } },
    { nameEn:"Ambulance", nameJa:"救急車", slug:"ambulance", rarity:"normal", eggColor:"red", color:"#ff6b6b", displayOrder:3, buddy:{ animal:"イルカ", name:"フィン", slug:"dolphin" } },
    { nameEn:"Delivery Truck", nameJa:"宅配車", slug:"delivery_truck", rarity:"normal", eggColor:"green", color:"#35d471", displayOrder:4, buddy:{ animal:"クマ", name:"ベアード", slug:"bear" } },
    { nameEn:"Mail Van", nameJa:"郵便車", slug:"mail_van", rarity:"normal", eggColor:"red", color:"#ef4450", displayOrder:5, buddy:{ animal:"ハト", name:"メル", slug:"pigeon" } },
    { nameEn:"Garbage Truck", nameJa:"ごみ収集車", slug:"garbage_truck", rarity:"normal", eggColor:"blue", color:"#168fe5", displayOrder:6, buddy:{ animal:"アライグマ", name:"クルル", slug:"raccoon" } },
    { nameEn:"Tow Truck", nameJa:"レッカー車", slug:"tow_truck", rarity:"normal", eggColor:"blue", color:"#ffd42a", displayOrder:7, buddy:{ animal:"サイ", name:"ロックス", slug:"rhino" } },
    { nameEn:"Crane Truck", nameJa:"クレーン車", slug:"crane_truck", rarity:"special", eggColor:"green", color:"#41d66c", displayOrder:13, buddy:{ animal:"キリン", name:"キッキー", slug:"giraffe" } },
    { nameEn:"Concrete Mixer", nameJa:"ミキサー車", slug:"concrete_mixer", rarity:"special", eggColor:"orange", color:"#27de75", displayOrder:12, buddy:{ animal:"アルマジロ", name:"マルボン", slug:"armadillo" } },
    { nameEn:"Bulldozer", nameJa:"ブルドーザー", slug:"bulldozer", rarity:"special", eggColor:"orange", color:"#f4b21b", displayOrder:14, buddy:{ animal:"カブトムシ", name:"カブト", slug:"beetle" } },
    { nameEn:"Road Roller", nameJa:"ロードローラー", slug:"road_roller", rarity:"special", eggColor:"orange", color:"#f0a515", displayOrder:15, buddy:{ animal:"ゾウ", name:"ジャンボ", slug:"elephant" } },
    { nameEn:"Tank Lorry", nameJa:"タンクローリー", slug:"tank_lorry", rarity:"special", eggColor:"orange", color:"#ff8c22", displayOrder:11, buddy:{ animal:"クジラ", name:"バルーン", slug:"whale" } },
    { nameEn:"Watering Truck", nameJa:"散水車", slug:"watering_truck", rarity:"normal", eggColor:"blue", color:"#27afff", displayOrder:10, buddy:{ animal:"カエル", name:"ケロ", slug:"frog" } },
    { nameEn:"Kindergarten Bus", nameJa:"幼稚園バス", slug:"kindergarten_bus", rarity:"normal", eggColor:"orange", color:"#ffd322", displayOrder:8, buddy:{ animal:"パンダ", name:"パンタ", slug:"panda" } },
    { nameEn:"Sightseeing Bus", nameJa:"観光バス", slug:"sightseeing_bus", rarity:"normal", eggColor:"red", color:"#f04b42", displayOrder:9, buddy:{ animal:"クジャク", name:"ジュエル", slug:"peacock" } },
    { nameEn:"Formula Racer", nameJa:"フォーミュラカー", slug:"formula_racer", rarity:"super-rare", eggColor:"black", color:"#ca54ff", displayOrder:16, buddy:{ animal:"チーター", name:"ライトニング", slug:"cheetah" } },
    { nameEn:"Racing Bike", nameJa:"レーシングバイク", slug:"racing_bike", rarity:"rare", eggColor:"gold", color:"#ffd524", displayOrder:17, buddy:{ animal:"ハヤブサ", name:"ファルク", slug:"falcon" } },
    { nameEn:"Snowmobile", nameJa:"スノーモービル", slug:"snowmobile", rarity:"rare", eggColor:"gold", color:"#63cfff", displayOrder:18, buddy:{ animal:"ホッキョクグマ", name:"ブラン", slug:"polar_bear" } },
    { nameEn:"Helicopter", nameJa:"ヘリコプター", slug:"helicopter", rarity:"rare", eggColor:"black", color:"#f44943", displayOrder:19, buddy:{ animal:"トンボ", name:"アクセル", slug:"dragonfly" } },
    { nameEn:"Airplane", nameJa:"ジェット機", slug:"airplane", rarity:"super-rare", eggColor:"gold", color:"#44a9ff", displayOrder:20, buddy:{ animal:"ワシ", name:"スカイホーク", slug:"eagle" } }

  ];
  const deepFreeze = (value) => { Object.values(value).forEach((child) => { if (child && typeof child === "object") deepFreeze(child); }); return Object.freeze(value); };
  const vehicles = deepFreeze(rows.map((row, index) => {
    const number = String(index + 1).padStart(2, "0");
    return { ...row, index, number, stem:`${number}_${row.slug}`,
      buddy:{ animal:row.buddy.animal, name:row.buddy.name, src:`./assets/collection/11_beast_pet/${number}_${row.buddy.slug}.webp` } };
  }));
  // 車種の番号（0から）を、コレクションの最初の並び順に並べたもの。
  const displayOrder = Object.freeze([...vehicles].sort((a, b) => a.displayOrder - b.displayOrder).map((vehicle) => vehicle.index));
  const api = Object.freeze({ vehicles, displayOrder });
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MQVehicleMaster = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
