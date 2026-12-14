import * as THREE from "three";

// The face order is also the catalogue order. Skin colours are shared with the
// body at the seam under the jaw. No texture loader or DOM is needed here.
export const skinColors = [
  "#e6a276",
  "#8d4f32",
  "#f4b88f",
  "#d78a58",
  "#653923",
  "#f3c29b",
  "#c77b52",
  "#ad613c",
  "#f3b28a",
  "#74442d",
  "#eca578",
  "#b57954",
  "#e7a771",
  "#ffccaa",
  "#97573b",
];
export const faceNames = [
  "Thủ lĩnh",
  "Cười rạng rỡ",
  "Điềm tĩnh",
  "Tàn nhang",
  "Bản lĩnh",
  "Mắt cười",
  "Nháy mắt",
  "Râu quai nón",
  "Má hồng",
  "Chiến binh",
  "Quý ông",
  "Tinh nghịch",
  "Quyết tâm",
  "Mắt hổ phách",
  "Lạc quan",
];
export const hairNames = [
  "Chải lệch hạt dẻ",
  "Undercut đen",
  "Mái rèm nâu",
  "Xoăn mật ong",
  "Đầu đinh",
  "Rẽ ngôi bạch kim",
  "Xoăn xù",
  "Búi cao ánh đồng",
  "Tết sát da đầu",
  "Đuôi ngựa vàng",
  "Gai xanh biển",
  "Mohawk đỏ",
  "Tóc bob mun",
  "Gợn sóng tím",
  "Vuốt dựng tuyết",
];
export const hatNames = [
  "Lưỡi trai đỏ",
  "Lưỡi trai navy",
  "Snapback đội ngược",
  "Lưỡi trai xanh trời",
  "Lưỡi trai rêu",
  "Mũ len đại dương",
  "Mũ len quả bông",
  "Mũ vành tròn",
  "Băng đô trắng",
  "Băng đô đỏ",
  "Băng đô đen vàng",
  "Băng đô anh đào",
  "Nửa đầu bạc hà",
  "Nửa đầu tím",
  "Vương miện",
];
export const accessoryNames = [
  "Kính tròn",
  "Gọng vuông",
  "Kính phi công",
  "Kính gương băng",
  "Kính thể thao cam",
  "Kính mắt mèo",
  "Kính hồng khói",
  "Kính vàng đen",
  "Khẩu trang than",
  "Khẩu trang trắng",
  "Mặt nạ tia chớp",
  "Mặt nạ xanh",
  "Khăn ninja",
  "Mặt nạ hổ",
  "Mặt nạ tương lai",
];

const hairColors = [
  "#76422c",
  "#221c1e",
  "#40271f",
  "#af6430",
  "#332729",
  "#d3cabc",
  "#241c19",
  "#983d25",
  "#2a1c16",
  "#cd8b36",
  "#205596",
  "#b82029",
  "#242132",
  "#703783",
  "#ebeff7",
];
const hatColors = [
  "#c72d3b",
  "#192d5a",
  "#1a2134",
  "#45a4e4",
  "#2c5946",
  "#2c5785",
  "#cb2739",
  "#15928d",
  "#f7f1e4",
  "#ce1834",
  "#1e1c28",
  "#ed5986",
  "#20beaf",
  "#803aab",
  "#eea224",
];
const hatTrims = [
  "#fff3e3",
  "#f4c657",
  "#ff763b",
  "#fff9df",
  "#ffcb67",
  "#91bbdf",
  "#fff9ef",
  "#aafbe0",
  "#225daa",
  "#ffffff",
  "#f7c14a",
  "#fee3ec",
  "#103a54",
  "#fec3f8",
  "#fff399",
];
const { sin, cos, abs, sqrt, PI, pow, max, min, exp } = Math,
  TAU = PI * 2;
type V = [number, number, number];
const rgb = (c: string) => new THREE.Color(c);
type Paint = THREE.Color;
const shade = (c: Paint, k: number) => c.clone().multiplyScalar(k);
const sq = (v: number) => v * v;
const unit = (t: number) => min(1, max(0, t));
const ease = (x: number) => unit(x) ** 2 * (3 - 2 * unit(x));
const bell = (x: number) => exp(-sq(x));
const signed = (x: number, p: number) => Math.sign(x) * pow(abs(x), p);
type Sample = [number, number, number, Paint];

// Bake surfaces into a single vertex-colour mesh. V wraps only on tubes whose
// frames were explicitly closed. Everything belongs to the returned group.
class Surface {
  points: number[] = [];
  colors: number[] = [];
  faces: number[] = [];
  grid(
    n: number,
    m: number,
    fn: (u: number, v: number) => Sample,
    wrap = false,
    flip = false,
  ) {
    const base = this.points.length / 3,
      stride = n + (wrap ? 0 : 1);
    for (let j = 0; j <= m; j++)
      for (let i = 0; i < stride; i++) {
        const [x, y, z, c] = fn(i / n, j / m);
        this.points.push(x, y, z);
        this.colors.push(c.r, c.g, c.b);
        if (j < m && i < n) {
          const a = base + j * stride + i,
            b = base + j * stride + ((i + 1) % stride);
          if (flip)
            this.faces.push(a, a + stride, b, b, a + stride, b + stride);
          else this.faces.push(a, b, a + stride, b, b + stride, a + stride);
        }
      }
  }
  oval(center: V, scale: V, color: Paint, seg = 12, turn = 0) {
    this.grid(
      seg,
      Math.max(5, Math.floor(seg * 0.66)),
      (u, v) => {
        const a = TAU * u,
          t = (v - 0.5) * (PI - 0.0001);
        const x = sin(a) * cos(t) * scale[0],
          y = sin(t) * scale[1];
        return [
          center[0] + x * cos(turn) - y * sin(turn),
          center[1] + y * cos(turn) + x * sin(turn),
          center[2] + cos(a) * cos(t) * scale[2],
          color,
        ];
      },
      true,
    );
  }
  tube(
    at: (t: number) => V,
    radius: number | ((t: number) => number),
    color: Paint,
    subdivisions = 14,
    sides = 7,
    aspect = 1,
  ) {
    const rings: {
      center: THREE.Vector3;
      a: THREE.Vector3;
      b: THREE.Vector3;
    }[] = [];
    let prev = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i <= subdivisions; i++) {
      const t = i / subdivisions;
      const tangent = new THREE.Vector3(...at(min(1, t + 0.001)))
        .sub(new THREE.Vector3(...at(max(0, t - 0.001))))
        .normalize();
      if (abs(tangent.dot(prev)) > 0.999) prev.set(0, 1, 0);
      const a = new THREE.Vector3().crossVectors(prev, tangent).normalize();
      const b = new THREE.Vector3().crossVectors(tangent, a).normalize();
      prev = b;
      rings.push({ center: new THREE.Vector3(...at(t)), a, b });
    }
    this.grid(
      sides,
      subdivisions,
      (u, t) => {
        const { center, a, b } = rings[Math.round(t * subdivisions)];
        const r = typeof radius === "number" ? radius : radius(t);
        const p = center
          .clone()
          .addScaledVector(a, cos(u * TAU) * r)
          .addScaledVector(b, sin(u * TAU) * r * aspect);
        return [p.x, p.y, p.z, color];
      },
      true,
    );
  }
  path(
    points: V[],
    width: number | ((t: number) => number),
    c: Paint,
    n = 14,
    k = 7,
    depth = 1,
  ) {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
    );
    this.tube((t) => curve.getPoint(t).toArray() as V, width, c, n, k, depth);
  }
  mesh(name: string, roughness: number, metalness: number) {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(this.points, 3),
    );
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    g.setIndex(this.faces);
    g.computeVertexNormals();
    const object = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness,
        metalness,
      }),
    );
    object.name = name;
    object.castShadow = true;
    object.receiveShadow = true;
    return object;
  }
}

export function fanHead(
  face: number,
  hair: number,
  hat: number,
  eyes: number,
  mask: number,
): THREE.Group {
  if (!skinColors[face]) face = 0;
  if (!hairColors[hair]) hair = -1;
  if (!hatColors[hat]) hat = -1;
  const base = new Surface(),
    shine = new Surface();
  const skin = rgb(skinColors[face]),
    flushed = rgb("#ed7456"),
    coral = skin.clone().lerp(flushed, 0.25),
    fold = shade(coral, 0.64);
  const ink = rgb("#231921"),
    white = rgb("#fffaf2"),
    mouth = shade(skin, 0.2).lerp(rgb("#622227"), 0.4);
  const dark = rgb("#120f19"),
    brow = rgb(
      [
        "#4c271e",
        "#28191a",
        "#422419",
        "#65361c",
        "#27171a",
        "#462821",
        "#42271d",
        "#37231e",
        "#61362c",
        "#311f1c",
        "#543027",
        "#23191b",
        "#402822",
        "#5b3326",
        "#2c1e1b",
      ][face],
    );
  const dims = [
    1, 1.08, 0.94, 1.03, 0.99, 1.04, 0.96, 1.1, 1.08, 1.02, 0.92, 0.97, 1.12,
    0.94, 1.06,
  ][face];
  const eyeScale = [
    0.97, 1.06, 0.94, 1.03, 0.95, 1, 1.02, 0.96, 1.13, 0.93, 1, 1.08, 0.94,
    1.16, 1.02,
  ][face];
  const pitch = [
    0.038, 0.012, -0.003, 0.024, 0.045, -0.01, 0.015, 0.028, 0.003, 0.04, 0.016,
    0.021, 0.049, 0.015, -0.006,
  ][face];
  const tilt = [
    0.019, 0.018, 0.003, 0.009, 0.008, 0.023, 0.021, 0.008, 0.015, 0.005, 0.017,
    0.03, -0.006, 0.008, 0.024,
  ][face];
  const laugh = [1, 5, 11, 14].includes(face);
  const faceWidth = (y: number) =>
    (0.481 + 0.003 * (dims - 1) * 10) *
    pow(max(0.000001, 1 - pow(abs(y / 0.47), 2.48)), 1 / 2.48) *
    (1 - max(0, -y / 0.47) * (0.106 - (dims - 1) * 0.66));
  const radiusZ = (y: number) =>
    0.452 * pow(max(0.000001, 1 - pow(abs(y / 0.47), 2.32)), 1 / 2.32);
  const center = (y: number) => -0.018 - 0.018 * y;
  const depth = (x: number, y: number) => {
    const ax = abs(x),
      dx = ax - 0.18;
    const jaw =
      radiusZ(y) * pow(max(0, 1 - pow(abs(x / faceWidth(y)), 2.55)), 1 / 2.55);
    const socket = -0.019 * bell(dx / 0.107) * bell((y + 0.065) / 0.065);
    const cheek = 0.015 * bell((ax - 0.22) / 0.122) * bell((y + 0.19) / 0.078);
    const nose =
      0.057 * bell(x / (0.053 * dims)) * bell((y + 0.154) / 0.044) +
      0.015 * bell(x / 0.044) * bell((y + 0.097) / 0.073);
    return (
      center(y) +
      jaw +
      socket +
      cheek +
      nose +
      0.012 * bell(x / 0.141) * bell((y + 0.266) / 0.055)
    );
  };
  // Rounded cheeks and jaw, recessed eyes, and a continuous sculpted nose.
  base.grid(
    84,
    38,
    (u, v) => {
      const a = (u - 0.5) * TAU,
        y = 0.47 * sin((v - 0.5) * (PI - 0.0001));
      const x = faceWidth(y) * sin(a),
        front = cos(a) >= 0,
        ax = abs(x);
      const z = front ? depth(x, y) : center(y) + radiusZ(y) * cos(a);
      if (!front) return [x, y, z, skin];
      const blush =
        (face === 8 ? 0.49 : 0.2) *
        bell((ax - 0.238) / 0.104) *
        bell((y + 0.169) / 0.059);
      const shadeEye = bell((ax - 0.18) / 0.11) * bell((y + 0.038) / 0.061);
      const tip = bell(x / 0.052) * bell((y + 0.15) / 0.033);
      const chinShadow = ease((-y - 0.35) / 0.14);
      const c = skin
        .clone()
        .lerp(flushed, min(0.53, blush + 0.18 * tip))
        .multiplyScalar(1 - 0.21 * shadeEye - 0.05 * tip - 0.08 * chinShadow);
      return [x, y, z, c];
    },
    true,
  );
  for (const s of [-1, 1]) {
    base.oval(
      [s * 0.47, -0.069, -0.003],
      [0.085, 0.112, 0.065],
      skin,
      18,
      -s * 0.27,
    );
    base.oval(
      [s * 0.488, -0.069, 0.044],
      [0.049, 0.073, 0.02],
      fold,
      14,
      -s * 0.25,
    );
    base.oval([s * 0.482, -0.099, 0.057], [0.041, 0.044, 0.018], coral, 10);
    base.tube(
      (t) => [
        s * (0.471 + 0.04 * sin(t * 2.65)),
        -0.041 + 0.032 * cos(t * 2.65),
        0.067,
      ],
      (t) => 0.009 * sin(PI * t) + 0.002,
      skin,
      9,
      5,
    );
  }
  const surfaceLine = (
    xy: (t: number) => [number, number],
    z: number,
    r: number | ((t: number) => number),
    color: Paint,
    n = 14,
    ratio = 0.63,
  ) => {
    base.tube(
      (t) => {
        const [x, y] = xy(t);
        return [x, y, depth(x, y) + z];
      },
      r,
      color,
      n,
      7,
      ratio,
    );
  };
  const ends = (t: number) => pow(max(0, sin(t * PI)), 0.4);
  const smile = (t: number): [number, number] => [
    (t - 0.5) * (laugh ? 0.253 : 0.215),
    -0.279 +
      tilt * sq(2 * t - 1) +
      (face === 0 || face === 11 ? 0.024 * (t - 0.5) : 0),
  ];
  if (laugh) {
    const gap = face === 1 ? 0.077 : face === 14 ? 0.06 : 0.041;
    for (const teeth of [false, true]) {
      base.grid(26, 5, (u, v) => {
        const t = teeth ? 0.061 + u * 0.878 : u,
          [x, sy] = smile(t);
        const y =
          sy +
          0.017 -
          (teeth ? 0.004 : 0) -
          (1 - v) * gap * pow(sin(PI * t), 0.76) * (teeth ? 0.45 : 1);
        return [
          x,
          y,
          depth(x, y) + (teeth ? 0.005 : 0.002),
          teeth ? white : mouth,
        ];
      });
    }
  } else {
    surfaceLine(smile, 0.002, (t) => 0.009 * ends(t) + 0.001, mouth, 21);
    surfaceLine(
      (t) => {
        const [x, y] = smile(0.31 + t * 0.38);
        return [x, y - 0.017];
      },
      0.002,
      (t) => 0.006 * ends(t),
      shade(coral, 1.04),
      10,
    );
  }
  if (face === 7 || face === 10) {
    for (const s of [-1, 1]) {
      surfaceLine(
        (t) => [
          s * (0.005 + t * 0.144),
          -0.241 + 0.007 * sin(PI * t) - 0.015 * t,
        ],
        0.006,
        (t) => 0.021 * (1 - t * 0.7) * ends(t) + 0.002,
        brow,
      );
      if (face === 7)
        surfaceLine(
          (t) => [
            s * (0.39 * pow(1 - t, 0.67)),
            -0.139 - 0.267 * sin(t * 1.57),
          ],
          0.002,
          (t) => 0.038 * (0.28 + t * 0.72),
          shade(brow, 0.79),
          23,
        );
    }
    if (face === 10)
      surfaceLine(
        (t) => [(t - 0.5) * 0.103, -0.349 - 0.006 * sin(PI * t)],
        0.004,
        (t) => 0.016 * ends(t),
        brow,
      );
  }
  for (const s of [-1, 1]) {
    const ex = s * (0.176 + (dims - 1) * 0.026),
      ey = -0.072 + (face === 13 ? 0.008 : 0);
    const w = 0.074 * eyeScale,
      h = 0.048 * eyeScale;
    const lid = (x: number, top: boolean) =>
      (top ? 0.9 : -1.03) * h * sqrt(max(0, 1 - x * x)) + 0.003 * x;
    const wink = face === 5 || (face === 6 && s > 0);
    if (wink) {
      surfaceLine(
        (t) => [ex + s * w * (2 * t - 1), ey - 0.012 + 0.034 * sin(t * PI)],
        0.006,
        (t) => 0.012 * ends(t),
        ink,
      );
    } else {
      // Sclera and iris conform to the socket and share a curved upper lid.
      const eyeZ = (x: number, y: number) =>
        depth(x, y) +
        0.0035 +
        0.019 * max(0, 1 - sq((x - ex) / w) - sq((y - ey) / h));
      base.grid(24, 10, (u, v) => {
        const a = sin((u - 0.5) * PI),
          x = ex + w * a;
        const y = ey + lid(a * s, false) * (1 - v) + lid(a * s, true) * v;
        return [x, y, eyeZ(x, y), shade(white, 1 - 0.19 * v * v)];
      });
      const pupilX = ex - s * 0.007 + (face === 11 ? 0.017 : 0);
      const iris = rgb(
        [
          "#74412d",
          "#4a2b1c",
          "#355a56",
          "#774524",
          "#563326",
          "#5f432c",
          "#4d3938",
          "#713b1b",
          "#914a32",
          "#774a2c",
          "#325168",
          "#7e573b",
          "#6d381e",
          "#ac7127",
          "#50312a",
        ][face],
      );
      const disc = (
        radius: number,
        dz: number,
        colour: Paint,
        x0: number,
        y0: number,
        gradient = false,
      ) => {
        shine.grid(
          22,
          3,
          (u, v) => {
            const x = x0 + radius * cos(TAU * u) * v;
            const y = y0 + radius * sin(TAU * u) * v;
            return [
              x,
              y,
              eyeZ(x, y) + dz,
              gradient
                ? shade(colour, (1 - v ** 7 * 0.59) * (1 - 0.41 * sin(TAU * u)))
                : colour,
            ];
          },
          true,
          true,
        );
      };
      disc(0.041 * eyeScale, 0.0017, iris, pupilX, ey, true);
      disc(0.028 * eyeScale, 0.003, dark, pupilX, ey);
      disc(0.0105, 0.0049, rgb("#ffffff"), pupilX - 0.012, ey + 0.014);
      disc(0.004, 0.005, white, pupilX + 0.014, ey - 0.017);
      surfaceLine(
        (t) => [ex + s * w * (2 * t - 1), ey + lid(t * 2 - 1, true)],
        0.005,
        (t) => 0.0077 * ends(t) + 0.001,
        ink,
        19,
      );
      if (face === 8 || face === 13)
        surfaceLine(
          (t) => [
            ex + s * (w - 0.024 + 0.052 * t),
            ey + 0.031 - 0.009 * sin(t * PI) + 0.018 * t,
          ],
          0.004,
          (t) => 0.006 * sin(PI * t),
          brow,
        );
    }
    const arch =
      face === 6 && s < 0 ? 0.035 : face === 0 && s === 1 ? 0.005 : 0;
    const bw = [0, 4, 7, 9, 12].includes(face) ? 0.026 : 0.018;
    surfaceLine(
      (t) => [
        s * (0.073 + 0.217 * t),
        0.039 +
          arch +
          pitch * (t - 0.42) * 1.62 +
          0.024 * sin(PI * t) -
          0.015 * t ** 6,
      ],
      0.007,
      (t) => bw * (0.39 + 0.61 * min(1, t * 9)) * (1 - 0.8 * t ** 3),
      brow,
      20,
      0.57,
    );
    if (face === 3 || face === 8)
      for (const [a, b] of [
        [0.155, -0.16],
        [0.202, -0.179],
        [0.235, -0.149],
        [0.257, -0.187],
        [0.282, -0.169],
      ]) {
        base.oval(
          [a * s, b, depth(a * s, b) + 0.001],
          [0.008, 0.007, 0.004],
          shade(fold, 0.78),
          7,
        );
      }
    if (face === 9)
      surfaceLine(
        (t) => [s * (0.112 + t * 0.182), -0.174 - 0.01 * sin(PI * t)],
        0.004,
        (t) => 0.016 * ends(t) + 0.007,
        rgb("#2d2f3b"),
      );
  }
  // Fitted underlay follows the skull. Hats remove the crown locks; bands
  // keep the locks but move the exposed hairline above the band.
  const covered = hat >= 0 && hat <= 7,
    band = hat >= 8;
  const hairFrom = base.points.length;
  const scalp = (
    a: number,
    y: number,
    r: number = 0.502,
    H: number = 0.504,
  ): V => {
    const f = pow(max(0.000001, 1 - pow(abs(y / H), 2.57)), 1 / 2.57);
    return [
      r * f * signed(sin(a), 0.8),
      y,
      center(y) + (r - 0.026) * f * signed(cos(a), cos(a) > 0 ? 0.8 : 1),
    ];
  };
  const rim = (a: number) => {
    const front = cos(a),
      rise = ease((front - 0.38) / 0.39);
    return (
      -0.215 +
      0.19 * ease((front + 0.78) / 0.65) +
      rise * ((band ? 0.184 : 0.207) + 0.023 * sq(sin(a) * 1.6)) -
      0.051 * bell((front - 0.43) / 0.078)
    );
  };
  if (hair >= 0) {
    const hc = rgb(hairColors[hair]);
    base.grid(
      52,
      14,
      (u, v) => {
        const a = TAU * u,
          y = rim(a) + (0.504 - rim(a)) * sin((v * PI) / 2);
        return [
          ...scalp(a, y, 0.5 + 0.012 * v),
          shade(hc, (0.73 + v * 0.22) * (1 - 0.05 * cos(a * 21))),
        ];
      },
      true,
    );
    base.grid(
      52,
      2,
      (u, v) => {
        const a = u * TAU;
        return [
          ...scalp(a, rim(a) - 0.008 * sin(PI * v), 0.432 + v * 0.068),
          shade(hc, 0.64 + 0.17 * v),
        ];
      },
      true,
    );
    if (!covered) {
      const lock = (pts: V[], thick: number, i: number) => {
        const c = shade(hc, 0.82 + (i % 4) * 0.08);
        const wide = (t: number) =>
          0.003 + thick * pow(max(0, sin(t * PI)), 0.52);
        base.path(pts, wide, c, 12, 8);
        const ridge = pts.map(([x, y, z], j): V => {
          const offset = 0.93 * wide(j / (pts.length - 1));
          return [
            x + offset * x * 1.5,
            y + offset * (y > 0.38 ? 1 : 0.34),
            z + offset * (z > 0 ? 0.76 : -0.4),
          ];
        });
        base.path(
          ridge,
          (t) => 0.0018 + 0.008 * sin(PI * t),
          shade(c, 1.24),
          12,
          5,
        );
      };
      const y0 = band ? 0.249 : 0.176;
      if ([0, 1, 10, 13, 14].includes(hair)) {
        const q = hair === 1 ? 0.04 : hair === 13 ? -0.18 : 0.145;
        for (let i = 0; i < 9; i++) {
          const t = (i - 4) / 4,
            x = t * 0.374,
            z = 0.435 - 0.113 * abs(t) ** 2;
          const h = 0.514 - 0.128 * t * t;
          lock(
            [
              [x, y0 + 0.016 * sin(i * 3), z],
              [x + 0.028, y0 + 0.098, z + 0.005],
              [x + q * 0.63, h - 0.103, z * 0.8],
              [x + q, h + 0.027, z * 0.35],
              [x + q * 0.78, h - 0.015, -0.112],
              [x * 0.98, h - 0.17, -0.32],
            ],
            0.076,
            i,
          );
        }
        if (hair === 10 || hair === 14)
          for (let i = -3; i <= 3; i++)
            lock(
              [
                [i * 0.1, 0.294, 0.329],
                [i * 0.116, 0.466, 0.27],
                [i * 0.143 + 0.061, 0.66 - 0.032 * abs(i), 0.179],
              ],
              0.079,
              i + 3,
            );
      } else if (hair === 2 || hair === 5 || hair === 12) {
        for (const s of [-1, 1])
          for (let i = 0; i < 6; i++) {
            const t = i / 5;
            lock(
              [
                [s * 0.008, 0.37 + 0.122 * t, 0.387 - 0.4 * t],
                [s * 0.16, 0.389 + 0.087 * t, 0.39 - 0.41 * t],
                [s * 0.336, 0.297 + 0.07 * t, 0.327 - 0.39 * t],
                [s * (0.408 + 0.075 * t), 0.182, 0.234 - 0.35 * t],
                [
                  s * (0.377 + 0.088 * t),
                  band ? 0.241 : hair === 2 ? 0.115 : 0.018,
                  0.227 - 0.357 * t,
                ],
              ],
              0.062,
              i,
            );
          }
        if (hair === 12)
          for (let i = 0; i < 19; i++) {
            const a = 1.22 + (i * (TAU - 2.44)) / 18;
            lock(
              [
                scalp(a, 0.31),
                scalp(a, 0.085, 0.532),
                scalp(a, -0.205, 0.565),
                scalp(a, -0.41, 0.767),
              ],
              0.081,
              i,
            );
          }
      } else if (hair === 3 || hair === 6) {
        for (let i = 0; i < 56; i++) {
          const a = i * 2.39996,
            y = 0.063 + (0.447 * i) / 56;
          const s = (hair === 6 ? 0.126 : 0.088) * (0.86 + 0.16 * cos(i * 3));
          const p = scalp(a, max(y, rim(a) + s * 0.68), 0.524, 0.534);
          base.oval(p, [s, s * 0.99, s], shade(hc, 0.89 + 0.18 * sin(i)), 9);
        }
      } else if (hair === 7 || hair === 9) {
        for (let i = 0; i < 13; i++) {
          const a = (i * TAU) / 13;
          lock(
            [
              scalp(a, rim(a) + 0.006),
              scalp(a, 0.327),
              scalp(a, 0.439),
              [0, 0.41, -0.281],
            ],
            0.043,
            i,
          );
        }
        base.oval([0, 0.431, -0.316], [0.168, 0.169, 0.18], hc, 17);
        if (hair === 9)
          for (let i = -2; i <= 2; i++)
            lock(
              [
                [0, 0.453, -0.337],
                [i * 0.04, 0.34, -0.496],
                [i * 0.064, 0.058, -0.541],
                [i * 0.058 - 0.088, -0.261, -0.543],
              ],
              0.079,
              i + 3,
            );
      } else if (hair === 8) {
        for (let i = -4; i <= 4; i++) {
          const x = i * 0.092;
          for (let j = 0; j < 15; j++) {
            const a = 0.44 + j * 0.184,
              f = sqrt(1 - sq(x / 0.558));
            base.oval(
              [x, 0.52 * f * sin(a), 0.507 * f * cos(a) - 0.02],
              [0.042, 0.053, 0.054],
              shade(hc, j % 2 ? 0.94 : 1.19),
              8,
            );
          }
        }
      } else if (hair === 11) {
        for (let i = 0; i < 12; i++) {
          const a = 0.514 + i * 0.218;
          lock(
            [
              [0, 0.387 * sin(a), 0.389 * cos(a)],
              [0, 0.519 * sin(a), 0.53 * cos(a)],
              [0, 0.698 * sin(a + 0.15), 0.602 * cos(a + 0.15)],
            ],
            0.079,
            i,
          );
        }
      } else
        for (const s of [-1, 1])
          for (let i = 0; i < 2; i++)
            base.tube(
              (t) =>
                scalp(
                  s * (1.01 + 0.51 * t),
                  0.036 + i * 0.028 + 0.091 * t,
                  0.507,
                ),
              (t) => 0.007 * ends(t),
              coral,
              9,
              5,
            );
    }
  }
  if (hat >= 0) {
    const c = rgb(hatColors[hat]),
      trim = rgb(hatTrims[hat]),
      knit = hat === 5 || hat === 6,
      crown = hat === 14;
    const bot = crown ? 0.218 : knit ? 0.132 : 0.115,
      top = bot + (crown ? 0.083 : knit ? 0.116 : 0.088);
    const radius = crown ? 0.573 : knit ? 0.561 : 0.546;
    const H = knit ? 0.619 : 0.563;
    // Compress exposed locks into the exact contact surface under the rim.
    // The silhouette recovers a few centimetres above/below it.
    if (band)
      for (let i = hairFrom; i < base.points.length; i += 3) {
        const y = base.points[i + 1],
          hi = crown ? 0.441 : top,
          lo = bot - 0.008;
        const amount =
          ease((y - lo + 0.052) / 0.052) * ease((hi + 0.07 - y) / 0.07);
        if (amount <= 0) continue;
        const x = base.points[i],
          z = base.points[i + 2] - center(y);
        const f = pow(max(0.000001, 1 - pow(abs(y / H), 2.57)), 1 / 2.57);
        const r = (radius - 0.037) * f,
          rz = r - 0.03;
        const q = pow(pow(abs(x) / r, 2.5) + pow(abs(z) / rz, 2.5), 0.4);
        if (q > 1) {
          const k = 1 - amount * (1 - 1 / q);
          base.points[i] = x * k;
          base.points[i + 2] = z * k + center(y);
        }
      }
    const ring = (r: number, lo: number, hi: number, col: Paint) => {
      base.grid(
        52,
        3,
        (u, v) => [...scalp(u * TAU, lo + (hi - lo) * v, r, H), col],
        true,
      );
    };
    ring(radius, bot, top, c);
    for (const y of [bot, top])
      base.grid(
        52,
        2,
        (u, v) => [
          ...scalp(TAU * u, y, radius - 0.142 * (1 - v), H),
          shade(c, 0.8),
        ],
        true,
        y === bot,
      );
    for (const y of [bot, top])
      base.tube(
        (t) => scalp(t * TAU, y, radius, H),
        0.012,
        shade(c, 0.9),
        46,
        6,
      );
    if (covered) {
      base.grid(
        48,
        14,
        (u, v) => {
          const y = bot + 0.028 + (H - bot - 0.028) * sin((v * PI) / 2);
          return [
            ...scalp(u * TAU, y, radius - 0.012, H),
            shade(c, 0.98 - 0.06 * cos(u * TAU * 6)),
          ];
        },
        true,
      );
      if (knit) {
        for (let i = 0; i < 42; i++)
          base.tube(
            (t) => scalp((i * TAU) / 42, bot + (top - bot) * t, radius, H),
            0.008,
            shade(c, 1.12),
            4,
            5,
          );
        if (hat === 6)
          base.oval([0, 0.648, -0.027], [0.084, 0.082, 0.09], trim, 13);
      } else {
        base.oval([0, H, -0.023], [0.044, 0.024, 0.045], c, 12);
        for (let i = 0; i < 6; i++)
          base.tube(
            (t) =>
              scalp(
                ((i + 0.5) * TAU) / 6,
                top + (H - top) * sin((t * PI) / 2),
                radius - 0.009,
                H,
              ),
            0.005,
            shade(c, 0.7),
            16,
            5,
          );
      }
    }
    if (hat === 7) {
      base.grid(
        48,
        4,
        (u, v) => [
          ...scalp(u * TAU, bot - 0.066 * (1 - v), 0.659 - 0.135 * v, H),
          v < 0.2 ? trim : c,
        ],
        true,
      );
    } else if (hat <= 4 || hat === 12 || hat === 13) {
      const back = hat === 2 ? -1 : 1;
      const bill = (t: number, q: number): V => {
        const a = t * PI;
        return [
          back * 0.421 * cos(a),
          bot + 0.048 - 0.076 * sq(cos(a)) - 0.055 * q * sin(a),
          -0.02 + back * (0.233 + (0.219 + 0.311 * q) * sin(a)),
        ];
      };
      for (const d of [0, 0.025])
        base.grid(
          28,
          3,
          (u, v) => {
            const [x, y, z] = bill(u, v);
            return [x, y - d, z, d ? shade(c, 0.6) : c];
          },
          false,
          d !== 0,
        );
      base.grid(
        28,
        2,
        (u, v) => {
          const [x, y, z] = bill(u, 1);
          return [x, y - 0.025 * v, z, v === 0 ? trim : c];
        },
        false,
        false,
      );
    } else if (crown) {
      shine.grid(
        64,
        4,
        (u, v) => {
          const a = u * TAU,
            h = 0.149 * (0.55 + 0.45 * cos(a * 8));
          return [
            ...scalp(a, top + v * h, radius + 0.107 * v, H),
            shade(c, 1 + v * 0.2),
          ];
        },
        true,
      );
      for (let i = 0; i < 8; i++)
        shine.oval(
          scalp((i * TAU) / 8, top + 0.149, radius + 0.107, H),
          [0.021, 0.021, 0.021],
          trim,
        );
      shine.oval([0, 0.297, 0.454], [0.038, 0.055, 0.031], rgb("#df2952"));
    } else if (!knit) {
      ring(radius + 0.002, bot + 0.012, bot + 0.025, trim);
      if (hat === 11)
        for (const s of [-1, 1])
          base.oval(
            [-0.506 + s * 0.041, 0.211 + s * 0.022, 0.108],
            [0.055, 0.095, 0.05],
            c,
            11,
            -0.52 * s,
          );
    }
    if (!crown) {
      const r = knit ? 0.031 : covered ? 0.051 : 0.026,
        y = covered && !knit ? 0.296 : (top + bot) / 2;
      const mark = (a: number): V => [
        r * cos(a),
        y + r * sin(a),
        scalp(0, y + r * sin(a), radius, H)[2] + 0.009,
      ];
      base.tube((t) => mark(0.61 + 5.08 * t), r * 0.25, trim, 17, 7);
      const logodot = mark(5.72);
      logodot[0] += r * 0.52;
      logodot[1] -= r * 0.2;
      base.oval(logodot, [r * 0.22, r * 0.22, r * 0.22], trim, 9);
    }
  }
  if (eyes >= 0 && eyes < 8) {
    const c = rgb(
      [
        "#43342b",
        "#1b1a25",
        "#df9a35",
        "#96e1f9",
        "#ee5928",
        "#75204c",
        "#fc9fa9",
        "#f7b635",
      ][eyes],
    );
    const lens = rgb(
      [
        "#ddecff",
        "#ecffff",
        "#182438",
        "#176f95",
        "#531635",
        "#421323",
        "#b0396e",
        "#18182d",
      ][eyes],
    );
    const e = eyes === 1 ? 0.53 : eyes === 4 || eyes === 3 ? 0.69 : 1,
      w = eyes === 0 ? 0.103 : eyes === 4 ? 0.159 : 0.138;
    const h = eyes === 4 ? 0.072 : eyes === 1 ? 0.085 : 0.094;
    for (const s of [-1, 1]) {
      const glass = (t: number, r: number): V => {
        const u = signed(cos(t * TAU), e) * r,
          v = signed(sin(t * TAU), e) * r;
        const x = s * (0.178 + u * w),
          y =
            -0.063 +
            h * v +
            (eyes === 5 ? 0.039 * max(0, u) : eyes === 2 ? 0.015 * u : 0);
        return [x, y, 0.507 - 0.39 * sq(x) - 0.014 * r * r];
      };
      if (eyes > 1)
        shine.grid(
          28,
          4,
          (u, v) => {
            const xyz = glass(u, v);
            return [...xyz, shade(lens, 1.2 + 0.4 * sin(u * TAU) * v)];
          },
          true,
          s > 0,
        );
      shine.tube(
        (t) => glass(t, 1),
        eyes === 0 || eyes === 2 ? 0.008 : 0.015,
        c,
        32,
        7,
      );
      if (eyes > 1)
        shine.tube(
          (t) => glass(s > 0 ? 0.3 + t * 0.075 : 0.125 + t * 0.074, 0.72),
          (t) => 0.005 * ends(t),
          shade(white, 0.66),
          8,
          5,
        );
      base.path(
        [
          glass(0.038, 1),
          [s * 0.39, -0.021, 0.366],
          [s * 0.478, 0.003, 0.209],
          [s * 0.497, 0.011, 0.038],
          [s * 0.504, -0.034, -0.09],
        ],
        0.013,
        c,
      );
    }
    shine.tube(
      (t) => [(t - 0.5) * (0.362 - 2 * w), -0.05 + 0.019 * sin(PI * t), 0.491],
      0.012,
      c,
      12,
    );
  }
  if (mask >= 8 && mask <= 14) {
    const m = mask - 8;
    const c = rgb(
      [
        "#2c303d",
        "#eaf3f3",
        "#bd1c33",
        "#215abb",
        "#171423",
        "#f09033",
        "#313349",
      ][m],
    );
    const stripe = rgb(
      [
        "#5c657a",
        "#a3c6d4",
        "#fff23c",
        "#95ebff",
        "#ad43a9",
        "#231922",
        "#20fde7",
      ][m],
    );
    const cloth = (u: number, v: number, raise = 0): V => {
      const t = 2 * u - 1,
        x = t * (0.311 + 0.054 * v);
      const top = -0.188 + 0.056 * bell(x / 0.075),
        low = -0.417 + 0.111 * sq(t);
      const y = top * v + low * (1 - v);
      return [
        x,
        y,
        depth(x, y) +
          0.019 +
          (0.027 + 0.019 * (1 - v)) * bell(x / 0.091) +
          raise,
      ];
    };
    base.grid(34, 10, (u, v) => [
      ...cloth(u, v),
      shade(c, 0.97 - 0.19 * sq(u * 2 - 1) + 0.04 * cos(PI * v * 6)),
    ]);
    for (const y of [0, 1])
      base.tube((t) => cloth(t, y), 0.007, shade(c, 0.77), 26, 6);
    for (const s of [-1, 1]) {
      const edge = s < 0 ? 0 : 1;
      for (const v of [0.12, 0.85])
        base.path(
          [
            cloth(edge, v),
            [s * 0.437, -0.22 + 0.091 * v, 0.191],
            [s * 0.479, -0.168 + 0.15 * v, 0.068],
            [s * 0.482, -0.081, -0.051],
          ],
          0.009,
          c,
          10,
          5,
        );
      if (m >= 2)
        for (let i = 0; i < (m === 6 ? 3 : 2); i++) {
          base.tube(
            (t) =>
              cloth(
                0.5 + s * (0.091 + 0.348 * t),
                0.18 +
                  i * 0.179 +
                  (m === 2 || m === 3 ? 0.25 : 0.12) * t +
                  0.17 * sin(PI * t * (m === 2 ? 2 : 1)),
                0.005,
              ),
            (t) => 0.009 * ends(t) + 0.002,
            stripe,
            16,
            6,
          );
        }
    }
    if (m < 2)
      for (let i = 1; i < 4; i++)
        base.tube(
          (t) => cloth(0.079 + 0.842 * t, i / 4, 0.003),
          0.004,
          stripe,
          22,
          5,
        );
  }
  const group = new THREE.Group();
  group.name = "FanHead";
  group.add(base.mesh("Vinyl", 0.59, 0.012));
  if (shine.faces.length) group.add(shine.mesh("Glaze", 0.23, 0.12));
  return group;
}
