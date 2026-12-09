/**
 * Code 128 barcodes, drawn as SVG. Pure functions, no dependencies; safe on server and client.
 *
 * Tracking numbers (TW + 11 digits) are encoded in code set B, which covers every printable ASCII character,
 * with the standard modulo-103 check symbol. The same input always gives the same bars.
 */

/** Bar/space widths (in modules) for symbol values 0–106. Each symbol is 11 modules; Stop (106) is 13. */
export const CODE128_PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
] as const;

const START_B = 104;
const STOP = 106;

/** The symbol values for `text` in code set B, including start, check and stop. */
export function code128Values(text: string): number[] {
  const data = [...text].map((ch) => {
    const c = ch.charCodeAt(0);
    if (c < 32 || c > 126) throw new Error(`Code 128 B can't encode character code ${c}`);
    return c - 32;
  });
  const check = (START_B + data.reduce((sum, v, i) => sum + v * (i + 1), 0)) % 103;
  return [START_B, ...data, check, STOP];
}

/** Alternating bar and space widths in modules (bars first), plus the 2-module stop bar. */
export function code128Modules(text: string): number[] {
  return code128Values(text).flatMap((v) => [...CODE128_PATTERNS[v]].map(Number));
}

/**
 * An SVG string for `text`. `module` is the narrowest bar in user units; the quiet zone on each side is
 * 10 modules, as the standard requires. Bars are drawn crisp (no anti-aliasing) for scanners and print.
 */
export function code128Svg(text: string, { module = 2, height = 64 }: { module?: number; height?: number } = {}) {
  const widths = code128Modules(text);
  const quiet = 10 * module;
  let x = quiet;
  const rects: string[] = [];
  widths.forEach((w, i) => {
    if (i % 2 === 0) rects.push(`<rect x="${x}" y="0" width="${w * module}" height="${height}"/>`);
    x += w * module;
  });
  const width = x + quiet;
  return {
    width,
    height,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" shape-rendering="crispEdges" role="img" aria-label="Barcode for ${text}"><rect width="${width}" height="${height}" fill="#fff"/><g fill="#000">${rects.join("")}</g></svg>`,
  };
}
