// Render one repeatable, color-independent tile for each wallpaper family.
import { writeFileSync } from 'node:fs';
import * as icons from 'lucide-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const choices = {
  doodles:
    'Cat Bird Fish Bone Cherry Moon Sun Rocket Pizza Popsicle Smile Coffee Music Flower2 Camera Ghost Umbrella Carrot Banana Tent Plane Snail Send PartyPopper Turtle IceCreamCone Rabbit Leaf ShowerHead Guitar Apple Dog Cookie Brush Clover CakeSlice CloudSun Balloon Heart HandHeart Origami Headphones Compass Sandwich Bike CloudMoon Palmtree PawPrint WandSparkles Mail Share2 Drum Squirrel Snowflake',
  arcade:
    'Gamepad2 Ghost Dice5 Zap Crown Joystick Sword Gem Bomb Trophy Star MonitorPlay Music2 Crosshair Cherry BatteryCharging Glasses Rabbit Timer Wifi Dices Goal Rocket Headphones Shield Skull Flame Heart HandMetal Cat Keyboard Mouse Gamepad Sparkle Plug Hourglass Puzzle Ship Spade TentTree Target Wand BottleWine Tv Volleyball ToyBrick Club Axe Flag Coins Medal',
  love: 'Heart HeartHandshake Mail HeartPulse HandHeart Sparkles Gift MoonStar Heart MessageCircleHeart Flower2 Music2 CakeSlice Stars MapPin BowArrow Heart Rose CloudMoon Heart Coffee Flower Heart Infinity Cat Phone Heart CalendarHeart KeyRound LockKeyhole Heart Feather PartyPopper Heart Rabbit Wine Diamond Heart Orbit Sunset Shell Heart Send Sparkles Ribbon Cherry Heart BookHeart SmilePlus Heart Candy',
  maths:
    'Pi Divide Ruler Plus Sigma Pencil Percent DraftingCompass Orbit TriangleRight Minus Variable Calculator Infinity Asterisk Radius CircleDot Layers Cuboid Container Equal SquareRadical Axis3d Cone ChartSpline Shapes Grid2x2 Binary Tangent Diameter Parentheses SquareDashed SquareFunction Omega CirclePercent Cylinder RotateCw ChartNoAxesCombined Move3d ChartPie',
};
const math = [
  'a² + b² = c²',
  'sin²x + cos²x = 1',
  'y = mx + c',
  '∫ x dx = x²/2 + c',
  '∑ n²',
  'f′(x) = 2x',
  'A = πr²',
  'E = mc²',
  '(x+y)²',
  'V = 4πr³/3',
  'logₐ b',
  'tan θ',
  'd/dx sin x = cos x',
  'eⁱπ + 1 = 0',
  '√(1 − x²)',
  'x = −b/2a',
  'cos 60° = ½',
  'Δx → 0',
  'sin 2x',
  'F = ma',
  'aₙ = a₁ + (n−1)d',
  'π ≈ 3.14159',
  'x² − y²',
  'y = x³',
];
for (const [key, names] of Object.entries(choices)) {
  let seed = key.length + 207;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const list = names.split(' '),
    lines = [];
  const icon = (name, size, x, y, angle) => {
    if (!icons[name]) throw Error(name);
    return (
      '<g transform="translate(' +
      x +
      ' ' +
      y +
      ') rotate(' +
      angle +
      ') translate(' +
      -size / 2 +
      ' ' +
      -size / 2 +
      ')">' +
      renderToStaticMarkup(
        createElement(icons[name], { size, strokeWidth: size > 35 ? 0.86 : 1.15, color: 'white' }),
      ).replace(/ class="[^"]+"/g, '') +
      '</g>'
    );
  };
  const width = key === 'maths' ? 704 : 496,
    cols = key === 'maths' ? 6 : 8;
  for (let j = 0; j < 8; j++)
    for (let i = 0; i < cols; i++) {
      const idx = i + j * cols,
        x = ((i + 0.5) * width) / cols + (rand() - 0.5) * 10,
        y = (j + 0.5) * 62 + (rand() - 0.5) * 11;
      if (key === 'maths' && (i + j) % 2 === 0)
        lines.push(
          `<text fill="white" text-anchor="middle" font-size="14" font-family="Georgia,serif" font-style="italic" transform="translate(${x} ${y + 4}) rotate(${rand() * 26 - 13})">${math[Math.floor(idx / 2)]}</text>`,
        );
      else lines.push(icon(list[idx % list.length], Math.round(23 + rand() * 21), x, y, rand() * 78 - 39));
      const dot = ['Sparkle', 'Star', 'Heart', 'Circle', 'Plus', 'Moon'][Math.floor(rand() * 6)];
      if (key === 'maths') lines.push(icon(list[(idx + 9) % list.length], 15, x + 43, y + 17, 10));
      for (const cx of i === cols - 1 ? [width, 0] : [((i + 1) * width) / cols])
        for (const cy of j === 7 ? [496, 0] : [(j + 1) * 62])
          lines.push(icon(dot, 10 + (idx % 8), cx, cy, idx * 17));
    }
  writeFileSync(
    'public/patterns/' + key + '.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 496" width="${width}" height="496">${lines.join('\n')}</svg>\n`,
  );
}
