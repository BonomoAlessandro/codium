// Bildpunkte aus dem verborgenen Testfenster (Ticket 34): Die Scrollbalken von Chromium sind Pseudo-Elemente
// (::-webkit-scrollbar-thumb), für die getComputedStyle nichts liefert. Ihre Breite und Farbe lassen sich nur am
// gezeichneten Bild prüfen. Aufgenommen wird über die Entwicklerwerkzeuge der Seite (Page.captureScreenshot), nie vom
// Desktop; ausgewertet in Node mit einem kleinen PNG-Decoder (8 bit, RGB oder RGBA, ohne Zeilensprung).

import * as zlib from 'node:zlib';
import type { Page } from 'playwright-core';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Ein Bild in Gerätepixeln, dazu seine Lage und der Massstab zu CSS-Pixeln. */
export interface Shot {
  width: number;
  height: number;
  /** Gerätepixel je CSS-Pixel (devicePixelRatio des Fensters). */
  scale: number;
  /** Lage des Bildpunkts (0, 0) in CSS-Pixeln der Seite. */
  origin: { x: number; y: number };
  /** Farbe [r, g, b] des Bildpunkts (Gerätepixel). */
  at(x: number, y: number): [number, number, number];
}

/** Dekodiert ein PNG, wie es Chromium liefert (8 bit je Kanal, RGB oder RGBA, ohne Zeilensprung). */
export function decodePng(png: Buffer): { width: number; height: number; rgba: Uint8Array } {
  if (png.readUInt32BE(0) !== 0x89504e47) throw new Error('Kein PNG');
  let offset = 8;
  let width = 0;
  let height = 0;
  let channels = 0;
  const data: Buffer[] = [];
  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.toString('latin1', offset + 4, offset + 8);
    const body = png.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      const [depth, colorType, , , interlace] = [body[8], body[9], body[10], body[11], body[12]];
      if (depth !== 8 || interlace !== 0 || (colorType !== 2 && colorType !== 6)) {
        throw new Error(`PNG-Format nicht unterstützt (Tiefe ${depth}, Farbtyp ${colorType}, Zeilensprung ${interlace})`);
      }
      channels = colorType === 6 ? 4 : 3;
    } else if (type === 'IDAT') {
      data.push(body);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const rgba = new Uint8Array(width * height * 4);
  let previous = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const current = new Uint8Array(stride);
    for (let i = 0; i < stride; i++) {
      const left = i >= channels ? current[i - channels]! : 0;
      const up = previous[i]!;
      const upLeft = i >= channels ? previous[i - channels]! : 0;
      let predictor = 0;
      if (filter === 1) predictor = left;
      else if (filter === 2) predictor = up;
      else if (filter === 3) predictor = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const [pa, pb, pc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - upLeft)];
        predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      }
      current[i] = (line[i]! + predictor) & 0xff;
    }
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < 4; c++) rgba[(y * width + x) * 4 + c] = c < channels ? current[x * channels + c]! : 255;
    }
    previous = current;
  }
  return { width, height, rgba };
}

/**
 * Nimmt einen Ausschnitt der Seite auf, in der vollen Auflösung des Fensters. Der Ausschnitt wird so erweitert, dass
 * seine Kanten auf ganzen Gerätepixeln liegen (bei 150 % auf geraden CSS-Pixeln); sonst rechnet Chromium das Bild um
 * und verwischt die Kanten.
 */
export async function shoot(page: Page, clip: Box): Promise<Shot> {
  const scale = await page.evaluate(() => window.devicePixelRatio);
  const step = [1, 2, 3, 4, 5, 6, 7, 8].find((k) => Math.abs(k * scale - Math.round(k * scale)) < 1e-6);
  if (step === undefined) throw new Error(`Massstab ${scale}: Kein Ausschnitt bis 8 CSS-Pixel liegt auf ganzen Gerätepixeln`);
  const x = Math.floor(clip.x / step) * step;
  const y = Math.floor(clip.y / step) * step;
  const aligned = { x, y, width: Math.ceil((clip.x + clip.width) / step) * step - x, height: Math.ceil((clip.y + clip.height) / step) * step - y };
  const cdp = await page.context().newCDPSession(page);
  try {
    const { data } = (await cdp.send('Page.captureScreenshot', { format: 'png', clip: { ...aligned, scale: 1 }, captureBeyondViewport: false })) as {
      data: string;
    };
    const image = decodePng(Buffer.from(data, 'base64'));
    if (image.width !== Math.round(aligned.width * scale) || image.height !== Math.round(aligned.height * scale)) {
      throw new Error(`Bild ${image.width} × ${image.height}, erwartet ${aligned.width * scale} × ${aligned.height * scale} (Massstab ${scale})`);
    }
    return {
      width: image.width,
      height: image.height,
      scale,
      origin: { x: aligned.x, y: aligned.y },
      at(px, py) {
        if (!Number.isInteger(px) || !Number.isInteger(py) || px < 0 || py < 0 || px >= image.width || py >= image.height) {
          throw new Error(`Bildpunkt (${px}, ${py}) ausserhalb des Bildes (${image.width} × ${image.height})`);
        }
        const i = (py * image.width + px) * 4;
        return [image.rgba[i]!, image.rgba[i + 1]!, image.rgba[i + 2]!];
      },
    };
  } finally {
    await cdp.detach().catch(() => {});
  }
}

/** `#rrggbb` (oder `#rrggbbaa`, ohne Deckkraft) als [r, g, b]. */
export function rgbOf(color: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as [number, number, number];
}

/** `#rrggbbaa` über einer deckenden Fläche `#rrggbb`: die Farbe, die man sieht. */
export function blend(color: string, background: string): [number, number, number] {
  const alpha = color.length > 7 ? parseInt(color.slice(7, 9), 16) / 255 : 1;
  const [fg, bg] = [rgbOf(color), rgbOf(background)];
  return bg.map((b, i) => Math.round(b + (fg[i]! - b) * alpha)) as [number, number, number];
}

/** Gleiche Farbe bis auf Rundung (je Kanal höchstens `tolerance` daneben). */
export function near(actual: readonly number[], wanted: readonly number[], tolerance = 3): boolean {
  return actual.length >= 3 && [0, 1, 2].every((i) => Math.abs(actual[i]! - wanted[i]!) <= tolerance);
}

/** Farbe als `#rrggbb` für Meldungen. */
export function hexColor(rgb: readonly number[]): string {
  return `#${rgb
    .slice(0, 3)
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`;
}
