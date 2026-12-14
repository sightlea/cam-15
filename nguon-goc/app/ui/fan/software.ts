// Rasterize the same orthographic meshes on devices without WebGL2. We only
// repaint on interaction here, never a continuous idle loop.
import * as T from "three";
const images = new WeakMap<T.Texture, ImageData>();
const toSRGB = (n: number) =>
  Math.min(255, Math.floor(Math.sqrt(Math.max(0, n)) * 255 + 0.5));
const channel = new Float32Array(256).map((_, i) => (i / 255) ** 2);
export function software(
  canvas: HTMLCanvasElement,
  scene: T.Object3D,
  camera: T.OrthographicCamera,
) {
  const w = canvas.width,
    h = canvas.height;
  const ctx = canvas.getContext("2d")!,
    im = ctx.createImageData(w, h),
    out = im.data,
    depth = new Float32Array(w * h).fill(10);
  camera.updateMatrixWorld();
  scene.updateMatrixWorld();
  const vp = new T.Matrix4().multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse,
  );
  const v = new T.Vector3(),
    n = new T.Vector3();
  const meshes: T.Mesh[] = [];
  scene.traverseVisible((o) => {
    if (o instanceof T.Mesh) meshes.push(o);
  });
  meshes.sort(
    (a, b) =>
      Number((a.material as T.Material).transparent) -
      Number((b.material as T.Material).transparent),
  );
  for (const o of meshes) {
    const m = o.material as T.MeshStandardMaterial;
    const g = o.geometry,
      a = g.attributes,
      pos = a.position,
      uv = a.uv,
      colors = a.color;
    const tr = new T.Matrix4().multiplyMatrices(vp, o.matrixWorld),
      nm = new T.Matrix3().getNormalMatrix(o.matrixWorld);
    const verts = new Float32Array(pos.count * 8);
    const map = m.map;
    let tex = map && images.get(map);
    if (map && !tex && map.image) {
      const img = map.image as HTMLCanvasElement;
      tex = img.getContext("2d")!.getImageData(0, 0, img.width, img.height);
      images.set(map, tex);
    }
    const lit = !("isMeshBasicMaterial" in m);
    for (let i = 0, j = 0; i < pos.count; i++, j += 8) {
      v.fromBufferAttribute(pos, i).applyMatrix4(tr);
      verts[j] = ((v.x + 1) * w) / 2;
      verts[j + 1] = ((1 - v.y) * h) / 2;
      verts[j + 2] = v.z;
      n.fromBufferAttribute(a.normal, i).applyNormalMatrix(nm);
      const light = Math.max(0, -0.51 * n.x + 0.654 * n.y + 0.55 * n.z);
      const rim = Math.max(0, 0.66 * n.x + 0.58 * n.y - 0.48 * n.z) ** 4;
      const spec =
        Math.max(0, -0.29 * n.x + 0.39 * n.y + 0.873 * n.z) **
        (m.roughness > 0.5 ? 22 : 45);
      const extra = lit
        ? rim * 0.33 + spec * (m.metalness > 0.2 ? 0.6 : 0.078)
        : 0;
      const val = lit ? 0.365 + 0.1 * n.y + 0.916 * light + 0.32 * rim : 1;
      verts[j + 3] = (colors ? colors.getX(i) : 1) * val * m.color.r + extra;
      verts[j + 4] = (colors ? colors.getY(i) : 1) * val * m.color.g + extra;
      verts[j + 5] = (colors ? colors.getZ(i) : 1) * val * m.color.b + extra;
      if (uv) {
        verts[j + 6] = uv.getX(i);
        verts[j + 7] = 1 - uv.getY(i);
      }
    }
    const ids = g.index?.array,
      t = verts,
      lim = ids?.length ?? pos.count;
    for (let k = 0; k < lim; k += 3) {
      const A = (ids ? ids[k] : k) * 8,
        B = (ids ? ids[k + 1] : k + 1) * 8,
        C = (ids ? ids[k + 2] : k + 2) * 8;
      const ax = t[A],
        ay = t[A + 1],
        bx = t[B],
        by = t[B + 1],
        cx = t[C],
        cy = t[C + 1];
      const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(det) < 0.00001) continue;
      const x1 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)),
        x2 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
      const y1 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)),
        y2 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
      for (let y = y1; y <= y2; y++)
        for (let x = x1; x <= x2; x++) {
          const dx = x + 0.5 - cx,
            dy = y + 0.5 - cy;
          const f = ((by - cy) * dx + (cx - bx) * dy) / det;
          if (f < -0.00001) continue;
          const b = ((cy - ay) * dx + (ax - cx) * dy) / det;
          if (b < -0.00001) continue;
          const c = 1 - f - b;
          if (c < -0.00001) continue;
          const z = f * t[A + 2] + b * t[B + 2] + c * t[C + 2],
            idx = x + y * w;
          if (z >= depth[idx]) continue;
          let r = f * t[A + 3] + b * t[B + 3] + c * t[C + 3],
            green = f * t[A + 4] + b * t[B + 4] + c * t[C + 4],
            blue = f * t[A + 5] + b * t[B + 5] + c * t[C + 5],
            alpha = m.opacity;
          if (tex) {
            const xx = Math.min(
              tex.width - 1,
              Math.max(
                0,
                Math.floor(
                  (f * t[A + 6] + b * t[B + 6] + c * t[C + 6]) * tex.width,
                ),
              ),
            );
            const yy = Math.min(
              tex.height - 1,
              Math.max(
                0,
                Math.floor(
                  (f * t[A + 7] + b * t[B + 7] + c * t[C + 7]) * tex.height,
                ),
              ),
            );
            const off = (xx + yy * tex.width) * 4;
            alpha *= tex.data[off + 3] / 255;
            if (alpha < 0.015) continue;
            r *= channel[tex.data[off]];
            green *= channel[tex.data[off + 1]];
            blue *= channel[tex.data[off + 2]];
          }
          const u = idx * 4;
          const prev = (out[u + 3] / 255) * (1 - alpha),
            sum = alpha + prev;
          out[u] = (toSRGB(r) * alpha + out[u] * prev) / sum;
          out[u + 1] = (toSRGB(green) * alpha + out[u + 1] * prev) / sum;
          out[u + 2] = (toSRGB(blue) * alpha + out[u + 2] * prev) / sum;
          out[u + 3] = 255 * sum;
          if (alpha > 0.6) depth[idx] = z;
        }
    }
  }
  ctx.putImageData(im, 0, 0);
}
