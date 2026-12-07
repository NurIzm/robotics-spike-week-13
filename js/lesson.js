// The lesson: what sorting is, the sorter in 3D with one round of its work, motor A's three positions, the five chambers,
// the conditions, the model's program, the build stepper, a quiz. The experiments are plain 2D and need no WebGL. The two 3D
// stages are built on first sight and run only while on screen.
(function () {
  const RA = window.RA, T = THREE, { $, $$ } = RA;
  const live = !RA.reducedMotion;
  const DEG = Math.PI / 180;
  const BOT = RA.createRobot;          // the model's constants are on the factory too: PARTS, BINS, FRAMES, ORDER, FEEDER, DROP_R
  const { BINS, ORDER, FEEDER, DROP_R } = BOT;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const byCode = (c) => BINS.find((b) => b.code === c);
  const brickAt = (n) => byCode(ORDER[n % ORDER.length]);            // the n-th brick of a row that never ends
  const turns = (deg) => ((Math.round(deg) % 360) + 360) % 360;      // a signed angle as a motor position, 0…359
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const over = (name) => name.replace(/[ыи]й$/, (m) => m[0] + 'м');   // «над зелёным отсеком»
  // The five colours in the order of the model's program: красный 80, зелёный 45, жёлтый 0, синий 290, фиолетовый 320.
  const FIVE = [9, 6, 7, 3, 1].map(byCode);
  // As the simulator on the «Программа» screen (js/sim.js): the cradle takes a brick up to 2°, the sensor sees it within 12° of 45, past 75° it falls.
  const TAKE = 2, SHOW = 12, DROP = 75;

  /* ---------- SPIKE-looking blocks as HTML; css/lesson.css draws them ---------- */
  const ico = (n) => `<svg class="blk__ico"><use href="#les-ico-${n}"/></svg>`;
  const pill = (t) => `<span class="blk__pill">${t}</span>`;
  const num = (v) => `<span class="blk__num">${v}</span>`;
  const goTo = (port, pos) => `<div class="blk blk--motor">${ico('motor')}${pill(port)}перейти<span class="blk__dd">самым коротким путём</span>в положение${num(pos)}</div>`;
  const wait = (sec) => `<div class="blk blk--ctrl">ждать${num(sec)}секунд</div>`;
  const when = (b) => `<div class="blk-c blk--ctrl" data-if="${b.code}"><div class="blk-c__bar">если<span class="blk blk--bool blk--sensor">${ico('colour')}${pill('C')}цвет`
    + `<span class="blk__pill blk__pill--col" style="--c:${b.css}"></span>?</span>, то</div><div class="blk-c__in">${goTo('E', b.position)}</div><div class="blk-c__bar blk-c__bar--end"></div></div>`;
  // The model's own program. Task 4's solution on the «Программа» screen is the same stack (js/programs.js).
  const PROGRAM = `<div class="blk blk--hat blk--event">${ico('play')}когда запускается подпрограмма</div>`
    + `<div class="blk blk--motor">${ico('motor')}${pill('A+E')}задать скорость${num(15)}%</div>`
    + `<div class="blk-c blk-c--loop blk--ctrl"><div class="blk-c__bar">повторить${num(10)}раз</div><div class="blk-c__in">`
    + goTo('A', FEEDER.take) + wait('0.1') + goTo('A', FEEDER.show) + wait('0.1') + FIVE.map(when).join('') + wait('0.5') + goTo('A', FEEDER.drop) + wait('0.1')
    + `</div><div class="blk-c__bar blk-c__bar--end blk-c__bar--loop"></div></div>` + goTo('E', 0);

  /* ---------- Sorting: the same twelve things in groups by colour, by size or by shape ---------- */
  const RED = '#e2342b', YELLOW = '#f7cf14', BLUE = '#1e6fd9', R = { big: 17, small: 10 };
  // [colour, shape, size], mixed by hand.
  const THINGS = [[RED, 'circle', 'big'], [BLUE, 'square', 'small'], [YELLOW, 'triangle', 'big'], [BLUE, 'circle', 'small'], [RED, 'square', 'big'], [YELLOW, 'circle', 'small'],
    [BLUE, 'triangle', 'big'], [RED, 'triangle', 'small'], [YELLOW, 'square', 'big'], [RED, 'circle', 'small'], [BLUE, 'square', 'big'], [YELLOW, 'triangle', 'small']];
  const SORTS = {
    mix: { say: 'На столе 12 предметов вперемешку. Выбери признак.' },
    colour: { k: 0, names: { [RED]: 'красные', [YELLOW]: 'жёлтые', [BLUE]: 'синие' }, say: 'Признак — цвет. Получилось три группы. Чтобы так сортировала машина, ей нужен датчик цвета.' },
    size: { k: 2, names: { big: 'большие', small: 'маленькие' }, say: 'Признак — размер. Получилось две группы, и в каждой есть все цвета.' },
    shape: { k: 1, names: { circle: 'круги', square: 'квадраты', triangle: 'треугольники' }, say: 'Признак — форма. Получилось три группы: цвет и размер теперь не важны.' },
  };
  function initSort(root) {
    const table = $('#les-sort-table', root), say = $('#les-sort-say', root);
    const draw = ([css, shape, size]) => {
      const r = R[size];
      return `<svg viewBox="-20 -20 40 40" aria-hidden="true">${shape === 'circle' ? `<circle r="${r}"` : shape === 'square' ? `<rect x="${-r * 0.9}" y="${-r * 0.9}" width="${r * 1.8}" height="${r * 1.8}" rx="2"`
        : `<path d="M0 ${-r}L${r} ${r * 0.8}H${-r}z"`} fill="${css}" stroke="#10202a" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
    };
    const show = (how) => {
      const by = SORTS[how];
      const groups = by.names ? Object.keys(by.names).map((key) => [by.names[key], THINGS.filter((t) => t[by.k] === key)]) : [['', THINGS]];
      table.innerHTML = groups.map(([name, list]) => `<div class="les-sort__group">${name ? `<p>${name}: ${list.length}</p>` : ''}<div>${list.map(draw).join('')}</div></div>`).join('');
      say.textContent = by.say;
      $$('[data-sort]', root).forEach((b) => b.setAttribute('aria-pressed', b.dataset.sort === how));
    };
    root.addEventListener('click', (e) => { const b = e.target.closest('[data-sort]'); if (b) show(b.dataset.sort); });
    show('mix');
  }

  /* ---------- Motor A's positions: the chute's lower end from the side ---------- */
  // Drawn in the chute's own units (modules): x runs down the slope from the cradle's axle, y into the floor. Sizes as in js/robot.js.
  function initPos(root) {
    const range = $('#les-pos-range', root), cradle = $('#les-pos-cradle', root), held = $('#les-pos-held', root), row = $('#les-pos-row', root);
    // A 2 × 4 brick from its end: two modules wide, studs up; (x, y) is its top left corner.
    const brick = (x, y, css) => `<path d="M${x} ${y}h0.3v-0.2h0.5v0.2h0.4v-0.2h0.5v0.2h0.3v1.2h-2z" fill="${css}" stroke="#10202a" stroke-width="0.07" stroke-linejoin="round"/>`;
    let n = 0, has = true;      // which brick of the row is the cradle's, and whether it still lies there
    const fill = () => { row.innerHTML = [1, 2, 3, 4, 5, 6].map((k) => brick(-2.5 - 2 * k, -1.7, brickAt(n + k).css)).join(''); };
    const draw = () => {
      const tilt = +range.value;
      if (has && tilt >= DROP) { has = false; $('#les-pos-fallen', root).innerHTML = brick(-1, -1.2, brickAt(n).css); }
      else if (!has && tilt <= TAKE) { has = true; n += 1; fill(); }
      cradle.setAttribute('transform', `rotate(${tilt})`);
      held.innerHTML = has ? brick(-2.5, -1.7, brickAt(n).css) : '';
      $('#les-pos-hand', root).setAttribute('transform', `rotate(${tilt})`);
      $('#les-pos-out', root).textContent = $('#les-pos-num', root).textContent = turns(tilt);
      $('#les-pos-cone', root).style.opacity = has && Math.abs(tilt - FEEDER.show) <= SHOW ? 1 : 0.15;
      $('#les-pos-note', root).textContent = tilt <= TAKE ? 'Взять. Лоток стоит у нижнего конца жёлоба, и кубик съезжает на него.'
        : tilt >= DROP ? 'Сбросить. Лоток опрокинулся, и кубик падает в отсек.'
        : !has ? 'Лоток пустой: кубик уже упал. Опусти лоток в положение 355 за следующим.'
        : Math.abs(tilt - FEEDER.show) <= SHOW ? 'Показать. Кубик повёрнут к датчику цвета, и датчик называет его цвет.'
        : tilt < FEEDER.show ? 'Лоток несёт кубик вверх. Следующий кубик ждёт под валиком.' : 'Лоток наклоняется дальше: ещё немного, и кубик соскользнёт.';
      $$('[data-pos]', root).forEach((b) => b.setAttribute('aria-pressed', +b.dataset.pos === tilt));
    };
    range.addEventListener('input', draw);
    $$('[data-pos]', root).forEach((b) => b.addEventListener('click', () => { range.value = b.dataset.pos; draw(); }));
    fill();
    draw();
  }

  /* ---------- The five chambers from above: motor E's position for each colour ---------- */
  function initBins(root) {
    const svg = $('#les-bins-svg', root), top = $('#les-bins-top', svg), arc = $('#les-bins-arc', svg), list = $('#les-bins-list', root);
    const rect = ([x0, z0, x1, z1], more) => `<rect x="${x0}" y="${z0}" width="${x1 - x0}" height="${z1 - z0}" ${more}/>`;
    $('#les-bins-floor', svg).innerHTML = BINS.map((b) => rect(b.box, `fill="${b.css}" fill-opacity="0.3"`)).join('')
      + BOT.FRAMES.map((f, i) => rect([f[0] + 0.5, f[1] + 0.5, f[2] - 0.5, f[3] - 0.5], `class="les-bins__frame${i === 2 ? ' is-mid' : ''}"`)).join('');
    // The numbers lie over the turning top, so it never hides them. The front chamber's number stands beside the brick that waits above it.
    $('#les-bins-nums', svg).innerHTML = BINS.map((b) => `<text class="les-bins__pos" x="${b.angle ? (b.box[0] + b.box[2]) / 2 : 3.3}" y="${b.angle ? b.box[1] + 2.9 : 12.7}">${b.position}</text>`).join('');
    list.innerHTML = FIVE.map((b) => `<button type="button" data-bin="${b.id}"><i style="background:${b.css}"></i><span>${b.name}</span><b>${b.position}</b></button>`).join('');
    const at = (a) => `${(DROP_R * Math.sin(a * DEG)).toFixed(2)} ${(DROP_R * Math.cos(a * DEG)).toFixed(2)}`;
    let now = 0, from = 0, goal = BINS.find((b) => b.angle === 0), raf = 0, last = 0;
    const draw = () => {
      top.setAttribute('transform', `rotate(${(-now).toFixed(2)})`);
      arc.setAttribute('d', Math.abs(now - from) < 0.5 ? '' : `M${at(from)}A${DROP_R} ${DROP_R} 0 0 ${now > from ? 0 : 1} ${at(now)}`);
    };
    const frame = (t) => {
      const step = clamp((t - last) / 1000, 0, 0.05) * 150;      // the top turns 150° a second
      last = t;
      now = Math.abs(goal.angle - now) <= step ? goal.angle : now + Math.sign(goal.angle - now) * step;
      draw();
      raf = now === goal.angle ? 0 : requestAnimationFrame(frame);
    };
    const pick = (b) => {
      from = now;
      goal = b;
      $('#les-bins-brick', svg).setAttribute('fill', b.css);
      $('#les-bins-out', root).textContent = b.position;
      $('#les-bins-say', root).textContent = !b.angle ? `${cap(b.name)} отсек прямо перед моделью: это положение 0.`
        : b.angle > 0 ? `${cap(b.name)} отсек справа: верх поворачивается на ${b.angle}° от нуля. Это положение ${b.position}.`
        : `${cap(b.name)} отсек слева: это ${-b.angle}° в другую сторону от нуля. Положения считают по кругу от 0 до 359, поэтому 360 − ${-b.angle} = ${b.position}. От нуля «самым коротким путём» мотор пройдёт эти ${-b.angle}°, а не ${b.position}° длинной дорогой вокруг.`;
      $$('[data-bin]', list).forEach((el) => el.setAttribute('aria-pressed', el.dataset.bin === b.id));
      if (!live) { now = b.angle; draw(); }
      else if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    };
    list.addEventListener('click', (e) => { const el = e.target.closest('[data-bin]'); if (el) pick(BINS.find((b) => b.id === el.dataset.bin)); });
    pick(goal);
    draw();
  }

  /* ---------- The conditions: five questions about one brick ---------- */
  function initIf(root) {
    const prog = $('#les-if-prog', root), picks = $('#les-if-picks', root);
    prog.innerHTML = FIVE.map(when).join('');
    picks.innerHTML = [...FIVE, null].map((b) => `<button type="button" data-brick="${b ? b.code : -1}"><i${b ? ` style="background:${b.css}"` : ''}></i>${b ? b.name : 'нет цвета'}</button>`).join('');
    const pick = (code) => {
      const b = byCode(code);
      $$('[data-if]', prog).forEach((el) => el.classList.toggle('is-on', +el.dataset.if === code));
      $$('[data-brick]', picks).forEach((el) => el.setAttribute('aria-pressed', +el.dataset.brick === code));
      $('#les-if-say', root).textContent = b ? `Датчик отвечает «${b.name}». Четыре вопроса получают ответ «нет», один — «да»: мотор E идёт в положение ${b.position}.`
        : 'Датчик отвечает «нет цвета». Ни один из пяти вопросов не получает ответ «да», и мотор E остаётся на месте.';
    };
    picks.addEventListener('click', (e) => { const el = e.target.closest('[data-brick]'); if (el) pick(+el.dataset.brick); });
    pick(FIVE[0].code);
  }

  /* ---------- 3D helpers ---------- */
  function shadowCatcher() {
    const m = new T.Mesh(new T.PlaneGeometry(240, 240), new T.ShadowMaterial({ opacity: 0.16 }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = -0.02;
    m.receiveShadow = true;
    return m;
  }

  // A stage looking at the model from a direction [az, up]: az 0 is its front (+Z), a quarter turn is the viewer's right (+X).
  function botStage(el, [az, up]) {
    const dir = [Math.sin(az) * Math.cos(up), Math.sin(up), Math.cos(az) * Math.cos(up)];
    const stage = RA.stage(el, { fov: 22, maxDpr: 1.5, camera: dir.map((v, i) => v * 100 + (i === 1 ? 4 : 0)), target: [0, 4, 0] });
    if (stage.controls) {
      stage.controls.enableZoom = false;      // the wheel must keep scrolling the page
      stage.renderer.domElement.style.touchAction = 'pan-y';
    }
    return stage;
  }

  // Keeps a box in view whatever the model looks like: the target glides to its centre, the camera keeps its direction.
  function fitter(stage, obj) {
    const box = new T.Box3(), one = new T.Box3(), mid = new T.Vector3(), d = new T.Vector3();
    const ax = [new T.Vector3(), new T.Vector3(), new T.Vector3()], corners = Array.from({ length: 8 }, () => new T.Vector3());
    const tan = Math.tan((stage.camera.fov * DEG) / 2);
    let snap = true;
    return {
      // Without a box: what is visible now (build stages, exploded view).
      measure(b) {
        if (b) box.copy(b);
        else {
          box.makeEmpty();
          obj.updateMatrixWorld(true);
          obj.traverseVisible((o) => { if (o.isMesh) box.union(one.setFromObject(o)); });
        }
        if (box.isEmpty()) return;
        box.getCenter(mid);
        corners.forEach((c, i) => c.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(mid));
      },
      step(dt) {
        const c = stage.controls, cam = stage.camera;
        if (!c) return;
        const k = snap || !live ? 1 : 1 - Math.exp(-dt * 3);
        snap = false;
        d.copy(mid).sub(c.target).multiplyScalar(k);
        c.target.add(d);
        cam.position.add(d);
        // Every corner of the box must fit across and up the view; the corners nearer the camera need more room.
        cam.updateMatrixWorld();
        ax.forEach((a, i) => a.setFromMatrixColumn(cam.matrixWorld, i));
        let want = 0;
        corners.forEach((p) => {
          want = Math.max(want, Math.max(Math.abs(p.dot(ax[0])) / (tan * cam.aspect), Math.abs(p.dot(ax[1])) / tan) + p.dot(ax[2]));
        });
        const now = cam.position.distanceTo(c.target);
        cam.position.sub(c.target).setLength(now + (want * 1.08 - now) * k).add(c.target);
      },
    };
  }

  // Turns the camera round its target to a view [az, up], the short way round, until someone drags the model.
  function turner(stage) {
    const sph = new T.Spherical(), off = new T.Vector3(), c = stage.controls;
    let az = 0, polar = 0, turning = false;
    if (c) c.addEventListener('start', () => { turning = false; });   // a drag wins over the automatic turn
    return {
      to([a, up]) { az = a; polar = Math.PI / 2 - up; turning = true; },
      step(dt) {
        if (!turning || !c) return;
        sph.setFromVector3(off.copy(stage.camera.position).sub(c.target));   // theta is our az, phi is measured from straight up
        const k = live ? 1 - Math.exp(-dt * 3) : 1;
        const da = Math.atan2(Math.sin(az - sph.theta), Math.cos(az - sph.theta)), dp = polar - sph.phi;
        sph.theta += da * k;
        sph.phi += dp * k;
        if (Math.abs(da) + Math.abs(dp) < 0.01) turning = false;
        stage.camera.position.copy(c.target).add(off.setFromSpherical(sph));
      },
    };
  }

  /* ---------- Our robot: parts, ports and one round of its work ---------- */
  // Views [az, up]. COVER is where the instruction's cover looks from; the others show a part from its best side.
  const COVER = [0.6, 0.5];
  const VIEW = { base: [0.5, 1.05], turntable: [2.3, 0.1], drive: [-2.25, 0.18], hub: [1.3, 0.95], chute: [1.35, 0.3], roller: [1.05, 0.3],
    feeder: [-1.0, 0.25], sensor: [-0.75, 0.2], bricks: [0.9, 0.6], cables: [2.75, 0.55] };
  const STEPS = ['Взять', 'Показать датчику', 'Повернуть', 'Сбросить'];

  // The buttons and the texts work from the start, also without WebGL; the 3D stage reads `sel` when it comes.
  function initBot(root) {
    const sel = { part: '', brick: 0, step: 0, onPart() {} };
    const list = $('#les-parts', root), steps = $('#les-cycle-steps', root), name = $('#les-part-name', root), role = $('#les-part-role', root), all = role.textContent;
    list.innerHTML = [{ id: '', name: 'Вся модель' }, ...BOT.PARTS].map((p) => `<button type="button" data-part="${p.id}">${p.name}</button>`).join('');
    steps.innerHTML = STEPS.map((t, i) => `<li><button type="button" data-step="${i}"><b>${i + 1}</b>${t}</button></li>`).join('');
    const paint = () => {
      const p = BOT.PARTS.find((x) => x.id === sel.part), b = brickAt(sel.brick);
      name.textContent = p ? p.name : 'Вся модель';
      role.textContent = p ? p.role : all;
      $$('[data-part]', list).forEach((el) => el.setAttribute('aria-pressed', el.dataset.part === sel.part));
      $$('[data-step]', steps).forEach((el, i) => { if (i === sel.step) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current'); });
      $('#les-cycle-say', root).textContent = [
        `Мотор A в положении ${FEEDER.take}. Лоток стоит у нижнего конца жёлоба, и на него съехал ${b.name} кубик.`,
        `Мотор A в положении ${FEEDER.show}: лоток поднял кубик к датчику цвета. Датчик отвечает «${b.name}».`,
        `Мотор E в положении ${b.position}: верх повернулся, и лоток висит над ${over(b.name)} отсеком.`,
        `Мотор A в положении ${FEEDER.drop}: лоток опрокинулся, и кубик упал в свой отсек. Дальше всё сначала.`,
      ][sel.step];
    };
    const go = (s) => {
      if (s <= sel.step) sel.brick = (sel.brick + 1) % ORDER.length;      // time only runs forward: an earlier step is the next brick's
      sel.step = s;
      paint();
    };
    root.addEventListener('click', (e) => {
      const part = e.target.closest('[data-part]'), step = e.target.closest('[data-step]');
      if (part) { sel.part = part.dataset.part; paint(); sel.onPart(); }
      else if (step) go(+step.dataset.step);
      else if (e.target.closest('#les-cycle-next')) go((sel.step + 1) % STEPS.length);
    });
    paint();
    return sel;
  }

  function makeBot(root, sel) {
    const stage = botStage($('#les-bot-stage', root), COVER);
    const r = BOT(), fit = fitter(stage, r.group), turn = turner(stage), play = RA.cycle.player(r), { TRIP, STOPS } = RA.cycle;
    r.setLabels(true);
    stage.scene.add(r.group, shadowCatcher());
    // The top swings from the blue chamber to the red one: the camera keeps all of that in view.
    const box = new T.Box3();
    [-70, 0, 80].forEach((a) => { r.setTurn(a); r.group.updateMatrixWorld(true); box.union(new T.Box3().setFromObject(r.group)); });
    fit.measure(box);

    // Where the chosen step stands in the scripted loop of js/hero.js, in its seconds.
    const goal = () => sel.brick * TRIP + STOPS[sel.step];
    let at = goal();
    play(at);
    sel.onPart = () => {
      r.highlight(sel.part || null);
      turn.to(VIEW[sel.part] || COVER);
    };
    sel.onPart();

    stage.frame((dt) => {
      const g = goal();
      // Forward at the model's own pace; after the last brick the loop starts again at once.
      if (at !== g) { at = live && g > at ? Math.min(g, at + dt) : g; play(at); }
      turn.step(dt);
      fit.step(dt);
      r.update(dt);
    });
    return stage;
  }

  /* ---------- Build stepper ---------- */
  function makeBuild(root) {
    // The wheel hides under the upper frame and the feeder's motor hangs on the chute's left side: those two stages are shown from there.
    const FROM = COVER, SIDE = { 1: [2.3, 0.12], 5: [-0.95, 0.3] };
    const stage = botStage($('#les-build-stage', root), FROM);
    const r = BOT(), fit = fitter(stage, r.group), turn = turner(stage);
    r.setLabels(true);
    stage.scene.add(r.group, shadowCatcher());
    const S = r.STAGES, last = S.length - 1, plays = live && !!stage.renderer;
    const rail = $('#les-rail', root), prev = $('#les-stage-prev', root), next = $('#les-stage-next', root), explode = $('#les-explode', root);
    // One hole per instruction step: «шаги 1–6» is six holes.
    rail.innerHTML = S.map((s, i) => {
      const m = /(\d+)\D+(\d+)/.exec(s.steps), n = m ? m[2] - m[1] + 1 : 1;
      return `<li style="flex:${n} 1 0"><button type="button" data-stage="${i}" aria-label="Этап ${i + 1}: ${s.title}, ${s.steps}">${'<i></i>'.repeat(n)}</button><span>${m ? m[1] + '–' + m[2] : ''}</span></li>`;
    }).join('');
    const items = $$('li', rail);
    let n = 0, tween = 1, aim = FROM;

    const show = (i, animate) => {
      n = i;
      r.setBuildStage(n, 1);
      fit.measure();
      tween = animate && plays ? 0 : 1;
      r.setBuildStage(n, tween);
      const s = S[n];
      $('#les-stage-n', root).textContent = `Этап ${n + 1} из ${last + 1}.`;
      $('#les-stage-steps', root).textContent = `В инструкции: ${s.steps}`;
      $('#les-stage-title', root).textContent = s.title;
      $('#les-stage-text', root).textContent = s.text;
      $('#les-stage-parts', root).textContent = [].concat(s.parts).join(', ');
      items.forEach((li, k) => {
        li.classList.toggle('is-done', k < n);
        li.classList.toggle('is-now', k === n);
        if (k === n) li.firstChild.setAttribute('aria-current', 'step');
        else li.firstChild.removeAttribute('aria-current');
      });
      prev.disabled = n === 0;
      next.disabled = n === last;
    };
    const go = (i) => {
      explode.value = 0;
      r.setExplode(0);
      show(i, true);
      const want = SIDE[i] || FROM;
      if (want !== aim) turn.to((aim = want));     // only when the side changes: a model someone turned stays as it is
    };

    rail.addEventListener('click', (e) => { const b = e.target.closest('[data-stage]'); if (b) go(+b.dataset.stage); });
    prev.addEventListener('click', () => go(n - 1));
    next.addEventListener('click', () => go(n + 1));
    // Taking a model apart starts from the whole model.
    explode.addEventListener('input', () => {
      if (n !== last) show(last, false);
      r.setExplode(explode.value / 100);
      fit.measure();
    });
    show(0, false);

    stage.frame((dt) => {
      if (tween < 1) {
        tween = Math.min(1, tween + dt / 0.9);
        r.setBuildStage(n, tween);
      }
      turn.step(dt);
      fit.step(dt);
      r.update(dt);
    });
    return stage;
  }

  /* ---------- Quiz ---------- */
  const QUIZ = [
    { q: 'По какому признаку сортирует наш робот?', a: ['По размеру', 'По цвету', 'По весу'], ok: 1,
      why: 'У робота датчик цвета. Кубики одинаковые по размеру и форме и отличаются только цветом.' },
    { q: 'Что делает блок «A перейти самым коротким путём в положение 90»?', a: ['Поворачивает мотор к углу 90, где бы он ни стоял', 'Поворачивает мотор ещё на 90 градусов', 'Крутит мотор 90 секунд'], ok: 0,
      why: 'Положение — это угол от нулевой метки. Блок ведёт мотор к этому углу. А повернуть «на 90 градусов» умеет другой блок: «запустить на … градусов».' },
    { q: 'Мотор E стоит в положении 0. Как он пойдёт в положение 290 «самым коротким путём»?', a: ['На 290 градусов по кругу', 'Останется на месте', 'На 70 градусов в другую сторону, через ноль'], ok: 2,
      why: 'Положения идут по кругу от 0 до 359. От 290 до нуля всего 70 градусов: 360 − 290 = 70. Этот путь короче.' },
    { q: 'Датчик ответил «синий». Сколько из пяти блоков «если» сработает?', a: ['Все пять', 'Один', 'Ни одного'], ok: 1,
      why: 'Вопросов пять, а ответ «да» получает только один: «C цвет синий?». Его блок и поворачивает верх в положение 290.' },
    { q: 'Зачем перед сбросом кубика стоит «ждать 0.5 секунд»?', a: ['Чтобы модель перестала качаться после поворота', 'Чтобы датчик успел остыть', 'Чтобы мотор A набрал скорость'], ok: 0,
      why: 'Тяжёлый верх после поворота ещё качается. За полсекунды он успокаивается, и кубик падает точно в отсек.' },
  ];
  const VERDICT = ['Вернись к уроку и попробуй ещё раз.', 'Вернись к уроку и попробуй ещё раз.', 'Неплохо. Вернись к разделам, где были ошибки, и попробуй ещё раз.', 'Хорошо. Осталось чуть-чуть.', 'Отлично, почти всё верно.', 'Отлично, всё верно.'];

  function initQuiz(root) {
    const box = $('#les-quiz-box', root), pins = $('#les-quiz-pins', root), lastLine = $('#les-quiz-last', root);
    let i = 0, marks = [];
    const paintPins = () => {
      pins.innerHTML = QUIZ.map((q, k) => `<i class="${k in marks ? (marks[k] ? 'is-right' : 'is-wrong') : k === i ? 'is-now' : ''}"></i>`).join('');
      pins.setAttribute('aria-label', `Верных ответов: ${marks.filter(Boolean).length} из ${QUIZ.length}`);
    };
    const paintLast = () => {
      const past = RA.store.get('lessonQuiz', null);
      lastLine.textContent = past && past.total === QUIZ.length && Number.isInteger(past.score) && VERDICT[past.score] ? `Прошлый результат: ${past.score} из ${past.total}` : '';
    };
    const ask = () => {
      const q = QUIZ[i];
      box.innerHTML = `<div class="les-quiz__ask"><p class="les-quiz__q">${q.q}</p><p class="les-quiz__why" aria-live="polite"></p><div class="les-quiz__foot"></div></div>
        <div class="les-opts">${q.a.map((a, k) => `<button type="button" class="les-opt" data-a="${k}">${a}</button>`).join('')}</div>`;
      paintLast();
      paintPins();
    };
    const answer = (k) => {
      const q = QUIZ[i], right = k === q.ok;
      marks[i] = right;
      $$('.les-opt', box).forEach((b, n) => {
        b.disabled = true;
        if (n === q.ok) b.classList.add('is-right');
        else if (n === k) b.classList.add('is-wrong');
      });
      $('.les-quiz__why', box).innerHTML = `<b>${right ? 'Верно.' : 'Не совсем.'}</b> ${q.why}`;
      $('.les-quiz__foot', box).innerHTML = `<button type="button" class="btn" data-next>${i < QUIZ.length - 1 ? 'Следующий вопрос' : 'Узнать результат'}</button>`;
      $('[data-next]', box).focus({ preventScroll: true });
      paintPins();
    };
    const finish = () => {
      const score = marks.filter(Boolean).length;
      RA.store.set('lessonQuiz', { score, total: QUIZ.length });
      RA.progress.mark('lesson');
      lastLine.textContent = '';
      box.innerHTML = `<div class="les-quiz__end"><p class="les-quiz__score">${score} из ${QUIZ.length}</p><p class="les-quiz__q">${VERDICT[score]}</p>
        <div class="les-quiz__foot"><a class="btn" href="#examples">Дальше: в жизни</a><button type="button" class="btn" data-again>Пройти ещё раз</button></div></div>`;
      paintPins();
    };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.a) answer(+b.dataset.a);
      else if ('next' in b.dataset) { i += 1; if (i < QUIZ.length) ask(); else finish(); }
      else if ('again' in b.dataset) { i = 0; marks = []; ask(); }
    });
    ask();
  }

  /* ---------- View ---------- */
  let active = false;
  const syncs = [];

  // Builds its part on first sight of el, then runs it only while el is both on screen and in the current view.
  function watch(el, make) {
    let stage = null, seen = false;
    const sync = () => {
      if (seen && active && !stage) stage = make();
      if (!stage) return;
      if (seen && active) stage.start();
      else stage.stop();
    };
    // The top bar covers the first 64px, and a box that merely touches the edge still counts: hence 65.
    new IntersectionObserver((list) => { seen = list[list.length - 1].isIntersecting; sync(); }, { rootMargin: '-65px 0px 0px' }).observe(el);
    syncs.push(sync);
  }

  RA.view('lesson', {
    init(root) {
      $('#les-code-prog', root).innerHTML = PROGRAM;
      initSort(root);
      initPos(root);
      initBins(root);
      initIf(root);
      initQuiz(root);
      const sel = initBot(root);
      watch($('#les-bot-stage', root), () => makeBot(root, sel));
      watch($('#les-build-stage', root), () => makeBuild(root));
      root.addEventListener('click', (e) => {
        const b = e.target.closest('[data-to]');
        if (b) $('#' + b.dataset.to).scrollIntoView({ behavior: live ? 'smooth' : 'auto' });
      });
    },
    enter() { active = true; syncs.forEach((s) => s()); },
    leave() { active = false; syncs.forEach((s) => s()); },
  });
})();
