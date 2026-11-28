// Draws Lázaro's app icon, Android adaptive foreground and splash mark from the robot's own
// geometry (hardware/params.toml numbers, as in src/features/twin/logic/geometry.ts): the side
// view, standing, arm raised — "levántate". No image libraries: a tiny rasteriser + PNG encoder.
//
//   pnpm icons      → assets/images/{icon,adaptive-icon,splash-icon}.png
//
// Colours are the theme's (src/ui/theme.ts palette): graphite ground, frost body, periwinkle arm,
// sea-glass joints. Keep them in sync by hand if the palette changes.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const GRAPHITE = [0x0a, 0x0d, 0x10, 255];
const SEAM = [0x34, 0x41, 0x4c, 255];
const FROST = [0xa2, 0xaf, 0xb8, 255];
const PERI = [0xa3, 0xb4, 0xff, 255];
const GLASS = [0x5f, 0xe3, 0xc4, 255];

// ---------------------------------------------------------------- geometry (mm, base frame)
const rad = (deg) => (deg * Math.PI) / 180;
const rot = (p, a) => ({ x: p.x * Math.cos(a) + p.z * Math.sin(a), z: -p.x * Math.sin(a) + p.z * Math.cos(a) });
const add = (a, b) => ({ x: a.x + b.x, z: a.z + b.z });

function robot(j1Deg, j2Deg) {
  const a1 = rad(j1Deg);
  const a2 = a1 + rad(j2Deg);
  const j1 = { x: 0, z: 30 };
  const j2 = add(j1, rot({ x: 0, z: 40 }, a1));
  return [
    { kind: 'rect', c: { x: 0, z: 2 }, w: 50, h: 4, a: 0, color: FROST },
    { kind: 'rect', c: { x: 0, z: 17.4 }, w: 12.2, h: 22.8, a: 0, color: FROST },
    { kind: 'rect', c: add(j1, rot({ x: 0, z: 22 }, a1)), w: 14, h: 52, a: a1, color: FROST },
    { kind: 'rect', c: add(j2, rot({ x: 0, z: 47 }, a2)), w: 10, h: 110, a: a2, color: PERI },
    { kind: 'circle', c: j1, r: 4.2, color: GLASS },
    { kind: 'circle', c: j2, r: 4.2, color: GLASS },
  ];
}

function inside(s, p) {
  if (s.kind === 'circle') return (p.x - s.c.x) ** 2 + (p.z - s.c.z) ** 2 <= s.r * s.r;
  const l = rot({ x: p.x - s.c.x, z: p.z - s.c.z }, -s.a);
  return Math.abs(l.x) <= s.w / 2 && Math.abs(l.z) <= s.h / 2;
}

// ---------------------------------------------------------------- raster
function render({ size, scale, originX, originY, background, ground }) {
  const shapes = robot(-8, 38);
  const px = new Uint8Array(size * size * 4);
  const SS = 3;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let acc = [0, 0, 0, 0];
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const X = x + (sx + 0.5) / SS;
          const Y = y + (sy + 0.5) / SS;
          const p = { x: (X - originX) / scale, z: (originY - Y) / scale };
          let c = background;
          if (ground && Math.abs(Y - originY - ground.offset) <= ground.half && Math.abs(X - originX) <= ground.reach)
            c = SEAM;
          for (const s of shapes) if (inside(s, p)) c = s.color;
          const a = c[3] / 255;
          acc = [acc[0] + c[0] * a, acc[1] + c[1] * a, acc[2] + c[2] * a, acc[3] + c[3]];
        }
      }
      const n = SS * SS;
      const alpha = acc[3] / n;
      const i = (y * size + x) * 4;
      const k = alpha > 0 ? 255 / alpha : 0;
      px[i] = Math.round((acc[0] / n) * k);
      px[i + 1] = Math.round((acc[1] / n) * k);
      px[i + 2] = Math.round((acc[2] / n) * k);
      px[i + 3] = Math.round(alpha);
    }
  }
  return png(size, size, px);
}

// ---------------------------------------------------------------- PNG
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  Buffer.from(data).copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function png(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgba.subarray(y * w * 4, (y + 1) * w * 4)).copy(raw, y * (w * 4 + 1) + 1);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- outputs
const out = (name, buf) => {
  writeFileSync(new URL(`../assets/images/${name}`, import.meta.url), buf);
  console.log(`assets/images/${name}  ${buf.length} bytes`);
};
const CLEAR = [0, 0, 0, 0];

// iOS icon: opaque, full bleed.
out(
  'icon.png',
  render({
    size: 1024,
    scale: 4.3,
    originX: 470,
    originY: 850,
    background: GRAPHITE,
    ground: { offset: 6, half: 5, reach: 330 },
  }),
);
// Android adaptive foreground: transparent, inside the 66% safe zone.
out(
  'adaptive-icon.png',
  render({
    size: 1024,
    scale: 2.9,
    originX: 485,
    originY: 760,
    background: CLEAR,
    ground: { offset: 5, half: 4, reach: 220 },
  }),
);
// Splash mark: transparent, drawn small by expo-splash-screen (imageWidth 120).
out(
  'splash-icon.png',
  render({
    size: 512,
    scale: 2.2,
    originX: 236,
    originY: 448,
    background: CLEAR,
    ground: { offset: 3, half: 3, reach: 170 },
  }),
);
