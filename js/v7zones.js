// V7: 街の区画の性格。danger の区画だけ捕食者が襲ってくる（そのぶん食事の伸びが1.4倍）。
export const DISTRICT_CHARACTERS = [
  // 危険地帯（先に判定する）
  { id: 'crow_ground', name: 'カラスの餌場', danger: true, x: -40, z: -138, r: 34, mood: '黒い羽が散っている。大物がいるが、襲われる' },
  { id: 'deep_forest', name: '北の森の最奥', danger: true, x: 60, z: -350, r: 70, mood: '光が届かない。主たちの縄張り' },
  { id: 'cat_alley', name: '猫の抜け道', danger: true, x: -125, z: -208, r: 30, mood: '爪とぎの跡。夜は特に危ない' },
  { id: 'gull_wharf', name: 'ウミネコの岸壁', danger: true, x: 258, z: 160, r: 30, mood: '頭上から影が落ちる' },
  { id: 'kite_river', name: 'トンビの河原', danger: true, x: -95, z: 295, r: 34, mood: '上空で何かが輪を描いている' },
  // 安全な区画
  { id: 'ueno', name: '上野の草むら', x: -10, z: -82, r: 62, mood: '若い虫が育つ穏やかな草地' },
  { id: 'north_forest', name: '北の大森林', x: -10, z: -290, r: 150, mood: '樹液の匂いと倒木。歩くほど奥が深い' },
  { id: 'akihabara', name: '秋葉原の電気街', x: 52, z: -38, r: 34, mood: 'ネオンに虫が集まる。夜がにぎやか' },
  { id: 'marunouchi', name: '丸の内の並木道', x: 8, z: -2, r: 30, mood: '整った植栽と高い壁。登りがいがある' },
  { id: 'asakusa', name: '浅草の参道', x: 82, z: -92, r: 36, mood: '提灯と食べこぼし。のんびり歩ける' },
  { id: 'roppongi', name: '六本木の摩天楼', x: -44, z: 62, r: 40, mood: '塔の壁面。屋上まで登れば街が一望' },
  { id: 'toyosu', name: '豊洲の市場', x: 254, z: 160, r: 60, mood: '潮と魚の匂い' },
  { id: 'shinagawa', name: '品川の車両基地', x: 8, z: 158, r: 40, mood: '鉄のレールと砕石' },
  { id: 'shinjuku', name: '新宿の高層街', x: -116, z: -84, r: 60, mood: '壁の谷。配管を伝えば速く登れる' },
  { id: 'inokashira', name: '井の頭の水辺', x: -275, z: 10, r: 50, mood: '湧き水と蛙の声' }
];

export function getDistrictAt(x, z) {
  return DISTRICT_CHARACTERS.find((d) => (x - d.x) ** 2 + (z - d.z) ** 2 <= d.r * d.r) || null;
}

export function isInDangerZone(x, z) {
  return Boolean(getDistrictAt(x, z)?.danger);
}
