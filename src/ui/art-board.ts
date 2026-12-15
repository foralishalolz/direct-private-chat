// Paths use a 400 by 400 viewBox so hit tests and exports use the same coordinates.
function disc(x: number, y: number, r: number) {
  const path = new Path2D();
  path.arc(x, y, r, 0, Math.PI * 2);
  return path;
}
function petals() {
  const paths: Path2D[] = [];
  for (let k = 0; k < 10; k++) {
    const m = new DOMMatrix().translate(200, 200).rotate(k * 36);
    const p = new Path2D();
    p.addPath(new Path2D('M0 -27 C-38 -75 -41 -127 0 -174 C41 -127 38 -75 0 -27Z'), m);
    paths.push(p);
    const q = new Path2D();
    q.addPath(new Path2D('M0 -76 Q-23 -99 0 -139 Q23 -99 0 -76Z'), m);
    paths.push(q);
    paths.push(disc(200 + Math.cos((k * Math.PI) / 5) * 165, 200 + Math.sin((k * Math.PI) / 5) * 165, 10));
  }
  return [
    ...paths,
    disc(200, 200, 52),
    disc(200, 200, 34),
    new Path2D('M200 218C154 189 196 170 200 190C204 170 246 189 200 218Z'),
  ];
}
function landscape() {
  const paths = [disc(200, 200, 177), disc(235, 152, 65), disc(235, 152, 46)];
  for (const [x, y] of [
    [126, 100],
    [184, 64],
    [315, 149],
    [84, 160],
    [146, 149],
    [303, 96],
  ]) {
    const s = new Path2D();
    s.addPath(new Path2D('M0 -14Q1 -2 11 0Q1 2 0 14Q-1 2 -11 0Q-1 -2 0 -14Z'), new DOMMatrix().translate(x, y));
    paths.push(s);
  }
  return [
    ...paths,
    ...[
      'M25 226L106 163L189 218L282 174L375 226A177 177 0 0 1 25 226Z',
      'M33 259L155 137L231 224L323 187L373 237A177 177 0 0 1 33 259Z',
      'M97 195L155 137L212 202L172 185L153 204L130 181Z',
      'M33 259Q100 219 190 254T370 249A177 177 0 0 1 33 259Z',
      'M44 284Q126 316 204 279T354 287A177 177 0 0 1 44 284Z',
      'M69 319Q121 288 209 322T334 316A177 177 0 0 1 69 319Z',
      'M115 355Q166 319 218 346T294 350A177 177 0 0 1 115 355Z',
    ].map((d) => new Path2D(d)),
  ];
}
export const templates = { Mandala: petals, Sunset: landscape, Blank: () => [] };
export type PageName = keyof typeof templates;
export function region(paths: Path2D[], x: number, y: number, ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.resetTransform();
  const n = paths.findLastIndex((p) => ctx.isPointInPath(p, 400 * x, 400 * y));
  ctx.restore();
  return n;
}
export function paper(ctx: CanvasRenderingContext2D, paths: Path2D[], colors: Map<number, string>) {
  const w = ctx.canvas.width;
  ctx.save();
  ctx.scale(w / 400, w / 400);
  ctx.fillStyle = colors.get(-1) || '#ffffff';
  ctx.fillRect(0, 0, 400, 400);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#282032';
  paths.forEach((p, i) => {
    ctx.fillStyle = colors.get(i) || '#ffffff';
    ctx.fill(p);
    ctx.stroke(p);
  });
  ctx.restore();
}
