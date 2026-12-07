// The task programs of the program view: RA.PROGRAMS[n] = {starter, solution}, Blockly XML, in the order of the six tasks.
(function () {
  // Colour codes and motor E's positions for their chambers, in the order of the model's own program.
  const FIVE = [[9, 80], [6, 45], [7, 0], [3, 290], [1, 320]];
  const SLOW = 15;                                   // %: the speed the model's program gives both motors
  // Task 5's solution, 19.3 s in the simulator against the limit of 20 (js/program.js has the other numbers): the light cradle
  // runs fast, the heavy top stays well under the 43 % that throw bricks out, and the pause before the drop shrinks to 0.1 s.
  const FAST = { a: 60, e: 30, pause: 0.1 };

  const NOTES = [
    'Сейчас лоток берёт кубик и поднимает его к датчику цвета. Добавь блоки, чтобы он сбросил кубик, и повтори всё для трёх кубиков.',
    'Подаватель работает, но зелёные кубики падают в жёлтый отсек. Поверни верх мотором E к зелёному отсеку, а в конце верни его в положение 0.',
    'Цикл и условие уже на месте. Положи в «если» и в «иначе» по блоку для мотора E, чтобы красные кубики падали в красный отсек, а жёлтые в жёлтый.',
    'Красные и зелёные кубики программа уже раскладывает. Добавь условия для жёлтых, синих и фиолетовых.',
    'Это программа из инструкции к модели. Она работает медленно: меняй скорости моторов и паузы, чтобы сортировщик успел быстрее.',
    'Программа повторяет шаги 10 раз, а кубиков в жёлобе меньше. Сделай так, чтобы она закончилась сама, когда кубики кончатся.',
  ];

  const block = (type, inside = '') => `<block type="${type}">${inside}</block>`;
  // An input with its shadow; `over` is a reporter lying on top of the shadow.
  const shadow = (name, type, field, v, over = '') => `<value name="${name}"><shadow type="${type}"><field name="${field}">${v}</field></shadow>${over}</value>`;
  const num = (name, v, over) => shadow(name, 'math_number', 'NUM', v, over);
  // A round menu of js/blocks.js: its type and its field are named after the block's category and the menu.
  const menu = (name, key, v, over) => shadow(name, `flipper${key}-selector`, `field_flipper${key}-selector`, v, over);
  // Each piece is one block; chain() nests every next one into the <next> of the one before.
  const chain = (...xs) => xs.reduceRight((next, x) => (next ? x.replace(/<\/block>$/, `<next>${next}</next></block>`) : x), '');
  const mouth = (name, xs) => (xs.length ? `<statement name="${name}">${chain(...xs)}</statement>` : '');
  const cond = (c) => `<value name="CONDITION">${c}</value>`;
  const at = (x, y, xml) => xml.replace('<block', `<block x="${x}" y="${y}"`);
  const xml = (...tops) => `<xml>${tops.join('')}</xml>`;

  // A stack under the start hat. A starter carries its task as a pinned note above the hat, narrow enough for the 345 px
  // that js/program.js (setSplit) keeps beside the palette: at the workspace's scale of 0.675 the note ends at 344 px.
  // The hat then sits where blocks.js's clean-up puts it.
  const stack = (text, ...blocks) => at(48, text ? 128 : 48, chain(block('flipperevents_whenProgramStarts',
    text && `<comment pinned="true" w="460" h="96" x="48" y="10" minimized="false">${text}</comment>`), ...blocks));
  // Motor blocks: `ports` is A, E or AE.
  const ports = (p) => menu('PORT', 'motor_multiple-port', p);
  const speed = (p, v) => block('flippermotor_motorSetSpeed', ports(p) + num('SPEED', v));
  const goTo = (p, pos) => block('flippermotor_motorGoDirectionToPosition', ports(p) + '<field name="DIRECTION">shortest</field>' + num('POSITION', pos));
  const wait = (sec) => block('control_wait', shadow('DURATION', 'math_positive_number', 'NUM', sec));
  const repeat = (n, xs) => block('control_repeat', shadow('TIMES', 'math_whole_number', 'NUM', n) + mouth('SUBSTACK', xs));
  // «C цвет … ?»; -1 is «нет цвета».
  const sees = (code) => block('flippersensors_isColor', menu('PORT', 'sensing_port', 'C') + menu('VALUE', 'sensing_color', code));
  const when = ([code, pos]) => block('control_if', cond(sees(code)) + mouth('SUBSTACK', [goTo('E', pos)]));

  // The feeder's three positions: 355 takes a brick from the chute, 45 holds it up to the sensor, 90 tips it out.
  const take = [goTo('A', 355), wait(0.1), goTo('A', 45), wait(0.1)];
  const tip = [goTo('A', 90), wait(0.1)];
  const feed = [goTo('A', 355), wait(0.1), goTo('A', 45), wait(0.5), ...tip];
  // The model's own program: for each brick take, show, turn to the chamber of its colour, drop; then turn back.
  const sorter = (text, ifs = FIVE.map(when), set = [speed('AE', SLOW)], pause = 0.5) =>
    xml(stack(text, ...set, repeat(10, [...take, ...ifs, wait(pause), ...tip]), goTo('E', 0)));
  const choose = (yes, no) => block('control_if_else', cond(sees(9)) + mouth('SUBSTACK', yes) + mouth('SUBSTACK2', no));
  const reds = (text, yes, no) => xml(stack(text, speed('AE', SLOW), repeat(6, [...take, choose(yes, no), wait(0.5), ...tip]), goTo('E', 0)));

  window.RA.PROGRAMS = [
    { starter: xml(stack(NOTES[0], speed('A', SLOW), goTo('A', 355), wait(0.1), goTo('A', 45), wait(1))),
      solution: xml(stack('', speed('A', SLOW), repeat(3, feed))) },
    { starter: xml(stack(NOTES[1], speed('AE', SLOW), repeat(3, feed))),
      solution: xml(stack('', speed('AE', SLOW), goTo('E', 45), repeat(3, feed), goTo('E', 0))) },
    { starter: reds(NOTES[2], [], []), solution: reds('', [goTo('E', 80)], [goTo('E', 0)]) },
    { starter: sorter(NOTES[3], FIVE.slice(0, 2).map(when)), solution: sorter('') },
    { starter: sorter(NOTES[4]), solution: sorter('', undefined, [speed('A', FAST.a), speed('E', FAST.e)], FAST.pause) },
    // The first brick is taken before the loop, the next one at the end of every pass: the loop's test then sees whether one came.
    { starter: sorter(NOTES[5]),
      solution: xml(stack('', speed('AE', SLOW), ...take,
        block('control_repeat_until', cond(sees(-1)) + mouth('SUBSTACK', [...FIVE.map(when), wait(0.5), ...tip, ...take])), goTo('E', 0))) },
  ];
})();
