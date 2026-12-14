"use client";
import { useEffect, useRef } from "react";
// Paint a small pixel-art scene once, then let CSS resize it without a render loop.
export default function World({
  wear = "",
  pet = false,
}: {
  wear?: string;
  pet?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    let seed = 274;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const rect = (x: number, y: number, w: number, h: number, col: string) => {
      c.fillStyle = col;
      c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };
    const oval = (x: number, y: number, w: number, h: number, col: string) => {
      for (let k = -h; k <= h; k++) {
        let d = Math.round(w * Math.sqrt(1 - (k * k) / (h * h)));
        rect(x - d, y + k, 2 * d + 1, 1, col);
      }
    };
    const sky = c.createLinearGradient(0, 0, 0, 240);
    [
      "#101030",
      "#322363",
      "#734a99",
      "#e480a2",
      "#ffb88a",
      "#9a64ac",
      "#43356c",
      "#151631",
    ].forEach((v, i) =>
      sky.addColorStop([0, 0.22, 0.38, 0.5, 0.57, 0.61, 0.76, 1][i], v),
    );
    c.fillStyle = sky;
    c.fillRect(0, 0, 360, 240);
    for (let i = 0; i < 245; i++) {
      const x = rand() * 360,
        y = rand() * 114;
      rect(x, y, 1, 1, rand() > 0.6 ? "#ffe3e1" : "#e7c0ff7d");
      if (i % 15 === 0) {
        rect(x - 1, y, 3, 1, "#ffdbe0");
        rect(x, y - 2, 1, 5, "#ffdbe0");
        rect(x - 2, y - 2, 5, 5, "#ffc1e41c");
      }
    }
    for (let i = 0; i < 20; i++)
      rect(
        85 + i,
        57 - i * 0.56,
        2,
        1,
        "rgba(255,227,203," + (1 - i / 20) + ")",
      );
    for (let r = 44; r >= 24; r -= 4) oval(203, 71, r, r, "#ffd5a308");
    oval(203, 71, 22, 22, "#ffdbb3");
    oval(203, 70, 21, 21, "#fff1c8");
    for (let i = 0; i < 8; i++)
      oval(
        196 + rand() * 17,
        63 + rand() * 20,
        Math.ceil(rand() * 3),
        2,
        "#ffddb150",
      );
    for (const [cx, y, l] of [
      [10, 75, 128],
      [75, 92, 78],
      [244, 60, 92],
      [178, 86, 84],
      [252, 105, 108],
      [16, 112, 90],
    ]) {
      for (let i = 0; i < l; i += 2) {
        let t = i / l,
          h = Math.round(
            Math.sin(t * 3.14) * (0.6 + 0.32 * Math.cos(t * 14)) * l * 0.15 +
              rand() * 2,
          );
        rect(cx + i, y - h, 2, h, "#f89fb98c");
        rect(cx + i, y - h, 2, 2, "#ffc4ad9c");
      }
      for (let i = 0; i < 8; i++)
        rect(
          cx + rand() * l,
          y + rand() * 7,
          rand() * l * 0.36,
          1,
          "#ffd0bc8c",
        );
    }
    for (let j = 0; j < 3; j++)
      for (let x = 0; x < 360; x += 2) {
        const h =
          (Math.abs(x - 180) / 180) ** 1.7 * (46 + j * 6) +
          Math.sin(x * 0.064 + j * 2) * 6 +
          Math.sin(x * 0.2 + j) * 2 +
          rand() * 2;
        let y = Math.min(139 + j * 4, 131 + j * 7 - h);
        rect(x, y, 2, 142 + j * 5 - y, ["#a05b93", "#684080", "#3c2c63"][j]);
      }
    for (let i = 0; i < 500; i++) {
      let y = rand() * 54;
      rect(
        203 + (rand() - 0.5) * (38 + y * 1.5),
        140 + y,
        rand() * 15 + 1,
        1,
        rand() > 0.45 ? "#ffcaa369" : "#ff98b953",
      );
    }
    for (let i = 0; i < 400; i++)
      rect(rand() * 360, 145 + rand() * 48, rand() * 20, 1, "#ffd5e427");
    function pine(x: number, y: number, h: number, col: string) {
      rect(x - 1, y - h, 2, h, col);
      for (let i = 0; i < 5; i++) {
        let hh = h * (0.25 + i * 0.025);
        for (let k = 0; k < hh; k++) {
          let w = k * (0.36 + i * 0.038) + rand() * 2;
          rect(x - w, y - h + i * h * 0.145 + k, w * 2 + 1, 1, col);
        }
      }
    }
    for (let side of [0, 1])
      for (let layer = 0; layer < 3; layer++) {
        for (let x = 0; x < 125 - layer * 13; x += 3) {
          const s = side ? 360 - x : x;
          let y = 153 + layer * 16 + x * x * 0.0022;
          let h = (126 - x) * (0.13 + 0.2 * layer) * (0.6 + rand());
          pine(s, y, h, ["#382957", "#262047", "#181631"][layer]);
          rect(s - 2, y - 1, 4, 54, "#211c40");
        }
      }
    for (let x = 0; x < 360; x++) {
      let y = 190 + Math.sin(x / 19) * 3 + rand() * 3;
      rect(x, y, 1, 65, "#11122c");
      rect(x, y - rand() * 5, 1, rand() * 6, "#423361");
    }
    for (let i = 0; i < 1150; i++) {
      let x = rand() * 360,
        y = 193 + rand() * 48;
      rect(x, y, rand() * 5 + 1, 1, rand() < 0.3 ? "#5d467c" : "#29204c");
    }
    for (let i = 0; i < 104; i++) {
      let x = rand() * 360,
        y = 190 + rand() * 46;
      if (x > 129 && x < 225 && y < 208) continue;
      rect(x, y - 6, 1, 7, "#50638a");
      rect(x - 1, y - 7, 3, 2, ["#f49abe", "#af8ced", "#6978b7"][i % 3]);
      rect(x, y - 8, 1, 2, "#ffe5ad");
    }
    function cat(
      x: number,
      y: number,
      d: number,
      light: boolean,
      front: boolean,
    ) {
      const fur = light ? "#ffe3c2" : "#494067",
        edge = light ? "#fff6da" : "#9987bf",
        shade = light ? "#e9ad9d" : "#2c254b",
        ink = "#16132f";
      const box = (a: number, b: number, w: number, h: number, col: string) =>
        rect(x + (d === 1 ? a : -a - w), y + b, w, h, col);
      oval(x, y, 22, 3, "#0d0c20");
      for (let i = 0; i < 36; i++) {
        box(-10 - i, -5 + Math.sin(i / 7) * 5, 5, 6, ink);
        box(-10 - i, -5 + Math.sin(i / 7) * 5, 4, 4, i % 13 < 4 ? shade : fur);
      }
      for (let i = 0; i < 2; i++) {
        const k = 1 - i;
        oval(x, y - 14, 16 + k, 15 + k, i ? fur : ink);
        oval(x, y - 28, 13 + k, 18 + k, i ? fur : ink);
      }
      box(-10, -3, 22, 3, shade);
      box(-14, -17, 3, 12, shade);
      box(11, -18, 2, 13, edge);
      for (let side of [-1, 1])
        for (let i = 0; i < 14; i++) {
          let a = side < 0 ? -15 : 13 - i * 0.78;
          box(a - 1, -55 + i, i * 0.78 + 4, 2, ink);
          box(a, -54 + i, i * 0.78 + 2, 2, edge);
          if (i > 2)
            box(a + 1, -53 + i, i * 0.78 + 1, 2, front ? "#ed94a0" : fur);
        }
      oval(x, y - 36, 18, 14, ink);
      oval(x, y - 36, 17, 13, fur);
      box(-10, -24, 21, 3, shade);
      box(-10, -50, 21, 2, edge);
      box(-17, -42, 2, 12, shade);
      for (let i = -1; i <= 1; i++)
        box(i * 5 - 1, -48, 3, 5 - Math.abs(i) * 2, shade);
      if (front) {
        for (let i of [-1, 1]) {
          box(i * 8 - 1, -38, 3, 5, ink);
          box(i * 8 - 1, -38, 1, 1, "white");
          box(i * 12 - 2, -33, 5, 2, "#ff9a9d");
        }
        box(-1, -34, 3, 2, ink);
        box(-3, -32, 3, 1, ink);
        box(1, -32, 3, 1, ink);
      }
      if (!front || wear === "bow") {
        box(-11, -23, 23, 4, light ? "#df516f" : "#ada0ff");
        box(-10, -23, 21, 1, light ? "#ff9c93" : "#e4caff");
        box(-10, -20, 5, 10, light ? "#fa7583" : "#9682e7");
      }
      if (wear === "crown") {
        box(-10, -56, 21, 8, "#ffc150");
        for (let i of [-1, 0, 1]) box(i * 9 - 1, -60, 3, 6, "#ffeb79");
        box(-1, -54, 3, 4, "#ff628f");
      }
      if (wear === "bloom") {
        oval(x + 12, y - 46, 6, 3, "#ff89a8");
        oval(x + 12, y - 46, 3, 6, "#ffadc6");
        oval(x + 12, y - 46, 2, 2, "#ffed99");
      }
    }
    if (pet) cat(180, 198, 1, true, true);
    else {
      cat(163, 198, 1, false, false);
      cat(196, 200, -1, true, false);
    }
    for (let i = 0; i < 45; i++) {
      let x = rand() * 360,
        y = 119 + rand() * 97;
      if (x > 126 && x < 231) continue;
      oval(x, y, 3, 3, "#ffc86d14");
      rect(x, y, 1, 2, "#ffcf88");
    }
  }, [pet, wear]);
  return (
    <div className="du-scene">
      <canvas
        width="360"
        height="240"
        ref={ref}
        aria-label={
          pet
            ? "Your kitten by the lake"
            : "Two cats watching the moon over a lake"
        }
      />
      <svg className="du-float" viewBox="0 0 11 10" aria-hidden="true">
        <path
          fill="#ff648e"
          d="M1 0h3v1h1v1h1V1h1V0h3v1h1v4h-1v1H9v1H8v1H7v1H6v1H5V9H4V8H3V7H2V6H1V5H0V1h1z"
        />
        <path fill="#ffd0d2" d="M1 2h1V1h2v1H2v2H1z" />
      </svg>
    </div>
  );
}
