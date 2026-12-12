import type { AttackSpell, BattleEvent } from "@wyverwager/game-core";

type Point = { x: number; y: number };
type Trajectory = {
  from: Point;
  to: Point;
  span?: { first: Point; last: Point };
  mouthLightning?: boolean;
  castMotion?: (delay: number, color: string) => Promise<void>;
};

const CAST_COLOR: Record<AttackSpell | "meditate", string> = {
  firebolt: "#a1d9ff",
  explode: "#ff9d46",
  verticalBlast: "#ec5c74",
  horizontalBlast: "#91ddff",
  dragonFury: "#ff9d46",
  meditate: "#a3ead2",
};

export function createSpellCasting(layer: HTMLElement, playerHud: HTMLElement, rivalHud: HTMLElement) {
  const animations = new Set<Animation>();
  const nodes = new Set<HTMLElement>();
  let generation = 0;

  function animate(element: HTMLElement, frames: Keyframe[], duration: number, delay = 0) {
    const animation = element.animate(frames, { duration, delay, fill: "both", easing: "ease-in-out" });
    animations.add(animation);
    return animation.finished.catch(() => {});
  }

  function effect(kind: string, point: Point, color: string) {
    const node = document.createElement("span");
    node.className = "cast-effect " + kind;
    node.style.left = point.x + "px";
    node.style.top = point.y + "px";
    node.style.setProperty("--cast-color", color);
    layer.append(node);
    nodes.add(node);
    return node;
  }

  function clear() {
    generation++;
    for (const animation of animations) animation.cancel();
    for (const node of nodes) node.remove();
    for (const hud of [playerHud, rivalHud]) {
      delete hud.dataset.casting;
      hud.style.removeProperty("--cast-color");
    }
    animations.clear();
    nodes.clear();
  }

  async function play(event: Extract<BattleEvent, { type: "meditate" | "attack" }>, trajectories: Trajectory[]) {
    clear();
    const cast = generation;
    const hud = event.player === "challenger" ? playerHud : rivalHud;
    const avatar = hud.querySelector<HTMLElement>(".dueler-avatar")!;
    const spell = event.type === "meditate" ? "meditate" : event.spell;
    const color = CAST_COLOR[spell];
    hud.dataset.casting = spell;
    hud.style.setProperty("--cast-color", color);
    const duration = event.type === "meditate" ? 720 : trajectories.length ? 930 : 460;
    const peak = event.type === "meditate" ? "translateY(4px) scale(.98)" :
      `translateX(${event.player === "challenger" ? 4 : -4}px) scale(1.05)`;
    const cue = animate(avatar, [
      { transform: "none", filter: "none" },
      { transform: peak, filter: "brightness(1.26)", offset: .4 },
      { transform: "none", filter: "none" },
    ], duration);

    const effects = trajectories.flatMap(({ from, to, span, mouthLightning, castMotion }, index) => {
      const delay = index * 38;
      const release = 220 + delay;
      const charge = effect(mouthLightning ? "cast-charge cast-mouth-flash" : "cast-charge", from, color);
      const charging = mouthLightning
        ? animate(charge, [
          { opacity: 0, scale: .58 }, { opacity: 1, scale: 1, offset: .18 }, { opacity: 0, scale: .8 },
        ], 145, release)
        : animate(charge, [
          { opacity: 0, scale: .35 }, { opacity: 1, scale: 1.1, offset: .63 }, { opacity: 0, scale: .7 },
        ], 420, delay);
      const storm = span !== undefined;
      const motion = effect(storm ? "cast-storm" : spell === "firebolt" ? "cast-lightning" : "cast-fireball", from, color);
      const position = ({ x, y }: Point) => ({ left: x + "px", top: y + "px" });
      const destination = { x: to.x, y: to.y - (storm ? 38 : 0) };
      const heading = Math.atan2(destination.y - from.y, destination.x - from.x);
      const lifted = mouthLightning
        ? { x: from.x + Math.cos(heading) * 18, y: from.y + Math.sin(heading) * 18 }
        : { x: from.x, y: from.y - (storm ? 66 : 20) };
      if (mouthLightning) motion.classList.add("cast-lightning--mouth");
      if (!storm) motion.style.rotate = Math.atan2(destination.y - lifted.y, destination.x - lifted.x) + "rad";
      const flight = animate(motion, [
        { ...position(from), opacity: 0, scale: mouthLightning ? .20 : .35 },
        ...(mouthLightning ? [{ ...position(from), opacity: .9, scale: .28, offset: .045 }] : []),
        { ...position(lifted), opacity: 1, scale: 1, offset: .23 },
        { ...position({ x: (lifted.x + destination.x) / 2, y: Math.min(lifted.y, destination.y) - 40 }),
          opacity: 1, scale: 1.08, offset: .58 },
        { ...position(destination), opacity: storm ? .8 : .3, scale: storm ? 1.65 : .7 },
      ], storm ? 620 : spell === "firebolt" ? 400 : 570, release);
      const motionCues = [charging, flight];
      if (castMotion) motionCues.push(castMotion(delay, color));
      if (!span) return motionCues;

      const hover = effect("cast-storm cast-storm-line", destination, color);
      const dx = span.last.x - span.first.x;
      const dy = span.last.y - span.first.y;
      hover.style.width = Math.hypot(dx, dy) + 52 + "px";
      hover.style.rotate = Math.atan2(dy, dx) + "rad";
      const hovering = animate(hover, [
        { opacity: 0, scale: ".55 .5" },
        { opacity: 1, scale: "1 1", offset: .55 },
        { opacity: 0, scale: "1.03 .9" },
      ], 470, 760 + delay);
      return [...motionCues, hovering];
    });
    await Promise.all([cue, ...effects]);
    if (cast === generation) clear();
  }

  return { play, clear };
}
