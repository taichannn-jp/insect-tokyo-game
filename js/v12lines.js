// 全画面の速報と映画で読み上げる台詞。tools/build_voices_mac.mjs が js/audio/full/<id>.js を作る。
export const REGION_JA = { hokkaido: '北海道', tohoku: '東北', kanto: '関東', chubu: '中部', kansai: '関西', chugoku: '中国地方', shikoku: '四国', kyushu: '九州', okinawa: '沖縄' };
export const LANDMARK_JA = ['東京タワー', '東京スカイツリー', '札幌時計台', '名古屋城', '大阪城', '福岡タワー', '首里城'];
const STATION_JA = { st_tokyo: '関東中央放送', st_sapporo: '北の大地テレビ', st_sendai: '杜の都放送', st_nagoya: '中部しゃちテレビ', st_osaka: '浪花テレビ', st_hiroshima: '瀬戸内放送局', st_takamatsu: '四国うみテレビ', st_fukuoka: '九州ひかり放送', st_naha: '南風テレビ' };

/** id → [話し手, 台詞]。話し手: caster / caller / pm / minister / officer */
export const LINES = {
  c110: ['caller', '虫です。虫が人を。早く来てください。'],
  c1a: ['caster', '番組の途中ですが、速報です。信じられない大きさの虫がいると、通報が相次いでいます。'],
  c1b: ['caster', '警察は、映像の確認を急いでいます。'],
  c2a: ['caster', '番組の途中ですが、速報です。巨大な昆虫が、人を捕食したとの通報がありました。'],
  c2b: ['caster', '目撃した人は、一瞬でした、声も出なかった、と話しています。'],
  c3a: ['caster', '速報です。走行中の車が襲われ、大破しました。'],
  c3b: ['caster', '車の中も安全ではありません。外出を控えてください。'],
  c4a: ['caster', '緊急のお知らせです。政府はただいま、緊急事態を宣言しました。'],
  c4b: ['caster', '建物の倒壊が始まっています。地下へ避難してください。'],
  fall: ['caster', '速報です。建物が倒壊しました。付近の方は、ただちに離れてください。'],
  fall5: ['caster', '倒壊した建物は、五棟を超えました。'],
  fall20: ['caster', '倒壊した建物は、二十棟を超えました。被害は広がり続けています。'],
  fall60: ['caster', '倒壊した建物は、六十棟を超えました。この国の街並みが、消えていきます。'],
  fortress: ['caster', '残った部隊はすべて、国会議事堂に集まりました。'],
  diet: ['caster', '国会議事堂が、陥落しました。この放送も、ここまでかもしれません。'],
  ...Object.fromEntries(LANDMARK_JA.map((n, i) => [`lm${i}`, ['caster', `速報です。${n}が、壊されました。`]])),
  ...Object.fromEntries(Object.entries(STATION_JA).map(([id, n]) => [id, ['caster', `${n}の放送塔が倒壊しました。このあとは、残った局がお伝えします。`]])),
  ...Object.fromEntries(Object.entries(REGION_JA).flatMap(([id, n]) => [
    [`ev1-${id}`, ['caster', `${n}で、自主避難が始まりました。`]],
    [`ev2-${id}`, ['caster', `${n}に、避難指示が出ました。走ってください。荷物は置いていってください。`]],
    [`ev3-${id}`, ['caster', `${n}から、人がいなくなりました。`]]
  ]))
};

Object.assign(LINES, {
  so1: ['caster', '陸上自衛隊の戦車部隊が、出動しました。'],
  so2: ['officer', '目標は巨大生物。第一戦車隊、前へ。'],
  hl1: ['caster', '戦車の砲弾が、ビルを直撃しました。'],
  hl2: ['caster', '戦車が、破壊されました。'],
  k1a: ['minister', '総理、被害者が出ています。警察では、止められません。'],
  k1b: ['officer', '自衛隊の出動には、総理の要請が必要です。'],
  k1c: ['pm', '虫一匹に、軍を出すのか。前例がない。'],
  k1d: ['pm', '出動を、要請します。'],
  k2a: ['minister', '街が壊されています。今、撃たなければ。'],
  k2b: ['officer', '市街地で撃てば、建物にも、人にも当たります。'],
  k2c: ['pm', 'どちらを選んでも、国民が傷つくのか。'],
  k2d: ['pm', 'あの中には、まだ人がいるんだぞ。'],
  k2e: ['pm', '責任は、私が取る。攻撃を許可する。']
});
