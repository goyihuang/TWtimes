// 近裁切面跟著鏡頭高度拉遠：遠景路面、水面、地面圖層只差幾公分高，
// near 太小時深度精度不夠，鏡頭一動就互相閃爍（z-fighting）。步行時維持原本的 near。
export function fitNear(camera, walking, base) {
  const n = walking ? base : Math.min(10, Math.max(base, camera.position.y * 0.04));
  if (Math.abs(n - camera.near) > 1e-3) { camera.near = n; camera.updateProjectionMatrix(); }
}
