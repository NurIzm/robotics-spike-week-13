// The simulator: the colour sorter on a table, behind sim.hw, which is all the VM ever touches.
// Time is simulated: fixed steps, one per browser task, and the program gets its turn once after each, so the same blocks
// sort the same way on a fast and on a slow computer.
(function () {
  const RA = window.RA;
  const T = THREE;
  const clamp = T.MathUtils.clamp;
  const DEG = Math.PI / 180;
  const wrap = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;
  const turns = (deg) => ((Math.round(deg) % 360) + 360) % 360;      // a position as the hub reads it: 0…359

  /* ---------- Numbers to tune ---------- */
  const STEP = 0.01;                  // s of simulated time per physics step; the real sensor also measures 100 times a second
  const MAX_LAG = 0.1;                // s of real time: a page further behind than this slows the clock down instead of jumping
  const SPEED_100 = { A: 1110, E: 1050 };   // °/s at 100 %: the medium motor on A, the large one on E (SPIKE's Python reference)
  // shortcut: every number from here to SCROLL is ours, nobody timed the real model; film it with a phone and replace them.
  const MOTOR_DELAY = 0.03;           // s from a command to the motor's answer
  const ACCEL = { A: 4000, E: 2000 }; // °/s²: the cradle is light, the top carries the hub and the chute
  const LIMITS = { A: [-40, 130] };   // °: the cradle hits the chute behind it and the sensor's arm in front
  const STALL = 0.4;                  // s against a stop before the motor gives the move up
  const TAKE = [-20, 2];              // ° of motor A: here the cradle's seat lies level with the chute's floor or just below it
  // shortcut: our numbers, not measured on the model. The row slides only onto a seat that rests: a cradle that turns back at once
  // rests there 0.04–0.06 s at any speed and leaves empty, one that waits 0.05 s or more gets its brick.
  const CALM = 28;                    // °/s of motor A: slower than this the seat rests
  const SLIDE = 0.075;                // s for the row of bricks to slide one place down
  const SHOW = 12;                    // ° either side of «показать»: the brick's studs still face the lens
  const DROP_AT = 75;                 // ° of motor A: past it the brick starts to slide off the cradle
  const LEAVE = 0.1;                  // s to slide off
  const FALL = 0.25;                  // s in the air
  const LIFTED = 15;                  // ° of motor A: above it the chute's walls no longer hold the brick from the sides
  const FLING = 450;                  // °/s of the top: faster than this a lifted brick slides off sideways
  const STILL = 0.3;                  // s without movement before the model counts as standing
  const SCROLL = 0.09;                // s per column of scrolling text on the hub
  const AIM = [0, 7, 2], REACH = 21;  // modules: where the camera looks and how far the model reaches from there
  const VIEW = [Math.sin(0.55) * Math.cos(0.45), Math.sin(0.45), Math.cos(0.55) * Math.cos(0.45)];   // the camera's side: front right, from above
  const PLAN = [-19, -13, 19, 21];    // modules shown on the plan: x0, z0, x1, z1

  const rgb = (css) => [1, 3, 5].map((i) => parseInt(css.slice(i, i + 2), 16));
  const luma = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

  function createSound(onBeep, wait) {
    let ctx = null, main = null, panner = null, volume = 100, tone = null;
    const effects = { pitch: 0, pan: 0 };
    const voices = new Set();
    // Synthesised: the kit's recordings are not ours to ship. Parts are [wave, from Hz, to Hz, seconds]; no wave is a pause.
    const SOUNDS = {
      'Cat Meow 1': [['sawtooth', 430, 800, 0.22], ['sawtooth', 800, 380, 0.4]],
      'Dog Bark 1': [['square', 340, 160, 0.13], [null, 0, 0, 0.07], ['square', 320, 150, 0.17]],
      Laser: [['square', 1800, 180, 0.4]],
      Hello: [['triangle', 300, 430, 0.17], ['triangle', 430, 260, 0.3]],
      Applause: [['noise', 0, 0, 1.2]],
    };
    const apply = () => {
      if (!ctx) return;
      main.gain.value = (volume / 100) * 0.25;
      panner.pan.value = clamp(effects.pan, -100, 100) / 100;
    };
    const rate = () => 2 ** (clamp(effects.pitch, -360, 360) / 120);     // 10 is one semitone, as in Scratch
    const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
    const fade = (at, dur) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(1, at + 0.01);
      g.gain.setValueAtTime(1, at + Math.max(0.01, dur - 0.03));
      g.gain.linearRampToValueAtTime(0, at + dur);
      g.connect(main);
      return g;
    };
    const voice = (node, out) => {
      voices.add(node);
      node.onended = () => voices.delete(node);
      node.connect(out);
    };
    const noise = (at, dur) => {
      const n = ctx.createBufferSource();
      n.buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
      n.buffer.getChannelData(0).forEach((v, i, a) => { a[i] = (Math.random() - 0.5) * 0.7; });
      voice(n, fade(at, dur));
      n.start(at);
    };
    const osc = (type, f0, f1, at, dur) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0 * rate(), at);
      o.frequency.exponentialRampToValueAtTime(f1 * rate(), at + dur);
      voice(o, fade(at, dur));
      o.start(at);
      o.stop(at + dur);
    };
    const play = (parts) => {
      if (!ctx) return;
      let at = ctx.currentTime;
      parts.forEach(([wave, f0, f1, dur]) => {
        if (wave === 'noise') noise(at, dur);
        else if (wave) osc(wave, f0, f1, at, dur);
        at += dur;
      });
    };
    const silence = () => { voices.forEach((v) => v.stop()); voices.clear(); tone = null; };
    return {
      // Browsers only open audio from a user gesture: Play and the hub's buttons call this.
      unlock() {
        if (!ctx) {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return;
          ctx = new Ctx();
          main = ctx.createGain();
          panner = ctx.createStereoPanner();
          main.connect(panner).connect(ctx.destination);
          apply();
        }
        ctx.resume();
      },
      // The program waits on the simulated clock; the sound itself plays in real time.
      beep(midi, sec) {
        onBeep();
        play([['square', hz(midi), hz(midi), Math.max(0.05, sec)]]);
        return wait(sec);
      },
      beepStart(midi) {
        onBeep();
        if (tone) tone.stop();
        if (!ctx) return;
        tone = ctx.createOscillator();
        tone.type = 'square';
        tone.frequency.value = hz(midi) * rate();
        voice(tone, main);
        tone.start();
      },
      stop: silence,
      play(name, untilDone) {
        const parts = SOUNDS[name] || SOUNDS.Laser;
        play(parts);
        return untilDone ? wait(parts.reduce((sum, p) => sum + p[3], 0)) : Promise.resolve();
      },
      get volume() { return volume; },
      set volume(v) { volume = clamp(v, 0, 100); apply(); },
      setEffect(name, val) { effects[name] = val; apply(); },
      changeEffect(name, delta) { effects[name] += delta; apply(); },
      clearEffects() { effects.pitch = effects.pan = 0; apply(); },
    };
  }

  // Any alphabet, no font table: the browser draws each letter and its columns are read back for the 5×5 screen.
  function textColumns(text) {
    const SIZE = 12, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), cols = [];
    c.width = SIZE;
    c.height = 7;
    g.font = '7px Arial, sans-serif';
    for (const letter of text) {
      g.clearRect(0, 0, SIZE, 7);
      g.fillText(letter, 1, 6);
      const data = g.getImageData(0, 0, SIZE, 7).data, glyph = [];
      for (let x = 0; x < SIZE; x++) {
        const col = [1, 2, 3, 4, 5].map((y) => data[(y * SIZE + x) * 4 + 3] > 70);
        if (col.some(Boolean)) glyph.push(col);
      }
      cols.push(...(glyph.length ? glyph : [[], []]), []);
    }
    return cols;
  }

  RA.createSim = (container) => {
    const r = RA.createRobot();
    const { BINS, FRAMES, FEEDER, DROP_R, binAt } = r;
    const colorOf = (code) => BINS.find((b) => b.code === code);
    r.setLabels(true);
    const stage = RA.stage(container, { fov: 26, shadowBox: 30, camera: AIM.map((v, i) => v + VIEW[i] * 100), target: AIM });
    const { scene, camera } = stage, gl = !!stage.renderer;
    container.classList.toggle('is-flat', !gl);

    let listener = null, ticks = 0, speed = 1;
    const buttons = { left: false, right: false };
    const emit = (e) => { if (listener) listener(e); };

    /* ---------- The run: what happened since the program started ---------- */
    const fresh = () => ({ on: false, begin: ticks, end: ticks, landed: [], empty: 0, blank: 0, asked: false, early: false, stalls: 0, top: { A: 0, E: 0 } });
    let run = fresh(), stillFor = STILL, yawZero = 0;

    /* ---------- Motors A (the cradle) and E (the top) ---------- */
    const LAG = Math.round(MOTOR_DELAY / STEP);
    const createMotor = (port) => {
      const MAX = SPEED_100[port], ACC = ACCEL[port], [lo, hi] = LIMITS[port] || [-Infinity, Infinity];
      const degS = (pct) => (clamp(+pct || 0, -100, 100) * MAX) / 100;
      const M = { pos: 0, vel: 0, def: 75, queue: [], cur: null, last: null, stuck: 0 };
      // A new command ends the promise of the one before at once, and reaches the motor LAG steps later.
      const order = (cmd, waits) => {
        if (M.last) M.last.done();
        M.last = null;
        M.queue.push([ticks + LAG, cmd]);
        return waits ? new Promise((res) => { cmd.done = res; M.last = cmd; }) : undefined;
      };
      const over = () => {
        const c = M.cur;
        M.cur = null;
        if (c && c.done) c.done();
      };
      // The way to a position from where the motor stands, by the block's choice of direction.
      const way = (deg, mode) => {
        const d = wrap(deg - M.pos);
        return mode === 'clockwise' ? (d + 360) % 360 : mode === 'counterclockwise' ? -((360 - d) % 360) : d;
      };
      M.step = () => {
        while (M.queue.length && M.queue[0][0] < ticks) {
          const c = (M.cur = M.queue.shift()[1]);
          if (c.to !== undefined) c.by = way(c.to, c.mode);
          if (c.by !== undefined) c.goal = M.pos + c.by;
          if (c.sec !== undefined) c.until = ticks + Math.round(c.sec / STEP);
        }
        const c = M.cur;
        let want = 0;
        if (c && c.goal !== undefined) {
          const left = c.goal - M.pos;
          if (Math.abs(left) < 0.5 && Math.abs(M.vel) <= 2 * ACC * STEP) { M.pos = c.goal; M.vel = 0; over(); }
          else want = Math.sign(left) * Math.min(c.speed, Math.sqrt(2 * ACC * Math.abs(left)));
        } else if (c && c.until !== undefined && ticks >= c.until) over();
        else if (c) want = c.speed;
        M.vel += clamp(want - M.vel, -ACC * STEP, ACC * STEP);
        M.pos += M.vel * STEP;
        // Against a stop the motor stands and pushes. After a while it gives the move up, as a hub does with a blocked motor,
        // and the program goes on with the next block.
        if (M.pos <= lo || M.pos >= hi) { M.pos = clamp(M.pos, lo, hi); M.vel = 0; }
        M.stuck = (M.pos === lo && want < 0) || (M.pos === hi && want > 0) ? M.stuck + STEP : 0;
        if (M.stuck >= STALL) {
          M.stuck = 0;
          over();
          if (!run.stalls++) RA.toast(`Мотор ${port} упёрся: лоток дальше не поворачивается. Он ходит от положения ${turns(lo)} через 0 до ${hi}.`, 'warn');
        }
      };
      M.halt = () => {
        if (M.last) M.last.done();
        Object.assign(M, { pos: 0, vel: 0, queue: [], cur: null, last: null, stuck: 0 });
      };
      M.api = {
        run(pct, dir = 1) { order({ speed: degS(pct) * dir }); },
        stop() { order({ speed: 0 }); },
        runFor(deg, pct) {
          if (!pct) return Promise.resolve();
          return order({ by: (+deg || 0) * Math.sign(pct), speed: Math.abs(degS(pct)) }, true);
        },
        runForSeconds(sec, pct, dir = 1) { return order({ speed: degS(pct) * dir, sec: Math.max(0, +sec || 0) }, true); },
        goTo(deg, mode, pct) { return pct ? order({ to: wrap(+deg) || 0, mode, speed: Math.abs(degS(pct)) }, true) : Promise.resolve(); },
        get position() { return turns(M.pos); },
        get speedPct() { return Math.round((M.vel / MAX) * 100); },
        get defaultSpeed() { return M.def; },
        set defaultSpeed(v) { M.def = clamp(v, -100, 100); },
      };
      return M;
    };
    const motors = { A: createMotor('A'), E: createMotor('E') };

    /* ---------- The bricks ---------- */
    // `queue` waits in the chute, lowest first; `held` lies in the cradle; `falling` are in the air; `down` have landed.
    let loaded = r.ORDER, queue = [], held = null, falling = [], down = [], slide = 0, leave = 0, wasUp = false, wasBlank = false, sight = -1;
    // The brick leaves the cradle with the top at `angle`: into the chamber under it, or past the chambers.
    const drop = (angle, far) => {
      const bin = far ? -1 : binAt(angle), lies = (b) => b.bin === bin;
      falling.push({ c: held.c, seen: held.seen, bin, far, t: 0, from: motors.E.pos, feed: motors.A.pos, pos: turns(motors.E.pos),
        to: bin < 0 ? { at: 'out', angle, far, n: down.filter(lies).length + falling.filter(lies).length }
          : { at: 'bin', bin, n: down.filter(lies).length + falling.filter(lies).length } });
      held = null;
      leave = 0;
    };
    const bricks = () => {
      const tau = motors.A.pos, turn = motors.E.pos;
      // The row slides one place down onto an empty seat that rests level with the floor; a seat that leaves early pushes it back.
      if (!held && queue.length && tau >= TAKE[0] && tau <= TAKE[1] && Math.abs(motors.A.vel) < CALM) {
        slide += STEP / SLIDE;
        if (slide >= 1) { held = { c: queue.shift(), seen: 0 }; slide = 0; }
      } else slide = 0;
      // shortcut: an empty cradle reads «нет цвета». The real sensor then looks at the cradle's own azure beam from further
      // away and may name it; check on the real model before a lesson relies on it.
      sight = held && Math.abs(tau - FEEDER.show) <= SHOW ? held.c : -1;
      if (sight >= 0 && !motors.A.vel) held.seen++;        // counted while the cradle stands: a brick swept past the lens is not shown to it
      if (held && tau > LIFTED && Math.abs(motors.E.vel) > FLING) drop(turn + Math.sign(motors.E.vel) * 20, true);
      else if (held && tau >= DROP_AT) { leave += STEP; if (leave >= LEAVE) drop(turn, false); }
      else leave = 0;
      // A cradle that tips over with nothing in it: the program did not notice that the bricks are over.
      const up = tau >= DROP_AT;
      if (up && !wasUp && !held) run.empty++;
      wasUp = up;
      // The empty cradle left the sensor, or a brick came: the visit that ask() counted is over.
      if (held || queue.length || Math.abs(tau - FEEDER.show) > SHOW) wasBlank = false;
      falling.forEach((f) => { f.t += STEP / FALL; });
      while (falling.length && falling[0].t >= 1) {
        const f = falling.shift();
        down.push(f);
        run.landed.push({ c: f.c, bin: f.bin, far: f.far, seen: f.seen, pos: f.pos, time: (ticks - run.begin) * STEP });
      }
    };
    // The program reads the sensor while it looks at the empty cradle and no brick is left: it asks whether the bricks are over.
    // `blank` counts such questions once per visit, and only while the cradle stands: a visit without a question tells the
    // program nothing, and a second stack that reads the sensor all the time must not turn a sweep past the lens into a visit.
    const ask = () => {
      // The sensor answers «нет цвета» though a brick is still on the cradle or in the chute: the program asks at the wrong moment.
      if (sight < 0 && (held || queue.length)) run.early = true;
      if (held || queue.length || Math.abs(motors.A.pos - FEEDER.show) > SHOW) return;
      run.asked = true;
      if (!wasBlank && !motors.A.vel) { wasBlank = true; run.blank++; }
    };
    // What the model shows now, for js/robot.js.
    const picture = () => [
      ...(held ? [{ c: held.c, at: 'cradle' }] : []),
      ...queue.map((c, k) => ({ c, at: 'chute', s: k + 1 - slide })),
      ...falling.map((f) => ({ c: f.c, at: 'fall', angle: f.from, feed: f.feed, t: f.t, to: f.to })),
      ...down.map((f) => Object.assign({ c: f.c }, f.to)),
    ];

    /* ---------- The clock ---------- */
    let tickDone = null, tickPromise = null, sleepers = [];
    const step = () => {
      ticks++;
      motors.A.step();
      motors.E.step();
      bricks();
      // The fastest speed a block asked each motor for, in %: the table of task 5 shows it.
      for (const p of ['A', 'E']) { const c = motors[p].cur; if (c && c.speed) run.top[p] = Math.max(run.top[p], Math.round((Math.abs(c.speed) / SPEED_100[p]) * 100)); }
      stillFor = Math.abs(motors.A.vel) < 1 && Math.abs(motors.E.vel) < 1 && !falling.length && !slide ? stillFor + STEP : 0;

      // Wake the program: its code runs right after this task and before the next step, once per step.
      if (sleepers.length) {
        const due = sleepers.filter((s) => s[0] <= ticks);
        sleepers = sleepers.filter((s) => s[0] > ticks);
        due.forEach((s) => s[1]());
      }
      const done = tickDone;
      tickDone = tickPromise = null;
      if (done) done();
    };
    // Steps follow real time × speed, never two in one browser task. rAF would stop in a hidden tab and tie the pace to the screen.
    let clock = 0, starts = 0, owed = 0, lastReal = 0, timer = 0;
    const chan = new MessageChannel();
    const pump = () => {
      const now = performance.now();
      owed = Math.min(owed + ((now - lastReal) / 1000) * speed, MAX_LAG * Math.max(speed, 1));
      lastReal = now;
      if (owed >= STEP) {
        owed -= STEP;
        step();
        chan.port2.postMessage(clock);
      } else timer = setTimeout(pump, ((STEP - owed) / speed) * 1000);
    };
    chan.port1.onmessage = (e) => { if (e.data === clock) pump(); };     // a message from before a stop is stale

    /* ---------- Hub ---------- */
    const ORIENT = { upright: 0, right: 1, upsidedown: 2, left: 3 };
    const screen = new Array(25).fill(0);
    let turned = 0, bright = 100, scrolling = 0;
    const paint = () => {
      const px = new Array(25);
      for (let row = 0; row < 5; row++) for (let c = 0; c < 5; c++) {
        const [y, x] = [[row, c], [c, 4 - row], [4 - row, 4 - c], [4 - c, row]][turned];
        px[y * 5 + x] = (screen[row * 5 + c] * bright) / 100;
      }
      r.setMatrix(px);
      emit({ type: 'display', px });
    };
    const sleep = (sec) => new Promise((res) => sleepers.push([ticks + Math.max(1, Math.round(sec / STEP)), res]));
    const sound = createSound(() => emit({ type: 'beep' }), sleep);
    const display = {
      setImage(arr) { scrolling++; arr.forEach((v, i) => { screen[i] = v; }); paint(); },
      clear() { scrolling++; screen.fill(0); paint(); },
      setPixel(x, y, pct) {
        if (x < 1 || x > 5 || y < 1 || y > 5) return;
        scrolling++;
        screen[(Math.round(y) - 1) * 5 + Math.round(x) - 1] = clamp(pct, 0, 100);
        paint();
      },
      setBrightness(pct) { bright = clamp(pct, 0, 100); paint(); },
      rotate(dir) { turned = (turned + dir + 4) % 4; paint(); },
      setOrientation(name) { turned = ORIENT[name] || 0; paint(); },
      async scroll(text) {
        const mine = ++scrolling, cols = textColumns(text.toUpperCase());
        for (let at = -5; at <= cols.length && mine === scrolling; at++) {
          for (let row = 0; row < 5; row++) for (let c = 0; c < 5; c++) screen[row * 5 + c] = cols[at + c] && cols[at + c][row] ? 100 : 0;
          paint();
          await sleep(SCROLL);
        }
      },
    };

    const hw = {
      ports: { A: 'motor', C: 'color', E: 'motor' },
      motors: { A: motors.A.api, E: motors.E.api },
      display,
      // shortcut: a number is a brick's colour code, so «C цвет» in the block's slot lights the brick's colour as on the hub;
      // the other codes (black, azure, white) turn the light off here. Add them if a lesson needs them.
      centerLight(css) { const c = colorOf(css); css = c ? c.css : typeof css === 'number' ? null : css; r.setCenterLight(css); emit({ type: 'light', css }); },
      sound,
      sensors: {
        color: () => { ask(); return sight; },
        // shortcut: a brick's brightness in the picture stands in for its reflected light; nothing in the lesson uses the number.
        reflected: () => { ask(); return sight < 0 ? 0 : Math.round(luma(rgb(colorOf(sight).css)) * 100); },
        // The hub rides on the top. Its gyro counts clockwise as positive, and motor E's positions run the other way round.
        angle: (axis) => (axis === 'yaw' ? Math.round(wrap(yawZero - motors.E.pos)) : 0),
        resetYaw() { yawZero = motors.E.pos; },
        orientationUp: (name) => name === 'top',              // the hub lies flat, screen up
        button: (side) => buttons[side],
        tilted: () => false,
        gesture: () => false,
        force: () => 0,                                       // not on this model: the blocks stay in the palette
        distance: () => null,
      },
      now: () => ticks * STEP,
      tick: () => tickPromise || (tickPromise = new Promise((res) => { tickDone = res; })),
      sleep,
      onEvent(fn) { listener = fn; },
      reset() {
        Object.values(hw.motors).forEach((m) => m.stop());
        bright = 100;
        turned = 0;
        display.clear();
        hw.centerLight(null);
        sound.stop();
        sound.clearEffects();
        sound.volume = 100;
      },
    };

    /* ---------- By hand ---------- */
    const press = (side, on) => {
      if (buttons[side] === on) return;
      buttons[side] = on;
      if (on) sound.unlock();
      emit({ type: 'button', side, state: on ? 'pressed' : 'released' });
    };
    // Back to how the model is built: both motors at 0, the chute full, the lowest brick already on the cradle's seat.
    const reset = () => {
      Object.values(motors).forEach((m) => m.halt());
      queue = loaded.slice(1);
      held = loaded.length ? { c: loaded[0], seen: 0 } : null;
      falling = [];
      down = [];
      slide = leave = yawZero = 0;
      wasUp = wasBlank = false;
      sight = -1;
      stillFor = STILL;
      run = fresh();
      r.setSensorLight(false);
    };

    /* ---------- The plan: the sorter from above, with motor E's position written in every chamber ---------- */
    const map = document.createElement('div');
    map.className = 'sim-map';
    map.setAttribute('role', 'img');
    map.setAttribute('aria-label', 'Сортировщик сверху. В каждом отсеке написано положение мотора E, при котором кубик падает в этот отсек: '
      + BINS.map((b) => `${b.name} ${b.position}`).join(', ') + '.');
    const g = map.appendChild(document.createElement('canvas')).getContext('2d');
    container.append(map);
    let mapW = 0, mapKey = '';
    const tile = (c, x, z, edge) => {
      g.fillStyle = colorOf(c).css;
      g.strokeStyle = edge || 'rgba(16, 32, 42, 0.55)';
      g.lineWidth = edge ? 0.35 : 0.15;
      g.beginPath();
      g.rect(x - 1.1, z - 0.7, 2.2, 1.4);
      g.fill();
      g.stroke();
    };
    const paintMap = () => {
      const w = map.clientWidth;
      if (!w) return;
      const key = [w, motors.E.pos.toFixed(1), Math.round(motors.A.pos / 3), held && held.c, queue.join(''), slide.toFixed(1), down.length].join();
      if (key === mapKey) return;
      mapKey = key;
      const [x0, z0, x1, z1] = PLAN;
      if (w !== mapW) {
        mapW = w;
        const d = Math.min(devicePixelRatio || 1, 2);
        g.canvas.width = Math.round(w * d);
        g.canvas.height = Math.round((w * d * (z1 - z0)) / (x1 - x0));
      }
      const k = g.canvas.width / (x1 - x0);
      g.setTransform(k, 0, 0, k, -x0 * k, -z0 * k);
      g.clearRect(x0, z0, x1 - x0, z1 - z0);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#5d6972';
      g.font = '700 1.9px Arial, sans-serif';
      g.fillText('ПОЛОЖЕНИЯ МОТОРА E', 0, z0 + 1.6);
      // The chambers, each in a tint of its colour.
      g.globalAlpha = 0.28;
      BINS.forEach((b) => { g.fillStyle = b.css; g.fillRect(b.box[0], b.box[1], b.box[2] - b.box[0], b.box[3] - b.box[1]); });
      g.globalAlpha = 1;
      FRAMES.forEach(([fx0, fz0, fx1, fz1], i) => {
        g.strokeStyle = i < 2 ? '#4fc3e3' : '#c92e85';
        g.lineWidth = 1;
        g.strokeRect(fx0 + 0.5, fz0 + 0.5, fx1 - fx0 - 1, fz1 - fz0 - 1);
      });
      down.filter((f) => f.bin < 0).forEach((f) => {
        const d = DROP_R + (f.far ? 8 : 0), a = f.to.angle * DEG;
        tile(f.c, clamp(d * Math.sin(a), x0 + 1.5, x1 - 1.5), clamp(d * Math.cos(a), z0 + 1.5, z1 - 1.5), '#c20012');
      });
      // The top, turned as motor E stands: the hub, the chute with its bricks, the cradle, the sensor and where a brick will fall.
      g.save();
      g.rotate(-motors.E.pos * DEG);
      g.fillStyle = '#fed920';
      g.fillRect(-3.5, -8.6, 11, 7);
      g.fillStyle = '#eef0f1';
      g.fillRect(-3, -8.1, 10, 6);
      g.fillStyle = '#2a2d33';
      g.fillRect(-3, -10, 6, 19.6);
      g.fillRect(-1.5, 13.2, 3, 2.4);
      queue.forEach((c, n) => tile(c, 0, 7.9 - 1.6 * (n + 1 - slide)));
      if (held) tile(held.c, 0, 7.9 + (clamp(motors.A.pos, 0, 90) / 90) * 3, '#ffffff');
      g.strokeStyle = '#c92e85';
      g.lineWidth = 0.35;
      g.beginPath();
      g.arc(0, DROP_R, 1.3, 0, 7);
      g.moveTo(0, DROP_R - 2);
      g.lineTo(0, DROP_R + 2);
      g.moveTo(-2, DROP_R);
      g.lineTo(2, DROP_R);
      g.stroke();
      g.restore();
      // Last, so the top never hides them: each chamber's position and the bricks that lie in it, in rows of three.
      g.font = '700 3px Arial, sans-serif';
      g.lineJoin = 'round';
      BINS.forEach((b, i) => {
        const x = (b.box[0] + b.box[2]) / 2;
        g.strokeStyle = '#ffffff';
        g.lineWidth = 0.9;
        g.strokeText(b.position, x, b.box[1] + 1.9);
        g.fillStyle = '#10202a';
        g.fillText(b.position, x, b.box[1] + 1.9);
        down.filter((f) => f.bin === i).forEach((f, n) => tile(f.c, x + ((n % 3) - 1) * 2.6, b.box[3] - 1.2 - Math.floor(n / 3) * 1.7));
      });
    };

    /* ---------- The 3D picture ---------- */
    let sized = null;
    if (gl) {
      // The table is the page itself: only the model's shadow lies on it.
      const table = new T.Mesh(new T.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new T.ShadowMaterial({ opacity: 0.16 }));
      table.receiveShadow = true;
      scene.add(table, r.group);
    }
    const draw = (dt) => {
      if (gl) {
        r.setTurn(motors.E.pos);
        r.setFeeder(motors.A.pos);
        r.setBricks(picture());
        r.update(dt);
        // A new size: the same side of the model, as far as it now takes to show all of it, however narrow the panel is.
        if (stage.size !== sized) {
          sized = stage.size;
          const c = stage.controls, d = REACH / Math.sin(Math.atan(Math.tan((camera.fov * DEG) / 2) * Math.min(1, camera.aspect)));
          camera.position.sub(c.target).setLength(d).add(c.target);
          c.minDistance = d * 0.4;
          c.maxDistance = d * 1.8;
        }
      }
      paintMap();
      if (sim.onTick) sim.onTick();
    };
    stage.frame(draw);
    // A resize wipes the canvas; drawing at once keeps the splitter drag from flickering.
    if (gl) new ResizeObserver(() => { if (clock) stage.renderer.render(scene, camera); }).observe(container);

    /* ---------- Pointer on the 3D view: the hub's buttons; anything else orbits ---------- */
    const el = gl && stage.renderer.domElement;
    if (el) {
      const ray = new T.Raycaster(), ndc = new T.Vector2();
      const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
      const within = (o, root) => { for (; o; o = o.parent) if (o === root) return true; return false; };
      let pressed = null;
      const end = () => {
        if (pressed) press(pressed, false);
        pressed = null;
        stage.controls.enabled = true;
      };
      // Capture phase: this has to decide before OrbitControls starts an orbit.
      container.addEventListener('pointerdown', (e) => {
        if (e.target !== el || e.button !== 0) return;
        const b = el.getBoundingClientRect(), hub = r.hubButtons;
        ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        // Raycasting sees hidden meshes too: the first visible hit counts.
        const first = ray.intersectObject(r.group, true).filter((x) => shown(x.object))[0];
        const side = first && ['center', 'left', 'right'].find((n) => within(first.object, hub[n]));
        if (!side) return;
        if (side === 'center') emit({ type: 'center' });
        else press((pressed = side), true);
        stage.controls.enabled = false;
        el.setPointerCapture(e.pointerId);
      }, true);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    }

    let ticker = 0;
    const sim = {
      hw, stage, robot: r, STEP, FLING, SHOW, press, reset, onTick: null,
      // One physics step at once, for tests that drive hw from plain JS; a running page steps by itself.
      step,
      // Fills the chute with these bricks (colour codes, lowest first) and puts the model back to its start.
      load(codes) { loaded = codes.slice(); reset(); },
      // The program starts: the run's numbers begin again from here and the sensor's light goes on.
      beginRun() {
        run = Object.assign(fresh(), { on: true });
        r.setSensorLight(true);
      },
      endRun() {
        if (!run.on) return;
        Object.assign(run, { on: false, end: ticks });
        r.setSensorLight(false);
      },
      get time() { return ticks * STEP; },
      get speed() { return speed; },
      set speed(v) { speed = Math.max(0.01, +v || 1); },
      // What the colour sensor names now; -1 is «нет цвета».
      get sensor() { const c = colorOf(sight); return { color: sight, name: c ? c.name : 'нет цвета', css: c ? c.css : '' }; },
      get still() { return stillFor >= STILL; },
      get run() {
        const right = run.landed.filter((b) => b.bin >= 0 && BINS[b.bin].code === b.c).length;
        return { on: run.on, time: ((run.on ? ticks : run.end) - run.begin) * STEP, total: loaded.length, left: queue.length + (held ? 1 : 0),
          landed: run.landed, right, wrong: run.landed.length - right, empty: run.empty, blank: run.blank, asked: run.asked, early: run.early, stalls: run.stalls, top: run.top };
      },
      start() {
        if (clock) return;
        clock = ++starts;
        lastReal = performance.now();
        owed = 0;
        pump();
        stage.start();
        if (!gl) ticker = setInterval(() => draw(0.05), 50);       // no WebGL: the plan, the blocks and the 2D hub still work
      },
      stop() {
        clock = 0;
        clearTimeout(timer);
        stage.stop();
        clearInterval(ticker);
      },
    };
    reset();
    return sim;
  };
})();
