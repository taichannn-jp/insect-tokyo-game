// js/constants.js
// ゲーム全体の定数定義：昆虫5種、成長段階6段階、獲物カテゴリ、東京リアリズム版8ゾーン＆ランドマーク定義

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
      description: '角を構えて猛烈に体当たり！1段階格上（または体長1.8倍まで）の獲物や捕食者を怯ませ、スタン中は捕食可能になる。',
      duration: 1.3,
      cooldown: 6.0,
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

// 成長段階と解放される獲物カテゴリ
// 同種 → 他の昆虫 → ネズミ・猫・犬 → 人間 → 車 → トラック
export const GROWTH_STAGES = [
  {
    stage: 1,
    id: 'stage_same',
    name: '微小昆虫級',
    minGp: 0,
    nextGp: 100,
    minLength: 0.008, // 8mm
    maxLength: 0.024, // 24mm
    unlockedPreyCategory: 'same_species',
    unlockedLabel: '同種の昆虫',
    description: 'まだ生まれたての小さな個体。まずは上野公園や路地裏で同種の小型昆虫を食べて成長しよう。'
  },
  {
    stage: 2,
    id: 'stage_insects',
    name: '大型昆虫級',
    minGp: 100,
    nextGp: 320,
    minLength: 0.024, // 2.4cm
    maxLength: 0.09,  // 9.0cm
    unlockedPreyCategory: 'other_insects',
    unlockedLabel: '他の昆虫（アリ・クモ・トンボ・カマキリ・カブトムシ）',
    description: '昆虫界の上位捕食者へ！あらゆる種類の昆虫を捕食可能になった。'
  },
  {
    stage: 3,
    id: 'stage_small_animals',
    name: '小動物ハンター級',
    minGp: 320,
    nextGp: 850,
    minLength: 0.09,  // 9cm
    maxLength: 0.55,  // 55cm
    unlockedPreyCategory: 'small_animals',
    unlockedLabel: 'ネズミ・猫・犬',
    description: '昆虫の枠を超えた巨大化！排水溝やコンビニ、下町のネズミや猫、犬すら獲物になる。'
  },
  {
    stage: 4,
    id: 'stage_humans',
    name: '都市の脅威級',
    minGp: 850,
    nextGp: 2000,
    minLength: 0.55,  // 0.55m
    maxLength: 2.1,   // 2.1m
    unlockedPreyCategory: 'humans',
    unlockedLabel: '人間（歩行者・店員・駅員）',
    description: '人間と並ぶ体長に到達！渋谷スクランブル交差点や新宿、浅草通りで人間たちが逃げ惑う。'
  },
  {
    stage: 5,
    id: 'stage_cars',
    name: '怪獣昆虫級',
    minGp: 2000,
    nextGp: 4200,
    minLength: 2.1,   // 2.1m
    maxLength: 5.5,   // 5.5m
    unlockedPreyCategory: 'cars',
    unlockedLabel: '車（乗用車・タクシー・パトカー）',
    description: 'もはや東京を襲う怪獣！東京タワー下やレインボーブリッジを走る乗用車ごと捕食できる。'
  },
  {
    stage: 6,
    id: 'stage_trucks',
    name: '究極巨大昆虫王級',
    minGp: 4200,
    nextGp: 9000, // 4200GPで解放、その後10m超えまでさらに成長可能
    minLength: 5.5,   // 5.5m
    maxLength: 14.0,  // 10m超（最大14m+）
    unlockedPreyCategory: 'trucks',
    unlockedLabel: 'トラック（大型トラック・バス）',
    description: '体長10m超えの食物連鎖の頂点！お台場や新宿・渋谷の大型トラック・路線バスすら丸呑みにする東京の支配者。'
  }
];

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
    label: '人間',
    requiredStage: 4,
    requiredStageName: '都市の脅威級'
  },
  {
    category: 'cars',
    label: '車（セダン・パトカー）',
    requiredStage: 5,
    requiredStageName: '怪獣昆虫級'
  },
  {
    category: 'trucks',
    label: 'トラック（大型輸送車）',
    requiredStage: 6,
    requiredStageName: '究極巨大昆虫王級'
  }
];

// 東京の実在の東西南北（北=-Z, 南=+Z, 西=-X, 東=+X）に合わせて再配置した全8ゾーン定義
// 優先度（priority）が高い内部空間（車の中・地中トンネル・排水溝・コンビニ店内）から先に判定する
export const ZONES = [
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
  {
    id: 'park_grass',
    name: '公園の草むら（上野公園・不忍池）',
    priority: 50,
    description: '北エリアに広がる上野恩賜公園と不忍池。桜やケヤキ、草の葉、水滴、食べかすが点在するスタート地点。',
    bounds: { minX: -55, maxX: 65, minY: -1.5, maxY: 120, minZ: -160, maxZ: -10 }
  },
  {
    id: 'residential',
    name: '住宅街（墨田・東京スカイツリー街区）',
    priority: 45,
    description: '東エリア・隅田川の東岸に広がる墨田区の下町住宅街と、高さ際立つ東京スカイツリー（押上）周辺エリア。',
    bounds: { minX: 65, maxX: 185, minY: -1.5, maxY: 160, minZ: -160, maxZ: 55 }
  },
  {
    id: 'parking_lot',
    name: '駐車場（東京タワー・お台場湾岸）',
    priority: 42,
    description: '中央南の港区・東京タワー前の駐車場から、レインボーブリッジを渡った南東の東京湾・お台場（球体ビル）までの湾岸エリア。',
    bounds: { minX: -55, maxX: 185, minY: -1.5, maxY: 140, minZ: -10, maxZ: 175 }
  },
  {
    id: 'station_plaza',
    name: '駅前（新宿高層ビル群・渋谷スクランブル）',
    priority: 40,
    description: '北西の新宿（東京都庁・超高層ビル街）から南西の渋谷（スクランブル交差点・駅ビル・大型ビジョン）へ続く大都市ターミナル。',
    bounds: { minX: -185, maxX: -55, minY: -1.5, maxY: 150, minZ: -160, maxZ: 175 }
  }
];

// ミニマップおよびランドマーク案内用の東京主要ランドマーク座標（北=-Z, 南=+Z, 西=-X, 東=+X）
export const TOKYO_LANDMARKS = [
  { id: 'ueno', name: '上野公園', x: 0, z: -82, color: '#4ade80' },
  { id: 'skytree', name: '東京スカイツリー', x: 142, z: -88, color: '#38bdf8' },
  { id: 'sumida', name: '隅田川', x: 74, z: -55, color: '#0ea5e9' },
  { id: 'shinjuku', name: '新宿(都庁)', x: -124, z: -82, color: '#c084fc' },
  { id: 'shibuya', name: '渋谷(交差点)', x: -112, z: 78, color: '#f472b6' },
  { id: 'tokyo_tower', name: '東京タワー', x: 10, z: 50, color: '#fb7185' },
  { id: 'rainbow_bridge', name: 'レインボーB', x: 74, z: 100, color: '#34d399' },
  { id: 'odaiba', name: 'お台場(球体ビル)', x: 138, z: 144, color: '#fbbf24' }
];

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
  if (currentStage.stage < 6) {
    const spanGp = Math.max(1, currentStage.nextGp - currentStage.minGp);
    const ratio = Math.min(1, Math.max(0, (gp - currentStage.minGp) / spanGp));
    const minL = currentStage.stage === 1 ? initialLength : currentStage.minLength;
    bodyLength = minL + (currentStage.maxLength - minL) * ratio;
  } else {
    // ステージ6（4200GP〜）：5.5m から 10m超（12m〜15m+）まで成長
    const extraGp = Math.max(0, gp - currentStage.minGp);
    const spanGp = currentStage.nextGp - currentStage.minGp; // 4800 GP で 12.5m 到達
    const ratio = extraGp / spanGp;
    bodyLength = currentStage.minLength + (12.5 - currentStage.minLength) * Math.min(1.35, ratio);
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
