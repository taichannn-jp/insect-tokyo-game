// V11 朝日と影: 朝の色、主人公を追う影、朝日の円盤、光のにじみと筋。
// 元の描画はそのまま画面へ出し、その画面を縮小して光だけを後から足す。
import * as THREE from 'three';

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 朝焼けの濃さ 0〜1。5.5時から立ち上がり、9.5時で昼に戻る */
export const dawnWeight = (h) => smooth(5.4, 6.0, h) * (1 - smooth(7.4, 9.5, h));
/** 夕焼けの濃さ 0〜1 */
export const duskWeight = (h) => smooth(15.5, 17.0, h) * (1 - smooth(18.8, 19.5, h));

/** 太陽(夜は月)の向き。従来の軌道と同じで、夜だけ高くして影が伸びすぎないようにする */
export function sunDirection(hour, out = new THREE.Vector3()) {
  const rad = ((hour - 6) / 24) * Math.PI * 2;
  const night = hour >= 19.5 || hour < 5.5;
  const y = night ? 120 : Math.max(22, Math.sin(rad) * 150);
  return out.set(-Math.cos(rad) * 160, y, -60 + Math.sin(rad * 0.5) * 40).normalize();
}

const WARM = {
  sun: new THREE.Color(0xffa552),
  hemiSky: new THREE.Color(0xffd2b0),
  hemiGround: new THREE.Color(0x4a3f45),
  sky: new THREE.Color(0xffc09a),
  fog: new THREE.Color(0xf0b48c)
};
const tmp = new THREE.Color();

/** setTimeOfDay の最後に呼ぶ。朝は暖色を重ねる。霧の色は毎回天候の色から作り直す */
export function tintMorning(world, hour) {
  const night = hour >= 19.5 || hour < 6;
  const w = world.weatherId || 'clear';
  const clear = w === 'clear';
  const k = dawnWeight(hour) * (clear ? 1 : 0.3);
  if (k > 0) {
    world.dirLight?.color.lerp(WARM.sun, k);
    if (world.dirLight) world.dirLight.intensity = THREE.MathUtils.lerp(world.dirLight.intensity, 2.1, k);
    world.hemiLight?.color.lerp(WARM.hemiSky, k * 0.8);
    world.hemiLight?.groundColor.lerp(WARM.hemiGround, k * 0.6);
    world.skyDome?.material.color?.lerp(WARM.sky, k);
  }
  const base = w === 'rain' ? (night ? 0x18263f : 0x5d748a) : w === 'fog' ? (night ? 0x33425e : 0x94a3b8) : night ? 0x22365a : 0x9bc5e8;
  world.scene.fog?.color.copy(tmp.setHex(base).lerp(WARM.fog, k * 0.85));
}

const QUAD_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** 明るい所だけを抜き出す。太陽の近くほど強く拾う */
const BRIGHT_FRAG = `
uniform sampler2D tMap; uniform vec2 uSun; uniform float uAspect; uniform float uThreshold; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tMap, vUv).rgb;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  vec2 d = (vUv - uSun) * vec2(uAspect, 1.0);
  float near = exp(-dot(d, d) * 2.2);
  float m = smoothstep(uThreshold - near * 0.22, 1.0, l);
  gl_FragColor = vec4(c * m * (0.45 + near * 1.1), 1.0);
}`;

/** にじみ(周りへぼかす)と、光の筋(太陽へ向かってたどる) */
const BLUR_FRAG = `
uniform sampler2D tMap; uniform vec2 uTexel; uniform vec2 uSun; uniform float uRays; varying vec2 vUv;
void main(){
  vec3 glow = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.5236;
    float r = mod(float(i), 2.0) < 0.5 ? 3.0 : 7.0;
    glow += texture2D(tMap, vUv + vec2(cos(a), sin(a)) * uTexel * r).rgb;
  }
  glow /= 12.0;
  vec3 ray = vec3(0.0);
  if (uRays > 0.0) {
    vec2 step = (uSun - vUv) / 32.0;
    float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    vec2 p = vUv + step * dither;
    float decay = 1.0;
    for (int i = 0; i < 32; i++) {
      p += step;
      ray += texture2D(tMap, clamp(p, 0.001, 0.999)).rgb * decay;
      decay *= 0.94;
    }
    ray /= 14.0;
  }
  gl_FragColor = vec4(glow + ray * uRays, 1.0);
}`;

const ADD_FRAG = `
uniform sampler2D tMap; uniform vec3 uTint; uniform float uStrength; varying vec2 vUv;
void main(){ gl_FragColor = vec4(texture2D(tMap, vUv).rgb * uTint * uStrength, 1.0); }`;

export class SunGlow {
  constructor(renderer) {
    this.renderer = renderer;
    this.enabled = true;
    this.lastStrength = 0;
    this.slow = 0;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const mat = (fragmentShader, uniforms, extra = {}) =>
      new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
    this.bright = mat(BRIGHT_FRAG, { tMap: { value: null }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uThreshold: { value: 0.8 } });
    this.blur = mat(BLUR_FRAG, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uSun: { value: new THREE.Vector2() }, uRays: { value: 0 } });
    this.add = mat(ADD_FRAG, { tMap: { value: null }, uTint: { value: new THREE.Color() }, uStrength: { value: 0 } }, { transparent: true, blending: THREE.AdditiveBlending });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bright);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.size = new THREE.Vector2();
    this.frame = null;
    const opts = { depthBuffer: false, stencilBuffer: false };
    this.a = new THREE.WebGLRenderTarget(4, 4, opts);
    this.b = new THREE.WebGLRenderTarget(4, 4, opts);
    this.dir = new THREE.Vector3();
    this.sunPos = new THREE.Vector3();
    this.forward = new THREE.Vector3();
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: 0xfff2d0, fog: false, depthWrite: false, transparent: true }));
    this.disc.name = 'v11-sun';
    this.disc.renderOrder = -9;
  }

  /** 影を主人公の周りへ持ってくる。影の範囲は体の大きさに合わせ、ちらつかないよう升目に丸める */
  followSun(world, player, hour) {
    const light = world.dirLight;
    if (!light || !player) return;
    if (!light.target.parent) {
      world.scene.add(light.target);
      light.shadow.bias = -0.0004;
      light.shadow.normalBias = 0.04;
      this.shadowSize = 0;
    }
    // 実寸の地図では影を実寸の範囲で持ち、高い建物の影も届くよう光を遠くに置く
    const K = world.isGeo ? world.K : 0;
    const size = Math.round((K ? THREE.MathUtils.clamp(1.4 * K, 60, 190) : THREE.MathUtils.clamp(45 + player.worldScale * 14, 50, 190)) / 5) * 5;
    const reach = K ? Math.max(320, 30 * K) : 320;
    if (light.shadow.camera.far !== Math.max(700, reach * 2.2)) {
      light.shadow.camera.far = Math.max(700, reach * 2.2);
      light.shadow.camera.updateProjectionMatrix();
    }
    if (size !== this.shadowSize) {
      this.shadowSize = size;
      const cam = light.shadow.camera;
      cam.left = cam.bottom = -size;
      cam.right = cam.top = size;
      cam.updateProjectionMatrix();
    }
    const texel = (size * 2) / light.shadow.mapSize.width;
    const snap = (v) => Math.round(v / texel) * texel;
    const p = player.position;
    light.target.position.set(snap(p.x), snap(p.y), snap(p.z));
    light.position.copy(sunDirection(hour, this.dir)).multiplyScalar(reach).add(light.target.position);
    light.target.updateMatrixWorld();
  }

  /** 町の建物・人・地面は影の設定が無いので、主人公の近くに来た物から付ける */
  dressShadows(scene, player, dt) {
    this.lag = dt > 1 / 26 ? (this.lag || 0) + dt : Math.max(0, (this.lag || 0) - dt * 0.5);
    this.dressWait = (this.dressWait || 0) - dt;
    if (this.dressWait > 0 || !player) return;
    this.dressWait = 1;
    this.casters ||= new Set();
    // 重い端末では、足した影だけを外す。受ける側はそのまま
    if (this.lag > 4 && !this.lightShadows) {
      this.lightShadows = true;
      for (const o of this.casters) o.castShadow = false;
      this.casters.clear();
    }
    const reach = (this.shadowSize || 60) * 1.2;
    const p = player.position;
    scene.traverseVisible((o) => {
      if (!o.isMesh || o.userData.v11Shadow) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.transparent || m.isMeshBasicMaterial || m.isShaderMaterial) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const e = o.matrixWorld.elements;
      const radius = o.geometry.boundingSphere.radius * Math.hypot(e[0], e[1], e[2]);
      const wide = o.isInstancedMesh || radius > 40;
      if (!wide && Math.hypot(e[12] - p.x, e[14] - p.z) > reach + radius) return;
      o.userData.v11Shadow = true;
      o.receiveShadow = true;
      // 小さな部品と地面そのものは影を落とさない(重くなるだけで見えない)
      if (!wide && radius > 0.9 && !this.lightShadows) {
        o.castShadow = true;
        this.casters.add(o);
      }
    });
  }

  /** 描画の前に呼ぶ。朝日の円盤をカメラから見た太陽の方向に置く */
  placeSun(scene, camera, hour, visible) {
    if (this.disc.parent !== scene) scene.add(this.disc);
    const dawn = dawnWeight(hour);
    const dusk = duskWeight(hour);
    const day = hour >= 5.5 && hour < 19.3;
    this.disc.visible = visible && day;
    sunDirection(hour, this.dir);
    this.sunPos.copy(camera.position).addScaledVector(this.dir, 2000);
    this.disc.position.copy(this.sunPos);
    this.disc.lookAt(camera.position);
    this.disc.scale.setScalar(38 + 42 * Math.max(dawn, dusk));
    this.disc.material.color.setHex(dawn > 0.2 ? 0xffd9a0 : dusk > 0.2 ? 0xffab6b : 0xfffbe8);
  }

  _draw(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }

  /** 描画の後に呼ぶ。にじみと光の筋を画面へ足す */
  render(camera, hour, dt, { night = false, smoky = false } = {}) {
    this.lastStrength = 0;
    if (!this.enabled || night || smoky) return;
    // 重い端末では自分で止める
    this.slow = dt > 1 / 24 ? this.slow + dt : Math.max(0, this.slow - dt * 0.5);
    if (this.slow > 8) {
      this.enabled = false;
      return;
    }
    const dawn = dawnWeight(hour);
    const low = Math.max(dawn, duskWeight(hour));
    const strength = 0.16 + low * 0.62;
    const renderer = this.renderer;
    renderer.getDrawingBufferSize(this.size);
    const { x: w, y: h } = this.size;
    if (!this.frame || this.frame.image.width !== w || this.frame.image.height !== h) {
      this.frame?.dispose();
      this.frame = new THREE.FramebufferTexture(w, h);
      this.frame.minFilter = this.frame.magFilter = THREE.LinearFilter;
      this.a.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
      this.b.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    }
    renderer.copyFramebufferToTexture(this.frame);

    camera.getWorldDirection(this.forward);
    sunDirection(hour, this.dir);
    const facing = this.forward.dot(this.dir);
    this.sunPos.copy(camera.position).addScaledVector(this.dir, 100).project(camera);
    const sx = THREE.MathUtils.clamp(this.sunPos.x * 0.5 + 0.5, -0.4, 1.4);
    const sy = THREE.MathUtils.clamp(this.sunPos.y * 0.5 + 0.5, -0.4, 1.4);
    const front = smooth(0.05, 0.55, facing);

    const u = this.bright.uniforms;
    u.tMap.value = this.frame;
    u.uSun.value.set(front > 0 ? sx : -5, front > 0 ? sy : -5);
    u.uAspect.value = w / h;
    u.uThreshold.value = 0.82 - low * 0.1;
    this.blur.uniforms.tMap.value = this.a.texture;
    this.blur.uniforms.uTexel.value.set(1 / this.a.width, 1 / this.a.height);
    this.blur.uniforms.uSun.value.set(sx, sy);
    this.blur.uniforms.uRays.value = front * low * 1.25;
    this.add.uniforms.tMap.value = this.b.texture;
    this.add.uniforms.uTint.value.setHex(dawn > 0.2 ? 0xffcf9a : low > 0.2 ? 0xffb37a : 0xffffff);
    this.add.uniforms.uStrength.value = strength;

    const autoClear = renderer.autoClear;
    this._draw(this.bright, this.a);
    this._draw(this.blur, this.b);
    renderer.autoClear = false;
    this._draw(this.add, null);
    renderer.autoClear = autoClear;
    this.lastStrength = strength;
  }
}
