// Six machines that sort, as short looping stories. Each entry is one phase table and build(root, stage) => apply(pose, time, loop);
// the facts and their sources are in examples.js. A row of the table holds the pose reached at its end, a row with text opens a
// caption step. Every scene is a small diorama: things arrive mixed, something senses them, they leave in separate streams.
// `u` in a pose is the story's own clock in seconds: a row that moves it slowly is slow motion. Where a thing is follows from the
// pose alone, nothing is remembered between frames, so any caption step can be jumped to.
(function () {
  const RA = window.RA;
  const PI = Math.PI;
  const { clamp, lerp } = THREE.MathUtils;
  const mod = (i, n) => ((i % n) + n) % n;
  // 1 while x is between a and b, 0 outside, with soft edges e wide.
  const within = (x, a, b, e = 0.1) => clamp((x - a) / e, 0, 1) * clamp((b - x) / e, 0, 1);

  const mats = {};
  const mat = (color, o) => {
    const key = color + (o ? JSON.stringify(o) : '');
    return mats[key] || (mats[key] = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.38, envMapIntensity: 0.5 }, o)));
  };

  // Collects shapes and merges them per material, so a rigid part costs one draw call per colour.
  function kit(parent) {
    const sets = new Map();
    const k = {
      geo(g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
        g = (g.index ? g.toNonIndexed() : g).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
        if (!sets.has(m)) sets.set(m, []);
        sets.get(m).push(g);
        return k;
      },
      box: (w, h, d, m, x, y, z, rx, ry, rz) => k.geo(new THREE.RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.14), m, x, y, z, rx, ry, rz),
      bar: (w, h, d, m, x, y, z, rx, ry, rz) => k.geo(new THREE.BoxGeometry(w, h, d), m, x, y, z, rx, ry, rz), // sharp and cheap, for slats and stickers
      cyl: (r, h, m, x, y, z, axis, r2 = r) => k.geo(new THREE.CylinderGeometry(r, r2, h, 20), m, x, y, z, axis === 'z' ? PI / 2 : 0, 0, axis === 'x' ? -PI / 2 : 0),
      done() {
        sets.forEach((list, m) => {
          list.forEach((g) => g.deleteAttribute('uv'));
          const mesh = new THREE.Mesh(list.length > 1 ? THREE.BufferGeometryUtils.mergeGeometries(list) : list[0], m);
          mesh.castShadow = mesh.receiveShadow = !m.transparent; // see-through parts must not throw a solid shadow
          parent.add(mesh);
        });
        return parent;
      },
    };
    return k;
  }

  // The diorama's base: the floor of the story, with a thin edge.
  const slab = (root, w, d, color) => kit(root).box(w, 1.2, d, mat(color, { roughness: 0.85 }), 0, -0.6, 0).done();

  // One thing that moves: its shapes go through a kit of their own into a group.
  const part = (parent, make) => {
    const g = new THREE.Group();
    make(kit(g)).done();
    parent.add(g);
    return g;
  };

  // Light you can see: what a sensor looks at, a puff of air, a mark the machine keeps on a thing. Dark until the story sets its opacity.
  const light = (parent, geo, color, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const disc = (r) => new THREE.CircleGeometry(r, 24).rotateX(-PI / 2);                                       // lies flat under a thing
  const cone = (r, h) => new THREE.ConeGeometry(r, h, 14, 1, true).translate(0, -h / 2, 0).rotateZ(PI / 2);   // tip at the origin, opens along +X
  const tent = (top, foot, h, deep) => new THREE.CylinderGeometry(top, foot, h, 4, 1, true).rotateY(PI / 4).scale(1, 1, deep);   // a sensor's light, falling from above

  // An open box to fall into, standing on the floor: inner size w × d, walls h high.
  const bin = (k, m, x, z, w, d, h, t = 0.8) => k.box(w + 2 * t, t, d + 2 * t, m, x, t / 2, z)
    .box(w + 2 * t, h, t, m, x, h / 2, z - d / 2 - t / 2).box(w + 2 * t, h, t, m, x, h / 2, z + d / 2 + t / 2)
    .box(t, h, d, m, x - w / 2 - t / 2, h / 2, z).box(t, h, d, m, x + w / 2 + t / 2, h / 2, z);

  // A conveyor along X from x0 to x1 with its top at height y: belt, end rollers, side rails, legs.
  const conveyor = (k, x0, x1, y, z, w, rail = '#00adc4') => {
    const len = x1 - x0, mid = (x0 + x1) / 2, steel = mat('#9aa4ab');
    k.bar(len, 1, w, mat('#30363d', { roughness: 0.9 }), mid, y - 0.5, z);
    [x0, x1].forEach((x) => k.cyl(1.5, w, steel, x, y - 1.5, z, 'z'));
    [-1, 1].forEach((s) => {
      k.bar(len + 3, 1.4, 0.7, mat(rail), mid, y - 1, z + s * (w / 2 + 0.35));
      [x0 + 3, mid, x1 - 3].forEach((x) => k.bar(1, y - 1.6, 1, steel, x, (y - 1.6) / 2, z + s * (w / 2 + 0.35)));
    });
    return k;
  };

  // Where you are after going s along the straight legs between points [x, y, z]; you stay at the last one.
  function walk(obj, pts, s) {
    let i = 1;
    for (; i < pts.length - 1; i++) {
      const len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
      if (s <= len) break;
      s -= len;
    }
    const a = pts[i - 1], b = pts[i], f = clamp(s / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), 0, 1);
    obj.position.set(lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f));
  }

  // Thrown from a to b ([x, y, z]) in T seconds under gravity g: where it is at time t. It lands exactly on b.
  const toss = (obj, a, b, T, t, g) => {
    t = clamp(t, 0, T);
    obj.position.set(lerp(a[0], b[0], t / T), a[1] + ((b[1] - a[1]) / T + (g * T) / 2) * t - (g * t * t) / 2, lerp(a[2], b[2], t / T));
  };

  /* ---------- 1. Colour sorter for rice: grains slide down a chute, cameras look at them in the air, a puff of air takes the bad one ---------- */
  function grain(root) {
    slab(root, 66, 42, '#e7e1d3');
    const a = 0.9, cs = Math.cos(a), sn = Math.sin(a), A = [-16, 42], L = 27;      // the chute: its slope, its top end, its length
    const V = 12, G = 36, D = 1.5, KICK = 22;                                       // speed on the chute, gravity, gap between grains, what the air adds
    const B = [A[0] + L * cs, A[1] - L * sn], mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
    const k = kit(root), steel = mat('#9aa4ab'), dark = mat('#24282d'), yellow = mat('#fed920'), rice = mat('#f7f2e3', { roughness: 0.6 }), spoilt = mat('#3b2a22', { roughness: 0.6 });
    k.box(48, 50, 1.6, mat('#6f8796'), -1, 25, -7.5);                                                      // the machine's back
    k.bar(L, 0.8, 9.4, mat('#00adc4'), mid[0] - sn * 0.4, mid[1] - cs * 0.4, 0, 0, 0, -a);                 // the chute
    [-4.9, 4.9].forEach((z) => k.bar(L, 2, 0.5, mat('#00788c'), mid[0] + sn * 0.6, mid[1] + cs * 0.6, z, 0, 0, -a));
    k.bar(1.2, 1.2, 7, steel, mid[0] - 1, mid[1] - 1.6, -4);
    k.cyl(8, 9, yellow, A[0] - 1, A[1] + 7, 0, 'y', 3.2).cyl(3.2, 4, yellow, A[0] - 1, A[1] + 1, 0).box(17, 1.2, 17, yellow, A[0] - 1, A[1] + 12, 0);   // the hopper
    k.box(6, 4.4, 6, dark, 13.5, 27, 0, 0, 0, 0.6).geo(new THREE.CylinderGeometry(1.6, 1.6, 1.4, 16), mat('#00adc4'), 10.7, 25.1, 0, 0, 0, 0.6 + PI / 2)   // the camera
      .bar(1.2, 1.2, 7, steel, 14.5, 27.5, -4);
    k.cyl(0.7, 4.6, steel, -1.9, 16.8, 0, 'x').box(3.4, 3.4, 8, mat('#c92e85'), -6, 16.8, 0).bar(1.2, 1.2, 5, steel, -6, 16.8, -5);                        // the air nozzle
    bin(k, mat('#00788c'), 5, 0, 12.5, 11, 6);
    bin(k, mat('#c92e85'), 18, 0, 10.5, 11, 6);
    k.geo(new THREE.SphereGeometry(6, 14, 6, 0, 2 * PI, 0, PI / 2).scale(1, 0.8, 0.88), rice, 5, 3, 0)                 // the heaps show over the rims
      .geo(new THREE.SphereGeometry(4.6, 12, 5, 0, 2 * PI, 0, PI / 2).scale(1, 0.6, 0.9), spoilt, 18, 4.2, 0);
    k.done();
    const shape = new THREE.SphereGeometry(0.95, 8, 6).scale(1.6, 0.75, 0.75);
    const pool = Array.from({ length: 28 }, () => {
      const m = new THREE.Mesh(shape, rice);
      m.castShadow = true;
      root.add(m);
      return m;
    });
    const beam = light(root, cone(2.8, 12.5), '#ffd36b', 10.7, 25.1, 0), puff = light(root, cone(2.8, 9), '#ffffff', 0.4, 16.8, 0);
    beam.rotation.z = -2.54;
    const warm = new THREE.Color('#ffd36b'), alarm = new THREE.Color('#ff3b30');
    return (p) => {
      let seen = 0, blown = 0;
      pool.forEach((m) => { m.visible = false; });
      for (let i = Math.ceil((V * p.u - L - V * 0.85) / D); i <= (V * p.u) / D; i++) {
        const m = pool[mod(i, 28)], bad = mod(i, 9) === 8, s = V * p.u - i * D, t = (s - L) / V;
        let x = A[0] + Math.min(s, L) * cs + sn * 0.6, y = A[1] - Math.min(s, L) * sn + cs * 0.6;
        if (t > 0) {
          const push = bad ? Math.max(0, t - 0.3) : 0;                      // the nozzle is 0.3 s below the chute's end
          x += V * cs * t + KICK * push;
          y += -V * sn * t - (G * t * t) / 2 + 4 * push;
          if (y < (bad ? 6.6 : 7.4)) continue;                             // landed on the heap in its box
          if (bad) { seen = Math.max(seen, within(t, 0.07, 0.25, 0.05)); blown = Math.max(blown, within(t, 0.27, 0.46, 0.04)); }
        }
        m.visible = true;
        m.material = bad ? spoilt : rice;
        m.position.set(x, y, (mod(i, 3) - 1) * 2.8);
        m.rotation.z = -a - Math.max(0, t) * 7;
      }
      beam.material.opacity = 0.14 + 0.3 * p.look + 0.3 * seen;
      beam.material.color.copy(warm).lerp(alarm, seen);
      puff.material.opacity = 0.8 * blown;
    };
  }

  /* ---------- 2. Recycling plant: an infrared sensor over the belt tells one plastic from the rest, an air jet throws it further ---------- */
  function plastic(root) {
    slab(root, 116, 46, '#d9dee2');
    const Y = 12, SENSOR = -12, END = 12, V = 10, D = 9.5, X0 = -26, G = 40;      // belt height, the sensor, the belt's end; speed, gap, where the first thing starts
    const k = kit(root), steel = mat('#9aa4ab'), dark = mat('#24282d'), magenta = mat('#c92e85');
    conveyor(k, -46, END, Y, 0, 14);
    k.box(13, 24, 20, mat('#fed920'), -47.5, 12, 0);                              // the belt comes out of here
    k.bar(1.2, 31, 1.2, steel, SENSOR, 15.5, -9.6).bar(1.2, 1.2, 10.8, steel, SENSOR, 31, -4.8)                // the sensor hangs over the belt from a post behind it
      .box(9, 5.5, 13, dark, SENSOR, 27.8, 0).bar(9.3, 1, 13.3, magenta, SENSOR, 26.4, 0);
    k.box(2.4, 2.4, 15, dark, END + 1.4, Y - 5.4, 0).bar(1, Y - 6.6, 1, steel, END + 1.4, (Y - 6.6) / 2, -6).bar(1, Y - 6.6, 1, steel, END + 1.4, (Y - 6.6) / 2, 6);      // the air nozzles
    bin(k, magenta, 22, 0, 11.5, 15, 6);                                          // the rest falls here
    bin(k, mat('#00adc4'), 40, 0, 17, 15, 6);                                     // the wanted plastic is thrown this far
    k.done();
    const bottle = (color) => (k) => k.cyl(1.7, 5.2, mat(color), 0, 1.7, 0, 'x').cyl(0.75, 1.5, mat(color), 3.35, 1.7, 0, 'x', 1.7).cyl(0.9, 0.9, mat('#eceded'), 4.55, 1.7, 0, 'x');
    const jug = (color) => (k) => k.box(4.8, 4.4, 3.2, mat(color), 0, 2.2, 0).box(1.5, 1.2, 1.5, mat('#e2342b'), 1.1, 4.9, 0);
    const tub = (color) => (k) => k.cyl(2.3, 3, mat(color), 0, 1.5, 0, 'y', 1.7).cyl(2.5, 0.4, mat('#eceded'), 0, 3, 0);
    // In the order they ride. `to` is where a thing comes to rest; only the first five get that far before the story ends.
    const things = [
      { make: bottle('#8fd3ea'), want: 1, to: [38, 0.8, -3] }, { make: jug('#f29b1d'), to: [19.5, 0.8, 2.5] }, { make: bottle('#58b368'), want: 1, to: [43, 0.8, 2.5] },
      { make: bottle('#1c1e22'), to: [22, 0.8, -3] }, { make: tub('#fed920'), to: [24.5, 0.8, 3.5] }, { make: bottle('#8fd3ea'), want: 1 },
      { make: jug('#eceded') }, { make: bottle('#58b368'), want: 1 }, { make: tub('#e2342b') },
    ].map((o, i) => Object.assign(o, { g: part(root, o.make), yaw: [0.5, -0.3, 1.1, -0.7, 0, 0.9, -0.5, 0.3, 0.7][i], z: [1.5, -2, 0.5, -1, 2, -1.5, 1, 0, -2][i],
      mark: o.want && light(root, disc(4.6), '#00d5f5') }));
    const curtain = light(root, tent(0.9, 2.6, 13, 3), '#ff4d6d', SENSOR, 18.6, 0), puff = light(root, cone(3.4, 10), '#ffffff', END + 1.4, Y - 4, 0);
    puff.rotation.z = 0.95;
    return (p) => {
      let found = 0, air = 0;
      things.forEach((o, i) => {
        const x = X0 + V * p.u - i * D, t = (x - END) / V, T = o.want ? 1.25 : 0.62;
        o.g.visible = x > -40.5;
        o.g.position.set(x, Y, o.z);
        o.g.rotation.set(0, o.yaw, 0);
        if (t > 0 && o.to) {
          toss(o.g, [END, Y, o.z], o.to, T, t, G);
          o.g.rotation.z = 2 * PI * Math.min(1, t / T);                        // one tumble, and it lands flat
        }
        if (o.mark) {
          o.mark.position.set(x, Y + 0.08, o.z);
          o.mark.material.opacity = 0.9 * within(x, SENSOR, END - 1, 2);
          found = Math.max(found, within(x, SENSOR - 3, SENSOR + 3, 2));
          air = Math.max(air, within(t, -0.03, 0.3, 0.06));
        }
      });
      curtain.material.opacity = 0.2 + 0.25 * p.look + 0.3 * found;
      puff.material.opacity = 0.8 * air;
    };
  }

  /* ---------- 3. Egg grader: every egg is weighed, then turns into the lane of its weight class ---------- */
  function eggs(root) {
    slab(root, 108, 58, '#ece6d8');
    const Y = 8, Z = -12, SCALE = -14, V = 11, D = 10, START = -34;               // belt height and line, the scale; speed, gap, where the first egg starts
    const LANE = [6, 22, 38], TINT = ['#fed920', '#00adc4', '#c92e85'], SIZE = [0.78, 1, 1.26], DIAL = [0.78, 0, -0.78], REST = 1.35;
    const shape = (s) => new THREE.SphereGeometry(2, 12, 9).scale(s, 1.3 * s, s), shell = mat('#f8f1e2', { roughness: 0.55 });
    const k = kit(root), steel = mat('#9aa4ab'), dark = mat('#24282d'), white = mat('#eceded');
    conveyor(k, -38, 46, Y, Z, 7, '#9aa4ab');
    k.box(12, 16, 13, white, -40, 8, Z);                                          // the eggs come out of here
    k.box(8.4, 0.6, 7.4, mat('#fed920'), SCALE, Y + 0.1, Z).bar(1.4, 14, 1.4, steel, SCALE, 7, Z - 7.4)       // the scale: a plate in the line, a dial behind it
      .cyl(8.2, 1, dark, SCALE, 21, Z - 7.6, 'z').cyl(7.4, 1, white, SCALE, 21, Z - 7.2, 'z');
    DIAL.forEach((d, i) => k.box(3, 1.7, 0.6, mat(TINT[i]), SCALE - 5.4 * Math.sin(d), 21 + 5.4 * Math.cos(d), Z - 6.6, 0, 0, d));
    LANE.forEach((x, i) => {
      const m = mat(TINT[i]);
      k.bar(6.6, 0.6, 18.4, m, x, 5.4, 0.2, 0.246).bar(0.5, 1.8, 18.4, m, x - 3.5, 6.2, 0.2, 0.246).bar(0.5, 1.8, 18.4, m, x + 3.5, 6.2, 0.2, 0.246)   // the slide
        .box(10.4, 2, 10.8, m, x, 1, 16.2);                                                                                                              // the carton
      [-2.4, 2.4].forEach((dx) => k.geo(shape(SIZE[i]), shell, x + dx, 1.6 + 2.6 * SIZE[i], 18.8));                                                     // its front row is full already
    });
    k.done();
    const needle = part(root, (k) => k.bar(0.8, 6, 0.5, mat('#e2342b'), 0, 2.8, 0).cyl(1.2, 0.7, dark, 0, 0, 0, 'z'));
    needle.position.set(SCALE, 21, Z - 6.4);
    const pushers = LANE.map((x, i) => {
      const g = part(root, (k) => k.box(5.6, 1.9, 0.8, mat(TINT[i]), 0, 0, 0).bar(1, 1, 4.4, steel, 0, 0, -2.6));
      g.position.set(x, Y + 1.2, Z - 4);
      return g;
    });
    const count = [0, 0, 0];
    const list = [0, 2, 1, 0, 1, 2].map((c) => {
      const m = new THREE.Mesh(shape(SIZE[c]), shell), side = count[c]++ ? 1 : -1, up = 2.6 * SIZE[c];
      m.castShadow = true;
      root.add(m);
      return { m, c, way: [[START - 16, Y + up, Z], [LANE[c], Y + up, Z], [LANE[c], 7.6 + up, -8.7], [LANE[c] + side * 1.2, 3.2 + up, 9.1], [LANE[c] + side * 2.4, 1.6 + up, 13.8]] };
    });
    return (p) => {
      let turn = REST;
      const push = [0, 0, 0];
      list.forEach((o, i) => {
        const x = START + V * p.u - i * D, past = x - LANE[o.c];          // x: where it would be on the line; past: how far beyond its lane's turn
        walk(o.m, o.way, x - START + 16);
        o.m.visible = x > START + 0.5;
        turn += (DIAL[o.c] - REST) * clamp(1.25 - Math.abs(x - SCALE) / 4, 0, 1);
        push[o.c] = Math.max(push[o.c], clamp(past + 1, 0, 4.6) * clamp((8.5 - past) / 2, 0, 1));
      });
      needle.rotation.z = turn;
      pushers.forEach((g, c) => { g.position.z = Z - 4 + push[c]; });
    };
  }

  /* ---------- 4. Parcel sorting centre: a loop of tilting trays, a scanner, a chute for every direction ---------- */
  function parcels(root) {
    slab(root, 100, 68, '#dfe3e6');
    const S = 44, R = 10, TURN = PI * R, LOOP = 2 * S + 2 * TURN, N = 16, V = 10, Y = 7.9;   // the track: straights, turns; trays; speed; tray height
    const ON = 8, SCAN = 28, FEED = 12, SLIDE = 14;                                           // along the track: where a parcel boards, the scanner; how long boarding and sliding take
    const DOOR = [14, 0, -14], TINT = ['#00adc4', '#c92e85', '#f29b1d'];
    // The track seen from above: back straight left to right, a turn, front straight right to left, a turn. => [x, z, heading]
    const at = (q) => {
      q = mod(q, LOOP);
      if (q < S) return [q - S / 2, -16, 0];
      if (q < S + TURN) return [S / 2 + R * Math.sin((q - S) / R), -6 - R * Math.cos((q - S) / R), (q - S) / R];
      if (q < 2 * S + TURN) return [S / 2 - (q - S - TURN), 4, PI];
      return [-S / 2 - R * Math.sin((q - 2 * S - TURN) / R), -6 + R * Math.cos((q - 2 * S - TURN) / R), PI + (q - 2 * S - TURN) / R];
    };
    const k = kit(root), steel = mat('#9aa4ab'), dark = mat('#30363d', { roughness: 0.9 }), white = mat('#eceded');
    k.bar(S, 0.5, 5, dark, 0, 0.25, -16).bar(S, 0.5, 5, dark, 0, 0.25, 4);
    [-1, 1].forEach((s) => k.geo(new THREE.RingGeometry(R - 2.5, R + 2.5, 24, 1, 0, PI).rotateX(-PI / 2).rotateY(-s * PI / 2), dark, (s * S) / 2, 0.5, -6));
    k.bar(7, 1, 12, dark, -14, Y, -25.4).bar(7.8, 1.4, 12, steel, -14, Y - 1.2, -25.4).bar(1, Y - 2, 1, steel, -14, (Y - 2) / 2, -21).box(12, 13, 6, white, -14, 6.5, -31);   // the belt that brings parcels
    k.bar(1.2, 20, 1.2, steel, 6, 10, -21.6).bar(1.2, 1.2, 8.6, steel, 6, 20, -17.9).box(5, 3.4, 8, mat('#24282d'), 6, 18, -16);                                             // the scanner
    DOOR.forEach((x, c) => {
      const m = mat(TINT[c]);
      k.bar(8.4, 0.6, 12.4, m, x, 4.7, 13.2, 0.33).bar(0.6, 2, 12.4, m, x - 4.4, 5.6, 13.2, 0.33).bar(0.6, 2, 12.4, m, x + 4.4, 5.6, 13.2, 0.33)   // the chute
        .box(11, 8, 10, m, x, 4, 24.6);                                                                                                           // and the container it leads into
    });
    k.done();
    const trays = Array.from({ length: N }, () => {
      // The cart is low and holds the plate on a post, so that a tipped plate does not cut into it.
      const g = part(root, (k) => k.box(5.6, 5, 3.8, mat('#47586a'), 0, 3, 0).bar(1.4, 1.9, 1.4, mat('#47586a'), 0, 6.4, 0)), plate = part(g, (k) => k.box(7.6, 0.6, 6.2, mat('#fed920'), 0, 0, 0));
      plate.position.y = Y - 0.3;
      return { g, plate };
    });
    const boxes = [[4.6, 3, 3.8], [3.6, 3.6, 3.6], [5, 2.4, 4.2], [4, 2.8, 3.4]].map(([w, h, d]) => {
      const g = part(root, (k) => k.box(w, h, d, mat('#c08a52', { roughness: 0.7 }), 0, h / 2, 0).bar(w * 0.5, 0.1, d * 0.45, white, w * 0.12, h + 0.02, 0));
      return { g, mark: light(g, disc(3.9), '#ffffff', 0, 0.08, 0) };
    });
    const ray = light(root, tent(0.5, 3.2, 9, 1.3), '#ff3b30', 6, 12.2, -16);
    return (p) => {
      let read = 0;
      trays.forEach((t, j) => {
        const [x, z, h] = at((j * LOOP) / N + V * p.u);
        t.g.position.set(x, 0, z);
        t.g.rotation.y = -h;
        t.plate.rotation.x = 0;
      });
      boxes.forEach((b, n) => {
        // Every fourth tray carries a parcel. Its lap starts when the parcel sets off along the feeding belt.
        const run = (n * 4 * LOOP) / N + V * p.u - ON + FEED, lap = Math.floor(run / LOOP), q = run - lap * LOOP, c = mod(n + lap, 3);
        const ride = S + TURN + S / 2 - DOOR[c] - 2 - ON, w = (q - FEED - ride) / SLIDE, [x, z, h] = at(ON + q - FEED);
        b.g.visible = w < 1;
        b.g.rotation.set(0, -h, 0);
        if (q < FEED) b.g.position.set(-14, Y + 0.5, lerp(-30, -16, q / FEED));
        else {
          if (w < 0) b.g.position.set(x, Y, z);
          else walk(b.g, [[DOOR[c] + 2, Y, 4], [DOOR[c] + 0.5, 6.9, 8.4], [DOOR[c], 2.9, 19.4], [DOOR[c], 2.4, 24]], w * 22.5);
          // The tray tips towards the chute, the parcel with it, then the parcel lies on the chute's slope.
          trays[n * 4].plate.rotation.x = -0.6 * within(w, -0.12, 0.62, 0.14);
          b.g.rotation.x = clamp((w + 0.12) / 0.14, 0, 1) * lerp(0.6, 0.33, clamp(w / 0.3, 0, 1));
        }
        const d = ON + q - FEED - SCAN;                                    // how far past the scanner it is
        b.mark.material.color.set(TINT[c]);
        b.mark.material.opacity = q < FEED ? 0 : 0.95 * clamp(d / 2, 0, 1) * clamp(1 - w * 3, 0, 1);
        if (q >= FEED) read = Math.max(read, within(d, -3, 3, 1.5));
      });
      ray.material.opacity = 0.22 + 0.25 * p.look + 0.45 * read;
    };
  }

  /* ---------- 5. Reverse vending machine: one container at a time, cameras all round it, a bin for every material ---------- */
  function bottles(root) {
    slab(root, 96, 50, '#e3e7ea');
    const Y = 15, Z = -1.2, WALL = -13, RING = -2, BIN = [12, 26];                // belt height and line, the customer's wall, the cameras, the two bins
    const k = kit(root), white = mat('#eceded'), azure = mat('#00adc4'), dark = mat('#24282d'), steel = mat('#9aa4ab'), magenta = mat('#c92e85');
    k.box(52, 36, 1.2, white, 12.6, 18, -9.6).box(53, 1.4, 25, azure, 12.6, 36.6, 2.4).box(1.2, 36, 24, white, 38, 18, 2.4).box(52, 1, 24, mat('#b9c2c8'), 12.6, 0.5, 2.4);   // the cabinet, open towards us
    k.box(1.2, 14.4, 24, white, WALL, 7.2, 2.4).box(1.2, 13.6, 24, white, WALL, 29.2, 2.4).box(1.2, 8, 4.8, white, WALL, 18.4, -7.2).box(1.2, 8, 12, white, WALL, 18.4, 8.4)   // its wall with the window
      .geo(new THREE.TorusGeometry(4.4, 0.7, 8, 20).rotateY(PI / 2), azure, WALL - 0.8, 18.4, Z);
    k.box(27, 1, 8, steel, WALL - 14, Y - 0.5, Z).bar(1, Y - 1, 1, steel, WALL - 26, (Y - 1) / 2, Z).bar(1, Y - 1, 1, steel, WALL - 3, (Y - 1) / 2, Z);                         // the shelf outside
    conveyor(k, WALL + 0.8, 31, Y, Z, 6.4, '#9aa4ab');
    k.geo(new THREE.TorusGeometry(6.6, 0.8, 8, 24).rotateY(PI / 2), dark, RING, 18.2, Z).bar(1.2, 1.2, 8, steel, RING, 25.4, -5.6);                                            // the ring of cameras
    for (let i = 0; i < 6; i++) k.box(2.2, 1.7, 1.7, mat('#47586a'), RING, 18.2 + 6.6 * Math.cos(i * PI / 3 + 0.5), Z + 6.6 * Math.sin(i * PI / 3 + 0.5));
    bin(k, azure, BIN[0], 8.2, 11, 7.6, 7);
    bin(k, magenta, BIN[1], 8.2, 11, 7.6, 7);
    k.cyl(1.9, 2.6, mat('#8fd3ea'), BIN[0] - 2.5, 2.7, 7, 'x').cyl(1.9, 2.6, mat('#58b368'), BIN[0] + 2.4, 2.7, 9.6, 'x')                                                        // what is in them already
      .cyl(1.8, 1.8, mat('#c9ced3'), BIN[1] - 2.6, 2.6, 9.4, 'x').cyl(1.8, 1.8, mat('#c9ced3'), BIN[1] + 2.4, 2.6, 7, 'x');
    k.done();
    const code = (k, r) => [-0.8, -0.3, 0.1, 0.7].forEach((x, i) => k.bar(i % 2 ? 0.2 : 0.34, 0.12, 1.5, dark, x, r + 0.1, 0));   // the bar code on a label
    const things = [
      { r: 2.2, bin: 0, rest: 6.6, color: '#2fd06b', make: (k) => { k.cyl(2.2, 7, mat('#8fd3ea'), -0.6, 0, 0, 'x').cyl(0.9, 1.8, mat('#8fd3ea'), 3.8, 0, 0, 'x', 2.2).cyl(1.1, 1, white, 5.2, 0, 0, 'x').cyl(2.28, 2.6, white, -0.4, 0, 0, 'x'); code(k, 2.28); return k; } },
      { r: 1.9, bin: 1, rest: 6.3, color: '#2fd06b', make: (k) => { k.cyl(1.9, 5.2, mat('#c9ced3'), 0, 0, 0, 'x').cyl(1.96, 3, mat('#e2342b'), 0, 0, 0, 'x').cyl(1.98, 1.9, white, 0, 0, 0, 'x'); code(k, 1.98); return k; } },
      { r: 2, bin: -1, color: '#ff3b30', make: (k) => k.box(6.2, 4, 3.6, mat('#f29b1d'), 0, 0, 0).bar(6.3, 1, 3.7, white, 0, 1, 0) },
    ].map((o, i) => Object.assign(o, { g: part(root, o.make), home: WALL - 6 - 8.5 * i, T: [0, 3.4, 7][i] }));
    const pushers = BIN.map((x) => {
      const g = part(root, (k) => k.box(5.4, 3.2, 0.8, magenta, 0, 0, 0).bar(1, 1, 4.4, steel, 0, 0, -2.6));
      g.position.set(x, Y + 1.9, Z - 4);
      return g;
    });
    const glowBall = light(root, new THREE.SphereGeometry(5, 16, 10), '#ffd36b', RING, 18.2, Z);
    return (p) => {
      let lit = 0, verdict = false;
      const push = [0, 0];
      things.forEach((o) => {
        const t = p.u - o.T, back = o.bin < 0, x1 = back ? o.home + 8.5 * 2 : BIN[o.bin];     // rides in, turns under the cameras, then on to its bin or back out
        const x = t < 3 ? lerp(o.home, RING, clamp(t / 1.2, 0, 1)) : lerp(RING, x1, clamp((t - 3) / (back ? 1.3 : 1), 0, 1));
        o.g.position.set(x, Y + o.r, Z);
        o.g.rotation.x = clamp((t - 1.2) / 1.4, 0, 1) * 4 * PI;
        o.g.scale.x = 1;
        if (!back && t > 4) {
          const out = clamp((t - 4) / 0.6, 0, 1);
          push[o.bin] = Math.max(push[o.bin], out * clamp((5.4 - t) / 0.5, 0, 1));
          toss(o.g, [x1, Y + o.r, Z + out * 5.6], [x1, o.rest, 8.4], 0.5, t - 4.6, 60);
          o.g.scale.x = 1 - 0.5 * clamp((t - 4.9) / 0.25, 0, 1);            // pressed flat to take less room
        }
        const here = within(t, 1.05, 3.1, 0.15);
        if (here > lit) { lit = here; verdict = t > 2.6; glowBall.material.color.set(verdict ? o.color : '#ffd36b'); }
      });
      glowBall.material.opacity = (verdict ? 0.5 : 0.25) * lit;         // faint while the cameras look, so the bottle shows through; bright for the answer
      pushers.forEach((g, i) => { g.position.z = Z - 4 + 5.2 * push[i]; });
    };
  }

  /* ---------- 6. Coin sorter: no sensor at all, a slide with holes that grow wider ---------- */
  function coins(root) {
    slab(root, 88, 44, '#e7e1d3');
    const a = 0.283, cs = Math.cos(a), sn = Math.sin(a), A = [-28, 31], L = 64.5, V = 10, G = 60, D = 11;   // the slide: slope, top end, length; speed, gravity, gap between coins
    const R = [2.2, 3.3, 4.4], HOLE = [[16, 23, 5.2], [31, 39.5, 7.4], [47.5, 57.5, 9.6]], KIND = [1, 0, 2, 1, 0, 2];   // coin radii; holes: from, to, width; the order of coins
    const on = (s, lift) => [A[0] + s * cs + lift * sn, A[1] - s * sn + lift * cs];           // a point of the slide, lifted off its surface
    const k = kit(root), plate = mat('#00adc4'), steel = mat('#9aa4ab'), gold = mat('#f2b01e', { roughness: 0.3 }), white = mat('#eceded');
    let from = -7;
    HOLE.concat([[L, L, 0]]).forEach(([h0, h1, w]) => {
      k.bar(h0 - from, 0.8, 12, plate, ...on((from + h0) / 2, -0.4), 0, 0, 0, -a);
      if (w) [-1, 1].forEach((s) => k.bar(h1 - h0, 0.8, 6 - w / 2, plate, ...on((h0 + h1) / 2, -0.4), s * (3 + w / 4), 0, 0, -a));
      from = h1;
    });
    [-6.3, 6.3].forEach((z) => k.bar(L + 7, 2, 0.6, mat('#00788c'), ...on(L / 2 - 3.5, 0.2), z, 0, 0, -a));
    k.bar(0.8, 2.6, 13.2, mat('#00788c'), ...on(L, 0.5), 0, 0, 0, -a);
    [4, 27, 43.5, 61].forEach((s) => [-5.4, 5.4].forEach((z) => { const [x, y] = on(s, -0.8); k.bar(1.2, y, 1.2, steel, x, y / 2, z); }));
    k.box(10, 9, 13.8, white, ...on(-2, 4.4), 0, 0, 0, -a).cyl(7.5, 5, white, ...on(-2, 11), 0, 'y', 4);      // the hopper the coins come out of
    [[0, 2.5, 0.5, 2], [1, -2.6, -0.4, 1], [2, 0.6, 2.6, 0]].forEach(([c, dx, tilt, dz]) => k.cyl(R[c], 0.9, gold, on(-2, 14)[0] + dx, on(-2, 14)[1], dz, 'y').geo(new THREE.CylinderGeometry(R[c], R[c], 0.9, 20), gold, on(-2, 15)[0] - dx, on(-2, 15)[1], -dz, tilt, 0, 0.4));
    // Under each hole a pile of the coins that fit it. A coin falls for `drop` seconds and joins the pile.
    const fall = HOLE.map(([h0], c) => {
      const s = h0 + R[c], [x, y] = on(s, 0.45), drop = Math.sqrt((2 * (y - 5.75)) / G), px = x + 0.3 * V * cs * drop;
      k.cyl(R[c] + 1.5, 0.8, white, px, 0.4, 0);
      for (let n = 0; n < 5; n++) k.cyl(R[c], 0.9, gold, px + [0, 0.2, -0.15, 0.1, 0][n], 1.25 + n * 0.9, [0, -0.15, 0.1, 0.2, 0][n]);
      return { s, drop };
    });
    k.done();
    const shape = new THREE.CylinderGeometry(1, 1, 0.9, 20);
    const pool = Array.from({ length: 8 }, () => {
      const m = new THREE.Mesh(shape, gold);
      m.castShadow = true;
      root.add(m);
      return m;
    });
    const shine = HOLE.map(([h0, h1, w]) => {
      const m = light(root, new THREE.PlaneGeometry(h1 - h0, w).rotateX(-PI / 2), '#fff06a', ...on((h0 + h1) / 2, 0.06), 0);
      m.rotation.z = -a;
      return m;
    });
    return (p) => {
      pool.forEach((m) => { m.visible = false; });
      for (let i = Math.ceil((V * p.u - 62) / D); i <= (V * p.u + 2) / D; i++) {
        const c = KIND[mod(i, 6)], s = V * p.u - i * D, t = (s - fall[c].s) / V, m = pool[mod(i, 8)];
        if (t > fall[c].drop) continue;                                    // it lies in its pile
        const [x, y] = on(Math.min(s, fall[c].s), 0.45), air = Math.max(0, t);
        m.visible = true;
        m.scale.set(R[c], 1, R[c]);
        m.position.set(x + 0.3 * V * cs * air, y - (G * air * air) / 2, 0);
        m.rotation.z = -a * (1 - clamp(air / 0.25, 0, 1));
      }
      shine.forEach((m) => { m.material.opacity = 0.75 * p.show; });
    };
  }

  RA.SCENES = [
    {
      id: 'grain', bg: 'linear-gradient(#f4f1ea, #ded8c9)', camera: [5, 62, 162], target: [0, 24.5, 0], poster: 6.2,
      start: { u: 0, look: 0 },
      phases: [
        { s: 3, text: 'По жёлобу сыплется рис. Среди зёрен есть тёмные', u: 3, linear: true },
        { s: 2.6, text: 'Камеры смотрят на каждое зерно, пока оно падает', u: 3.5, look: 1, linear: true },
        { s: 3, text: 'Тёмное зерно сдувает струя воздуха', u: 4.1, linear: true },
        { s: 4.8, text: 'Хорошие зёрна падают прямо, брак летит в сторону', u: 8.9, look: 0, linear: true },
      ],
      build: grain,
    },
    {
      id: 'plastic', bg: 'linear-gradient(#eef1f3, #cfd7dc)', camera: [-2.5, 111, 170], target: [-2.5, 10, 0], poster: 8.7,
      start: { u: 0, look: 0 },
      phases: [
        { s: 2.2, text: 'По ленте едет упаковка из разного пластика', u: 1.15, linear: true },
        { s: 2.8, text: 'Датчик светит на неё и узнаёт нужный пластик', u: 1.8, look: 1, linear: true },
        { s: 1.6, u: 3.55, look: 0, linear: true },
        { s: 3, text: 'Нужную бутылку подбрасывает воздух', u: 4.55, linear: true },
        { s: 1.8, text: 'Остальное падает в ближний ящик', u: 5.6, linear: true },
        { s: 3.2, text: 'Чёрную бутылку датчик не увидел', u: 7.75, linear: true },
      ],
      build: plastic,
    },
    {
      id: 'eggs', bg: 'linear-gradient(#f6f2e8, #e3dbc8)', camera: [0, 109.5, 142], target: [2, 6.5, 0], poster: 10,
      start: { u: 0 },
      phases: [
        { s: 2.2, text: 'Яйца едут по одному. Вес у них разный', u: 1.45, linear: true },
        { s: 3, text: 'Весы взвешивают каждое яйцо', u: 2.2, linear: true },
        { s: 3, text: 'Лёгкое яйцо сворачивает на первую дорожку', u: 5, linear: true },
        { s: 3.4, text: 'Среднее и тяжёлое едут дальше, к своим', u: 9, linear: true },
        { s: 3, text: 'В каждой упаковке яйца одной категории', u: 13.6, linear: true },
      ],
      build: eggs,
    },
    {
      id: 'parcels', bg: 'linear-gradient(#f2f5f7, #d6dde2)', camera: [0, 112, 120], target: [0, 2, 0], poster: 7.2,
      start: { u: 0, look: 0 },
      phases: [
        { s: 2.4, text: 'Посылки едут по кругу, каждая на своём лотке', u: 2.3, linear: true },
        { s: 3, text: 'Сканер читает штрихкод на наклейке', u: 3.15, look: 1, linear: true },
        { s: 4, text: 'Лоток наклоняется, и посылка съезжает в жёлоб', u: 5, look: 0, linear: true },
        { s: 4.6, text: 'У каждого направления свой жёлоб', u: 9.8, linear: true },
      ],
      build: parcels,
    },
    {
      id: 'bottles', bg: 'linear-gradient(#eef5f6, #cfe0e3)', camera: [-68, 78, 158], target: [-4, 16, 0], poster: 4,
      start: { u: -0.4 },
      phases: [
        { s: 2.4, text: 'Пустую бутылку кладут в окно автомата', u: 1.2, linear: true },
        { s: 3.6, text: 'Бутылка крутится, а камеры читают штрихкод', u: 3, linear: true },
        { s: 2.6, text: 'Пластиковая бутылка едет в свой бак', u: 5.2, linear: true },
        { s: 3, text: 'А алюминиевая банка едет в другой', u: 8.6, linear: true },
        { s: 3.4, text: 'Чужую упаковку автомат отдаёт обратно', u: 11.6, linear: true },
      ],
      build: bottles,
    },
    {
      id: 'coins', bg: 'linear-gradient(#f3f1ec, #dcd6cb)', camera: [0, 90, 158], target: [-3, 19, 0], poster: 6.2,
      start: { u: 0.5, show: 0 },
      phases: [
        { s: 2.4, text: 'Монеты вперемешку съезжают по дорожке', u: 2.2, linear: true },
        { s: 2.6, text: 'В дорожке отверстия: чем дальше, тем шире', u: 2.75, show: 1, linear: true },
        { s: 2.8, text: 'Маленькая монета падает в первое', u: 3.8, show: 0, linear: true },
        { s: 4, text: 'Большая проезжает над узкими до своего', u: 7.9, linear: true },
        { s: 2.8, text: 'Датчика нет: монету «измеряет» отверстие', u: 10.4, linear: true },
      ],
      build: coins,
    },
  ];
})();
