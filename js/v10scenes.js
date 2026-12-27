// V10: 人生の振り返りに出す、ポリゴン調の一枚絵。章の種類ごとに描く。
const SKY = { child: ['#f6c27a', '#f9e3b4'], school: ['#8ec5e8', '#dff1fb'], work: ['#7fa7c9', '#d6e2ea'], friend: ['#e59a7b', '#f6d3a8'], recent: ['#6c7aa6', '#c9b7c9'], last: ['#2b2440', '#a4472f'], end: ['#0b0d18', '#232842'] };
const SHIRT = ['#2563eb', '#b91c1c', '#047857', '#7c3aed', '#c2410c', '#475569'];

function poly(c, color, pts) {
  c.fillStyle = color;
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
}

function person(c, x, y, s, shirt, hair = '#2b211c') {
  poly(c, '#263043', [[x - 9 * s, y], [x - 2 * s, y], [x - 1 * s, y - 24 * s], [x - 9 * s, y - 24 * s]]);
  poly(c, '#1d2536', [[x + 2 * s, y], [x + 9 * s, y], [x + 9 * s, y - 24 * s], [x + 1 * s, y - 24 * s]]);
  poly(c, shirt, [[x - 12 * s, y - 24 * s], [x + 12 * s, y - 24 * s], [x + 10 * s, y - 49 * s], [x - 10 * s, y - 49 * s]]);
  poly(c, '#e8b48c', [[x - 8 * s, y - 50 * s], [x + 8 * s, y - 50 * s], [x + 9 * s, y - 64 * s], [x, y - 69 * s], [x - 9 * s, y - 64 * s]]);
  poly(c, hair, [[x - 10 * s, y - 62 * s], [x, y - 72 * s], [x + 10 * s, y - 62 * s], [x + 6 * s, y - 62 * s], [x - 6 * s, y - 60 * s]]);
}

const house = (c, x, y, w, h, wall, roof) => {
  poly(c, wall, [[x, y], [x + w, y], [x + w, y - h], [x, y - h]]);
  poly(c, roof, [[x - 8, y - h], [x + w / 2, y - h - 26], [x + w + 8, y - h]]);
  c.fillStyle = '#ffe7a8';
  c.fillRect(x + w * 0.2, y - h * 0.7, w * 0.2, h * 0.3);
  c.fillRect(x + w * 0.6, y - h * 0.7, w * 0.2, h * 0.3);
};

export function drawScene(c, scene, { seed = 1, elder = false, creature = null } = {}) {
  const [top, bottom] = SKY[scene] || SKY.recent;
  const g = c.createLinearGradient(0, 0, 0, 200);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  c.fillStyle = g;
  c.fillRect(0, 0, 320, 200);
  poly(c, 'rgba(40,60,70,.45)', [[0, 140], [70, 78], [130, 132], [200, 66], [320, 140], [320, 200], [0, 200]]);
  poly(c, scene === 'last' || scene === 'end' ? '#1c2028' : '#6f8f4e', [[0, 150], [320, 142], [320, 200], [0, 200]]);
  const shirt = SHIRT[seed % SHIRT.length];
  const hair = elder ? '#cfd2d8' : '#2b211c';
  const insect = (x, y, s) => {
    for (const side of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        c.strokeStyle = '#111418';
        c.lineWidth = 4 * s;
        c.beginPath();
        c.moveTo(x, y + i * 6 * s);
        c.lineTo(x + side * 26 * s, y + i * 14 * s - 8 * s);
        c.lineTo(x + side * 38 * s, y + i * 20 * s + 8 * s);
        c.stroke();
      }
    }
    poly(c, '#14181d', [[x - 17 * s, y - 14 * s], [x + 17 * s, y - 14 * s], [x + 20 * s, y + 8 * s], [x, y + 26 * s], [x - 20 * s, y + 8 * s]]);
    poly(c, '#242b33', [[x - 12 * s, y - 14 * s], [x + 12 * s, y - 14 * s], [x, y - 32 * s]]);
    c.fillStyle = '#ef4444';
    c.fillRect(x - 10 * s, y - 20 * s, 4 * s, 4 * s);
    c.fillRect(x + 6 * s, y - 20 * s, 4 * s, 4 * s);
  };
  if (creature) {
    // 特殊個体は人ではなく、その生き物の影で描く
    const s = { child: 0.6, work: 1, friend: 1.3, recent: 1.1, last: 0.9, end: 1 }[scene] || 1;
    insect(160, 138, s);
    if (scene === 'last') insect(262, 80, 1.6);
    return;
  }
  if (scene === 'child') {
    house(c, 30, 168, 80, 50, '#e8d7b5', '#9a4b36');
    person(c, 188, 182, 0.75, shirt);
    c.strokeStyle = '#5b4327';
    c.lineWidth = 3;
    c.beginPath(); c.moveTo(196, 152); c.lineTo(236, 108); c.stroke();
    c.strokeStyle = '#fff';
    c.beginPath(); c.arc(244, 100, 13, 0, 7); c.stroke();
  } else if (scene === 'school') {
    house(c, 40, 165, 150, 70, '#dfe6ee', '#475569');
    person(c, 232, 184, 0.8, shirt);
  } else if (scene === 'work') {
    house(c, 26, 168, 110, 62, '#c9b59a', '#3f4752');
    poly(c, '#7c5a3a', [[150, 158], [290, 158], [290, 170], [150, 170]]);
    person(c, 214, 184, 1.25, shirt, hair);
  } else if (scene === 'friend') {
    poly(c, '#ffe2a6', [[240, 40], [262, 52], [258, 76], [232, 80], [222, 58]]);
    person(c, 128, 186, 1.2, shirt, hair);
    person(c, 190, 186, 1.15, SHIRT[(seed + 2) % SHIRT.length]);
  } else if (scene === 'recent') {
    house(c, 210, 166, 78, 54, '#b9aec6', '#55406a');
    person(c, 130, 186, 1.3, shirt, hair);
  } else if (scene === 'last') {
    insect(232, 92, 1.7);
    person(c, 92, 188, 1.1, shirt, hair);
  } else {
    for (let i = 0; i < 46; i++) {
      c.fillStyle = `rgba(255,240,200,${0.2 + ((i * 37 + seed) % 7) / 10})`;
      c.fillRect((i * 73 + seed * 11) % 320, (i * 41) % 120, 2, 2);
    }
    // 誰もいない場所に、花と靴
    poly(c, '#3b2a22', [[130, 176], [156, 176], [160, 182], [130, 183]]);
    poly(c, '#3b2a22', [[164, 178], [188, 177], [192, 184], [164, 185]]);
    for (const [x, color] of [[208, '#f8fafc'], [220, '#fca5a5'], [230, '#fde68a']]) {
      c.strokeStyle = '#3f6b3a';
      c.lineWidth = 2;
      c.beginPath(); c.moveTo(x, 184); c.lineTo(x + 3, 160); c.stroke();
      poly(c, color, [[x - 3, 158], [x + 3, 152], [x + 9, 158], [x + 3, 164]]);
    }
  }
}
