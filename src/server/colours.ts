/** A handful of representative colours from raw red, green and blue bytes, most common first. */
export function commonColours(data: Uint8Array, count = 5): string[] {
  const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 2 < data.length; i += 3) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]], key = (r >> 5) << 10 | (g >> 5) << 5 | b >> 5, x = bins.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    x.n++; x.r += r; x.g += g; x.b += b; bins.set(key, x);
  }
  const picked: [number, number, number][] = [];
  for (const { n, r, g, b } of [...bins.values()].sort((a, b) => b.n - a.n)) {
    const c: [number, number, number] = [r / n, g / n, b / n];
    if (picked.every(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) > 46)) picked.push(c);
    if (picked.length === count) break;
  }
  return picked.map(c => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join(""));
}
