import { BOARD_SIZE } from "@wyverwager/game-core";
import { thornwingFrames, verticalHeadCutout } from "./thornwing-frames.js";
import type { ThornwingInjury } from "./thornwing-damage.js";

type Direction = keyof typeof thornwingFrames;
type FrameName = keyof (typeof thornwingFrames)["west"];
type Frame = {
  bounds: readonly [number, number, number, number];
  clipPath?: string;
  nostril?: readonly [number, number];
  headOnly?: boolean;
};
type Point = { row: number; column: number };
type Actor = { sprite: HTMLImageElement; direction: Direction; center: Point; injury?: ThornwingInjury; wounds?: HTMLCanvasElement };

const wingbeats = {
  healthy: [["half-fold", 230], ["folded", 590], ["stroke", 280], [null, 400]],
  tail: [["tail-half-fold", 820], ["tail-stroke", 280], [null, 400]],
  chest: [["chest-half-fold", 230], ["chest-folded", 590], ["chest-stroke", 280], [null, 400]],
} as const;
const headTurn = [["lift", 320], ["look-near", 620], ["lift", 200], ["look-far", 550], ["lift", 170], [null, 900]] as const;
const tailHeadLift = [["tail-lift", 1_860], [null, 900]] as const;

const wait = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms));
const randomDelay = (min: number, max: number) => min + Math.random() * (max - min);

function wingbeatDelay(actor: Actor) {
  return actor.injury ? randomDelay(25_000, 45_000) : randomDelay(15_000, 40_000);
}

export function createThornwingMotion(reducedMotion: MediaQueryList) {
  const actors = new WeakMap<HTMLImageElement, Actor>();
  const textures = new Map<string, HTMLImageElement>();
  let idle: Actor | undefined;
  let overlay: HTMLImageElement | undefined;
  let breath: HTMLElement | undefined;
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

  function register(sprite: HTMLImageElement, direction: Direction, center: Point, injury?: ThornwingInjury, wounds?: HTMLCanvasElement) {
    const actor = { sprite, direction, center, injury, wounds };
    actors.set(sprite, actor);
    if (direction === "north" && !injury) sprite.style.setProperty("--thornwing-head-cutout", verticalHeadCutout);
  }

  function restore() {
    moving?.sprite.removeAttribute("data-motion-covered");
    moving?.sprite.removeAttribute("data-head-replaced");
    moving?.wounds?.removeAttribute("data-motion-covered");
    moving = undefined;
    overlay?.remove();
    overlay = undefined;
    breath?.remove();
    breath = undefined;
  }

  function stop() {
    generation++;
    window.clearTimeout(timer);
    restore();
  }

  function show(actor: Actor, name: FrameName) {
    const frame: Frame = thornwingFrames[actor.direction][name];
    const sprite = texture(actor.direction, name);
    if (!sprite.complete || !sprite.naturalWidth || !actor.sprite.isConnected) return;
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
    sprite.style.clipPath = frame.clipPath ?? "";
    if (overlay !== sprite) {
      actor.sprite.after(sprite);
      overlay?.remove();
      overlay = sprite;
    }
    if (frame.nostril) {
      if (!breath) {
        breath = document.createElement("span");
        breath.className = "thornwing-breath";
        breath.setAttribute("aria-hidden", "true");
        breath.append(document.createElement("span"));
        actor.sprite.parentElement?.append(breath);
      }
      const [column, row] = frame.nostril;
      breath.style.left = (actor.center.column + column) * percent + "%";
      breath.style.top = (actor.center.row + row) * percent + "%";
    }
    actor.sprite.toggleAttribute("data-head-replaced", Boolean(frame.headOnly));
    actor.sprite.toggleAttribute("data-motion-covered", !frame.headOnly);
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
    const deadline = idle.injury === "chest" ? wingAt : Math.min(wingAt, nodAt);
    timer = window.setTimeout(async () => {
      if (!idle?.sprite.isConnected || casting || reducedMotion.matches) return;
      const now = performance.now();
      const run = generation;
      if (idle.injury === "chest" || now >= wingAt - 4) {
        wingAt = now + wingbeatDelay(idle);
        await sequence(idle, wingbeats[idle.injury ?? "healthy"]);
      } else {
        nodAt = now + randomDelay(5_000, 30_000);
        await sequence(idle, idle.injury === "tail" ? tailHeadLift : headTurn);
      }
      if (run === generation) schedule();
    }, Math.max(0, deadline - performance.now()));
  }

  function watch(sprite?: HTMLImageElement) {
    const actor = sprite && actors.get(sprite);
    if (idle === actor) return;
    if (!casting) stop();
    idle = actor;
    if (actor && !wingAt) {
      const now = performance.now();
      wingAt = now + wingbeatDelay(actor);
      nodAt = now + randomDelay(5_000, 30_000);
    }
    if (actor && !reducedMotion.matches) {
      for (const [name] of wingbeats[actor.injury ?? "healthy"]) if (name) texture(actor.direction, name);
      if (actor.injury !== "chest") {
        for (const [name] of actor.injury === "tail" ? tailHeadLift : headTurn) {
          if (name) texture(actor.direction, name);
        }
      }
    }
    schedule();
  }

  function muzzle(sprite: HTMLImageElement): Point | undefined {
    const actor = actors.get(sprite);
    if (!actor || actor.injury || reducedMotion.matches) return;
    const image = texture(actor.direction, "cast");
    if (!image.complete || !image.naturalWidth) return;
    const [column, row] = thornwingFrames[actor.direction].cast.mouth;
    return { column: actor.center.column + column, row: actor.center.row + row };
  }

  async function prepare(sprite: HTMLImageElement) {
    const actor = actors.get(sprite);
    if (!actor || reducedMotion.matches) return;
    const names: readonly FrameName[] = actor.injury
      ? [`${actor.injury}-half-fold`, `${actor.injury}-stroke`] : ["folded", "cast-up", "cast", "stroke"];
    await Promise.allSettled(names.map(name => texture(actor.direction, name).decode()));
  }

  async function cast(sprite: HTMLImageElement, delay: number) {
    const actor = actors.get(sprite);
    if (!actor || reducedMotion.matches || (!actor.injury && !muzzle(sprite))) return;
    stop();
    casting = true;
    const run = generation;
    await wait(delay);
    if (run !== generation) return;
    await sequence(actor, actor.injury
      ? [[`${actor.injury}-half-fold`, 190], [`${actor.injury}-stroke`, 340], [null, 185]]
      : [["folded", 90], ["cast-up", 100], ["cast", 340], ["cast-up", 75], ["stroke", 110]]);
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
