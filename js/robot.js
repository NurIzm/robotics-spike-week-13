// «Сортировщик цветов»: a colour sorter for SPIKE Prime, built procedurally after the teacher's building instruction (51 steps).
// It is our own model: the same parts in the same places, drawn from scratch. 1 unit = 1 LEGO module (8 mm).
// Axes of r.group: +Z is the model's front (where the cradle hangs at motor E position 0), +Y up, +X the viewer's right when
// they face the front. Origin: on the table under the turning axis. A positive motor E position turns the top towards +X.
// Four frames carry the pieces: `base` stands still, `top` turns with motor E, `chute` is the sloping chute on the top and
// `cradle` tilts on the chute's lower end with motor A. Geometry and materials are built once and shared between instances.
(function () {
  const RA = window.RA;
  const T = THREE;
  const { mergeGeometries, toCreasedNormals } = T.BufferGeometryUtils;
  const Q = Math.PI / 2, TAU = Math.PI * 2, DEG = Math.PI / 180;
  const clamp = T.MathUtils.clamp;
  const smooth = (t) => t * t * (3 - 2 * t);
  const polar = (a, r = 1) => [Math.cos(a) * r, Math.sin(a) * r];
  const wrap = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;

  const PARTS = [
    { id: 'base', name: 'Основание с отсеками', role: 'Три рамки на столе: в них пять отсеков, по одному на каждый цвет' },
    { id: 'turntable', name: 'Поворотная опора', role: 'Колесо лежит плашмя: резиновая шина не даёт модели ездить по столу' },
    { id: 'drive', name: 'Большой мотор', role: 'Порт E: поворачивает всю верхнюю часть к нужному отсеку' },
    { id: 'hub', name: 'Хаб', role: 'Мозг: хранит программу, слушает датчик и управляет моторами' },
    { id: 'chute', name: 'Жёлоб', role: 'Крутая горка: кубики съезжают по ней сами' },
    { id: 'roller', name: 'Валик', role: 'Придерживает следующий кубик, пока подаватель несёт первый' },
    { id: 'feeder', name: 'Подаватель', role: 'Средний мотор в порту A качает лоток: тот берёт один кубик, показывает датчику и сбрасывает' },
    { id: 'sensor', name: 'Датчик цвета', role: 'Порт C: смотрит на кубик в лотке и называет его цвет' },
    { id: 'bricks', name: 'Кубики', role: 'Десять кубиков 2 × 4, по два каждого из пяти цветов' },
    { id: 'cables', name: 'Кабели', role: 'Соединяют моторы и датчик с портами хаба' },
  ];
  const PORTS = { feeder: 'A', turn: 'E', color: 'C' };
  const FEEDER = { take: 355, show: 45, drop: 90 };      // motor A's three positions
  // The chambers, left to right seen from the front. `angle` is motor E's position for the chamber as a signed angle,
  // `box` the chamber's opening on the table as [x0, z0, x1, z1].
  const BINS = [
    { id: 'blue', name: 'синий', code: 3, css: '#1e6fd9', angle: -70, box: [-14.5, -0.5, -5.5, 5.75] },
    { id: 'violet', name: 'фиолетовый', code: 1, css: '#c0399f', angle: -40, box: [-14.5, 6.25, -5.5, 12.5] },
    { id: 'yellow', name: 'жёлтый', code: 7, css: '#f7cf14', angle: 0, box: [-4.5, 8.5, 4.5, 13.5] },
    { id: 'green', name: 'зелёный', code: 6, css: '#1f9d55', angle: 45, box: [5.5, 5.25, 14.5, 11.5] },
    { id: 'red', name: 'красный', code: 9, css: '#e2342b', angle: 80, box: [5.5, -1.5, 14.5, 4.75] },
  ];
  BINS.forEach((b) => { b.position = (b.angle + 360) % 360; });
  const ORDER = [6, 3, 7, 9, 1, 6, 3, 7, 9, 1];           // the ten bricks in the chute, lowest first, as the instruction shows them

  const STAGES = [
    { id: 'base', title: 'Основание с отсеками', steps: 'шаги 1–6', parts: 'Две голубые рамки 11 × 15, пурпурная рамка 7 × 11, две пурпурные балки на 11 отверстий, две чёрные балки на 15 отверстий, две жёлтые оси',
      text: 'Основание собирай перевёрнутым: положи пурпурную рамку и закрепи на её углах две голубые, а на их внешние края поставь чёрные балки. Жёлтые оси делят каждую голубую рамку пополам: получается пять отсеков. Потом переверни основание: пурпурная рамка окажется сверху.' },
    { id: 'turntable', title: 'Поворотная опора', steps: 'шаги 7–13', parts: 'Колесо с голубой шиной, серая шестерня, чёрный квадратный соединитель, две голубые балки на 7 отверстий, вторая пурпурная рамка',
      text: 'Положи колесо плашмя: его шина будет держать модель на столе. Сверху поставь шестерню и соединитель, а над ними на четырёх ножках закрепи вторую пурпурную рамку.' },
    { id: 'drive', title: 'Большой мотор и хаб', steps: 'шаги 14–19', parts: 'Большой мотор, жёлтая ось, хаб, серые соединители, жёлтая изогнутая балка',
      text: 'Проверь, что две метки на большом моторе совпали: это положение 0. Вставь в мотор жёлтую ось, положи сверху хаб и поставь мотор на рамку, осью в середину. Кабель мотора вставь в порт E.' },
    { id: 'chute', title: 'Жёлоб', steps: 'шаги 20–34', parts: 'Голубые балки для дна, чёрные балки на 15 и 9 отверстий для стенок, чёрные оси, лоток из голубых балок и жёлтой',
      text: 'Собери длинный жёлоб: голубое дно и чёрные стенки. На нижнем конце на оси качается лоток: он будет брать кубики по одному.' },
    { id: 'roller', title: 'Валик и опора жёлоба', steps: 'шаги 35–41', parts: 'Три белых круглых кубика, чёрный диск, белые соединители, вторая жёлтая изогнутая балка',
      text: 'Собери белый валик и поставь его поперёк жёлоба над лотком. Поставь жёлоб на модель и закрепи второй жёлтой балкой.' },
    { id: 'feeder', title: 'Мотор подавателя и датчик цвета', steps: 'шаги 42–49', parts: 'Средний мотор, датчик цвета, белые угловые соединители, чёрные штифты',
      text: 'Проверь метки на среднем моторе: положение 0. Надень мотор на ось лотка, а датчик цвета закрепи перед лотком, окошком к кубику. Кабель мотора вставь в порт A, кабель датчика в порт C.' },
    { id: 'bricks', title: 'Кубики', steps: 'шаги 50–51', parts: 'Десять кубиков 2 × 4: по два зелёных, синих, жёлтых, красных и пурпурных',
      text: 'Положи в жёлоб десять кубиков в один ряд, шипами вверх. Модель готова.' },
  ];

  /* ---------- Layout, in modules ---------- */
  const DROP_R = 11.5;                         // from the turning axis to where a brick leaves the cradle
  const HINGE = [0, 7.3, 9.1];                 // the cradle's axle at the chute's lower end, in the top's frame
  const SLOPE = Math.atan(3 / 4);              // the chute falls 3 modules in every 4: the yellow bent beams fit that angle
  const SEAT = [0, 1.1, -1.5];                 // a brick's middle in the cradle; s places up the chute it lies 2 s further
  const SHOW = FEEDER.show * DEG;              // the cradle's tilt when the brick faces the sensor
  // The frames' outlines [x0, z0, x1, z1, top]: a brick that misses the chambers lies on one of them, or on the table.
  // shortcut: the left frame stands one module nearer the front than the right one; in the instruction the two are level.
  // With level frames the instruction's 290 would drop the blue brick on the edge of its chamber, so on the real model the
  // drop point must sit off the turning axis. Measure both there, then level the frames here, in BINS and in baseSide.
  const FRAMES = [[-15.5, -1.5, -4.5, 13.5, 2], [4.5, -2.5, 15.5, 12.5, 2], [-5.5, 7.5, 5.5, 14.5, 3]];
  const PALE = new T.Color('#cddae2');
  const RING_OFF = '#ece3bd';
  const LED_X = -6.25, LED_PITCH = 0.84;
  // Week 9's hub (face +Z, ports A, C, E along y=0, centre button at x=0) laid flat across the model: face up, the centre
  // button to the viewer's left, ports A, C, E on the back.
  const HUB_M = new T.Matrix4().makeBasis(new T.Vector3(-1, 0, 0), new T.Vector3(0, 0, 1), new T.Vector3(0, 1, 0)).setPosition(-3.5, 9, -8.6);
  const PORT_X = { A: 4.1, C: 1.9, E: -0.3 }, PORT_Y = 10.04, PORT_Z = -8.6;

  const inside = (x, z, [x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  const dropAt = (deg, r = DROP_R) => [r * Math.sin(deg * DEG), r * Math.cos(deg * DEG)];
  // Which chamber a brick falls into when the top stands at this angle: its index in BINS, or -1 for a miss.
  const binAt = (deg) => { const [x, z] = dropAt(deg); return BINS.findIndex((b) => inside(x, z, b.box)); };

  // Everything merges as plain non-indexed triangles with normals.
  const solid = (g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; };
  const box = (w, h, d, r = 0.05, seg = 1) => solid(new T.RoundedBoxGeometry(w, h, d, seg, r));
  const brick = (w, h, d) => solid(new T.BoxGeometry(w, h, d));
  const cyl = (r, h, seg = 12) => solid(new T.CylinderGeometry(r, r, h, seg));
  // Turned around Y from a profile of [radius, y]; walking the profile, the outside is on the right.
  const lathe = (pts, seg = 24) => solid(new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), seg));
  const flat = (shape) => solid(new T.ShapeGeometry(shape, 4));
  const disc = (r, seg = 14) => solid(new T.CircleGeometry(r, seg));
  const ring = (a, b, seg = 14) => solid(new T.RingGeometry(a, b, seg, 1));

  // Extruded along +Z from 0 to depth; the bevel stays inside the nominal outline.
  const extrude = (shape, depth, bevel = 0.04, curveSegments = 6) => {
    const g = new T.ExtrudeGeometry(shape, { depth: depth - bevel * 2, curveSegments, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1 });
    g.translate(0, 0, bevel);
    g.deleteAttribute('uv');
    return toCreasedNormals(g, 0.6);
  };
  // Same, from a plan drawn in the X-Z plane, standing on y0.
  const plan = (shape, y0, h, bevel, curveSegments) => extrude(shape, h, bevel, curveSegments).rotateX(Q).translate(0, y0 + h, 0);

  const rrect = (x0, y0, x1, y1, r) => {
    const s = new T.Shape();
    s.absarc(x1 - r, y0 + r, r, -Q, 0);
    s.absarc(x1 - r, y1 - r, r, 0, Q);
    s.absarc(x0 + r, y1 - r, r, Q, 2 * Q);
    s.absarc(x0 + r, y0 + r, r, 2 * Q, 3 * Q);
    s.closePath();
    return s;
  };
  // A motor's white end seen from above: square at the back, rounded at the front (x1).
  const head = (x0, x1, z0, z1, r) => {
    const s = new T.Shape();
    s.moveTo(x0, z0);
    s.lineTo(x1 - r, z0);   // an arc right after a bare moveTo drops the moveTo point, and the outline then cuts this corner off
    s.absarc(x1 - r, z0 + r, r, -Q, 0);
    s.absarc(x1 - r, z1 - r, r, 0, Q);
    s.lineTo(x0, z1);
    s.closePath();
    return s;
  };
  // Outline of a straight Technic beam with n holes along +X, the first at the origin.
  const beamShape = (n, r = 0.49) => {
    const s = new T.Shape();
    s.absarc(0, 0, r, Q, 3 * Q);
    s.absarc(n - 1, 0, r, -Q, Q);
    s.closePath();
    return s;
  };
  const addHole = (shape, x, y, r = 0.38) => { const p = new T.Path(); p.absarc(x, y, r, 0, TAU, true); shape.holes.push(p); };
  const crossShape = (r, w) => {
    const s = new T.Shape();
    [[w, -w], [r, -w], [r, w], [w, w], [w, r], [-w, r], [-w, w], [-r, w], [-r, -w], [-w, -w], [-w, -r], [w, -r]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    return s;
  };
  const cog = (r, root, teeth) => {
    const s = new T.Shape(), step = TAU / teeth;
    for (let i = 0; i < teeth; i++) {
      [[root, -0.5], [root, -0.32], [r, -0.22], [r, 0.22], [root, 0.32], [root, 0.5]].forEach(([q, k]) => {
        const [x, y] = polar(i * step + k * step * 0.5, q);
        if (i || k > -0.5) s.lineTo(x, y); else s.moveTo(x, y);
      });
    }
    s.closePath();
    return s;
  };
  // Flat cable through points [x, y, z, ax, ay, az]: (ax, ay, az) is the side its width leans to from that point on,
  // so a path can lie flat, stand on edge and twist in between.
  const ribbon = (pts, W = 0.43, H = 0.045) => {
    let lean = [1, 0, 0];
    const sides = pts.map((p) => new T.Vector3(...(lean = p.length > 3 ? p.slice(3) : lean)));
    const at = pts.map((p) => new T.Vector3(p[0], p[1], p[2]));
    const curve = new T.CatmullRomCurve3(at, false, 'centripetal');
    const n = at.length - 1, pos = [], idx = [];
    const t = new T.Vector3(), w = new T.Vector3(), up = new T.Vector3(), p = new T.Vector3();
    let rows = 0;
    for (let k = 0; k < n; k++) {
      const steps = Math.max(2, Math.ceil(at[k].distanceTo(at[k + 1]) * 3));
      for (let i = k ? 1 : 0; i <= steps; i++, rows++) {
        const u = (k + i / steps) / n;
        curve.getPoint(u, p);
        curve.getTangent(u, t);
        w.lerpVectors(sides[k], sides[k + 1], i / steps).addScaledVector(t, -t.dot(w)).normalize();
        up.crossVectors(t, w);
        for (const [a, b] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) pos.push(p.x + w.x * W * a + up.x * H * b, p.y + w.y * W * a + up.y * H * b, p.z + w.z * W * a + up.z * H * b);
      }
    }
    for (let i = 0; i < rows - 1; i++) for (let k = 0; k < 4; k++) {
      const c0 = i * 4 + k, c1 = i * 4 + ((k + 1) % 4);
      idx.push(c0, c1, c1 + 4, c0, c1 + 4, c0 + 4);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return toCreasedNormals(g, 0.7);
  };

  const FACES = { '+x': [1, 0, 0, 0, Q, 0], '-x': [-1, 0, 0, 0, -Q, 0], '+y': [0, 1, 0, -Q, 0, 0], '-y': [0, -1, 0, Q, 0, 0], '+z': [0, 0, 1, 0, 0, 0], '-z': [0, 0, -1, 0, Math.PI, 0] };
  const compose = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(1, 1, 1));
  // A frame from where its three axes point and where its origin lies.
  const basis = (ex, ey, ez, at = [0, 0, 0]) => new T.Matrix4().makeBasis(new T.Vector3(...ex), new T.Vector3(...ey), new T.Vector3(...ez)).setPosition(...at);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const rotX = (a) => new T.Matrix4().makeRotationX(a), rotY = (a) => new T.Matrix4().makeRotationY(a);
  const move = (x, y, z) => new T.Matrix4().makeTranslation(x, y, z);
  const CHUTE_M = move(...HINGE).multiply(rotX(SLOPE));       // chute coordinates: x across, y out of the floor, z down the slope
  const UP = [0, Math.sin(SLOPE), -Math.cos(SLOPE)];          // up the slope, in the top's frame
  // A point of the chute (y out of the floor, z down the slope) in the top's frame.
  const onChute = (y, z) => [HINGE[1] + y * Math.cos(SLOPE) - z * Math.sin(SLOPE), HINGE[2] + y * Math.sin(SLOPE) + z * Math.cos(SLOPE)];

  function buildKit() {
    const plastic = (color, roughness = 0.35) => new T.MeshStandardMaterial({ color, roughness, envMapIntensity: 0.35 });
    // Holes carry a darker tone of their part so they read as depth without ambient occlusion.
    const M = {
      azure: plastic('#4fc3e3'), tyre: plastic('#4fc3e3', 0.75), magenta: plastic('#c92e85'), yellow: plastic('#fed920'), white: plastic('#eceded'),
      black: plastic('#16151a'), grey: plastic('#a9b0b5'), blue: plastic('#1f5aa8'),
      dark: plastic('#2a2d33', 0.6), face: plastic('#dfe2e4', 0.45), plate: plastic('#cdd1d4', 0.5), tan: plastic('#d8bf8a', 0.45),
      cable: plastic('#e2e5e8', 0.6), plug: plastic('#e6e2d6', 0.5), battery: plastic('#f4ce14'),
      azureRim: plastic('#2f9fc0', 0.5), azureHole: plastic('#17616f', 0.7),
      magentaRim: plastic('#8f1c5d', 0.5), magentaHole: plastic('#4d0a33', 0.7),
      yellowRim: plastic('#e8bb12', 0.5), yellowHole: plastic('#a87d05', 0.7),
      whiteRim: plastic('#d5d8da', 0.5), whiteHole: plastic('#7f868b', 0.7),
      greyRim: plastic('#7c848a', 0.5), greyHole: plastic('#3d4347', 0.7), blackHole: plastic('#050506', 0.8),
      led: new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
      ledWindow: new T.MeshBasicMaterial({ color: '#3b4a54' }),
    };
    // The five brick colours and the paper cards of the same colours that mark the chambers.
    const BRICK = {}, CARD = {};
    BINS.forEach((b) => {
      BRICK[b.code] = plastic(b.css, 0.3);
      CARD[b.code] = new T.MeshStandardMaterial({ color: new T.Color(b.css).lerp(new T.Color('#ffffff'), 0.25), roughness: 0.9, envMapIntensity: 0.2 });
    });

    const RIM = ring(0.27, 0.38), CORE = disc(0.27);
    const dimple = (add, rim, core, x, y, z, face) => {
      const [nx, ny, nz, ...rot] = FACES[face], o = 0.006;
      add(rim, RIM, x + nx * o, y + ny * o, z + nz * o, ...rot);
      add(core, CORE, x + nx * o, y + ny * o, z + nz * o, ...rot);
    };
    // A beam hole's inside, along Y through a part 1 thick: a sunk rim at each end and the narrower tube between them.
    const BORE = lathe([[0.38, 0.42], [0.285, 0.42], [0.285, -0.42], [0.38, -0.42]], 10);
    const AXLE_END = flat(crossShape(0.27, 0.09));

    // A piece: meshes merged per material, in the coordinates of its frame. `from` is where it flies in from when its stage
    // is built, `out` where it goes in the exploded view; both in the model's own axes.
    const local = (t) => (t[0] && t[0].isMatrix4 ? t[0] : compose(...t));
    const piece = (part, frame, stage, from, out, fill) => {
      const lists = new Map();
      fill((mat, g, ...t) => {
        if (!lists.has(mat)) lists.set(mat, []);
        lists.get(mat).push(g.clone().applyMatrix4(local(t)));
      });
      return { part, frame, stage, from, out, meshes: [...lists].map(([mat, list]) => ({ mat, geo: mergeGeometries(list) })) };
    };
    // Everything added through it is moved by m afterwards.
    const under = (add, m) => (mat, g, ...t) => add(mat, g.clone().applyMatrix4(local(t)), m);

    // A straight beam 1 thick, n holes along X, the holes along Z.
    const BEAMS = {};
    const beam = (n) => {
      if (BEAMS[n]) return BEAMS[n];
      const s = beamShape(n), holes = [...Array(n).keys()];
      holes.forEach((x) => addHole(s, x, 0));
      return (BEAMS[n] = { body: extrude(s, 1, 0.04, 4).translate(0, 0, -0.5), bores: mergeGeometries(holes.map((x) => BORE.clone().rotateX(Q).translate(x, 0, 0))) });
    };
    // A beam of n holes from `at` (its first hole) along `dir`, its holes looking along `hole`.
    const putBeam = (add, colour, n, at, dir, hole) => {
      const m = basis(dir, cross(hole, dir), hole, at), b = beam(n);
      add(M[colour], b.body, m);
      add(M[colour + 'Hole'], b.bores, m);
    };
    // An open frame w × d lying flat with its holes up, centred, standing on y = 0.
    const frame = (w, d) => {
      const s = rrect(-w / 2, -d / 2, w / 2, d / 2, 0.5), open = new T.Path(), a = w / 2 - 1, b = d / 2 - 1;
      open.moveTo(-a, -b); open.lineTo(-a, b); open.lineTo(a, b); open.lineTo(a, -b); open.closePath();
      s.holes.push(open);
      for (let x = -(w - 1) / 2; x <= (w - 1) / 2; x++) { addHole(s, x, -(d - 1) / 2, 0.36); addHole(s, x, (d - 1) / 2, 0.36); }
      for (let z = -(d - 3) / 2; z <= (d - 3) / 2; z++) { addHole(s, -(w - 1) / 2, z, 0.36); addHole(s, (w - 1) / 2, z, 0.36); }
      return plan(s, 0, 1, 0, 4);
    };
    // The frame's holes that open sideways, every second one.
    const sideHoles = (add, colour, w, d, cx, y, cz) => {
      const rim = M[colour + 'Rim'], core = M[colour + 'Hole'];
      for (let x = -(w - 1) / 2 + 1; x < w / 2 - 1; x += 2) { dimple(add, rim, core, cx + x, y, cz + d / 2, '+z'); dimple(add, rim, core, cx + x, y, cz - d / 2, '-z'); }
      for (let z = -(d - 1) / 2 + 1; z < d / 2 - 1; z += 2) { dimple(add, rim, core, cx + w / 2, y, cz + z, '+x'); dimple(add, rim, core, cx - w / 2, y, cz + z, '-x'); }
    };
    const pinUp = (add, mat, x, y, z, len) => {
      add(mat, cyl(0.24, len, 10), x, y + len / 2, z);
      add(M.dark, disc(0.13, 8), x, y + len + 0.005, z, -Q);
    };
    const axleX = (add, mat, x0, x1, y, z, r = 0.2) => add(mat, cyl(r, x1 - x0, 8), (x0 + x1) / 2, y, z, 0, 0, Q);

    /* ---------- Stage 1: the base. Two azure frames on black beams, a magenta frame on top of their front corners ---------- */
    const FRAME_A = frame(11, 15), FRAME_M = frame(11, 7);
    const baseMid = piece('base', 'base', 0, [0, 5, 7], [0, 0, 5], (add) => {
      add(M.magenta, FRAME_M, 0, 2, 11);
      sideHoles(add, 'magenta', 11, 7, 0, 2.5, 11);
      // Two beams on the table: under the frame's front edge, and under the azure frames' corners at its back edge.
      for (const z of [14, 8]) putBeam(add, 'magenta', 11, [-5, 0.5, z], [1, 0, 0], [0, 1, 0]);
      add(M.grey, box(2, 1, 0.9, 0.2, 2), 0, 1.5, 14);                            // the connector between the two layers
      for (const x of [-0.5, 0.5]) dimple(add, M.greyRim, M.greyHole, x, 1.5, 14.45, '+z');
    });
    // An azure frame 11 × 15 one module up, a black beam under its outer edge and a yellow axle across its middle.
    const baseSide = (side, cz) => piece('base', 'base', 0, [side * 9, 5, 0], [side * 5, 0, 0], (add) => {
      const cx = side * 10;
      add(M.azure, FRAME_A, cx, 1, cz);
      sideHoles(add, 'azure', 11, 15, cx, 1.5, cz);
      putBeam(add, 'black', 15, [side * 15, 0.5, cz - 7], [0, 0, 1], [1, 0, 0]);
      axleX(add, M.yellow, cx - 5.4, cx + 5.4, 1.5, cz, 0.22);
      add(M.white, box(1.5, 0.8, 0.8, 0.2, 2), side * 6.3, 1.5, cz);              // the white joiner at the axle's inner end
    });

    /* ---------- Stage 2: the turning support. A wheel lying flat, a gear and a connector on it, a frame on four legs ---------- */
    const wheel = piece('turntable', 'base', 1, [0, 7, 0], [0, 0, 0], (add) => {
      add(M.tyre, lathe([[2.72, -0.875], [3.3, -0.875], [3.5, -0.62], [3.5, 0.62], [3.3, 0.875], [2.72, 0.875]], 40), 0, 0.875, 0);
      add(M.black, toCreasedNormals(lathe([[2.42, -0.8], [2.8, -0.8], [2.8, 0.8], [2.42, 0.8], [2.42, -0.8]], 40), 0.6), 0, 0.875, 0);
      // four spokes: a cross with pin holes, the axle through its middle
      const s = crossShape(2.5, 0.5), holes = [1, 2].flatMap((d) => [[d, 0], [-d, 0], [0, d], [0, -d]]);
      addHole(s, 0, 0, 0.3);
      holes.forEach(([x, y]) => addHole(s, x, y));
      add(M.black, plan(s, 0.45, 0.9, 0.04, 4));
      holes.forEach(([x, z]) => add(M.blackHole, BORE, x, 0.9, z));
      const g = cog(1.95, 1.6, 24);
      addHole(g, 0, 0, 0.3);
      add(M.grey, plan(g, 1.75, 1, 0.05, 2));
      for (const x of [-1, 1]) add(M.blue, cyl(0.26, 0.2, 10), x, 2.8, 0);         // the blue pins that hold the gear on the wheel
    });
    const collar = piece('turntable', 'base', 1, [0, 9, 0], [0, 1.6, 0], (add) => {
      add(M.black, box(3, 1, 3, 0.2, 2), 0, 3.5, 0);
      for (const x of [-1, 1]) for (const z of [-1, 1]) dimple(add, M.dark, M.blackHole, x, 4, z, '+y');
      for (const z of [-2, 2]) putBeam(add, 'azure', 7, [-3, 3.5, z], [1, 0, 0], [0, 0, 1]);
    });
    const upperFrame = piece('turntable', 'base', 1, [0, 11, 0], [0, 3.2, 0], (add) => {
      add(M.magenta, FRAME_M, 0, 3, 0);
      sideHoles(add, 'magenta', 11, 7, 0, 3.5, 0);
      // the front legs go through the azure frames, the back ones stand on the table
      for (const x of [-5, 5]) { add(M.black, cyl(0.24, 2, 10), x, 2, 3); add(M.black, cyl(0.24, 3, 10), x, 1.5, -3); }
    });

    /* ---------- Stage 3: the large motor lying on the frame, its axle down through the connector, and the hub on top ---------- */
    // Drawn along +x with the rotor's axis at x 5.5, then turned so the white end is over the turning axis and the body points back.
    const DRIVE_M = basis([0, 0, 1], [0, 1, 0], [-1, 0, 0], [0, 2, -5.5]);
    const drive = piece('drive', 'top', 2, [0, 7, -4], [0, 6, 0], (add0) => {
      const add = under(add0, DRIVE_M);
      add(M.azure, box(4.6, 3, 5, 0.1, 2), 1.25, 3.5, 0);
      add(M.white, plan(head(3.4, 7.5, -2.5, 2.5, 0.7), 2, 3, 0.05, 4));
      add(M.azure, lathe([[0, 0], [1.42, 0], [1.5, 0.08], [1.5, 0.55]], 28), 5.5, 1.45, 0);      // the rotor's lower face
      add(M.azure, lathe([[1.5, 0], [1.5, 0.1], [1.42, 0.18], [0, 0.18]], 28), 5.5, 5, 0);        // and its upper face, where the marks are
      add(M.azureHole, AXLE_END, 5.5, 5.185, 0, -Q);
      for (let i = 0; i < 4; i++) { const [x, z] = polar(i * Q + Q / 2, 1); add(M.azureHole, disc(0.25, 10), 5.5 + x, 5.185, z, -Q); }
      add(M.dark, brick(0.5, 0.01, 0.12), 6.75, 5.19, 0);                                       // the two marks that line up at position 0
      add(M.dark, brick(0.3, 0.01, 0.12), 7.25, 5.005, 0);
      for (const x of [4.1, 6.9]) for (const z of [-1.9, 1.9]) dimple(add, M.whiteRim, M.whiteHole, x, 5, z, '+y');
      for (const s of [1, -1]) for (const y of [2.6, 4.4]) dimple(add, M.whiteRim, M.whiteHole, 6.2, y, s * 2.5, s > 0 ? '+z' : '-z');
      add(M.dark, brick(0.01, 0.3, 1), -1.053, 3.5, 0);                                         // the cable leaves the end
      add(M.yellow, cyl(0.22, 1.7, 8), 5.5, 0.7, 0);                                            // the yellow axle, down into the connector
      // a grey bar across the white end: the two yellow beams stand on it
      add(M.grey, box(1, 1, 8, 0.3, 2), 8, 3.5, 0);
      for (const z of [-3.5, -1.5, 1.5, 3.5]) dimple(add, M.greyRim, M.greyHole, 8.5, 3.5, z, '+x');
    });
    // A yellow bent beam: seven holes straight up, then four along the chute, on the axles that stick out of the chute's floor.
    const [BEND_Y, BEND_Z] = onChute(0, -7);
    const post = (side, stage) => piece('chute', 'top', stage, [side * 6, 4, 4], [side * 4, 5, 2], (add) => {
      putBeam(add, 'yellow', 7, [side * 3.5, BEND_Y - 6, BEND_Z], [0, 1, 0], [1, 0, 0]);
      putBeam(add, 'yellow', 4, [side * 3.5, BEND_Y, BEND_Z], UP, [1, 0, 0]);
      add(M.black, cyl(0.24, 0.5, 10), side * 3.75, BEND_Y - 6, BEND_Z, 0, 0, Q);
    });

    const hub = piece('hub', 'top', 2, [0, 9, -4], [0, 10, -2], (add0) => {
      const add = under(add0, HUB_M);
      add(M.yellow, box(11, 7, 3.15, 0.28, 2), -5.5, 3.5, -0.425);
      add(M.face, extrude(rrect(-11, 0, 0, 7, 0.62), 1, 0.1, 4), 0, 0, 1);
      add(M.battery, box(9.4, 5.4, 0.1, 0.04), -5.5, 3.5, -2.03);
      for (const x of [-10.35, -0.65]) for (const y of [0.65, 6.35]) {
        add(M.grey, cyl(0.42, 0.08, 16), x, y, 2.01, Q);
        add(M.greyRim, disc(0.2, 10), x, y, 2.056);
      }
      add(M.plate, flat(rrect(-2.45, 0.8, -0.95, 6.2, 0.74)), 0, 0, 2.004);
      add(M.plate, disc(1.34, 32), -1.7, 3.5, 2.006);
      add(M.grey, ring(0.52, 0.62, 24), -9.6, 5.5, 2.006);                       // the Bluetooth button
      add(M.white, lathe([[0.52, 0], [0.5, 0.05], [0, 0.05]], 20), -9.6, 5.5, 2, Q);
      add(M.plate, flat(rrect(-10.15, 1.35, -9.05, 2.45, 0.08)), 0, 0, 2.004);
      // Ports: A, C, E along y=0 (the back of the model), B, D, F along y=7 (its front).
      for (const x of [-7.6, -5.4, -3.2]) for (const [y, ny] of [[7, 1], [0, -1]]) {
        add(M.dark, brick(1.5, 0.1, 0.5), x, y + ny * 0.02, 1.04);
        add(M.greyHole, brick(1.2, 0.1, 0.18), x, y + ny * 0.05, 1.04);
      }
      for (const [y, face] of [[7, '+y'], [0, '-y']]) {
        for (const x of [-1, -10]) for (const z of [0.5, -0.5, -1.5]) dimple(add, M.yellowRim, M.yellowHole, x, y, z, face);
        add(M.yellowRim, brick(2.8, 0.03, 0.9), -5.5, y, -1.5);
      }
      add(M.dark, disc(0.92, 24), 0.006, 3.5, -0.3, 0, Q);                       // the speaker, at the centre button's end
      add(M.dark, brick(0.02, 0.9, 0.3), -11.004, 3.5, 0.55);                    // the USB socket, at the other end
      for (const [x, face] of [[0, '+x'], [-11, '-x']]) {
        for (const y of [1.5, 5.5]) for (const z of [1, 0, -1]) dimple(add, M.yellowRim, M.yellowHole, x, y, z, face);
      }
    });

    /* ---------- Stage 4: the chute, in its own coordinates: the floor's top is y 0.5, the cradle's axle is the origin ---------- */
    const chute = piece('chute', 'chute', 3, [0, 9, 3], [0, 12, 3], (add) => {
      // the floor: two rows of azure beams, holes up; the lowest three modules are the cradle's
      putBeam(add, 'azure', 11, [-0.5, 0, -3], [0, 0, -1], [0, 1, 0]);
      putBeam(add, 'azure', 9, [-0.5, 0, -14], [0, 0, -1], [0, 1, 0]);
      putBeam(add, 'azure', 9, [0.5, 0, -3], [0, 0, -1], [0, 1, 0]);
      putBeam(add, 'azure', 11, [0.5, 0, -12], [0, 0, -1], [0, 1, 0]);
      for (const side of [-1, 1]) {
        // the walls: one beam high all the way, two beams high along the lower part
        putBeam(add, 'black', 9, [side * 2.5, 1, 0], [0, 0, -1], [1, 0, 0]);
        putBeam(add, 'black', 15, [side * 2.5, 1, -9], [0, 0, -1], [1, 0, 0]);
        putBeam(add, 'black', 15, [side * 2.5, 2, -1], [0, 0, -1], [1, 0, 0]);
        add(M.grey, box(1, 1, 1, 0.3, 2), side * 2.5, 0, 0);                      // holds the cradle's axle under the wall
        dimple(add, M.greyRim, M.greyHole, side * 3, 0, 0, side > 0 ? '+x' : '-x');
        for (const z of [-8, -10]) add(M.white, box(1.4, 0.8, 0.8, 0.2, 2), side * 1.75, 0, z);
      }
      for (const z of [-8, -10]) axleX(add, M.black, -4.3, 4.3, 0, z);            // these stick out: the yellow beams hang on them
      add(M.grey, box(6, 1, 1, 0.3, 2), 0, 0, -23.2);                             // closes the top end
      for (const x of [-2.5, 2.5]) dimple(add, M.greyRim, M.greyHole, x, 0, -23.7, '-z');
    });
    // Two azure beams lean from the grey bar on the motor up to the floor's lower part.
    const [FOOT_Y, FOOT_Z] = onChute(-0.6, -4.2);
    const struts = piece('chute', 'top', 3, [0, 6, 6], [0, 7, 5], (add) => {
      const run = [FOOT_Y - 5.5, FOOT_Z - 3.5], len = Math.hypot(...run);
      for (const x of [-1.5, 1.5]) putBeam(add, 'azure', Math.round(len) + 1, [x, 5.5, 3.5], [0, run[0] / len, run[1] / len], [1, 0, 0]);
    });
    // The cradle: an L of beams on the axle. The seat lies in the floor under the lowest brick, the gate stands up in front of it.
    const cradle = piece('feeder', 'cradle', 3, [0, 8, 8], [0, 12, 9], (add) => {
      putBeam(add, 'azure', 3, [-0.5, 0, 0], [0, 0, -1], [1, 0, 0]);
      putBeam(add, 'azure', 2, [-0.5, 1, 0], [0, 1, 0], [1, 0, 0]);
      putBeam(add, 'yellow', 3, [0.5, 0, 0], [0, 1, 0], [1, 0, 0]);
      putBeam(add, 'azure', 2, [0.5, 0, -1], [0, 0, -1], [1, 0, 0]);
      axleX(add, M.black, -4, 3.5, 0, 0);
    });

    /* ---------- Stage 5: the roller across the chute, over the second brick ---------- */
    const roller = piece('roller', 'chute', 4, [0, 9, 0], [0, 17, 4], (add) => {
      add(M.white, cyl(1, 3.4, 24), 0.1, 3.9, -3.5, 0, 0, Q);
      for (const x of [-0.75, 0.4]) add(M.whiteRim, cyl(1.005, 0.05, 24), x, 3.9, -3.5, 0, 0, Q);   // the seams between the three round bricks
      add(M.black, cyl(1.08, 0.3, 24), -1.75, 3.9, -3.5, 0, 0, Q);
      for (const side of [-1, 1]) {
        add(M.white, box(0.9, 2.3, 1, 0.42, 3), side * 2.5, 3.35, -3.5);
        for (const y of [2.8, 3.9]) add(M.tan, AXLE_END, side * 2.96, y, -3.5, 0, side * Q, 0);
      }
    });

    /* ---------- Stage 6: the medium motor on the cradle's axle and the colour sensor in front of the cradle ---------- */
    // Drawn as week 12's right drive motor (rotor's face at z 5.5 around x 0), then laid along the chute on its left side.
    const FEED_M = basis([0, 0, 1], [0, -1, 0], [1, 0, 0], [-9.5, 3.5, 0]);
    const feedMotor = piece('feeder', 'chute', 5, [-8, 6, 0], [-6, 12, 4], (add0) => {
      const add = under(add0, FEED_M);
      add(M.azure, box(5.5, 3, 3, 0.1, 2), -4.75, 3.5, 4);
      add(M.white, plan(head(-2.1, 1.5, 2.5, 5.5, 0.6), 2, 3, 0.045, 3));
      const face = under(add, compose(0, 3.5, 5.5, Q, 0, 0));                    // the rotor, towards the chute
      face(M.azureRim, lathe([[1.46, 0], [1.46, 0.06]], 28));
      face(M.azure, lathe([[1.5, 0.06], [1.5, 0.36], [1.42, 0.46], [0, 0.46]], 28));
      // the outer side: the rotor's other end with the two marks that line up at position 0
      add(M.azure, disc(0.9, 20), 0, 3.5, 2.494, 0, Math.PI, 0);
      add(M.azureHole, AXLE_END, 0, 3.5, 2.49, 0, Math.PI, 0);
      add(M.dark, brick(0.45, 0.1, 0.01), -1.2, 3.5, 2.488);
      add(M.dark, brick(0.22, 0.1, 0.01), -1.75, 3.5, 2.494);
      for (const [x, y] of [[1, 0], [0, 1], [0, -1]]) dimple(add, M.whiteRim, M.whiteHole, x, 3.5 + y, 2.5, '-z');
      add(M.dark, brick(0.5, 0.9, 0.01), -3.6, 3.5, 2.497);                      // the label
      for (const y of [2.6, 4.4]) dimple(add, M.azureRim, M.azureHole, -6.9, y, 2.5, '-z');
      add(M.dark, brick(0.01, 0.3, 1), -7.503, 3.5, 4);                           // the cable leaves the end
    });
    // The sensor's own frame: the lens is the origin and looks along -y, the housing is above it.
    const D = [0, Math.cos(SHOW), Math.sin(SHOW)];                               // where a shown brick's studs point, in chute coordinates
    const LENS = [0, 4.17, 1.39];
    const EYE_M = basis([1, 0, 0], D, cross([1, 0, 0], D), LENS);
    const eye = piece('sensor', 'chute', 5, [-3, 6, 8], [-2, 12, 11], (add0) => {
      const add = under(add0, EYE_M);
      add(M.white, box(3, 1.15, 3, 0.16, 2), 0, 0.575, 0);
      add(M.black, box(3, 1.9, 3, 0.16, 2), 0, 2.1, 0);
      add(M.black, ring(0.55, 0.95, 24), 0, -0.004, 0, Q);
      add(M.dark, disc(0.55, 20), 0, -0.003, 0, Q);
      add(M.greyRim, disc(0.3, 16), 0, -0.006, 0, Q);
      add(M.black, box(1.3, 1.5, 0.5, 0.2, 2), 0, 2.2, -1.5);                     // the cable's hump, on the side that looks up
      for (const x of [-1.05, 1.05]) add(M.white, brick(0.45, 0.16, 0.01), x, 1.3, -1.503);
      for (const z of [-0.6, 0.6]) dimple(add, M.dark, M.blackHole, -1.5, 2.1, z, '-x');
      // white angled connectors carry it from the motor's white end
      add0(M.white, box(1, 4.4, 1, 0.4, 3), -5.5, 2.9, 2.1);
      add0(M.white, box(4.4, 1, 1, 0.4, 3), -3.7, 4.6, 2.1);
      add0(M.grey, box(1, 1, 1.2, 0.3, 2), -5.5, 0.6, 1.9);
    });

    /* ---------- Cables: flat ribbons from each device to its port on the back of the hub ---------- */
    const plugAt = (add, port) => add(M.plug, box(0.9, 0.62, 1.25, 0.12, 2), PORT_X[port], PORT_Y, PORT_Z - 0.45);
    const [MA_Y, MA_Z] = onChute(0, -7.5);
    const [EY_Y, EY_Z] = onChute(LENS[1] + 2.2 * D[1] + 1.6 * D[2], LENS[2] + 2.2 * D[2] - 1.6 * D[1]);
    const cables = [
      piece('cables', 'top', 2, [0, 6, -6], [0, 8, -5], (add) => {
        add(M.cable, ribbon([[0, 5.5, -6.6, 1, 0, 0], [0, 5.5, -8.4], [0, 5.9, -10.2], [-0.2, 7.4, -11], [-0.3, 9.1, -10.7], [-0.3, 9.9, -9.9], [PORT_X.E, PORT_Y, PORT_Z - 0.6]]));
        plugAt(add, 'E');
      }),
      piece('cables', 'top', 5, [-6, 6, -4], [-5, 14, -3], (add) => {
        add(M.cable, ribbon([[-5.5, MA_Y, MA_Z, 1, 0, 0], [-5.6, MA_Y + 1, MA_Z - 1.2], [-5.7, 13.6, -1], [-5.4, 13.4, -5], [-4.2, 12.4, -9, 0.7, 0, 0.7],
          [-1, 11.6, -11.2, 0, 0, 1], [2.6, 10.9, -11.3, 0.7, 0, 0.7], [3.9, 10.3, -10.3, 1, 0, 0], [PORT_X.A, PORT_Y, PORT_Z - 0.6]]));
        plugAt(add, 'A');
      }),
      piece('cables', 'top', 5, [-6, 6, 4], [-6, 13, 6], (add) => {
        add(M.cable, ribbon([[0, EY_Y, EY_Z, 1, 0, 0], [-0.5, EY_Y + 1.2, EY_Z + 0.4], [-3, EY_Y + 2, EY_Z - 1, 0.7, 0, -0.7], [-6.6, 12.4, 9, 0, 0, 1],
          [-8.2, 12.6, 4], [-8.1, 12.8, -2], [-7, 12.6, -6.5, 0.7, 0, 0.7], [-4.6, 11.8, -10.4, 0.7, 0, 0.7], [-1.2, 11.2, -12, 0, 0, 1],
          [1.1, 10.6, -11.2, 0.7, 0, 0.7], [1.8, 10.2, -10.2, 1, 0, 0], [PORT_X.C, PORT_Y, PORT_Z - 0.6]]));
        plugAt(add, 'C');
      }),
    ];

    /* ---------- A 2 × 4 brick, studs up, long side along x ---------- */
    const brickGeo = mergeGeometries([box(4, 1.2, 2, 0.06)].concat([-1.5, -0.5, 0.5, 1.5].flatMap((x) => [-0.5, 0.5].map((z) => cyl(0.3, 0.22, 10).translate(x, 0.71, z)))));
    // The paper cards of the chambers' colours, lying on the table.
    const cards = BINS.map((b) => {
      const [x0, z0, x1, z1] = b.box;
      return { mat: CARD[b.code], geo: flat(rrect(x0 + 0.9, 0.7 - z1, x1 - 0.9, -0.7 - z0, 0.4)).rotateX(-Q).translate(0, 0.03, 0) };   // drawn mirrored, so it faces up
    });

    /* ---------- Per-instance hub parts and the sensor's light share these ---------- */
    const quads = [], order = [];
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
      const x = LED_X + (r - 2) * LED_PITCH, y = 3.5 + (c - 2) * LED_PITCH, s = LED_PITCH * 0.33, i = quads.length / 3;
      quads.push(x - s, y - s, 2.012, x + s, y - s, 2.012, x + s, y + s, 2.012, x - s, y + s, 2.012);
      order.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    const pill = (y0, y1) => extrude(rrect(-2.32, y0, -1.08, y1, 0.6), 0.12, 0.03, 4).translate(0, 0, 2).applyMatrix4(HUB_M);
    const arrow = (y, s) => { const a = new T.Shape(); a.moveTo(-1.95, y); a.lineTo(-1.45, y); a.lineTo(-1.7, y + s * 0.32); a.closePath(); return flat(a); };
    return {
      M, BRICK, brickGeo, cards,
      pieces: [baseMid, baseSide(-1, 6), baseSide(1, 5), wheel, collar, upperFrame, drive, post(-1, 2), post(1, 4), hub, chute, struts, cradle, roller, feedMotor, eye, ...cables],
      ledPos: new T.Float32BufferAttribute(quads, 3).applyMatrix4(HUB_M), ledIndex: order,
      ledWindow: flat(rrect(LED_X - 2.3, 1.2, LED_X + 2.3, 5.8, 0.25)).translate(0, 0, 2.008).applyMatrix4(HUB_M),
      left: pill(0.9, 3.6), right: pill(3.4, 6.1),
      arrows: mergeGeometries([arrow(1.55, -1), arrow(5.45, 1)].map((g) => g.translate(0, 0, 2.123))).applyMatrix4(HUB_M),
      center: lathe([[1, 0], [0.99, 0.2], [0.86, 0.3], [0, 0.32]], 32).rotateX(Q).translate(-1.7, 3.5, 2).applyMatrix4(HUB_M),
      lightRing: ring(1.04, 1.22, 48).translate(-1.7, 3.5, 2.012).applyMatrix4(HUB_M),
      // the sensor's light: a bright lens and a faint beam to the brick
      ray: new T.CylinderGeometry(0.5, 0.9, 1.9, 20, 1, true).translate(0, -0.97, 0).applyMatrix4(EYE_M),
      rayMat: new T.MeshBasicMaterial({ color: '#fff0a8', transparent: true, opacity: 0.25, depthWrite: false, side: T.DoubleSide }),
      lens: disc(0.55, 20).rotateX(Q).translate(0, -0.01, 0).applyMatrix4(EYE_M),
      lensMat: new T.MeshBasicMaterial({ color: '#fffbe6' }),
    };
  }

  let KIT = null;
  // A steady pseudo-random number for the n-th of something: bricks in a chamber lie a little askew, the same way every time.
  const jitter = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };

  RA.createRobot = () => {
    const K = KIT || (KIT = buildKit());
    const group = new T.Group();
    const parts = {}, fade = {}, clones = {}, pieces = [];
    PARTS.forEach(({ id }) => { group.add((parts[id] = new T.Group())); fade[id] = 0; clones[id] = new Map(); });

    const mesh = (geo, mat, into) => {
      const m = new T.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      m.userData.base = mat;
      into.add(m);
      return m;
    };
    // Every piece sits in its own group and is moved as a whole: by its frame, by the build and by the exploded view.
    const byFrame = {};
    K.pieces.forEach((p) => {
      const g = new T.Group();
      g.matrixAutoUpdate = false;
      p.meshes.forEach(({ geo, mat }) => mesh(geo, mat, g));
      parts[p.part].add(g);
      const pc = { stage: p.stage, frame: p.frame, from: new T.Vector3(...p.from), out: new T.Vector3(...p.out), group: g };
      pieces.push(pc);
      (byFrame[p.part + '.' + p.frame] = byFrame[p.part + '.' + p.frame] || []).push(pc);
    });
    parts.cables.traverse((o) => { if (o.isMesh && o.material === K.M.cable) o.receiveShadow = false; });   // a ribbon this thin only collects shadow acne

    // The hub's buttons, ring and LEDs belong to this instance.
    const hubGroup = byFrame['hub.top'][0].group;
    const hubButtons = { left: mesh(K.left, K.M.white, hubGroup), right: mesh(K.right, K.M.white, hubGroup), center: mesh(K.center, K.M.white, hubGroup) };
    mesh(K.arrows, K.M.greyRim, hubGroup);
    const lightMat = new T.MeshBasicMaterial({ color: RING_OFF });
    hubGroup.add(new T.Mesh(K.lightRing, lightMat));
    const ledGeo = new T.BufferGeometry();
    ledGeo.setAttribute('position', K.ledPos);
    ledGeo.setIndex(K.ledIndex);
    ledGeo.setAttribute('color', new T.BufferAttribute(new Float32Array(25 * 4 * 4), 4));
    const led = new T.Mesh(ledGeo, K.M.led);
    led.visible = false;
    led.renderOrder = 1;
    const ledWindow = new T.Mesh(K.ledWindow, K.M.ledWindow);
    ledWindow.visible = false;
    hubGroup.add(ledWindow, led);

    // The sensor's own light travels with the sensor.
    const light = new T.Group();
    light.add(new T.Mesh(K.ray, K.rayMat), new T.Mesh(K.lens, K.lensMat));
    light.visible = false;
    byFrame['sensor.chute'][0].group.add(light);

    const cards = new T.Group();
    K.cards.forEach(({ geo, mat }) => { const m = new T.Mesh(geo, mat); m.receiveShadow = true; cards.add(m); });
    cards.visible = false;
    group.add(cards);

    // The bricks: one mesh each, made when first needed.
    const bricks = [];
    let list = ORDER.map((c, s) => ({ c, at: 'chute', s }));
    const BRICK_STAGE = STAGES.length - 1;

    let turn = 0, feed = 0, exploded = 0, buildN = STAGES.length - 1, buildT = 1, focus = null;
    const F = { base: new T.Matrix4(), top: new T.Matrix4(), chute: new T.Matrix4(), cradle: new T.Matrix4() };
    const tilt = (deg) => wrap(deg) * DEG;      // at position 0 the cradle lines up with the chute; 355 dips its seat 5° below the floor
    const off = new T.Vector3(), m4 = new T.Matrix4(), m5 = new T.Matrix4();
    const p0 = new T.Vector3(), p1 = new T.Vector3(), q0 = new T.Quaternion(), q1 = new T.Quaternion(), one = new T.Vector3(1, 1, 1), sc = new T.Vector3();
    // Where a brick rests: in a chamber (four to a layer) or, after a miss, on a frame or on the table.
    const rest = (b, into) => {
      if (b.at === 'bin') {
        const [x0, z0, x1, z1] = BINS[b.bin].box, n = b.n || 0, k = n % 4, seed = b.bin * 31 + n;
        return into.makeRotationY(jitter(seed) * 0.12).setPosition((x0 + x1) / 2 + (k % 2 ? 2.15 : -2.15) + jitter(seed + 0.5) * 0.12,
          0.6 + Math.floor(n / 4) * 1.2, (z0 + z1) / 2 + (k < 2 ? -1.2 : 1.2) + jitter(seed + 0.7) * 0.1);
      }
      const [x, z] = dropAt(b.angle, DROP_R + (b.far ? 8 : 0)), f = b.far ? null : FRAMES.filter((r) => inside(x, z, r)).sort((p, q) => q[4] - p[4])[0], n = b.n || 0;   // the highest frame: the magenta one lies on the azure ones' corners
      into.makeRotationY(b.angle * DEG + jitter(n + 3) * 0.5);
      if (f) into.multiply(m5.makeRotationX(0.22));                    // on a beam it lies crooked
      return into.setPosition(x + jitter(n) * 0.4, (f ? f[4] : 0) + 0.62 + n * 0.25, z + jitter(n + 1) * 0.4);
    };
    const inCradle = (turnDeg, feedDeg, into) => into.makeRotationY(turnDeg * DEG).multiply(CHUTE_M).multiply(m5.makeRotationX(tilt(feedDeg))).multiply(m5.makeTranslation(...SEAT));
    const placeBricks = () => {
      const show = buildN >= BRICK_STAGE, fly = buildN === BRICK_STAGE ? 1 - smooth(buildT) : 0;
      off.set(0, 9, 2).multiplyScalar(fly).add(p0.set(0, 18, 4).multiplyScalar(exploded));
      for (let i = 0; i < Math.max(list.length, bricks.length); i++) {
        const b = list[i];
        if (!b) { bricks[i].visible = false; continue; }
        const m = bricks[i] || (bricks[i] = mesh(K.brickGeo, K.BRICK[b.c], parts.bricks));
        if (m.userData.base !== K.BRICK[b.c]) { m.userData.base = m.material = K.BRICK[b.c]; if (fade.bricks) paint('bricks'); }
        m.matrixAutoUpdate = false;
        m.visible = show;
        if (b.at === 'chute') m4.copy(F.chute).multiply(m5.makeTranslation(SEAT[0], SEAT[1], SEAT[2] - 2 * b.s));
        else if (b.at === 'cradle') m4.copy(F.cradle).multiply(m5.makeTranslation(...SEAT));
        else if (b.at === 'fall') {
          // out of the cradle as it stood then, down to its place: slow at first, as things fall
          inCradle(b.angle, b.feed === undefined ? FEEDER.drop : b.feed, m4).decompose(p0, q0, sc);
          rest(b.to, m5).decompose(p1, q1, sc);
          const t = clamp(b.t, 0, 1);
          p0.set(p0.x + (p1.x - p0.x) * t, p0.y + (p1.y - p0.y) * t * t, p0.z + (p1.z - p0.z) * t);
          m4.compose(p0, q0.slerp(q1, t), one);
        } else rest(b, m4);
        m.matrix.copy(m4);
        if (off.lengthSq()) m.matrix.premultiply(m5.makeTranslation(off.x, off.y, off.z));
      }
    };
    const pose = () => {
      F.top.makeRotationY(turn * DEG);
      F.chute.copy(F.top).multiply(CHUTE_M);
      F.cradle.copy(F.chute).multiply(m4.makeRotationX(tilt(feed)));
      pieces.forEach((pc) => {
        pc.group.visible = pc.stage <= buildN;
        const fly = pc.stage === buildN ? 1 - smooth(buildT) : 0;
        off.copy(pc.from).multiplyScalar(fly).addScaledVector(pc.out, exploded);
        pc.group.matrix.copy(F[pc.frame]);
        if (off.lengthSq()) pc.group.matrix.premultiply(m4.makeTranslation(off.x, off.y, off.z));
      });
      placeBricks();
    };

    function paint(id) {
      const f = fade[id];
      parts[id].traverse((m) => {
        const base = m.userData.base;
        if (!base) return;
        if (!f) { m.material = base; return; }
        if (!clones[id].has(base)) clones[id].set(base, base.clone());      // private to this instance, so two models never fade each other
        m.material = clones[id].get(base);
        m.material.color.copy(base.color).lerp(PALE, f * 0.9);
      });
    }

    pose();
    group.updateMatrixWorld(true);
    return {
      group, parts, PARTS, PORTS, BINS, FRAMES, FEEDER, DROP_R, ORDER, STAGES, binAt, hubButtons, box: new T.Box3().setFromObject(group),
      // Motor E's position: the whole top turns about the wheel's axle.
      setTurn(deg) { deg = +deg || 0; if (deg !== turn) { turn = deg; pose(); } },
      // Motor A's position: the cradle takes a brick at 355, holds it up to the sensor at 45, tips it out at 90.
      setFeeder(deg) { deg = +deg || 0; if (deg !== feed) { feed = deg; pose(); } },
      setBricks(next) { list = next || ORDER.map((c, s) => ({ c, at: 'chute', s })); placeBricks(); },
      setLabels(on) { cards.visible = !!on; },
      setSensorLight(on) { light.visible = !!on; },
      setMatrix(arr) {
        const c = ledGeo.attributes.color;
        let any = false;
        for (let i = 0; i < 25; i++) {
          const a = arr ? clamp(arr[i] || 0, 0, 100) / 100 : 0;
          any = any || a > 0;
          for (let k = 0; k < 4; k++) c.setXYZW(i * 4 + k, 1, 1, 1, a);
        }
        c.needsUpdate = true;
        led.visible = ledWindow.visible = any;
      },
      setCenterLight(css) { lightMat.color.set(css || RING_OFF); },
      highlight(id) { focus = id || null; },
      setExplode(t) { exploded = clamp(+t || 0, 0, 1); pose(); },
      setBuildStage(n, t) { buildN = Math.floor(clamp(+n || 0, 0, STAGES.length - 1)); buildT = clamp(t === undefined ? 1 : +t || 0, 0, 1); pose(); },
      update(dt) {
        PARTS.forEach(({ id }) => {
          const goal = focus && focus !== id ? 1 : 0;
          if (fade[id] === goal) return;
          const step = RA.reducedMotion ? 1 : (dt || 0) * 5;
          fade[id] = goal > fade[id] ? Math.min(goal, fade[id] + step) : Math.max(goal, fade[id] - step);
          paint(id);
        });
      },
    };
  };
  // The lesson and the simulator read these before any robot is built.
  Object.assign(RA.createRobot, { PARTS, PORTS, BINS, FRAMES, FEEDER, DROP_R, ORDER, STAGES, binAt });
})();
