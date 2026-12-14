import * as THREE from "three";

export const trophyNames = [
  "Cúp vô địch Cảm.",
  "Cúp thế giới",
  "Quả bóng vàng",
  "Quả bóng bạc",
  "Quả bóng đồng",
  "Bộ ba huy chương",
  "Cúp tai voi",
  "Cúp vương miện",
  "Cúp vô địch bóng rổ",
  "Nhẫn vô địch",
  "Chiếc giày vàng",
  "Sân vận động thu nhỏ",
];
export const floorNames = [
  "Bóng đá cổ điển",
  "Bóng rổ da cam",
  "Khung thành mini",
  "Vali du đấu",
  "Túi thể thao",
  "Hộp giày",
  "Trụ bóng rổ mini",
  "Đôi giày cổ cao",
  "Chậu lá xanh",
  "Ghế thay đồ",
  "Bình nước và khăn",
  "Hộp quà thắt nơ",
];

type V = [number, number, number];
type Paint = number | [number, "metal" | "fabric"];
const metal = (n: number): Paint => [n, "metal"];
const cloth = (n: number): Paint => [n, "fabric"];
const gold = metal(0xffbf36),
  glint = metal(0xffe39b),
  brass = metal(0xb46920);
const silver = metal(0xd9edff),
  chrome = metal(0x8198ad),
  copper = metal(0xeb8843);
const ebony = 0x152035,
  coal = 0x0e1420,
  cream = 0xfff8e9,
  red = 0xdd3844,
  coral = 0xfd582e,
  aqua = 0x58dac9;
const pi = Math.PI,
  tau = 2 * pi,
  zero: V = [0, 0, 0],
  one: V = [1, 1, 1];
const vec = (p: V) => new THREE.Vector3(...p);
const rotation = (r: V) =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(...r));

// Material batches keep a whole miniature to at most three draw calls.
function batch() {
  return {
    pos: [] as number[],
    normals: [] as number[],
    colors: [] as number[],
    indices: [] as number[],
  };
}
export function fanProp(kind: "trophy" | "floor", index: number): THREE.Group {
  const batches = { plastic: batch(), metal: batch(), fabric: batch() };
  let world = new THREE.Matrix4();
  function frame(p: V, r: V, s: V, f: () => void) {
    const saved = world;
    world = world
      .clone()
      .multiply(new THREE.Matrix4().compose(vec(p), rotation(r), vec(s)));
    f();
    world = saved;
  }
  function draw(
    geo: THREE.BufferGeometry,
    paint: Paint,
    p: V = zero,
    r: V | THREE.Quaternion = zero,
    s: V = one,
  ) {
    const finish = typeof paint === "number" ? "plastic" : paint[1];
    const out = batches[finish],
      base = out.pos.length / 3;
    const color = new THREE.Color(typeof paint === "number" ? paint : paint[0]);
    const transform = new THREE.Matrix4()
      .compose(vec(p), r instanceof THREE.Quaternion ? r : rotation(r), vec(s))
      .premultiply(world);
    const normals = new THREE.Matrix3().getNormalMatrix(transform);
    const points = geo.getAttribute("position"),
      ns = geo.getAttribute("normal");
    const v = new THREE.Vector3(),
      n = new THREE.Vector3();
    for (let j = 0; j < points.count; j++) {
      v.fromBufferAttribute(points, j).applyMatrix4(transform);
      n.fromBufferAttribute(ns, j).applyNormalMatrix(normals);
      out.pos.push(v.x, v.y, v.z);
      out.normals.push(n.x, n.y, n.z);
      // Broad studio reflections on polished metal also work in an untextured room.
      let k = 1,
        b = 0;
      if (finish === "metal") {
        const a = Math.atan2(n.x, n.z);
        k = 0.84 + 0.13 * Math.cos(a * 4 + 0.75) + 0.15 * n.y;
        b =
          0.44 *
            Math.pow(Math.max(0, Math.cos(a * 3 + 1.25)), 8) *
            (1 - Math.abs(n.y)) +
          0.12 * Math.max(n.y, 0);
      }
      out.colors.push(
        color.r * k + b,
        color.g * k + b * 0.9,
        color.b * k + b * 0.68,
      );
    }
    const idx = geo.index;
    if (idx)
      for (let j = 0; j < idx.count; j++) out.indices.push(base + idx.getX(j));
    else for (let j = 0; j < points.count; j++) out.indices.push(base + j);
    geo.dispose();
  }
  function box(p: V, size: V, c: Paint, radius = 0, r: V = zero) {
    const rad = Math.min(radius, Math.min(...size) * 0.499);
    if (!rad) {
      draw(new THREE.BoxGeometry(...size), c, p, r);
      return;
    }
    const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3);
    const pts = g.getAttribute("position"),
      ns = g.getAttribute("normal");
    for (let j = 0; j < pts.count; j++) {
      const q = new THREE.Vector3().fromBufferAttribute(pts, j);
      const surface = (v: number) => (Math.abs(v) > 0.4 ? Math.sign(v) : 0);
      const n = new THREE.Vector3(
        surface(q.x),
        surface(q.y),
        surface(q.z),
      ).normalize();
      pts.setXYZ(
        j,
        Math.sign(q.x) * (size[0] * 0.5 - rad) + n.x * rad,
        Math.sign(q.y) * (size[1] * 0.5 - rad) + n.y * rad,
        Math.sign(q.z) * (size[2] * 0.5 - rad) + n.z * rad,
      );
      ns.setXYZ(j, n.x, n.y, n.z);
    }
    draw(g, c, p, r);
  }
  function ellipse(p: V, s: V, c: Paint, r: V = zero, segments = 14) {
    draw(
      new THREE.SphereGeometry(
        1,
        segments,
        Math.max(7, Math.floor(segments * 0.6)),
      ),
      c,
      p,
      r,
      s,
    );
  }
  function disc(
    p: V,
    radius: number,
    height: number,
    c: Paint,
    rot: V = zero,
    top = radius,
    steps = 24,
  ) {
    draw(new THREE.CylinderGeometry(top, radius, height, steps), c, p, rot);
  }
  function rod(a: V, b: V, radius: number, c: Paint, top = radius, steps = 8) {
    const delta = vec(b).sub(vec(a));
    draw(
      new THREE.CylinderGeometry(top, radius, delta.length(), steps),
      c,
      vec(a).lerp(vec(b), 0.5).toArray() as V,
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        delta.normalize(),
      ),
    );
  }
  function rim(
    p: V,
    radius: number,
    width: number,
    c: Paint,
    rot: V = [pi / 2, 0, 0],
    scale: V = one,
    arc = tau,
  ) {
    draw(new THREE.TorusGeometry(radius, width, 6, 32, arc), c, p, rot, scale);
  }
  function tube(pts: V[], width: number, c: Paint, n = 16, closed = false) {
    draw(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(pts.map(vec), closed),
        n,
        width,
        6,
        closed,
      ),
      c,
    );
  }
  function turned(coords: [number, number][], c: Paint, p: V = zero, n = 32) {
    draw(
      new THREE.LatheGeometry(
        coords.map(([x, y]) => new THREE.Vector2(x, y)),
        n,
      ),
      c,
      p,
    );
  }
  function emblem(p: V, scale: number, c: Paint, accent: Paint) {
    frame(p, zero, [scale, scale, scale], () => {
      rim(zero, 0.68, 0.23, c, [0, 0, 0.73], one, tau - 1.28);
      ellipse([0.65, -0.57, 0], [0.24, 0.24, 0.15], accent, zero, 10);
    });
  }
  function star(p: V, s: number, c: Paint) {
    const contour = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i * pi) / 5,
        d = s * (i % 2 ? 0.48 : 1);
      if (!i) contour.moveTo(0, d);
      else contour.lineTo(-Math.sin(a) * d, Math.cos(a) * d);
    }
    contour.closePath();
    draw(
      new THREE.ExtrudeGeometry(contour, {
        depth: s * 0.13,
        bevelSize: s * 0.045,
        bevelThickness: s * 0.055,
        bevelSegments: 1,
      }),
      c,
      p,
    );
  }
  function plinth(w: number, c: Paint = gold) {
    box([0, 0.034, 0], [w, 0.068, w * 0.72], ebony, 0.024);
    box([0, 0.066, 0], [w * 0.97, 0.019, w * 0.69], c, 0.007);
    box([0, 0.11, 0], [w * 0.89, 0.084, w * 0.62], coal, 0.016);
    box([0, 0.152, 0], [w * 0.84, 0.014, w * 0.59], c, 0.004);
    box([0, 0.11, w * 0.312], [w * 0.44, 0.049, 0.009], c, 0.004);
    for (const i of [-1, 1])
      disc(
        [i * w * 0.183, 0.11, w * 0.322],
        0.005,
        0.006,
        ebony,
        [pi / 2, 0, 0],
        0.005,
        6,
      );
    for (const i of [-1, 1])
      box(
        [0, 0.11 + i * 0.007, w * 0.322],
        [w * (i === 1 ? 0.23 : 0.14), 0.005, 0.003],
        brass,
      );
  }
  // Truncate an icosahedron along each edge. Each of the 12 pentagons and
  // 20 hexagons is inflated separately, with a rolled lip along the seam.
  function football(p: V, r: number, light: Paint, dark: Paint, seam: Paint) {
    frame(p, [0.39, 0.2, -0.25], [r, r, r], () => {
      const t = (1 + Math.sqrt(5)) / 2;
      const vertices: THREE.Vector3[] = [];
      for (const a of [-1, 1])
        for (const b of [-t, t])
          vertices.push(vec([0, a, b]), vec([a, b, 0]), vec([b, 0, a]));
      const neighbors = vertices.map((v) =>
        vertices.filter((u) => Math.abs(u.distanceToSquared(v) - 4) < 0.001),
      );
      const cut = (a: THREE.Vector3, b: THREE.Vector3) =>
        a
          .clone()
          .lerp(b, 1 / 3)
          .normalize();
      function panel(corners: THREE.Vector3[], c: Paint) {
        const axis = corners
          .reduce((v, q) => v.add(q), new THREE.Vector3())
          .normalize();
        const x = corners[0].clone().projectOnPlane(axis).normalize(),
          y = axis.clone().cross(x);
        const angle = (q: THREE.Vector3) => Math.atan2(q.dot(y), q.dot(x));
        corners.sort((a, b) => angle(a) - angle(b));
        const dirs: THREE.Vector3[] = [];
        corners.forEach((a, i) => {
          const b = corners[(i + 1) % corners.length];
          for (let j = 0; j < 3; j++)
            dirs.push(
              a
                .clone()
                .lerp(b, j / 3)
                .normalize(),
            );
        });
        const pos = axis.toArray() as number[],
          normal = [...pos],
          idx: number[] = [],
          count = dirs.length;
        for (let k = 0; k < 3; k++)
          for (let i = 0; i < count; i++) {
            const point = axis
              .clone()
              .lerp(dirs[i], [0.52, 0.936, 0.979][k])
              .normalize();
            const n =
              k === 2
                ? point.clone().addScaledVector(axis, -0.59).normalize()
                : point;
            normal.push(n.x, n.y, n.z);
            point.multiplyScalar(k === 2 ? 0.986 : 1);
            pos.push(point.x, point.y, point.z);
            const a = 1 + k * count + i,
              b = 1 + k * count + ((i + 1) % count);
            if (k) idx.push(a - count, a, b, b, b - count, a - count);
            else idx.push(0, a, b);
          }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
        g.setIndex(idx);
        draw(g, c);
      }
      ellipse(zero, [0.986, 0.986, 0.986], seam, zero, 28);
      vertices.forEach((a, i) => {
        panel(
          neighbors[i].map((b) => cut(a, b)),
          dark,
        );
        for (const b of neighbors[i])
          for (const c of neighbors[i]) {
            const j = vertices.indexOf(b);
            if (j > i && vertices.indexOf(c) > j && neighbors[j].includes(c))
              panel(
                [
                  cut(a, b),
                  cut(b, a),
                  cut(b, c),
                  cut(c, b),
                  cut(c, a),
                  cut(a, c),
                ],
                light,
              );
          }
      });
    });
  }
  function basketball(p: V, r: number, leather: Paint, seam: Paint) {
    frame(p, [-0.17, 0.28, 0.33], [r, r, r], () => {
      ellipse(zero, one, leather, zero, 36);
      rim(zero, 1, 0.023, seam);
      rim(zero, 1, 0.023, seam, [0, pi / 2, 0]);
      for (const side of [-1, 1]) {
        const path: V[] = [];
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * tau,
            x = 0.49 + 0.245 * Math.sin(a) ** 2,
            yz = Math.sqrt(1 - x * x);
          path.push([x * side, yz * Math.sin(a), yz * Math.cos(a)]);
        }
        tube(path, 0.024, seam, 40, true);
      }
    });
  }
  function shoe(trophy: boolean) {
    const sole = trophy ? brass : ebony,
      upper = trophy ? gold : cream,
      trim = trophy ? glint : 0x2968d1,
      tongue = trophy ? gold : coral;
    box([0, 0.04, 0], [0.78, 0.08, 0.29], sole, 0.04);
    box([0, 0.087, 0], [0.795, 0.078, 0.304], upper, 0.035);
    ellipse([-0.113, 0.149, 0], [0.292, 0.083, 0.152], upper);
    box([0.16, 0.195, 0], [0.45, 0.195, 0.296], upper, 0.066);
    box([0.208, 0.29, 0], [0.325, trophy ? 0.076 : 0.19, 0.29], trim, 0.038);
    box([0.222, trophy ? 0.33 : 0.385, 0], [0.226, 0.018, 0.192], sole, 0.008);
    box([-0.012, 0.259, 0], [0.34, 0.088, 0.167], tongue, 0.038, [0, 0, 0.45]);
    for (let j = 0; j < 4; j++)
      rod(
        [-0.159 + j * 0.058, 0.238 + j * 0.028, -0.088],
        [-0.159 + j * 0.058, 0.238 + j * 0.028, 0.088],
        0.012,
        trophy ? glint : cream,
      );
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++)
        box(
          [-0.087 + j * 0.064, 0.18, side * 0.151],
          [0.034, 0.112, 0.012],
          trim,
          0.005,
          [0, 0, -0.52],
        );
      box([0.293, 0.205, side * 0.145], [0.146, 0.14, 0.017], trim, 0.008);
    }
    if (trophy)
      for (const x of [-0.305, -0.165, 0.21, 0.31])
        for (const z of [-0.09, 0.09])
          disc([x, -0.014, z], 0.023, 0.046, gold, zero, 0.028, 8);
    else
      for (let n = 0; n < 7; n++)
        box(
          [-0.32 + n * 0.105, 0.024, 0],
          [0.057, 0.042, 0.296],
          0x355284,
          0.009,
        );
  }
  function cup(type: number) {
    const big = type === 6,
      crown = type === 7,
      body = big || crown ? silver : gold,
      contrast = big ? chrome : crown ? gold : glint;
    plinth(0.5, body);
    turned(
      [
        [0.14, 0.154],
        [0.15, 0.18],
        [0.134, 0.2],
        [0.08, 0.229],
        [0.055, 0.303],
        [0.073, 0.357],
        [0.139, 0.387],
        [0.183, 0.435],
        [0.217, 0.529],
        [0.237, 0.674],
        [0.24, 0.706],
        [0.245, 0.74],
        [0.222, 0.742],
        [0.205, 0.58],
        [0.122, 0.426],
        [0, 0.375],
      ],
      body,
    );
    for (const [h, r] of [
      [0.196, 0.14],
      [0.32, 0.061],
      [0.354, 0.074],
      [0.692, 0.238],
      [0.741, 0.237],
    ])
      rim([0, h, 0], r, 0.012, contrast);
    for (const d of [-1, 1]) {
      tube(
        [
          [d * 0.201, 0.497, 0],
          [d * 0.32, 0.576, 0],
          [d * 0.36, 0.72, 0],
          [d * 0.321, big ? 0.936 : 0.783, 0],
          [d * 0.231, big ? 0.837 : 0.746, 0],
          [d * 0.223, 0.683, 0],
        ],
        big ? 0.024 : 0.021,
        body,
        24,
      );
      const y = big ? 0.872 : 0.751;
      for (const e of [-1, 1]) {
        const x = d * (0.335 + e * 0.019);
        const c = cloth(
          e === 1 ? (big ? 0x2c55c4 : crown ? 0x632485 : coral) : cream,
        );
        box([x, y - 0.132, 0.046], [0.033, 0.29, 0.016], c, 0.007, [
          0,
          0,
          d * 0.13,
        ]);
      }
      ellipse([d * 0.316, y, 0.038], [0.05, 0.031, 0.025], body);
    }
    disc([0, 0.556, 0.219], 0.088, 0.023, contrast, [pi / 2, 0, 0]);
    disc([0, 0.556, 0.235], 0.077, 0.014, big ? 0x264892 : ebony, [
      pi / 2,
      0,
      0,
    ]);
    if (type === 0) emblem([0, 0.556, 0.245], 0.058, glint, coral);
    else star([0, 0.556, 0.245], 0.061, body);
    if (crown) {
      disc([0, 0.759, 0], 0.21, 0.043, gold);
      for (let i = 0; i < 10; i++) {
        const a = (i * tau) / 10,
          x = Math.cos(a),
          z = Math.sin(a),
          h = i % 2 ? 0.86 : 0.922;
        rod(
          [0.176 * x, 0.77, 0.176 * z],
          [0.204 * x, h, 0.204 * z],
          0.058,
          gold,
          0.009,
        );
        ellipse(
          [0.204 * x, h, 0.204 * z],
          [0.023, 0.023, 0.023],
          i % 2 ? gold : metal(0xd42b3c),
          zero,
          9,
        );
      }
    }
  }

  function trophy(i: number) {
    if (i === 0 || i === 6 || i === 7) {
      cup(i);
      return;
    }
    if (i === 1) {
      turned(
        [
          [0, 0],
          [0.205, 0],
          [0.211, 0.035],
          [0.193, 0.09],
          [0.18, 0.155],
          [0.116, 0.236],
          [0.081, 0.463],
          [0.142, 0.597],
          [0.197, 0.658],
          [0, 0.663],
        ],
        gold,
      );
      for (const y of [0.055, 0.12])
        disc(
          [0, y, 0],
          0.214 - y * 0.18,
          0.041,
          metal(0x007452),
          zero,
          0.203 - y * 0.18,
        );
      for (let j = 0; j < 4; j++) {
        frame(zero, [0, pi * 0.5 * j, 0], one, () => {
          tube(
            [
              [0.075, 0.19, 0.11],
              [-0.063, 0.354, 0.074],
              [-0.04, 0.487, 0.112],
              [0.115, 0.568, 0.093],
              [0.217, 0.758, 0.026],
            ],
            0.035,
            glint,
          );
          ellipse([0.014, 0.554, 0.136], [0.057, 0.076, 0.048], gold);
        });
      }
      ellipse([0, 0.754, 0], [0.217, 0.217, 0.217], gold, zero, 30);
      for (const [x, y, w, h, r] of [
        [-0.08, 0.85, 0.081, 0.056, 0.21],
        [-0.095, 0.768, 0.041, 0.071, 0.48],
        [0.089, 0.74, 0.06, 0.084, 0.33],
        [0.086, 0.845, 0.057, 0.037, 0],
      ])
        ellipse([x, y, 0.178], [w, h, 0.035], glint, [0, 0, r], 12);
      return;
    }
    if (i >= 2 && i <= 4) {
      const c = [gold, silver, copper][i - 2],
        edge = [glint, metal(0xf1fcff), metal(0xffb88b)][i - 2];
      plinth(0.638, c);
      for (let j = 0; j < 10; j++) {
        const a = (j * tau) / 10;
        draw(
          new THREE.OctahedronGeometry(0.135),
          j % 2 ? c : edge,
          [Math.sin(a) * 0.214, 0.224, Math.cos(a) * 0.214],
          [0, a, 0.32],
          [0.87, 1.33, 0.85],
        );
      }
      football([0, 0.59, 0], 0.361, edge, c, i === 3 ? chrome : brass);
      return;
    }
    if (i === 5) {
      plinth(0.91);
      for (const d of [-1, 1])
        rod([0.388 * d, 0.15, -0.08], [0.388 * d, 0.895, -0.08], 0.02, chrome);
      rod([-0.446, 0.889, -0.08], [0.446, 0.889, -0.08], 0.026, gold);
      for (const d of [-1, 1, 0]) {
        const c = d < 0 ? silver : d === 0 ? gold : copper,
          x = d * 0.285,
          y = d === 0 ? 0.368 : 0.472,
          z = d === 0 ? 0.09 : 0.04;
        for (const e of [-1, 1]) {
          rod(
            [x + e * 0.096, 0.89, -0.073],
            [x + e * 0.014, y + 0.124, z],
            0.04,
            cloth(e === 1 ? 0x285cce : red),
            0.022,
            5,
          );
          rod(
            [x + e * 0.095, 0.896, -0.042],
            [x + e * 0.012, y + 0.136, z + 0.02],
            0.006,
            cream,
          );
        }
        disc([x, y, z], 0.149, 0.048, c, [pi / 2, 0, 0]);
        rim([x, y, z + 0.025], 0.122, 0.008, d === 0 ? glint : chrome, zero);
        star([x, y, z + 0.027], 0.088, d === 0 ? brass : ebony);
      }
      return;
    }
    if (i === 8) {
      plinth(0.5);
      for (const z of [-0.058, 0, 0.058])
        rod([-0.037, 0.138, z], [0.11, 0.648, z], 0.125, gold, 0.052, 12);
      rod([-0.16, 0.171, 0.069], [0.067, 0.658, 0.045], 0.018, glint);
      basketball([0.056, 0.766, 0], 0.243, gold, brass);
      return;
    }
    if (i === 9) {
      plinth(0.84);
      frame([0, 0.493, 0], [0.12, 0.54, -0.1], one, () => {
        disc(zero, 0.353, 0.242, gold, [0, 0, pi / 2], 0.353, 32);
        for (const d of [-1, 1]) {
          disc([d * 0.122, 0, 0], 0.27, 0.014, brass, [0, 0, pi / 2]);
          disc([d * 0.132, 0, 0], 0.207, 0.012, ebony, [0, 0, pi / 2]);
          rim([d * 0.141, 0, 0], 0.23, 0.023, glint, [0, pi / 2, 0]);
        }
        box([0, 0.062, 0.27], [0.591, 0.565, 0.164], gold, 0.079);
        disc([0, 0.068, 0.359], 0.281, 0.047, gold, [pi / 2, 0, 0]);
        disc([0, 0.068, 0.39], 0.21, 0.04, 0x253c77, [pi / 2, 0, 0]);
        for (let j = 0; j < 18; j++) {
          const a = (tau * j) / 18;
          draw(
            new THREE.OctahedronGeometry(0.041),
            silver,
            [0.246 * Math.cos(a), 0.068 + 0.246 * Math.sin(a), 0.402],
            [0.32, a, 0],
          );
        }
        emblem([0, 0.065, 0.42], 0.168, glint, coral);
      });
      return;
    }
    if (i === 10) {
      plinth(0.772);
      for (const x of [-0.201, 0.179])
        rod([x, 0.135, 0], [x, 0.397 - x * 0.171, 0], 0.092, brass, 0.042);
      frame([0, 0.4, 0], [0, 0.22, -0.17], one, () => shoe(true));
      return;
    }
    frame(zero, [0.38, -0.136, 0], one, () => {
      box([0, 0.018, 0], [1, 0.036, 0.787], ebony, 0.018);
      box([0, 0.05, 0], [0.969, 0.044, 0.746], 0x50856c, 0.015);
      for (let j = 0; j < 9; j++)
        box(
          [(j - 4) * 0.056, 0.089, 0],
          [0.056, 0.04, 0.295],
          j % 2 ? 0x50a346 : 0x71bf50,
        );
      for (const x of [-0.252, 0.252, 0])
        box([x, 0.112, 0], [0.007, 0.006, 0.299], cream);
      for (const z of [-0.149, 0.149])
        box([0, 0.112, z], [0.511, 0.006, 0.007], cream);
      rim([0, 0.112, 0], 0.047, 0.004, cream);
      for (let j = 0; j < 24; j++)
        frame([0, 0.069, 0], zero, [1, 1, 0.75], () => {
          const a = (tau * j) / 24;
          frame(zero, [0, a, 0], one, () => {
            box(
              [0, 0.098, 0.396],
              [0.114, 0.183, 0.094],
              j % 2 ? 0x314368 : 0x415882,
              0.004,
            );
            box([0, 0.168, 0.39], [0.119, 0.037, 0.159], silver, 0.007);
            box(
              [0.054, 0.107, 0.448],
              [0.014, 0.209, 0.025],
              cream,
              0.005,
              [-0.123, 0, 0],
            );
            box(
              [0, 0.099, 0.332],
              [0.085, 0.118, 0.034],
              j % 4 ? red : cream,
              0.003,
              [0.55, 0, 0],
            );
          });
        });
    });
  }

  function floor(i: number) {
    if (i === 0) {
      football([0, 0.5, 0], 0.5, cream, 0x202631, 0x555660);
      return;
    }
    if (i === 1) {
      basketball([0, 0.5, 0], 0.5, 0xea6c2b, 0x3c2019);
      return;
    }
    if (i === 2) {
      frame(zero, [0, -0.22, 0], one, () => {
        for (const d of [-1, 1]) {
          const x = d * 0.48;
          rod([x, 0, 0.16], [x, 0.619, 0.16], 0.023, cream);
          rod([x, 0.619, 0.16], [x, 0, -0.26], 0.016, chrome);
          rod([x, 0, 0.16], [x, 0, -0.26], 0.016, cream);
          for (let j = 1; j < 8; j++)
            rod(
              [x, 0.077 * j, 0.16],
              [x, 0.077 * j, -0.26 + 0.0524 * j],
              0.004,
              cream,
              0.004,
              4,
            );
          for (let j = 1; j < 5; j++)
            rod(
              [x, 0, 0.16 - 0.084 * j],
              [x, 0.619 * (1 - j / 5), 0.16 - 0.084 * j],
              0.004,
              cream,
              0.004,
              4,
            );
        }
        for (let j = 0; j < 9; j++)
          rod(
            [-0.48, 0.077 * j, -0.26 + j * 0.0524],
            [0.48, 0.077 * j, -0.26 + j * 0.0524],
            j ? 0.005 : 0.019,
            cream,
          );
        for (let j = -6; j <= 6; j++)
          rod(
            [j * 0.071, 0, -0.26],
            [j * 0.071, 0.616, 0.16],
            0.005,
            cream,
            0.005,
            5,
          );
        rod([-0.5, 0.619, 0.16], [0.5, 0.619, 0.16], 0.023, cream);
        football([0.235, 0.126, 0.099], 0.126, cream, ebony, chrome);
      });
      return;
    }
    if (i === 3) {
      frame(zero, [0, -0.294, 0], one, () => {
        for (const d of [-1, 1]) {
          rod([d * 0.116, 0.658, 0], [d * 0.116, 0.961, 0], 0.02, silver);
          for (const e of [-1, 1])
            disc(
              [d * 0.205, 0.051, e * 0.099],
              0.052,
              0.062,
              coal,
              [0, 0, pi / 2],
              0.052,
              12,
            );
        }
        box([0, 0.952, 0], [0.31, 0.066, 0.071], ebony, 0.027);
        box([0, 0.413, 0], [0.589, 0.672, 0.347], 0x137881, 0.081);
        box([0, 0.416, 0], [0.6, 0.684, 0.057], ebony, 0.022);
        for (let j = -3; j < 4; j++)
          box([j * 0.061, 0.411, 0.175], [0.023, 0.48, 0.022], 0x429da4, 0.011);
        box([0, 0.593, 0.192], [0.166, 0.068, 0.023], ebony, 0.011);
        box([0, 0.593, 0.206], [0.126, 0.017, 0.004], glint);
        box(
          [0.261, 0.621, 0.132],
          [0.117, 0.193, 0.045],
          0xf79733,
          0.022,
          [0, 0.25, 0.239],
        );
        rod([0.28, 0.749, 0.055], [0.247, 0.68, 0.14], 0.014, ebony);
      });
      return;
    }
    if (i === 4) {
      box([0, 0.232, 0], [0.856, 0.443, 0.498], cloth(0x283453), 0.171);
      for (const d of [-1, 1]) {
        box(
          [d * 0.398, 0.215, 0],
          [0.134, 0.349, 0.422],
          cloth(0x33466c),
          0.06,
        );
        box([0, 0.224, d * 0.23], [0.49, 0.226, 0.063], cloth(0x405373), 0.03);
        tube(
          [
            [-0.215, 0.047, d * 0.227],
            [-0.215, 0.414, d * 0.192],
            [-0.132, 0.619, d * 0.062],
            [0.132, 0.619, d * 0.062],
            [0.215, 0.414, d * 0.192],
            [0.215, 0.047, d * 0.227],
          ],
          0.03,
          cloth(coral),
        );
        box([0, 0.158, d * 0.254], [0.753, 0.027, 0.012], cloth(coral));
      }
      box([0, 0.048, 0], [0.824, 0.096, 0.415], ebony, 0.047);
      box([0, 0.455, 0], [0.671, 0.009, 0.017], silver);
      emblem([0, 0.242, 0.262], 0.067, cream, coral);
      return;
    }
    if (i === 5) {
      frame(zero, [0, -0.24, 0], one, () => {
        box([0, 0.176, 0], [0.909, 0.352, 0.615], 0xe94225, 0.033);
        box([0, 0.338, 0], [0.917, 0.025, 0.618], 0xa53218);
        box([0, 0.397, 0], [0.96, 0.119, 0.659], coral, 0.025);
        box([-0.258, 0.177, 0.308], [0.282, 0.137, 0.011], cream, 0.005);
        for (let j = 0; j < 12; j++)
          box(
            [-0.377 + 0.016 * j, 0.174, 0.317],
            [j % 3 ? 0.006 : 0.012, 0.079, 0.002],
            ebony,
          );
        for (let j = 0; j < 3; j++)
          box(
            [0.091 + 0.087 * j, 0.171, 0.315],
            [0.047, 0.256, 0.012],
            cream,
            0.005,
            [0, 0, -0.45],
          );
        disc([0.46, 0.203, 0], 0.051, 0.016, coal, [0, 0, pi / 2]);
        emblem([0, 0.459, 0], 0.186, cream, glint);
      });
      return;
    }
    if (i === 6) {
      frame(zero, [0, 0.03, -0.091], one, () => {
        box([0, 0, 0], [0.443, 0.08, 0.384], ebony, 0.033);
        rod([0, 0, 0], [0, 0.752, 0], 0.039, chrome);
        box([0, 0.245, 0.034], [0.131, 0.383, 0.114], 0x24477b, 0.026);
        box([0, 0.788, 0.078], [0.701, 0.433, 0.05], ebony, 0.025);
        box([0, 0.788, 0.101], [0.652, 0.387, 0.029], 0xb2cdd9, 0.014);
        for (const d of [-1, 1]) {
          box([0, 0.759 + 0.092 * d, 0.121], [0.293, 0.017, 0.015], cream);
          box([d * 0.141, 0.759, 0.121], [0.017, 0.191, 0.015], cream);
        }
        rim([0, 0.663, 0.276], 0.149, 0.016, coral);
        for (let j = 0; j < 12; j++) {
          const a = (j * tau) / 12;
          for (const d of [-1, 1])
            rod(
              [0.145 * Math.cos(a), 0.657, 0.276 + 0.145 * Math.sin(a)],
              [
                0.091 * Math.cos(a + d * 0.763),
                0.456,
                0.276 + 0.091 * Math.sin(a + d * 0.763),
              ],
              0.004,
              cream,
              0.004,
              4,
            );
        }
        rim([0, 0.453, 0.276], 0.092, 0.006, cream);
        basketball([0.213, 0.126, 0.241], 0.158, 0xf57b25, 0x54230e);
      });
      return;
    }
    if (i === 7) {
      for (const d of [-1, 1])
        frame([d * 0.166, 0, d * 0.108], [0, 0.926 - d * 0.092, 0], one, () =>
          shoe(false),
        );
      return;
    }
    if (i === 8) {
      turned(
        [
          [0, 0],
          [0.18, 0],
          [0.223, 0.025],
          [0.252, 0.32],
          [0.267, 0.339],
          [0.263, 0.369],
          [0.219, 0.37],
          [0.211, 0.3],
          [0, 0.303],
        ],
        cream,
      );
      rim([0, 0.322, 0], 0.251, 0.011, gold);
      disc([0, 0.341, 0], 0.233, 0.019, 0x533b2c);
      for (let j = 0; j < 14; j++) {
        const a = 2.39996 * j,
          h = 0.365 + 0.54 - j * 0.027,
          w = 0.123 + j * 0.022;
        frame(zero, [0, a, 0], one, () => {
          const mid = 0.351 + (h - 0.351) * 0.48;
          tube(
            [
              [0, 0.33, 0],
              [0.05, mid, 0],
              [w * 0.78, h, 0],
            ],
            0.008,
            0x386c38,
            7,
          );
          const angle = Math.atan2(h - mid, w * 0.87);
          ellipse(
            [w * 0.684, h - 0.031, 0],
            [0.217, 0.03, 0.086],
            j % 3 === 0 ? 0x89b839 : j % 2 ? 0x336c48 : 0x4e9851,
            [0.165, 0, angle],
            12,
          );
          rod(
            [
              w * 0.684 - 0.14 * Math.cos(angle),
              h - 0.031 - 0.14 * Math.sin(angle),
              0,
            ],
            [
              w * 0.684 + 0.2 * Math.cos(angle),
              h - 0.031 + 0.2 * Math.sin(angle),
              0,
            ],
            0.018,
            0x9ac34b,
            0.002,
          );
        });
      }
      return;
    }
    if (i === 9) {
      for (const d of [-1, 1]) {
        for (const a of [-1, 1])
          rod(
            [d * 0.373, 0, a * 0.146],
            [d * 0.364, 0.311, a * 0.118],
            0.028,
            ebony,
          );
        box([d * 0.365, 0.298, 0], [0.081, 0.04, 0.371], ebony, 0.014);
        rod(
          [d * 0.364, 0.286, -0.118],
          [d * 0.364, 0.663, -0.185],
          0.023,
          ebony,
        );
      }
      for (let j = -1; j <= 1; j++)
        box(
          [0, 0.35, j * 0.122],
          [1, 0.066, 0.112],
          j ? 0xc98748 : 0xdb9b56,
          0.016,
        );
      for (let j = 0; j < 2; j++)
        box(
          [0, 0.503 + j * 0.122, -0.166 - j * 0.022],
          [1, 0.11, 0.044],
          0xd69856,
          0.012,
          [-0.173, 0, 0],
        );
      box([0.206, 0.385, 0.036], [0.189, 0.022, 0.292], cloth(0x3a67c3), 0.011);
      box([0.206, 0.291, 0.18], [0.189, 0.193, 0.029], cloth(0x3a67c3), 0.013);
      for (const h of [0.221, 0.247])
        box([0.206, h, 0.195], [0.19, 0.014, 0.004], cream);
      return;
    }
    if (i === 10) {
      turned(
        [
          [0, 0],
          [0.146, 0],
          [0.183, 0.029],
          [0.183, 0.546],
          [0.153, 0.615],
          [0.136, 0.687],
          [0.12, 0.716],
          [0, 0.716],
        ],
        0x156e8a,
        [-0.191, 0, 0],
      );
      disc([-0.191, 0.736, 0], 0.16, 0.088, ebony);
      rim([-0.191, 0.687, 0], 0.139, 0.017, coral);
      disc([-0.191, 0.81, 0], 0.069, 0.074, coral);
      emblem([-0.191, 0.389, 0.182], 0.106, cream, coral);
      for (let j = 0; j < 3; j++) {
        box(
          [0.17, 0.064 + j * 0.122, 0],
          [0.418, 0.131, 0.331],
          cloth(j === 1 ? 0x416491 : cream),
          0.053,
        );
        box(
          [0.253, 0.064 + j * 0.122, 0.16],
          [0.043, 0.098, 0.012],
          cloth(j === 1 ? aqua : coral),
          0.006,
        );
      }
      return;
    }
    box([0, 0.29, 0], [0.76, 0.577, 0.738], red, 0.04);
    box([0, 0.638, 0], [0.812, 0.154, 0.792], 0xe94a49, 0.027);
    for (const d of [-1, 1]) {
      box([0, 0.298, d * 0.369], [0.127, 0.578, 0.021], gold, 0.008);
      box([d * 0.38, 0.298, 0], [0.021, 0.578, 0.127], gold, 0.008);
      tube(
        [
          [0, 0.721, 0],
          [d * 0.21, 0.89, 0.038],
          [d * 0.266, 0.818, 0.028],
          [d * 0.191, 0.754, 0],
          [0, 0.722, 0],
        ],
        0.045,
        glint,
      );
    }
    box([0, 0.647, 0], [0.129, 0.169, 0.804], gold, 0.009);
    box([0, 0.647, 0], [0.824, 0.169, 0.129], gold, 0.009);
    ellipse([0, 0.75, 0], [0.089, 0.095, 0.089], gold);
  }
  const id = Number.isInteger(index) && index >= 0 && index < 12 ? index : 0;
  if (kind === "trophy") trophy(id);
  else floor(id);
  const root = new THREE.Group();
  root.name = (kind === "trophy" ? trophyNames : floorNames)[id];
  for (const finish of ["metal", "fabric", "plastic"] as const) {
    const b = batches[finish];
    if (!b.pos.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(b.normals, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(b.colors, 3));
    g.setIndex(b.indices);
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      metalness: finish === "metal" ? 0.31 : 0.025,
      roughness:
        finish === "metal" ? 0.226 : finish === "plastic" ? 0.47 : 0.83,
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  const bounds = new THREE.Box3().setFromObject(root),
    center = bounds.getCenter(new THREE.Vector3()),
    size = bounds.getSize(new THREE.Vector3());
  const scale = 1 / Math.max(size.x, size.y, size.z);
  root.children.forEach((child) => {
    child.scale.setScalar(scale);
    child.position.set(
      -center.x * scale,
      -bounds.min.y * scale,
      -center.z * scale,
    );
  });
  return root;
}
