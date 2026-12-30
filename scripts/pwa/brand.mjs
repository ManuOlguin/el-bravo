// La marca, en un solo lugar: el símbolo y los SVG de los que salen todos los íconos.
// Son los mismos trazos que dibuja la cabecera (src/components/shell/Logo.tsx). Si cambian, se corre generate-icons.mjs.

export const MARK = {
  arm: "M19 14C20.5 30 22.5 46 28 58C32.5 68 40 77 50 77C61 77 72 68 74 53",
  width: 18,
  head: { cx: 50, cy: 42, r: 13 },
};

/** Centro del dibujo y radio del círculo que lo contiene, en la caja de 96. */
export const MARK_CENTER = { x: 46.5, y: 45.5 };
export const MARK_RADIUS = 51;

// Los mismos valores que los tokens de app/globals.css (un test los compara).
export const COLORS = {
  bg: "#1f2221",
  high: "#cdfb5c",
  strong: "#9fdc22",
  edge: "#587f12",
  ink: "#13210a",
  white: "#ffffff",
};

/** El símbolo centrado en (cx, cy), adentro de un círculo de radio `r`. */
export function mark(cx, cy, r, color) {
  const s = r / MARK_RADIUS;
  return (
    `<g transform="translate(${(cx - MARK_CENTER.x * s).toFixed(3)} ${(cy - MARK_CENTER.y * s).toFixed(3)}) scale(${s.toFixed(5)})">` +
    `<path d="${MARK.arm}" fill="none" stroke="${color}" stroke-width="${MARK.width}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="${MARK.head.cx}" cy="${MARK.head.cy}" r="${MARK.head.r}" fill="${color}"/></g>`
  );
}

const svg = (size, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${body}</svg>\n`;
const lime = (id) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${COLORS.high}"/><stop offset="1" stop-color="${COLORS.strong}"/></linearGradient></defs>`;

/** Uso general: la tecla lima con su canto, sobre transparente y casi sin margen. */
export const keyIcon = () =>
  svg(
    512,
    `${lime("k")}<rect x="8" y="30" width="496" height="474" rx="136" fill="${COLORS.edge}"/>` +
      `<rect x="8" y="8" width="496" height="470" rx="136" fill="url(#k)"/>${mark(256, 243, 172, COLORS.ink)}`
  );

/** A sangre: para `maskable` (el sistema lo recorta) y para iOS. El símbolo entra en un círculo de 340 px de 512. */
export const bleedIcon = () => svg(512, `${lime("b")}<rect width="512" height="512" fill="url(#b)"/>${mark(256, 256, 168, COLORS.ink)}`);

/** Un solo color sobre transparente: notificaciones, ícono temático. */
export const monoIcon = (color = COLORS.white) => svg(96, mark(48, 48, 46, color));

/** Android (108 dp, el sistema recorta 18 de cada lado; 288 dp el arranque; 24 dp la notificación). */
export const androidIcons = () => ({
  "ic_launcher_background.svg": svg(108, `${lime("a")}<rect width="108" height="108" fill="url(#a)"/>`),
  "ic_launcher_foreground.svg": svg(108, mark(54, 54, 32, COLORS.ink)),
  "ic_launcher_monochrome.svg": svg(108, mark(54, 54, 32, COLORS.white)),
  "ic_splash.svg": svg(288, mark(144, 144, 92, COLORS.high)),
  "ic_stat_notification.svg": svg(24, mark(12, 12, 11, COLORS.white)),
});

/** Un .ico con cada PNG adentro (el formato acepta PNG desde Windows Vista y todos los navegadores lo leen). */
export function toIco(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2); // tipo: ícono
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    header.writeUInt8(size, at);
    header.writeUInt8(size, at + 1);
    header.writeUInt16LE(1, at + 4); // planos
    header.writeUInt16LE(32, at + 6); // bits por píxel
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images.map((i) => i.png)]);
}
