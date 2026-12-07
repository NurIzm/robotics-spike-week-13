// Start screen: the colour sorter at work, as a product reveal. The page behind it is plain CSS.
(function () {
  const RA = window.RA;
  const Q = Math.PI / 2;
  // The turn starts where the instruction's cover looks from: the front right, from above. The model's +Z is its front.
  const AZIMUTH = 0.6, ELEVATION = 0.52;
  const INTRO = 1.8, SWEEP = 0.8, TURN = 0.1;      // seconds, radians, rad/s
  const FILL_W = 0.9, FILL_H = 0.84;               // share of the screen the model may take
  // One brick's trip, seconds: the cradle lifts it to the sensor, the top turns to its chamber, the cradle tips it out and
  // comes back, the row slides down. After the last brick the top turns home and the sorted bricks lie for a while.
  const TRIP = 3.2, LIFT = [0.1, 0.5], AIM = [0.7, 1.5], TIP = [1.6, 1.9], FALL = [1.85, 2.2], HOME = [2.2, 2.7], SLIDE = [2.7, 3], REST = 4.5;
  const ease = (t) => 1 - (1 - t) ** 3;
  const ramp = (p, [a, b]) => { const t = Math.min(1, Math.max(0, (p - a) / (b - a))); return t * t * (3 - 2 * t); };

  // The scripted loop, shared with the lesson's stepper. STOPS: where one trip stands still for «взять», «показать», «повернуть», «сбросить».
  RA.cycle = {
    TRIP, REST, STOPS: [0, 0.6, 1.55, 2.2],
    // play(p) puts the model r where it is p seconds into the loop.
    player(r) {
      const N = r.ORDER.length;
      const binOf = (c) => r.BINS.findIndex((b) => b.code === c);
      const angle = (k) => (k < 0 || k >= N ? 0 : r.BINS[binOf(r.ORDER[k])].angle);
      const nth = (k) => r.ORDER.slice(0, k).filter((c) => c === r.ORDER[k]).length;    // how many of its colour went before it
      return (p) => {
        const i = Math.min(Math.floor(p / TRIP), N), u = p - i * TRIP, to = angle(i);
        r.setTurn(i < N ? angle(i - 1) + (to - angle(i - 1)) * ramp(u, AIM) : angle(N - 1) * (1 - ramp(u, [0.4, 1.4])));
        r.setFeeder(i < N ? -5 + 50 * ramp(u, LIFT) + 45 * ramp(u, TIP) - 95 * ramp(u, HOME) : -5);
        r.setSensorLight(i < N && u > LIFT[1] && u < TIP[0]);
        r.setBricks(r.ORDER.map((c, k) => {
          const lies = { c, at: 'bin', bin: binOf(c), n: nth(k) };
          if (k < i) return lies;
          if (k > i) return { c, at: 'chute', s: k - i - ramp(u, SLIDE) };
          if (u < FALL[0]) return { c, at: 'cradle' };
          return u < FALL[1] ? { c, at: 'fall', angle: to, t: (u - FALL[0]) / (FALL[1] - FALL[0]), to: lies } : lies;
        }));
      };
    },
  };

  let stage;

  RA.view('start', {
    init(root) {
      const r = RA.createRobot(), N = r.ORDER.length, play = RA.cycle.player(r);

      // The corners of each part's box at every chamber: the camera keeps all of them in view from any side.
      const outline = [], all = new THREE.Box3();
      [0, ...r.BINS.map((b) => b.angle)].forEach((a) => {
        r.setTurn(a);
        Object.values(r.parts).forEach((p) => {
          const b = new THREE.Box3().setFromObject(p);
          if (b.isEmpty()) return;
          all.union(b);
          for (let i = 0; i < 8; i++) outline.push([i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z]);
        });
      });
      r.setTurn(0);
      r.setLabels(true);
      const AIM_AT = all.getCenter(new THREE.Vector3()).toArray();

      const az = AZIMUTH - (RA.reducedMotion ? 0 : SWEEP);
      const dir = [Math.sin(az) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(az) * Math.cos(ELEVATION)];
      stage = RA.stage(RA.$('.hero__stage', root), { fov: 18, target: AIM_AT, camera: dir.map((v, i) => AIM_AT[i] + v * 150) });
      stage.scene.add(r.group);
      if (!stage.renderer) return;

      // The table is the page itself: only the model's shadow lies on it. The stage's key light leaves the far side dim.
      const table = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Q), new THREE.ShadowMaterial({ opacity: 0.16 }));
      table.receiveShadow = true;
      const fill = new THREE.DirectionalLight(0xffffff, 1.1);
      fill.position.set(10, 20, -60);
      stage.scene.add(table, fill);

      const c = stage.controls, foot = RA.$('.hero__foot', root);
      c.enableZoom = false;
      c.autoRotate = !RA.reducedMotion;
      const tan = Math.tan((stage.camera.fov * Math.PI) / 360);
      let intro = RA.reducedMotion ? 0 : 1;
      // The distance at which the model just fills the screen from the side it shows now, so it stays the biggest thing as it turns.
      const distance = () => {
        const a = c.getAzimuthalAngle(), el = Q - c.getPolarAngle();
        let u = 0, v = 0;
        outline.forEach(([x, y, z]) => {
          x -= AIM_AT[0]; y -= AIM_AT[1]; z -= AIM_AT[2];
          u = Math.max(u, Math.abs(x * Math.cos(a) - z * Math.sin(a)));
          v = Math.max(v, Math.abs(y * Math.cos(el) - (x * Math.sin(a) + z * Math.cos(a)) * Math.sin(el)));
        });
        // On a phone the foot runs edge to edge, so the model must stay clear of it; on wider screens it passes between the corners.
        const fillH = stage.size.w > 640 ? FILL_H : 1 - (2 * (foot.offsetHeight + 44)) / stage.size.h;
        return Math.max(v / fillH, u / (FILL_W * stage.camera.aspect)) / tan;
      };
      stage.frame((dt, t) => {
        r.update(dt);
        const push = 1 + 0.3 * (1 - ease(1 - intro));
        stage.camera.position.sub(c.target).setLength(distance() * push).add(c.target);
        if (RA.reducedMotion) return;
        // OrbitControls turns per frame; this keeps the speed the same on any screen. Negative: the azimuth grows, as the sweep needs.
        c.autoRotateSpeed = -((TURN + (3 * SWEEP / INTRO) * intro * intro) * dt * 3600) / (2 * Math.PI);
        if (intro > 0) { intro = Math.max(0, intro - dt / INTRO); return; }
        play((t - INTRO) % (N * TRIP + REST));
      });
    },
    enter() { stage.start(); },
    leave() { stage.stop(); },
  });
})();
