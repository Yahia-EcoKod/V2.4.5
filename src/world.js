import * as THREE from 'three';
import { TILE_LEN, TILE_COUNT, ROAD_HALF, FENCE_X, GRASS_COLOR, ROAD_COLOR, SCENERY_DENSITY } from './config.js';
import { grayable } from './mood.js';
import { place, scatter } from './nature.js';

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const lambert = (c) => grayable(new THREE.MeshLambertMaterial({ color: c, flatShading: true }));

const matRoad = lambert(ROAD_COLOR);
const matCurb = lambert(0xfcf0db);
const matGrass = lambert(GRASS_COLOR);
const matGrassDark = lambert(new THREE.Color(GRASS_COLOR).multiplyScalar(0.92));   // чередуется с светлой: так видно скорость
const matDash = lambert(0xfcf0db);
const matWood = lambert(0xb5835a);
const hillGeo = new THREE.SphereGeometry(1, 14, 8);
const matHill = lambert(0x86cf78);

// Много одинаковых предметов рисуются «одним махом» — так телефону легче
function instanced(geometry, material, items) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const d = new THREE.Object3D();
  items.forEach((it, i) => {
    d.position.set(it.x, it.y, it.z);
    d.scale.set(it.sx, it.sy, it.sz);
    d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix);
  });
  mesh.frustumCulled = false;
  return mesh;
}

// Что растёт по бокам одного куска дороги: деревья, кусты, камни, цветы. Каждый кусок получается разным.
// Ближний ряд (до 6 от дороги) свободен от больших предметов: там вырастают деревья за верные ответы.
function sceneryPlaces() {
  const places = [];
  const count = (n) => Math.floor(n * SCENERY_DENSITY + Math.random());
  const zIn = (i, n) => -1 - (i + Math.random()) * (TILE_LEN - 2) / n;   // z внутри своей «клетки», чтобы предметы не слипались
  for (const side of [-1, 1]) {
    const row = (kind, n, xMin, xMax, sMin, sMax) => {
      const k = count(n);
      for (let i = 0; i < k; i++) {
        places.push(place(kind, side * (xMin + Math.random() * (xMax - xMin)), zIn(i, k), sMin + Math.random() * (sMax - sMin)));
      }
    };
    row('tree', 3, 8, 17, 0.8, 1.3);
    row('bush', 3, 6.5, 12, 0.8, 1.3);
    row('rock', 1, 4, 10, 0.5, 1);
    row('grass', 3, 3.4, 6, 0.8, 1.4);
    row('flower', 1, 3.6, 6, 0.8, 1.2);
  }
  return places;
}

// Мягкие холмы далеко впереди по бокам: закрывают край земли на горизонте
function buildHills() {
  const g = new THREE.Group();
  const hills = [[-30, -78, 16, 6], [34, -82, 20, 8], [-52, -86, 22, 9], [55, -80, 16, 6], [-40, -70, 9, 3.5], [44, -72, 10, 4]];
  for (const [x, z, w, h] of hills) {
    const hill = new THREE.Mesh(hillGeo, matHill);
    hill.scale.set(w, h, w * 0.6);
    hill.position.set(x, -h * 0.25, z);
    g.add(hill);
  }
  return g;
}

function buildTile(models) {
  const g = new THREE.Group(); // кусок занимает z от -TILE_LEN до 0
  const road = new THREE.Mesh(boxGeo, matRoad);
  road.scale.set(ROAD_HALF * 2, 0.2, TILE_LEN);
  road.position.set(0, -0.1, -TILE_LEN / 2);
  g.add(road);

  for (const x of [-1, 1]) {   // светлые кромки по краям дороги
    const curb = new THREE.Mesh(boxGeo, matCurb);
    curb.scale.set(0.3, 0.04, TILE_LEN);
    curb.position.set(x * (ROAD_HALF - 0.15), 0.01, -TILE_LEN / 2);
    g.add(curb);
  }

  for (let k = 0; k < 2; k++) {   // трава двумя полосами: светлая и чуть темнее
    const grass = new THREE.Mesh(boxGeo, k ? matGrassDark : matGrass);
    grass.scale.set(70, 0.2, TILE_LEN / 2);
    grass.position.set(0, -0.14, -TILE_LEN / 4 - k * TILE_LEN / 2);
    g.add(grass);
  }

  const dashes = [], posts = [], rails = [];
  for (let k = 0; k < 6; k++) {
    const z = -2 - 4 * k;
    for (const x of [-0.85, 0.85]) dashes.push({ x, y: 0.01, z, sx: 0.12, sy: 0.02, sz: 2 });
    for (const x of [-FENCE_X, FENCE_X]) posts.push({ x, y: 0.45, z, sx: 0.25, sy: 0.9, sz: 0.25 });
  }
  for (const x of [-FENCE_X, FENCE_X]) {
    for (const y of [0.65, 0.3]) rails.push({ x, y, z: -TILE_LEN / 2, sx: 0.1, sy: 0.12, sz: TILE_LEN });
  }
  g.add(instanced(boxGeo, matDash, dashes));
  g.add(instanced(boxGeo, matWood, posts));
  g.add(instanced(boxGeo, matWood, rails));
  g.add(scatter(models, sceneryPlaces()));
  return g;
}

export function createWorld(scene, models) {
  const group = new THREE.Group();
  const tiles = [];
  for (let i = 0; i < TILE_COUNT; i++) {
    const t = buildTile(models);
    group.add(t);
    tiles.push(t);
  }
  group.add(buildHills());
  group.visible = false;
  scene.add(group);

  function reset() {
    tiles.forEach((t, i) => { t.position.z = -i * TILE_LEN + TILE_LEN; });
  }
  reset();

  return {
    show() { reset(); group.visible = true; },
    hide() { group.visible = false; },
    update(dt, speed) {
      const wrap = TILE_COUNT * TILE_LEN;
      for (const t of tiles) {
        t.position.z += speed * dt;
        if (t.position.z - TILE_LEN > 14) t.position.z -= wrap;
      }
    },
  };
}
