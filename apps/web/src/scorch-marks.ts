import { BOARD_SIZE } from "@wyverwager/game-core";
import type { ScorchCast } from "./session.js";
import { visualNoise } from "./visual-noise.js";

type Point = [x: number, y: number];
type Random = () => number;
const CELL_PIXELS = 64;

function trace(context: CanvasRenderingContext2D, [first, ...rest]: Point[]) {
  context.beginPath();
  context.moveTo(...first);
  for (const point of rest) context.lineTo(...point);
}

function stroke(context: CanvasRenderingContext2D, points: Point[], width: number, color: string) {
  trace(context, points);
  context.lineWidth = width;
  context.strokeStyle = color;
  context.stroke();
}

function facet(context: CanvasRenderingContext2D, points: Point[], color: string) {
  trace(context, points);
  context.closePath();
  context.fillStyle = color;
  context.fill();
}

function charGround(context: CanvasRenderingContext2D, radius: number, random: Random) {
  const edge = Array.from({ length: 26 }, (_, step): Point => {
    const angle = step / 26 * 2 * Math.PI;
    const reach = radius * (.78 + random() * .22);
    return [Math.cos(angle) * reach, Math.sin(angle) * reach];
  });
  const char = context.createRadialGradient(0, 0, 0, 0, 0, radius);
  char.addColorStop(0, "#130e0a");
  char.addColorStop(.42, "#241a13f2");
  char.addColorStop(.76, "#2d2016bd");
  char.addColorStop(1, "#64462b00");
  trace(context, edge);
  context.closePath();
  context.fillStyle = char;
  context.fill();

  for (let i = 0; i < 25; i++) {
    const angle = random() * 2 * Math.PI;
    const inner = radius * (.18 + random() * .48);
    const outer = inner + radius * (.12 + random() * .27);
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    stroke(context, [[x * inner, y * inner], [x * outer, y * outer]],
      .014 + random() * .023, i % 4 ? "#160f0bac" : "#a37043a0");
  }
}

function lightningScar(context: CanvasRenderingContext2D, random: Random) {
  context.rotate(random() * Math.PI * 2);
  const main: Point[] = [[-.45, -.28], [-.28, -.16], [-.16, -.18], [.02, .02], [.18, -.01], [.30, .18], [.45, .22]];
  const scars: Point[][] = [
    main,
    [main[2], [-.06, -.30], [.07, -.33], [.14, -.44]],
    [main[3], [-.13, .17], [-.22, .18], [-.32, .36]],
    [main[5], [.23, .31], [.27, .42]],
    [main[1], [-.33, -.04], [-.43, .02]],
  ];
  for (const [index, points] of scars.entries()) {
    stroke(context, points, index ? .044 : .069, "#231509de");
    stroke(context, points, index ? .013 : .021, "#d8b981b8");
  }
}

function burntTrench(context: CanvasRenderingContext2D, height: number, random: Random) {
  const center = Array.from({ length: height * 4 }, (_, step): Point =>
    [random() * .15 - .075, .33 + (height - .66) * step / (height * 4 - 1)]);
  stroke(context, center, .72, "#4121177d");
  stroke(context, center, .52, "#7c3e28d6");
  stroke(context, center, .39, "#241415fa");
  stroke(context, center, .19, "#0e0a0bdd");
  for (const [index, [x, y]] of center.entries()) {
    const side = index % 2 ? 1 : -1;
    stroke(context, [[x + side * .10, y], [x + side * .37, y + random() * .19 - .095]],
      .019 + random() * .018, index % 3 ? "#261615b8" : "#b26a469a");
  }
}

function iceShards(context: CanvasRenderingContext2D, width: number, random: Random) {
  const crack = Array.from({ length: width * 3 }, (_, step): Point =>
    [.12 + (width - .24) * step / (width * 3 - 1), random() * .09 - .045]);
  stroke(context, crack, .27, "#193239a0");
  stroke(context, crack, .05, "#9fd8e5c9");
  for (const [index, [x, y]] of crack.entries()) {
    const height = .19 + random() * .40;
    const reach = .055 + height * .16;
    const tip: Point = [x + (random() - .5) * .21, y - height];
    const ridge: Point = [x + .02, y + .047];
    const left: Point = [x - reach, y];
    const right: Point = [x + reach, y - .035];
    facet(context, [tip, left, ridge], index % 3 ? "#b8eaf1" : "#e9fcff");
    facet(context, [tip, ridge, right], "#5199b5");
    stroke(context, [tip, ridge], .017, "#e1fbff");
    stroke(context, [left, [x - .13, y + .11]], .022, "#215870ce");
  }
}

export function createScorchLayer(board: HTMLElement) {
  const canvas = document.createElement("canvas");
  canvas.className = "scorch-layer";
  canvas.setAttribute("aria-hidden", "true");
  canvas.width = canvas.height = CELL_PIXELS * BOARD_SIZE;
  board.append(canvas);
  const context = canvas.getContext("2d");
  let painted = 0;
  let history: readonly ScorchCast[] | undefined;

  return (casts: readonly ScorchCast[], seed: number) => {
    if (!context) return;
    if (history !== casts) {
      context.clearRect(0, 0, canvas.width, canvas.height);
      painted = 0;
      history = casts;
    }
    context.setTransform(CELL_PIXELS, 0, 0, CELL_PIXELS, 0, 0);
    context.lineCap = "round";
    context.lineJoin = "round";
    for (const { index, spell, cells, blasts, fallenCells } of casts.slice(painted)) {
      let variation = seed + index * 101;
      const random = () => visualNoise(variation++);
      for (const cell of fallenCells) {
        context.save();
        context.translate(cell.column + .5, cell.row + .5);
        charGround(context, .54, random);
        context.restore();
      }
      for (const area of blasts ?? [cells]) {
        const top = Math.min(...area.map(cell => cell.row));
        const left = Math.min(...area.map(cell => cell.column));
        context.save();
        context.translate(left, top);
        switch (spell) {
          case "firebolt":
            context.translate(.5, .5);
            lightningScar(context, random);
            break;
          case "explode":
          case "dragonFury":
            context.translate(1, 1);
            charGround(context, .99, random);
            break;
          case "verticalBlast":
            context.translate(.5, 0);
            burntTrench(context, area.length, random);
            break;
          case "horizontalBlast":
            context.translate(0, .59);
            iceShards(context, area.length, random);
            break;
        }
        context.restore();
      }
    }
    painted = casts.length;
    context.resetTransform();
  };
}
