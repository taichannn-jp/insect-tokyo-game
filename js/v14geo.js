// 実際の地図データ: 座標の変換、ベクトルタイルの読み取り、国土地理院(日本)と OpenStreetMap(海外)の形をそろえる。
// 1 ワールド単位 = 1m。x は東が正、z は南が正。画面に出典を表示すること。
// DOM や three.js に依存しない(node で試せる)。

const CIRC = 40075016.686;
export const CELL_Z = 16;

export const lonToU = (lon) => (lon + 180) / 360;
export const latToV = (lat) => {
  const r = (lat * Math.PI) / 180;
  return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2;
};
export const uToLon = (u) => u * 360 - 180;
export const vToLat = (v) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180) / Math.PI;

/** 基準点のまわりで、地図とワールドの座標を行き来する */
export class Frame {
  constructor(lat, lon) {
    this.lat = lat;
    this.lon = lon;
    this.u0 = lonToU(lon);
    this.v0 = latToV(lat);
    this.m = CIRC * Math.cos((lat * Math.PI) / 180); // 正規化座標 1 あたりの m
    this.cell = this.m / 2 ** CELL_Z;
  }

  x(u) { return (u - this.u0) * this.m; }
  z(v) { return (v - this.v0) * this.m; }
  toWorld(lat, lon) { return { x: this.x(lonToU(lon)), z: this.z(latToV(lat)) }; }
  toLatLon(x, z) { return { lat: vToLat(this.v0 + z / this.m), lon: uToLon(this.u0 + x / this.m) }; }
  cellAt(x, z) {
    const n = 2 ** CELL_Z;
    return { cx: Math.floor((this.u0 + x / this.m) * n), cy: Math.floor((this.v0 + z / this.m) * n) };
  }
  cellBounds(cx, cy) {
    const n = 2 ** CELL_Z;
    return { minX: this.x(cx / n), maxX: this.x((cx + 1) / n), minZ: this.z(cy / n), maxZ: this.z((cy + 1) / n) };
  }
}

/** 国土地理院の詳しい地図があるおおよその範囲 */
export const inJapan = (lat, lon) =>
  lat > 20 && lat < 45.8 && lon > 122.8 && lon < 154 && !(lat > 33.9 && lon < 129.3 && !(lat < 34.75 && lon > 129.15)) && !(lat > 37.5 && lon < 134);

/* ── Mapbox Vector Tile ── */
const textDecoder = new TextDecoder();
function reader(buf) {
  let i = 0;
  const varint = () => {
    let r = 0;
    let mul = 1;
    let c;
    do {
      c = buf[i++];
      r += (c & 127) * mul;
      mul *= 128;
    } while (c & 128);
    return r;
  };
  return {
    get done() { return i >= buf.length; },
    varint,
    field() {
      const k = varint();
      const f = Math.floor(k / 8);
      const w = k & 7;
      if (w === 0) return [f, varint()];
      if (w === 2) {
        const n = varint();
        const v = buf.subarray(i, i + n);
        i += n;
        return [f, v];
      }
      const n = w === 5 ? 4 : 8;
      const v = buf.subarray(i, i + n);
      i += n;
      return [f, v];
    }
  };
}

function tagValue(bytes) {
  const r = reader(bytes);
  while (!r.done) {
    const [f, v] = r.field();
    if (f === 1) return textDecoder.decode(v);
    if (f === 2) return new DataView(v.buffer, v.byteOffset, 4).getFloat32(0, true);
    if (f === 3) return new DataView(v.buffer, v.byteOffset, 8).getFloat64(0, true);
    if (f === 6) return v % 2 ? -(v + 1) / 2 : v / 2;
    if (f === 7) return v === 1;
    return v;
  }
  return null;
}

function geometry(bytes) {
  const r = reader(bytes);
  const parts = [];
  let x = 0;
  let y = 0;
  let cur = null;
  const zig = (n) => (n % 2 ? -(n + 1) / 2 : n / 2);
  while (!r.done) {
    const cmd = r.varint();
    const id = cmd & 7;
    const count = Math.floor(cmd / 8);
    if (id === 7) continue;
    for (let k = 0; k < count; k++) {
      x += zig(r.varint());
      y += zig(r.varint());
      if (id === 1) parts.push((cur = []));
      cur.push([x, y]);
    }
  }
  return parts;
}

/** want に入っている層だけを読む。返り値: { 層名: { extent, features: [{type, parts, props}] } } */
export function decodeTile(buf, want) {
  const out = {};
  const top = reader(buf);
  while (!top.done) {
    const [f, layer] = top.field();
    if (f !== 3) continue;
    let name = '';
    let extent = 4096;
    const keys = [];
    const values = [];
    const features = [];
    const r = reader(layer);
    while (!r.done) {
      const [g, v] = r.field();
      if (g === 1) name = textDecoder.decode(v);
      else if (g === 2) features.push(v);
      else if (g === 3) keys.push(textDecoder.decode(v));
      else if (g === 4) values.push(tagValue(v));
      else if (g === 5) extent = v;
    }
    if (want && !want.includes(name)) continue;
    out[name] = {
      extent,
      features: features.map((bytes) => {
        const fr = reader(bytes);
        const feat = { type: 0, parts: [], props: {} };
        let tags = null;
        let geom = null;
        while (!fr.done) {
          const [g, v] = fr.field();
          if (g === 2) tags = v;
          else if (g === 3) feat.type = v;
          else if (g === 4) geom = v;
        }
        if (tags) {
          const t = reader(tags);
          while (!t.done) {
            const k = t.varint();
            feat.props[keys[k]] = values[t.varint()];
          }
        }
        if (geom) feat.parts = geometry(geom);
        return feat;
      })
    };
  }
  return out;
}

/* ── 形の道具 ── */
export function ringArea(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  return a / 2;
}
export function inRing(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i];
    const [xj, zj] = pts[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
/** 折れ線の上で一番近い点と距離 */
export function nearestOnLine(x, z, pts, closed = false) {
  let best = { d: Infinity, x: 0, z: 0, i: 0, ax: 0, az: 0, bx: 0, bz: 0 };
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[(i + 1) % pts.length];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const px = ax + dx * t;
    const pz = az + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { d, x: px, z: pz, i, ax, az, bx, bz };
  }
  return best;
}
export const hashAt = (x, z) => {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

/** タイル内の点 → ワールドの座標 */
function projector(frame, z, tx, ty, extent) {
  const n = 2 ** z;
  return ([px, py]) => [frame.x((tx + px / extent) / n), frame.z((ty + py / extent) / n)];
}
/** 多角形の外周だけを取り出す */
function outers(parts) {
  if (!parts.length) return [];
  const sign = Math.sign(ringArea(parts[0])) || 1;
  return parts.filter((p) => p.length > 2 && Math.sign(ringArea(p)) === sign);
}

const empty = () => ({ buildings: [], roads: [], rails: [], water: [], rivers: [], greens: [], labels: [] });

function heightFor(code, area, r) {
  if (code === 3103) return 70 + r * 90;
  if (code === 3111) return 4.2;
  if (code === 3102) return area < 150 ? 9 + r * 8 : area < 600 ? 13 + r * 15 : 20 + r * 28;
  return area < 60 ? 5 + r : area < 200 ? 6 + r * 3 : 8 + r * 4;
}

const GSI_WIDTH = [2.8, 4.6, 8.5, 15, 24];

/** 国土地理院ベクトルタイル(experimental_bvmap, z16) */
export function fromGSI(buf, frame, tx, ty) {
  const layers = decodeTile(buf, ['building', 'road', 'railway', 'waterarea', 'river', 'label']);
  const out = empty();
  for (const [name, layer] of Object.entries(layers)) {
    const pr = projector(frame, CELL_Z, tx, ty, layer.extent);
    for (const f of layer.features) {
      const code = f.props.ftCode;
      if (name === 'building' && f.type === 3) {
        for (const ring of outers(f.parts)) {
          const pts = ring.map(pr);
          const area = Math.abs(ringArea(pts));
          if (area < 12) continue;
          const r = hashAt(pts[0][0], pts[0][1]);
          out.buildings.push({ pts, area, h: heightFor(code, area, r), open: code === 3111 });
        }
      } else if (name === 'road' && f.type === 2 && code >= 2700 && code < 2800) {
        if (code === 2702) continue; // トンネル
        const path = code >= 2710;
        for (const line of f.parts) {
          const pts = line.map(pr);
          const w = path ? 2 : GSI_WIDTH[f.props.rnkWidth] || 4.6;
          out.roads.push({ pts, w, path, motorway: f.props.motorway === 1, bridge: code === 2703 });
        }
      } else if (name === 'railway' && f.type === 2) {
        if (f.props.railState === 'トンネル' || f.props.railState === '地下') continue;
        for (const line of f.parts) out.rails.push({ pts: line.map(pr) });
      } else if (name === 'waterarea' && f.type === 3) {
        for (const ring of outers(f.parts)) out.water.push(ring.map(pr));
      } else if (name === 'river' && f.type === 2) {
        for (const line of f.parts) out.rivers.push({ pts: line.map(pr), w: 3 });
      } else if (name === 'label' && f.props.knj && f.parts.length) {
        const [x, z] = pr(f.parts[0][0]);
        out.labels.push({ x, z, text: f.props.knj });
      }
    }
  }
  return out;
}

const OSM_WIDTH = { motorway: 22, trunk: 18, primary: 14, secondary: 11, tertiary: 9, minor: 6.5, service: 4, track: 3, path: 2, busway: 7, raceway: 8, pier: 3 };

/**
 * OpenStreetMap(OpenMapTiles 形式, z14)。1枚は z16 の16マス分なので、(cx, cy) のマスに中心がある物だけ返す
 */
export function fromOSM(layers, frame, cx, cy) {
  const out = empty();
  const tx = cx >> 2;
  const ty = cy >> 2;
  const b = frame.cellBounds(cx, cy);
  const mine = (pts) => {
    let x = 0;
    let z = 0;
    for (const p of pts) {
      x += p[0];
      z += p[1];
    }
    x /= pts.length;
    z /= pts.length;
    return x >= b.minX && x < b.maxX && z >= b.minZ && z < b.maxZ;
  };
  /** 線は線分ごとに分けて、このマスの分をつなぐ */
  const clipLine = (pts) => {
    const runs = [];
    let run = null;
    for (let i = 0; i + 1 < pts.length; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2;
      const mz = (pts[i][1] + pts[i + 1][1]) / 2;
      if (mx >= b.minX && mx < b.maxX && mz >= b.minZ && mz < b.maxZ) {
        if (!run) runs.push((run = [pts[i]]));
        run.push(pts[i + 1]);
      } else run = null;
    }
    return runs;
  };
  /** 面はマスの四角で切り取る */
  const clipRing = (ring) => {
    let pts = ring;
    for (const [axis, lim, keep] of [[0, b.minX, 1], [0, b.maxX, -1], [1, b.minZ, 1], [1, b.maxZ, -1]]) {
      const next = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const q = pts[(i + 1) % pts.length];
        const ip = (p[axis] - lim) * keep >= 0;
        const iq = (q[axis] - lim) * keep >= 0;
        if (ip) next.push(p);
        if (ip !== iq) {
          const t = (lim - p[axis]) / (q[axis] - p[axis]);
          next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
        }
      }
      pts = next;
      if (!pts.length) break;
    }
    return pts;
  };
  for (const [name, layer] of Object.entries(layers)) {
    const pr = projector(frame, 14, tx, ty, layer.extent);
    for (const f of layer.features) {
      const cls = f.props.class;
      if (name === 'building' && f.type === 3) {
        for (const ring of outers(f.parts)) {
          const pts = ring.map(pr);
          if (!mine(pts)) continue;
          const area = Math.abs(ringArea(pts));
          if (area < 12) continue;
          const r = hashAt(pts[0][0], pts[0][1]);
          let h = Number(f.props.render_height) || 0;
          if (h <= 5) h = area < 200 ? 5.5 + r * 4 : 9 + r * 9;
          out.buildings.push({ pts, area, h });
        }
      } else if (name === 'transportation' && f.type === 2) {
        if (f.props.brunnel === 'tunnel' || cls === 'ferry' || cls === 'transit') continue;
        for (const line of f.parts) {
          for (const pts of clipLine(line.map(pr))) {
            if (cls === 'rail') out.rails.push({ pts });
            else if (OSM_WIDTH[cls]) out.roads.push({ pts, w: OSM_WIDTH[cls], path: cls === 'path' || cls === 'track', motorway: cls === 'motorway' && f.props.brunnel === 'bridge', bridge: f.props.brunnel === 'bridge' });
          }
        }
      } else if (name === 'water' && f.type === 3) {
        for (const ring of outers(f.parts)) {
          const pts = clipRing(ring.map(pr));
          if (pts.length > 2) out.water.push(pts);
        }
      } else if (name === 'waterway' && f.type === 2) {
        for (const line of f.parts) for (const pts of clipLine(line.map(pr))) out.rivers.push({ pts, w: cls === 'river' ? 10 : 4 });
      } else if (((name === 'landcover' && (cls === 'wood' || cls === 'grass')) || name === 'park') && f.type === 3) {
        for (const ring of outers(f.parts)) {
          const pts = clipRing(ring.map(pr));
          if (pts.length > 2) out.greens.push(pts);
        }
      } else if ((name === 'place' || (name === 'poi' && cls === 'railway')) && f.parts.length) {
        const [x, z] = pr(f.parts[0][0]);
        const text = f.props['name:ja'] || f.props.name;
        if (text) out.labels.push({ x, z, text: name === 'poi' && !text.endsWith('駅') ? `${text}駅` : text });
      }
    }
  }
  return out;
}

export const OSM_LAYERS = ['building', 'transportation', 'water', 'waterway', 'landcover', 'park', 'place', 'poi'];
