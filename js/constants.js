// js/constants.js
// ゲーム全体の定数定義：昆虫5種、成長段階7段階、獲物カテゴリ、東京17地区＋ミニ日本4大地域ワールド定義

// ワールド座標範囲（3300 × 3085 ワールド単位、東京17地区＋ミニ日本4大地域）
export const WORLD_BOUNDS = {
  minX: -1650,
  maxX: 1650,
  minZ: -1540,
  maxZ: 1545,
  width: 3300,
  depth: 3085
};

export const INSECT_SPECIES = {
  ant: {
    id: 'ant',
    name: 'アリ（クロオオアリ）',
    shortName: 'アリ',
    latinName: 'Camponotus japonicus',
    legs: 6,
    hasWings: false,
    initialBodyLength: 0.008, // 8.0 mm
    maxHp: 100,
    // 6本脚・軽量：慣性が小さく機敏に加減速・旋回できる
    moveSpeed: 11.5,
    acceleration: 14.0,
    friction: 10.0,
    turnSpeed: 4.2,
    colorPrimary: 0x241c18,
    colorSecondary: 0x3d2b22,
    colorAccent: 0x8b4513,
    spawnPos: { x: -18, y: 0, z: -46 },
    spawnZoneHint: '上野公園の草むら（地中トンネル入口付近）',
    ability: {
      name: '高速ダッシュ',
      description: 'フェロモン覚醒で短時間猛烈に加速（速度2.7倍）。捕食者の追跡振り切りや獲物の追い込みに有効。',
      duration: 2.6,
      cooldown: 5.5,
      speedMultiplier: 2.7
    }
  },
  beetle: {
    id: 'beetle',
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
    colorPrimary: 0x3b1e0e,
    colorSecondary: 0x592d16,
    colorAccent: 0x8c4a27,
    spawnPos: { x: -28, y: 0, z: -86 },
    spawnZoneHint: '上野公園の草むら（大樹・ケヤキ並木の根元付近）',
    ability: {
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
    colorPrimary: 0x4ca626,
    colorSecondary: 0x6ec938,
    colorAccent: 0xb4eb5b,
    spawnPos: { x: 10, y: 0, z: -96 },
    spawnZoneHint: '上野公園の草むら（背の高い草地）',
    ability: {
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
    colorPrimary: 0x1a1a1a,
    colorSecondary: 0xf5c400,
    colorAccent: 0x00d98b,
    spawnPos: { x: 22, y: 0, z: -36 },
    spawnZoneHint: '上野公園の草むら（不忍池・排水溝入口付近）',
    ability: {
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
    colorPrimary: 0x22262e,
    colorSecondary: 0xe6c300,
    colorAccent: 0xd92626,
    spawnPos: { x: -4, y: 0, z: -68 },
    spawnZoneHint: '上野公園の草むら（ベンチ＆水滴エリア）',
    ability: {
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
    pounceStrike: { name: 'POUNCE STRIKE!', desc: 'パウンス猛跳躍からの急襲！', multiplier: 1.35, badge: '🦘 POUNCE' }
  }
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
    name: '地中トンネル（上野公園地下）',
    priority: 95,
    description: '上野公園の地下に広がるアリの巣・木の根のトンネル網。発光キノコが自生し地表の天敵から隠れられる。',
    bounds: { minX: -48, maxX: 12, minY: -16, maxY: -1.2, minZ: -112, maxZ: -46 }
  },
  {
    id: 'drainage_pipe',
    name: '排水溝（都心地下パイプ）',
    priority: 90,
    description: '上野公園南端と港区・都心エリアをつなぐコンクリート排水パイプ内部。湿気と水流・苔がある。',
    bounds: { minX: 14, maxX: 30, minY: -4.0, maxY: 4.5, minZ: -24, maxZ: 10 }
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
  // --- 20倍拡張：ミニ日本・広域一般地形ゾーン (§4) ---
  {
    id: 'north_forest',
    name: '奥羽・北関東広大森林（巨木・山岳）',
    priority: 25,
    description: '東京の北に広がる広大な原生林。巨木クヌギの樹冠が連なり、微小昆虫の宝庫であり隠蔽の主戦場。',
    bounds: { minX: -1650, maxX: 1650, minY: -2, maxY: 180, minZ: -1540, maxZ: -330 }
  },
  {
    id: 'west_farmland',
    name: '武蔵野丘陵・富士山麓（水田・農地）',
    priority: 24,
    description: '東京西部に広がる日本の原風景。広大な水田、あぜ道、用水路が続き、泥と水草による擬態・隠蔽ルートが発達。',
    bounds: { minX: -1650, maxX: -360, minY: -2, maxY: 150, minZ: -330, maxZ: 1545 }
  },
  {
    id: 'south_suburb',
    name: '相模湾・多摩川中上流（郊外住宅地）',
    priority: 23,
    description: '東京南西部の広大な郊外住宅街と多摩川中流。民家の生垣、庭木、側溝網が張り巡らされ、壁面登攀で屋根を渡り歩ける。',
    bounds: { minX: -360, maxX: 360, minY: -2, maxY: 140, minZ: 350, maxZ: 1545 }
  },
  {
    id: 'east_port',
    name: '東京湾・巨大臨海コンテナ埠頭（港湾工業地帯）',
    priority: 22,
    description: '東京東部・東京湾岸に広がる巨大コンテナターミナルと倉庫街。ガントリークレーンや巨大コンテナが並ぶ。',
    bounds: { minX: 360, maxX: 1650, minY: -2, maxY: 160, minZ: -330, maxZ: 1545 }
  }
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
  { level: 1, stars: '🐛', name: '平穏（無警戒）', desc: '微小サイズ。人間は気付かず通常生活。', minStage: 1 },
  { level: 2, stars: '🐛🐛', name: '騒動（目撃多発）', desc: '小動物大。人間が「巨大虫！」とスマホ撮影。', minStage: 3 },
  { level: 3, stars: '🐛🐛🐛', name: 'パニック（避難勧告）', desc: '人間大。悲鳴と一斉逃走、パトカー警ら。', minStage: 4 },
  { level: 4, stars: '🐛🐛🐛🐛', name: '害虫駆除隊出動', desc: '車両大。駆除班・警察による包囲迎撃。', minStage: 5 },
  { level: 5, stars: '🐛🐛🐛🐛🐛', name: '都市戒厳令（自衛隊出動）', desc: '怪獣大。駆除ヘリ・サイレン・都市総力戦。', minStage: 7 }
];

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
    // ステージ7（20000GP〜）：成長上限完全撤廃！どこまでも巨大化（§5-1）
    const extraGp = Math.max(0, gp - currentStage.minGp);
    bodyLength = currentStage.minLength + Math.pow(extraGp, 0.52) * 0.42;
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
    sunColor: 0x6688cc,
    sunIntensity: 0.55,
    skyColor: 0x0c1626,
    groundHemiColor: 0x161e2b,
    skyHemiColor: 0x334466,
    description: 'ネオンと街灯の輝く夜。ガ・ホタル・ゴキブリ・ドブネズミ・野良猫など夜行性生物が跋扈する'
  }
};

/**
 * 隠蔽・擬態システムの定義（§3 捕食者分離・ステルススポット）
 */
export const STEALTH_CONFIG = {
  // 隠蔽が効くゾーン
  stealthZoneIds: ['park_grass', 'inokashira', 'tamagawa', 'drainage_pipe', 'underground_tunnel'],
  // 擬態適性（昆虫ごとの得意環境ボーナス）
  mimicryAffinities: {
    mantis: ['grass', 'leaves', 'park_grass', 'inokashira'],
    beetle: ['tree', 'bark', 'inokashira', 'park_grass'],
    ant: ['drainage_pipe', 'underground_tunnel', 'shadow'],
    dragonfly: ['water', 'tamagawa', 'inokashira'],
    spider: ['underground_tunnel', 'drainage_pipe', 'eaves']
  }
};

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

