// プリンセスワールドの試作（MQ-201）。車種マスタ（vehicle-master.js）の代わりに読み、同じ形の一覧を渡す。
// 出会えるのは さくら だけ。残りの19人は、一覧に「？」で並べるための名前だけを持つ。
(function (root) {
  "use strict";
  const rows = [
    ["Cherry Blossom", "さくら", "normal", "#ff8fbe"], ["Sunflower", "ひまわり", "normal", "#ffc42e"], ["Morning Glory", "あさがお", "normal", "#5b7cff"],
    ["Rose", "バラ", "normal", "#f0385a"], ["Clover", "クローバー", "normal", "#4cc46a"], ["Violet", "すみれ", "normal", "#8d5be0"], ["Dandelion", "たんぽぽ", "normal", "#ffd42e"],
    ["Hydrangea", "あじさい", "normal", "#6f9bff"], ["Tulip", "チューリップ", "normal", "#ff6b6b"], ["Cosmos", "コスモス", "normal", "#f58ad0"],
    ["May Bells", "すずらん", "special", "#9fe0b0"], ["Gerbera", "ガーベラ", "special", "#ff9440"], ["Lavender", "ラベンダー", "special", "#a98cf0"], ["Lily", "ユリ", "special", "#e8e4ff"], ["Pansy", "パンジー", "special", "#8a4fd0"],
    ["Water Lily", "スイレン", "rare", "#f0a8e0"], ["Sweet Olive", "キンモクセイ", "rare", "#ffae34"], ["Hibiscus", "ハイビスカス", "rare", "#ff4a50"],
    ["Orchid", "コチョウラン", "super-rare", "#f4d8ff"], ["Dahlia", "ダリア", "super-rare", "#c8245a"]
  ];
  const vehicles = Object.freeze(rows.map(([nameEn, nameJa, rarity, color], index) => {
    const number = String(index + 1).padStart(2, "0"), slug = nameEn.toLowerCase().replaceAll(" ", "_"), stem = `${number}_${slug}`;
    return Object.freeze({ index, number, nameEn, nameJa, slug, stem, flipStem:stem, rarity, color, eggColor:"red", displayOrder:index + 1,
      buddy:Object.freeze({ animal:"", name:"", src:"" }) }); // バディは、この試作の範囲に入らない。
  }));
  root.MQVehicleMaster = Object.freeze({ vehicles, displayOrder:Object.freeze(vehicles.map(({ index }) => index)) });
})(window);
