// 語りの文と音声ファイル(js/audio/story/<id>.js)を対応させる。tools/build_voices.mjs も同じ分け方を使う。

/** 文ごとに分ける。長い一文は「ところで、」「途中で、」でも分ける */
export function sentences(text) {
  return String(text).split(/(?<=。|ところで、|途中で、)/).map((s) => s.trim()).filter(Boolean);
}

export function clipId(text) {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (const ch of text) {
    const c = ch.codePointAt(0);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x85ebca6b) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
