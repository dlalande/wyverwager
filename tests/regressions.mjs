import { bolt, duelFixture, finalHitFixture, footprint, meditate, saveKey, thornwingCastFixture } from "./duel-fixture.js";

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
  frame.regressionStorage = new Map(duel ? [[saveKey, duel.save()]] : []);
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
    await run({ doc, find, camera, waitCamera, reload, storage: frame.regressionStorage });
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

test("Home and gameplay fill wide windows and have matching borders in narrow windows", async () => {
  for (const viewport of [{ width: 2300, height: 900 }, { width: 1600, height: 900 },
    { width: 1200, height: 900 }, { width: 1100, height: 900 }]) {
    await inDuel(null, async ({ doc, find }) => {
      const stage = find("#keep-stage");
      const stageBounds = stage.getBoundingClientRect();
      const nightBounds = find("#throne-room").getBoundingClientRect();
      const nightPainting = find(".throne-camera").getBoundingClientRect();
      const style = doc().defaultView.getComputedStyle.bind(doc().defaultView);
      const day = style(stage, "::before");
      const scale = stageBounds.width / stage.offsetWidth;
      const border = Math.max(0, (viewport.height - viewport.width * 3 / 4) / 2);
      assert(Math.abs(nightBounds.top - border) < 1 && Math.abs(viewport.height - nightBounds.bottom - border) < 1 &&
        day.top === "0px" && day.bottom === "0px" && Math.abs(parseFloat(day.height) * scale - nightBounds.height) < 1,
        "Both paintings should use the same top and bottom borders");
      assert(Math.abs(nightBounds.width - viewport.width) < 1 && nightPainting.width >= nightBounds.width - 1 &&
        nightPainting.height >= nightBounds.height - 1 && parseFloat(day.width) * scale >= viewport.width - 1,
        "Both paintings should cover the visible stage across its full width");
      if (border > 0) {
        assert(style(stage).overflowY === "hidden", "Foreground art should stay out of the shared letterbox");
      }
    }, viewport);
  }
});

test("The throne room opens clear placement, then the player HUD’s Start brings in mist", () =>
  inDuel(null, async ({ doc, find, camera, waitCamera, reload }) => {
    const home = find("#throne-room");
    const start = find("#throne-start");
    const game = find("#game-interface");
    const shadows = () => [...doc().querySelectorAll(".territory-shadow")];
    assert(!home.hidden && game.inert && home.querySelectorAll("button").length === 1,
      "A fresh game must show only the throne room and its Start action");
    const homeTitle = home.querySelector("h1 img");
    assert(homeTitle?.src === find(".masthead h1 img").src && homeTitle.getBoundingClientRect().height > 0,
      "The throne room should show the same banner as the gameplay screen");
    start.click();
    assert(game.inert || home.hidden, "The board became interactive during the summoning");
    assert(camera() === "both", "The battlefield should start in overview as the crystal clears");
    let daybreakGlass;
    const duration = home.getAnimations()[0]?.effect.getTiming().duration;
    if (duration) {
      const cameraSequence = doc().getAnimations().filter(animation => animation.effect.getTiming().duration === duration);
      const seek = fraction => {
        for (const animation of cameraSequence) {
          animation.pause();
          animation.currentTime = fraction * duration;
        }
      };
      const measure = () => {
        const inlay = find(".throne-hatch").getBoundingClientRect();
        return {
          windowView: find(".throne-camera").getBoundingClientRect(),
          floor: find(".throne-floor").getBoundingClientRect(),
          contact: inlay.top + inlay.height / 2,
          assembly: find(".duel").getBoundingClientRect(),
          inlayWidth: inlay.width,
        };
      };
      try {
        const style = doc().defaultView.getComputedStyle.bind(doc().defaultView);
        const floor = find(".throne-floor");
        const tableArt = find(".throne-table-art");
        const tableView = find(".throne-table-view");
        const hatch = find(".throne-hatch");
        const panels = [...hatch.querySelectorAll(".throne-hatch-plane > span")];
        const { DOMMatrixReadOnly } = doc().defaultView;
        const panelTransforms = () => panels.map(panel => new DOMMatrixReadOnly(style(panel).transform));
        seek(0);
        const floorClip = style(floor).clipPath;
        const floorBounds = floor.getBoundingClientRect();
        const tableBounds = tableArt.getBoundingClientRect();
        assert(floorClip.includes("#throne-table-outline") && floorClip === style(tableArt).clipPath &&
          ["left", "top", "width", "height"].every(key => Math.abs(floorBounds[key] - tableBounds[key]) < 1),
          "The floor replacement must be confined to the original table's outline");
        seek(.20);
        assert(style(tableView).opacity === "1" && style(hatch).opacity === "1" &&
          panelTransforms().every(matrix => matrix.b > 0 && matrix.b < 1) && style(find(".duel")).opacity === "0",
          "The hatch should be visible and turning before the crystal appears");
        seek(.34);
        const [far, near] = panelTransforms();
        assert(style(tableView).opacity === "1" && style(hatch).opacity === "1" &&
          far.e > 0 && near.e < 0 && Math.abs(far.b - 1) < .001 && Math.abs(near.b - 1) < .001,
          "The rotated hatch panels should separate visibly while the original carpet remains in place");
        seek(.50);
        const hovering = measure();
        seek(.64);
        const landed = measure();
        assert(style(floor).visibility === "visible" && style(floor).clipPath === floorClip &&
          style(tableView).opacity === "1",
          "The floor patch should remain beneath the original table footprint as the camera starts moving");
        assert(hovering.windowView.width === landed.windowView.width && hovering.contact === landed.contact &&
          hovering.assembly.bottom < landed.assembly.bottom - 10,
          "The camera should hold still until the crystal lands");
        seek(.88);
        const close = measure();
        assert(close.inlayWidth > landed.inlayWidth &&
          Math.abs(close.assembly.width / close.inlayWidth - landed.assembly.width / landed.inlayWidth) < .005 &&
          Math.abs(close.contact - close.assembly.bottom) < 2,
          "The camera should enlarge the table and crystal together while the pedestal stays seated");
        const foregroundGrowth = close.inlayWidth / landed.inlayWidth;
        const roomGrowth = close.windowView.width / landed.windowView.width;
        assert(foregroundGrowth > roomGrowth &&
          Math.abs(close.floor.width / landed.floor.width - roomGrowth) < .005,
          "The floor should travel with the room behind the table");
        const roomDim = () => Number(doc().defaultView.getComputedStyle(home, "::after").opacity);
        seek(.92);
        assert(roomDim() > 0 && roomDim() < 1 && style(home).opacity === "1",
          "The moving night room should dim before the daylight room becomes visible");
        seek(.95);
        const settledRoom = measure();
        assert(roomDim() === 1 && style(home).opacity === "1",
          "The night background should be fully covered at the handoff");
        seek(.98);
        const daylight = measure();
        daybreakGlass = find(".orb-lens").getBoundingClientRect();
        assert(roomDim() === 1 && Number(style(home).opacity) < 1 &&
          settledRoom.windowView.width === daylight.windowView.width && settledRoom.contact === daylight.contact,
          "Daylight should fade in from the covered night room after the camera has settled");
      } finally {
        for (const animation of cameraSequence) {
          animation.currentTime = 0;
          animation.play();
        }
      }
    }
    await waitFor(() => home.hidden && !game.inert, "The summoning did not reach placement", 12000);
    if (daybreakGlass) {
      const placementGlass = find(".orb-lens").getBoundingClientRect();
      assert(["left", "top", "width", "height"].every(key => Math.abs(daybreakGlass[key] - placementGlass[key]) < .1),
        "The crystal glass moved or resized when the intro animation ended");
    }
    assert(camera() === "both", "Placement should briefly show both territories before zooming");
    await waitCamera("own");
    if (duration) {
      assert(find(".battlefield-scene").getAnimations().some(animation => animation.transitionProperty === "transform"),
        "The camera should animate from overview to the player’s territory");
    }
    assert(shadows().every(layer => layer.hidden), "Placement should show both territories clear of mist");
    const cards = () => [...doc().querySelectorAll(".dragon-card")];
    const ownDragonCount = () => doc().querySelectorAll(".own .dragon-art-layer img").length;
    const cell = label => find(`#own-board button[aria-label="${label}"]`);
    assert(cards().length === 5 && ownDragonCount() === 0 && !find("#begin").hidden && find("#begin").disabled,
      "Placement should start with five cards, an empty board, and a disabled Start button");
    assert(cards().map(card => card.querySelectorAll(".dragon-card-shape i").length).join() === "2,3,3,4,5",
      "Each card should show its complete footprint");
    assert(cards().map(card => card.querySelector("strong").textContent).join() === "Thornwing,Elderwyrm,Embercrest,Duskfang,Frostscale",
      "The placement cards should follow the roster names in footprint order");
    const portraitFiles = cards().map(card => new URL(card.querySelector("img").src).pathname.split("/").at(-1));
    assert(portraitFiles.join() === "thornwing-coppercrest-portrait.png,elderwyrm-right-motion.png,embercrest-straight.webp,duskfang-right.webp,frostscale-v2.webp",
      "Each portrait should stay with its dragon when display names and art paths change");
    const frostscaleTiles = [...cards()[4].querySelectorAll(".dragon-card-shape i")];
    assert(frostscaleTiles.filter(tile => tile.style.gridRowStart === "1").length === 3,
      "Frostscale’s card should show three cells in the top row");
    assert(cards()[4].querySelector("img").style.rotate === "180deg",
      "Frostscale’s portrait should match its starting footprint");
    cards()[0].click();
    cell("A1").click();
    assert(ownDragonCount() === 0 && !find(".dragon-card-flight"), "An invalid placement summoned a dragon");
    const shapeBefore = cards()[0].querySelector(".dragon-card-shape").innerHTML;
    find("#rotate-card").click();
    assert(cards()[0].querySelector(".dragon-card-shape").innerHTML !== shapeBefore, "Card rotation did not update the footprint");
    find("#rotate-card").click();
    assert(cards()[0].querySelector(".dragon-card-shape").innerHTML === shapeBefore, "Thornwing should toggle through two orientations");
    find("#rotate-card").click();
    cell("C3").click();
    if (duration) {
      assert(find(".dragon-card-flight") && find('.own [data-dragon="thorn"][data-summoning]'),
        "The portrait should fly from the card before the board sprite appears");
    }
    await waitFor(() => !find(".dragon-card-flight"), "The summoning portrait did not land");
    assert(ownDragonCount() === 1 && cards()[0].hasAttribute("data-placed"), "The summoned dragon did not appear");
    const thornCells = () => [...doc().querySelectorAll("#own-board button.thorn")].map(tile => tile.getAttribute("aria-label").split(",")[0]).join();
    assert(thornCells() === "C2,C3", "Down should place Thornwing in one column");
    find("#rotate").click();
    assert(thornCells() === "B3,C3", "Placed Thornwing should toggle from Down to Right");
    find("#rotate").click();
    assert(thornCells() === "C2,C3", "Placed Thornwing should toggle from Right to Down");
    await reload();
    assert(find("#throne-room").hidden && !find("#game-interface").inert, "Reload did not resume placement");
    await waitCamera("own");
    assert(ownDragonCount() === 1 && cards()[0].hasAttribute("data-placed") && !find(".dragon-card-flight"),
      "Resuming placement should preserve the existing dragon and leave the other cards available");
    for (const [index, target] of ["F3", "J3", "C10", "J8"].entries()) {
      cards()[index + 1].click();
      if (index === 1) {
        const embercrestShape = cards()[2].querySelector(".dragon-card-shape");
        const right = embercrestShape.innerHTML;
        find("#rotate-card").click();
        assert(embercrestShape.innerHTML !== right, "Embercrest should rotate to Down");
        find("#rotate-card").click();
        assert(embercrestShape.innerHTML === right, "Embercrest should toggle back to Right");
      }
      cell(target).click();
    }
    const begin = find("#begin");
    await waitFor(() => !begin.disabled, "Placing all five dragons did not enable Start");
    assert(ownDragonCount() === 5, "All five dragons should be on the board before the duel starts");
    const elderwyrm = find('.own .dragon-art-layer img[data-dragon="elderwyrm"]');
    assert(new URL(elderwyrm.src).pathname.endsWith("/elderwyrm-right.png"),
      "The player’s Elderwyrm should use the registered Right sprite");
    await elderwyrm.decode();
    const sprites = [...doc().querySelectorAll('.own .dragon-art-layer img[data-dragon]')];
    assert(sprites.at(-1).dataset.dragon === "duskfang",
      "The lower-row square dragon should draw in front of the dragon placed after it");
    const frostscaleCells = [...doc().querySelectorAll("#own-board button.frostscale")].map(tile => tile.getAttribute("aria-label").split(",")[0]);
    assert(frostscaleCells.join() === "H7,I7,J7,H8,J8", "Frostscale should land with the same three-across-top footprint");
    const startIcon = begin.querySelector("img");
    const forfeit = find("#forfeit");
    const forfeitIcon = forfeit.querySelector("img");
    await Promise.all([startIcon.decode(), forfeitIcon.decode()]);
    const emblem = startIcon.getBoundingClientRect();
    const tally = find("#player-dueler .dragon-emblem").getBoundingClientRect();
    const rivalTally = find("#rival-dueler .dragon-emblem").getBoundingClientRect();
    const flag = forfeitIcon.getBoundingClientRect();
    const style = doc().defaultView.getComputedStyle.bind(doc().defaultView);
    const ownLabel = find("#own-count-label");
    const rivalLabel = find("#rival-count-label");
    assert(style(find("#own-count")).fontSize === style(ownLabel).fontSize &&
      style(find("#rival-count")).fontSize === style(rivalLabel).fontSize &&
      find("#rival-count").textContent === "5/5" && rivalLabel.textContent === "Placed",
      "Both placement counts should match their label size and show the opponent ready");
    assert(style(ownLabel).fontSize === "19px" && style(rivalLabel).fontSize === "19px",
      "Both placement counts should use 19 px type");
    if (duration) {
      assert(style(begin).animationName === "duel-start-glow" && style(begin).animationIterationCount === "infinite",
        "Start should keep pulsing until the duel begins");
    }
    assert(begin.closest("#player-dueler") && Math.abs(emblem.width - tally.width) < 1 &&
      Math.abs(emblem.left - tally.left) < 1 && emblem.top > tally.bottom,
      "Start should align under the player’s dragon count emblem");
    assert(forfeit.closest("#rival-dueler") && Math.abs(flag.width - rivalTally.width) < 1 &&
      Math.abs(flag.left - rivalTally.left) < 1 && flag.top > rivalTally.bottom,
      "Forfeit should align under the opponent’s dragon count emblem");
    begin.click();
    await waitCamera("both");
    assert(begin.hidden, "Start should disappear during the duel");
    assert(find("#rival-count").textContent === "5" && rivalLabel.textContent === "Dragons left",
      "The opponent HUD should switch to a remaining-dragon count when the duel begins");
    assert(style(forfeit).fontSize === style(rivalLabel).fontSize,
      "Forfeit should match the Dragons left label size during the duel");
    assert(find("#dragon-deck").hidden && !find("#battle-controls").hidden, "Battle should swap the cards for the spell scrolls");
    assert(shadows().every(layer => !layer.hidden), "Beginning the duel did not show fog on both territories");
    if (find("#orb").classList.contains("mist-arriving")) {
      assert(find("#firebolt").disabled, "A spell was available while mist was still rolling in");
    }
    await waitFor(() => !find("#firebolt").disabled, "The starting turn did not unlock after the mist settled");
  }));

test("Cancel keeps the saved duel, and confirming Forfeit clears it across reloads", () =>
  inDuel(duelFixture({ placement: true }), async ({ find, reload, storage }) => {
    const legacyKey = "wyverwager.local-duel.v6";
    const legacySave = JSON.parse(storage.get(saveKey));
    legacySave.version = 6;
    storage.set(legacyKey, JSON.stringify(legacySave));
    const dialog = find("#confirm-home");
    const room = find("#throne-room");
    find("#forfeit").click();
    assert(dialog.open && room.hidden, "Home opened before the player confirmed");
    dialog.querySelector('button[value="cancel"]').click();
    await waitFor(() => !dialog.open, "Cancel did not dismiss the confirmation");
    assert(room.hidden && !find("#game-interface").inert, "Cancel changed the current duel");
    await reload();
    assert(find("#throne-room").hidden && !find("#game-interface").inert, "Cancel did not preserve the duel after reload");
    find("#forfeit").click();
    find('#confirm-home button[value="ok"]').click();
    await waitFor(() => !find("#throne-room").hidden, "OK did not return to the throne room");
    assert(!storage.has(saveKey) && !storage.has(legacyKey), "Home did not clear current and older saves");
    await reload();
    assert(!find("#throne-room").hidden && find("#game-interface").inert, "Reload returned to the discarded duel");
  }));

test("Focused placement shows all five dragons and keeps all 196 cells reachable on a 4:3 screen", () =>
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

async function fogAlpha(fog, ...cells) {
  const image = new Image();
  image.src = fog.style.maskImage.slice(5, -2);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0);
  const bounds = fog.getBoundingClientRect();
  return cells.map(cell => {
    const rect = cell.getBoundingClientRect();
    const x = (rect.left + rect.width / 2 - bounds.left) * canvas.width / bounds.width;
    const y = (rect.top + rect.height / 2 - bounds.top) * canvas.height / bounds.height;
    return context.getImageData(x, y, 1, 1).data[3];
  });
}

for (const zoom of [true, false]) {
  test("Incoming attacks preserve drifting fog with Zoom " + (zoom ? "on" : "off"), () => {
    const duel = duelFixture({ zoom });
    duel.round();
    return inDuel(duel, async ({ doc, find, waitCamera }) => {
      await waitCamera(zoom ? "own" : "both");
      const fog = find(".own-shadow");
      const rivalFog = find(".rival-shadow");
      await waitFor(() => fog.style.maskImage && rivalFog.style.maskImage, "Initial fog masks did not load");
      const mask = fog.style.maskImage;
      const rivalMask = rivalFog.style.maskImage;
      const mist = find(".own-shadow .mist-drift").getAnimations()[0];
      assert(mask.includes("data:image/png;") && mist, "The raster fog mask or drift animation is missing");
      const revealed = () => [...doc().querySelectorAll("#own-board .cell:is(.miss, .hit, .kill, .mana)")];
      const previousHits = new Set(revealed());
      const changes = [];
      const observer = new MutationObserver(records => changes.push(...records));
      observer.observe(fog, { attributes: true, attributeFilter: ["style", "hidden", "class"] });
      try {
        find("#meditate").click();
        await waitFor(() => fog.style.maskImage !== mask, "Incoming attack did not update the mask image");
        assert(find(".own-shadow") === fog, "The fog layer was replaced during reveal");
        assert(!fog.hidden && doc().defaultView.getComputedStyle(fog).opacity === "1", "Fog disappeared at reveal");
        assert(changes.length === 1 && changes[0].attributeName === "style", "Fog changed beyond swapping the decoded mask");
        assert(rivalFog.style.maskImage === rivalMask, "An incoming attack changed the opponent’s fog mask");
        assert(find(".own-shadow .mist-drift").getAnimations()[0] === mist, "The fog drift restarted at reveal");
        const hit = revealed().find(cell => !previousHits.has(cell));
        assert(hit, "Incoming attack recorded no revealed cell");
        const [hitAlpha] = await fogAlpha(fog, hit);
        assert(hitAlpha === 0, "The incoming attack's mask pixel is still opaque");
      } finally {
        observer.disconnect();
      }
    });
  });
}

test("Safari mist reveal clears outgoing hits, preserves other cells, and survives reload", () =>
  inDuel(duelFixture(), async ({ find, reload }) => {
    const targetCell = '#rival-board .cell[aria-label^="B9,"]';
    const neighborCell = '#rival-board .cell[aria-label^="C9,"]';
    const fog = find(".rival-shadow");
    const target = find(targetCell);
    const neighbor = find(neighborCell);
    await waitFor(() => fog.style.maskImage, "Initial opponent fog mask did not load");
    const originalMask = fog.style.maskImage;
    assert((await fogAlpha(fog, target))[0] === 255, "The target started with a hole in the mist");
    find("#firebolt").click();
    target.click();
    await waitFor(() => fog.style.maskImage !== originalMask, "The outgoing attack did not update the mask image");
    const [hit, untouched] = await fogAlpha(fog, target, neighbor);
    assert(hit === 0 && untouched === 255, "The mask failed to open just the attacked cell");
    find("#reveal-territory").click();
    assert(find(".own-shadow").hidden && !fog.hidden, "Reveal did not clear only the player's mist");
    await reload();
    assert(find(".own-shadow").hidden, "The Reveal setting did not survive reload");
    find("#reveal-territory").click();
    assert(!find(".own-shadow").hidden, "Turning Reveal off did not restore the player's mist");
    const savedFog = find(".rival-shadow");
    await waitFor(() => savedFog.style.maskImage, "Saved opponent fog mask did not load");
    const [savedHit, savedUntouched] = await fogAlpha(savedFog, find(targetCell), find(neighborCell));
    assert(savedHit === 0 && savedUntouched === 255, "The cutout did not survive reload");
  }));

for (const direction of ["west", "north"]) {
  test(`Thornwing's ${direction} sprite lifts its head and rears while casting`, () =>
    inDuel(thornwingCastFixture(direction), async ({ find, doc }) => {
      const thorn = find("#own-board img.thornwing-sprite");
      assert(new URL(thorn.src).pathname.endsWith("thornwing-coppercrest-" + direction + ".png"),
        "The expected Thornwing artwork was not selected");
      const shadow = find("#own-board .thornwing-ground-shadow");
      assert(shadow?.dataset.direction === direction, "The ground shadow should match Thornwing’s orientation");
      const shadowStyle = doc.defaultView.getComputedStyle(shadow);
      assert(shadowStyle.backgroundImage.includes("radial-gradient") && shadowStyle.pointerEvents === "none",
        "The shadow should render without intercepting grid input");
      await thorn.decode();
      if (doc.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      assert(!thorn.getAnimations().some(animation => animation.animationName === "thornwing-idle"),
        "Thornwing should hold its scale at rest");
      const lift = await waitFor(() => find("#own-board .thornwing-motion-frame[data-frame=lift]"),
        "Thornwing did not lift its head", 33_000);
      assert(shadow.isConnected, "The ground shadow should stay in place during the head lift");
      if (direction === "north") {
        assert(thorn.hasAttribute("data-head-replaced") && !thorn.hasAttribute("data-motion-covered"),
          "The vertical head lift must keep the standing body and wings visible");
        assert(doc.defaultView.getComputedStyle(lift).clipPath.startsWith("polygon("),
          "The vertical head-lift frame must be clipped to the head");
      }
      const breath = find("#own-board .thornwing-breath");
      assert(breath?.style.left && breath.style.top, "Thornwing’s smoke should be anchored at its muzzle");
      await waitFor(() => find("#own-board .thornwing-motion-frame[data-frame=look-near]"),
        "Thornwing did not turn its head toward the camera");
      await waitFor(() => find("#own-board .thornwing-motion-frame[data-frame=look-far]"),
        "Thornwing did not turn its head back toward the opponent");
      find("#firebolt").click();
      find('#rival-board button[aria-label="A1, unrevealed"]').click();
      const bolt = await waitFor(() => find(".cast-lightning--mouth"), "Thornwing did not launch lightning from its mouth");
      const flash = find(".cast-mouth-flash");
      const [flight] = bolt.getAnimations();
      const [burst] = flash.getAnimations();
      const [start, visible, forward] = flight.effect.getKeyframes();
      assert(start.opacity === "0" && start.left === flash.style.left && start.top === flash.style.top &&
        visible.left === start.left && visible.top === start.top && Number(visible.opacity) > 0,
        "The first visible bolt must start at the mouth flash");
      assert(parseFloat(forward.left) > parseFloat(start.left) &&
        flight.effect.getTiming().delay === burst.effect.getTiming().delay,
        "The bolt should leave the mouth toward the opponent in sync with the flash");
      await waitFor(() => find("#own-board .thornwing-motion-frame[data-frame=cast]"),
        "Thornwing did not rear up while casting");
    }));

  for (const damage of ["tail", "chest", "fallen"]) {
    test(`Thornwing renders the ${direction} ${damage} pose after replaying the hit`, () =>
      inDuel(thornwingCastFixture(direction, damage), async ({ find, doc }) => {
        const sprite = find('#own-board img[data-dragon="thorn"]');
        assert(sprite?.src.endsWith(`thornwing-${direction}-${damage}.png`), "Wrong Thornwing hit-state artwork");
        await sprite.decode();
        assert(sprite.classList.contains("fallen-dragon") === (damage === "fallen"), "The dead pose should render as fallen");
        if (damage !== "fallen") {
          assert(!find("#own-board .dragon-wounds"), "The visible wound should come from the painted sprite");
          if (!doc.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            const turn = await waitFor(() => find(`#own-board [data-frame="${damage}-look-near"]`),
              "The wounded Thornwing did not turn its head", 34_000);
            assert(sprite.hasAttribute("data-head-replaced") && !sprite.hasAttribute("data-motion-covered"),
              "The wounded body and wings should stay visible through the glance");
            assert(doc.defaultView.getComputedStyle(turn).clipPath.startsWith("polygon(") &&
              find("#own-board .thornwing-breath"), "The wounded head needs its own mask and nostril smoke");
          }
          find("#reveal-territory").click();
          assert(!find('#own-board img[data-dragon="thorn"]'), "The wounded sprite should not reveal the untouched cell through mist");
          assert(find("#own-board .dragon-wounds"), "The struck cell needs its clipped view of the painted wound");
        }
      }));
  }
}

test("Clicking Thornwing's visible wing outside its footprint selects the whole dragon", () =>
  inDuel(duelFixture({ placement: true, thornDirection: "west" }), async ({ find, doc, waitCamera }) => {
    await waitCamera("own");
    await waitForCameraMotion(find);
    const board = find("#own-board");
    const sprite = find("#own-board img.thornwing-sprite");
    await sprite.decode();
    const sample = doc().createElement("canvas");
    sample.width = sample.height = 32;
    const ctx = sample.getContext("2d");
    ctx.drawImage(sprite, 0, 0, 32, 32);
    const alpha = ctx.getImageData(0, 0, 32, 32).data;
    const scene = find(".battlefield-scene");
    const bounds = scene.getBoundingClientRect();
    const scale = bounds.width / scene.offsetWidth;
    const projection = new DOMMatrix(doc().defaultView.getComputedStyle(board).transform);
    const field = board.parentElement;
    const width = board.offsetWidth / 100;
    const px = property => Number.parseFloat(sprite.style[property]) * width;
    const x0 = px("left") - px("width") / 2;
    const y0 = px("top") - px("height") / 2;
    let clicked = false;
    for (let i = 0; i < 32 * 32 && !clicked; i++) {
      if (alpha[i * 4 + 3] < 240) continue;
      const point = projection.transformPoint({
        x: x0 + px("width") * (i % 32 + .5) / 32,
        y: y0 + px("height") * (Math.floor(i / 32) + .5) / 32,
      });
      const clientX = bounds.left + scale * (field.offsetLeft + point.x / point.w);
      const clientY = bounds.top + scale * (field.offsetTop + point.y / point.w);
      const cell = doc().elementFromPoint(clientX, clientY)?.closest("#own-board button.cell:not(.occupied)");
      if (!cell) continue;
      cell.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1, clientX, clientY }));
      clicked = true;
    }
    assert(clicked && !find("#rotate").hidden &&
      find("#rotate").getAttribute("aria-label") === "Rotate Thornwing", "Clicking the wing did not select Thornwing");
  }));

test("Spellcasting animates the caster before revealing impacts and keeps opponent casters hidden", () =>
  inDuel(duelFixture(), async ({ find, doc }) => {
    if (doc.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const target = find('#rival-board button[aria-label="A1, unrevealed"]');
    find("#firebolt").click();
    target.click();
    await waitFor(() => find("#player-dueler[data-casting=firebolt]"), "Player portrait did not animate");
    assert(find(".casting-dragon-art img"), "The player's casting dragon was hidden by mist");
    assert(find(".cast-lightning"), "The casting dragon did not launch lightning");
    assert(target.getAttribute("aria-label").endsWith("unrevealed"), "Impact appeared before the spell landed");
    await waitFor(() => !target.getAttribute("aria-label").endsWith("unrevealed"), "Lightning never resolved");
    await waitFor(() => find("#rival-dueler[data-casting]"), "Opponent portrait did not animate");
    assert(!find(".cast-effect, .casting-dragon-art img"), "The opponent exposed a dragon while casting");
  }));

test("Dragon Fury launches from each surviving dragon and Meditate animates only the avatar", async () => {
  const duel = duelFixture();
  const fallen = footprint(duel.state.sides.challenger.placements.thorn);
  for (const { row, column } of fallen) duel.round(meditate, bolt(row, column));
  while (duel.state.sides.challenger.mana < 60) duel.round();
  await inDuel(duel, async ({ find, doc }) => {
    if (doc.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    find("#dragonFury").click();
    await waitFor(() => find("#player-dueler[data-casting=dragonFury]"), "Dragon Fury did not start");
    assert(doc.querySelectorAll(".cast-fireball").length === 4, "Dragon Fury did not launch from each living dragon");
    assert(!find('.casting-dragon-art [data-dragon="thorn"]'), "A fallen dragon cast Dragon Fury");
  });
  await inDuel(duelFixture(), async ({ find, doc }) => {
    if (doc.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    find("#meditate").click();
    await waitFor(() => find("#player-dueler[data-casting=meditate]"), "Meditate did not animate the avatar");
    assert(!find(".cast-effect, .casting-dragon-art img"), "Meditate created a battlefield attack effect");
  });
});

test("The opponent preserves the player's status while it is being written", () =>
  inDuel(duelFixture(), async ({ find }) => {
    find("#firebolt").click();
    find('#rival-board button[aria-label="A1, unrevealed"]').click();
    const message = find("#message");
    await waitFor(() => message.textContent.includes("You cast"), "The player's cast never finished");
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
