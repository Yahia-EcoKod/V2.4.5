// Ворота с заданием: рама и три окна на дорожках. В окне картинка или слово.
// Если вариантов два, третья дорожка закрыта полосатым барьером.
import * as THREE from 'three';
import { LANES, REMOVE_Z, GATE_WIN_W, GATE_WIN_H } from './config.js';
import { getImage } from './images.js';
import { grayable } from './mood.js';

const PX = 200;                                   // пикселей текстуры на единицу мира
const W = Math.round(GATE_WIN_W * PX);
const H = Math.round(GATE_WIN_H * PX);
const WIN_Y = GATE_WIN_H / 2 + 0.1;
const POST_X = LANES[2] + GATE_WIN_W / 2 + 0.22;  // стойки по краям

const planeGeo = new THREE.PlaneGeometry(GATE_WIN_W, GATE_WIN_H);
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const lambert = (c) => grayable(new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
const trunkMat = lambert(0x8a6240);
const plankMat = lambert(0xb5835a);
const leafMat = lambert(0x4fb04f);
const trunkGeo = new THREE.CylinderGeometry(0.13, 0.17, 1, 7);
const leafGeo = new THREE.IcosahedronGeometry(1, 0);
const BEAM_Y = 2.45;

// ---------- Рисуем содержимое окон на холсте ----------
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// Цвета окна. Зелёный и красный бывают ТОЛЬКО после ответа, поэтому обычная рамка белая.
const LOOK = {
  normal: { fill: '#fffaf0', frame: '#ffffff', text: '#25483a' },
  good:   { fill: '#bfe9a8', frame: '#3fa040', text: '#1f4a24' },
  bad:    { fill: '#f6b3aa', frame: '#e0675b', text: '#5a1d16' },
};

function newCanvas(fill, frame) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = frame; roundRect(g, 0, 0, W, H, 28); g.fill();      // рамка окна
  g.fillStyle = fill; roundRect(g, 10, 10, W - 20, H - 20, 20); g.fill();
  return [c, g];
}

// Значок в углу окна: галочка или крестик (чтобы было понятно и тем, кто плохо различает красный и зелёный)
function drawMark(g, mode) {
  const cx = W - 52, cy = 52;
  g.fillStyle = mode === 'good' ? '#2e9e44' : '#d32f2f';
  g.beginPath(); g.arc(cx, cy, 36, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 10; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath();
  if (mode === 'good') {
    g.moveTo(cx - 16, cy + 1); g.lineTo(cx - 4, cy + 13); g.lineTo(cx + 17, cy - 12);
  } else {
    g.moveTo(cx - 14, cy - 14); g.lineTo(cx + 14, cy + 14);
    g.moveTo(cx + 14, cy - 14); g.lineTo(cx - 14, cy + 14);
  }
  g.stroke();
}

// Делим слова на строки; null, если какое-то слово не помещается по ширине
function wrap(g, text, maxW) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (g.measureText(word).width > maxW) return null;
    const test = line ? line + ' ' + word : word;
    if (g.measureText(test).width <= maxW) line = test;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}

// Подбираем самый крупный шрифт, при котором слово помещается в окно
function drawText(g, text, color) {
  const boxW = W - 40, boxH = H - 40;
  let size = 72, lines = null;
  for (; size >= 14; size -= 2) {   // шрифт уменьшается маленькими шагами, пока каждое слово не поместится целиком
    g.font = `900 ${size}px Nunito, system-ui, "Segoe UI", Arial, sans-serif`;
    lines = wrap(g, text, boxW);
    if (lines && lines.length * size * 1.12 <= boxH) break;
    lines = null;
  }
  if (!lines) { size = 14; g.font = `900 14px Nunito, system-ui, Arial, sans-serif`; lines = [text]; }
  g.fillStyle = color;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const lh = size * 1.12;
  const top = H / 2 - (lines.length * lh) / 2 + lh / 2;
  lines.forEach((l, i) => g.fillText(l, W / 2, top + i * lh));
}

function drawOption(opt, mode = 'normal') {
  const look = LOOK[mode];
  const [c, g] = newCanvas(look.fill, look.frame);
  if (opt.type === 'image') {
    const img = getImage(opt.value);
    if (img) {
      const k = Math.min((W - 40) / img.width, (H - 40) / img.height);
      const w = img.width * k, h = img.height * k;
      g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    } else drawText(g, '?', look.text);
  } else {
    drawText(g, opt.value, look.text);
  }
  if (mode !== 'normal') drawMark(g, mode);
  return c;
}

function drawBarrier(mode = 'normal') {
  const look = LOOK[mode === 'normal' ? 'normal' : 'bad'];
  const [c, g] = newCanvas('#f7f3e8', look.frame);
  g.save();
  roundRect(g, 10, 10, W - 20, H - 20, 20); g.clip();
  g.fillStyle = '#e0574f';
  for (let x = -H; x < W + H; x += 70) {
    g.beginPath();
    g.moveTo(x, H); g.lineTo(x + 35, H); g.lineTo(x + 35 + H, 0); g.lineTo(x + H, 0);
    g.closePath(); g.fill();
  }
  g.restore();
  if (mode !== 'normal') drawMark(g, 'bad');   // выбрали закрытую дорожку: это ошибка
  return c;
}

function makeMat(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: tex });
}

// ---------- Ворота в мире ----------
export function createGates(scene) {
  const root = new THREE.Group();
  scene.add(root);
  let gates = [];

  function build(q) {
    const group = new THREE.Group();
    const mats = [];
    const add = (geo, mat, sx, sy, sz, x, y, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.scale.set(sx, sy, sz); m.position.set(x, y, z);
      group.add(m);
    };
    for (const x of [-POST_X, POST_X]) {   // стойки-стволы с кронами сверху и кустиками внизу
      add(trunkGeo, trunkMat, 1, 2.7, 1, x, 1.35);
      add(leafGeo, leafMat, 0.5, 0.4, 0.5, x, 2.8);
      add(leafGeo, leafMat, 0.36, 0.3, 0.36, x - 0.3, 0.22);
      add(leafGeo, leafMat, 0.3, 0.26, 0.3, x + 0.32, 0.18, 0.1);
    }
    const beamW = POST_X * 2 + 0.5;
    add(boxGeo, plankMat, beamW, 0.34, 0.28, 0, BEAM_Y);
    for (let k = 0; k < 7; k++) {          // зелёная листва вдоль верхней балки
      add(leafGeo, leafMat, 0.26, 0.2, 0.26, (k / 6 - 0.5) * (beamW - 0.4), BEAM_Y + 0.22, 0.04);
    }
    for (const x of LANES) add(boxGeo, plankMat, GATE_WIN_W + 0.2, GATE_WIN_H + 0.2, 0.08, x, WIN_Y, -0.03);   // деревянная рама окна
    for (let i = 0; i < 3; i++) {
      const mat = makeMat(q.slots[i] ? drawOption(q.slots[i]) : drawBarrier());
      mats.push(mat);
      const win = new THREE.Mesh(planeGeo, mat);
      win.position.set(LANES[i], WIN_Y, 0.02);
      group.add(win);
    }
    return { group, mats };
  }

  function release(g) {
    root.remove(g.group);
    g.mats.forEach((m) => { m.map.dispose(); m.dispose(); });
  }

  return {
    spawn(q, z) {
      const { group, mats } = build(q);
      group.position.set(0, 0, z);
      root.add(group);
      gates.push({ q, group, mats, z, done: false });
    },
    // Ближайшие ворота, через которые герой ещё не пробежал (null, если их нет)
    next() { return gates.find((g) => !g.done) || null; },
    // Показать результат: правильное окно зеленеет, выбранное неверное краснеет
    reveal(q, chosenLane) {
      const gate = gates.find((x) => x.q === q);
      if (!gate) return;
      for (let i = 0; i < 3; i++) {
        const mode = i === q.correctLane ? 'good' : (i === chosenLane ? 'bad' : null);
        if (!mode) continue;
        const tex = gate.mats[i].map;
        tex.image = q.slots[i] ? drawOption(q.slots[i], mode) : drawBarrier(mode);
        tex.needsUpdate = true;
      }
    },
    clear() { gates.forEach(release); gates = []; },
    // cb.onGate(q, lane) вызывается в момент, когда герой пробегает ворота; lane: 0, 1 или 2
    update(dt, speed, heroX, cb) {
      const move = speed * dt;
      for (let i = gates.length - 1; i >= 0; i--) {
        const g = gates[i];
        g.z += move;
        g.group.position.z = g.z;
        if (!g.done && g.z >= 0) {
          g.done = true;
          let lane = 0;
          for (let k = 1; k < 3; k++) {
            if (Math.abs(LANES[k] - heroX) < Math.abs(LANES[lane] - heroX)) lane = k;
          }
          cb.onGate(g.q, lane);
        }
        if (g.z > REMOVE_Z) { release(g); gates.splice(i, 1); }
      }
    },
  };
}
