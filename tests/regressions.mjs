import { bolt, duelFixture, finalHitFixture, saveKey } from "./duel-fixture.js";

const summary = document.querySelector("#summary");
const results = document.querySelector("#results");
const fixture = document.querySelector("#fixture");
const tests = [];
const test = (name, run) => tests.push({ name, run });

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitFor(check, message, timeout = 8500) {
  const end = performance.now() + timeout;
  while (performance.now() < end) {
    const result = check();
    if (result) return result;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw new Error(message);
}

async function inDuel(duel, run, viewport = { width: 1200, height: 760 }) {
  const frame = document.createElement("iframe");
  frame.title = "Disposable duel";
  frame.width = viewport.width;
  frame.height = viewport.height;
  frame.regressionStorage = new Map([[saveKey, duel.save()]]);
  frame.src = "./regression-duel.html";
  fixture.append(frame);
  const doc = () => frame.contentDocument;
  const find = selector => doc().querySelector(selector);
  const camera = () => find("#orb")?.dataset.camera;
  const waitCamera = name => waitFor(() => camera() === name, "Expected the camera on " + name);
  const reload = async () => {
    const loaded = new Promise(resolve => frame.addEventListener("load", resolve, { once: true }));
    frame.contentWindow.location.reload();
    await loaded;
    await waitFor(() => find("#own-board button"), "Reloaded duel never initialized");
  };
  try {
    await waitFor(() => find("#own-board button"), "Test duel never initialized");
    await run({ doc, find, camera, waitCamera, reload });
  } finally {
    frame.remove();
  }
}

function assertReachable(doc, cell) {
  const { left, top, width, height } = cell.getBoundingClientRect();
  const target = doc.elementFromPoint(left + width / 2, top + height / 2);
  const name = target?.getAttribute("aria-label") || target?.id || target?.className || target?.tagName || "viewport edge";
  assert(cell.contains(target), cell.getAttribute("aria-label") + " is covered by " + name +
    " at " + Math.round(left + width / 2) + "," + Math.round(top + height / 2));
}

async function waitForCameraMotion(find) {
  const scene = find(".battlefield-scene");
  await Promise.all(scene.getAnimations().map(animation => animation.finished));
}

test("Placement shows all five dragons and keeps all 196 cells reachable on a 4:3 screen", () =>
  inDuel(duelFixture({ placement: true }), async ({ doc, find, waitCamera }) => {
    await waitCamera("own");
    await waitForCameraMotion(find);
    const cells = [...doc().querySelectorAll("#own-board button")];
    assert(cells.length === 196, "Expected a 14 × 14 placement grid");
    const dragons = [...doc().querySelectorAll(".own .dragon-art-layer img")];
    assert(dragons.length === 5, "Expected one sprite for each placed dragon");
    await Promise.all(dragons.map(dragon => dragon.decode()));
    assert(dragons.every(dragon => dragon.naturalWidth > 0 && dragon.getBoundingClientRect().width > 0),
      "A placed dragon sprite did not load or has no rendered width");
    for (const cell of cells) {
      assert(!cell.disabled, "Placement cell is disabled: " + cell.getAttribute("aria-label"));
      assertReachable(doc(), cell);
    }
  }, { width: 960, height: 720 }));

test("Issue #8: opening Zoom, later Zoom, and spell panning", () =>
  inDuel(duelFixture(), async ({ find, waitCamera }) => {
    const zoom = find("#battle-zoom");
    zoom.click();
    await waitCamera("rival");
    find("#meditate").click();
    await waitCamera("own");
    await waitFor(() => !find("#firebolt").disabled, "Opponent did not complete its turn");
    zoom.click();
    await waitCamera("both");
    zoom.click();
    await waitCamera("own");
    find("#firebolt").click();
    await waitCamera("rival");
    find("#firebolt").click();
    await waitCamera("own");
  }));

test("Issue #19: the reflection pass has a clear center and visible rim highlights", () =>
  inDuel(duelFixture({ placement: true }), async ({ doc, find }) => {
    const glass = find(".crystal-glass");
    const view = doc().defaultView;
    const reflection = view.getComputedStyle(glass, "::before");
    assert(reflection.mixBlendMode === "normal" &&
      view.getComputedStyle(glass, "::after").mixBlendMode === "normal",
      "The reflection still relies on browser blend compositing");
    const image = new Image();
    image.src = reflection.backgroundImage.slice(4, -1).replaceAll('"', "");
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    const { width, height } = canvas;
    const center = context.getImageData(width * .35, height * .35, width * .3, height * .3).data;
    const shoulder = context.getImageData(0, height * .38, width * .25, height * .3).data;
    assert(!center.some((value, index) => index % 4 === 3 && value !== 0), "The center of the glass is not transparent");
    assert(shoulder.some((value, index) => index % 4 === 3 && value > 100), "The shoulder highlights are missing");
  }));

test("Targeting while zoomed keeps the glass rim fixed and the opponent grid reachable", () => {
  const duel = duelFixture({ zoom: true });
  duel.round();
  return inDuel(duel, async ({ doc, find, waitCamera }) => {
    await waitCamera("own");
    const lens = find(".orb-lens");
    const glass = find(".crystal-glass");
    const before = lens.getBoundingClientRect();
    const rim = doc().defaultView.getComputedStyle(glass, "::before").backgroundImage;
    find("#firebolt").click();
    await waitCamera("rival");
    await waitForCameraMotion(find);
    assert(before.x === lens.getBoundingClientRect().x && before.y === lens.getBoundingClientRect().y &&
      before.width === lens.getBoundingClientRect().width && before.height === lens.getBoundingClientRect().height,
      "The glass rim moved with the battlefield");
    assert(doc().defaultView.getComputedStyle(glass, "::before").backgroundImage === rim, "Reflection asset changed while panning");
    for (const cell of doc().querySelectorAll("#rival-board button")) {
      assertReachable(doc(), cell);
    }
  });
});

test("Issue #14: incoming attacks add cutouts without replacing or hiding the fog", () => {
  const duel = duelFixture({ zoom: true });
  duel.round();
  return inDuel(duel, async ({ doc, find, waitCamera }) => {
    await waitCamera("own");
    const fog = find(".own-shadow");
    const mask = fog.style.maskImage;
    const path = find("#own-mist-reveal-cells");
    const before = path.getAttribute("d");
    const mist = find(".own-shadow .mist-drift").getAnimations()[0];
    assert(mask.includes("#own-mist-reveal") && mist, "Permanent fog mask or drift animation is missing");
    const changes = [];
    const observer = new MutationObserver(records => changes.push(...records));
    observer.observe(fog, { attributes: true, attributeFilter: ["style", "hidden", "class"] });
    try {
      find("#meditate").click();
      await waitFor(() => path.getAttribute("d") !== before, "Incoming attack did not reveal a cell");
      assert(find("#own-mist-reveal-cells") === path && fog.style.maskImage === mask, "The mask changed during reveal");
      assert(!fog.hidden && doc().defaultView.getComputedStyle(fog).opacity === "1", "Fog disappeared at reveal");
      assert(!changes.length, "The fog container changed while revealing the target");
      assert(find(".own-shadow .mist-drift").getAnimations()[0] === mist, "The fog drift restarted at reveal");
    } finally {
      observer.disconnect();
    }
  });
});

test("The opponent preserves the player's status while it is being written", () =>
  inDuel(duelFixture(), async ({ find }) => {
    find("#firebolt").click();
    find('#rival-board button[aria-label="A1, unrevealed"]').click();
    const message = find("#message");
    const original = message.textContent;
    const writing = message.getAnimations()[0];
    assert(original.includes("You cast") && writing, "Expected the player's attack message and handwriting");
    const changes = [];
    const observer = new MutationObserver(() => changes.push(message.textContent));
    observer.observe(message, { childList: true });
    try {
      await writing.finished;
      assert(!changes.length && message.textContent === original, "Opponent replaced the message before it finished writing");
      await waitFor(() => message.textContent.startsWith("Your opponent "), "Opponent never took its turn");
    } finally {
      observer.disconnect();
    }
  }));

test("A clicked spell keeps its tooltip suppressed until the next pointer entry", () =>
  inDuel(duelFixture(), async ({ doc, find }) => {
    const spell = find("#firebolt");
    const slot = spell.closest(".spell-slot");
    const pointer = doc().defaultView;
    slot.dispatchEvent(new pointer.PointerEvent("pointerenter", { pointerType: "mouse" }));
    spell.dispatchEvent(new pointer.MouseEvent("click", { bubbles: true, detail: 1 }));
    assert(slot.hasAttribute("data-tooltip-clicked"), "Click did not suppress the hover tooltip");
    slot.dispatchEvent(new pointer.PointerEvent("pointermove", { pointerType: "mouse", bubbles: true }));
    assert(slot.hasAttribute("data-tooltip-clicked"), "Tooltip returned before the pointer left");
    slot.dispatchEvent(new pointer.PointerEvent("pointerleave", { pointerType: "mouse" }));
    slot.dispatchEvent(new pointer.PointerEvent("pointerenter", { pointerType: "mouse" }));
    assert(!slot.hasAttribute("data-tooltip-clicked") && !slot.hasAttribute("data-tooltip-dismissed"),
      "Tooltip remained suppressed after the pointer returned");
  }));

for (const [winner, focus, result] of [["challenger", "rival", "Victory."], ["rival", "own", "Defeat."]]) {
  test(result + " Zoom resets, then supports inspection and reload", () => {
    const { duel, target } = finalHitFixture(winner);
    return inDuel(duel, async ({ find, waitCamera, reload }) => {
      assert(find("#battle-zoom").getAttribute("aria-checked") === "true", "Fixture did not start zoomed");
      if (winner === "challenger") {
        find("#firebolt").click();
        const coordinate = String.fromCharCode(65 + target.column) + (target.row + 1);
        find(`#rival-board button[aria-label="${coordinate}, unrevealed"]`).click();
      } else find("#meditate").click();
      await waitFor(() => find("#message").textContent.startsWith(result), "The final attack did not end the duel");
      await waitCamera("both");
      assert(find("#battle-zoom").getAttribute("aria-checked") === "false", "Zoom stayed on at the end of the duel");
      find("#battle-zoom").click();
      await waitCamera(focus);
      await reload();
      await waitCamera(focus);
      assert(find("#battle-zoom").getAttribute("aria-checked") === "true", "Inspection Zoom did not survive reload");
      find("#battle-zoom").click();
      await waitCamera("both");
    });
  });
}

let failures = 0;
for (const { name, run } of tests) {
  const row = document.createElement("li");
  row.textContent = name;
  results.append(row);
  try {
    await run();
    row.dataset.result = "passed";
  } catch (error) {
    failures++;
    row.dataset.result = "failed";
    row.append(" — " + error.message);
  }
}
summary.textContent = `${tests.length - failures}/${tests.length} browser regressions passed.`;
summary.dataset.result = failures ? "failed" : "passed";
