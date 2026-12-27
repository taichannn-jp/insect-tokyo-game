// V10: コード生成の素材テクスチャと、ワールド座標で貼り込むシェーダ。
// 明るさ 0.5 が「元の色のまま」。色は元の材質の色を使い、素感(粒・目地・木目)を掛け合わせる。
import * as THREE from 'three';

const SIZE = 256;
const cache = new Map();

function seeded(s) {
  let v = s;
  return () => (v = (v * 16807) % 2147483647) / 2147483647;
}

const gray = (v, a = 1) => `rgba(${v},${v},${v},${a})`;

/** 継ぎ目が出ないように、端にかかる図形は反対側にも描く */
function wrap(x, y, r, draw) {
  for (const dx of [-SIZE, 0, SIZE]) {
    for (const dy of [-SIZE, 0, SIZE]) {
      if (x + dx + r < 0 || x + dx - r > SIZE || y + dy + r < 0 || y + dy - r > SIZE) continue;
      draw(x + dx, y + dy);
    }
  }
}

function speckle(c, rand, n, lo, hi, rMin, rMax, alpha = 1) {
  for (let i = 0; i < n; i++) {
    const x = rand() * SIZE, y = rand() * SIZE, r = rMin + rand() * (rMax - rMin);
    c.fillStyle = gray(Math.round(lo + rand() * (hi - lo)), alpha);
    wrap(x, y, r, (px, py) => { c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill(); });
  }
}

function strokes(c, rand, n, lo, hi, len, width, angle, spread) {
  for (let i = 0; i < n; i++) {
    const x = rand() * SIZE, y = rand() * SIZE;
    const a = angle + (rand() - 0.5) * spread, l = len * (0.5 + rand());
    c.strokeStyle = gray(Math.round(lo + rand() * (hi - lo)), 0.8);
    c.lineWidth = width;
    wrap(x, y, l, (px, py) => { c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); c.stroke(); });
  }
}

const PAINTERS = {
  concrete(c, r) {
    speckle(c, r, 70, 100, 160, 10, 34, 0.18);
    speckle(c, r, 1400, 80, 175, 0.5, 1.8);
    c.fillStyle = gray(70, 0.55);
    c.fillRect(0, 0, SIZE, 3); c.fillRect(0, 0, 3, SIZE);
    for (const [x, y] of [[20, 20], [236, 20], [20, 236], [236, 236]]) { c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); }
  },
  brick(c, r) {
    c.fillStyle = gray(178); c.fillRect(0, 0, SIZE, SIZE);
    for (let row = 0; row < 8; row++) {
      for (let col = -1; col < 4; col++) {
        const x = col * 64 + (row % 2) * 32, y = row * 32;
        c.fillStyle = gray(Math.round(92 + r() * 56));
        c.fillRect(x + 3, y + 3, 59, 27);
        c.fillStyle = gray(60, 0.35); c.fillRect(x + 3, y + 25, 59, 5);
      }
    }
    speckle(c, r, 900, 80, 170, 0.5, 1.5, 0.7);
  },
  tile(c, r) {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      c.fillStyle = gray(Math.round(112 + r() * 36)); c.fillRect(x * 64, y * 64, 64, 64);
      c.fillStyle = gray(185, 0.5); c.fillRect(x * 64 + 5, y * 64 + 5, 50, 4);
      c.fillStyle = gray(56, 0.9); c.fillRect(x * 64, y * 64, 64, 3); c.fillRect(x * 64, y * 64, 3, 64);
    }
    speckle(c, r, 260, 70, 130, 1, 3, 0.25);
  },
  wood(c, r) {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = gray(Math.round(104 + r() * 48)); c.fillRect(i * 32, 0, 32, SIZE);
    }
    strokes(c, r, 420, 66, 178, 42, 1.3, Math.PI / 2, 0.08);
    for (let i = 0; i < 9; i++) {
      const x = r() * SIZE, y = r() * SIZE;
      for (let k = 3; k > 0; k--) { c.strokeStyle = gray(70, 0.6); c.lineWidth = 1.5; c.beginPath(); c.ellipse(x, y, k * 2.4, k * 5, 0, 0, 7); c.stroke(); }
    }
    c.fillStyle = gray(56, 0.8);
    for (let i = 0; i < 8; i++) c.fillRect(i * 32, 0, 2, SIZE);
  },
  asphalt(c, r) {
    speckle(c, r, 40, 100, 150, 16, 40, 0.16);
    speckle(c, r, 4200, 70, 195, 0.5, 1.7);
    strokes(c, r, 10, 55, 80, 30, 1, 0.6, 2.6);
  },
  grass(c, r) {
    speckle(c, r, 90, 80, 175, 8, 28, 0.25);
    strokes(c, r, 2400, 60, 200, 8, 1.4, -Math.PI / 2, 1.5);
  },
  soil(c, r) {
    speckle(c, r, 80, 85, 165, 10, 30, 0.28);
    speckle(c, r, 1800, 65, 185, 0.6, 2.6);
    speckle(c, r, 60, 150, 200, 2, 5);
  },
  rock(c, r) {
    speckle(c, r, 130, 70, 185, 10, 42, 0.28);
    speckle(c, r, 1100, 80, 180, 0.6, 2.2);
    strokes(c, r, 90, 48, 84, 24, 1.6, 0.3, 1.4);
    strokes(c, r, 70, 170, 205, 18, 1.2, 0.3, 1.4);
  },
  metal(c, r) {
    strokes(c, r, 900, 108, 150, 60, 0.8, 0, 0.02);
    for (let i = 0; i < 5; i++) { c.fillStyle = gray(190, 0.12); c.fillRect(0, r() * SIZE, SIZE, 6 + r() * 20); }
    c.fillStyle = gray(70, 0.6); c.fillRect(0, 0, SIZE, 2); c.fillRect(0, 0, 2, SIZE);
  },
  glass(c, r) {
    const g = c.createLinearGradient(0, 0, 0, SIZE);
    g.addColorStop(0, gray(170)); g.addColorStop(0.5, gray(112)); g.addColorStop(1, gray(170));
    c.fillStyle = g; c.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 7; i++) {
      const x = r() * SIZE, w = 8 + r() * 26;
      c.fillStyle = gray(225, 0.16 + r() * 0.16);
      for (const o of [-SIZE, 0, SIZE]) { c.beginPath(); c.moveTo(x + o, SIZE); c.lineTo(x + o + w, SIZE); c.lineTo(x + o + w + SIZE, 0); c.lineTo(x + o + SIZE, 0); c.fill(); }
    }
    c.fillStyle = gray(60, 0.7); c.fillRect(0, 0, SIZE, 4); c.fillRect(0, 0, 4, SIZE);
  },
  bark(c, r) {
    strokes(c, r, 300, 48, 92, 46, 3, Math.PI / 2, 0.25);
    strokes(c, r, 260, 150, 200, 34, 2.4, Math.PI / 2, 0.25);
  },
  cloth(c, r) {
    for (let y = 0; y < SIZE; y += 6) { c.fillStyle = gray(Math.round(100 + r() * 30), 0.55); c.fillRect(0, y, SIZE, 2); }
    for (let x = 0; x < SIZE; x += 6) { c.fillStyle = gray(Math.round(132 + r() * 30), 0.45); c.fillRect(x, 0, 2, SIZE); }
    speckle(c, r, 1200, 90, 170, 0.6, 1.6, 0.6);
  },
  leaf(c, r) {
    for (let i = 0; i < 900; i++) {
      const x = r() * SIZE, y = r() * SIZE, a = r() * 7, s = 5 + r() * 7;
      c.fillStyle = gray(Math.round(62 + r() * 136));
      wrap(x, y, s, (px, py) => { c.beginPath(); c.ellipse(px, py, s, s * 0.5, a, 0, 7); c.fill(); });
    }
  }
};

export function surfaceTexture(kind) {
  let t = cache.get(kind);
  if (t) return t;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext('2d');
  c.fillStyle = gray(128); c.fillRect(0, 0, SIZE, SIZE);
  PAINTERS[kind](c, seeded(17 + kind.length * 101 + kind.charCodeAt(0)));
  t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  cache.set(kind, t);
  return t;
}

// 1枚が何mか
const METERS = { concrete: 4, brick: 2.4, tile: 2.4, wood: 2.2, asphalt: 5, grass: 4.5, soil: 4.5, rock: 3.5, metal: 2, glass: 3, bark: 1.8, leaf: 2.4, cloth: 0.6 };

// V10 追記2: 主人公の周りだけ細かい層を重ねる。全材質で共有する位置と半径
export const near = { center: { value: new THREE.Vector3() }, radius: { value: 40 } };

/** onBeforeCompile を重ねがけできるようにする */
export function patchMaterial(mat, key, patch) {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey?.() || '';
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.call(mat, shader, renderer);
    patch(shader);
  };
  mat.customProgramCacheKey = () => `${prevKey}|${key}`;
  mat.needsUpdate = true;
}

/** 材質にワールド座標の三方向貼りを足す。動く物(車など)は local=true で模様が滑らないようにする */
export function applySurface(mat, kind, { strength = 1, local = false, scale = METERS[kind] } = {}) {
  if (!mat || mat.userData.v10surface || mat.isShaderMaterial || mat.isPointsMaterial || mat.isLineBasicMaterial || mat.isSpriteMaterial) return false;
  mat.userData.v10surface = kind;
  const map = surfaceTexture(kind);
  patchMaterial(mat, `v10s${local ? 'L' : 'W'}`, (shader) => {
    shader.uniforms.v10Map = { value: map };
    shader.uniforms.v10Scale = { value: 1 / scale };
    shader.uniforms.v10Strength = { value: strength };
    shader.uniforms.v10Center = near.center;
    shader.uniforms.v10Radius = near.radius;
    shader.uniforms.v10Fine = { value: 1 / (scale * 0.19) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 v10P;\nvarying vec3 v10Wp;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 v10w = vec4(transformed, 1.0);
          #ifdef USE_BATCHING
            v10w = batchingMatrix * v10w;
          #endif
          #ifdef USE_INSTANCING
            v10w = instanceMatrix * v10w;
          #endif
          ${local
            ? 'v10P = v10w.xyz * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));'
            : 'v10P = (modelMatrix * v10w).xyz;'}
          v10Wp = (modelMatrix * v10w).xyz;
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 v10P;\nvarying vec3 v10Wp;\nuniform sampler2D v10Map;\nuniform float v10Scale;\nuniform float v10Strength;\nuniform float v10Fine;\nuniform vec3 v10Center;\nuniform float v10Radius;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 v10n = abs(normalize(cross(dFdx(v10P), dFdy(v10P))));
          vec2 v10uv = v10n.y > max(v10n.x, v10n.z) ? v10P.xz : (v10n.x > v10n.z ? v10P.zy : v10P.xy);
          float v10d = texture2D(v10Map, v10uv * v10Scale).r;
          // 大きなむらを重ねて繰り返しを目立たなくする
          float v10b = texture2D(v10Map, v10uv.yx * v10Scale * 0.137 + 0.31).r;
          float v10m = (v10d * 2.0) * (0.72 + 0.56 * v10b);
          // 近くだけ細かい粒を重ねる。離れると計算しない
          float v10k = 1.0 - smoothstep(v10Radius * 0.6, v10Radius, distance(v10Wp, v10Center));
          if (v10k > 0.0) v10m *= mix(1.0, 0.45 + 1.1 * texture2D(v10Map, v10uv * v10Fine + 0.53).r, v10k * 0.6);
          v10m = max(0.35, 1.0 + (v10m - 1.0) * 2.1);
          diffuseColor.rgb *= mix(1.0, v10m, v10Strength);
        }`);
  });
  return true;
}
