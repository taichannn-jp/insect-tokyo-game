// js/constants.js
// ゲーム全体の定数定義：昆虫5種、成長段階7段階、獲物カテゴリ、東京17地区＋ミニ日本全9地域ワールド定義

// ワールド座標範囲（4800 × 4400 ワールド単位、東京17地区コア＋ミニ日本全9地域：北海道〜沖縄）
// 方位規約：北=-Z、南=+Z、西=-X、東=+X（実在の日本列島・北東〜南西弧の相対位置に準拠）
export const WORLD_BOUNDS = {
  minX: -3200,
  maxX: 1600,
  minZ: -2000,
  maxZ: 2400,
  width: 4800,
  depth: 4400
};

export const INSECT_SPECIES = {
  ant: {
    id: 'ant',
    categoryGroup: 'ant',
    modelUrl: './assets/models/ant.glb',
    name: 'アリ（クロオオアリ）',
    shortName: 'クロオオアリ',
    latinName: 'Camponotus japonicus',
    legs: 6,
    hasWings: false,
    initialBodyLength: 0.008, // 8.0 mm
    maxHp: 105,
    // 6本脚・軽量：慣性が小さく機敏に加減速・旋回できる
    moveSpeed: 11.5,
    acceleration: 14.0,
    friction: 10.0,
    turnSpeed: 4.2,
    hungerDrainMult: 1.0,
    damageTakenMult: 1.0,
    waterSlowMult: 1.25,
    handlingSummary: '6本脚・翅なし / 軽量で小回りが効く標準バランス型',
    ecology: '日本最大級の大型アリ。公園の地面や朽木に巣を作り、小虫や樹液を求めて機敏に行動する。',
    weakness: '羽がなく空中回避ができない。水辺（水路・浅瀬）では足を取られやすい。',
    colorPrimary: 0x241c18,
    colorSecondary: 0x3d2b22,
    colorAccent: 0x8b4513,
    spawnPos: { x: -18, y: 0, z: -40 },
    spawnZoneHint: '上野公園の草むら（地中トンネル入口付近）',
    ability: {
      type: 'dash',
      name: '高速ダッシュ',
      description: 'フェロモン覚醒で短時間猛烈に加速（速度2.7倍）。捕食者の追跡振り切りや獲物の追い込みに有効。',
      duration: 2.6,
      cooldown: 5.5,
      speedMultiplier: 2.7
    }
  },
  fire_ant: {
    id: 'fire_ant',
    categoryGroup: 'ant',
    modelUrl: './assets/models/fire_ant.glb',
    name: 'ヒアリ（火蟻）',
    shortName: 'ヒアリ',
    latinName: 'Solenopsis invicta',
    legs: 6,
    hasWings: false,
    initialBodyLength: 0.006, // 6.0 mm
    maxHp: 85,
    // 小型軽量6本脚：初速と旋回が極めて速い
    moveSpeed: 12.2,
    acceleration: 17.0,
    friction: 12.0,
    turnSpeed: 4.9,
    hungerDrainMult: 1.05,
    damageTakenMult: 1.12,
    coldSlowMult: 1.35,
    handlingSummary: '6本脚・翅なし / 超軽量・高加速ヒット＆アウェイ型',
    ecology: '強いアルカロイド毒針を持つ攻撃的な赤褐色アリ。猛毒で自分より大きな獲物も衰弱させて狩る。',
    weakness: '体格が小さく最大HPが低い（85）。打撃に脆く、寒冷地（雪原）で鈍りやすい。',
    colorPrimary: 0xb83814,
    colorSecondary: 0x4a1608,
    colorAccent: 0xff6a2a,
    spawnPos: { x: -20, y: 0, z: -40 },
    spawnZoneHint: '上野公園の草むら（南西の日だまり）',
    ability: {
      type: 'venom_sting',
      name: '毒針スティング',
      description: '強烈な神経毒を周囲の獲物へ注入！持続毒ダメージ＋移動55%低下を与え、格上（1.45倍まで）も仕留めやすくする。',
      duration: 4.5,
      cooldown: 4.8,
      poisonDuration: 5.5,
      poisonDps: 18,
      bonusSizeAllowance: 1.45
    }
  },
  samurai_ant: {
    id: 'samurai_ant',
    categoryGroup: 'ant',
    modelUrl: './assets/models/samurai_ant.glb',
    name: 'サムライアリ（侍蟻）',
    shortName: 'サムライアリ',
    latinName: 'Polyergus samurai',
    legs: 6,
    hasWings: false,
    initialBodyLength: 0.0085, // 8.5 mm
    maxHp: 100,
    // 戦闘特化6本脚：鋭い踏み込みと高い旋回力
    moveSpeed: 12.0,
    acceleration: 15.5,
    friction: 11.0,
    turnSpeed: 4.7,
    hungerDrainMult: 1.28,
    damageTakenMult: 1.0,
    handlingSummary: '6本脚・翅なし / 鋭い踏み込みと切り返しの斬撃型',
    ecology: 'サーベル状の湾曲した大顎を持つ戦闘専門のアリ。一撃必殺の牙で他種を圧倒する孤高の狩人。',
    weakness: '戦闘特化の大顎ゆえに代謝が速く空腹（エネルギー）の減りが早い。こまめな捕食が必要。',
    colorPrimary: 0x85251a,
    colorSecondary: 0x3b0f0a,
    colorAccent: 0xd94b34,
    spawnPos: { x: -16, y: 0, z: -40 },
    spawnZoneHint: '上野公園の草むら（ケヤキ根元の岩陰）',
    ability: {
      type: 'mandible_slash',
      name: 'サーベル牙スラッシュ',
      description: '長大な鎌状大顎で前方を斬り裂き＆つかみ！硬い殻も貫通し、格上（1.55倍まで）を一閃で仕留める。',
      duration: 0.65,
      cooldown: 4.0,
      reachMultiplier: 3.1,
      bonusSizeAllowance: 1.55
    }
  },
  army_ant: {
    id: 'army_ant',
    categoryGroup: 'ant',
    modelUrl: './assets/models/army_ant.glb',
    name: 'グンタイアリ（軍隊蟻）',
    shortName: 'グンタイアリ',
    latinName: 'Eciton burchellii',
    legs: 6,
    hasWings: false,
    initialBodyLength: 0.010, // 10.0 mm
    maxHp: 120,
    // 長脚行軍6本脚：最高速が速いが直進慣性が強め
    moveSpeed: 12.6,
    acceleration: 10.5,
    friction: 7.0,
    turnSpeed: 3.3,
    hungerDrainMult: 1.18,
    damageTakenMult: 0.96,
    handlingSummary: '6本脚・翅なし / 長脚で高速行軍・直進重視の猛攻型',
    ecology: '巣を持たず大群で行軍する肉食遊牧アリ。巨大な鉤状の大顎で進路上のあらゆる獲物を食い尽くす。',
    weakness: '長い脚と行軍慣性により急旋回がやや大回り。静止すると空腹が進みやすい。',
    colorPrimary: 0xa66829,
    colorSecondary: 0x3d1e0d,
    colorAccent: 0xe6a145,
    spawnPos: { x: -14, y: 0, z: -44 },
    spawnZoneHint: '上野公園の草むら（開けた土道沿い）',
    ability: {
      type: 'swarm_rush',
      name: '軍隊突進フレンジー',
      description: '狂乱の行軍加速（2.4倍）＋噛みつき吸引オーラ展開！進路上の獲物を連続で噛み砕き（1.4倍まで）押し切る。',
      duration: 3.0,
      cooldown: 5.8,
      speedMultiplier: 2.4,
      bonusSizeAllowance: 1.4
    }
  },
  leafcutter_ant: {
    id: 'leafcutter_ant',
    categoryGroup: 'ant',
    modelUrl: './assets/models/leafcutter_ant.glb',
    name: 'ハキリアリ（葉切り蟻）',
    shortName: 'ハキリアリ',
    latinName: 'Atta cephalotes',
    legs: 6,
    hasWings: false,
    initialBodyLength: 0.011, // 11.0 mm
    maxHp: 135,
    // 重頭重装6本脚：動きは重厚だが打たれ強くグリップ良好
    moveSpeed: 9.6,
    acceleration: 8.5,
    friction: 11.0,
    turnSpeed: 3.1,
    hungerDrainMult: 0.92,
    damageTakenMult: 0.85,
    handlingSummary: '6本脚・翅なし / 重頭・高耐久の重戦車型',
    ecology: '巨大なハート型の頭部と胸の棘、ノコギリ大顎を持つ大型兵隊アリ。重い獲物も平然と切断・運搬する。',
    weakness: '重い頭部により移動速度が全アリ中最遅で、高速な獲物・逃走する敵の追跡が苦手。',
    colorPrimary: 0x7d3218,
    colorSecondary: 0x451a0c,
    colorAccent: 0xb8512a,
    spawnPos: { x: -22, y: 0, z: -44 },
    spawnZoneHint: '上野公園の草むら（落ち葉の積もる林縁）',
    ability: {
      type: 'leaf_cleave',
      name: 'ギザ刃切断＆重装甲',
      description: 'ノコギリ顎の超威力切断（格上1.5倍まで即斬）＋発動中は被ダメージ60%軽減の堅牢ガードを展開。',
      duration: 2.8,
      cooldown: 5.2,
      reachMultiplier: 2.7,
      damageReduction: 0.6,
      bonusSizeAllowance: 1.5
    }
  },
  emerald_wasp: {
    id: 'emerald_wasp',
    categoryGroup: 'other',
    modelUrl: './assets/models/emerald_wasp.glb',
    name: 'エメラルドゴキブリバチ',
    shortName: 'エメラルドバチ',
    latinName: 'Ampulex compressa',
    legs: 6,
    hasWings: true,
    initialBodyLength: 0.011, // 11.0 mm
    maxHp: 90,
    // 6本脚＋4枚翅：極めて軽快で空中機動力抜群、やや脆い
    moveSpeed: 12.8,
    acceleration: 13.0,
    friction: 7.5,
    turnSpeed: 4.8,
    hungerDrainMult: 1.0,
    damageTakenMult: 1.15,
    rainFlightMult: 0.68,
    handlingSummary: '6本脚・翅あり(4枚) / 軽快な立体機動＆精密ハンター型',
    ecology: '宝石のように輝く金属緑の体と赤い後脚を持つ狩りバチ。獲物の脳神経へ正確に毒針を撃ち込み無力化して操る。',
    weakness: '細身で最大HPが低い（90）。雨天時は翅が濡れて飛行速度が大きく落ち、集団戦に弱い。',
    colorPrimary: 0x059669,
    colorSecondary: 0x0284c7,
    colorAccent: 0xdc2626,
    spawnPos: { x: 14, y: 0, z: -56 },
    spawnZoneHint: '上野公園の草むら（花壇と木漏れ日エリア）',
    ability: {
      type: 'parasite_sting',
      name: '神経寄生スティング',
      description: '高速飛翔接近から神経毒針を注入！獲物を完全麻痺＆従属化（抵抗不能・1.75倍の格上も捕食可能）＋毒ダメージ。',
      duration: 4.2,
      cooldown: 5.5,
      flightSpeedMultiplier: 1.45,
      flightAltitudeFactor: 2.0,
      poisonDuration: 6.0,
      poisonDps: 14,
      bonusSizeAllowance: 1.75
    }
  },
  beetle: {
    id: 'beetle',
    categoryGroup: 'other',
    modelUrl: './assets/models/beetle.glb',
    name: 'カブトムシ（ヤマトカブト）',
    shortName: 'カブトムシ',
    latinName: 'Trypoxylus dichotomus',
    legs: 6,
    hasWings: true,
    initialBodyLength: 0.012, // 12.0 mm（最小サイズ個体から成長開始）
    maxHp: 140,
    // 重装甲6本脚＋翅：慣性が大きく重厚、最高速に乗ると力強いが旋回はやや重め
    moveSpeed: 9.8,
    acceleration: 6.5,
    friction: 4.5,
    turnSpeed: 2.7,
    hungerDrainMult: 0.95,
    damageTakenMult: 0.88,
    handlingSummary: '6本脚・翅あり(鞘翅) / 重厚・高耐久・強慣性ドリフト型',
    ecology: '堅牢なキチン甲羅とY字長角を持つ森の王者。クヌギやケヤキの幹を登り、角の一撃で相手を弾き飛ばす。',
    weakness: '重装甲ゆえ旋回と初動加速が重い。突進外しの隙を突かれやすい。',
    colorPrimary: 0x3b1e0e,
    colorSecondary: 0x592d16,
    colorAccent: 0x8c4a27,
    spawnPos: { x: -28, y: 0, z: -86 },
    spawnZoneHint: '上野公園の草むら（大樹・ケヤキ並木の根元付近）',
    ability: {
      type: 'horn_charge',
      name: '突進（ホーンチャージ）',
      description: '角を構えて猛進！長押し中のみ突進し離して即停止。スタン中の獲物をその場で捕食可能。',
      duration: 1.3,
      cooldown: 5.0,
      chargeSpeedMultiplier: 3.1,
      stunDuration: 4.5,
      bonusSizeAllowance: 1.85
    }
  },
  mantis: {
    id: 'mantis',
    categoryGroup: 'other',
    modelUrl: './assets/models/mantis.glb',
    name: 'カマキリ（オオカマキリ）',
    shortName: 'カマキリ',
    latinName: 'Tenodera aridifolia',
    legs: 6,
    hasWings: true,
    initialBodyLength: 0.011, // 11.0 mm
    maxHp: 110,
    // 6本脚・待ち伏せ型：旋回が鋭く、中程度の慣性
    moveSpeed: 10.5,
    acceleration: 10.0,
    friction: 8.0,
    turnSpeed: 4.6,
    hungerDrainMult: 1.0,
    damageTakenMult: 1.05,
    handlingSummary: '6本脚・翅あり / 鋭い旋回と長リーチの待ち伏せ型',
    ecology: '草むらに擬態して獲物を待つ肉食ハンター。棘の並んだ巨大な鎌状前脚で格上の獲物も逃さず捕獲する。',
    weakness: '細長い体で被弾面積が大きく、開けた舗装路では目立ちやすく擬態が効かない。',
    colorPrimary: 0x4ca626,
    colorSecondary: 0x6ec938,
    colorAccent: 0xb4eb5b,
    spawnPos: { x: 10, y: 0, z: -96 },
    spawnZoneHint: '上野公園の草むら（背の高い草地）',
    ability: {
      type: 'scythe_slash',
      name: 'つかみ＆鎌スラッシュ',
      description: '前方の扇状範囲を鋭い鎌で斬りつけ＆捕獲！自分より少し格上（体長1.65倍・+1段階まで）の獲物も即座に捕食できる。',
      duration: 0.6,
      cooldown: 4.2,
      reachMultiplier: 3.4,
      bonusSizeAllowance: 1.65
    }
  },
  dragonfly: {
    id: 'dragonfly',
    categoryGroup: 'other',
    modelUrl: './assets/models/dragonfly.glb',
    name: 'トンボ（オニヤンマ）',
    shortName: 'トンボ',
    latinName: 'Anotogaster sieboldii',
    legs: 6,
    hasWings: true,
    initialBodyLength: 0.010, // 10.0 mm
    maxHp: 95,
    // 4枚羽・ホバリング特性：滑空するような慣性（ドリフト感）があり移動速度が速い
    moveSpeed: 12.6,
    acceleration: 7.5,
    friction: 3.8,
    turnSpeed: 3.6,
    hungerDrainMult: 1.08,
    damageTakenMult: 1.10,
    rainFlightMult: 0.78,
    handlingSummary: '6本脚・翅あり(4枚) / 滑空ドリフト感のある超高速飛行型',
    ecology: '巨大な複眼と4枚の透明な翅を持つ空の覇者。水辺から都市上空まで縦横無尽に飛び回り獲物を急襲する。',
    weakness: '歩行脚が短く狭い地下トンネルで動きにくい。HPがやや低めで雨天は飛行が鈍る。',
    colorPrimary: 0x1a1a1a,
    colorSecondary: 0xf5c400,
    colorAccent: 0x00d98b,
    spawnPos: { x: 22, y: 0, z: -46 },
    spawnZoneHint: '上野公園の草むら（不忍池・排水溝入口付近）',
    ability: {
      type: 'aerial_hover',
      name: '飛行（エアリアルホバー）',
      description: '一定時間、空中に高く舞い上がって高速飛行！地上の捕食者や障害物を完全に回避し、上空から獲物を狙える。',
      duration: 5.5,
      cooldown: 7.0,
      flightSpeedMultiplier: 1.55,
      flightAltitudeFactor: 3.2
    }
  },
  spider: {
    id: 'spider',
    categoryGroup: 'other',
    modelUrl: './assets/models/spider.glb',
    name: 'クモ（ジョロウグモ）',
    shortName: 'クモ',
    latinName: 'Trichonephila clavata',
    legs: 8,
    hasWings: false,
    initialBodyLength: 0.009, // 9.0 mm
    maxHp: 115,
    // 8本脚・無翅：地面へのグリップが極めて強く、慣性がほぼ無くピタッと止まり全方向に素早く旋回できる
    moveSpeed: 10.8,
    acceleration: 20.0,
    friction: 16.0,
    turnSpeed: 5.2,
    hungerDrainMult: 0.90,
    damageTakenMult: 1.0,
    handlingSummary: '8本脚・翅なし / 慣性ゼロ級の超グリップ＆即停止旋回型',
    ecology: '8本の長い脚と8個の眼を持つ巣網の名手。粘着糸の罠を張り、足止めした獲物に噛みついて捕食する。',
    weakness: '羽がなく単独での空中飛行が苦手（上昇気流のみ滑空可）。長距離直線逃走より罠戦向き。',
    colorPrimary: 0x22262e,
    colorSecondary: 0xe6c300,
    colorAccent: 0xd92626,
    spawnPos: { x: -4, y: 0, z: -68 },
    spawnZoneHint: '上野公園の草むら（ベンチ＆水滴エリア）',
    ability: {
      type: 'web_trap',
      name: '巣トラップ',
      description: 'その場に粘着性の巣を展開（最大3個）。触れた獲物や捕食者を足止め（速度85%減）し、少し格上の獲物も食べやすくする。',
      duration: 18.0, // 巣の持続時間
      cooldown: 4.5,
      maxTraps: 3,
      trapSlowFactor: 0.15,
      bonusSizeAllowance: 1.45
    }
  }
};

// 成長段階と解放される要素（できることの拡大）
// 成長の証明を「行ける場所」「食べられる獲物」「使える動き」でプレイヤーに返す
export const GROWTH_STAGES = [
  {
    stage: 1,
    id: 'stage_same',
    name: '微小昆虫級',
    minGp: 0,
    nextGp: 450,
    minLength: 0.008, // 8mm
    maxLength: 0.032, // 32mm
    unlockedPreyCategory: 'same_species',
    unlockedLabel: '同種の小型昆虫・微小害虫',
    agencyHighlight: '草むらのミクロ世界を探索し、同種の小型虫を捕食。【壁面・樹木登攀】解禁！',
    unlockedAreas: [
      { name: '上野公園の草むら', desc: '身を隠せる安全な茂みとクローバー' },
      { name: '奥羽・北関東広大森林', desc: '巨木の幹や樹皮に群がる微小昆虫' },
      { name: '都心排水溝＆側溝', desc: '水分と小虫が集まる苔のパイプ' }
    ],
    unlockedMovements: [
      { name: '【壁面＆樹木登攀】[Wキー]', desc: 'ビルの外壁や木の幹を垂直に登り屋上・樹上へ到達' },
      { name: '基本移動 & [Space]固有能力', desc: '種族ごとのダッシュ/長押し突進/鎌/飛行/巣' }
    ],
    unlockedPreyList: [
      { name: '同種の小型個体・微小虫', reward: '+18〜28 GP' }
    ],
    description: 'まだ生まれたての小さな個体。目の前の小型昆虫を食べ、壁や木を登って生き延びよう。'
  },
  {
    stage: 2,
    id: 'stage_insects',
    name: '大型昆虫級',
    minGp: 450,
    nextGp: 1800,
    minLength: 0.032, // 3.2cm
    maxLength: 0.15,  // 15cm
    unlockedPreyCategory: 'other_insects',
    unlockedLabel: '他の昆虫（全5種・バッタ・セミ・甲虫等）',
    agencyHighlight: '他の昆虫を全て捕食可能！捕食吸引バキューム解禁',
    unlockedAreas: [
      { name: 'ケヤキ並木・武蔵野田園', desc: '樹液に集まる甲虫や稲穂のイナゴ' },
      { name: '秋葉原電気街路地', desc: '自販機ネオンに群がる走光性の虫' },
      { name: '浅草境内・郊外住宅生垣', desc: '石畳や庭木に潜む甲虫群' }
    ],
    unlockedMovements: [
      { name: '【捕食吸引バキューム】', desc: '捕食範囲1.45倍！近傍の獲物を自動吸引' },
      { name: '【屋上・樹冠探索】', desc: '高い場所からの見晴らしと樹上ハント' }
    ],
    unlockedPreyList: [
      { name: 'バッタ・カマキリ・トンボ', reward: '+35〜65 GP' },
      { name: 'カブトムシ・クモ・甲虫', reward: '+45〜80 GP' }
    ],
    description: '昆虫界の上位捕食者へ！捕食範囲が広がり、あらゆる昆虫を丸呑みできる。'
  },
  {
    stage: 3,
    id: 'stage_small_animals',
    name: '小動物ハンター級',
    minGp: 1800,
    nextGp: 6000,
    minLength: 0.15,  // 15cm
    maxLength: 0.85,  // 85cm
    unlockedPreyCategory: 'small_animals',
    unlockedLabel: 'ネズミ・スズメ・ハト・カエル・カニ',
    agencyHighlight: 'ネズミや鳥を捕食！【Shift/連打】パウンス猛跳躍＆水面浅瀬走破',
    unlockedAreas: [
      { name: '浅草通りコンビニ店内', desc: '商品棚下のネズミや食べかす' },
      { name: '豊洲埠頭・臨海コンテナ港', desc: '港湾のカニやウミネコの大群' },
      { name: '井の頭公園・池の浅瀬', desc: '水辺のカエルや水鳥' },
      { name: '多摩川河川敷・相模湾岸', desc: 'ススキ原の野ネズミ・アオサギ' }
    ],
    unlockedMovements: [
      { name: '【パウンス猛跳躍】[Shift]', desc: '前方へ大ジャンプ！段差や小川を一気に跳躍' },
      { name: '【水面浅瀬走破】', desc: '池や川の浅瀬を沈まずに高速疾走' }
    ],
    unlockedPreyList: [
      { name: 'ドブネズミ・ハツカネズミ', reward: '+88〜115 GP' },
      { name: 'ドバト・カラス・ウミネコ', reward: '+110〜165 GP' },
      { name: 'トウキョウダルマガエル・イソガニ', reward: '+75〜130 GP' }
    ],
    description: '昆虫の枠を超えた巨大化！猫や犬に警戒しつつ、小動物を狩って中型獣を目指せ。'
  },
  {
    stage: 4,
    id: 'stage_humans',
    name: '人間・中型動物級',
    minGp: 6000,
    nextGp: 14000,
    minLength: 0.85,  // 0.85m
    maxLength: 2.6,   // 2.6m
    unlockedPreyCategory: 'humans',
    unlockedLabel: '人間（実物大約1.7m）・野良猫・柴犬',
    agencyHighlight: '実物大人間・猫犬を捕食！【捕食者威嚇オーラ】で周囲の人間が恐慌逃走',
    unlockedAreas: [
      { name: '渋谷スクランブル交差点', desc: '過密な人波が逃げ惑う中心地' },
      { name: '東京駅丸の内仲通り', desc: 'ビジネスマンが往来するオフィス街' },
      { name: '六本木通り・森タワー下', desc: '夜のセレブや観光客' },
      { name: '新宿都有地広場', desc: '高層ビル群の足元' }
    ],
    unlockedMovements: [
      { name: '【捕食者威嚇オーラ】', desc: '接近するだけで人間がパニック停止（捕食容易）' },
      { name: '【人波押し退け突破】', desc: '人間と衝突しても減速せず突進捕食' },
      { name: '【縄張りマーキング】[Tキー]', desc: '地区拠点を制覇し永続テリトリーボーナス獲得' }
    ],
    unlockedPreyList: [
      { name: '歩行者・観光客・店員 (約1.7m)', reward: '+320〜420 GP' },
      { name: 'ビジネスマン・ランナー', reward: '+350〜460 GP' },
      { name: '野良猫・柴犬', reward: '+240〜310 GP' }
    ],
    description: '人間（約1.7m）を超える巨体に到達！大都会の真ん中で人間たちが悲鳴を上げて逃げ惑う。'
  },
  {
    stage: 5,
    id: 'stage_cars',
    name: '車両クラッシャー級',
    minGp: 14000,
    nextGp: 32000,
    minLength: 2.6,   // 2.6m
    maxLength: 7.0,   // 7.0m
    unlockedPreyCategory: 'cars',
    unlockedLabel: '乗用車（普通車約4.5m・タクシー・パトカー）',
    agencyHighlight: '車を丸呑み！【メガクエイク（地響き）】で周囲の車両を怯ませる',
    unlockedAreas: [
      { name: '東京タワー直下通り', desc: '観光タクシーやパトカー' },
      { name: '芝公園パーキング', desc: '駐車中の大型セダン' },
      { name: '秋葉原中央通り車道', desc: '痛車や配達車が疾走する車道' },
      { name: 'お台場臨海高速道路', desc: 'レインボーブリッジへ向かう乗用車' }
    ],
    unlockedMovements: [
      { name: '【メガクエイク（地響き）】', desc: '着地・突進時に衝撃波発生！車を揺らして停止' },
      { name: '【ガードレール踏み倒し】', desc: '道路の防護柵や小型標識を粉砕突破' },
      { name: '【縄張りマーキング】[Tキー]', desc: '地区拠点を制覇し永続テリトリーボーナス獲得' }
    ],
    unlockedPreyList: [
      { name: 'セダン・タクシー・痛車 (約4.5m)', reward: '+550〜720 GP' },
      { name: 'パトカー・高級オープンカー', reward: '+680〜850 GP' }
    ],
    description: 'もはや都市伝説を具現化した怪獣！道路を走る自動車ごとバリバリと噛み砕く。'
  },
  {
    stage: 6,
    id: 'stage_trucks',
    name: '巨大都市怪獣級',
    minGp: 32000,
    nextGp: 70000,
    minLength: 7.0,   // 7.0m
    maxLength: 18.0,  // 18.0m
    unlockedPreyCategory: 'trucks',
    unlockedLabel: '大型トラック（約11m）・路線バス・新幹線N700系（約27m）',
    agencyHighlight: '新幹線やバスすら丸呑み！【カイジュウ・ランページ】完全暴走モード',
    unlockedAreas: [
      { name: '品川新幹線車両基地', desc: '新幹線N700系が疾走する大動脈' },
      { name: '豊洲冷凍トラックヤード', desc: '大型冷凍車やターレの群れ' },
      { name: '超高層ビル屋上・東京全域', desc: 'すべてを見下ろす東京の絶対的頂点' }
    ],
    unlockedMovements: [
      { name: '【カイジュウ・ランページ】', desc: '常に巨大吸引オーラ展開！超大型車を丸呑み' },
      { name: '【超巨大跳躍】', desc: 'ビル街を飛び越える驚異の跳躍力' }
    ],
    unlockedPreyList: [
      { name: '大型輸送トラック・はとバス (約11m)', reward: '+1100〜1500 GP' },
      { name: '新幹線N700系 (約27m)', reward: '+2200 GP' }
    ],
    description: '体長10m超えの食物連鎖の頂点！大型トラックすら丸呑みにする東京の絶対支配者。'
  },
  {
    stage: 7,
    id: 'stage_titan',
    name: '超弩級災厄怪獣級',
    minGp: 70000,
    nextGp: 999999,
    minLength: 18.0,  // 18.0m
    maxLength: 999.0, // 成長上限完全撤廃！
    unlockedPreyCategory: 'buildings',
    unlockedLabel: '建造物破壊（ビル・家屋・電柱・タワー群）',
    agencyHighlight: '【建造物破壊】解禁！種族固有の技でビルを粉砕倒壊！成長上限完全撤廃！',
    unlockedAreas: [
      { name: '新宿高層ビル群・丸の内オフィス街', desc: '摩天楼をなぎ倒す怪獣バトル' },
      { name: '東京全域・20倍ミニ日本全土', desc: '大地を揺るがし都市を制覇する最終フェーズ' }
    ],
    unlockedMovements: [
      { name: '【建造物破壊アタック】', desc: 'ビルへ体当たり・斬撃・ダイブで粉砕崩壊！' },
      { name: '【無限巨大化】', desc: 'GPを獲得する限りどこまでも巨大化（限界なし）' }
    ],
    unlockedPreyList: [
      { name: 'オフィスビル・商業ビル粉砕', reward: '+1200〜2500 GP' },
      { name: '巨木・送電鉄塔なぎ倒し', reward: '+800〜1600 GP' }
    ],
    description: 'ビルを粉砕し大地を揺るがす最終進化！東京を蹂躙する超弩級災厄として君臨せよ！'
  }
];

// 捕食評価（コンボ・速さ・奇襲・大きさ・総合ランク）の定義
export const PREDATION_RATING = {
  // コンボ制限時間（秒）
  comboWindow: 4.2,
  // 総合ランク基準（ポイント）
  rankTiers: [
    { rank: 'SSS', minScore: 240, label: 'SSS 究極捕食神!!', color: '#ff0055', scale: 1.55 },
    { rank: 'S',   minScore: 160, label: 'S RANK 頂点捕食者!', color: '#ffaa00', scale: 1.35 },
    { rank: 'A',   minScore: 110, label: 'A RANK 鮮烈な狩り!', color: '#00e5ff', scale: 1.2 },
    { rank: 'B',   minScore: 70,  label: 'B RANK 見事な一撃!', color: '#55ff77', scale: 1.1 },
    { rank: 'C',   minScore: 40,  label: 'C RANK 好捕食!',     color: '#ffffff', scale: 1.0 },
    { rank: 'D',   minScore: 0,   label: 'D RANK 捕食成功',   color: '#aaaaaa', scale: 0.9 }
  ],
  // 特殊ボーナス
    bonuses: {
      speedBite: { name: 'SPEED BITE!', desc: '猛烈な速度で突撃捕食！', multiplier: 1.25, badge: '⚡ SPEED' },
      stealthAmbush: { name: 'STEALTH AMBUSH!', desc: '眠っている獲物を奇襲！', multiplier: 1.30, badge: '💤 AMBUSH' },
      tacticalStrike: { name: 'TACTICAL STRIKE!', desc: '固有能力で仕留めた！', multiplier: 1.25, badge: '🎯 TACTIC' },
      giantSlayer: { name: 'GIANT SLAYER!', desc: '自分より大きな格上を撃破！', multiplier: 1.50, badge: '👑 GIANT' },
      pounceStrike: { name: 'POUNCE STRIKE!', desc: 'パウンス猛跳躍からの急襲！', multiplier: 1.35, badge: '🦘 POUNCE' },
      cleanAmbush: { name: 'CLEAN AMBUSH!', desc: '無警戒の獲物を奇襲で仕留めた！', multiplier: 1.35, badge: '🗡️ CLEAN KILL' },
      hiddenFeast: { name: 'HIDDEN FEAST!', desc: '隠密地帯で痕跡を残さず完食！', multiplier: 1.30, badge: '🌿 NO TRACE' },
      styleMaster: { name: 'HUNT STYLE!', desc: '昆虫固有の狩りの型で拘束撃破！', multiplier: 1.25, badge: '🐞 STYLE' }
    }
  };

/**
 * §5-3 移動の解像度とテンポ：3段階の移動速度モード定義
 */
export const MOVEMENT_MODES = {
  sneak: {
    id: 'sneak',
    name: '忍び歩き',
    icon: '🐾',
    speedMult: 0.42,
    noiseMult: 0.15,
    energyDrainMult: 0.65,
    stealthBonus: 0.28,
    turnMult: 1.25,
    accelMult: 0.85,
    desc: '遅いが足音をほぼ消し、獲物に気づかれず背後から奇襲できる'
  },
  normal: {
    id: 'normal',
    name: '通常移動',
    icon: '🚶',
    speedMult: 0.88,
    noiseMult: 0.65,
    energyDrainMult: 1.0,
    stealthBonus: 0.0,
    turnMult: 1.0,
    accelMult: 1.0,
    desc: '標準的な移動テンポ。地面の材質に応じた足音が出る'
  },
  sprint: {
    id: 'sprint',
    name: '疾走',
    icon: '💨',
    speedMult: 1.28,
    noiseMult: 1.55,
    energyDrainMult: 2.1,
    stealthBonus: -0.35,
    turnMult: 0.76,
    accelMult: 1.2,
    desc: '速いが足音と痕跡が大きく広がり、エネルギー消費も増える'
  }
};

/**
 * §5-3 地面の材質ごとの移動速度・足音（検知直結）・グリップ係数
 */
export const SURFACE_MATERIALS = {
  grass: {
    id: 'grass',
    name: '草むら・芝',
    icon: '🌿',
    speedMult: 0.88,
    noiseMult: 0.35,
    gripMult: 0.92
  },
  fallen_leaves: {
    id: 'fallen_leaves',
    name: '落ち葉・林床',
    icon: '🍂',
    speedMult: 0.85,
    noiseMult: 1.28,
    gripMult: 0.85
  },
  concrete: {
    id: 'concrete',
    name: '舗装路・石畳',
    icon: '🛣️',
    speedMult: 1.06,
    noiseMult: 1.32,
    gripMult: 1.05
  },
  soil: {
    id: 'soil',
    name: '土・巣穴',
    icon: '🪨',
    speedMult: 0.98,
    noiseMult: 0.48,
    gripMult: 1.0
  },
  water: {
    id: 'water',
    name: '水辺・水路',
    icon: '💧',
    speedMult: 0.78,
    noiseMult: 1.42,
    gripMult: 0.65
  },
  wood: {
    id: 'wood',
    name: '樹上・木道',
    icon: '🪵',
    speedMult: 0.94,
    noiseMult: 0.48,
    gripMult: 1.15
  },
  snow: {
    id: 'snow',
    name: '雪原・氷雪',
    icon: '❄️',
    speedMult: 0.80,
    noiseMult: 0.32,
    gripMult: 0.78
  },
  volcanic: {
    id: 'volcanic',
    name: '火山岩・砂礫',
    icon: '🌋',
    speedMult: 0.90,
    noiseMult: 1.18,
    gripMult: 0.92
  },
  sand_coral: {
    id: 'sand_coral',
    name: '珊瑚砂浜・亜熱帯',
    icon: '🏝️',
    speedMult: 0.86,
    noiseMult: 0.45,
    gripMult: 0.84
  }
};

/**
 * §5-1 昆虫5種ごとの狩りの型（接触即死廃止 → 固有の拘束・格闘手順）
 */
export const INSECT_HUNT_STYLES = {
  beetle: {
    id: 'horn_pin',
    name: '角突進・転倒押さえ込み',
    shortLabel: '転倒押さえ込み',
    restraintType: 'flipped',
    actionVerb: 'ひっくり返して角で押さえ込み中！',
    duration: 3.8,
    counterReduction: 0.65,
    dpsMult: 1.35,
    canDragLive: false
  },
  mantis: {
    id: 'scythe_grapple',
    name: '鎌ロック・反撃封じ拘束',
    shortLabel: '鎌ホールド拘束',
    restraintType: 'grappled',
    actionVerb: '両鎌で捕獲し反撃を抑え込み中！',
    duration: 3.6,
    counterReduction: 0.78,
    dpsMult: 1.40,
    canDragLive: false
  },
  spider: {
    id: 'web_restraint',
    name: '粘着糸拘束・時間勝負',
    shortLabel: '粘着糸拘束',
    restraintType: 'webbed',
    actionVerb: '粘着糸で拘束中（解ける前に仕留めろ！）',
    duration: 4.6,
    counterReduction: 0.88,
    dpsMult: 1.32,
    canDragLive: false
  },
  dragonfly: {
    id: 'aerial_snatch',
    name: '空中捕捉・着地叩きつけ',
    shortLabel: '空中捕捉スラム',
    restraintType: 'air_snatched',
    actionVerb: '空中で捕捉し着地フィニッシュ中！',
    duration: 3.4,
    counterReduction: 0.72,
    dpsMult: 1.45,
    canDragLive: false
  },
  ant: {
    id: 'bite_and_drag',
    name: '大顎噛みつき・巣穴引きずり',
    shortLabel: '噛みつき引きずり',
    restraintType: 'bitten_drag',
    actionVerb: '大顎で噛みつき＆安全地帯へ引きずり可能！',
    duration: 4.2,
    counterReduction: 0.60,
    dpsMult: 1.28,
    canDragLive: true
  },
  fire_ant: {
    id: 'venom_pin',
    name: '毒針注入・麻痺拘束',
    shortLabel: '毒針麻痺拘束',
    restraintType: 'poisoned',
    actionVerb: '神経毒を注入して動きを鈍らせ噛み砕く！',
    duration: 3.9,
    counterReduction: 0.68,
    dpsMult: 1.38,
    canDragLive: true
  },
  samurai_ant: {
    id: 'sabre_lock',
    name: 'サーベル大顎ロック・切断',
    shortLabel: '大顎ロック斬撃',
    restraintType: 'grappled',
    actionVerb: '湾曲した大顎で急所を挟み切り裂いている！',
    duration: 3.4,
    counterReduction: 0.76,
    dpsMult: 1.45,
    canDragLive: true
  },
  army_ant: {
    id: 'frenzy_swarm_bite',
    name: '鉤顎連撃・行軍押込み',
    shortLabel: '鉤顎ラッシュ拘束',
    restraintType: 'bitten_drag',
    actionVerb: '鉤状の大顎で連続噛みつき！逃がさず圧倒中！',
    duration: 3.5,
    counterReduction: 0.65,
    dpsMult: 1.48,
    canDragLive: true
  },
  leafcutter_ant: {
    id: 'saw_mandible_shear',
    name: 'ノコギリ顎切断・重圧拘束',
    shortLabel: 'ノコギリ切断拘束',
    restraintType: 'flipped',
    actionVerb: '強靭なノコギリ顎で外殻を断ち切っている！',
    duration: 4.0,
    counterReduction: 0.80,
    dpsMult: 1.38,
    canDragLive: true
  },
  emerald_wasp: {
    id: 'neuro_parasite_sting',
    name: '神経節スティング・洗脳拘束',
    shortLabel: '神経寄生拘束',
    restraintType: 'parasitized',
    actionVerb: '脳神経に毒針を撃ち込み無抵抗化＆寄生捕食！',
    duration: 3.2,
    counterReduction: 0.90,
    dpsMult: 1.42,
    canDragLive: false
  }
};

/**
 * §5-1 獲物の状態機械（6状態）
 */
export const PREY_HUNT_STATES = {
  unaware: { id: 'unaware', label: '無警戒', color: '#22ff66', ringHex: 0x22ff66 },
  alert: { id: 'alert', label: '警戒 (？)', color: '#facc15', ringHex: 0xfacc15 },
  fleeing: { id: 'fleeing', label: '逃走 (！)', color: '#fb923c', ringHex: 0xfb923c },
  cornered: { id: 'cornered', label: '追い詰め', color: '#f97316', ringHex: 0xf97316 },
  wounded: { id: 'wounded', label: '負傷・格闘中', color: '#ef4444', ringHex: 0xef4444 },
  dead: { id: 'dead', label: '仕留め(捕食/運搬可)', color: '#a855f7', ringHex: 0xa855f7 }
};

/**
 * §5-2 サバイバル要素（空腹・部位負傷・安全地帯休息・痕跡ヒート・天候）
 */
export const SURVIVAL_CONFIG = {
  maxEnergy: 100,
  baseMetabolismPerSec: 0.55,
  hungryThreshold: 30,
  starvingThreshold: 10,
  safeRestHealHpPerSec: 18.0,
  safeRestCureProgressPerSec: 46.0, // 約2.2秒の安全地帯休息で部位損傷1箇所を完治
  injuryTypes: {
    legs: {
      id: 'legs',
      name: '脚の損傷',
      icon: '🦵',
      speedMult: 0.64,
      turnMult: 0.72,
      desc: '移動速度 -36%・旋回低下'
    },
    wings: {
      id: 'wings',
      name: '翅の損傷',
      icon: '🪽',
      flightMult: 0.58,
      pounceMult: 0.65,
      desc: '飛行高度・跳躍力 -40%'
    },
    mandibles: {
      id: 'mandibles',
      name: '大顎・鎌の損傷',
      icon: '🦷',
      attackMult: 0.72,
      feedSpeedMult: 0.75,
      desc: '格闘攻撃・捕食速度 -28%'
    }
  },
  weatherTypes: {
    clear: {
      id: 'clear',
      name: '晴天',
      icon: '☀️',
      visionMult: 1.0,
      soundMult: 1.0,
      scentMult: 1.0,
      flightSpeedMult: 1.0,
      fogNearMult: 1.0,
      fogFarMult: 1.0,
      desc: '視界良好。音と匂いが遠くまで伝わる'
    },
    rain: {
      id: 'rain',
      name: '雨天',
      icon: '🌧️',
      visionMult: 0.80,
      soundMult: 0.55,
      scentMult: 0.60,
      flightSpeedMult: 0.85,
      fogNearMult: 0.75,
      fogFarMult: 0.75,
      desc: '雨音で足音が消え匂いも流れる隠密狩りの好機'
    },
    fog: {
      id: 'fog',
      name: '濃霧',
      icon: '🌫️',
      visionMult: 0.62,
      soundMult: 1.05,
      scentMult: 0.90,
      flightSpeedMult: 0.95,
      fogNearMult: 0.48,
      fogFarMult: 0.52,
      desc: '深い霧で人間や鳥の視界距離が大幅に低下'
    }
  }
};

/**
 * 開始直後の安全圏・猶予設定（スポーン周辺での不意打ち・被弾防止）
 */
export const SAFE_START_CONFIG = {
  spawnSafeRadius: 28.0, // スポーン地点から半径28mを初期安全圏とする
  graceDurationSec: 15.0 // 開始直後15秒間は敵の出現・索敵・攻撃に猶予を入れる
};

// HUDの「今食べられる獲物の一覧」表示用定義
export const PREY_UNLOCK_LIST = [
  {
    category: 'same_species',
    label: '同種の昆虫（小型個体）',
    requiredStage: 1,
    requiredStageName: '微小昆虫級'
  },
  {
    category: 'other_insects',
    label: '他の昆虫（全5種・甲虫等）',
    requiredStage: 2,
    requiredStageName: '大型昆虫級'
  },
  {
    category: 'small_animals',
    label: 'ネズミ・猫・犬',
    requiredStage: 3,
    requiredStageName: '小動物ハンター級'
  },
  {
    category: 'humans',
    label: '人間（約1.7m）・猫・犬',
    requiredStage: 4,
    requiredStageName: '人間・中型動物級'
  },
  {
    category: 'cars',
    label: '車（普通車約4.5m・パトカー）',
    requiredStage: 5,
    requiredStageName: '車両クラッシャー級'
  },
  {
    category: 'trucks',
    label: '大型トラック（約11m）・新幹線',
    requiredStage: 6,
    requiredStageName: '巨大都市怪獣級'
  },
  {
    category: 'buildings',
    label: '建造物破壊（ビル・家屋・鉄塔）',
    requiredStage: 7,
    requiredStageName: '超弩級災厄怪獣級'
  }
];

// 東京の実在の東西南北（北=-Z, 南=+Z, 西=-X, 東=+X）に合わせて配置した全ゾーン定義
// 優先度（priority）が高い内部空間・ミクロ拠点から先に判定する
export const ZONES = [
  // --- 既存ミクロ拠点 (優先度 90〜100) ---
  {
    id: 'inside_car',
    name: '車の中（芝公園パーキング）',
    priority: 100,
    description: '東京タワー近くの駐車場に停まっている赤い大型セダンの車内。シートやマットに食べかすや小虫が潜む。',
    bounds: { minX: -36, maxX: -18, minY: -0.5, maxY: 6.5, minZ: 18, maxZ: 30 }
  },
  {
    id: 'underground_tunnel',
    name: '巣穴・土中空間（上野〜北森地下ネットワーク）',
    priority: 96,
    isUnderground: true,
    description: '公園や森の地下に広がる巨大なアリの巣穴と巨木の根の土中空間。垂れ下がる根と発光キノコが道を照らし、地上の天敵から完全に隠れられる。',
    bounds: { minX: -120, maxX: 20, minY: -18, maxY: -1.1, minZ: -230, maxZ: -44 }
  },
  {
    id: 'drainage_pipe',
    name: '排水溝グレーチング・都心地下排水路入口',
    priority: 95,
    isUnderground: true,
    description: '上野公園南端から都心地下排水路ネットワークへ続くグレーチング開口部と水路。湿気と水流・苔があり人間から隠れられる。',
    bounds: { minX: 14, maxX: 30, minY: -16, maxY: 4.5, minZ: -42, maxZ: 10 }
  },
  {
    id: 'drainage_network_zone',
    name: '地下排水路ネットワーク（都心下水路・貯水路）',
    priority: 95,
    isUnderground: true,
    description: '上野・秋葉原・丸の内・芝公園を地下で結ぶ広大なコンクリート排水路網。水流と発光苔があり、地上の人間からは検知されない。',
    bounds: { minX: -16, maxX: 66, minY: -16, maxY: -1.1, minZ: -58, maxZ: 86 }
  },
  {
    id: 'subway_tunnel_zone',
    name: '都心地下トンネル（新宿〜丸の内〜渋谷メトロ網）',
    priority: 94,
    isUnderground: true,
    description: '高層ビル群の遥か地下を貫く地下鉄風直線トンネルと地下駅コンコース広間。高い天井と誘導灯を備え、中型成長段階でも移動可能。',
    bounds: { minX: -140, maxX: 30, minY: -18, maxY: -1.1, minZ: -108, maxZ: 120 }
  },
  // --- §6 ミニ日本全土：各地域の地下空間ゾーン (優先度 93) ---
  {
    id: 'ug_hokkaido_drainage_zone',
    regionId: 'hokkaido',
    name: '北海道・雪解け地下排水路',
    priority: 93,
    isUnderground: true,
    description: '札幌市街の地下を流れる雪解け水用の大型排水路。凍結を避けた昆虫や小動物が集まる。',
    bounds: { minX: 700, maxX: 830, minY: -18, maxY: -1.1, minZ: -1620, maxZ: -1490 }
  },
  {
    id: 'ug_tohoku_cavern_zone',
    regionId: 'tohoku',
    name: '東北・山間鍾乳洞',
    priority: 93,
    isUnderground: true,
    description: '仙台・蔵王の山麓地下に広がる石灰岩の鍾乳洞。冷涼な湧水と発光苔が広がる。',
    bounds: { minX: 500, maxX: 620, minY: -18, maxY: -1.1, minZ: -870, maxZ: -740 }
  },
  {
    id: 'ug_chubu_cavern_zone',
    regionId: 'chubu',
    name: '中部・山岳鍾乳洞',
    priority: 93,
    isUnderground: true,
    description: '中部高地・名古屋近郊の地下に広がる鍾乳洞ネットワーク。地上の天敵から完全に隠れられる。',
    bounds: { minX: -980, maxX: -850, minY: -18, maxY: -1.1, minZ: 190, maxZ: 330 }
  },
  {
    id: 'ug_kansai_subway_zone',
    regionId: 'kansai',
    name: '関西・地方地下排水連絡路',
    priority: 93,
    isUnderground: true,
    description: '大阪城・通天閣エリアの地下を結ぶ大型地下排水連絡路と貯水広間。',
    bounds: { minX: -1595, maxX: -1475, minY: -18, maxY: -1.1, minZ: 365, maxZ: 505 }
  },
  {
    id: 'ug_chugoku_cavern_zone',
    regionId: 'chugoku',
    name: '中国・カルスト鍾乳洞',
    priority: 93,
    isUnderground: true,
    description: '中国地方の石灰岩台地地下に形成された広大なカルスト鍾乳洞。地下水流が流れる。',
    bounds: { minX: -2275, maxX: -2145, minY: -18, maxY: -1.1, minZ: 425, maxZ: 560 }
  },
  {
    id: 'ug_shikoku_shelter_zone',
    regionId: 'shikoku',
    name: '四国・防空壕跡地下坑道',
    priority: 93,
    isUnderground: true,
    description: '松山城下の山腹に掘られた古い防空壕跡の地下坑道。木組みの支柱と広い退避室が続く。',
    bounds: { minX: -2055, maxX: -1925, minY: -18, maxY: -1.1, minZ: 815, maxZ: 950 }
  },
  {
    id: 'ug_kyushu_drainage_zone',
    regionId: 'kyushu',
    name: '九州・地方排水路＆溶岩洞',
    priority: 93,
    isUnderground: true,
    description: '熊本・阿蘇山麓の地下に広がる地方排水路と火山性溶岩洞の複合地下空間。',
    bounds: { minX: -2875, maxX: -2745, minY: -18, maxY: -1.1, minZ: 955, maxZ: 1090 }
  },
  {
    id: 'ug_okinawa_cavern_zone',
    regionId: 'okinawa',
    name: '沖縄・琉球石灰岩鍾乳洞',
    priority: 93,
    isUnderground: true,
    description: '首里城下の琉球石灰岩層に広がる亜熱帯の鍾乳洞。エメラルド色の地下湧水が輝く。',
    bounds: { minX: -2825, maxX: -2695, minY: -18, maxY: -1.1, minZ: 2045, maxZ: 2180 }
  },
  {
    id: 'convenience_store',
    name: 'コンビニ店内（浅草通り店）',
    priority: 85,
    description: '隅田川・スカイツリー近くに建つ24時間営業コンビニ「INSECT MART」店内。商品棚やレジ、床の食べかすがある。',
    bounds: { minX: 86, maxX: 132, minY: -0.5, maxY: 14, minZ: -38, maxZ: 4 }
  },

  // --- 新規地区ミクロ拠点 (優先度 80〜89) ---
  {
    id: 'micro_akiba_vending',
    name: '自販機裏の配線溝（秋葉原）',
    priority: 89,
    description: '秋葉原電気街の路地裏に並ぶ自販機群の裏側とコンクリート側溝。電子基板の埃と小銭、微小昆虫が潜む。',
    bounds: { minX: 30, maxX: 46, minY: -0.5, maxY: 4.0, minZ: -48, maxZ: -34 }
  },
  {
    id: 'micro_marunouchi_grill',
    name: '地下換気口グリル（丸の内）',
    priority: 88,
    description: '東京駅丸の内口の行幸通り脇にある巨大な地下鉄換気グリル。温かい排気と枯れ葉、パンくずが溜まる。',
    bounds: { minX: 4, maxX: 18, minY: -3.5, maxY: 3.0, minZ: -8, maxZ: 8 }
  },
  {
    id: 'micro_asakusa_eaves',
    name: '仲見世軒下の瓦隙間（浅草）',
    priority: 87,
    description: '浅草仲見世通りの木造店舗の軒下・古い瓦の隙間。雨風をしのぐハトの羽毛や蜘蛛の巣が密集。',
    bounds: { minX: 74, maxX: 90, minY: 1.5, maxY: 7.5, minZ: -100, maxZ: -84 }
  },
  {
    id: 'micro_roppongi_car',
    name: '高級車のホイールハウス（六本木）',
    priority: 86,
    description: '六本木ヒルズ地下ロータリーに停車する高級オープンカーのタイヤハウスとアンダーカバーの隙間。',
    bounds: { minX: -48, maxX: -36, minY: -0.2, maxY: 4.5, minZ: 56, maxZ: 68 }
  },
  {
    id: 'micro_toyosu_styrofoam',
    name: '発泡スチロール集積所（豊洲）',
    priority: 85,
    description: '豊洲市場水産棟裏の発泡スチロール箱の山と排水溝。魚のアラや溶け水があり、海鳥の目を盗んで餌を漁る絶好の隠れ家。',
    bounds: { minX: 246, maxX: 264, minY: -0.5, maxY: 6.0, minZ: 152, maxZ: 170 }
  },
  {
    id: 'micro_shinagawa_ballast',
    name: '新幹線バラスト砕石隙間（品川）',
    priority: 84,
    description: '品川車両基地のレール下、幾重にも敷き詰められた砕石（バラスト）の迷宮。鉄粉と油の匂い、ヤモリや甲虫の巣。',
    bounds: { minX: 0, maxX: 16, minY: -0.8, maxY: 3.5, minZ: 146, maxZ: 164 }
  },
  {
    id: 'micro_ikebukuro_trash',
    name: '路地裏ゴミコンテナ裏（池袋）',
    priority: 83,
    description: '池袋東口繁華街の雑居ビル隙間にある大型ゴミコンテナの裏。繁華街の残飯とダンボール、コバエやネズミが集まる。',
    bounds: { minX: -134, maxX: -116, minY: -0.5, maxY: 5.0, minZ: -212, maxZ: -196 }
  },
  {
    id: 'micro_inokashira_pier',
    name: 'ボート桟橋の木杭下（井の頭）',
    priority: 82,
    description: '井の頭池のスワンボート乗り場桟橋を支える湿った木杭の足元。水苔と水生小動物、トンボの羽化跡が残る。',
    bounds: { minX: -282, maxX: -266, minY: -1.8, maxY: 3.0, minZ: 2, maxZ: 18 }
  },
  {
    id: 'micro_tamagawa_driftwood',
    name: '漂着流木とテトラポッド（多摩川）',
    priority: 81,
    description: '多摩川河川敷の水際にある巨大な消波ブロックと流木の空洞。河原の小石と砂地、バッタやトビケラが潜む。',
    bounds: { minX: -104, maxX: -86, minY: -0.8, maxY: 4.5, minZ: 282, maxZ: 300 }
  },

  // --- 既存広域ゾーン (優先度 40〜50) ---
  {
    id: 'park_grass',
    name: '公園の草むら（上野公園・不忍池）',
    priority: 50,
    description: '北エリアに広がる上野恩賜公園と不忍池。桜やケヤキ、草の葉、水滴、食べかすが点在するスタート地点。',
    bounds: { minX: -55, maxX: 65, minY: -1.5, maxY: 120, minZ: -160, maxZ: -10 }
  },
  {
    id: 'akihabara',
    name: '秋葉原（電気街・高架下）',
    priority: 48,
    description: '上野と東京駅の中間に位置する電子機器とアニメ文化の世界的中心地。雑居ビル群と総武線高架橋が交差する。',
    bounds: { minX: 18, maxX: 65, minY: -1.5, maxY: 130, minZ: -65, maxZ: -20 }
  },
  {
    id: 'marunouchi',
    name: '東京駅・丸の内オフィス街',
    priority: 46,
    description: '日本の中心・東京駅赤レンガ駅舎と、整然と並ぶ超高層オフィスビル群。行幸通りのケヤキ並木が美しい。',
    bounds: { minX: -25, maxX: 45, minY: -1.5, maxY: 160, minZ: -20, maxZ: 25 }
  },
  {
    id: 'residential',
    name: '住宅街（墨田・東京スカイツリー街区）',
    priority: 45,
    description: '東エリア・隅田川の東岸に広がる墨田区の下町住宅街と、高さ際立つ東京スカイツリー（押上）周辺エリア。',
    bounds: { minX: 65, maxX: 185, minY: -1.5, maxY: 160, minZ: -160, maxZ: 55 }
  },
  {
    id: 'asakusa',
    name: '浅草・両国（下町・寺町）',
    priority: 44,
    description: '上野の東、隅田川沿いに広がる浅草寺雷門・五重塔と両国国技館。歴史ある木造建築と下町風情が残る。',
    bounds: { minX: 55, maxX: 115, minY: -1.5, maxY: 120, minZ: -125, maxZ: -60 }
  },
  {
    id: 'parking_lot',
    name: '駐車場（東京タワー・お台場湾岸）',
    priority: 42,
    description: '中央南の港区・東京タワー前の駐車場から、レインボーブリッジを渡った南東の東京湾・お台場（球体ビル）までの湾岸エリア。',
    bounds: { minX: -55, maxX: 185, minY: -1.5, maxY: 140, minZ: -10, maxZ: 175 }
  },
  {
    id: 'roppongi',
    name: '六本木（ヒルズ・歓楽街）',
    priority: 41,
    description: '渋谷と東京タワーの中間にそびえる六本木ヒルズ（森タワー風）と、国際色豊かな高級歓楽街。',
    bounds: { minX: -75, maxX: -15, minY: -1.5, maxY: 160, minZ: 35, maxZ: 90 }
  },
  {
    id: 'station_plaza',
    name: '駅前（新宿高層ビル群・渋谷スクランブル）',
    priority: 40,
    description: '北西の新宿（東京都庁・超高層ビル街）から南西の渋谷（スクランブル交差点・駅ビル・大型ビジョン）へ続く大都市ターミナル。',
    bounds: { minX: -185, maxX: -55, minY: -1.5, maxY: 150, minZ: -160, maxZ: 175 }
  },

  // --- 新規外周・広域地区 (優先度 34〜39) ---
  {
    id: 'toyosu',
    name: '豊洲市場・湾岸埠頭',
    priority: 39,
    description: 'お台場の北東に位置する世界最大の水産仲卸市場とコンテナ埠頭。海風が吹き抜け、巨大なクレーンが並ぶ。',
    bounds: { minX: 185, maxX: 355, minY: -1.5, maxY: 140, minZ: 85, maxZ: 250 }
  },
  {
    id: 'shinagawa',
    name: '品川（車両基地・港南運河）',
    priority: 38,
    description: '東京タワー南方に広がる新幹線車両基地と品川駅港南口のビル群、運河沿いの巨大工業・物流拠点。',
    bounds: { minX: -45, maxX: 55, minY: -1.5, maxY: 150, minZ: 115, maxZ: 215 }
  },
  {
    id: 'ikebukuro',
    name: '池袋（サンシャイン・巨大駅）',
    priority: 37,
    description: '新宿の北方に位置する東京北西の巨大副都心。サンシャイン60の超高層タワーと賑やかな繁華街が広がる。',
    bounds: { minX: -185, maxX: -60, minY: -1.5, maxY: 170, minZ: -285, maxZ: -145 }
  },
  {
    id: 'inokashira',
    name: '井の頭公園（武蔵野森林池）',
    priority: 36,
    description: '新宿・渋谷の西、武蔵野の大自然が残る井の頭恩賜公園。鬱蒼としたクヌギ・ケヤキ林と神田川源流の池。',
    bounds: { minX: -360, maxX: -175, minY: -1.5, maxY: 120, minZ: -75, maxZ: 95 }
  },
  {
    id: 'tamagawa',
    name: '多摩川河川敷（ススキ野原）',
    priority: 35,
    description: '東京都の最南端、神奈川県境を流れる多摩川の大河川敷。どこまでも続くススキ野原と砂利中州、広大な大空。',
    bounds: { minX: -220, maxX: 30, minY: -1.5, maxY: 110, minZ: 215, maxZ: 350 }
  },
  // --- 20倍拡張＋§6 ミニ日本全土：全9地域ゾーン＆地域地下ゾーン ---
  {
    id: 'yokohama_minatomirai',
    regionId: 'kanto',
    name: '関東・横浜みなとみらい（臨海高層街・赤レンガ）',
    priority: 36,
    description: '東京湾南西岸に広がる横浜みなとみらい。ランドマークタワー、大観覧車、赤レンガ倉庫が並び、西方に富士山を望む。',
    bounds: { minX: -95, maxX: 215, minY: -2, maxY: 180, minZ: 380, maxZ: 660 }
  },
  {
    id: 'region_hokkaido',
    regionId: 'hokkaido',
    name: '北海道（雪原・札幌時計台・五稜郭・大雪山）',
    priority: 30,
    isNaturalStealth: true,
    biome: 'snow',
    description: '津軽海峡の北に広がる白銀の北国。函館の星形要塞・五稜郭、札幌時計台、雄大な大雪山連峰と雪原針葉樹林が広がる。',
    bounds: { minX: 340, maxX: 1560, minY: -2, maxY: 260, minZ: -1980, maxZ: -1200 }
  },
  {
    id: 'region_tohoku',
    regionId: 'tohoku',
    name: '東北（仙台市街・松島湾・蔵王連峰）',
    priority: 29,
    isNaturalStealth: true,
    biome: 'cool_forest',
    description: '関東の北東に広がるみちのくの自然と杜の都。蔵王の火口湖、ケヤキ並木の仙台市街、多島海の松島湾を擁する。',
    bounds: { minX: 160, maxX: 1120, minY: -2, maxY: 240, minZ: -1160, maxZ: -380 }
  },
  {
    id: 'north_forest',
    regionId: 'kanto',
    name: '奥羽・北関東広大森林（巨木・山岳）',
    priority: 28,
    isNaturalStealth: true,
    biome: 'cool_forest',
    description: '東京の北に広がる広大な原生林。巨木クヌギの樹冠が連なり、微小昆虫の宝庫であり隠蔽の主戦場。',
    bounds: { minX: -360, maxX: 220, minY: -2, maxY: 200, minZ: -1160, maxZ: -330 }
  },
  {
    id: 'region_chubu',
    regionId: 'chubu',
    name: '中部（富士山・日本アルプス・立山連峰・名古屋城）',
    priority: 27,
    isNaturalStealth: true,
    biome: 'alpine',
    description: '関東の西にそびえる日本の屋根。関東・中部両地域から望む富士山、立山連峰、日本アルプスの稜線、金のしゃちほこ輝く名古屋城を擁する。',
    bounds: { minX: -1160, maxX: -360, minY: -2, maxY: 320, minZ: -560, maxZ: 520 }
  },
  {
    id: 'region_kansai',
    regionId: 'kansai',
    name: '関西（大阪城・通天閣・京都五重塔・神戸ポートタワー・琵琶湖）',
    priority: 27,
    biome: 'laurel',
    description: '中部の西に広がる歴史と商都の近畿圏。広大な琵琶湖、古都京都の五重塔、大阪城と通天閣、港町神戸ポートタワーが並ぶ。',
    bounds: { minX: -1790, maxX: -1160, minY: -2, maxY: 240, minZ: -140, maxZ: 660 }
  },
  {
    id: 'region_chugoku',
    regionId: 'chugoku',
    name: '中国（宮島大鳥居・原爆ドーム・瀬戸内海の島々）',
    priority: 27,
    isNaturalStealth: true,
    biome: 'laurel',
    description: '関西の西、穏やかな瀬戸内海を望む山陽・山陰地方。海に立つ宮島の大鳥居、原爆ドーム、多島美の瀬戸内海の島々を擁する。',
    bounds: { minX: -2440, maxX: -1790, minY: -2, maxY: 220, minZ: 120, maxZ: 740 }
  },
  {
    id: 'region_shikoku',
    regionId: 'shikoku',
    name: '四国（松山城・鳴門の渦・四国山地）',
    priority: 27,
    isNaturalStealth: true,
    biome: 'laurel',
    description: '瀬戸内海の南に浮かぶ緑豊かな島。豪快に渦巻く鳴門の渦、急峻な四国山地、丘上にそびえる松山城がそろう。',
    bounds: { minX: -2180, maxX: -1480, minY: -2, maxY: 240, minZ: 700, maxZ: 1180 }
  },
  {
    id: 'region_kyushu',
    regionId: 'kyushu',
    name: '九州（福岡タワー・熊本城・阿蘇カルデラ・桜島）',
    priority: 27,
    isNaturalStealth: true,
    biome: 'volcanic',
    description: '関門海峡の西に広がる火の国・九州。海辺の福岡タワー、漆黒の熊本城、雄大な阿蘇カルデラ、噴煙を上げる活火山・桜島を擁する。',
    bounds: { minX: -3120, maxX: -2420, minY: -2, maxY: 280, minZ: 560, maxZ: 1640 }
  },
  {
    id: 'region_okinawa',
    regionId: 'okinawa',
    name: '沖縄（首里城・珊瑚礁の浅瀬・亜熱帯の島）',
    priority: 27,
    isNaturalStealth: true,
    biome: 'subtropical',
    description: '南西諸島の彼方に輝く亜熱帯の楽園。朱塗りの首里城、エメラルド色に透き通る珊瑚礁の浅瀬、ガジュマル繁る琉球岬が広がる。',
    bounds: { minX: -3150, maxX: -2420, minY: -2, maxY: 220, minZ: 1780, maxZ: 2380 }
  },
  {
    id: 'west_farmland',
    regionId: 'chubu',
    name: '武蔵野丘陵・富士山麓（水田・農地）',
    priority: 24,
    isNaturalStealth: true,
    description: '東京西部に広がる日本の原風景。広大な水田、あぜ道、用水路が続き、泥と水草による擬態・隠蔽ルートが発達。',
    bounds: { minX: -1160, maxX: -360, minY: -2, maxY: 150, minZ: -330, maxZ: 600 }
  },
  {
    id: 'south_suburb',
    regionId: 'kanto',
    name: '相模湾・横浜郊外（郊外住宅地・沿岸）',
    priority: 23,
    description: '東京南西部の広大な郊外住宅街と横浜・相模湾岸。民家の生垣、庭木、側溝網が張り巡らされる。',
    bounds: { minX: -360, maxX: 360, minY: -2, maxY: 140, minZ: 350, maxZ: 820 }
  },
  {
    id: 'east_port',
    regionId: 'kanto',
    name: '東京湾・房総臨海コンテナ埠頭（港湾工業地帯）',
    priority: 22,
    description: '東京東部・東京湾岸に広がる巨大コンテナターミナルと倉庫街。ガントリークレーンや巨大コンテナが並ぶ。',
    bounds: { minX: 360, maxX: 1320, minY: -2, maxY: 160, minZ: -330, maxZ: 760 }
  },
  {
    id: 'japan_ocean',
    regionId: 'ocean',
    name: '日本列島沿岸海域（海峡・黒潮・瀬戸内海）',
    priority: 5,
    description: '日本列島を取り囲む海と海峡。海流に乗って海峡を渡ったり、高空飛行で列島を縦断できる。',
    bounds: { minX: -3200, maxX: 1600, minY: -4, maxY: 320, minZ: -2000, maxZ: 2400 }
  }
];

// ============================================================================
// §6 ミニ日本全土：全9地域メタ定義（実在相対位置・列島シルエット・バイオーム）
// ============================================================================
export const JAPAN_REGIONS = [
  {
    id: 'hokkaido',
    name: '北海道',
    shortName: '北海道',
    color: '#bae6fd',
    mapFill: 'rgba(203, 232, 248, 0.42)',
    mapStroke: 'rgba(186, 230, 253, 0.85)',
    biome: 'snow',
    center: { x: 840, z: -1540 },
    bounds: { minX: 380, maxX: 1480, minZ: -1920, maxZ: -1220 },
    polygon: [
      [420, -1240], [580, -1250], [740, -1390], [1080, -1420], [1460, -1580],
      [1380, -1780], [1080, -1910], [820, -1890], [640, -1680], [450, -1520]
    ],
    undergroundSystemId: 'ug_hokkaido_drainage'
  },
  {
    id: 'tohoku',
    name: '東北',
    shortName: '東北',
    color: '#4ade80',
    mapFill: 'rgba(34, 139, 94, 0.42)',
    mapStroke: 'rgba(74, 222, 128, 0.78)',
    biome: 'cool_forest',
    center: { x: 600, z: -800 },
    bounds: { minX: 180, maxX: 1020, minZ: -1120, maxZ: -400 },
    polygon: [
      [220, -400], [680, -420], [920, -760], [880, -1080], [480, -1110], [220, -860]
    ],
    undergroundSystemId: 'ug_tohoku_cavern'
  },
  {
    id: 'kanto',
    name: '関東',
    shortName: '関東(東京)',
    color: '#38bdf8',
    mapFill: 'rgba(56, 189, 248, 0.34)',
    mapStroke: 'rgba(125, 211, 252, 0.90)',
    biome: 'urban_temperate',
    center: { x: 0, z: 0 },
    bounds: { minX: -360, maxX: 520, minZ: -400, maxZ: 640 },
    polygon: [
      [-360, -380], [380, -380], [520, 120], [440, 520], [180, 620], [-240, 560], [-360, 280]
    ],
    undergroundSystemId: 'drainage_network'
  },
  {
    id: 'chubu',
    name: '中部',
    shortName: '中部',
    color: '#a3e635',
    mapFill: 'rgba(101, 163, 13, 0.38)',
    mapStroke: 'rgba(163, 230, 53, 0.80)',
    biome: 'alpine',
    center: { x: -740, z: 60 },
    bounds: { minX: -1160, maxX: -360, minZ: -480, maxZ: 440 },
    polygon: [
      [-360, -360], [-740, -470], [-1020, -280], [-1150, 120], [-1120, 400], [-420, 420], [-360, 240]
    ],
    undergroundSystemId: 'ug_chubu_cavern'
  },
  {
    id: 'kansai',
    name: '関西',
    shortName: '関西',
    color: '#f59e0b',
    mapFill: 'rgba(217, 119, 6, 0.36)',
    mapStroke: 'rgba(251, 191, 36, 0.85)',
    biome: 'laurel',
    center: { x: -1480, z: 320 },
    bounds: { minX: -1780, maxX: -1160, minZ: -80, maxZ: 620 },
    polygon: [
      [-1160, 20], [-1460, -40], [-1760, 160], [-1780, 480], [-1440, 610], [-1180, 520]
    ],
    undergroundSystemId: 'ug_kansai_subway'
  },
  {
    id: 'chugoku',
    name: '中国',
    shortName: '中国',
    color: '#34d399',
    mapFill: 'rgba(16, 185, 129, 0.36)',
    mapStroke: 'rgba(52, 211, 153, 0.82)',
    biome: 'laurel',
    center: { x: -2140, z: 420 },
    bounds: { minX: -2420, maxX: -1780, minZ: 180, maxZ: 600 },
    polygon: [
      [-1780, 200], [-2120, 210], [-2410, 350], [-2390, 590], [-1820, 560]
    ],
    undergroundSystemId: 'ug_chugoku_cavern'
  },
  {
    id: 'shikoku',
    name: '四国',
    shortName: '四国',
    color: '#2dd4bf',
    mapFill: 'rgba(20, 184, 166, 0.38)',
    mapStroke: 'rgba(45, 212, 191, 0.85)',
    biome: 'laurel',
    center: { x: -1820, z: 900 },
    bounds: { minX: -2120, maxX: -1520, minZ: 740, maxZ: 1120 },
    polygon: [
      [-1540, 760], [-1780, 740], [-2110, 820], [-2060, 1080], [-1760, 1110], [-1520, 960]
    ],
    undergroundSystemId: 'ug_shikoku_shelter'
  },
  {
    id: 'kyushu',
    name: '九州',
    shortName: '九州',
    color: '#fb7185',
    mapFill: 'rgba(225, 29, 72, 0.34)',
    mapStroke: 'rgba(251, 113, 133, 0.85)',
    biome: 'volcanic',
    center: { x: -2760, z: 1060 },
    bounds: { minX: -3060, maxX: -2460, minZ: 620, maxZ: 1580 },
    polygon: [
      [-2480, 640], [-2860, 640], [-3040, 880], [-2980, 1340], [-2740, 1570], [-2480, 1360]
    ],
    undergroundSystemId: 'ug_kyushu_drainage'
  },
  {
    id: 'okinawa',
    name: '沖縄',
    shortName: '沖縄',
    color: '#22d3ee',
    mapFill: 'rgba(6, 182, 212, 0.45)',
    mapStroke: 'rgba(103, 232, 249, 0.92)',
    biome: 'subtropical',
    center: { x: -2760, z: 2080 },
    bounds: { minX: -3080, maxX: -2460, minZ: 1840, maxZ: 2320 },
    polygon: [
      [-2560, 1860], [-2740, 1920], [-2980, 2140], [-2920, 2280], [-2640, 2240], [-2480, 2000]
    ],
    undergroundSystemId: 'ug_okinawa_cavern'
  }
];

// ============================================================================
// §6 ミニ日本全土：全9地域ランドマーク定義（各地域3つ以上・全て Stage 7 破壊対象）
// ============================================================================
export const JAPAN_LANDMARKS = [
  // 北海道 (3)
  { id: 'lm_goryokaku', regionId: 'hokkaido', name: '五稜郭', shortName: '五稜郭', x: 560, z: -1320, color: '#f472b6', type: 'fortress', height: 22 },
  { id: 'lm_sapporo_clock', regionId: 'hokkaido', name: '札幌時計台', shortName: '札幌時計台', x: 760, z: -1560, color: '#ef4444', type: 'building', height: 26 },
  { id: 'lm_daisetsuzan', regionId: 'hokkaido', name: '大雪山', shortName: '大雪山', x: 1160, z: -1620, color: '#e2e8f0', type: 'mountain', height: 135, radius: 145 },

  // 東北 (3)
  { id: 'lm_zao', regionId: 'tohoku', name: '蔵王', shortName: '蔵王', x: 360, z: -820, color: '#38bdf8', type: 'mountain', height: 105, radius: 115 },
  { id: 'lm_sendai_city', regionId: 'tohoku', name: '仙台市街', shortName: '仙台市街', x: 620, z: -810, color: '#4ade80', type: 'city', height: 52 },
  { id: 'lm_matsushima', regionId: 'tohoku', name: '松島', shortName: '松島', x: 830, z: -860, color: '#14b8a6', type: 'bay_islands', height: 18 },

  // 関東 (既存東京コア代表＋横浜みなとみらい)
  { id: 'lm_yokohama_mm', regionId: 'kanto', name: '横浜みなとみらい', shortName: '横浜みなとみらい', x: 60, z: 500, color: '#38bdf8', type: 'city', height: 92 },

  // 中部 (4 — 富士山は関東側からも視認できる境界位置)
  { id: 'lm_mt_fuji', regionId: 'chubu', name: '富士山', shortName: '富士山', x: -460, z: 260, color: '#f8fafc', type: 'mountain', height: 175, radius: 165, sharedWithRegion: 'kanto' },
  { id: 'lm_japan_alps', regionId: 'chubu', name: '日本アルプスの稜線', shortName: '日本アルプス', x: -720, z: -40, color: '#cbd5e1', type: 'mountain', height: 130, radius: 125 },
  { id: 'lm_tateyama', regionId: 'chubu', name: '立山連峰', shortName: '立山連峰', x: -820, z: -290, color: '#93c5fd', type: 'mountain', height: 128, radius: 115 },
  { id: 'lm_nagoya_castle', regionId: 'chubu', name: '名古屋城', shortName: '名古屋城', x: -980, z: 260, color: '#fbbf24', type: 'castle', height: 42 },

  // 関西 (5)
  { id: 'lm_lake_biwa', regionId: 'kansai', name: '琵琶湖', shortName: '琵琶湖', x: -1260, z: 140, color: '#0ea5e9', type: 'lake', height: 14 },
  { id: 'lm_kyoto_pagoda', regionId: 'kansai', name: '京都の五重塔', shortName: '京都五重塔', x: -1410, z: 220, color: '#d97706', type: 'pagoda', height: 48 },
  { id: 'lm_osaka_castle', regionId: 'kansai', name: '大阪城', shortName: '大阪城', x: -1520, z: 380, color: '#34d399', type: 'castle', height: 46 },
  { id: 'lm_tsutenkaku', regionId: 'kansai', name: '通天閣', shortName: '通天閣', x: -1550, z: 480, color: '#f97316', type: 'tower', height: 64 },
  { id: 'lm_kobe_tower', regionId: 'kansai', name: '神戸ポートタワー', shortName: '神戸ポートT', x: -1700, z: 430, color: '#ef4444', type: 'tower', height: 66 },

  // 中国 (3)
  { id: 'lm_seto_islands', regionId: 'chugoku', name: '瀬戸内海の島々', shortName: '瀬戸内海', x: -1980, z: 660, color: '#22d3ee', type: 'bay_islands', height: 34 },
  { id: 'lm_atomic_dome', regionId: 'chugoku', name: '原爆ドーム', shortName: '原爆ドーム', x: -2180, z: 450, color: '#cbd5e1', type: 'monument', height: 24 },
  { id: 'lm_miyajima_torii', regionId: 'chugoku', name: '宮島の大鳥居', shortName: '宮島大鳥居', x: -2290, z: 560, color: '#dc2626', type: 'torii', height: 26 },

  // 四国 (3)
  { id: 'lm_naruto_whirlpool', regionId: 'shikoku', name: '鳴門の渦', shortName: '鳴門の渦', x: -1580, z: 740, color: '#38bdf8', type: 'whirlpool', height: 36 },
  { id: 'lm_shikoku_mountains', regionId: 'shikoku', name: '四国山地', shortName: '四国山地', x: -1820, z: 940, color: '#22c55e', type: 'mountain', height: 112, radius: 115 },
  { id: 'lm_matsuyama_castle', regionId: 'shikoku', name: '松山城', shortName: '松山城', x: -2020, z: 860, color: '#f8fafc', type: 'castle', height: 42 },

  // 九州 (4)
  { id: 'lm_fukuoka_tower', regionId: 'kyushu', name: '福岡タワー', shortName: '福岡タワー', x: -2780, z: 720, color: '#38bdf8', type: 'tower', height: 88 },
  { id: 'lm_kumamoto_castle', regionId: 'kyushu', name: '熊本城', shortName: '熊本城', x: -2840, z: 1040, color: '#94a3b8', type: 'castle', height: 44 },
  { id: 'lm_aso_caldera', regionId: 'kyushu', name: '阿蘇カルデラ', shortName: '阿蘇', x: -2620, z: 1020, color: '#84cc16', type: 'caldera', height: 78, radius: 120 },
  { id: 'lm_sakurajima', regionId: 'kyushu', name: '桜島', shortName: '桜島', x: -2760, z: 1440, color: '#fb7185', type: 'volcano', height: 122, radius: 105 },

  // 沖縄 (3)
  { id: 'lm_shuri_castle', regionId: 'okinawa', name: '首里城', shortName: '首里城', x: -2760, z: 2060, color: '#ef4444', type: 'castle', height: 32 },
  { id: 'lm_coral_reef', regionId: 'okinawa', name: '珊瑚礁の浅瀬', shortName: '珊瑚礁', x: -2920, z: 2140, color: '#2dd4bf', type: 'coral_reef', height: 16 },
  { id: 'lm_naha_cape', regionId: 'okinawa', name: '琉球岬・那覇市街', shortName: '那覇市街', x: -2600, z: 2160, color: '#f59e0b', type: 'city', height: 46 }
];

// ============================================================================
// §6 移動と距離の担保：海流・水流ライド＆山岳上昇気流（ファストトラベルなし）
// ============================================================================
export const WATER_CURRENTS = [
  {
    id: 'kuroshio_south',
    name: '黒潮（沖縄→九州→四国→関東）',
    minX: -2880,
    maxX: 280,
    minZ: 1520,
    maxZ: 1920,
    dirX: 0.45,
    dirZ: -0.89,
    boostSpeed: 26
  },
  {
    id: 'kuroshio_pacific',
    name: '太平洋・黒潮本流（四国沖→紀伊→関東）',
    minX: -1800,
    maxX: 320,
    minZ: 540,
    maxZ: 1260,
    dirX: 0.92,
    dirZ: -0.38,
    boostSpeed: 24
  },
  {
    id: 'seto_inland_current',
    name: '瀬戸内海潮流（関西⇔中国⇔四国）',
    minX: -2460,
    maxX: -1460,
    minZ: 560,
    maxZ: 780,
    dirX: -0.96,
    dirZ: 0.28,
    boostSpeed: 22
  },
  {
    id: 'naruto_tide',
    name: '鳴門海峡の急潮流',
    minX: -1680,
    maxX: -1480,
    minZ: 640,
    maxZ: 840,
    dirX: -0.6,
    dirZ: 0.8,
    boostSpeed: 28
  },
  {
    id: 'kanmon_tide',
    name: '関門海峡潮流（中国⇔九州）',
    minX: -2520,
    maxX: -2360,
    minZ: 520,
    maxZ: 740,
    dirX: -0.7,
    dirZ: 0.7,
    boostSpeed: 22
  },
  {
    id: 'tsugaru_current',
    name: '津軽海峡・対馬海流（東北⇔北海道）',
    minX: 280,
    maxX: 1120,
    minZ: -1260,
    maxZ: -1080,
    dirX: 0.65,
    dirZ: -0.76,
    boostSpeed: 24
  },
  {
    id: 'biwa_flow',
    name: '琵琶湖・瀬田川水流',
    minX: -1360,
    maxX: -1160,
    minZ: 20,
    maxZ: 260,
    dirX: -0.4,
    dirZ: 0.91,
    boostSpeed: 18
  }
];

export const UPDRAFT_ZONES = [
  { id: 'updraft_fuji', name: '富士山・高空上昇気流', x: -460, z: 260, radius: 190, liftY: 42, cruiseMult: 2.3 },
  { id: 'updraft_alps', name: '日本アルプス・稜線滑空気流', x: -720, z: -40, radius: 180, liftY: 38, cruiseMult: 2.2 },
  { id: 'updraft_daisetsuzan', name: '大雪山・北風上昇気流', x: 1160, z: -1620, radius: 170, liftY: 38, cruiseMult: 2.2 },
  { id: 'updraft_zao', name: '蔵王・山岳上昇気流', x: 360, z: -820, radius: 150, liftY: 34, cruiseMult: 2.1 },
  { id: 'updraft_shikoku', name: '四国山地・渓谷上昇気流', x: -1820, z: 940, radius: 150, liftY: 34, cruiseMult: 2.1 },
  { id: 'updraft_aso', name: '阿蘇カルデラ・草原上昇気流', x: -2620, z: 1020, radius: 165, liftY: 36, cruiseMult: 2.2 },
  { id: 'updraft_sakurajima', name: '桜島・火山熱上昇気流', x: -2760, z: 1440, radius: 160, liftY: 44, cruiseMult: 2.4 }
];

// ミニマップおよびランドマーク案内用の東京主要ランドマーク座標（北=-Z, 南=+Z, 西=-X, 東=+X）
export const TOKYO_LANDMARKS = [
  // 既存ランドマーク
  { id: 'ueno', name: '上野公園', x: 0, z: -82, color: '#4ade80' },
  { id: 'skytree', name: '東京スカイツリー', x: 142, z: -88, color: '#38bdf8' },
  { id: 'sumida', name: '隅田川', x: 74, z: -55, color: '#0ea5e9' },
  { id: 'shinjuku', name: '新宿(都庁)', x: -124, z: -82, color: '#c084fc' },
  { id: 'shibuya', name: '渋谷(交差点)', x: -112, z: 78, color: '#f472b6' },
  { id: 'tokyo_tower', name: '東京タワー', x: 10, z: 50, color: '#fb7185' },
  { id: 'rainbow_bridge', name: 'レインボーB', x: 74, z: 100, color: '#34d399' },
  { id: 'odaiba', name: 'お台場(球体ビル)', x: 138, z: 144, color: '#fbbf24' },
  // 新規追加ランドマーク（実在の東京の相対位置）
  { id: 'akihabara', name: '秋葉原(電気街)', x: 35, z: -42, color: '#f59e0b' },
  { id: 'marunouchi', name: '東京駅(赤レンガ)', x: 10, z: 0, color: '#ef4444' },
  { id: 'asakusa', name: '浅草(雷門)', x: 82, z: -92, color: '#e11d48' },
  { id: 'roppongi', name: '六本木(森タワー)', x: -42, z: 62, color: '#8b5cf6' },
  { id: 'toyosu', name: '豊洲(水産市場)', x: 255, z: 160, color: '#06b6d4' },
  { id: 'shinagawa', name: '品川(車両基地)', x: 8, z: 155, color: '#64748b' },
  { id: 'ikebukuro', name: '池袋(サンシャイン)', x: -125, z: -205, color: '#a855f7' },
  { id: 'inokashira', name: '井の頭公園(池)', x: -275, z: 10, color: '#10b981' },
  { id: 'tamagawa', name: '多摩川(河川敷)', x: -95, z: 290, color: '#84cc16' },
  // 20倍拡張ミニ日本主要エリア
  { id: 'north_forest', name: '北関東・奥羽森林', x: 0, z: -850, color: '#15803d' },
  { id: 'west_farmland', name: '武蔵野・富士田園', x: -850, z: 400, color: '#eab308' },
  { id: 'south_suburb', name: '相模・多摩川郊外', x: 0, z: 850, color: '#06b6d4' },
  { id: 'east_port', name: '東京湾コンテナ港', x: 850, z: 400, color: '#3b82f6' }
];

/**
 * GTA風 昆虫脅威度エスカレーション（§6-1）
 */
export const INSECT_THREAT_LEVELS = [
  { level: 1, stars: '🐛', name: '平穏（無警戒）', desc: '社会未反応。目撃なしの行動は通報されない。', minStage: 1, minWanted: 0 },
  { level: 2, stars: '🐛🐛', name: '目撃通報（騒動）', desc: '目撃者がスマホで通報中。SNS・速報が反応開始。', minStage: 3, minWanted: 20 },
  { level: 3, stars: '🐛🐛🐛', name: '駆除班出動＆餌罠', desc: '害虫駆除先遣隊が展開。フェロモン餌・粘着罠を設置。', minStage: 4, minWanted: 40 },
  { level: 4, stars: '🐛🐛🐛🐛', name: '連携包囲＆道路封鎖', desc: '駆除チームが包囲網と道路封鎖を展開。報道ヘリが上空へ急行。', minStage: 5, minWanted: 60 },
  { level: 5, stars: '🐛🐛🐛🐛🐛', name: '都市戒厳令（報道ヘリ追尾）', desc: '報道ヘリのサーチライトと駆除特殊班が全面連携包囲。', minStage: 7, minWanted: 80 }
];

/**
 * R2「人間社会のシステム反応」設定定義
 * - 目撃者通報（電話動作→遅延通報 / 目撃なしは通報されない原則）
 * - 高レベル駆除チーム連携（包囲・餌罠・道路封鎖＋昆虫能力での対抗抜け道）
 * - 報道ヘリ＆ニュース速報演出＋指名度増減理由ログ
 */
export const HUMAN_SOCIETY_CONFIG = {
  witnessSightRange: 34.0,        // 目撃者が犯行・大型虫・破壊を視認して通報を始める最大距離
  witnessCallDuration: 2.8,       // スマホ通報動作の所要時間（この間に阻止・離脱可能）
  reportDispatchDelay: 1.2,       // 通話完了から社会通報度（指名度）が上がるまでの遅延秒数
  witnessCooldownSec: 11.0,       // 同一目撃者が連続通報するまでのクールダウン
  wantedMax: 100,
  levelThresholds: [0, 20, 40, 60, 80], // Lv.1..5 の閾値
  gains: {
    witnessSighting: 22,          // 目撃者の通常通報（大型虫・襲撃目撃）
    witnessPredation: 28,         // 露出捕食・格闘の現場目撃通報
    witnessDestruction: 30,       // 建造物・街頭小物破壊の目撃通報
    remainsDiscovered: 18,        // 放置死骸を人間が発見して通報
    exterminatorSpotted: 7,       // 駆除隊員による継続視認（一定間隔）
    baitTriggered: 8,             // 餌・化学罠を踏んで位置発信
    heliSpotlightLock: 4          // 報道ヘリのサーチライト捕捉継続
  },
  decays: {
    baseOutOfSightPerSec: 2.4,    // 視線外での基本沈静化速度
    undergroundBonusPerSec: 6.5,  // 地下移動・排水路潜入による高速離脱
    stealthMimicBonusPerSec: 4.5, // 森・樹冠下・擬態・壁面潜伏による離脱
    flightEscapeBonusPerSec: 3.8, // 飛行による上空離脱
    lostSightGraceSec: 3.2        // 視線が切れてから減衰開始までの捜索猶予
  },
  squad: {
    maxExterminatorsLv3: 2,
    maxExterminatorsLv4: 3,
    maxExterminatorsLv5: 4,
    flankRadius: 12.0,            // 包囲フォーメーション目標半径
    tightenRadius: 5.2,           // 追い詰め時の収縮半径
    sprayRange: 13.5,             // 高圧化学殺虫噴霧の射程
    netCaptureRange: 7.5,         // 捕獲ネット投擲の射程
    sprayCooldown: 2.6,
    netCooldown: 3.4,
    sharedNetCooldown: 1.5,       // 隊員間で同時フレーム連打しない共有クールダウン
    netSlowDuration: 2.0,
    netSlowMult: 0.48,
    containmentRadius: 8.2,       // 連携包囲の拘束圧が発生する半径
    captureRatePerUnit: 6.8,      // 隊員1名あたりの捕獲拘束ゲージ蓄積/秒
    maxCaptureRatePerSec: 25.0,   // 包囲蓄積の上限/秒（1秒即死を防ぎ、3〜4秒の攻防を作る）
    captureNetBurst: 15,          // 捕獲ネット直撃時の拘束ゲージ上昇
    captureTrapBonusPerSec: 15,   // 粘着罠/ネット減速中の追撃拘束ボーナス/秒
    captureDecayPerSec: 38        // 飛行・地下・潜伏・離脱時の拘束解除速度/秒
  },
  baitTrap: {
    maxActive: 5,
    deployCooldown: 9.0,
    pullRadius: 8.5,              // フェロモン誘引が働く範囲（忍び歩き・飛行・地下で無効化）
    triggerRadius: 2.7,           // 粘着・化学罠の発動半径
    slowDuration: 2.2,
    slowMult: 0.42,
    damage: 9,
    lifetime: 42.0
  },
  roadblock: {
    maxActive: 3,
    deployCooldown: 14.0,
    width: 9.2,
    thickness: 2.2,
    clearHeight: 1.55,            // これ以上の高度（飛行・パウンス跳躍）で飛び越え突破可能
    lifetime: 48.0
  },
  helicopter: {
    minLevel: 4,
    altitude: 27.0,
    orbitRadius: 24.0,
    spotlightRadius: 10.5,
    orbitSpeed: 0.42
  }
};

/**
 * 中〜大型フェーズ新要素: フェロモン縄張り制覇システム（§6-2）
 * PLAYBOOK 3欲求準拠:
 * - 自律性: どの地区を自分の巣・拠点にするかをプレイヤーが自由に選択
 * - 有能感: 制覇地区数に応じた永続バフ（移動速度UP・捕食GP倍率UP・リジェネUP）
 * - 関係性: 世界の支配領域が目に見えて拡大し、人間が逃避し昆虫が従属
 */
export const TERRITORY_SYSTEM = {
  minStageRequired: 4, // 人間・中型動物級（Stage 4）から解禁
  captureRadius: 45.0,  // ランドマーク中心からの制覇半径
  captureTimeSec: 3.5,  // マーキング完了までの所要時間
  perTerritoryBonus: {
    speedBoost: 0.05,     // 1地区制覇ごとに移動速度 +5%
    gpMultiplier: 0.08,   // 1地区制覇ごとに獲得GP +8%
    regenHpPerSec: 1.2    // 1地区制覇ごとに自然治癒 +1.2 HP/s
  }
};

const STAGE7_GP_PER_E = 60000;
const STAGE7_MAX_LENGTH = 220;

// V7 指数成長: 1回の食事で体長が exp(MEAL_GROWTH_STEP × 質) 倍になる。30分で約8mm→数十mを狙う。
export const MEAL_GROWTH_STEP = 0.055;

/** computeGrowthFromGp の逆関数（体長 → そこに達するのに必要なGP） */
export function gpForBodyLength(length, initialLength = 0.008) {
  const last = GROWTH_STAGES[GROWTH_STAGES.length - 1];
  if (length >= last.minLength) {
    return last.minGp + Math.log(Math.min(length, STAGE7_MAX_LENGTH) / last.minLength) * STAGE7_GP_PER_E;
  }
  for (const st of GROWTH_STAGES) {
    const minL = st.stage === 1 ? initialLength : st.minLength;
    if (length <= st.maxLength) {
      const ratio = Math.max(0, (length - minL) / Math.max(1e-6, st.maxLength - minL));
      return st.minGp + ratio * (st.nextGp - st.minGp);
    }
  }
  return last.minGp;
}

/** 体長の伸び率（対数）をGPに換算する */
export function gpForGrowth(currentGp, currentLength, logStep, initialLength) {
  const target = gpForBodyLength(currentLength * Math.exp(logStep), initialLength);
  return Math.max(1, Math.round(target - currentGp));
}

/** 食事の質: 自分の半分以上の相手で1.0前後。小さすぎる相手は腹の足しにならない */
export function mealQuality(playerLength, preyLength) {
  const r = preyLength / Math.max(0.001, playerLength);
  return Math.min(1.45, Math.max(0.015, Math.pow(r / 0.5, 0.9)));
}

// 消化の頭打ち: 直近1分ほどで伸びすぎると、次の食事の伸びが鈍る（まとめ食いで暴走しない）
const SATIETY_CAP = 0.4; // 1分あたりに伸びられる上限（体長の対数）
export const SATIETY_DECAY_SEC = 60;
// 8mを超えた巨体は消化が追いつかず、上限がゆるやかに下がる（終盤は食べ物が無限にあり、上限に張り付いて220mへ暴走するため）
const SATIETY_TAPER_FROM_M = 8;
export function digestStep(player, step) {
  const full = player.satiety || 0;
  const cap = SATIETY_CAP * Math.min(1, Math.pow(SATIETY_TAPER_FROM_M / Math.max(0.001, player.bodyLength || 0.008), 0.35));
  const eff = step * Math.max(0, 1 - full / cap);
  player.satiety = full + eff;
  return eff;
}

/** レベル: 体長が1.6倍になるごとに1上がる */
export function levelForLength(length, initialLength = 0.008) {
  return 1 + Math.max(0, Math.floor(Math.log(length / initialLength) / Math.log(1.6) + 1e-9));
}

/**
 * プレイヤーのGPから現在の成長段階オブジェクトと体長（メートル）を算出する
 */
export function computeGrowthFromGp(gp, initialLength = 0.008) {
  let currentStage = GROWTH_STAGES[0];
  for (let i = GROWTH_STAGES.length - 1; i >= 0; i--) {
    if (gp >= GROWTH_STAGES[i].minGp) {
      currentStage = GROWTH_STAGES[i];
      break;
    }
  }

  let bodyLength;
  if (currentStage.stage < 7) {
    const spanGp = Math.max(1, currentStage.nextGp - currentStage.minGp);
    const ratio = Math.min(1, Math.max(0, (gp - currentStage.minGp) / spanGp));
    const minL = currentStage.stage === 1 ? initialLength : currentStage.minLength;
    bodyLength = minL + (currentStage.maxLength - minL) * ratio;
  } else {
    // V7: 最終段階も指数関数で伸び続ける（GPが一定量増えるごとに体長がe倍）
    const extraGp = Math.max(0, gp - currentStage.minGp);
    bodyLength = Math.min(STAGE7_MAX_LENGTH, currentStage.minLength * Math.exp(extraGp / STAGE7_GP_PER_E));
  }

  return {
    stageObj: currentStage,
    bodyLength
  };
}

/**
 * 実寸体長（m）を3Dワールド内のスケール値に変換する
 * 8mm (0.008m) 〜 12m+ (12.0m) の約1500倍のスケール差を、
 * ミクロ探索も巨大怪獣プレイも同一マップで快適に遊べるよう非線形マッピングする
 */
export function bodyLengthToWorldScale(bodyLengthMeters) {
  const clamped = Math.max(0.006, bodyLengthMeters);
  // 0.01m (1cm) -> 約0.46, 0.1m (10cm) -> 約1.35, 1.0m -> 約4.0, 10.0m -> 約11.8
  return Math.pow(clamped / 0.01, 0.47) * 0.46;
}

/**
 * 体長（メートル）を人間が読みやすい単位（mm / cm / m）にフォーマット
 */
export function formatBodyLength(meters) {
  if (meters < 0.095) {
    return `${(meters * 1000).toFixed(1)} mm`;
  } else if (meters < 0.995) {
    return `${(meters * 100).toFixed(1)} cm`;
  } else {
    return `${meters.toFixed(2)} m`;
  }
}

/**
 * 24時間生活パターン（昼・夕・夜）の時間帯フェーズ定義
 */
export const TIME_OF_DAY_PHASES = {
  day: {
    id: 'day',
    name: '昼',
    icon: '☀️',
    startHour: 6.0,
    endHour: 16.5,
    sunColor: 0xfff5e4,
    sunIntensity: 1.45,
    skyColor: 0x6ba5e7,
    groundHemiColor: 0x4b5842,
    skyHemiColor: 0xeef7ff,
    description: '日差しの下、チョウ・ハチ・トンボ・バッタや観光客・散歩者が活発に活動'
  },
  twilight: {
    id: 'twilight',
    name: '夕',
    icon: '🌅',
    startHour: 16.5,
    endHour: 19.5,
    sunColor: 0xff7b39,
    sunIntensity: 1.25,
    skyColor: 0xb55a30,
    groundHemiColor: 0x2e231c,
    skyHemiColor: 0xffaa66,
    description: '夕焼け空。ヒグラシや蚊柱が立ち、街灯が灯り、帰宅ラッシュの車と人が行き交う'
  },
  night: {
    id: 'night',
    name: '夜',
    icon: '🌙',
    startHour: 19.5,
    endHour: 6.0,
    sunColor: 0x9fb8ff,
    sunIntensity: 0.8,
    skyColor: 0x1e3058,
    groundHemiColor: 0x6b7898,
    skyHemiColor: 0xb4c8f5,
    description: 'ネオンと街灯の輝く夜。ガ・ホタル・ゴキブリ・ドブネズミ・野良猫など夜行性生物が跋扈する'
  }
};

/**
 * 隠蔽・擬態システムの定義（§3 捕食者分離・ステルススポット）
 */
export const STEALTH_CONFIG = {
  // 隠蔽が効くゾーン（森・草むら・公園・河川敷・田園・全地域自然ゾーン・全地下ネットワーク）
  stealthZoneIds: [
    'north_forest',
    'inokashira',
    'park_grass',
    'tamagawa',
    'west_farmland',
    'drainage_pipe',
    'drainage_network_zone',
    'underground_tunnel',
    'subway_tunnel_zone',
    'region_hokkaido',
    'region_tohoku',
    'region_chubu',
    'region_chugoku',
    'region_shikoku',
    'region_kyushu',
    'region_okinawa',
    'ug_hokkaido_drainage_zone',
    'ug_tohoku_cavern_zone',
    'ug_chubu_cavern_zone',
    'ug_kansai_subway_zone',
    'ug_chugoku_cavern_zone',
    'ug_shikoku_shelter_zone',
    'ug_kyushu_drainage_zone',
    'ug_okinawa_cavern_zone'
  ],
  // 擬態適性（昆虫ごとの得意環境ボーナス）
  mimicryAffinities: {
    mantis: ['grass', 'leaves', 'park_grass', 'inokashira', 'north_forest', 'west_farmland', 'region_tohoku', 'region_shikoku', 'region_okinawa'],
    beetle: ['tree', 'bark', 'inokashira', 'park_grass', 'north_forest', 'region_tohoku', 'region_chubu', 'region_kyushu'],
    ant: ['drainage_pipe', 'underground_tunnel', 'subway_tunnel_zone', 'shadow', 'north_forest', 'region_hokkaido', 'region_chugoku'],
    dragonfly: ['water', 'tamagawa', 'inokashira', 'west_farmland', 'region_kansai', 'region_okinawa'],
    spider: ['underground_tunnel', 'drainage_pipe', 'subway_tunnel_zone', 'eaves', 'north_forest', 'region_shikoku', 'region_chugoku']
  }
};

/**
 * 地域非依存の地下空間ネットワーク定義（UPDATE_1122 §1, §2, §3）
 * 将来の Phase 3 (§6 ミニ日本全土) でも同じスキーマで各地域の地下系統を追加可能
 */
export const UNDERGROUND_SYSTEMS = [
  {
    id: 'drainage_network',
    regionId: 'kanto_tokyo',
    type: 'drainage',
    name: '都心地下排水路ネットワーク',
    shortName: '地下排水路',
    themeColor: '#06b6d4',
    floorY: -8.5,
    ceilingY: -1.2,
    chambers: [
      {
        id: 'drain_ueno_chamber',
        name: '上野南・地下貯水ジャンクション',
        minX: 6,
        maxX: 40,
        minZ: -34,
        maxZ: -4,
        floorY: -8.5,
        ceilingY: -1.2
      },
      {
        id: 'drain_akiba_chamber',
        name: '秋葉原・暗渠配水ホール',
        minX: 34,
        maxX: 64,
        minZ: -48,
        maxZ: -18,
        floorY: -8.5,
        ceilingY: -1.2
      },
      {
        id: 'drain_minato_chamber',
        name: '芝・港地下放水路ホール',
        minX: 4,
        maxX: 42,
        minZ: 34,
        maxZ: 68,
        floorY: -8.5,
        ceilingY: -1.2
      }
    ],
    corridors: [
      {
        id: 'drain_main_culvert',
        name: '都心南北幹線水路',
        minX: 15,
        maxX: 29,
        minZ: -10,
        maxZ: 38,
        floorY: -8.5,
        ceilingY: -1.2,
        flowDir: { x: 0, z: 1 }
      },
      {
        id: 'drain_akiba_link',
        name: '秋葉原連絡暗渠',
        minX: 34,
        maxX: 46,
        minZ: -24,
        maxZ: -6,
        floorY: -8.5,
        ceilingY: -1.2,
        flowDir: { x: -1, z: 0 }
      },
      {
        id: 'drain_marunouchi_branch',
        name: '丸の内連絡水路',
        minX: -16,
        maxX: 19,
        minZ: -12,
        maxZ: 4,
        floorY: -8.5,
        ceilingY: -1.2,
        flowDir: { x: 1, z: 0 }
      }
    ],
    portals: [
      {
        id: 'portal_drain_ueno',
        name: '上野南・排水グレーチング口',
        entryType: 'grate',
        maxStage: 3,
        maxWorldScale: 3.4,
        sizeLabel: 'Stage 3まで',
        minX: 16,
        maxX: 28,
        minZ: -42,
        maxZ: -24,
        rampAxis: 'z',
        surfaceEnd: -42,
        ugEnd: -26,
        surfaceY: 0,
        floorY: -8.5,
        surfaceX: 22,
        surfaceZ: -40,
        ugX: 22,
        ugZ: -24
      },
      {
        id: 'portal_drain_akiba',
        name: '秋葉原・側溝排水口',
        entryType: 'grate',
        maxStage: 3,
        maxWorldScale: 3.4,
        sizeLabel: 'Stage 3まで',
        minX: 43,
        maxX: 55,
        minZ: -58,
        maxZ: -42,
        rampAxis: 'z',
        surfaceEnd: -58,
        ugEnd: -44,
        surfaceY: 0,
        floorY: -8.5,
        surfaceX: 49,
        surfaceZ: -56,
        ugX: 49,
        ugZ: -42
      },
      {
        id: 'portal_drain_minato',
        name: '芝公園・大型放水路トンネル口',
        entryType: 'culvert_large',
        maxStage: 4,
        maxWorldScale: 6.5,
        sizeLabel: 'Stage 4まで（大型可）',
        minX: 15,
        maxX: 31,
        minZ: 64,
        maxZ: 84,
        rampAxis: 'z',
        surfaceEnd: 84,
        ugEnd: 66,
        surfaceY: 0,
        floorY: -8.5,
        surfaceX: 23,
        surfaceZ: 82,
        ugX: 23,
        ugZ: 64
      }
    ]
  },
  {
    id: 'subway_tunnel',
    regionId: 'kanto_tokyo',
    type: 'subway',
    name: '都心地下トンネル（新宿〜丸の内〜渋谷）',
    shortName: '地下トンネル',
    themeColor: '#a855f7',
    floorY: -10.5,
    ceilingY: -1.2,
    chambers: [
      {
        id: 'subway_shinjuku_hall',
        name: '新宿地下駅コンコース広間（ビル直下）',
        minX: -136,
        maxX: -82,
        minZ: -86,
        maxZ: -40,
        floorY: -10.5,
        ceilingY: -1.2
      },
      {
        id: 'subway_shibuya_hall',
        name: '渋谷地下駅スクランブル広間（ビル直下）',
        minX: -134,
        maxX: -84,
        minZ: 54,
        maxZ: 98,
        floorY: -10.5,
        ceilingY: -1.2
      },
      {
        id: 'subway_marunouchi_plaza',
        name: '丸の内地下中央広場（オフィスビル直下）',
        minX: -14,
        maxX: 26,
        minZ: -24,
        maxZ: 14,
        floorY: -10.5,
        ceilingY: -1.2
      }
    ],
    corridors: [
      {
        id: 'subway_west_line',
        name: '副都心南北直線トンネル',
        minX: -122,
        maxX: -100,
        minZ: -44,
        maxZ: 58,
        floorY: -10.5,
        ceilingY: -1.2
      },
      {
        id: 'subway_central_line',
        name: '東西連絡メトロトンネル',
        minX: -104,
        maxX: -10,
        minZ: -16,
        maxZ: 4,
        floorY: -10.5,
        ceilingY: -1.2
      },
      {
        id: 'subway_shinjuku_east_link',
        name: '新宿東連絡通路',
        minX: -104,
        maxX: -82,
        minZ: -44,
        maxZ: 4,
        floorY: -10.5,
        ceilingY: -1.2
      }
    ],
    portals: [
      {
        id: 'portal_subway_shinjuku',
        name: '新宿メトロ・大型トンネル口',
        entryType: 'tunnel_large',
        maxStage: 4,
        maxWorldScale: 6.5,
        sizeLabel: 'Stage 4まで（大型可）',
        minX: -118,
        maxX: -100,
        minZ: -106,
        maxZ: -82,
        rampAxis: 'z',
        surfaceEnd: -106,
        ugEnd: -84,
        surfaceY: 0,
        floorY: -10.5,
        surfaceX: -109,
        surfaceZ: -104,
        ugX: -109,
        ugZ: -82
      },
      {
        id: 'portal_subway_shibuya',
        name: '渋谷地下駅・大型スロープ口',
        entryType: 'tunnel_large',
        maxStage: 4,
        maxWorldScale: 6.5,
        sizeLabel: 'Stage 4まで（大型可）',
        minX: -118,
        maxX: -100,
        minZ: 94,
        maxZ: 118,
        rampAxis: 'z',
        surfaceEnd: 118,
        ugEnd: 96,
        surfaceY: 0,
        floorY: -10.5,
        surfaceX: -109,
        surfaceZ: 116,
        ugX: -109,
        ugZ: 94
      },
      {
        id: 'portal_subway_marunouchi',
        name: '丸の内・地下鉄換気グリル口',
        entryType: 'vent_grate',
        maxStage: 3,
        maxWorldScale: 3.4,
        sizeLabel: 'Stage 3まで',
        minX: 4,
        maxX: 18,
        minZ: 10,
        maxZ: 28,
        rampAxis: 'z',
        surfaceEnd: 28,
        ugEnd: 12,
        surfaceY: 0,
        floorY: -10.5,
        surfaceX: 11,
        surfaceZ: 26,
        ugX: 11,
        ugZ: 10
      }
    ]
  },
  {
    id: 'burrow_network',
    regionId: 'kanto_tokyo',
    type: 'burrow',
    name: '巣穴・土中空間ネットワーク（上野公園〜北森）',
    shortName: '巣穴・土中',
    themeColor: '#f59e0b',
    floorY: -8.0,
    ceilingY: -1.2,
    chambers: [
      {
        id: 'burrow_ueno_nest',
        name: '上野大樹下・女王アリの巣穴大広間',
        minX: -54,
        maxX: 16,
        minZ: -116,
        maxZ: -56,
        floorY: -8.0,
        ceilingY: -1.2
      },
      {
        id: 'burrow_root_cavern',
        name: '古木の根洞・土中広間',
        minX: -112,
        maxX: -68,
        minZ: -124,
        maxZ: -74,
        floorY: -8.0,
        ceilingY: -1.2
      },
      {
        id: 'burrow_forest_hollow',
        name: '北森境界・腐葉土の大巣穴',
        minX: -48,
        maxX: 8,
        minZ: -210,
        maxZ: -158,
        floorY: -8.0,
        ceilingY: -1.2
      }
    ],
    corridors: [
      {
        id: 'burrow_west_tunnel',
        name: '木の根の土中回廊',
        minX: -72,
        maxX: -50,
        minZ: -106,
        maxZ: -84,
        floorY: -8.0,
        ceilingY: -1.2
      },
      {
        id: 'burrow_north_tunnel',
        name: '北森連絡トンネル（根の道）',
        minX: -32,
        maxX: -8,
        minZ: -162,
        maxZ: -112,
        floorY: -8.0,
        ceilingY: -1.2
      }
    ],
    portals: [
      {
        id: 'portal_burrow_ueno',
        name: '上野公園・蟻塚の巣穴口',
        entryType: 'burrow_small',
        maxStage: 3,
        maxWorldScale: 3.4,
        sizeLabel: 'Stage 3まで',
        minX: -24,
        maxX: -12,
        minZ: -64,
        maxZ: -44,
        rampAxis: 'z',
        surfaceEnd: -44,
        ugEnd: -60,
        surfaceY: 0,
        floorY: -8.0,
        surfaceX: -18,
        surfaceZ: -46,
        ugX: -18,
        ugZ: -62
      },
      {
        id: 'portal_burrow_roots',
        name: '西雑木林・大樹の根洞口',
        entryType: 'burrow_large',
        maxStage: 4,
        maxWorldScale: 6.5,
        sizeLabel: 'Stage 4まで（大型可）',
        minX: -98,
        maxX: -82,
        minZ: -78,
        maxZ: -56,
        rampAxis: 'z',
        surfaceEnd: -56,
        ugEnd: -74,
        surfaceY: 0,
        floorY: -8.0,
        surfaceX: -90,
        surfaceZ: -58,
        ugX: -90,
        ugZ: -76
      },
      {
        id: 'portal_burrow_forest',
        name: '北森境界・土中巣穴口',
        entryType: 'burrow_small',
        maxStage: 3,
        maxWorldScale: 3.4,
        sizeLabel: 'Stage 3まで',
        minX: -28,
        maxX: -12,
        minZ: -228,
        maxZ: -206,
        rampAxis: 'z',
        surfaceEnd: -228,
        ugEnd: -210,
        surfaceY: 0,
        floorY: -8.0,
        surfaceX: -20,
        surfaceZ: -226,
        ugX: -20,
        ugZ: -208
      }
    ]
  },
  // =========================================================================
  // §6-3 各地域の地下空間ネットワーク（全8地方×各1系統以上、関東の既存3系統と合わせ全11系統）
  // 名称は一般名詞の範囲（地方の排水路・鍾乳洞・防空壕跡・溶岩洞）
  // =========================================================================
  {
    id: 'ug_hokkaido_drainage',
    regionId: 'hokkaido',
    type: 'drainage',
    name: '北海道・雪解け地下排水路',
    shortName: '雪解け排水路',
    themeColor: '#38bdf8',
    floorY: -8.5,
    ceilingY: -1.2,
    chambers: [
      { id: 'ug_hkd_north', name: '札幌地下融雪貯水槽', minX: 736, maxX: 786, minZ: -1596, maxZ: -1556, floorY: -8.5, ceilingY: -1.2 },
      { id: 'ug_hkd_south', name: '南側放水ジャンクション', minX: 740, maxX: 782, minZ: -1536, maxZ: -1502, floorY: -8.5, ceilingY: -1.2 }
    ],
    corridors: [
      { id: 'ug_hkd_link', name: '雪解け連絡暗渠', minX: 752, maxX: 770, minZ: -1560, maxZ: -1532, floorY: -8.5, ceilingY: -1.2, flowDir: { x: 0, z: 1 } }
    ],
    portals: [
      {
        id: 'portal_hkd_grate', name: '札幌・排水グレーチング口', entryType: 'grate',
        maxStage: 3, maxWorldScale: 3.4, sizeLabel: 'Stage 3まで',
        minX: 755, maxX: 767, minZ: -1614, maxZ: -1594, rampAxis: 'z', surfaceEnd: -1614, ugEnd: -1596,
        surfaceY: 0, floorY: -8.5, surfaceX: 761, surfaceZ: -1612, ugX: 761, ugZ: -1594
      },
      {
        id: 'portal_hkd_large', name: '北海道・大型放水路トンネル口', entryType: 'culvert_large',
        maxStage: 4, maxWorldScale: 6.5, sizeLabel: 'Stage 4まで（大型可）',
        minX: 753, maxX: 769, minZ: -1504, maxZ: -1484, rampAxis: 'z', surfaceEnd: -1484, ugEnd: -1502,
        surfaceY: 0, floorY: -8.5, surfaceX: 761, surfaceZ: -1486, ugX: 761, ugZ: -1504
      }
    ]
  },
  {
    id: 'ug_tohoku_cavern',
    regionId: 'tohoku',
    type: 'cavern',
    name: '東北・山間鍾乳洞',
    shortName: '山間鍾乳洞',
    themeColor: '#2dd4bf',
    floorY: -9.0,
    ceilingY: -1.2,
    chambers: [
      { id: 'ug_thk_hall', name: '東北・石灰岩大空洞', minX: 536, maxX: 586, minZ: -846, maxZ: -804, floorY: -9.0, ceilingY: -1.2 },
      { id: 'ug_thk_pool', name: '湧水地底湖の間', minX: 540, maxX: 582, minZ: -784, maxZ: -750, floorY: -9.0, ceilingY: -1.2 }
    ],
    corridors: [
      { id: 'ug_thk_link', name: '鍾乳石の回廊', minX: 552, maxX: 570, minZ: -808, maxZ: -780, floorY: -9.0, ceilingY: -1.2 }
    ],
    portals: [
      {
        id: 'portal_thk_small', name: '山麓・岩間の洞穴口', entryType: 'burrow_small',
        maxStage: 3, maxWorldScale: 3.4, sizeLabel: 'Stage 3まで',
        minX: 555, maxX: 567, minZ: -864, maxZ: -844, rampAxis: 'z', surfaceEnd: -864, ugEnd: -846,
        surfaceY: 0, floorY: -9.0, surfaceX: 561, surfaceZ: -862, ugX: 561, ugZ: -844
      },
      {
        id: 'portal_thk_large', name: '東北・大型鍾乳洞口', entryType: 'burrow_large',
        maxStage: 4, maxWorldScale: 6.5, sizeLabel: 'Stage 4まで（大型可）',
        minX: 553, maxX: 569, minZ: -752, maxZ: -732, rampAxis: 'z', surfaceEnd: -732, ugEnd: -750,
        surfaceY: 0, floorY: -9.0, surfaceX: 561, surfaceZ: -734, ugX: 561, ugZ: -752
      }
    ]
  },
  {
    id: 'ug_chubu_cavern',
    regionId: 'chubu',
    type: 'cavern',
    name: '中部・山岳鍾乳洞',
    shortName: '山岳鍾乳洞',
    themeColor: '#34d399',
    floorY: -9.0,
    ceilingY: -1.2,
    chambers: [
      { id: 'ug_chb_main', name: '中部・結晶鍾乳広間', minX: -946, maxX: -894, minZ: 214, maxZ: 256, floorY: -9.0, ceilingY: -1.2 },
      { id: 'ug_chb_south', name: '地下伏流水ホール', minX: -940, maxX: -898, minZ: 274, maxZ: 310, floorY: -9.0, ceilingY: -1.2 }
    ],
    corridors: [
      { id: 'ug_chb_link', name: '岩盤連絡坑道', minX: -928, maxX: -910, minZ: 252, maxZ: 278, floorY: -9.0, ceilingY: -1.2 }
    ],
    portals: [
      {
        id: 'portal_chb_small', name: '山麓・鍾乳洞小口', entryType: 'burrow_small',
        maxStage: 3, maxWorldScale: 3.4, sizeLabel: 'Stage 3まで',
        minX: -925, maxX: -913, minZ: 196, maxZ: 216, rampAxis: 'z', surfaceEnd: 196, ugEnd: 214,
        surfaceY: 0, floorY: -9.0, surfaceX: -919, surfaceZ: 198, ugX: -919, ugZ: 216
      },
      {
        id: 'portal_chb_large', name: '中部・大型洞窟口', entryType: 'burrow_large',
        maxStage: 4, maxWorldScale: 6.5, sizeLabel: 'Stage 4まで（大型可）',
        minX: -927, maxX: -911, minZ: 308, maxZ: 328, rampAxis: 'z', surfaceEnd: 328, ugEnd: 310,
        surfaceY: 0, floorY: -9.0, surfaceX: -919, surfaceZ: 326, ugX: -919, ugZ: 308
      }
    ]
  },
  {
    id: 'ug_kansai_subway',
    regionId: 'kansai',
    type: 'drainage',
    name: '関西・地方地下排水連絡路',
    shortName: '関西地下排水路',
    themeColor: '#f59e0b',
    floorY: -9.5,
    ceilingY: -1.2,
    chambers: [
      { id: 'ug_kns_north', name: '城堀連絡・地下貯水室', minX: -1562, maxX: -1510, minZ: 392, maxZ: 430, floorY: -9.5, ceilingY: -1.2 },
      { id: 'ug_kns_south', name: '下町暗渠ジャンクション', minX: -1560, maxX: -1512, minZ: 452, maxZ: 488, floorY: -9.5, ceilingY: -1.2 }
    ],
    corridors: [
      { id: 'ug_kns_link', name: '南北大型排水路', minX: -1546, maxX: -1526, minZ: 426, maxZ: 456, floorY: -9.5, ceilingY: -1.2, flowDir: { x: 0, z: 1 } }
    ],
    portals: [
      {
        id: 'portal_kns_grate', name: '大阪・城下排水グレーチング口', entryType: 'grate',
        maxStage: 3, maxWorldScale: 3.4, sizeLabel: 'Stage 3まで',
        minX: -1542, maxX: -1530, minZ: 374, maxZ: 394, rampAxis: 'z', surfaceEnd: 374, ugEnd: 392,
        surfaceY: 0, floorY: -9.5, surfaceX: -1536, surfaceZ: 376, ugX: -1536, ugZ: 394
      },
      {
        id: 'portal_kns_large', name: '関西・大型放水路トンネル口', entryType: 'culvert_large',
        maxStage: 4, maxWorldScale: 6.5, sizeLabel: 'Stage 4まで（大型可）',
        minX: -1544, maxX: -1528, minZ: 486, maxZ: 506, rampAxis: 'z', surfaceEnd: 506, ugEnd: 488,
        surfaceY: 0, floorY: -9.5, surfaceX: -1536, surfaceZ: 504, ugX: -1536, ugZ: 486
      }
    ]
  },
  {
    id: 'ug_chugoku_cavern',
    regionId: 'chugoku',
    type: 'cavern',
    name: '中国・カルスト鍾乳洞',
    shortName: 'カルスト鍾乳洞',
    themeColor: '#10b981',
    floorY: -9.0,
    ceilingY: -1.2,
    chambers: [
      { id: 'ug_chg_north', name: 'カルスト大ホール', minX: -2238, maxX: -2186, minZ: 452, maxZ: 492, floorY: -9.0, ceilingY: -1.2 },
      { id: 'ug_chg_south', name: '地下河川空洞', minX: -2234, maxX: -2190, minZ: 510, maxZ: 544, floorY: -9.0, ceilingY: -1.2 }
    ],
    corridors: [
      { id: 'ug_chg_link', name: '石灰岩水路回廊', minX: -2220, maxX: -2202, minZ: 488, maxZ: 514, floorY: -9.0, ceilingY: -1.2 }
    ],
    portals: [
      {
        id: 'portal_chg_small', name: '台地・カルスト縦穴口', entryType: 'burrow_small',
        maxStage: 3, maxWorldScale: 3.4, sizeLabel: 'Stage 3まで',
        minX: -2217, maxX: -2205, minZ: 434, maxZ: 454, rampAxis: 'z', surfaceEnd: 434, ugEnd: 452,
        surfaceY: 0, floorY: -9.0, surfaceX: -2211, surfaceZ: 436, ugX: -2211, ugZ: 454
      },
      {
        id: 'portal_chg_large', name: '中国・大型鍾乳洞口', entryType: 'burrow_large',
        maxStage: 4, maxWorldScale: 6.5, sizeLabel: 'Stage 4まで（大型可）',
        minX: -2219, maxX: -2203, minZ: 542, maxZ: 562, rampAxis: 'z', surfaceEnd: 562, ugEnd: 544,
        surfaceY: 0, floorY: -9.0, surfaceX: -2211, surfaceZ: 560, ugX: -2211, ugZ: 542
      }
    ]
  },
  {
    id: 'ug_shikoku_shelter',
    regionId: 'shikoku',
    type: 'shelter',
    name: '四国・防空壕跡地下坑道',
    shortName: '防空壕跡坑道',
    themeColor: '#fbbf24',
    floorY: -8.5,
    ceilingY: -1.2,
    chambers: [
      { id: 'ug_shk_north', name: '城山・旧退避大広間', minX: -2016, maxX: -1964, minZ: 842, maxZ: 880, floorY: -8.5, ceilingY: -1.2 },
      { id: 'ug_shk_south', name: '備蓄倉庫跡広間', minX: -2012, maxX: -1968, minZ: 900, maxZ: 934, floorY: -8.5, ceilingY: -1.2 }
    ],
    corridors: [
      { id: 'ug_shk_link', name: '木組み連絡坑道', minX: -1998, maxX: -1980, minZ: 876, maxZ: 904, floorY: -8.5, ceilingY: -1.2 }
    ],
    portals: [
      {
        id: 'portal_shk_small', name: '山腹・防空壕通気口', entryType: 'vent_grate',
        maxStage: 3, maxWorldScale: 3.4, sizeLabel: 'Stage 3まで',
        minX: -1995, maxX: -1983, minZ: 824, maxZ: 844, rampAxis: 'z', surfaceEnd: 824, ugEnd: 842,
        surfaceY: 0, floorY: -8.5, surfaceX: -1989, surfaceZ: 826, ugX: -1989, ugZ: 844
      },
      {
        id: 'portal_shk_large', name: '四国・防空壕跡大型坑口', entryType: 'tunnel_large',
        maxStage: 4, maxWorldScale: 6.5, sizeLabel: 'Stage 4まで（大型可）',
        minX: -1997, maxX: -1981, minZ: 932, maxZ: 952, rampAxis: 'z', surfaceEnd: 952, ugEnd: 934,
        surfaceY: 0, floorY: -8.5, surfaceX: -1989, surfaceZ: 950, ugX: -1989, ugZ: 932
      }
    ]
  },
  {
    id: 'ug_kyushu_drainage',
    regionId: 'kyushu',
    type: 'drainage',
    name: '九州・地方排水路＆溶岩洞',
    shortName: '地方排水路＆溶岩洞',
    themeColor: '#fb7185',
    floorY: -9.0,
    ceilingY: -1.2,
    chambers: [
      { id: 'ug_kys_north', name: '城下町・地下暗渠広間', minX: -2836, maxX: -2784, minZ: 982, maxZ: 1020, floorY: -9.0, ceilingY: -1.2 },
      { id: 'ug_kys_south', name: '火山麓・玄武岩溶岩洞', minX: -2832, maxX: -2788, minZ: 1040, maxZ: 1074, floorY: -9.0, ceilingY: -1.2 }
    ],
    corridors: [
      { id: 'ug_kys_link', name: '湧水排水連絡路', minX: -2818, maxX: -2800, minZ: 1016, maxZ: 1044, floorY: -9.0, ceilingY: -1.2, flowDir: { x: 0, z: 1 } }
    ],
    portals: [
      {
        id: 'portal_kys_grate', name: '熊本・城下排水口', entryType: 'grate',
        maxStage: 3, maxWorldScale: 3.4, sizeLabel: 'Stage 3まで',
        minX: -2815, maxX: -2803, minZ: 964, maxZ: 984, rampAxis: 'z', surfaceEnd: 964, ugEnd: 982,
        surfaceY: 0, floorY: -9.0, surfaceX: -2809, surfaceZ: 966, ugX: -2809, ugZ: 984
      },
      {
        id: 'portal_kys_large', name: '九州・大型溶岩洞トンネル口', entryType: 'culvert_large',
        maxStage: 4, maxWorldScale: 6.5, sizeLabel: 'Stage 4まで（大型可）',
        minX: -2817, maxX: -2801, minZ: 1072, maxZ: 1092, rampAxis: 'z', surfaceEnd: 1092, ugEnd: 1074,
        surfaceY: 0, floorY: -9.0, surfaceX: -2809, surfaceZ: 1090, ugX: -2809, ugZ: 1072
      }
    ]
  },
  {
    id: 'ug_okinawa_cavern',
    regionId: 'okinawa',
    type: 'cavern',
    name: '沖縄・琉球石灰岩鍾乳洞',
    shortName: '琉球鍾乳洞',
    themeColor: '#22d3ee',
    floorY: -8.5,
    ceilingY: -1.2,
    chambers: [
      { id: 'ug_okn_north', name: '琉球石灰岩・珊瑚鍾乳広間', minX: -2786, maxX: -2734, minZ: 2072, maxZ: 2110, floorY: -8.5, ceilingY: -1.2 },
      { id: 'ug_okn_south', name: 'エメラルド湧水地底洞', minX: -2782, maxX: -2738, minZ: 2128, maxZ: 2162, floorY: -8.5, ceilingY: -1.2 }
    ],
    corridors: [
      { id: 'ug_okn_link', name: '石灰岩地下水路', minX: -2768, maxX: -2750, minZ: 2106, maxZ: 2132, floorY: -8.5, ceilingY: -1.2 }
    ],
    portals: [
      {
        id: 'portal_okn_small', name: '首里丘陵・石灰岩洞穴口', entryType: 'burrow_small',
        maxStage: 3, maxWorldScale: 3.4, sizeLabel: 'Stage 3まで',
        minX: -2765, maxX: -2753, minZ: 2054, maxZ: 2074, rampAxis: 'z', surfaceEnd: 2054, ugEnd: 2072,
        surfaceY: 0, floorY: -8.5, surfaceX: -2759, surfaceZ: 2056, ugX: -2759, ugZ: 2074
      },
      {
        id: 'portal_okn_large', name: '沖縄・大型鍾乳洞口', entryType: 'burrow_large',
        maxStage: 4, maxWorldScale: 6.5, sizeLabel: 'Stage 4まで（大型可）',
        minX: -2767, maxX: -2751, minZ: 2160, maxZ: 2180, rampAxis: 'z', surfaceEnd: 2180, ugEnd: 2162,
        surfaceY: 0, floorY: -8.5, surfaceX: -2759, surfaceZ: 2178, ugX: -2759, ugZ: 2160
      }
    ]
  }
];

/**
 * §6 ミニ日本全土：座標 (x, z) が属する地域オブジェクト（JAPAN_REGIONS）を返す
 */
export function getJapanRegionAt(x, z) {
  for (const r of JAPAN_REGIONS) {
    const b = r.bounds;
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
      return r;
    }
  }
  // 海域上にいる場合は最寄り地域を参考返却せず null または ocean を返す
  return { id: 'ocean', name: '日本列島沿岸海域', shortName: '沿岸海域', color: '#0284c7', biome: 'ocean' };
}

/**
 * §6 座標 (x, z) から最も近いランドマーク（全29地域ランドマーク＋東京主要ランドマーク）と方角・距離を返す
 */
export function getNearestJapanLandmark(x, z) {
  const combined = [
    ...JAPAN_LANDMARKS,
    ...TOKYO_LANDMARKS.filter((t) => ['ueno', 'skytree', 'tokyo_tower', 'shinjuku', 'shibuya', 'odaiba'].includes(t.id)).map((t) => ({
      ...t,
      regionId: 'kanto'
    }))
  ];
  let best = null;
  let bestDist = Infinity;
  for (const lm of combined) {
    const d = Math.hypot(lm.x - x, lm.z - z);
    if (d < bestDist) {
      bestDist = d;
      best = lm;
    }
  }
  if (!best) return null;
  const dx = best.x - x;
  const dz = best.z - z;
  // 北=-Z, 南=+Z, 東=+X, 西=-X
  const deg = (Math.atan2(dx, -dz) * 180) / Math.PI;
  const norm = (deg + 360) % 360;
  const dirs = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];
  const dirLabel = dirs[Math.round(norm / 45) % 8];
  return { landmark: best, distance: bestDist, dirLabel };
}

/**
 * 全17地区の主役体験・獲物の生態差定義（GTA式オープンワールド設計）
 */
export const DISTRICT_SPECIALTIES = {
  ueno: {
    title: '上野公園の草むら・不忍池',
    primaryPrey: 'ダンゴムシ、ミミズ、ショウリョウバッタ、池のカエル、オタマジャクシ',
    daytimeFeature: '草むらでの安全な小型昆虫狩りと池のカワセミ・ハト',
    nighttimeFeature: '大樹ケヤキに集まるカブトムシ・クワガタと夜の野良猫'
  },
  akihabara: {
    title: '秋葉原・電気街路地裏',
    primaryPrey: '自販機周りの走光性ハエ・蛾、配電盤のゴキブリ、電子工作マニア',
    daytimeFeature: 'メイドカフェ店員や買い物客の足元探索',
    nighttimeFeature: '強烈なネオン看板と自販機の光に大量の虫が密集・狂乱の捕食場'
  },
  marunouchi: {
    title: '東京駅・丸の内ビジネス街',
    primaryPrey: '仲通りのハトの大群、サンドイッチのパンくず、スーツの銀行員',
    daytimeFeature: '行幸通りのハトやスズメ、歩行者の落とし物を巡る争奪戦',
    nighttimeFeature: '黒塗りハイヤーの列と換気口から出る温風に集まるネズミ'
  },
  asakusa: {
    title: '浅草・雷門仲見世通り',
    primaryPrey: '団子・人形焼の甘味くず、スズメバチ、境内ハト、人力車夫',
    daytimeFeature: '観光客でごった返す仲見世での甘味くず捕食',
    nighttimeFeature: '提灯が灯る五重塔周辺の静寂と、寺の軒下に巣食う大型クモ'
  },
  roppongi: {
    title: '六本木・クラブ街と森タワー',
    primaryPrey: '夜行性ドブネズミ、裏路地の黒猫、高級オープンカー、セレブ',
    daytimeFeature: '整然としたヒルズ周辺の洗練された街路樹のセミ',
    nighttimeFeature: '高級外車が爆音で行き交う夜の歓楽街、ゴミ箱を漁る巨大ネズミ'
  },
  toyosu: {
    title: '豊洲市場・水産埠頭',
    primaryPrey: '市場の魚くず、磯ガニ、ウミネコ・カモメの大群、ターレットトラック',
    daytimeFeature: 'セリ場と桟橋周辺に群がるカモメと活魚輸送トラックの猛ラッシュ',
    nighttimeFeature: '夜間埠頭に打ち上げられた甲殻類・魚肉を狙う夜行性カニの群生'
  },
  shinagawa: {
    title: '品川・新幹線車両基地',
    primaryPrey: '線路バラストのゴミムシ・甲虫、新幹線N700系、通勤ラッシュ人間',
    daytimeFeature: '巨大な新幹線が高速通過するレール脇での過酷なサバイバル',
    nighttimeFeature: '夜間車両基地のライトに照らされる砂利場の甲虫'
  },
  ikebukuro: {
    title: '池袋・サンシャイン路地裏',
    primaryPrey: '飲食街ゴミ箱に群がる巨大ゴキブリ、野良猫軍団、カラス',
    daytimeFeature: 'サンシャイン通りの若者とカラスのなわばり争い',
    nighttimeFeature: '生ゴミ袋から次々に湧き出るゴキブリとそれを狙う野良猫の生態系'
  },
  inokashira: {
    title: '井の頭公園・武蔵野湧水池',
    primaryPrey: '池のアメンボ、ヤゴ、コイ、ミシシッピアカミミガメ、森のカワセミ',
    daytimeFeature: 'ボートが浮かぶ水面でのアメンボ・水生昆虫ハンティング',
    nighttimeFeature: '水辺の草むらで光るホタルの群れと池のカエル'
  },
  tamagawa: {
    title: '多摩川河川敷・広大なススキ野原',
    primaryPrey: 'オニヤンマ・ギンヤンマの群れ（縄張り争い）、トノサマバッタ、サギ',
    daytimeFeature: '大空を高速旋回するトンボたちの空中戦と広大な草原',
    nighttimeFeature: '流木の下に潜むオサムシ・マイマイカブリと静かな川面'
  },
  shinjuku: {
    title: '新宿・都庁と歌舞伎町',
    primaryPrey: '歌舞伎町の路地裏ドブネズミ、サラリーマン、巨大カーゴトラック',
    daytimeFeature: '高層ビル群の谷間を吹き抜ける風とビジネスマン',
    nighttimeFeature: '煌びやかな歌舞伎町で巨大ネズミとカラスが激突'
  },
  shibuya: {
    title: '渋谷・スクランブル交差点',
    primaryPrey: '過密な人混み、センター街カラス、都営路線バス、若者',
    daytimeFeature: '世界有数の過密スクランブル交差点を横断するスリル',
    nighttimeFeature: '深夜の交差点を横切るパトカーと散乱するファストフードくず'
  }
};

// ============================================================================
// V6 進化3択アップグレード定義（重複加算可能・実数値へ反映）
// ============================================================================
export const EVOLUTION_UPGRADES = [
  {
    id: 'predation_range',
    name: '捕食範囲 +',
    shortLabel: '捕食範囲',
    stepPct: 24,
    iconType: 'range',
    desc: '獲物を引き寄せて飲み込む範囲が広がる'
  },
  {
    id: 'predation_speed',
    name: '捕食速度 +',
    shortLabel: '捕食速度',
    stepPct: 28,
    iconType: 'bite',
    desc: '格闘の勢いと食べる速さが上がる'
  },
  {
    id: 'move_speed',
    name: '移動速度 +',
    shortLabel: '移動速度',
    stepPct: 12,
    iconType: 'speed',
    desc: '移動と踏み出しの加速が速くなる'
  },
  {
    id: 'jump_power',
    name: '跳躍 +',
    shortLabel: '跳躍力',
    stepPct: 25,
    iconType: 'jump',
    desc: '跳躍距離と高さが伸び、待ち時間が縮む'
  },
  {
    id: 'intimidate_range',
    name: '威嚇範囲 +',
    shortLabel: '威嚇範囲',
    stepPct: 35,
    iconType: 'aura',
    desc: '周囲の獲物を怯ませる範囲が広がる'
  },
  {
    id: 'growth_efficiency',
    name: '成長効率 +',
    shortLabel: '成長効率',
    stepPct: 22,
    iconType: 'growth',
    desc: '捕食で得られる成長ポイントが増える'
  },
  {
    id: 'max_hp',
    name: '体力 +',
    shortLabel: '最大体力',
    stepPct: 30,
    iconType: 'hp',
    desc: '最大体力が上がり、その場で体力を回復する'
  },
  {
    id: 'ability_cycle',
    name: '固有能力回転 +',
    shortLabel: '能力回転',
    stepPct: 20,
    iconType: 'ability',
    desc: '固有能力の待ち時間が短くなり持続が延びる'
  },
  {
    id: 'stealth_cover',
    name: '気配遮断 +',
    shortLabel: '気配遮断',
    stepPct: 22,
    iconType: 'stealth',
    desc: '足音と匂いを抑えて気づかれにくくなる'
  }
];

/**
 * 大きさ比に応じた捕食時間・即時捕食判定を算出
 * @param {object} player
 * @param {object} ent
 */
export function computePredationTiming(player, ent) {
  const pLen = Math.max(0.001, player?.bodyLength || 0.008);
  const eLen = Math.max(0.001, ent?.bodyLength || 0.008);
  const sizeRatio = eLen / pLen;

  const evoSpeedMult = player?.getEvolutionMultiplier ? player.getEvolutionMultiplier('predation_speed') : 1.0;
  const mandibleMult = player?.injuries?.mandibles ? (SURVIVAL_CONFIG.injuryTypes.mandibles.feedSpeedMult || 0.75) : 1.0;
  const speedMult = Math.max(0.5, evoSpeedMult * mandibleMult);

  if (ent?.isNamedBoss || ent?.isBossPrey) {
    const base = ent?.isNamedBoss ? 2.35 : 2.15;
    return {
      sizeRatio,
      tier: 'boss',
      instantEat: false,
      singleStrikeKill: false,
      feedingDuration: Number((base / speedMult).toFixed(2)),
      grappleDpsMult: speedMult
    };
  }

  // 自分よりずっと小さい獲物（体長32%以下）はほぼ一瞬で捕食
  if (sizeRatio <= 0.32) {
    return {
      sizeRatio,
      tier: 'instant',
      instantEat: true,
      singleStrikeKill: true,
      feedingDuration: 0,
      grappleDpsMult: speedMult * 2.5
    };
  }

  // やや小さい獲物（32%〜70%）は大きさ比で段階的に高速化
  if (sizeRatio < 0.70) {
    const t = (sizeRatio - 0.32) / 0.38;
    const base = 0.14 + t * 0.90;
    return {
      sizeRatio,
      tier: 'fast',
      instantEat: false,
      singleStrikeKill: sizeRatio <= 0.50,
      feedingDuration: Number((base / speedMult).toFixed(2)),
      grappleDpsMult: speedMult * (1.85 - t * 0.65)
    };
  }

  // 同等以上の獲物はこれまで通り時間がかかる
  const base = (ent?.requiredStage || 1) >= 3 ? 1.8 : 1.15;
  return {
    sizeRatio,
    tier: 'normal',
    instantEat: false,
    singleStrikeKill: false,
    feedingDuration: Number((base / speedMult).toFixed(2)),
    grappleDpsMult: speedMult
  };
}

// ============================================================================
// V6 地区ごとの名前のある強い獲物（ボス：各地区最低3体）
// ============================================================================
export const NAMED_DISTRICT_BOSSES = [
  // 1. 上野公園・不忍池 (park_grass)
  { bossId: 'boss_ueno_kabuto', districtId: 'park_grass', districtName: '上野公園', subType: 'beetle', category: 'other_insects', displayName: '公園の主・黒兜', quote: '「この森の樹液は誰にも渡さん」', requiredStage: 2, bodyLength: 0.082, hp: 230, gp: 360, x: 4, z: -115, sched: 'all' },
  { bossId: 'boss_ueno_gama', districtId: 'park_grass', districtName: '不忍池', subType: 'frog', category: 'small_animals', displayName: '不忍の古ガマ', quote: '「池の底からずっと見ていたぞ」', requiredStage: 3, bodyLength: 0.24, hp: 380, gp: 560, x: 18, z: -20, sched: 'all', color: 0x2f6b3b },
  { bossId: 'boss_ueno_cat', districtId: 'park_grass', districtName: '上野公園', subType: 'cat', category: 'small_animals', displayName: '谷中の片耳黒猫', quote: '「虫けらが縄張りを荒らすな」', requiredStage: 3, bodyLength: 0.42, hp: 460, gp: 720, x: 34, z: -122, sched: 'all', color: 0x18181b },

  // 2. 秋葉原 (akihabara)
  { bossId: 'boss_akiba_spider', districtId: 'akihabara', districtName: '秋葉原', subType: 'spider', category: 'other_insects', displayName: '電気街の大蜘蛛', quote: '「ネオンの網からは逃げられん」', requiredStage: 2, bodyLength: 0.072, hp: 220, gp: 340, x: 46, z: -38, sched: 'all' },
  { bossId: 'boss_akiba_mantis', districtId: 'akihabara', districtName: '秋葉原', subType: 'mantis', category: 'other_insects', displayName: '路地裏の翡翠鎌', quote: '「高架下の影に気をつけろ」', requiredStage: 2, bodyLength: 0.095, hp: 250, gp: 390, x: 34, z: -52, sched: 'all' },
  { bossId: 'boss_akiba_crow', districtId: 'akihabara', districtName: '秋葉原', subType: 'bird', category: 'small_animals', displayName: '万世橋の隻眼カラス', quote: '「光り物は全部オレのものだ」', requiredStage: 3, bodyLength: 0.36, hp: 440, gp: 680, x: 52, z: -26, sched: 'all' },

  // 3. 東京駅・丸の内 (marunouchi)
  { bossId: 'boss_maru_dragonfly', districtId: 'marunouchi', districtName: '丸の内', subType: 'dragonfly', category: 'other_insects', displayName: '丸の内の銀翼王', quote: '「高層ビルの風を制するのは私だ」', requiredStage: 2, bodyLength: 0.098, hp: 250, gp: 400, x: -6, z: -6, sched: 'all' },
  { bossId: 'boss_maru_rat', districtId: 'marunouchi', districtName: '丸の内', subType: 'mouse', category: 'small_animals', displayName: '換気口の鉄鼠', quote: '「地下からの抜け道は通さん」', requiredStage: 3, bodyLength: 0.22, hp: 360, gp: 540, x: 16, z: -8, sched: 'all', color: 0x475569 },
  { bossId: 'boss_maru_dog', districtId: 'marunouchi', districtName: '東京駅前', subType: 'dog', category: 'small_animals', displayName: '行幸通りの番犬', quote: '「ここで騒ぎは起こさせん」', requiredStage: 3, bodyLength: 0.56, hp: 520, gp: 820, x: 24, z: 12, sched: 'all', color: 0x7c2d12 },

  // 4. 商店街・コンビニ・墨田住宅街 (residential / convenience_store)
  { bossId: 'boss_shop_dog', districtId: 'residential', districtName: '商店街', subType: 'dog', category: 'small_animals', displayName: '商店街の番犬', quote: '「店先を荒らす奴は噛み砕く！」', requiredStage: 3, bodyLength: 0.52, hp: 500, gp: 780, x: 96, z: -26, sched: 'all', color: 0x9a3412 },
  { bossId: 'boss_shop_cat', districtId: 'residential', districtName: '商店街', subType: 'cat', category: 'small_animals', displayName: '横丁の虎猫親分', quote: '「この路地の魚はおれの分だ」', requiredStage: 3, bodyLength: 0.40, hp: 440, gp: 660, x: 126, z: -12, sched: 'all', color: 0xd97706 },
  { bossId: 'boss_sumida_beetle', districtId: 'residential', districtName: '墨田街区', subType: 'beetle', category: 'other_insects', displayName: '押上の剛角兜', quote: '「鉄塔の下で鍛えた角を受けろ」', requiredStage: 2, bodyLength: 0.084, hp: 240, gp: 370, x: 142, z: -76, sched: 'all' },

  // 5. 浅草・両国 (asakusa)
  { bossId: 'boss_asakusa_spider', districtId: 'asakusa', districtName: '浅草', subType: 'spider', category: 'other_insects', displayName: '雷門の鬼蜘蛛', quote: '「軒下の闇に足を踏み入れたな」', requiredStage: 2, bodyLength: 0.076, hp: 230, gp: 350, x: 78, z: -88, sched: 'all' },
  { bossId: 'boss_asakusa_dog', districtId: 'asakusa', districtName: '浅草', subType: 'dog', category: 'small_animals', displayName: '仲見世の老犬ゴン', quote: '「参道は静かに通ってもらおう」', requiredStage: 3, bodyLength: 0.50, hp: 480, gp: 740, x: 94, z: -82, sched: 'all', color: 0xb45309 },
  { bossId: 'boss_asakusa_bird', districtId: 'asakusa', districtName: '浅草', subType: 'bird', category: 'small_animals', displayName: '五重塔の黒烏', quote: '「塔の頂からすべて見ているぞ」', requiredStage: 3, bodyLength: 0.35, hp: 420, gp: 640, x: 86, z: -104, sched: 'all' },

  // 6. 芝公園・東京タワー・お台場 (parking_lot)
  { bossId: 'boss_shiba_crow', districtId: 'parking_lot', districtName: '芝公園', subType: 'bird', category: 'small_animals', displayName: '鉄塔の黒翼王', quote: '「赤い塔は俺たちの見張り台だ」', requiredStage: 3, bodyLength: 0.38, hp: 450, gp: 700, x: 14, z: 48, sched: 'all' },
  { bossId: 'boss_odaiba_crab', districtId: 'parking_lot', districtName: 'お台場', subType: 'crab', category: 'small_animals', displayName: '湾岸の赤鎧蟹', quote: '「硬い殻とハサミで挟み潰す」', requiredStage: 3, bodyLength: 0.24, hp: 390, gp: 590, x: 132, z: 146, sched: 'all', color: 0xb91c1c },
  { bossId: 'boss_shiba_cat', districtId: 'parking_lot', districtName: '芝公園', subType: 'cat', category: 'small_animals', displayName: '駐車場の白虎猫', quote: '「車の下はおれの隠れ家だ」', requiredStage: 3, bodyLength: 0.38, hp: 430, gp: 650, x: -24, z: 34, sched: 'all', color: 0xe2e8f0 },

  // 7. 六本木 (roppongi)
  { bossId: 'boss_roppongi_cat', districtId: 'roppongi', districtName: '六本木', subType: 'cat', category: 'small_animals', displayName: '夜街の黒豹猫', quote: '「夜の六本木は甘い場所じゃない」', requiredStage: 3, bodyLength: 0.44, hp: 480, gp: 750, x: -46, z: 62, sched: 'all', color: 0x09090b },
  { bossId: 'boss_roppongi_rat', districtId: 'roppongi', districtName: '六本木', subType: 'mouse', category: 'small_animals', displayName: '裏通りの巨鼠王', quote: '「街の底を仕切るのは俺たちだ」', requiredStage: 3, bodyLength: 0.26, hp: 400, gp: 610, x: -34, z: 68, sched: 'all', color: 0x334155 },
  { bossId: 'boss_roppongi_spider', districtId: 'roppongi', districtName: '六本木', subType: 'spider', category: 'other_insects', displayName: '黄金糸の女帝蜘蛛', quote: '「きらめく罠にようこそ」', requiredStage: 2, bodyLength: 0.078, hp: 235, gp: 365, x: -56, z: 54, sched: 'all' },

  // 8. 駅前（新宿・渋谷）(station_plaza)
  { bossId: 'boss_station_crow', districtId: 'station_plaza', districtName: '駅前', subType: 'bird', category: 'small_animals', displayName: '駅前のカラス王', quote: '「駅前広場の王者を知らぬのか！」', requiredStage: 3, bodyLength: 0.42, hp: 500, gp: 800, x: -108, z: 80, sched: 'all', color: 0x111827 },
  { bossId: 'boss_shibuya_dog', districtId: 'station_plaza', districtName: '渋谷駅前', subType: 'dog', category: 'small_animals', displayName: '忠犬の猛番犬', quote: '「ここは一歩も通さない」', requiredStage: 3, bodyLength: 0.56, hp: 540, gp: 850, x: -116, z: 68, sched: 'all', color: 0x92400e },
  { bossId: 'boss_shinjuku_mantis', districtId: 'station_plaza', districtName: '新宿', subType: 'mantis', category: 'other_insects', displayName: '都庁下の鬼カマキリ', quote: '「ビル風に紛れて斬り捨てる」', requiredStage: 2, bodyLength: 0.098, hp: 260, gp: 410, x: -120, z: -76, sched: 'all' },

  // 9. 豊洲市場 (toyosu)
  { bossId: 'boss_toyosu_crab', districtId: 'toyosu', districtName: '豊洲市場', subType: 'crab', category: 'small_animals', displayName: '豊洲の大蟹王', quote: '「市場の獲物は一匹残らず挟む！」', requiredStage: 3, bodyLength: 0.28, hp: 430, gp: 680, x: 254, z: 162, sched: 'all', color: 0xdc2626 },
  { bossId: 'boss_toyosu_gull', districtId: 'toyosu', districtName: '豊洲市場', subType: 'bird', category: 'small_animals', displayName: '埠頭の白翼ウミネコ', quote: '「海の上の獲物はすべて俺のだ」', requiredStage: 3, bodyLength: 0.38, hp: 450, gp: 700, x: 264, z: 150, sched: 'all', color: 0xf1f5f9 },
  { bossId: 'boss_toyosu_rat', districtId: 'toyosu', districtName: '豊洲市場', subType: 'mouse', category: 'small_animals', displayName: 'セリ場の重装鼠', quote: '「倉庫の主を怒らせたな」', requiredStage: 3, bodyLength: 0.25, hp: 390, gp: 590, x: 244, z: 154, sched: 'all', color: 0x64748b },

  // 10. 品川 (shinagawa)
  { bossId: 'boss_shinagawa_beetle', districtId: 'shinagawa', districtName: '品川', subType: 'beetle', category: 'other_insects', displayName: '車両基地の鉄甲虫', quote: '「鋼のレールで鍛えた装甲だ」', requiredStage: 2, bodyLength: 0.088, hp: 250, gp: 390, x: 10, z: 156, sched: 'all' },
  { bossId: 'boss_shinagawa_crow', districtId: 'shinagawa', districtName: '品川', subType: 'bird', category: 'small_animals', displayName: '高架下の古カラス', quote: '「線路の上を飛べると思うな」', requiredStage: 3, bodyLength: 0.36, hp: 430, gp: 660, x: -4, z: 150, sched: 'all' },
  { bossId: 'boss_shinagawa_dog', districtId: 'shinagawa', districtName: '品川', subType: 'dog', category: 'small_animals', displayName: '港南の荒番犬', quote: '「運河の向こうへ追い返してやる」', requiredStage: 3, bodyLength: 0.54, hp: 510, gp: 790, x: 18, z: 168, sched: 'all', color: 0x451a03 },

  // 11. 池袋 (ikebukuro)
  { bossId: 'boss_ikebukuro_cat', districtId: 'ikebukuro', districtName: '池袋', subType: 'cat', category: 'small_animals', displayName: '池袋の路地ボス猫', quote: '「裏通りのルールは俺が決める」', requiredStage: 3, bodyLength: 0.44, hp: 480, gp: 740, x: -126, z: -206, sched: 'all', color: 0x27272a },
  { bossId: 'boss_ikebukuro_crow', districtId: 'ikebukuro', districtName: '池袋', subType: 'bird', category: 'small_animals', displayName: 'サンシャインの大烏', quote: '「ビルの谷間はおれの狩場だ」', requiredStage: 3, bodyLength: 0.38, hp: 450, gp: 690, x: -116, z: -196, sched: 'all' },
  { bossId: 'boss_ikebukuro_rat', districtId: 'ikebukuro', districtName: '池袋', subType: 'mouse', category: 'small_animals', displayName: '繁華街の巨鼠王', quote: '「闇の王座に挑む気か」', requiredStage: 3, bodyLength: 0.27, hp: 410, gp: 620, x: -134, z: -202, sched: 'all', color: 0x52525b },

  // 12. 井の頭公園 (inokashira)
  { bossId: 'boss_ino_toad', districtId: 'inokashira', districtName: '井の頭公園', subType: 'frog', category: 'small_animals', displayName: '井の頭の主・大ガマ', quote: '「湧水池の静寂を乱す者は誰だ」', requiredStage: 3, bodyLength: 0.25, hp: 400, gp: 610, x: -272, z: 10, sched: 'all', color: 0x15803d },
  { bossId: 'boss_ino_dragonfly', districtId: 'inokashira', districtName: '井の頭公園', subType: 'dragonfly', category: 'other_insects', displayName: '湧水池の蒼蜻蛉王', quote: '「水面を掠める速度に追いつけるか」', requiredStage: 2, bodyLength: 0.098, hp: 255, gp: 400, x: -268, z: 4, sched: 'all' },
  { bossId: 'boss_ino_beetle', districtId: 'inokashira', districtName: '井の頭公園', subType: 'beetle', category: 'other_insects', displayName: '武蔵野の大顎兜', quote: '「雑木林の力を思い知れ」', requiredStage: 2, bodyLength: 0.088, hp: 245, gp: 380, x: -282, z: 16, sched: 'all' },

  // 13. 多摩川河川敷 (tamagawa)
  { bossId: 'boss_tama_dragonfly', districtId: 'tamagawa', districtName: '多摩川河川敷', subType: 'dragonfly', category: 'other_insects', displayName: '河川敷の風王ヤンマ', quote: '「大空の縄張りを賭けて勝負だ」', requiredStage: 2, bodyLength: 0.11, hp: 270, gp: 430, x: -94, z: 292, sched: 'all' },
  { bossId: 'boss_tama_heron', districtId: 'tamagawa', districtName: '多摩川河川敷', subType: 'bird', category: 'small_animals', displayName: '中州の大青鷺', quote: '「浅瀬に近づく虫は一飲みだ」', requiredStage: 3, bodyLength: 0.46, hp: 500, gp: 780, x: -104, z: 284, sched: 'all', color: 0x94a3b8 },
  { bossId: 'boss_tama_mantis', districtId: 'tamagawa', districtName: '多摩川河川敷', subType: 'mantis', category: 'other_insects', displayName: 'ススキ原の鎌将軍', quote: '「穂波に潜む双鎌からは逃れられぬ」', requiredStage: 2, bodyLength: 0.096, hp: 250, gp: 390, x: -86, z: 298, sched: 'all' },

  // 14. 地下ネットワーク (drainage_network_zone / subway_tunnel_zone / underground_tunnel 各3体)
  { bossId: 'boss_ug_frog', districtId: 'drainage_network_zone', districtName: '地下排水路', subType: 'frog', category: 'small_animals', displayName: '排水路の主・白ガマ', quote: '「暗渠の闇で生きてきた主だ」', requiredStage: 3, bodyLength: 0.24, hp: 390, gp: 600, x: 22, z: 48, ug: true, ugY: -8.5, sched: 'all', color: 0xcbd5e1 },
  { bossId: 'boss_ug_drain_crab', districtId: 'drainage_network_zone', districtName: '地下排水路', subType: 'crab', category: 'small_animals', displayName: '暗渠の蒼甲蟹', quote: '「水路の番人に挑む気か」', requiredStage: 3, bodyLength: 0.22, hp: 360, gp: 550, x: 48, z: -30, ug: true, ugY: -8.5, sched: 'all', color: 0x0ea5e9 },
  { bossId: 'boss_ug_drain_spider', districtId: 'drainage_network_zone', districtName: '地下排水路', subType: 'spider', category: 'other_insects', displayName: '貯水槽の水蜘蛛王', quote: '「湿った闇から逃がさない」', requiredStage: 2, bodyLength: 0.084, hp: 245, gp: 380, x: 22, z: -14, ug: true, ugY: -8.5, sched: 'all' },

  { bossId: 'boss_ug_spider', districtId: 'subway_tunnel_zone', districtName: '地下トンネル', subType: 'spider', category: 'other_insects', displayName: 'メトロの白銀蜘蛛', quote: '「線路の奥で獲物を待っていた」', requiredStage: 2, bodyLength: 0.082, hp: 240, gp: 375, x: -108, z: -58, ug: true, ugY: -10.5, sched: 'all' },
  { bossId: 'boss_ug_metro_rat', districtId: 'subway_tunnel_zone', districtName: '地下トンネル', subType: 'mouse', category: 'small_animals', displayName: '丸の内地下の鉄鼠王', quote: '「地下道の覇権は譲らぬ」', requiredStage: 3, bodyLength: 0.26, hp: 410, gp: 630, x: 10, z: -4, ug: true, ugY: -10.5, sched: 'all', color: 0x475569 },
  { bossId: 'boss_ug_metro_beetle', districtId: 'subway_tunnel_zone', districtName: '地下トンネル', subType: 'beetle', category: 'other_insects', displayName: '渋谷地下の黒鋼甲虫', quote: '「鋼鉄のトンネルで鍛えた甲殻だ」', requiredStage: 2, bodyLength: 0.090, hp: 255, gp: 395, x: -108, z: 74, ug: true, ugY: -10.5, sched: 'all' },

  { bossId: 'boss_ug_rat', districtId: 'underground_tunnel', districtName: '地底巣穴', subType: 'mouse', category: 'small_animals', displayName: '土中の古モグラ王', quote: '「この地底は俺の城だ」', requiredStage: 3, bodyLength: 0.24, hp: 395, gp: 610, x: -88, z: -96, ug: true, ugY: -8.0, sched: 'all', color: 0x3f2e21 },
  { bossId: 'boss_ug_burrow_mantis', districtId: 'underground_tunnel', districtName: '地底巣穴', subType: 'mantis', category: 'other_insects', displayName: '古木根洞の影カマドウマ', quote: '「闇の中で光る刃を受け止めよ」', requiredStage: 2, bodyLength: 0.092, hp: 250, gp: 390, x: -24, z: -84, ug: true, ugY: -8.0, sched: 'all' },
  { bossId: 'boss_ug_burrow_beetle', districtId: 'underground_tunnel', districtName: '地底巣穴', subType: 'beetle', category: 'other_insects', displayName: '北森地底の漆黒オサムシ', quote: '「根の迷宮は通さない」', requiredStage: 2, bodyLength: 0.088, hp: 245, gp: 380, x: -18, z: -184, ug: true, ugY: -8.0, sched: 'all' },

  // 15. 地方・広域エリア代表ボス（横浜・北海道・東北・中部・関西・中国・四国・九州・沖縄）
  { bossId: 'boss_yokohama_gull', districtId: 'yokohama_minatomirai', districtName: '横浜みなとみらい', subType: 'bird', category: 'small_animals', displayName: '横浜港の海鳥王', quote: '「赤レンガの空はおれのものだ」', requiredStage: 3, bodyLength: 0.42, hp: 470, gp: 720, x: 64, z: 504, sched: 'all', color: 0xf8fafc },
  { bossId: 'boss_yokohama_crab', districtId: 'yokohama_minatomirai', districtName: '横浜みなとみらい', subType: 'crab', category: 'small_animals', displayName: '埠頭の大タラバ蟹', quote: '「港の鉄脚を味わってみろ」', requiredStage: 3, bodyLength: 0.28, hp: 420, gp: 640, x: 40, z: 518, sched: 'all', color: 0xea580c },
  { bossId: 'boss_yokohama_cat', districtId: 'yokohama_minatomirai', districtName: '横浜みなとみらい', subType: 'cat', category: 'small_animals', displayName: '波止場の隻眼猫', quote: '「潮風の中で生き抜いてきた」', requiredStage: 3, bodyLength: 0.42, hp: 460, gp: 700, x: 86, z: 486, sched: 'all', color: 0x64748b },

  { bossId: 'boss_hokkaido_fox', districtId: 'region_hokkaido', districtName: '北海道', subType: 'dog', category: 'small_animals', displayName: '雪原の銀狐王', quote: '「白銀の大地は越えさせない」', requiredStage: 3, bodyLength: 0.62, hp: 560, gp: 880, x: 760, z: -1550, sched: 'all', color: 0xe2e8f0 },
  { bossId: 'boss_hokkaido_beetle', districtId: 'region_hokkaido', districtName: '北海道', subType: 'beetle', category: 'other_insects', displayName: '大雪山の凍甲虫', quote: '「北の寒さに鍛えられた外殻だ」', requiredStage: 2, bodyLength: 0.095, hp: 260, gp: 420, x: 560, z: -1315, sched: 'all' },
  { bossId: 'boss_hokkaido_crow', districtId: 'region_hokkaido', districtName: '北海道', subType: 'bird', category: 'small_animals', displayName: '五稜郭の雪鴉', quote: '「星の砦は俺が見張っている」', requiredStage: 3, bodyLength: 0.40, hp: 460, gp: 720, x: 1120, z: -1600, sched: 'all' },

  { bossId: 'boss_tohoku_beetle', districtId: 'region_tohoku', districtName: '東北', subType: 'beetle', category: 'other_insects', displayName: '蔵王の鬼クワガタ', quote: '「山の主の名を懸けて挑め」', requiredStage: 2, bodyLength: 0.096, hp: 260, gp: 420, x: 370, z: -810, sched: 'all' },
  { bossId: 'boss_tohoku_dragonfly', districtId: 'region_tohoku', districtName: '東北', subType: 'dragonfly', category: 'other_insects', displayName: '杜の都の翠ヤンマ', quote: '「ケヤキ並木を疾風のごとく飛ぶ」', requiredStage: 2, bodyLength: 0.105, hp: 270, gp: 430, x: 625, z: -800, sched: 'all' },
  { bossId: 'boss_tohoku_gull', districtId: 'region_tohoku', districtName: '東北', subType: 'bird', category: 'small_animals', displayName: '松島湾の覇者カモメ', quote: '「多島海の空は譲らない」', requiredStage: 3, bodyLength: 0.42, hp: 470, gp: 730, x: 830, z: -855, sched: 'all', color: 0xe2e8f0 },

  { bossId: 'boss_chubu_beetle', districtId: 'region_chubu', districtName: '中部', subType: 'beetle', category: 'other_insects', displayName: '富士麓の嶺兜', quote: '「日本一の山麓を守る角だ」', requiredStage: 2, bodyLength: 0.10, hp: 275, gp: 440, x: -450, z: 275, sched: 'all' },
  { bossId: 'boss_chubu_crow', districtId: 'region_chubu', districtName: '中部', subType: 'bird', category: 'small_animals', displayName: '金鯱城の黒鳥', quote: '「天守を見下ろすのは俺だけだ」', requiredStage: 3, bodyLength: 0.42, hp: 480, gp: 750, x: -975, z: 270, sched: 'all' },
  { bossId: 'boss_chubu_rat', districtId: 'region_chubu', districtName: '中部', subType: 'mouse', category: 'small_animals', displayName: '立山の白雪鼠', quote: '「高い峰の厳しさを教えてやる」', requiredStage: 3, bodyLength: 0.25, hp: 400, gp: 610, x: -810, z: -270, sched: 'all', color: 0xf1f5f9 },

  { bossId: 'boss_kansai_frog', districtId: 'region_kansai', districtName: '関西', subType: 'frog', category: 'small_animals', displayName: '琵琶湖の大主ガマ', quote: '「一番大きな湖の主をなめるな」', requiredStage: 3, bodyLength: 0.28, hp: 430, gp: 670, x: -1260, z: 155, sched: 'all', color: 0x22c55e },
  { bossId: 'boss_kansai_cat', districtId: 'region_kansai', districtName: '関西', subType: 'cat', category: 'small_animals', displayName: '大阪城の虎猫将軍', quote: '「天守の石垣はおれのものや」', requiredStage: 3, bodyLength: 0.46, hp: 490, gp: 760, x: -1525, z: 375, sched: 'all', color: 0xf59e0b },
  { bossId: 'boss_kansai_spider', districtId: 'region_kansai', districtName: '関西', subType: 'spider', category: 'other_insects', displayName: '京都五重塔の大蜘蛛', quote: '「古都の闇に糸を張り巡らす」', requiredStage: 2, bodyLength: 0.088, hp: 250, gp: 390, x: -1408, z: 230, sched: 'all' },

  { bossId: 'boss_chugoku_crab', districtId: 'region_chugoku', districtName: '中国', subType: 'crab', category: 'small_animals', displayName: '宮島の朱鎧蟹', quote: '「大鳥居の潮は俺が守る」', requiredStage: 3, bodyLength: 0.26, hp: 420, gp: 650, x: -2280, z: 565, sched: 'all', color: 0xdc2626 },
  { bossId: 'boss_chugoku_dragonfly', districtId: 'region_chugoku', districtName: '中国', subType: 'dragonfly', category: 'other_insects', displayName: '瀬戸内の蒼空ヤンマ', quote: '「島々を渡る風は止められん」', requiredStage: 2, bodyLength: 0.098, hp: 255, gp: 400, x: -1975, z: 652, sched: 'all' },
  { bossId: 'boss_chugoku_bird', districtId: 'region_chugoku', districtName: '中国', subType: 'bird', category: 'small_animals', displayName: '広島城下の白鷺王', quote: '「水辺の静けさを乱すな」', requiredStage: 3, bodyLength: 0.42, hp: 470, gp: 730, x: -2170, z: 460, sched: 'all', color: 0xf8fafc },

  { bossId: 'boss_shikoku_mantis', districtId: 'region_shikoku', districtName: '四国', subType: 'mantis', category: 'other_insects', displayName: '四国山地の山鎌', quote: '「険しい峰の鎌をかわしてみろ」', requiredStage: 2, bodyLength: 0.10, hp: 265, gp: 415, x: -1820, z: 930, sched: 'all' },
  { bossId: 'boss_shikoku_dog', districtId: 'region_shikoku', districtName: '四国', subType: 'dog', category: 'small_animals', displayName: '松山城の石垣犬', quote: '「城門の前で食い止める！」', requiredStage: 3, bodyLength: 0.54, hp: 510, gp: 790, x: -2015, z: 865, sched: 'all', color: 0x9a3412 },
  { bossId: 'boss_shikoku_crab', districtId: 'region_shikoku', districtName: '四国', subType: 'crab', category: 'small_animals', displayName: '鳴門渦潮の剛蟹', quote: '「激しい潮流にも流されぬ殻だ」', requiredStage: 3, bodyLength: 0.27, hp: 430, gp: 660, x: -1585, z: 745, sched: 'all', color: 0xef4444 },

  { bossId: 'boss_kyushu_dog', districtId: 'region_kyushu', districtName: '九州', subType: 'dog', category: 'small_animals', displayName: '熊本城の黒狼犬', quote: '「黒き城壁のごとく立ちはだかる」', requiredStage: 3, bodyLength: 0.58, hp: 540, gp: 840, x: -2835, z: 1035, sched: 'all', color: 0x1e293b },
  { bossId: 'boss_kyushu_beetle', districtId: 'region_kyushu', districtName: '九州', subType: 'beetle', category: 'other_insects', displayName: '桜島の溶岩兜', quote: '「噴煙を浴びて鍛えた角を見よ」', requiredStage: 2, bodyLength: 0.105, hp: 280, gp: 450, x: -2755, z: 1435, sched: 'all' },
  { bossId: 'boss_kyushu_crow', districtId: 'region_kyushu', districtName: '九州', subType: 'bird', category: 'small_animals', displayName: '阿蘇草原の大鷹風烏', quote: '「広大なカルデラはおれの空だ」', requiredStage: 3, bodyLength: 0.44, hp: 490, gp: 770, x: -2625, z: 1015, sched: 'all' },

  { bossId: 'boss_okinawa_crab', districtId: 'region_okinawa', districtName: '沖縄', subType: 'crab', category: 'small_animals', displayName: '珊瑚礁のヤシガニ王', quote: '「南国の剛腕で殻ごと砕くぞ」', requiredStage: 3, bodyLength: 0.30, hp: 450, gp: 700, x: -2910, z: 2135, sched: 'all', color: 0x14b8a6 },
  { bossId: 'boss_okinawa_dragonfly', districtId: 'region_okinawa', districtName: '沖縄', subType: 'dragonfly', category: 'other_insects', displayName: '首里城の紅ヤンマ', quote: '「南の風に乗る翼に敵うかな」', requiredStage: 2, bodyLength: 0.10, hp: 265, gp: 420, x: -2755, z: 2065, sched: 'all' },
  { bossId: 'boss_okinawa_cat', districtId: 'region_okinawa', districtName: '沖縄', subType: 'cat', category: 'small_animals', displayName: '琉球岬の守猫', quote: '「南の島を好きにはさせない」', requiredStage: 3, bodyLength: 0.42, hp: 470, gp: 720, x: -2605, z: 2155, sched: 'all', color: 0xf59e0b }
];


