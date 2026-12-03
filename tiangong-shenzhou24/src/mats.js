// 共享材质
import * as THREE from 'three';
import { solarTexture, foilNormalTexture, moduleTexture } from './textures.js';

export function createMaterials() {
  const foilN = foilNormalTexture(9);
  const foilN2 = foilNormalTexture(17);
  const solar = solarTexture(5);
  solar.wrapS = solar.wrapT = THREE.RepeatWrapping;

  const M = {};
  M.white = new THREE.MeshStandardMaterial({ color: 0xf0f0ec, roughness: 0.52, metalness: 0.06 });
  M.offwhite = new THREE.MeshStandardMaterial({ color: 0xdedcd4, roughness: 0.6, metalness: 0.05 });
  M.gray = new THREE.MeshStandardMaterial({ color: 0x9a9da2, roughness: 0.55, metalness: 0.25 });
  M.steel = new THREE.MeshStandardMaterial({ color: 0x8d9299, roughness: 0.34, metalness: 0.92 });
  M.darkMetal = new THREE.MeshStandardMaterial({ color: 0x33363b, roughness: 0.45, metalness: 0.85 });
  M.black = new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.7, metalness: 0.2 });
  M.interstage = new THREE.MeshStandardMaterial({ color: 0x6d7076, roughness: 0.55, metalness: 0.4 });
  M.gold = new THREE.MeshStandardMaterial({ color: 0xd19a2c, roughness: 0.3, metalness: 0.95, normalMap: foilN, normalScale: new THREE.Vector2(1.1, 1.1) });
  M.gold2 = new THREE.MeshStandardMaterial({ color: 0xb9822a, roughness: 0.36, metalness: 0.9, normalMap: foilN2, normalScale: new THREE.Vector2(1.4, 1.4) });
  M.silverFoil = new THREE.MeshStandardMaterial({ color: 0xc8ccd2, roughness: 0.28, metalness: 0.95, normalMap: foilN, normalScale: new THREE.Vector2(0.9, 0.9) });
  M.radiator = new THREE.MeshStandardMaterial({ color: 0xf7f7f4, roughness: 0.22, metalness: 0.04 });
  M.heatShield = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.8, metalness: 0.05 });
  M.glass = new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.08, metalness: 0.6 });
  M.solar = new THREE.MeshStandardMaterial({
    map: solar, roughness: 0.3, metalness: 0.3,
    emissive: 0xffffff, emissiveMap: solar, emissiveIntensity: 0.34,
  });
  M.kapton = new THREE.MeshStandardMaterial({ color: 0x2e2a22, roughness: 0.55, metalness: 0.35 });
  M.frame = new THREE.MeshStandardMaterial({ color: 0xb9bcc2, roughness: 0.4, metalness: 0.8 });
  M.concrete = new THREE.MeshStandardMaterial({ color: 0x9b9890, roughness: 0.92, metalness: 0.0 });
  M.concreteDark = new THREE.MeshStandardMaterial({ color: 0x5c5a55, roughness: 0.95, metalness: 0.0 });
  M.towerSteel = new THREE.MeshStandardMaterial({ color: 0x4f6b8a, roughness: 0.55, metalness: 0.55 });
  M.towerRed = new THREE.MeshStandardMaterial({ color: 0xa8402c, roughness: 0.6, metalness: 0.3 });
  M.building = new THREE.MeshStandardMaterial({ color: 0xc9c5ba, roughness: 0.85, metalness: 0.0 });
  M.buildingBlue = new THREE.MeshStandardMaterial({ color: 0x4a6a94, roughness: 0.7, metalness: 0.1 });
  M.lightGreen = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 6.0, 1.2) });
  M.lightRed = new THREE.MeshBasicMaterial({ color: new THREE.Color(7.0, 0.5, 0.3) });
  M.lightWhite = new THREE.MeshBasicMaterial({ color: new THREE.Color(6.0, 6.0, 6.5) });
  M.lightAmber = new THREE.MeshBasicMaterial({ color: new THREE.Color(7.0, 4.0, 0.8) });
  M.hatchGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.6, 1.7), transparent: true, opacity: 0 });
  M.dark = new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.9, metalness: 0.1 });
  return M;
}

// 舱体蒙皮材质（带贴图）
export function skinMaterial(tex, opts = {}) {
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.08, ...opts });
}
export { moduleTexture };
