// Внешний вид героя: мягкая тень под ногами и светлая кромка по краю силуэта (чтобы герой не сливался с фоном).
import * as THREE from 'three';

const RIM_STRENGTH = 0.2;   // яркость кромки: 0 = нет, 1 = очень яркая

let shadowMaterial = null;

// Тень-пятно под героем: плоский круг с мягким краем. Одна на всех героев.
export function makeShadow() {
  if (!shadowMaterial) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(20, 45, 25, 0.6)');
    grad.addColorStop(0.55, 'rgba(20, 45, 25, 0.3)');
    grad.addColorStop(1, 'rgba(20, 45, 25, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    shadowMaterial = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  }
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  shadow.renderOrder = 1;
  return shadow;
}

// Светлая кромка: края, повёрнутые от камеры, чуть светятся
export function addRimLight(model) {
  model.traverse((o) => {
    if (!o.isMesh) return;
    for (const material of [].concat(o.material)) {
      material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
          float rim = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.5);
          outgoingLight += vec3(1.0, 0.96, 0.82) * rim * ${RIM_STRENGTH.toFixed(2)};
          #include <opaque_fragment>`);
      };
      material.needsUpdate = true;
    }
  });
}
