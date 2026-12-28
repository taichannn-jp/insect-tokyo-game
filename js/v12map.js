// 地図の「地域」表示。今いる場所のまわりの道路・建物・生き物を、北を上にして描く。
export function drawLocalMap(ctx, w, h, game) {
  const p = game.player;
  const world = game.worldManager;
  const { x: cx, z: cz } = p.position;
  const radius = 130 + p.worldScale * 18;
  const s = w / (radius * 2);
  const half = h / s / 2;
  const X = (x) => w / 2 + (x - cx) * s;
  const Z = (z) => h / 2 + (z - cz) * s;
  const inView = (x, z, pad = 0) => Math.abs(x - cx) < radius + pad && Math.abs(z - cz) < half + pad;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#1f3327';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#8b93a1';
  ctx.lineCap = 'round';
  for (const r of world.traffic?.net.roads || []) {
    ctx.lineWidth = Math.max(3, (r.width || 9) * s);
    ctx.beginPath();
    if (r.axis === 'x') {
      ctx.moveTo(X(r.a0), Z(r.c));
      ctx.lineTo(X(r.a1), Z(r.c));
    } else {
      ctx.moveTo(X(r.c), Z(r.a0));
      ctx.lineTo(X(r.c), Z(r.a1));
    }
    ctx.stroke();
  }

  const labels = [];
  for (const b of world.destructibleBuildings) {
    if ((b.category || 'building') !== 'building' || !inView(b.x, b.z, 40) || (b.v9Fortress && !b.mesh.visible)) continue;
    ctx.fillStyle = b.state === 'collapsed' ? '#4b3b33' : b.isLandmark ? '#fbbf24' : '#cbd5e1';
    ctx.fillRect(X(b.minX), Z(b.minZ), Math.max(3, b.width * s), Math.max(3, b.depth * s));
    if (b.state !== 'collapsed' && (b.isLandmark || /コンビニ|駅|放送/.test(b.name))) labels.push(b);
  }

  const dot = (x, z, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(X(x), Z(z), r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const e of game.preyManager.entities) {
    if (!e.alive || e.isUnderground || !inView(e.position.x, e.position.z)) continue;
    const human = e.subType === 'human';
    const edible = game.preyManager.canPlayerEat(p, e);
    dot(e.position.x, e.position.z, human ? 5 : 3.5, human ? '#ffffff' : e.isAggressivePredator ? '#ff5566' : edible ? '#4ade80' : '#94a3b8');
  }
  for (const u of game.v9?.crisis.units || []) if (!u.dead) dot(u.mesh.position.x, u.mesh.position.z, 8, '#f97316');

  ctx.font = '700 20px -apple-system, "Noto Sans JP", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#0b1220';
  ctx.fillStyle = '#fff';
  for (const b of labels.sort((a, c) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(c.x - cx, c.z - cz)).slice(0, 4)) {
    const name = b.name.split(' ')[0].slice(0, 10);
    ctx.strokeText(name, X(b.x), Z(b.minZ) - 6);
    ctx.fillText(name, X(b.x), Z(b.minZ) - 6);
  }

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-(p.mesh.rotation.y || 0) + Math.PI);
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#0b1220';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(12, 12);
  ctx.lineTo(0, 5);
  ctx.lineTo(-12, 12);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('北 ▲', 10, 26);
  ctx.fillRect(10, h - 16, 50 * s, 4);
  ctx.fillText('50m', 16 + 50 * s, h - 9);
}
