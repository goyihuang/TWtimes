// 行人換裝三支模組（outfits.js、figure.js、crowd.js）用的 three 命名空間。
// 預設是 npm 版 three；首頁舊街景引擎（public/app.js 用 public/three.min.js r160）呼叫 useThree(window.THREE) 換成舊版，
// 建出來的 InstancedMesh、材質、貼圖才能放進舊版場景（不同版本的 three 物件不能混用）。
// 只列用到的類別（不用 import *），首頁多載的那一塊才小。
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DataTexture, DynamicDrawUsage, Euler, FloatType,
  Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshDepthMaterial, MeshStandardMaterial, NearestFilter, Quaternion,
  RGBADepthPacking, RGBAFormat, SphereGeometry, TorusGeometry, Vector3, DoubleSide,
} from 'three';

export const NPM = {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DataTexture, DynamicDrawUsage, Euler, FloatType,
  Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshDepthMaterial, MeshStandardMaterial, NearestFilter, Quaternion,
  RGBADepthPacking, RGBAFormat, SphereGeometry, TorusGeometry, Vector3, DoubleSide,
};
export let T = NPM;
/** 換成另一份 three（例如舊引擎的 window.THREE）。要在建第一個人之前呼叫（幾何有快取）。 */
export function useThree(ns) { T = ns || NPM; }

/** 合併幾何（只留每個都有的 position／normal／color；先轉成不共用頂點） */
export function mergeGeos(list) {
  list = list.map(g => (g.index ? g.toNonIndexed() : g));
  const names = ['position', 'normal', 'color'].filter(k => list.every(g => g.attributes[k]));
  const out = new T.BufferGeometry();
  for (const k of names) {
    const size = list[0].attributes[k].itemSize, total = list.reduce((s, g) => s + g.attributes[k].array.length, 0), A = new Float32Array(total);
    let o = 0; for (const g of list) { A.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }
    out.setAttribute(k, new T.BufferAttribute(A, size));
  }
  return out;
}
