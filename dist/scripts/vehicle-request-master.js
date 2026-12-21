(function(root){
  const candidates = [
  {
    "id": "request:白バイ",
    "group": "まちをまもる車",
    "name": "白バイ",
    "reading": "しろバイ",
    "feature": "白い大型バイク"
  },
  {
    "id": "request:覆面パトカー",
    "group": "まちをまもる車",
    "name": "覆面パトカー",
    "reading": "ふくめんパトカー",
    "feature": "車内から現れる赤色灯"
  },
  {
    "id": "request:はしご消防車",
    "group": "まちをまもる車",
    "name": "はしご消防車",
    "reading": "はしごしょうぼうしゃ",
    "feature": "長く伸びるはしご"
  },
  {
    "id": "request:空港消防車",
    "group": "まちをまもる車",
    "name": "空港消防車",
    "reading": "くうこうしょうぼうしゃ",
    "feature": "巨大な車体と放水砲"
  },
  {
    "id": "request:レスキュー車",
    "group": "まちをまもる車",
    "name": "レスキュー車",
    "reading": "レスキューしゃ",
    "feature": "救助用の特殊装備"
  },
  {
    "id": "request:ドクターカー",
    "group": "まちをまもる車",
    "name": "ドクターカー",
    "reading": "ドクターカー",
    "feature": "医療用の特殊車両"
  },
  {
    "id": "request:パワーショベル",
    "group": "こうじげんばの車",
    "name": "パワーショベル",
    "reading": "パワーショベル",
    "feature": "長いアームとバケット"
  },
  {
    "id": "request:ダンプカー",
    "group": "こうじげんばの車",
    "name": "ダンプカー",
    "reading": "ダンプカー",
    "feature": "持ち上がる荷台"
  },
  {
    "id": "request:ホイールローダー",
    "group": "こうじげんばの車",
    "name": "ホイールローダー",
    "reading": "ホイールローダー",
    "feature": "大きなショベルとタイヤ"
  },
  {
    "id": "request:クローラークレーン",
    "group": "こうじげんばの車",
    "name": "クローラークレーン",
    "reading": "クローラークレーン",
    "feature": "キャタピラと長い鉄骨アーム"
  },
  {
    "id": "request:タワークレーン",
    "group": "こうじげんばの車",
    "name": "タワークレーン",
    "reading": "タワークレーン",
    "feature": "巨大なタワー"
  },
  {
    "id": "request:アスファルトフィニッシャー",
    "group": "こうじげんばの車",
    "name": "アスファルトフィニッシャー",
    "reading": "アスファルトフィニッシャー",
    "feature": "道路を舗装する特殊な形状"
  },
  {
    "id": "request:モーターグレーダー",
    "group": "こうじげんばの車",
    "name": "モーターグレーダー",
    "reading": "モーターグレーダー",
    "feature": "車体中央の大きなブレード"
  },
  {
    "id": "request:高所作業車",
    "group": "こうじげんばの車",
    "name": "高所作業車",
    "reading": "こうしょさぎょうしゃ",
    "feature": "伸びる作業台"
  },
  {
    "id": "request:コンクリートポンプ車",
    "group": "こうじげんばの車",
    "name": "コンクリートポンプ車",
    "reading": "コンクリートポンプしゃ",
    "feature": "折りたたみ式の長いアーム"
  },
  {
    "id": "request:ボトルカー",
    "group": "にもつをはこぶ車",
    "name": "ボトルカー",
    "reading": "ボトルカー",
    "feature": "飲料を運ぶ専用荷台"
  },
  {
    "id": "request:コンテナトレーラー",
    "group": "にもつをはこぶ車",
    "name": "コンテナトレーラー",
    "reading": "コンテナトレーラー",
    "feature": "巨大なコンテナ"
  },
  {
    "id": "request:キャリアカー",
    "group": "にもつをはこぶ車",
    "name": "キャリアカー",
    "reading": "キャリアカー",
    "feature": "自動車を何台も積載"
  },
  {
    "id": "request:木材運搬車",
    "group": "にもつをはこぶ車",
    "name": "木材運搬車",
    "reading": "もくざいうんぱんしゃ",
    "feature": "丸太と積載用クレーン"
  },
  {
    "id": "request:フォークリフト",
    "group": "にもつをはこぶ車",
    "name": "フォークリフト",
    "reading": "フォークリフト",
    "feature": "上下に動くフォーク"
  },
  {
    "id": "request:タクシー",
    "group": "ひとをはこぶ車",
    "name": "タクシー",
    "reading": "タクシー",
    "feature": "屋根のタクシーランプ"
  },
  {
    "id": "request:路線バス",
    "group": "ひとをはこぶ車",
    "name": "路線バス",
    "reading": "ろせんバス",
    "feature": "大きな窓と行先表示"
  },
  {
    "id": "request:2階建てバス",
    "group": "ひとをはこぶ車",
    "name": "2階建てバス",
    "reading": "にかいだてバス",
    "feature": "背の高い2階建て車体"
  },
  {
    "id": "request:連節バス",
    "group": "ひとをはこぶ車",
    "name": "連節バス",
    "reading": "れんせつバス",
    "feature": "蛇腹で連結された車体"
  },
  {
    "id": "request:水陸両用バス",
    "group": "ひとをはこぶ車",
    "name": "水陸両用バス",
    "reading": "すいりくりょうようバス",
    "feature": "水の上も走れるバス"
  },
  {
    "id": "request:道路清掃車",
    "group": "まちではたらく車",
    "name": "道路清掃車",
    "reading": "どうろせいそうしゃ",
    "feature": "回転するブラシ"
  },
  {
    "id": "request:バキュームカー",
    "group": "まちではたらく車",
    "name": "バキュームカー",
    "reading": "バキュームカー",
    "feature": "吸引ホースとタンク"
  },
  {
    "id": "request:除雪車",
    "group": "まちではたらく車",
    "name": "除雪車",
    "reading": "じょせつしゃ",
    "feature": "大きな除雪ブレード"
  },
  {
    "id": "request:ロータリー除雪車",
    "group": "まちではたらく車",
    "name": "ロータリー除雪車",
    "reading": "ロータリーじょせつしゃ",
    "feature": "雪を吹き飛ばす回転装置"
  },
  {
    "id": "request:道路パトロールカー",
    "group": "まちではたらく車",
    "name": "道路パトロールカー",
    "reading": "どうろパトロールカー",
    "feature": "黄色い車体と警告灯"
  },
  {
    "id": "request:キッチンカー",
    "group": "まちではたらく車",
    "name": "キッチンカー",
    "reading": "キッチンカー",
    "feature": "開閉式の販売スペース"
  },
  {
    "id": "request:トラクター",
    "group": "のうじょうの車",
    "name": "トラクター",
    "reading": "トラクター",
    "feature": "巨大な後輪"
  },
  {
    "id": "request:コンバイン",
    "group": "のうじょうの車",
    "name": "コンバイン",
    "reading": "コンバイン",
    "feature": "大きな収穫装置"
  },
  {
    "id": "request:田植え機",
    "group": "のうじょうの車",
    "name": "田植え機",
    "reading": "たうえき",
    "feature": "苗を植える特殊な機構"
  },
  {
    "id": "request:スーパーカー",
    "group": "かっこいい車",
    "name": "スーパーカー",
    "reading": "スーパーカー",
    "feature": "低く鋭い車体"
  },
  {
    "id": "request:オープンカー",
    "group": "かっこいい車",
    "name": "オープンカー",
    "reading": "オープンカー",
    "feature": "屋根のない車体"
  },
  {
    "id": "request:ラリーカー",
    "group": "かっこいい車",
    "name": "ラリーカー",
    "reading": "ラリーカー",
    "feature": "大型ライトと悪路走行装備"
  },
  {
    "id": "request:モンスタートラック",
    "group": "かっこいい車",
    "name": "モンスタートラック",
    "reading": "モンスタートラック",
    "feature": "規格外の巨大タイヤ"
  },
  {
    "id": "request:オフロードバギー",
    "group": "かっこいい車",
    "name": "オフロードバギー",
    "reading": "オフロードバギー",
    "feature": "むき出しのフレーム"
  },
  {
    "id": "request:レーシングカート",
    "group": "かっこいい車",
    "name": "レーシングカート",
    "reading": "レーシングカート",
    "feature": "小型で低いレーシング車体"
  },
  {
    "id": "request:キャンピングカー",
    "group": "かっこいい車",
    "name": "キャンピングカー",
    "reading": "キャンピングカー",
    "feature": "家のような大型車体"
  },
  {
    "id": "request:モトクロスバイク",
    "group": "かっこいい車",
    "name": "モトクロスバイク",
    "reading": "モトクロスバイク",
    "feature": "悪路走行用の大型サスペンション"
  },
  {
    "id": "request:大型輸送車",
    "group": "とくべつな車",
    "name": "大型輸送車",
    "reading": "おおがたゆそうしゃ",
    "feature": "大型の車体と複数のタイヤ"
  },
  {
    "id": "request:装甲車",
    "group": "とくべつな車",
    "name": "装甲車",
    "reading": "そうこうしゃ",
    "feature": "頑丈な装甲と大きなタイヤ"
  },
  {
    "id": "request:戦車",
    "group": "とくべつな車",
    "name": "戦車",
    "reading": "せんしゃ",
    "feature": "キャタピラと回転する砲塔"
  },
  {
    "id": "request:水陸両用装甲車",
    "group": "とくべつな車",
    "name": "水陸両用装甲車",
    "reading": "すいりくりょうようそうこうしゃ",
    "feature": "陸上でも水上でも移動できる特殊車体"
  },
  {
    "id": "request:戦車運搬車",
    "group": "とくべつな車",
    "name": "戦車運搬車",
    "reading": "せんしゃうんぱんしゃ",
    "feature": "戦車を積載できる巨大なトレーラー"
  },
  {
    "id": "request:新幹線",
    "group": "でんしゃ・きしゃ",
    "name": "新幹線",
    "reading": "しんかんせん",
    "feature": "流線型の先頭車両"
  },
  {
    "id": "request:蒸気機関車",
    "group": "でんしゃ・きしゃ",
    "name": "蒸気機関車",
    "reading": "じょうききかんしゃ",
    "feature": "煙突と大きな動輪"
  },
  {
    "id": "request:貨物列車",
    "group": "でんしゃ・きしゃ",
    "name": "貨物列車",
    "reading": "かもつれっしゃ",
    "feature": "巨大な機関車"
  },
  {
    "id": "request:特急電車",
    "group": "でんしゃ・きしゃ",
    "name": "特急電車",
    "reading": "とっきゅうでんしゃ",
    "feature": "特徴的な先頭車両"
  },
  {
    "id": "request:地下鉄",
    "group": "でんしゃ・きしゃ",
    "name": "地下鉄",
    "reading": "ちかてつ",
    "feature": "都市型の電車"
  },
  {
    "id": "request:モノレール",
    "group": "でんしゃ・きしゃ",
    "name": "モノレール",
    "reading": "モノレール",
    "feature": "1本のレールで走行"
  },
  {
    "id": "request:路面電車",
    "group": "でんしゃ・きしゃ",
    "name": "路面電車",
    "reading": "ろめんでんしゃ",
    "feature": "街中を走る小型車両"
  },
  {
    "id": "request:リニアモーターカー",
    "group": "でんしゃ・きしゃ",
    "name": "リニアモーターカー",
    "reading": "リニアモーターカー",
    "feature": "未来的な高速車両"
  },
  {
    "id": "request:プロペラ機",
    "group": "そらののりもの",
    "name": "プロペラ機",
    "reading": "プロペラき",
    "feature": "大きな回転プロペラ"
  },
  {
    "id": "request:戦闘機",
    "group": "そらののりもの",
    "name": "戦闘機",
    "reading": "せんとうき",
    "feature": "鋭い翼と機体"
  },
  {
    "id": "request:水上飛行機",
    "group": "そらののりもの",
    "name": "水上飛行機",
    "reading": "すいじょうひこうき",
    "feature": "水面に着陸できるフロート"
  },
  {
    "id": "request:熱気球",
    "group": "そらののりもの",
    "name": "熱気球",
    "reading": "ねつききゅう",
    "feature": "巨大なバルーン"
  },
  {
    "id": "request:飛行船",
    "group": "そらののりもの",
    "name": "飛行船",
    "reading": "ひこうせん",
    "feature": "大きな葉巻型の機体"
  },
  {
    "id": "request:ドローン",
    "group": "そらののりもの",
    "name": "ドローン",
    "reading": "ドローン",
    "feature": "複数の回転プロペラ"
  },
  {
    "id": "request:潜水艦",
    "group": "うみののりもの",
    "name": "潜水艦",
    "reading": "せんすいかん",
    "feature": "細長い流線型の船体・潜望鏡・スクリュー"
  },
  {
    "id": "request:豪華客船",
    "group": "うみののりもの",
    "name": "豪華客船",
    "reading": "ごうかきゃくせん",
    "feature": "巨大な多層デッキ"
  },
  {
    "id": "request:コンテナ船",
    "group": "うみののりもの",
    "name": "コンテナ船",
    "reading": "コンテナせん",
    "feature": "大量のコンテナ"
  },
  {
    "id": "request:消防艇",
    "group": "うみののりもの",
    "name": "消防艇",
    "reading": "しょうぼうてい",
    "feature": "大型の放水装置"
  },
  {
    "id": "request:巡視船",
    "group": "うみののりもの",
    "name": "巡視船",
    "reading": "じゅんしせん",
    "feature": "海上のパトロール船"
  },
  {
    "id": "request:水上バイク",
    "group": "うみののりもの",
    "name": "水上バイク",
    "reading": "すいじょうバイク",
    "feature": "小型の高速船体"
  },
  {
    "id": "request:ホバークラフト",
    "group": "うみののりもの",
    "name": "ホバークラフト",
    "reading": "ホバークラフト",
    "feature": "空気の力で浮く船体"
  },
  {
    "id": "request:砕氷船",
    "group": "うみののりもの",
    "name": "砕氷船",
    "reading": "さいひょうせん",
    "feature": "氷を砕く頑丈な船首"
  },
  {
    "id": "request:海賊船",
    "group": "うみののりもの",
    "name": "海賊船",
    "reading": "かいぞくせん",
    "feature": "ドクロの旗・帆・イカリ"
  },
  {
    "id": "request:深海探査艇",
    "group": "うみののりもの",
    "name": "深海探査艇",
    "reading": "しんかいたんさてい",
    "feature": "丸みのある小型機体・丸い窓・ライト・ロボットアーム"
  },
  {
    "id": "request:ヨット",
    "group": "うみののりもの",
    "name": "ヨット",
    "reading": "ヨット",
    "feature": "大きな三角形の帆"
  },
  {
    "id": "request:外輪船",
    "group": "うみののりもの",
    "name": "外輪船",
    "reading": "がいりんせん",
    "feature": "船体側面の巨大な水車"
  },
  {
    "id": "request:ロケット",
    "group": "うちゅうののりもの",
    "name": "ロケット",
    "reading": "ロケット",
    "feature": "巨大な推進エンジン"
  },
  {
    "id": "request:スペースシャトル",
    "group": "うちゅうののりもの",
    "name": "スペースシャトル",
    "reading": "スペースシャトル",
    "feature": "宇宙を飛ぶ翼付き機体"
  },
  {
    "id": "request:月面探査車",
    "group": "うちゅうののりもの",
    "name": "月面探査車",
    "reading": "げつめんたんさしゃ",
    "feature": "宇宙用の特殊タイヤ"
  },
  {
    "id": "request:月着陸船",
    "group": "うちゅうののりもの",
    "name": "月着陸船",
    "reading": "つきちゃくりくせん",
    "feature": "特徴的な着陸脚"
  }
];
  if(typeof module==="object" && module.exports) module.exports=candidates;
  else root.MQVehicleRequestMaster=candidates;
})(typeof globalThis!=="undefined"?globalThis:this);
