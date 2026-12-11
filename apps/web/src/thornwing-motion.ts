import { BOARD_SIZE } from "@wyverwager/game-core";
import { thornwingFrames } from "./thornwing-frames.js";

type Direction = keyof typeof thornwingFrames;
type FrameName = keyof (typeof thornwingFrames)["west"];
type Point = { row: number; column: number };
type Actor = { sprite: HTMLImageElement; direction: Direction; center: Point; wounds?: HTMLCanvasElement };

const wait = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms));
const randomDelay = (min: number, max: number) => min + Math.random() * (max - min);

export function createThornwingMotion(reducedMotion: MediaQueryList) {
  const actors = new WeakMap<HTMLImageElement, Actor>();
  const textures = new Map<string, HTMLImageElement>();
  let idle: Actor | undefined;
  let overlay: HTMLImageElement | undefined;
  let moving: Actor | undefined;
  let wingAt = 0;
  let nodAt = 0;
  let timer: number | undefined;
  let generation = 0;
  let casting = false;

  function texture(direction: Direction, name: FrameName) {
    const key = direction + "-" + name;
    if (!textures.has(key)) {
      const img = new Image();
      img.src = new URL(`./assets/thornwing-${key}.png`, import.meta.url).href;
      textures.set(key, img);
    }
    return textures.get(key)!;
  }

  function register(sprite: HTMLImageElement, direction: Direction, center: Point, wounds?: HTMLCanvasElement) {
    const actor = { sprite, direction, center, wounds };
    actors.set(sprite, actor);
    if (!reducedMotion.matches) {
      for (const name of Object.keys(thornwingFrames[direction]) as FrameName[]) texture(direction, name);
    }
  }

  function restore() {
    moving?.sprite.removeAttribute("data-motion-covered");
    moving?.wounds?.removeAttribute("data-motion-covered");
    moving = undefined;
    overlay?.remove();
    overlay = undefined;
  }

  function stop() {
    generation++;
    window.clearTimeout(timer);
    restore();
  }

  function show(actor: Actor, name: FrameName) {
    const sprite = texture(actor.direction, name);
    if (!sprite.complete || !sprite.naturalWidth || !actor.sprite.isConnected) return;
    const frame = thornwingFrames[actor.direction][name];
    const [x, y, width, height] = frame.bounds;
    const percent = 100 / BOARD_SIZE;
    moving = actor;
    sprite.alt = "";
    sprite.className = "thornwing-motion-frame";
    sprite.dataset.frame = name;
    sprite.style.left = (actor.center.column + x + width / 2) * percent + "%";
    sprite.style.top = (actor.center.row + y + height / 2) * percent + "%";
    sprite.style.width = width * percent + "%";
    sprite.style.height = height * percent + "%";
    sprite.style.clipPath = "clipPath" in frame ? frame.clipPath : "";
    if (overlay !== sprite) {
      actor.sprite.after(sprite);
      overlay?.remove();
      overlay = sprite;
    }
    actor.sprite.setAttribute("data-motion-covered", "");
    actor.wounds?.setAttribute("data-motion-covered", "");
  }

  async function sequence(actor: Actor, frames: readonly (readonly [FrameName | null, number])[]) {
    const run = generation;
    for (const [name, duration] of frames) {
      if (run !== generation || !actor.sprite.isConnected || reducedMotion.matches) return;
      if (name) show(actor, name); else restore();
      await wait(duration);
    }
    if (run === generation) restore();
  }

  function schedule() {
    if (!idle?.sprite.isConnected || casting || reducedMotion.matches) return;
    timer = window.setTimeout(async () => {
      if (!idle?.sprite.isConnected || casting || reducedMotion.matches) return;
      const now = performance.now();
      const run = generation;
      if (now >= wingAt - 4) {
        wingAt = now + randomDelay(30_000, 60_000);
        await sequence(idle, [["half-fold", 230], ["folded", 590], ["stroke", 280], [null, 400]]);
      } else {
        nodAt = now + randomDelay(5_000, 30_000);
        await sequence(idle, [["lift", 1_860], [null, 900]]);
      }
      if (run === generation) schedule();
    }, Math.max(0, Math.min(wingAt, nodAt) - performance.now()));
  }

  function watch(sprite?: HTMLImageElement) {
    const actor = sprite && actors.get(sprite);
    if (idle === actor) return;
    if (!casting) stop();
    idle = actor;
    if (actor && !wingAt) {
      const now = performance.now();
      wingAt = now + randomDelay(30_000, 60_000);
      nodAt = now + randomDelay(5_000, 30_000);
    }
    schedule();
  }

  function muzzle(sprite: HTMLImageElement): Point | undefined {
    const actor = actors.get(sprite);
    if (!actor || reducedMotion.matches) return;
    const image = texture(actor.direction, "cast");
    if (!image.complete || !image.naturalWidth) return;
    const [column, row] = thornwingFrames[actor.direction].cast.mouth;
    return { column: actor.center.column + column, row: actor.center.row + row };
  }

  async function prepare(sprite: HTMLImageElement) {
    const actor = actors.get(sprite);
    if (!actor || reducedMotion.matches) return;
    await Promise.allSettled((Object.keys(thornwingFrames[actor.direction]) as FrameName[])
      .map(name => texture(actor.direction, name).decode()));
  }

  async function cast(sprite: HTMLImageElement, delay: number) {
    const actor = actors.get(sprite);
    if (!actor || !muzzle(sprite)) return;
    stop();
    casting = true;
    const run = generation;
    await wait(delay);
    if (run !== generation) return;
    await sequence(actor, [["folded", 90], ["cast-up", 100], ["cast", 340], ["cast-up", 75], ["stroke", 110]]);
    if (run === generation) {
      casting = false;
      schedule();
    }
  }

  reducedMotion.addEventListener("change", () => {
    stop();
    casting = false;
    schedule();
  });

  return {
    register, watch, prepare, muzzle, cast,
    clear() {
      stop();
      casting = false;
      idle = undefined;
      wingAt = 0;
      nodAt = 0;
    },
  };
}
