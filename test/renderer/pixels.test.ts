// Der PNG-Decoder der Bildprüfungen (test/support/pixels.ts, Ticket 34): Auf ihm beruhen die Prüfungen der Scrollbalken
// am Bild. Geprüft mit selbst gebauten PNGs, die alle fünf Zeilenfilter nutzen, in RGB und RGBA.

import * as zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { blend, decodePng, near, rgbOf } from '../support/pixels';

/** Paeth-Vorhersage wie in der PNG-Spezifikation. */
function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function chunk(type: string, body: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'latin1');
  // Die Prüfsumme liest der Decoder nicht.
  return Buffer.concat([head, body, Buffer.alloc(4)]);
}

/** Ein PNG mit 8 bit je Kanal; Zeile y nutzt Filter y % 5. */
function encodePng(width: number, height: number, channels: 3 | 4, pixel: (x: number, y: number) => number[]): Buffer {
  const stride = width * channels;
  const rows: Buffer[] = [];
  let previous = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const raw = new Uint8Array(stride);
    for (let x = 0; x < width; x++) pixel(x, y).slice(0, channels).forEach((v, c) => (raw[x * channels + c] = v));
    const filter = y % 5;
    const out = Buffer.alloc(stride + 1);
    out[0] = filter;
    for (let i = 0; i < stride; i++) {
      const left = i >= channels ? raw[i - channels]! : 0;
      const up = previous[i]!;
      const upLeft = i >= channels ? previous[i - channels]! : 0;
      const predictor = [0, left, up, (left + up) >> 1, paeth(left, up, upLeft)][filter]!;
      out[i + 1] = (raw[i]! - predictor) & 0xff;
    }
    rows.push(out);
    previous = raw;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = channels === 4 ? 6 : 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Ein Muster mit Verläufen und Sprüngen, damit jeder Filter echte Arbeit hat. */
function pattern(x: number, y: number): number[] {
  return [(x * 37 + y * 11) % 256, (x * x + 3 * y) % 256, (x * 7) ^ (y * 13) % 256, (200 + x + y) % 256];
}

describe('PNG-Decoder der Bildprüfungen', () => {
  for (const channels of [3, 4] as const) {
    it(`liest ${channels === 4 ? 'RGBA' : 'RGB'} mit allen fünf Filtern`, () => {
      const [width, height] = [13, 10];
      const image = decodePng(encodePng(width, height, channels, pattern));
      expect([image.width, image.height]).toEqual([width, height]);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const want = pattern(x, y);
          const got = Array.from(image.rgba.slice((y * width + x) * 4, (y * width + x) * 4 + 4));
          expect(got, `Bildpunkt (${x}, ${y})`).toEqual([want[0], want[1], want[2], channels === 4 ? want[3] : 255]);
        }
      }
    });
  }

  it('lehnt andere Formate ab', () => {
    const png = encodePng(2, 2, 3, pattern);
    expect(() => decodePng(Buffer.from('kein Bild'.padEnd(16)))).toThrow('Kein PNG');
    // Farbtyp 3 (Palette) im Kopf.
    const paletted = Buffer.from(png);
    paletted[8 + 8 + 9] = 3;
    expect(() => decodePng(paletted)).toThrow('nicht unterstützt');
  });

  it('mischt eine halb durchsichtige Farbe über den Hintergrund', () => {
    expect(rgbOf('#1e1f22')).toEqual([0x1e, 0x1f, 0x22]);
    // Die Kapsel in Ruhe auf dem Hintergrund des Projektbaums; Chromium zeichnet #444447, auf eine Stufe genau gleich.
    expect(blend('#a6a6a647', '#1e1f22')).toEqual([0x44, 0x45, 0x47]);
    expect(near(blend('#a6a6a647', '#1e1f22'), [0x44, 0x44, 0x47])).toBe(true);
    expect(near([10, 20, 30], [12, 18, 33])).toBe(true);
    expect(near([10, 20, 30], [14, 20, 30])).toBe(false);
  });
});
