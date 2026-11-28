// Сцена для меню: лесная поляна, как на эталонной картинке. Она общая для главного меню, выбора раздела и экрана конца.
// Планы: впереди широкие листья, цветы и каменные плиты; в середине земляная площадка с героем, камни и кусты;
// по краям кадра большие деревья; сзади тропа из плит уходит к забору, холмам с соснами и облакам.
// Герой стоит в точке (0, 0), камера смотрит от него в сторону -z (см. cameraRig.js). Предметы собираются в один объект на материал.
import * as THREE from 'three';
import { GRASS_COLOR } from './config.js';
import { place, scatter } from './nature.js';

const lambert = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
// Плоские пятна на земле лежат почти вплотную: polygonOffset не даёт им «мерцать» друг через друга
const patchMaterial = (c) => new THREE.MeshLambertMaterial({ color: c, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

// Предмет: [вид, номер модели в списке вида, x, z, размер (1 = как задано для вида в nature.js), поворот в радианах]
// Деревья стоят группами по 2-3 (крупное ближе, мельче дальше), между группами просветы. За головой героя (|x| < 2,4 дальше z = -10) деревьев нет.
const SCENE = [
  // деревья слева: ближняя группа, потом дальняя группа сосен
  ['bigTree', 0, -2.9, -4.2, 0.5, 0.6], ['midTree', 0, -4.6, -6.6, 0.55, 1], ['midTree', 1, -3.6, -9.0, 0.5, 2.2],
  ['pine', 0, -4.0, -15.6, 0.6, 0], ['pine', 1, -4.6, -16.0, 0.5, 1], ['pine', 0, -3.6, -16.4, 0.42, 2],
  // деревья справа
  ['bigTree', 2, 3.0, -5.2, 0.52, 2.0], ['midTree', 3, 4.6, -7.2, 0.55, 0.5], ['midTree', 2, 3.8, -9.6, 0.5, 4],
  ['pine', 1, 3.9, -15.4, 0.6, 3], ['pine', 0, 4.6, -16.1, 0.5, 4], ['pine', 1, 3.4, -16.8, 0.42, 5],
  // справа за забором небольшая группа низкополигональных деревьев разного размера (слева новых деревьев нет)
  ['midTree', 2, 3.0, -13.8, 0.5, 3.1], ['midTree', 0, 2.5, -15.0, 0.38, 1.2], ['midTree', 1, 3.4, -15.4, 0.3, 2.4],
  // камни и кусты. Два куста стоят перед забором и закрывают его снизу, но не «протыкают»
  ['boulder', 1, -2.3, -2.2, 1.2, 2.1], ['boulder', 0, 2.35, -2.4, 1.1, 0.8],
  ['hedge', 1, -1.7, -1.6, 1.0, 0], ['hedge', 0, -2.1, -5.5, 1.1, 2], ['hedge', 4, 3.0, -9.8, 0.9, 0.5], ['hedge', 2, -3.0, -9.8, 0.9, 3],
  // слева: фиолетовые листья, жёлтые цветы, грибы, высокий лист чуть дальше и у края кадра
  ['bigLeaf', 1, -1.0, 0.5, 0.8, 1.4], ['bigLeaf', 0, -2.1, -3.4, 0.8, 1],
  ['wild', 1, -0.95, 1.1, 1.1, 0.5], ['wild', 3, -1.25, -0.3, 0.9, 3.5],
  ['plant', 0, -0.7, 1.7, 0.9, 2.2], ['mushroom', 0, -0.8, -1.4, 1.0, 0.4],
  // справа: одна группа оранжевых цветов и папоротник у нижнего края. Над правой стрелкой (около x = 1,6...2,4, z = -2...-4) только низкое
  ['wild', 0, 1.0, 1.0, 1.25, 1.5],
  // папоротники у краёв кадра
  ['fern', 0, -1.05, 2.5, 1.2, 0.3], ['fern', 0, 1.2, 2.6, 1.0, 2.2], ['fern', 0, 1.15, -0.2, 0.9, 4], ['fern', 0, 1.7, -3.8, 0.9, 2.5],
];

// Пучки короткой травы вдоль краёв тропы (центр тропы чистый): [x, z] пучка. В каждом пучке 6 травинок разной высоты.
const TUFT_CLUMPS = [
  [-1.05, 1.8], [-1.1, 0.1], [-1.2, -1.6], [-1.3, -2.6],
  [1.05, 1.5], [1.1, -0.2], [1.2, -1.6], [1.3, -3.0],
];
// Пучки травы у основания забора (дальше от камеры, поэтому крупнее): [x]
const FENCE_TUFTS = [-5, -3.9, -2.8, -1.7, 1.7, 2.8, 3.9, 5];
const TUFT_BLADES = [[0, 0, 1.0], [0.09, 0.05, 0.8], [-0.08, 0.06, 0.9], [0.04, -0.09, 0.7], [-0.05, -0.07, 0.85], [0.12, -0.02, 0.65]];

// Плоские камни тропинки: [x, z, радиус]. Две-три плиты впереди, у нижнего края экрана, остальные от площадки изгибом вправо вглубь леса.
const SLABS = [
  [-0.15, 1.9, 0.34], [0.45, 2.4, 0.3], [-0.3, 2.7, 0.27],
  [0.5, -1.7, 0.5], [0.95, -2.6, 0.5], [1.45, -3.7, 0.52], [1.95, -4.9, 0.55], [2.1, -6.2, 0.58], [1.8, -7.6, 0.6],
  [1.2, -9.0, 0.6], [0.6, -10.6, 0.62], [0.3, -12.3, 0.65], [0.5, -14.2, 0.65],
];
// Мелкие камешки по краю земляной площадки: [номер модели, x, z]
const PEBBLES = [[0, -1.9, 0.9], [3, -2.2, 0.2], [1, -1.7, -0.5], [4, 1.9, 0.8], [2, 2.2, 0.1], [5, 1.8, -0.6], [0, -0.9, -0.9], [3, 0.4, 1.0]];
// Кучки мелких камней у тропы (модели Quaternius): [номер модели, x, z, размер]
const STONE_PILES = [[1, 1.3, -2.2, 0.6], [3, 2.7, -5.6, 0.7], [2, 0.7, -5.2, 0.6], [4, 2.9, -8.4, 0.7], [1, -0.2, -8.0, 0.7]];

// Далёкие холмы тремя слоями: [x, z, ширина, высота, цвет, дымка 0...1]. Ближний слой темнее и зеленее, средний светлее,
// дальний голубой, почти растворяется в небе. Так холмы не сливаются с лугом и видно расстояние.
const HILLS = [
  [-9, -25, 16, 3.2, 0x5fae52, 0.0], [7, -26, 18, 3.8, 0x5fae52, 0.0],
  [-19, -38, 26, 5.5, 0x86c98c, 0.3], [0, -41, 30, 4.8, 0x86c98c, 0.3], [21, -37, 26, 5.8, 0x86c98c, 0.3],
  [-30, -54, 40, 9, 0xb7dbe0, 0.6], [8, -58, 46, 8.5, 0xb7dbe0, 0.6], [34, -55, 38, 9.5, 0xb7dbe0, 0.6],
];

// Холм нужной ширины: сфера, поэтому высота склона в точке считается по формуле шара
const hillHeight = ([hx, hz, w, h], x, z) => {   // hx, hz, w, h: первые четыре числа записи холма
  const nx = (x - hx) / w, nz = (z - hz) / (w * 0.5);
  return -h * 0.3 + h * Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz));
};

// На холме: [номер холма, x, z, вид, номер модели, размер, поворот]. Высоту подбирает код, чтобы предметы стояли на склоне. Сосны группами по три.
const ON_HILLS = [
  [1, 6.4, -25.5, 'pine', 0, 0.6, 0], [1, 7.4, -26.0, 'pine', 1, 0.5, 1], [1, 8.2, -25.4, 'pine', 0, 0.42, 2], [1, 10.5, -25.0, 'boulder', 0, 1.3, 2],
  [0, -9.4, -24.6, 'pine', 1, 0.6, 3], [0, -8.4, -25.1, 'pine', 0, 0.5, 4], [0, -7.5, -24.5, 'pine', 1, 0.42, 5], [0, -11.2, -24.0, 'boulder', 0, 1.4, 0.7],
];

const hillGeo = new THREE.SphereGeometry(1, 28, 14);   // много граней и гладкая заливка: мягкие округлые холмы

const HAZE = new THREE.Color(0xcfeaf7);   // цвет дымки у горизонта
function addHills(group) {
  for (const [x, z, w, h, color, haze] of HILLS) {
    const hill = new THREE.Mesh(hillGeo, new THREE.MeshLambertMaterial({ color: new THREE.Color(color).lerp(HAZE, haze) }));
    hill.scale.set(w, h, w * 0.5);
    hill.position.set(x, -h * 0.3, z);
    group.add(hill);
  }
}

// Земля: трава разных оттенков пятнами и земляная площадка под героем, от которой начинается тропа
function addGround(group) {
  const ground = new THREE.Mesh(new THREE.BoxGeometry(260, 0.2, 260), lambert(GRASS_COLOR));
  ground.position.y = -0.11;
  group.add(ground);

  const disc = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);
  const patch = (color, x, z, sx, sz, y) => {
    const m = new THREE.Mesh(disc, patchMaterial(color));
    m.scale.set(sx, 1, sz);
    m.position.set(x, y, z);
    group.add(m);
  };
  // светлые и тёмные пятна травы
  patch(0xa8de74, -1.5, 3.0, 3.2, 1.6, 0.004); patch(0x82c85f, 1.8, 1.4, 2.6, 1.2, 0.004);
  patch(0xa8de74, 3.2, -4, 3.6, 3.0, 0.004); patch(0x82c85f, -3.4, -5, 3.4, 3.0, 0.004);
  patch(0xa8de74, 0, -11, 6, 3.6, 0.004);
  // земляная площадка: светлый край, потом земля, потом тропа из пятен
  patch(0xc3c97a, 0, 0.1, 3.9, 1.65, 0.006);
  patch(0xd2a96d, 0, 0.1, 3.4, 1.3, 0.008);
  patch(0xdbb77c, 0.1, 0.2, 2.2, 0.85, 0.010);
  const trail = [[0.35, -1.5, 0.95], [0.8, -2.5, 0.9], [1.4, -3.6, 0.9], [1.9, -4.8, 0.9], [2.1, -6.1, 0.9], [1.8, -7.5, 0.9], [1.2, -9, 0.9], [0.6, -10.6, 0.95], [0.3, -12.3, 1.0], [0.5, -14.2, 1.0]];
  for (const [x, z, r] of trail) patch(0xd9b57a, x, z, r, r * 1.5, 0.008);
}

// Плоские камни: семиугольные плитки, у каждой свой размер и поворот
function addSlabs(group) {
  const geo = new THREE.CylinderGeometry(1, 1.08, 0.12, 7);
  const body = lambert(0xc9c2ae);
  SLABS.forEach(([x, z, r], i) => {
    const m = new THREE.Mesh(geo, body);
    m.scale.set(r * (1 + (i % 3) * 0.1), 1, r * (0.85 + (i % 2) * 0.2));
    m.position.set(x, 0.0, z);
    m.rotation.y = i * 1.7;
    group.add(m);
  });
}

// Деревянный забор через всю сцену за героем: столбы и две перекладины, посередине проём, в который уходит тропа.
// Столбы разной высоты и оттенка, чтобы забор не выглядел новым и ровным.
const FENCE_Z = -11.4, FENCE_GAP = 0.75, FENCE_EDGE = 6.3, FENCE_STEP = 0.9;
const POST_HEIGHTS = [0.9, 0.82, 0.95, 0.86, 0.92, 0.8, 0.97];   // повторяются по кругу
const POST_COLORS = [0xb5835a, 0xa6764f, 0xbd8d63, 0x9c6f4b];
function addFence(group) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const xs = [];
  for (let x = FENCE_GAP + 0.15; x <= FENCE_EDGE; x += FENCE_STEP) xs.push(x, -x);
  const posts = new THREE.InstancedMesh(box, lambert(0xffffff), xs.length);
  const m = new THREE.Matrix4(), color = new THREE.Color();
  xs.forEach((x, i) => {
    const h = POST_HEIGHTS[i % POST_HEIGHTS.length];
    posts.setMatrixAt(i, m.compose(new THREE.Vector3(x, h / 2, FENCE_Z), new THREE.Quaternion(), new THREE.Vector3(0.22, h, 0.22)));
    posts.setColorAt(i, color.set(POST_COLORS[i % POST_COLORS.length]));
  });
  group.add(posts);
  const rail = lambert(0xad7d55);
  for (const side of [-1, 1]) {
    for (const y of [0.7, 0.3]) {
      const r = new THREE.Mesh(box, rail);
      r.scale.set(FENCE_EDGE - FENCE_GAP, 0.1, 0.09);
      r.position.set(side * (FENCE_GAP + FENCE_EDGE) / 2, y, FENCE_Z);
      r.rotation.z = side * 0.012;
      group.add(r);
    }
  }
}

// Облака: несколько мятых шаров вместе. Освещены, как всё остальное, поэтому снизу чуть синеватые
function addClouds(group) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8fa6bf, flatShading: true });   // emissive: подсветка изнутри, чтобы облака были белыми
  const puff = new THREE.IcosahedronGeometry(1, 1);
  const cloud = (x, y, z, size) => {
    const c = new THREE.Group();
    for (const [dx, dy, s] of [[0, 0, 1], [1.1, -0.15, 0.8], [-1.1, -0.2, 0.75], [0.5, 0.45, 0.7], [-0.4, 0.35, 0.65]]) {
      const m = new THREE.Mesh(puff, mat);
      m.scale.set(s * 1.3, s * 0.7, s * 0.8);
      m.position.set(dx, dy, 0);
      c.add(m);
    }
    c.scale.setScalar(size);
    c.position.set(x, y, z);
    group.add(c);
  };
  cloud(1.9, 10.4, -46, 2.4); cloud(-6.4, 9.4, -50, 1.6); cloud(-2.4, 8.0, -52, 0.8);   // большое, среднее, маленькое; между ними голубое небо, правее x = 6 нет (там кнопка звука)
}

export function createMenuStage(scene, models) {
  const group = new THREE.Group();
  addGround(group);
  addHills(group);
  addSlabs(group);
  addFence(group);
  addClouds(group);

  const places = [];
  const put = (kind, variant, x, y, z, size, rot) => {
    const p = place(kind, x, z, size, y, variant);
    p.rot = rot;
    places.push(p);
  };
  for (const [kind, variant, x, z, size, rot] of SCENE) put(kind, variant, x, 0, z, size, rot);
  TUFT_CLUMPS.forEach(([cx, cz], c) => TUFT_BLADES.forEach(([dx, dz, size], i) => put('tuft', 0, cx + dx, 0, cz + dz, size, (c + i) * 1.3)));
  FENCE_TUFTS.forEach((cx, c) => TUFT_BLADES.forEach(([dx, dz, size], i) => put('tuft', 0, cx + dx * 4, 0, FENCE_Z + 0.25 + dz * 4, size * 1.6, (c + i) * 1.3)));
  for (const [variant, x, z] of PEBBLES) put('pebble', variant, x, 0.0, z, 1, x * 5 + z);
  for (const [variant, x, z, size] of STONE_PILES) put('slab', variant, x, 0.0, z, size, x * 7 + z);
  for (const [i, x, z, kind, variant, size, rot] of ON_HILLS) put(kind, variant, x, hillHeight(HILLS[i], x, z) - 0.1, z, size, rot);
  group.add(scatter(models, places));

  group.visible = false;
  scene.add(group);
  return { show() { group.visible = true; }, hide() { group.visible = false; } };
}
