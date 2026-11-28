// Препятствия и семена. Они появляются вдали и «едут» навстречу герою вместе с дорогой.
// Правило: в одном ряду всегда остаётся хотя бы одна свободная дорожка.
import * as THREE from 'three';
import { LANES, SPAWN_Z, REMOVE_Z, ROW_GAP, HIT_DX } from './config.js';
import { grayable } from './mood.js';

const lambert = (c, extra = {}) => grayable(new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...extra }));
const box = new THREE.BoxGeometry(1, 1, 1);

// Полосатая доска для ограждения: наклонные полосы кремового и тёплого красного цвета
function stripedBoard() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#fcf0db';
  g.fillRect(0, 0, 128, 32);
  g.fillStyle = '#e0675b';
  for (let x = -32; x < 128; x += 32) {
    g.beginPath();
    g.moveTo(x, 32); g.lineTo(x + 16, 32); g.lineTo(x + 48, 0); g.lineTo(x + 32, 0);
    g.closePath(); g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const M = {
  board: lambert(0xffffff, { map: stripedBoard() }), wood: lambert(0xb5835a), cap: lambert(0xfcf0db),
  rim: lambert(0xd9b27a), pit: lambert(0x6b4a2f), pitDeep: lambert(0x2f2016), pebble: lambert(0xb09a7a),
  nut: lambert(0xe8a94a, { emissive: 0x5a3a08 }), acornCap: lambert(0x7b4a24), stem: lambert(0x5d3a1a),
};
const postGeo = new THREE.CylinderGeometry(0.09, 0.11, 1, 6);
const discGeo = new THREE.CylinderGeometry(1, 1, 1, 20);   // овал для дыры: размеры задаются масштабом
const pebbleGeo = new THREE.IcosahedronGeometry(0.1, 0);
const nutGeo = new THREE.SphereGeometry(0.2, 7, 5);
const capGeo = new THREE.SphereGeometry(0.235, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2);   // половинка шара: «шапочка» желудя
const tipGeo = new THREE.ConeGeometry(0.05, 0.1, 5);
const stemGeo = new THREE.CylinderGeometry(0.03, 0.04, 0.12, 5);

// Мягкое золотое свечение за желудем (одно на все желуди)
const haloMat = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 214, 90, 0.75)');
  grad.addColorStop(1, 'rgba(255, 214, 90, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false });
})();

function part(geo, mat, sx, sy, sz, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z);
  return m;
}

function makeFence() {            // дорожное ограждение: две опоры и две полосатые доски
  const g = new THREE.Group();
  for (const x of [-0.72, 0.72]) {
    g.add(part(postGeo, M.wood, 1, 1.05, 1, x, 0.52, 0));
    g.add(part(box, M.cap, 0.26, 0.08, 0.26, x, 1.07, 0));
  }
  g.add(part(box, M.board, 1.8, 0.28, 0.1, 0, 0.82, 0));
  g.add(part(box, M.board, 1.8, 0.28, 0.1, 0, 0.46, 0));
  return g;
}
function makeHole() {             // дыра в дороге: овал с песчаным краем, внутри темнее и глубже
  const g = new THREE.Group();
  g.add(part(discGeo, M.rim, 0.95, 0.08, 1.45, 0, 0.04, 0));
  g.add(part(discGeo, M.pit, 0.75, 0.08, 1.2, 0, 0.06, 0));
  g.add(part(discGeo, M.pitDeep, 0.55, 0.08, 0.92, 0, 0.08, 0));
  for (let i = 0; i < 6; i++) {   // камешки по краю
    const a = (i / 6) * Math.PI * 2 + 0.4;
    g.add(part(pebbleGeo, M.pebble, 1, 0.7, 1, Math.cos(a) * 0.98, 0.1, Math.sin(a) * 1.5));
  }
  return g;
}
function makeSeed() {             // семя выглядит как желудь: золотистый орех, тёмная шапочка, хвостик
  const g = new THREE.Group();
  g.add(part(nutGeo, M.nut, 1, 1.25, 1, 0, -0.06, 0));
  g.add(part(tipGeo, M.nut, 1, 1, 1, 0, -0.33, 0).rotateX(Math.PI));
  g.add(part(capGeo, M.acornCap, 1, 0.85, 1, 0, 0.06, 0));
  g.add(part(stemGeo, M.stem, 1, 1, 1, 0, 0.31, 0));
  const halo = new THREE.Sprite(haloMat);
  halo.scale.set(1.3, 1.3, 1);
  g.add(halo);
  g.scale.setScalar(1.25);
  return g;
}

// half — «половина глубины»: насколько близко по z к герою предмет считается задетым
const TYPES = {
  fence: { make: makeFence, half: 0.35 },
  hole:  { make: makeHole,  half: 0.9 },
  seed:  { make: makeSeed,  half: 0.6 },
};

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function createTrack(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const pool = { fence: [], hole: [], seed: [] };
  let items = [];
  let travel = 0, time = 0, lastFree = null, skipRows = 0;

  function add(type, lane, z) {
    const mesh = pool[type].pop() || TYPES[type].make();
    mesh.visible = true;
    mesh.position.set(LANES[lane], type === 'seed' ? 0.7 : 0, z);
    root.add(mesh);
    items.push({ type, mesh, lane, x: LANES[lane], z, done: false });
  }
  function release(it) {
    root.remove(it.mesh);
    pool[it.type].push(it.mesh);
  }
  function seedLine(lane, z, count) {
    for (let i = 0; i < count; i++) add('seed', lane, z - i * 1.6);
  }

  function spawnRow(z, safeOnly) {
    if (safeOnly || Math.random() < 0.45) {       // ряд только с семенами
      seedLine(pick([0, 1, 2]), z, 6);
      lastFree = null;
      return;
    }
    const blocks = Math.random() < 0.3 ? 2 : 1;
    let free;
    if (blocks === 2) {
      // Свободная дорожка должна быть недалеко от прошлой свободной, чтобы успеть перебежать
      const ok = [0, 1, 2].filter((f) => !lastFree || lastFree.every((p) => Math.abs(f - p) <= 1));
      free = [pick(ok)];
    } else {
      const blocked = pick([0, 1, 2]);
      free = [0, 1, 2].filter((l) => l !== blocked);
    }
    for (const lane of [0, 1, 2]) {
      if (!free.includes(lane)) add(pick(['fence', 'hole']), lane, z);
    }
    if (Math.random() < 0.6) seedLine(pick(free), z, 4);
    lastFree = free;
  }

  function clear() {
    items.forEach(release);
    items = [];
  }

  return {
    reset() {
      clear();
      travel = 0; lastFree = null; skipRows = 0;
      spawnRow(-35, true);   // первый ряд безопасный: только семена
    },
    clear,
    // cb.onSeed() — семя собрано; cb.onHit(type) — задели ограждение или упали в дыру
    // cb.wantGate() — «пора ставить ворота?»; cb.spawnGate(z) — поставить их; cb.onRow() — обычный ряд добавлен
    update(dt, speed, heroX, cb) {
      time += dt;
      const move = speed * dt;
      travel += move;
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.z += move;
        it.mesh.position.z = it.z;
        if (it.type === 'seed') {
          it.mesh.position.y = 0.7 + Math.sin(time * 4 + it.z) * 0.08;
          it.mesh.rotation.y = time * 3;   // желудь крутится
        }
        if (!it.done && Math.abs(it.z) < TYPES[it.type].half && Math.abs(it.x - heroX) < HIT_DX) {
          it.done = true;
          if (it.type === 'seed') cb.onSeed(); else cb.onHit(it.type);
        }
        if (it.z > REMOVE_Z || (it.type === 'seed' && it.done)) {
          release(it);
          items.splice(i, 1);
        }
      }
      while (travel >= ROW_GAP) {
        const z = SPAWN_Z + (travel - ROW_GAP);
        if (skipRows > 0) {
          skipRows--;                                  // пустой ряд после ворот: время выдохнуть
        } else if (cb.wantGate && cb.wantGate()) {
          cb.spawnGate(z);                             // вместо препятствий — ворота с заданием
          skipRows = 1; lastFree = null;
        } else {
          spawnRow(z, false);
          if (cb.onRow) cb.onRow();
        }
        travel -= ROW_GAP;
      }
    },
  };
}
