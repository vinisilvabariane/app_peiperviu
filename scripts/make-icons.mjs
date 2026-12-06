/* Gera os ícones do app (PNG) em public/icons/, a partir do mesmo desenho do favicon.svg (um ingresso com o play).
   Não usa nenhuma biblioteca: desenha ponto a ponto e escreve o PNG na mão.

   Rode só quando mudar o desenho ou as cores:  npm run icons
   Os PNGs gerados ficam no repositório (o deploy não roda este script). */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const RED = hex('#e3001b');
const PAPER = hex('#ffffff');
const BG_TOP = PAPER;
const BG_BOTTOM = PAPER;
const WHITE = [1, 1, 1];
const BLACK = hex('#111111');

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/* ---------- formas, nas coordenadas do desenho (0 a 40) ---------- */

/** retângulo de cantos arredondados */
function inRound(x, y, rx, ry, w, h, r) {
  if (x < rx || y < ry || x > rx + w || y > ry + h) return false;
  const cx = Math.min(Math.max(x, rx + r), rx + w - r);
  const cy = Math.min(Math.max(y, ry + r), ry + h - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

/** ingresso: retângulo com um recorte redondo em cada lado; `grow` engorda a forma (pro contorno) */
const inTicket = (x, y, grow) =>
  inRound(x, y, 3 - grow, 9 - grow, 34 + 2 * grow, 22 + 2 * grow, 2.5 + grow) && Math.hypot(x - 3, y - 20) > 3.6 - grow && Math.hypot(x - 37, y - 20) > 3.6 - grow;

/** triângulo do play */
function inPlay(x, y) {
  const [ax, ay, bx, by, cx, cy] = [11, 14, 11, 26, 21.5, 20];
  const s = (px, py, qx, qy) => (x - qx) * (py - qy) - (px - qx) * (y - qy);
  const d1 = s(ax, ay, bx, by), d2 = s(bx, by, cx, cy), d3 = s(cx, cy, ax, ay);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}

/** Camadas do ingresso num ponto, de baixo pra cima: [cor, opacidade]. */
function cartridge(x, y) {
  if (!inTicket(x, y, 1.6)) return [];
  const layers = [[BLACK, 1]];
  if (inTicket(x, y, 0)) layers.push([RED, 1]);
  // picote entre o canhoto e o ingresso
  if (inTicket(x, y, 0) && Math.abs(x - 27.5) < 0.8 && Math.floor((y - 9) / 2.2) % 2 === 1) layers.push([PAPER, 1]);
  if (inPlay(x, y)) layers.push([WHITE, 1]);
  return layers;
}

/* ---------- desenhar e escrever o PNG ---------- */

/** size: lado em pixels · art: fração do lado ocupada pelo desenho · radius: cantos do fundo (fração do lado; 0 = quadrado) */
function draw(size, art, radius) {
  const SS = 4; // 4x4 pontos por pixel, pra borda ficar lisa
  const scale = (size * art) / 40;
  // centro do ingresso (20, 20) no centro do ícone
  const ox = size / 2 - 20 * scale;
  const oy = size / 2 - 20 * scale;
  const px = Buffer.alloc(size * size * 4);

  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sj = 0; sj < SS; sj++) {
        for (let si = 0; si < SS; si++) {
          const fx = i + (si + 0.5) / SS;
          const fy = j + (sj + 0.5) / SS;
          if (!inRound(fx, fy, 0, 0, size, size, radius * size)) continue;
          let c = mix(BG_TOP, BG_BOTTOM, fy / size);
          for (const [color, alpha] of cartridge((fx - ox) / scale, (fy - oy) / scale)) c = mix(c, color, alpha);
          r += c[0];
          g += c[1];
          b += c[2];
          a += 1;
        }
      }
      const at = (j * size + i) * 4;
      if (a) {
        px[at] = Math.round((r / a) * 255);
        px[at + 1] = Math.round((g / a) * 255);
        px[at + 2] = Math.round((b / a) * 255);
      }
      px[at + 3] = Math.round((a / (SS * SS)) * 255);
    }
  }
  return px;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(size, px) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head[8] = 8; // 8 bits por canal
  head[9] = 6; // RGBA
  // cada linha começa com um byte de filtro (0 = nenhum)
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let j = 0; j < size; j++) px.copy(raw, j * (size * 4 + 1) + 1, j * size * 4, (j + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* arquivo, lado, tamanho do desenho, cantos
   - icon-*: ícone normal, já com os cantos arredondados
   - maskable: o Android recorta no formato que quiser, então o fundo vai até a borda e o desenho fica menor
   - apple-touch-icon: o iPhone arredonda sozinho e não aceita transparência */
const ICONS = [
  ['icon-192.png', 192, 0.74, 0.22],
  ['icon-512.png', 512, 0.74, 0.22],
  ['maskable-512.png', 512, 0.6, 0],
  ['apple-touch-icon.png', 180, 0.72, 0],
];

mkdirSync(OUT, { recursive: true });
for (const [file, size, art, radius] of ICONS) {
  const data = png(size, draw(size, art, radius));
  writeFileSync(join(OUT, file), data);
  console.log(file, size + 'px', (data.length / 1024).toFixed(1) + ' KB');
}
