import { BOARD_SIZE } from "@wyverwager/game-core";
import { ELDERWYRM_COIL, ELDERWYRM_HEAD, ELDERWYRM_TAIL } from "./elderwyrm-art.js";
import {
  createElderwyrmRig, elderwyrmCastReach, elderwyrmGroundAt, elderwyrmNeckDripPoint, elderwyrmReleasePoint, ELDERWYRM_DURATION,
} from "./elderwyrm-rig.js";
import type { ElderwyrmMotionKind } from "./elderwyrm-rig.js";

type Point = { row: number; column: number };
type Actor = {
  sprite: HTMLImageElement;
  center: Point;
  wounds: number;
  neckDrip?: HTMLElement;
  context?: CanvasRenderingContext2D;
};
const cellPercent = 100 / BOARD_SIZE;
const interval = (min: number, max: number) => min + Math.random() * (max - min);

function position(effect: HTMLElement, center: Point, point: Point) {
  effect.style.left = (center.column + point.column) * cellPercent + "%";
  effect.style.top = (center.row + point.row) * cellPercent + "%";
}

function emitter(kind: "smoke" | "blood", center: Point, point: Point, count: number, phase = 0) {
  const effect = document.createElement("span");
  effect.className = "elderwyrm-wound-effect elderwyrm-wound-" + kind;
  effect.setAttribute("aria-hidden", "true");
  effect.style.setProperty("--phase", String(phase));
  position(effect, center, point);
  for (let index = 0; index < count; index++) {
    const particle = document.createElement("i");
    particle.style.setProperty("--particle", String(index));
    particle.style.setProperty("--drift", ((index % 2 ? 1 : -1) * (1 + index % 3) * 2) + "px");
    effect.append(particle);
  }
  return effect;
}

export function createElderwyrmMotion(reducedMotion: MediaQueryList) {
  const actors = new WeakMap<HTMLImageElement, Actor>();
  const textures = new Map<boolean, HTMLImageElement>();
  let rig: ReturnType<typeof createElderwyrmRig>;
  let watched: Actor | undefined;
  let timer: number | undefined;
  let nextHead = 0;
  let nextTail = 0;
  let generation = 0;
  let job: { frame: number; finish: () => void } | undefined;

  function art(actor: Actor, kind?: ElderwyrmMotionKind) {
    const headWounded = kind !== "tail" && Boolean(actor.wounds & ELDERWYRM_HEAD);
    let image = textures.get(headWounded);
    if (!image) {
      image = new Image();
      image.src = new URL(headWounded ? "./assets/elderwyrm-right-head-motion.png" : "./assets/elderwyrm-right-motion.png", import.meta.url).href;
      textures.set(headWounded, image);
    }
    return image;
  }

  function register(sprite: HTMLImageElement, center: Point, wounds: number) {
    const actor: Actor = { sprite, center, wounds };
    actors.set(sprite, actor);
    const effects: HTMLElement[] = [];
    if (wounds & ELDERWYRM_TAIL) effects.push(emitter("smoke", center, elderwyrmGroundAt(457, 431), 6));
    if (wounds & ELDERWYRM_COIL) {
      effects.push(emitter("blood", center, elderwyrmGroundAt(438, 889), 1, .38));
      effects.push(emitter("blood", center, elderwyrmGroundAt(538, 930), 1, .83));
    }
    if (wounds & ELDERWYRM_HEAD) {
      actor.neckDrip = emitter("blood", center, elderwyrmNeckDripPoint(0), 1, .58);
      effects.push(actor.neckDrip);
    }
    return effects;
  }

  function rest(actor: Actor) {
    if (!actor.context || !actor.sprite.isConnected) return;
    actor.context.clearRect(0, 0, actor.context.canvas.width, actor.context.canvas.height);
    actor.context.drawImage(actor.sprite, 0, 0);
    if (actor.neckDrip) position(actor.neckDrip, actor.center, elderwyrmNeckDripPoint(0));
  }

  function mount(actor: Actor) {
    if (actor.context) return actor.context;
    const canvas = document.createElement("canvas");
    canvas.width = actor.sprite.naturalWidth;
    canvas.height = actor.sprite.naturalHeight;
    canvas.className = "elderwyrm-motion-art";
    canvas.setAttribute("aria-hidden", "true");
    for (const property of ["left", "top", "width", "height"] as const) canvas.style[property] = actor.sprite.style[property];
    const context = canvas.getContext("2d");
    if (!context) return;
    actor.context = context;
    actor.sprite.after(canvas);
    actor.sprite.style.visibility = "hidden";
    rest(actor);
    return context;
  }

  async function ready(actor: Actor, kind?: ElderwyrmMotionKind) {
    const texture = art(actor, kind);
    try {
      await Promise.all([actor.sprite.decode(), texture.decode()]);
      return actor.sprite.isConnected && !reducedMotion.matches;
    } catch {
      return false;
    }
  }

  async function prepare(sprite: HTMLImageElement) {
    const actor = actors.get(sprite);
    if (actor && !reducedMotion.matches) await ready(actor);
  }

  function muzzle(sprite: HTMLImageElement) {
    const actor = actors.get(sprite);
    if (!actor || reducedMotion.matches || !art(actor).naturalWidth) return;
    const point = elderwyrmReleasePoint(Boolean(actor.wounds & ELDERWYRM_HEAD));
    return { row: actor.center.row + point.row, column: actor.center.column + point.column };
  }

  function animate(actor: Actor, kind: ElderwyrmMotionKind, color = "#ffd91e") {
    const context = mount(actor);
    const painter = rig ??= createElderwyrmRig();
    if (!context || !painter) return Promise.resolve();
    const texture = art(actor, kind);
    const start = performance.now();
    return new Promise<void>(resolve => {
      const finish = () => {
        if (!job) return;
        cancelAnimationFrame(job.frame);
        job = undefined;
        rest(actor);
        resolve();
      };
      const step = (time: number) => {
        const progress = (time - start) / ELDERWYRM_DURATION[kind];
        if (progress >= 1 || !actor.sprite.isConnected || reducedMotion.matches) return finish();
        painter.draw(context, actor.sprite, texture, kind, progress, color, Boolean(actor.wounds & ELDERWYRM_HEAD));
        if (kind === "cast" && actor.neckDrip) {
          position(actor.neckDrip, actor.center, elderwyrmNeckDripPoint(elderwyrmCastReach(time - start)));
        }
        if (job) job.frame = requestAnimationFrame(step);
      };
      job = { frame: requestAnimationFrame(step), finish };
    });
  }

  function schedule() {
    const actor = watched;
    if (!actor?.sprite.isConnected || reducedMotion.matches) return;
    const head = actor.wounds & ELDERWYRM_HEAD ? Infinity : nextHead;
    const tail = actor.wounds & ELDERWYRM_TAIL ? Infinity : nextTail;
    const deadline = Math.min(head, tail);
    if (!Number.isFinite(deadline)) return;
    const run = generation;
    timer = window.setTimeout(async () => {
      const now = performance.now();
      const kind = head <= tail ? "head" : "tail";
      if (kind === "head") nextHead = now + interval(5_000, 30_000);
      else nextTail = now + interval(15_000, 40_000);
      if (await ready(actor, kind) && run === generation) await animate(actor, kind);
      if (run === generation) schedule();
    }, Math.max(0, deadline - performance.now()));
  }

  function stop() {
    generation++;
    window.clearTimeout(timer);
    job?.finish();
  }

  function watch(sprite?: HTMLImageElement) {
    const actor = sprite && actors.get(sprite);
    if (actor === watched) return;
    stop();
    watched = actor;
    if (!actor) return;
    if (!nextHead) {
      const now = performance.now();
      nextHead = now + interval(5_000, 30_000);
      nextTail = now + interval(15_000, 40_000);
    }
    if (!reducedMotion.matches) {
      void ready(actor).then(loaded => {
        if (loaded && watched === actor) mount(actor);
      });
    }
    schedule();
  }

  async function cast(sprite: HTMLImageElement, delay: number, color: string) {
    const actor = actors.get(sprite);
    if (!actor || reducedMotion.matches || !muzzle(sprite)) return;
    stop();
    const run = generation;
    if (delay) await new Promise<void>(resolve => window.setTimeout(resolve, delay));
    if (run !== generation || !sprite.isConnected) return;
    await animate(actor, "cast", color);
    if (run === generation) schedule();
  }

  reducedMotion.addEventListener("change", () => { stop(); schedule(); });
  return {
    register, prepare, muzzle, cast, watch,
    clear() { stop(); watched = undefined; nextHead = nextTail = 0; },
  };
}
