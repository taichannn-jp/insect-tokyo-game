// 公開pushがUTF-8テキストのみのため、mp3は js/audio/<種別>/<名前>.js にbase64で保持する
// （プロローグ動画 js/prologueVideoData*.js、GLB js/models/*.js と同じ方式）。
// 鳴らす時だけ動的importするので初期ロードには含まれない。
const cache = new Map();
export function loadAudioBytes(kind, name) {
  const key = `${kind}/${name}`;
  if (!cache.has(key)) {
    cache.set(key, import(`./audio/${kind}/${name}.js`).then((m) => {
      const bin = atob(m.default);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes;
    }).catch((e) => { cache.delete(key); throw e; }));
  }
  return cache.get(key);
}
export async function audioObjectUrl(kind, name) {
  const bytes = await loadAudioBytes(kind, name);
  return URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
}
