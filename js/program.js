// The program view: blocks on the left, the sorter on the right, the six tasks on top.
(function () {
  const RA = window.RA;
  const { $, $$ } = RA;
  const { BINS, ORDER, FEEDER } = RA.createRobot;
  const bin = (c) => BINS.find((b) => b.code === c);
  const code = (id) => BINS.find((b) => b.id === id).code;
  const YELLOW = code('yellow'), GREEN = code('green'), RED = code('red');

  /* ---------- Numbers the checks use ---------- */
  // Task 5, measured in this page with the ten bricks in the model's order: the program from the instruction (15 %, pause 0.5) needs 28.9 s.
  // Faster motors alone: 23.1 s at best. The pause cut to 0.1 alone: 24.9 s. Both: 30 % 19.6 s, A 60 % and E 30 % 19.3 s,
  // A 100 % and E 40 % 19.1 s. With every pause but the one at 355 taken out: 16.5 s. From 43 % the top throws bricks out.
  const LIMIT = 20;        // task 5: s until the last of the ten bricks lies in its chamber
  const quick = (time) => +time.toFixed(1) < LIMIT;         // judged by the number the pupil sees
  const SEEN = 2;          // task 1: 0.01 s steps a brick stands in front of the sensor that count as «датчик его увидел»
  const HOME = 3;          // ° either side of position 0 that count as «верх вернулся»
  const QUIET = 20;        // s without a landed brick before the check stops the run and says why
  const AFTER = 6;         // s a program may go on after the last brick before the check stops waiting for its end
  const tail = (t) => t === 1 || t === 5;                   // tasks 2 and 6 are judged by how the program ends: they get QUIET s for it
  const KEEP = 5;          // rows in the table of attempts
  const comma = (v, d = 1) => v.toFixed(d).replace('.', ',');
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const bricks = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'кубик' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 'кубика' : 'кубиков'}`;
  const shuffle = (list) => {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; }
    return a;
  };
  // A row that begins with all the bricks of one colour would let a program without that colour's branch pass by luck:
  // the top starts over the yellow chamber, and a program can park it over another one first. Such a row is shuffled again.
  const mixed = (list) => {
    let a;
    do a = shuffle(list); while (a.lastIndexOf(a[0]) < a.filter((c) => c === a[0]).length);
    return a;
  };

  // Task 6 deals 4 to 8 bricks, but never a number that a «повторить N раз» in the program fits: in one run such a loop looks
  // like one that follows the sensor. N passes sort N bricks, or N − 1 when the last pass finds the cradle empty and skips its drop.
  // So N below 8 gets more than N bricks, and N from 8 up (it can be an honest upper bound) fewer than N − 1.
  // shortcut: sees only a number typed into «повторить … раз»; a count kept in a variable, in nested loops or in copied blocks
  // can still fit by luck, and then only `asked` in finish() stands in its way. Judge task 6 on two runs if pupils pass it so.
  const deal = () => {
    const counts = bl.workspace.getAllBlocks().filter((b) => b.type === 'control_repeat').map((b) => { const t = b.getInputTargetBlock('TIMES'); return t ? Math.round(+t.getFieldValue('NUM')) : 0; });
    const all = [4, 5, 6, 7, 8], free = all.filter((n) => counts.every((c) => (c < 8 ? n > c : n < c - 1)));
    const from = free.length ? free : all;
    return from[Math.floor(Math.random() * from.length)];
  };
  // `bricks` fills the chute before every run, lowest brick first; `done` is said when the task is solved.
  const TASKS = [
    { title: 'Подаватель', bricks: () => [YELLOW, YELLOW, YELLOW],
      goal: 'Научи подаватель работать. Лоток должен взять кубик из жёлоба (положение 355), поднять его к датчику цвета (45) и сбросить (90). Сбрось так все три кубика.',
      hint: 'Блок «A перейти самым коротким путём в положение …» есть в «Моторах». После положения 45 поставь такой же блок с положением 90 и «ждать 0.1». Потом оберни все шаги в «повторить 3 раза» из «Управления».',
      ready: 'Нажми запуск и смотри на лоток. Сейчас он поднимает кубик к датчику и на этом останавливается.',
      done: 'Подаватель работает: взял кубик, показал датчику и сбросил. У мотора A три положения: 355, 45 и 90.' },
    { title: 'Нужный отсек', bricks: () => [GREEN, GREEN, GREEN],
      goal: 'В жёлобе три зелёных кубика, а падают они в жёлтый отсек. Поверни верх мотором E к зелёному отсеку, сбрось туда все кубики и верни верх в положение 0.',
      hint: 'Положения мотора E написаны на плане в углу: зелёный отсек — 45. Поставь «E перейти самым коротким путём в положение 45» перед циклом, а после цикла такой же блок с положением 0.',
      ready: 'Нажми запуск и смотри, куда падают кубики.',
      done: 'Все три кубика в зелёном отсеке, и верх вернулся в положение 0.' },
    { title: 'Только красные', bricks: () => mixed([RED, RED, RED, YELLOW, YELLOW, YELLOW]),
      goal: 'В жёлобе вперемешку красные и жёлтые кубики. Красные должны упасть в красный отсек (положение 80), жёлтые в жёлтый (положение 0). Какой кубик в лотке, скажет датчик цвета.',
      hint: 'Условие «C цвет красный?» уже стоит в блоке «если … иначе». В «если» положи «E перейти самым коротким путём в положение 80», в «иначе» такой же блок с положением 0.',
      ready: 'Нажми запуск. Кубики каждый раз лежат в новом порядке.',
      done: 'Выборка работает: красные кубики в красном отсеке, жёлтые в жёлтом. Датчик узнаёт цвет, а условие выбирает положение.' },
    { title: 'Пять цветов', bricks: () => mixed(ORDER),
      goal: 'Теперь в жёлобе все десять кубиков пяти цветов. Каждый должен упасть в отсек своего цвета. Условия для красного и зелёного готовы, добавь ещё три.',
      hint: 'Каждому цвету нужен свой блок «если … то» с условием «C цвет …?» и блоком мотора E внутри. Положения: жёлтый — 0, синий — 290, фиолетовый — 320. Готовый «если» можно скопировать: нажми на него правой кнопкой мыши или подержи палец и выбери «Дублировать». Вместе с ним копируются блоки, которые стоят ниже: лишние перетащи обратно к списку блоков слева. Все пять «если» стоят подряд, перед «ждать 0.5».',
      ready: 'Нажми запуск. Положения отсеков написаны на плане в углу.',
      done: 'Все десять кубиков лежат по цветам. Это и есть полная программа сортировщика.' },
    { title: 'Быстрее!', bricks: () => ORDER.slice(),            // the same row every run, so the attempts can be compared
      goal: `Сортировщик работает медленно. Разложи все десять кубиков быстрее чем за ${LIMIT} секунд: меняй скорости моторов и паузы.`,
      hint: 'Скорость можно задать каждому мотору отдельно: «A задать скорость …» и «E задать скорость …». Лоток лёгкий, ему можно больше. Верх тяжёлый: если он повернётся слишком быстро, кубик вылетит из лотка. Пауза 0.5 длиннее, чем нужно. А паузу после положения 355 оставь: кубику нужно время, чтобы съехать на лоток.',
      ready: 'Нажми запуск. Кубики здесь всегда лежат в одном порядке, и попытки можно сравнивать: каждая попадёт в таблицу.' },
    { title: 'Пока есть кубики', bricks: () => shuffle(ORDER).slice(0, deal()),
      goal: 'Сколько кубиков в жёлобе, заранее неизвестно: при каждом запуске их число может быть другим. Сделай так, чтобы сортировщик разложил все кубики и остановился сам, когда они кончатся.',
      hint: 'Когда лоток поднялся пустым, датчик отвечает «нет цвета». Вместо «повторить 10 раз» возьми «повторять пока не» с условием «C цвет нет цвета?». Первый кубик нужно взять и показать датчику ещё до цикла, а следующий — в конце каждого повтора.',
      ready: 'Нажми запуск. В жёлобе окажется от 4 до 8 кубиков.',
      done: 'Все кубики разложены, и сортировщик остановился сам: цикл работал, пока датчик видел кубик.' },
  ];
  const program = (i, kind) => ((RA.PROGRAMS || [])[i] || {})[kind] || '<xml></xml>';
  const key = (i) => 'program.xml.' + i;

  let root, sim, bl, vm, split;
  let task = 0, watch = {};
  let tries = {};                                          // task 5: the attempts, newest first

  const show = (sel, v) => {
    const el = $(sel), text = String(v).replace('-', '−');
    if (el.textContent !== text) el.textContent = text;
  };
  const say = (text, kind) => {
    const s = $('#task-status');
    s.textContent = text;
    s.dataset.kind = kind || '';
  };
  const warn = (text) => { say(text, 'warn'); RA.toast(text, 'warn'); };

  const paintTabs = () => {
    const done = RA.store.get('program.tasks', {});
    $$('.tasks__tab').forEach((b, i) => {
      b.setAttribute('aria-pressed', i === task);
      b.classList.toggle('is-done', !!done[i]);
    });
  };
  const solved = (i, text) => {
    say(text, 'ok');
    RA.toast(text, 'ok');
    const done = RA.store.get('program.tasks', {});
    if (done[i]) return;
    done[i] = true;
    RA.store.set('program.tasks', done);
    paintTabs();
    if (TASKS.every((t, n) => done[n])) RA.progress.mark('program');
  };

  /* ---------- The check: every task watches one run from its start ---------- */
  const load = () => sim.load(TASKS[task].bricks());
  const newRound = () => {
    watch = { ran: false };
    say(TASKS[task].ready);
  };
  const end = (text) => { watch.done = true; vm.stop(); warn(text); };
  const record = (row) => {
    tries[task] = [row, ...(tries[task] || [])].slice(0, KEEP);
    RA.store.set('program.tries', tries);
    paintTable();
  };
  const paintTable = () => {
    const t = $('#task-table'), list = tries[task] || [];
    t.hidden = task !== 4;
    if (t.hidden) return;
    t.innerHTML = '<tr><th scope="col">Скорость A</th><th scope="col">Скорость E</th><th scope="col">Время</th></tr>'
      + (list.length ? list.map((x) => `<tr><td>${x.a} %</td><td>${x.e} %</td>` + (x.time === undefined ? `<td data-mark="slip">${x.lost}</td>`
        : `<td data-mark="${quick(x.time) ? 'ok' : 'slip'}">${comma(x.time)} с</td>`) + '</tr>').join('') : '<tr><td colspan="3">Попыток пока нет</td></tr>');
  };
  // Why a brick lies where it should not.
  const slip = (b) => (b.far ? 'Кубик вылетел из лотка: верх поворачивался слишком быстро. Убавь скорость мотора E.'
    : `${cap(bin(b.c).name)} кубик упал ${b.bin < 0 ? 'мимо отсеков' : `в ${BINS[b.bin].name} отсек`}: верх был в положении ${b.pos}. ${cap(bin(b.c).name)} отсек — положение ${bin(b.c).position}.`);
  // Every brick lies in its own chamber. `ended`: the program came to its end by itself.
  const finish = (r, ended) => {
    watch.done = true;
    // Every stack came to its end and no motor was left turning: a «когда …» hat that still waits for its event keeps the
    // program alive, as on the hub, but the sorter has stopped by itself.
    const over = ended || !vm.busy;
    if (!ended) vm.stop();
    const at = sim.hw.motors.E.position, time = r.landed[r.landed.length - 1].time;
    if (task === 1 && Math.min(at, 360 - at) > HOME) return warn('Кубики в зелёном отсеке. Осталось вернуть верх в положение 0: поставь блок для мотора E после цикла.');
    if (task === 4) {
      record({ a: r.top.A, e: r.top.E, time });
      if (quick(time)) return solved(4, `Десять кубиков за ${comma(time)} с, быстрее ${LIMIT} с! Лёгкий лоток может двигаться быстро, а тяжёлый верх — нет.`);
      return warn(`Десять кубиков за ${comma(time)} с, а нужно быстрее ${LIMIT} с. Прибавь моторам скорость и убери лишние паузы.`);
    }
    if (task === 5 && !over) return warn('Все кубики разложены, но программа всё ещё работает. Она должна закончиться сама, когда датчик увидит «нет цвета».');
    // Task 6: the program never read the sensor while it looked at the empty cradle, so it cannot know that the bricks are over: it counted.
    // shortcut: a read from any stack counts as the question, upgrade if pupils pass a counted loop with a second stack that reads the sensor.
    if (task === 5 && !r.asked) return warn('Все кубики разложены, но программа не спросила датчик, остались ли ещё: она повторила шаги ровно столько раз, сколько кубиков оказалось в жёлобе. При другом числе кубиков так не выйдет. Пусть цикл работает, пока датчик не увидит «нет цвета».');
    solved(task, TASKS[task].done);
  };
  const check = (r) => {
    const n = r.landed.length;
    // A brick in the wrong place ends the run at once.
    if (n > (watch.n || 0)) {
      watch.n = n;
      watch.at = r.time;
      const bad = r.landed.find((b) => b.bin < 0 || BINS[b.bin].code !== b.c);
      if (bad) {
        if (task === 4) record({ a: r.top.A, e: r.top.E, lost: bad.far ? 'кубик вылетел' : 'не тот отсек' });
        return end(slip(bad));
      }
      if (task === 0 && r.landed.some((b) => b.seen < SEEN)) return end('Кубик упал, а датчик его не увидел. Перед сбросом подними лоток в положение 45.');
    }
    // The cradle tipped over empty. With a brick still in the air the verdict waits for its landing: it may have been thrown out.
    if (r.empty && r.left + n === r.total) {
      if (r.left) {
        if (task === 4) record({ a: r.top.A, e: r.top.E, lost: 'лоток пустой' });
        return end('Лоток поднялся пустым: кубик не успел на него съехать. Опусти лоток в положение 355 и подожди там 0.1 секунды.');
      }
      if (task === 5) return end('Лоток качнулся впустую: кубики кончились, а программа продолжает работать. Она должна заметить, что датчик видит «нет цвета».');
    }
    // Task 6: the program saw the empty cradle at the sensor and went on.
    if (task === 5 && r.blank > 1) return end('Лоток второй раз поднялся к датчику пустым: кубики кончились, а программа продолжает работать. Она должна закончиться, как только датчик увидит «нет цвета».');
    const all = n === r.total;
    if (vm.running || !sim.still) {
      if (all && r.time - watch.at > (tail(task) ? QUIET : AFTER)) finish(r, false);
      // Only a «когда …» hat still waits: every stack has ended, so the program is over and the lines below say what is missing.
      else if (!all && r.time - (watch.at || 0) > QUIET && !vm.busy) vm.stop();
      else if (!all && r.time - (watch.at || 0) > QUIET) end(`Уже ${QUIET} секунд не упал ни один кубик. Проверь скорость моторов и положения мотора A: 355 — взять кубик, 45 — показать датчику, 90 — сбросить.`);
      return;
    }
    if (all) return finish(r, true);
    watch.done = true;
    if (!r.top.A) {
      // Motor A got no command. Task 6's usual slip: the program asks about «нет цвета» while the cradle is still down.
      const hat = bl.workspace.getTopBlocks().find((b) => b.type === 'flipperevents_whenProgramStarts');
      const own = hat ? Blockly.Xml.domToText(Blockly.Xml.blockToDom(hat)) : '';
      // Not when something else explains the still cradle: speed 0, or the blocks moved motor E in its place.
      const loop = own.includes('type="control_repeat_until"');
      const early = task === 5 && !r.top.E && sim.hw.motors.A.defaultSpeed && (loop || own.includes('sensing_color-selector">-1<'));
      return warn(!early ? 'Программа закончилась, а лоток не двигался. Проверь: блоки прицеплены к блоку «когда запускается подпрограмма», в блоках мотора выбран порт A, скорость больше 0.'
        : 'Программа закончилась сразу, лоток не двигался. В начале лоток опущен, и датчик видит «нет цвета», ' + (loop
          ? 'поэтому цикл «повторять пока не» не сделал ни одного повтора. Первый кубик возьми и покажи датчику ещё до цикла.'
          : 'поэтому программа сразу остановилась. Сначала возьми кубик и покажи его датчику, а потом спрашивай датчик про «нет цвета».'));
    }
    if (task === 0 && !n) return warn('Кубик не упал: после положения 45 лоток должен дойти до положения 90.');
    if (task === 5) {
      // The cradle stands at the sensor with nothing in it though bricks are left: the next one did not slide onto it.
      if (Math.abs(sim.hw.motors.A.position - FEEDER.show) <= sim.SHOW && sim.sensor.color < 0) return warn(`Программа закончилась, а в жёлобе ещё ${bricks(r.left)}. Лоток поднялся к датчику пустым: кубик не успел на него съехать. Опусти лоток в положение 355 и подожди там 0.1 секунды.`);
      // «повторить … раз» ran out and «нет цвета» did not mislead the program: the sensor never said it while a brick was left,
      // or no block asks about it at all (a «когда цвет» hat reads the sensor at every step). The program counts the bricks.
      const xml = bl.save(), asks = xml.includes('_color-selector">-1<'), counts = xml.includes('type="control_repeat"') && (!r.early || !asks);
      return warn(`Программа закончилась, а в жёлобе ещё ${bricks(r.left)}. ` + (counts
        ? 'Сколько кубиков будет в жёлобе, заранее неизвестно, поэтому число повторов задать нельзя. Пусть цикл работает, пока датчик не увидит «нет цвета».'
        : !asks ? 'В ней нет условия «C цвет нет цвета?». Пусть цикл работает, пока датчик не увидит «нет цвета».'
        : 'Она должна работать, пока датчик видит кубик: когда программа спрашивает датчик, следующий кубик уже должен быть поднят к нему.'));
    }
    warn(`Программа закончилась, а в жёлобе ещё ${bricks(r.left)}. Шаги подавателя должны повторяться для каждого кубика.`);
  };

  /* ---------- Every frame: the readouts and the check ---------- */
  let lastCss = null;
  const tick = () => {
    ['A', 'E'].forEach((p) => {
      const m = sim.hw.motors[p];
      show(`#read-${p}-angle`, m.position);
      show(`#read-${p}-speed`, m.speedPct);
    });
    const s = sim.sensor, r = sim.run;
    show('#lens-color', s.name);
    if (s.css !== lastCss) { lastCss = s.css; $('#lens-swatch').style.background = s.css; }
    // Once every brick is down the panel names the same time as the verdict: the last landing.
    show('#run-time', comma(r.total && r.landed.length === r.total ? r.landed[r.total - 1].time : r.time));
    show('#run-left', r.left);
    show('#run-right', r.right);
    show('#run-wrong', r.wrong);
    if (watch.ran && !watch.done) check(r);
  };

  /* ---------- Running ---------- */
  // Every run starts from a freshly filled chute with both motors at 0.
  const play = () => {
    sim.hw.sound.unlock();
    vm.stop();
    load();
    sim.beginRun();
    say('Программа работает.');     // not the last run's verdict, and not «Нажми запуск» over a program that already runs
    vm.start();
  };
  // Stopped by hand, the program did not come to its own end, so the check gives no verdict. One exception: every brick
  // already lies in its chamber and the task does not ask how the program ends; then the check goes on and praises the run.
  const cut = () => {
    const r = sim.run;
    if (vm.running && !watch.done && (tail(task) || r.landed.length < r.total)) { watch.done = true; say('Программа остановлена. Нажми запуск, чтобы начать сначала.'); }
    vm.stop();
  };
  const startStop = () => { if (vm.running) cut(); else play(); };
  const onRun = (running) => {
    root.classList.toggle('is-running', running);
    if (running) watch = { ran: true };
    else sim.endRun();
  };

  const leds = [];
  const onHw = (e) => {
    vm.dispatch(e);
    if (e.type === 'center') startStop();
    if (e.type === 'display') e.px.forEach((v, i) => { leds[i].style.opacity = v / 100; });
    if (e.type === 'light') $('#hub-center').style.setProperty('--light', e.css);
    if (e.type === 'button') $('#hub-' + e.side).classList.toggle('is-pressed', e.state === 'pressed');
  };

  /* ---------- Tasks: each has its own program ---------- */
  const loadProgram = (i) => {
    const starter = program(i, 'starter'), kept = RA.store.get(key(i), null);
    // Green was colour 5 in the first published version and is 6 now: a program kept from then would wait for a colour no brick has.
    // Its starter note was 680 wide there and stood out of the block area: it gets today's width.
    try { bl.load(typeof kept === 'string' && kept ? kept.replace(/_color-selector">5</g, '_color-selector">6<').replace(' h="96" w="680" x="48" y="10"', ' h="96" w="460" x="48" y="10"') : starter); } catch (e) { bl.load(starter); }
  };
  const select = (i, first) => {
    if (!first) RA.store.set(key(task), bl.save());
    vm.stop();
    task = i;
    RA.store.set('program.task', i);
    const t = TASKS[i];
    $('#task-goal').textContent = t.goal;
    $('#task-hint').textContent = t.hint;
    $('#task-hint').hidden = true;
    $('#task-hint-btn').setAttribute('aria-expanded', 'false');
    paintTabs();
    paintTable();
    load();
    loadProgram(i);
    newRound();
  };

  const setSplit = (pct) => {
    // The left panel keeps room beside the palette for the tools and the run buttons.
    const w = root.clientWidth, min = ((bl.workspace.getMetrics().absoluteLeft + 345) / w) * 100, max = 100 - (320 / w) * 100;
    pct = Math.min(max, Math.max(min, pct));
    root.style.setProperty('--split', pct + '%');
    // A window narrowed after loading keeps its wide palette, and both limits cannot hold: the tools then move above the run buttons.
    root.classList.toggle('is-tight', min > max);
    return pct;
  };
  const fitSplit = () => setSplit(RA.store.get('program.split', 0) || 58);      // 58 is the stylesheet's own value

  const build = () => {
    const tabs = $('#task-tabs');
    TASKS.forEach((t, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tasks__tab';
      b.innerHTML = '<span class="tasks__pin" aria-hidden="true"></span><span class="tasks__name"></span>';
      b.lastChild.textContent = t.title;
      b.onclick = () => { if (i !== task) select(i); };
      tabs.append(b);
    });
    const box = $('#hub-leds');
    for (let i = 0; i < 25; i++) leds.push(box.appendChild(document.createElement('i')));
  };

  const wire = () => {
    $('#task-hint-btn').onclick = (e) => {
      const hint = $('#task-hint');
      hint.hidden = !hint.hidden;
      e.currentTarget.setAttribute('aria-expanded', !hint.hidden);
    };
    $('#task-solution').onclick = () => {
      Blockly.confirm('Заменить твою программу готовым решением? Твои блоки пропадут.', (ok) => {
        if (!ok) return;
        cut();
        bl.load(program(task, 'solution'));
        say('Решение загружено. Нажми запуск и проверь.');
      });
    };
    $('#task-restart').onclick = () => {
      Blockly.confirm('Начать заново? Вернутся стартовые программы всех заданий. Отметки, таблица и результат теста сотрутся.', (ok) => {
        if (!ok) return;
        RA.store.remove(['done', 'program.tasks', 'program.task', 'program.tries', 'lessonQuiz', 'examples.seen', ...TASKS.map((t, i) => key(i))]);
        location.reload();
      });
    };

    $('#prog-play').onclick = play;
    $('#prog-stop').onclick = cut;
    $('#hub-center').onclick = startStop;
    $('#prog-home').onclick = () => { vm.stop(); load(); newRound(); };

    $('#prog-tools').onclick = (e) => {
      const b = e.target.closest('[data-tool]'), ws = bl.workspace;
      if (!b) return;
      ({ fit: () => { ws.zoomToFit(); ws.setScale(ws.scale * 0.75); ws.scrollCenter(); }, out: () => ws.zoomCenter(-1), in: () => ws.zoomCenter(1), undo: () => ws.undo(false), redo: () => ws.undo(true) })[b.dataset.tool]();
    };
    ['left', 'right'].forEach((side) => {
      const b = $('#hub-' + side);
      b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); sim.press(side, true); });
      // blur: a key held down while the focus moves away gets no keyup here, and the button would stay pressed for the program
      ['pointerup', 'pointercancel', 'blur'].forEach((n) => b.addEventListener(n, () => sim.press(side, false)));
      b.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) sim.press(side, true); });
      b.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') sim.press(side, false); });
    });

    split = $('#prog-split');
    split.addEventListener('pointerdown', (e) => {
      split.setPointerCapture(e.pointerId);
      split.classList.add('is-moving');
    });
    split.addEventListener('pointermove', (e) => {
      if (!split.classList.contains('is-moving')) return;
      const r = root.getBoundingClientRect();
      RA.store.set('program.split', setSplit(((e.clientX - r.left) / r.width) * 100));
    });
    ['pointerup', 'pointercancel'].forEach((n) => split.addEventListener(n, () => split.classList.remove('is-moving')));
    split.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const now = parseFloat(root.style.getPropertyValue('--split')) || 58;
      RA.store.set('program.split', setSplit(now + (e.key === 'ArrowLeft' ? -2 : 2)));
    });
  };

  RA.view('program', {
    init(el) {
      root = $('#prog', el);
      sim = RA.createSim($('#prog-stage'));
      build();
      tries = RA.store.get('program.tries', {});
      // Only rows this page wrote itself: the table is filled as HTML, so anything else could break it or run as markup.
      const own = (x) => x && Number.isFinite(x.a) && Number.isFinite(x.e) && (x.time === undefined ? /^[а-яё ]+$/.test(x.lost) : Number.isFinite(x.time));
      Object.keys(tries).forEach((k) => { tries[k] = [].concat(tries[k]).filter(own); });
      const saved = RA.store.get('program.split', 0);
      if (saved) root.style.setProperty('--split', saved + '%');
      const host = $('#prog-blockly');
      bl = RA.createBlocks(host, { onChange: () => RA.store.set(key(task), bl.save()) });
      root.style.setProperty('--palette', bl.workspace.getMetrics().absoluteLeft + 'px');
      new ResizeObserver(() => { if (RA.current === 'program') Blockly.svgResize(bl.workspace); }).observe(host);
      vm = RA.createVM(bl.workspace, sim.hw, { onState: onRun });
      sim.hw.onEvent(onHw);
      sim.onTick = tick;
      wire();
      // Blockly's own resize handler ran first and sized the workspace to the panel as it was before the split was fitted.
      addEventListener('resize', () => { if (RA.current === 'program') { fitSplit(); Blockly.svgResize(bl.workspace); } });
      const at = RA.store.get('program.task', 0);
      select(Number.isInteger(at) && at >= 0 ? Math.min(at, TASKS.length - 1) : 0, true);
      // QA and the console reach the live objects here.
      RA.program = { sim, bl, vm, select, play, TASKS, LIMIT, get task() { return task; }, get watch() { return watch; }, get tries() { return tries; } };
    },
    enter() {
      fitSplit();
      Blockly.svgResize(bl.workspace);
      sim.start();
    },
    leave() {
      cut();
      sim.stop();
      Blockly.hideChaff();
      Blockly.DropDownDiv.hideWithoutAnimation();
      // Delete on another view must not eat the block that was last selected here.
      if (Blockly.selected) Blockly.selected.unselect();
    },
  });
})();
