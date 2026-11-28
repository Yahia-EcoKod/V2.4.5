// Модели природы (деревья, кусты, камни, цветы). Здесь они загружаются и собираются в готовые куски сцены.
// Чтобы телефону было легко, все предметы одного куска «склеиваются» в одну модель на каждый материал.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { grayable } from './mood.js';

const f = (name) => `forest/${name}_Color1`;   // файл assets/models/forest/<имя>_Color1.gltf (набор KayKit)
const q = (name) => `nature/${name}`;          // файл assets/models/nature/<имя>.gltf (набор Quaternius)
// Светлый и тёплый вариант той же модели (для больших деревьев меню, чтобы кроны были рамкой, а не тёмными стенами).
// Это отдельная запись в списке: игровые деревья мира остаются прежними.
const warm = (path) => `${path}@warm`;
const WARM_TINT = new THREE.Color(1.28, 1.22, 1.0);

// Какие модели берём. scale: во сколько раз меняем размер. fit: вместо scale подгоняем размер модели под число
// (h: высота, w: ширина, m: самый большой из размеров), потому что модели Quaternius очень разного размера. Чтобы убрать модель, удалите её из списка.
// Игровая дорога использует только виды KayKit из первого блока, а главное меню ещё и виды Quaternius из второго.
export const KINDS = {
  tree:    { scale: 1,   files: ['Tree_1_A', 'Tree_1_B', 'Tree_1_C', 'Tree_2_A', 'Tree_2_B', 'Tree_2_C', 'Tree_2_D', 'Tree_3_A', 'Tree_3_B', 'Tree_3_C', 'Tree_4_A', 'Tree_4_B'].map(f) },
  planted: { scale: 1,   files: ['Tree_1_A', 'Tree_2_A', 'Tree_3_A', 'Tree_4_A'].map(f) },   // невысокие деревья: растут за верные ответы и стоят в меню
  bush:    { scale: 1,   files: ['Bush_1_E', 'Bush_1_F', 'Bush_2_D', 'Bush_2_E', 'Bush_3_B', 'Bush_4_D'].map(f) },
  rock:    { scale: 1,   files: ['Rock_1_D', 'Rock_1_G', 'Rock_3_A', 'Rock_3_D'].map(f) },
  grass:   { scale: 1,   files: ['Grass_1_D', 'Grass_2_D'].map(f) },
  flower:  { scale: 1.2, files: ['flower/yellow', 'flower/white', 'flower/pink'] },   // цветы рисуем кодом (см. flowerParts)

  // ---- только для меню (menuStage.js) ----
  bigTree:  { fit: { h: 8 },    files: ['Tree_1_C', 'Tree_2_E', 'Tree_1_B'].map(f).map(warm) },                        // большие деревья по краям кадра
  midTree:  { fit: { h: 5 },    files: ['Tree_1_A', 'Tree_2_B', 'Tree_2_C', 'Tree_1_B', 'Tree_2_D'].map(f).map(warm) },
  pine:     { fit: { h: 6 },    files: ['Tree_4_A', 'Tree_4_B', 'Tree_4_C'].map(f) },
  boulder:  { fit: { w: 1.4 },  files: ['Rock_3_A', 'Rock_3_D', 'Rock_1_G', 'Rock_1_D'].map(f) },
  hedge:    { fit: { w: 1.6 },  files: ['Bush_1_E', 'Bush_1_F', 'Bush_2_D', 'Bush_2_E', 'Bush_3_B', 'Bush_4_D'].map(f) },
  fern:     { fit: { m: 1.5 },  files: ['Fern_1'].map(q) },                                          // плоский папоротник
  bigLeaf:  { fit: { m: 1.3 },  files: ['Plant_1_Big', 'Plant_7_Big'].map(q) },                          // крупные листья: оранжево-зелёные и фиолетовые
  plant:    { fit: { m: 0.7 },  files: ['Plant_1', 'Plant_7', 'Clover_1', 'Clover_2'].map(q) },
  tuft:     { fit: { h: 0.3 },  files: ['Grass_Common_Short'].map(q) },                                  // короткая густая трава, ставим пучками
  wild:     { fit: { h: 0.7 },  files: ['Flower_3_Group', 'Flower_4_Group', 'Flower_3_Single', 'Flower_4_Single'].map(q) },
  mushroom: { fit: { h: 0.35 }, files: ['Mushroom_Common', 'Mushroom_Laetiporus'].map(q) },
  slab:     { fit: { w: 0.9 },  files: ['RockPath_Round_Wide', 'RockPath_Round_Small_1', 'RockPath_Round_Small_2', 'RockPath_Round_Small_3', 'RockPath_Round_Thin'].map(q) },   // плиты тропинки
  pebble:   { fit: { w: 0.22 }, files: ['Pebble_Round_1', 'Pebble_Round_2', 'Pebble_Round_3', 'Pebble_Square_1', 'Pebble_Square_2', 'Pebble_Square_3'].map(q) },
};

const FLOWER_COLORS = { 'flower/yellow': 0xffd84a, 'flower/white': 0xfff6e0, 'flower/pink': 0xff9bb5 };

// Простые материалы вместо тяжёлых из файла моделей: нужны только картинка, цвета вершин и вырезанные листья.
const materials = new Map();
function simpleMaterial(key, color) {
  if (!materials.has(key)) materials.set(key, grayable(new THREE.MeshLambertMaterial({ color, flatShading: true })));
  return materials.get(key);
}

// Модели Quaternius темнее KayKit; во столько раз делаем их светлее, чтобы стиль совпал. Трава и так светлее листьев, ей меньше,
// чтобы трава, листья и цветы рядом были в близких оттенках зелёного.
const QUATERNIUS_BRIGHTNESS = { Grass: 1.15, Flowers: 1.25, default: 1.5 };

function lightMaterial(src, bright, tint) {
  const key = tint ? src.name + '@warm' : src.name;
  let m = materials.get(key);
  if (!m) {
    m = grayable(new THREE.MeshLambertMaterial({
      map: src.map, vertexColors: src.vertexColors, alphaTest: src.alphaTest, side: src.side,
    }));
    if (bright) m.color.setScalar(QUATERNIUS_BRIGHTNESS[src.name] ?? QUATERNIUS_BRIGHTNESS.default);
    if (tint) m.color.copy(tint);
    materials.set(key, m);
  }
  return m;
}

// Цветок: три тонких стебля с яркими «бусинами». Все цветки одного цвета делят один материал.
function flowerParts(color) {
  const stems = [], heads = [];
  for (const [x, z, h] of [[0, 0, 0.5], [0.22, 0.12, 0.38], [-0.18, 0.2, 0.44]]) {
    stems.push(new THREE.CylinderGeometry(0.02, 0.025, h, 5).translate(x, h / 2, z));
    heads.push(new THREE.IcosahedronGeometry(0.1, 0).translate(x, h + 0.05, z));
  }
  return [
    { geometry: mergeGeometries(stems), material: simpleMaterial('stem', 0x4fa24f) },
    { geometry: mergeGeometries(heads), material: simpleMaterial('head' + color, color) },
  ];
}

// В разных файлах цвета вершин записаны по-разному; для склейки приводим их к одному виду (три числа с запятой)
function unifyColors(geometry) {
  const c = geometry.attributes.color;
  if (!c) return geometry;
  const rgb = new Float32Array(c.count * 3);
  for (let i = 0; i < c.count; i++) {
    rgb[i * 3] = c.getX(i); rgb[i * 3 + 1] = c.getY(i); rgb[i * 3 + 2] = c.getZ(i);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  return geometry;
}

// Предметы с общим материалом склеиваются, а склейке нужно, чтобы у всех были (или не было) цвета вершин, как у материала
function matchColors(geometry, material) {
  if (material.vertexColors && !geometry.attributes.color) {
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3).fill(1), 3));
  } else if (!material.vertexColors && geometry.attributes.color) {
    geometry.deleteAttribute('color');
  }
  return geometry;
}

// Размер модели (для подгонки под fit): высота, наибольшая ширина и наибольший из трёх размеров
const extents = new WeakMap();
function fitScale(parts, fit) {
  let e = extents.get(parts);
  if (!e) {
    const box = new THREE.Box3();
    for (const p of parts) { p.geometry.computeBoundingBox(); box.union(p.geometry.boundingBox); }
    const size = box.getSize(new THREE.Vector3());
    e = { h: size.y, w: Math.max(size.x, size.z), m: Math.max(size.x, size.y, size.z) };
    extents.set(parts, e);
  }
  return fit.m ? fit.m / e.m : fit.h ? fit.h / e.h : fit.w / e.w;
}

// Загружает все модели из KINDS. Возвращает таблицу «путь → части модели (форма + материал)».
export async function loadNature(onProgress) {
  const loader = new GLTFLoader();
  const paths = [...new Set(Object.values(KINDS).flatMap((k) => k.files))].filter((p) => !(p in FLOWER_COLORS));
  let done = 0;
  const models = new Map();
  for (const [path, color] of Object.entries(FLOWER_COLORS)) models.set(path, flowerParts(color));
  await Promise.all(paths.map((path) => new Promise((resolve, reject) => {
    const [file, variant] = path.split('@');
    loader.load(`assets/models/${file}.gltf`, (gltf) => {
      gltf.scene.updateMatrixWorld(true);
      const parts = [];
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        const material = lightMaterial(o.material, file.startsWith('nature/'), variant === 'warm' ? WARM_TINT : null);
        parts.push({ geometry: matchColors(unifyColors(o.geometry.clone().applyMatrix4(o.matrixWorld)), material), material });
      });
      models.set(path, parts);
      onProgress(++done / paths.length);
      resolve();
    }, undefined, () => reject(new Error('Не удалось загрузить ' + path)));
  })));
  return models;
}

// Одно место для предмета: модель нужного вида (variant: номер в списке, по умолчанию случайная), случайный поворот, размер s (1 = обычный).
export function place(kind, x, z, s = 1, y = 0, variant = Math.floor(Math.random() * KINDS[kind].files.length)) {
  const k = KINDS[kind];
  return { path: k.files[variant % k.files.length], x, y, z, rot: Math.random() * Math.PI * 2, s: s * (k.scale ?? 1), fit: k.fit };
}

// Склеивает все предметы из списка мест в готовый кусок сцены.
export function scatter(models, places) {
  const byMaterial = new Map();
  const m = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scale = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (const p of places) {
    const parts = models.get(p.path);
    m.compose(pos.set(p.x, p.y, p.z), quat.setFromAxisAngle(up, p.rot), scale.setScalar(p.fit ? p.s * fitScale(parts, p.fit) : p.s));
    for (const part of parts) {
      if (!byMaterial.has(part.material)) byMaterial.set(part.material, []);
      byMaterial.get(part.material).push(part.geometry.clone().applyMatrix4(m));
    }
  }
  const group = new THREE.Group();
  for (const [material, geos] of byMaterial) {
    const indexed = geos.every((g) => g.index);
    const merged = mergeGeometries(indexed ? geos : geos.map((g) => (g.index ? g.toNonIndexed() : g)));
    geos.forEach((g) => g.dispose());
    group.add(new THREE.Mesh(merged, material));
  }
  return group;
}

// Одна отдельная модель (для деревьев, которые растут по ответам).
export function instance(models, path) {
  const group = new THREE.Group();
  for (const part of models.get(path)) group.add(new THREE.Mesh(part.geometry, part.material));
  return group;
}
