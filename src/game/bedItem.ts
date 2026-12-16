import * as THREE from "three";
import { JAVA_BED_TEXTURE } from "./art/javaRefinements.generated";
import { decodePng } from "./art/miniPng";
let bedImage: ReturnType<typeof decodePng> | null = null,
  bedTexture: THREE.DataTexture | null = null;
function image() {
  return (bedImage ??= decodePng(JAVA_BED_TEXTURE));
}
/** A separate texture: the 256px terrain atlas has NO spare 64px square. */
export function createBedItemMaterial() {
  if (!bedTexture) {
    const i = image();
    bedTexture = new THREE.DataTexture(i.data, i.width, i.height);
    bedTexture.colorSpace = THREE.SRGBColorSpace;
    bedTexture.magFilter = bedTexture.minFilter = THREE.NearestFilter;
    bedTexture.needsUpdate = true;
  }
  return new THREE.MeshBasicMaterial({ map: bedTexture, vertexColors: true });
}

// Java BedModel: two 16×16×6 mattress pieces and four 3px legs.
export const BED_ITEM_PARTS = [
  { box: [0, 3, 0, 16, 9, 16], uv: [0, 0] },
  { box: [0, 3, 16, 16, 9, 32], uv: [0, 22] },
  { box: [0, 0, 0, 3, 3, 3], uv: [50, 0] },
  { box: [13, 0, 0, 16, 3, 3], uv: [50, 6] },
  { box: [0, 0, 29, 3, 3, 32], uv: [50, 12] },
  { box: [13, 0, 29, 16, 3, 32], uv: [50, 18] },
];
export function bedItemFaces() {
  const faces: { points: number[][]; uv: number[]; shade: number }[] = [];
  for (const {
    box: [x0, y0, z0, x1, y1, z1],
    uv: [u, v],
  } of BED_ITEM_PARTS) {
    const leg = y1 === 3,
      w = x1 - x0,
      h = y1 - y0,
      d = z1 - z0;
    const rects = leg
      ? [
          [u + d + w, v + d, d, h],
          [u, v + d, d, h],
          [u + d, v, w, d],
          [u + d + w, v, w, d],
          [u + d, v + d, w, h],
          [u + d + w + d, v + d, w, h],
        ]
      : [
          [u, v + 6, 6, 16],
          [u + 22, v + 6, 6, 16],
          [u + 6, v + 6, 16, 16],
          [u + 28, v + 6, 16, 16],
          [u + 6, v, 16, 6],
          [u + 6, v + 22 - 6, 16, 6],
        ];
    const points = [
      [
        [x1, y1, z1],
        [x1, y1, z0],
        [x1, y0, z1],
        [x1, y0, z0],
      ],
      [
        [x0, y1, z0],
        [x0, y1, z1],
        [x0, y0, z0],
        [x0, y0, z1],
      ],
      [
        [x0, y1, z0],
        [x1, y1, z0],
        [x0, y1, z1],
        [x1, y1, z1],
      ],
      [
        [x0, y0, z1],
        [x1, y0, z1],
        [x0, y0, z0],
        [x1, y0, z0],
      ],
      [
        [x0, y1, z1],
        [x1, y1, z1],
        [x0, y0, z1],
        [x1, y0, z1],
      ],
      [
        [x1, y1, z0],
        [x0, y1, z0],
        [x1, y0, z0],
        [x0, y0, z0],
      ],
    ];
    points.forEach((p, i) =>
      faces.push({
        points: p,
        uv: rects[i],
        shade: [0.65, 0.65, 1, 0.5, 0.8, 0.8][i],
      }),
    );
  }
  return faces;
}
export function bedItemGeometry(): THREE.BufferGeometry {
  const pos: number[] = [],
    uv: number[] = [],
    colors: number[] = [];
  for (const face of bedItemFaces())
    for (const i of [0, 2, 1, 2, 3, 1]) {
      const p = face.points[i];
      pos.push(p[0] / 16 - 0.5, p[1] / 16 - 9 / 32, p[2] / 16 - 1);
      const [u, v, w, h] = face.uv;
      uv.push((u + (i % 2) * w) / 64, (v + (i >= 2 ? h : 0)) / 64);
      colors.push(face.shade ** 2, face.shade ** 2, face.shade ** 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}
export function drawBedIcon(
  ctx: CanvasRenderingContext2D,
  _atlas: HTMLCanvasElement,
) {
  // Crisp isometric 3D Minecraft Red Bed icon (white pillow at head, red blanket, oak base & legs)
  const proj = (x: number, y: number, z: number): [number, number] => [
    24 + (x - z * 0.72) * 1.15 - 1,
    34 + (x + z * 0.72) * 0.54 - y * 1.35 - 7,
  ];
  const quad = (pts: [number, number, number][], fill: string) => {
    const p = pts.map(([x, y, z]) => proj(x, y, z));
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const box = (
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    top: string, front: string, right: string,
  ) => {
    // +Z front face
    quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], front);
    // +X right face
    quad([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], right);
    // +Y top face
    quad([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], top);
  };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // 4 wooden legs (back-to-front)
  for (const [lx, lz] of [[0, 0], [13, 0], [0, 23], [13, 23]] as [number, number][]) {
    box(lx, 0, lz, lx + 3, 3.5, lz + 3, '#b98d56', '#946d3d', '#73532c');
  }
  // Oak mattress frame underneath
  box(0, 3, 0, 16, 5.2, 26, '#c2975f', '#9c7542', '#7a5930');
  // Head pillow section (white wool, z=0..8)
  box(0, 5, 0, 16, 9.5, 8, '#f4f4f6', '#d8d8de', '#babac4');
  // Raised white pillow cushion
  box(1.5, 9.2, 1, 14.5, 10.6, 6.5, '#ffffff', '#e6e6ec', '#cccdd6');
  // Crimson blanket section (z=8..26)
  box(0, 5, 8, 16, 9.5, 26, '#d1342c', '#a82620', '#841c17');
  // Subtle quilt fold highlight
  quad([[0, 9.55, 8], [16, 9.55, 8], [16, 9.55, 10.5], [0, 9.55, 10.5]], '#e64940');
}
