// Units are board cells. X increases to the right, Z increases toward the player,
// and Y is height above the ground. Right is the neutral body pose.
export const directions = ["Right", "Down", "Left", "Up"];
export const occupied = [[.5, .5], [-.5, .5], [-.5, -.5]];
const palette = {
  skin: [.24, .39, .24], belly: [.56, .46, .25], mane: [.55, .20, .085],
  ridge: [.70, .32, .12], horn: [.73, .63, .41], nail: [.75, .68, .52],
  eye: [.96, .59, .11], pupil: [.09, .06, .03],
};
const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const mul = (a, n) => a.map(v => v * n);
const unit = a => mul(a, 1 / (Math.hypot(...a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, t) => add(mul(a, 1 - t), mul(b, t));
const UP = [0, 1, 0];
const heading = (angle) => [Math.cos(angle), 0, Math.sin(angle)];
const yaw = ([x, y, z], angle) => [
  x * Math.cos(angle) - z * Math.sin(angle), y,
  x * Math.sin(angle) + z * Math.cos(angle),
];

const tailAndTrunk = [
  [-1.24, .13, -1.13, .012, .014], [-1.09, .105, -.98, .039, .038],
  [-.91, .16, -.73, .068, .071], [-.70, .25, -.57, .125, .112],
  [-.53, .29, -.45, .212, .167], [-.53, .24, -.10, .206, .180],
  [-.53, .235, .27, .222, .191], [-.34, .245, .48, .231, .185],
  [.00, .285, .51, .229, .190], [.35, .35, .50, .224, .185],
  [.54, .42, .50, .195, .177],
];

function spline(points, subdivisions) {
  const samples = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[i];
    const c = points[i + 1];
    const d = points[Math.min(points.length - 1, i + 2)];
    for (let j = 0; j < subdivisions; j++) {
      const t = j / subdivisions;
      samples.push(b.map((v, k) => .5 * ((2 * v) + (-a[k] + c[k]) * t +
        (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t ** 2 +
        (-a[k] + 3 * v - 3 * c[k] + d[k]) * t ** 3)));
    }
  }
  return [...samples, points.at(-1)];
}

function meshBuilder() {
  const buffer = [];
  const point = (vertex, normal, color) => buffer.push(...vertex, ...normal, ...color);
  function tube(points, color, { sides = 16, segments = 5, belly = false, texture = false } = {}) {
    const paths = spline(points, segments);
    const rings = paths.map((p, i) => {
      const center = p.slice(0, 3);
      const tangent = unit(sub(paths[Math.min(i + 1, paths.length - 1)].slice(0, 3),
        paths[Math.max(0, i - 1)].slice(0, 3)));
      const across = unit(cross(Math.abs(tangent[1]) > .98 ? [0, 0, 1] : UP, tangent));
      const high = unit(cross(tangent, across));
      return Array.from({ length: sides }, (_, j) => {
        const theta = j / sides * Math.PI * 2;
        const u = Math.cos(theta), v = Math.sin(theta);
        const n = unit(add(mul(across, u), mul(high, v)));
        const fine = texture ? 1 + .046 * Math.cos(j * Math.PI) * Math.sin(i * 2.4) : 1;
        return { n, p: add(center, add(mul(across, u * Math.max(.002, p[3]) * fine),
          mul(high, v * Math.max(.002, p[4]) * fine))) };
      });
    });
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < sides; j++) {
        const next = (j + 1) % sides;
        const verts = [rings[i][j], rings[i][next], rings[i + 1][next], rings[i + 1][j]];
        const base = belly && Math.sin((j + .5) / sides * Math.PI * 2) < -.50 ? palette.belly : color;
        const tint = texture ? .91 + .16 * (.5 + .5 * Math.sin(i * 1.9 + j * 3.1)) : 1;
        for (const k of [0, 1, 2, 0, 2, 3]) point(verts[k].p, verts[k].n, mul(base, tint));
      }
    }
  }

  function ellipsoid(center, radii, color, angle = 0) {
    const rings = 9, sides = 16;
    const p = (row, col) => {
      const v = row / rings * Math.PI, u = col / sides * Math.PI * 2;
      const n = [Math.cos(u) * Math.sin(v), Math.cos(v), Math.sin(u) * Math.sin(v)];
      return { n: yaw(n, angle), p: add(center, yaw(n.map((x, i) => x * radii[i]), angle)) };
    };
    for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
      const verts = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)];
      for (const k of [0, 1, 2, 0, 2, 3]) point(verts[k].p, verts[k].n, color);
    }
  }
  return { tube, ellipsoid, get buffer() { return new Float32Array(buffer); } };
}

const yawForPose = index => index * Math.PI / 2;

function leg(mesh, girdle, headingAngle, side, front, pose) {
  const outward = heading(headingAngle + side * Math.PI / 2);
  const forward = heading(headingAngle);
  const stance = front ? .163 : pose === 3 ? .125 : .165;
  const hip = add(girdle, mul(outward, front ? .126 : .149));
  const knee = add(add(hip, mul(outward, .070)), add(mul(forward, front ? .035 : .11), [0, -.14, 0]));
  const paw = add(add([girdle[0], .038, girdle[2]], mul(outward, stance)),
    mul(forward, front ? .095 : .075));
  const hock = add(mix(knee, paw, .72), add(mul(forward, front ? -.039 : -.073), [0, .037, 0]));
  const legRadius = front ? .060 : .098;
  mesh.tube([
    [...hip, legRadius, legRadius * .92], [...knee, .058, .056],
    [...hock, .039, .042], [...paw, .042, .033],
  ], palette.skin, { sides: 13, texture: true });
  mesh.ellipsoid(knee, [legRadius * .76, legRadius * .72, legRadius * .76], palette.skin);

  let angle = headingAngle + side * .19;
  // These are local foot corrections. The root, knee, hock and paw center
  // remain connected and the paw never leaves its legal end cell.
  if (!front && pose === 0 && side === 1) angle = Math.PI * .30;
  if (!front && pose === 1 && side === 1) angle = Math.PI - .08;
  const toeBearing = heading(angle);
  const toeAcross = heading(angle + Math.PI / 2);
  mesh.ellipsoid(add(paw, mul(toeBearing, .032)), [.080, .036, .057], palette.skin, angle);
  const contacts = [];
  for (let digit = 0; digit < 4; digit++) {
    const spread = (digit - 1.5) * .028;
    const length = .127 - Math.abs(digit - 1.5) * .018;
    const start = add(paw, mul(toeAcross, spread));
    const tip = add(add(paw, mul(toeAcross, spread * 1.54)), mul(toeBearing, length));
    tip[1] = .013;
    const middle = mix(start, tip, .56);
    middle[1] = .023;
    mesh.tube([[...start, .022, .020], [...middle, .018, .016], [...tip, .010, .010]], palette.skin,
      { sides: 8, segments: 3 });
    const nail = add(tip, mul(toeBearing, .041));
    nail[1] = .008;
    mesh.tube([[...middle, .015, .011], [...tip, .012, .008], [...nail, .002, .002]], palette.nail,
      { sides: 8, segments: 3 });
    contacts.push(nail);
  }
  return { side, hip, knee, hock, paw, toes: contacts, girdle, bearing: angle };
}

function mane(mesh, path) {
  const samples = spline(path, 3);
  const crest = samples.map(([x, y, z, , radius]) =>
    [x, y + radius * .90, z, Math.max(.004, radius * .15), Math.max(.004, radius * .20)]);
  mesh.tube(crest, palette.mane, { sides: 8, segments: 2 });
  for (let i = 1; i < samples.length - 1; i++) {
    const [x, y, z, , radius] = samples[i];
    const root = [x, y + radius * .88, z];
    const size = Math.min(.115, Math.max(.021, radius * .71));
    const backward = unit(sub(samples[i - 1].slice(0, 3), samples[i + 1].slice(0, 3)));
    const across = unit(cross(UP, backward));
    const side = mul(across, (i % 2 ? 1 : -1) * size * .22);
    const peak = add(add(root, side), add(mul(backward, size * .29), [0, size * .41, 0]));
    const tip = add(peak, add(mul(backward, size * .70), [0, size * .09, 0]));
    mesh.tube([
      [...root, size * .26, size * .23], [...peak, size * .15, size * .12], [...tip, .002, .002],
    ], i % 3 ? palette.mane : palette.ridge, { sides: 7, segments: 3 });
  }
}

function face(mesh, base) {
  const at = (x, y, z) => add(base, [x, y, z]);
  const tube = (points, color, options) => mesh.tube(points.map(p => [...at(...p.slice(0, 3)), ...p.slice(3)]),
    color, options);
  mesh.ellipsoid(at(.015, .006, 0), [.167, .114, .118], palette.skin);
  mesh.ellipsoid(at(.137, -.023, 0), [.146, .062, .073], palette.skin);
  mesh.ellipsoid(at(.164, -.071, 0), [.132, .038, .070], palette.belly);
  mesh.ellipsoid(at(.258, -.021, 0), [.053, .044, .066], palette.skin);
  for (const side of [-1, 1]) {
    mesh.ellipsoid(at(.245, -.011, side * .056), [.022, .013, .009], palette.pupil);
    mesh.ellipsoid(at(.070, .034, side * .096), [.037, .025, .017], palette.eye, -.10);
    mesh.ellipsoid(at(.080, .033, side * .110), [.009, .020, .007], palette.pupil);
    mesh.ellipsoid(at(.052, .063, side * .090), [.064, .023, .026], palette.skin);
    tube([[-.07, .05, side*.073, .037, .039], [-.135, .137, side*.098, .025, .024],
      [-.212, .201, side*.144, .018, .017], [-.251, .271, side*.144, .003, .003]], palette.horn);
    tube([[-.164, .161, side*.117, .014,.013],[-.157,.224,side*.160,.010,.010],
      [-.175,.266,side*.167,.002,.002]], palette.horn);
    tube([[.230,-.054,side*.054,.008,.008],[.305,-.090,side*.136,.006,.006],
      [.382,-.101,side*.220,.005,.005],[.443,-.064,side*.232,.004,.004],
      [.436,-.028,side*.213,.001,.001]], palette.horn, { sides: 7 });
    tube([[.098,-.081,side*.035,.025,.025],[.119,-.130,side*.047,.017,.018],
      [.100,-.163,side*.048,.003,.003]], palette.mane, { sides: 9 });
  }
}

export function embercrest(pose) {
  const angle = yawForPose(pose);
  const mesh = meshBuilder();
  const trunk = tailAndTrunk.map(([x, y, z, across, high], i) =>
    [...yaw([x, y, z], angle), across * (i === 4 || i > 8 ? .97 : .86), high * .88]);
  mesh.tube(trunk, palette.skin, { sides: 24, belly: true, texture: true, segments: 9 });
  mane(mesh, trunk);
  const shoulders = yaw([.43, .36, .50], angle);
  const hips = yaw([-.53, .30, -.45], angle);
  const h = heading(angle);
  const neckEnd = add(shoulders, [pose === 2 ? .15 : .25, .47, pose === 2 ? -.16 : -.025]);
  const neck = [
    [...trunk.at(-1).slice(0, 3), .187, .155],
    [...add(shoulders, add(mul(h, .22), [0, .14, 0])), .169, .145],
    [...add(shoulders, add(mul(h, pose === 2 ? .14 : .20), [0, .29, -.011])), .130, .118],
    [...add(neckEnd, [-.10, -.102, 0]), .102, .102],
    [...neckEnd, .094, .084],
  ];
  mesh.tube(neck, palette.skin, { sides: 22, belly: true, texture: true, segments: 8 });
  mane(mesh, neck);
  face(mesh, neckEnd);
  const legs = [-1, 1].flatMap(side => [
    leg(mesh, hips, angle + Math.PI / 2, side, false, pose),
    leg(mesh, shoulders, angle, side, true, pose),
  ]);
  return {
    vertices: mesh.buffer, legs, headFacing: [1, 0, 0],
    mouth: add(neckEnd, [.284, -.063, .053]),
    cells: occupied.map(([x, z]) => yaw([x, 0, z], angle)),
    chest: shoulders, hips, bend: yaw([-.40, 0, .32], angle),
  };
}
