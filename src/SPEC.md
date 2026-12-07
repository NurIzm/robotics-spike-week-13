# «Сортировщик» — lesson platform, build spec (week 13)

This is the brief written before the build. Where it and the code disagree, the code is right.

The site is for a school robotics lesson for ages ~10-14 (6th grade) with a LEGO SPIKE Prime set. All on-screen text is Russian.
The teacher projects it in class and students use it on school PCs (weak integrated graphics, sometimes no WebGL at all). The
teacher's plan row says: урок «Сортировщик предметов по цвету.», цель «Создание модели автоматизированного сортировщика.
Программирование условий и алгоритмов выборки.», 1 час, неделя 13, вид деятельности «Сборка и разборка».

Last week's site («По линии», week 12, `../week 12`, live at https://nurizm.github.io/robotics-spike-week-12/) is the base: this
folder started as a copy of it. Same platform, same look, same four views: start, lesson, examples, program. Change the content,
not the platform. `../week 12/src/SPEC.md` describes the platform; this file wins where it differs.

What is new this week, and the hard part: the robot does not drive. It stands on the table, takes bricks one by one, looks at
each with the colour sensor and drops it into the chamber for its colour. So the simulator is a new one (§8), the model is a new
one (§3), and the tasks are about conditions: «если цвет … то» (§9).

## 0. Paths and process

- The site is the folder's root. View fragments: `src/views/{start,lesson,examples,program}.html`. Run `node src/build.js` after
  changing a fragment: it stitches them into `index.html`. Do not edit `index.html` by hand.
- `ref/` (git-ignored, never published) holds the teacher's material, as private references only: `ref/src/` the building
  instruction (PDF, 51 steps), its lesson text (docx) and its SPIKE project; `ref/cover.png` the finished model;
  `ref/sheets/t00…t12.png` every step as contact sheets (nine per sheet, labelled «img N») and `ref/steps/cNNN.jpg` each step
  large; `ref/docx.txt` the lesson text; `ref/project.json` the model's own program. They are someone else's work: use the
  facts, never copy their pictures or sentences into the site.
- Never commit, never push, never deploy, never start a server. The site works from `file://`.
- Headless QA: `QA` is a local folder with the harness, outside the repo (its path is in the build brief). One browser at a
  time: every script goes through its `run.sh`, which queues.

## 1. Facts (true, sourced; do not invent others — when unsure, leave it out)

- The model is a colour sorter for SPIKE Prime («Сортировщик цветов»), built from the instruction the teacher hands out (51
  steps). It is not one of the models inside the SPIKE app.
- Ports: **A** — medium motor, it moves the feeder («подаватель»); **E** — large motor, it turns the whole upper part;
  **C** — colour sensor. B, D, F are empty.
- How it is built (from the step pictures): on the table lies a base of three open frames that form five chambers («отсеки»):
  two azure 11×15 frames, each split in two by a yellow axle, and a magenta 7×11 frame between them. Black 15-hole beams
  run under the outer edges of the azure frames. Behind the magenta frame a wheel lies flat on the table (azure tyre): its
  rubber keeps the model from sliding when the top turns. Over the wheel stands a second magenta 7×11 frame on four legs. On it
  lies the large motor, its rotor axis vertical, with the hub lying flat on top (screen up). A long steep chute («жёлоб»: azure
  floor, black side walls from 15- and 9-hole beams) runs from high behind the hub down to the front; a yellow bent beam props
  it. Across the chute near its lower end sits a white roller («валик») that holds back the second brick. At the lower end is
  the feeder: a small cradle on the medium motor's axle. The colour sensor is mounted on that motor and looks at the brick in
  the cradle.
- The bricks: ten 2×4 bricks, two each of green, blue, yellow, red and magenta. The sensor names the magenta brick
  «фиолетовый». They lie in the chute in one column and slide down by their own weight.
- One cycle (from the instruction's lesson and its program):
  1. motor A goes to position **355**: the cradle lines up with the chute and the lowest brick slides into it;
  2. motor A goes to **45**: the cradle carries the brick under the colour sensor; the roller stops the next brick;
  3. the sensor names the colour, and motor E turns the upper part until the cradle is over that colour's chamber;
  4. motor A goes to **90**: the brick falls into the chamber; then the cycle repeats.
- Motor E's positions for the chambers (from the model's program): красный **80**, зелёный **45**, жёлтый **0**, синий
  **290**, фиолетовый **320**. Seen from the front of the model, the yellow chamber is straight ahead (the magenta frame),
  green and red are to the viewer's right, violet and blue to the left. 290 and 320 are the same directions as −70 and −40:
  «самым коротким путём» goes there the short way.
- The model's own program, block by block (SPIKE Word Blocks, Russian wording as in our palette):
  «когда запускается подпрограмма» · «A+E задать скорость 15 %» · «повторить 10 раз» { «A перейти самым коротким путём в
  положение 355» · «ждать 0.1 секунд» · «A перейти самым коротким путём в положение 45» · «ждать 0.1 секунд» · five times
  «если ‹C цвет … ?›, то E перейти самым коротким путём в положение …» in the order красный 80, зелёный 45, жёлтый 0,
  синий 290, фиолетовый 320 · «ждать 0.5 секунд» · «A перейти самым коротким путём в положение 90» · «ждать 0.1 секунд» } ·
  «E перейти самым коротким путём в положение 0».
- Why it is written so (the instruction's own reasons, in our words): the speed is low so the heavy top turns exactly and
  does not shake bricks out; the short pauses give the brick time to slide into the cradle and to fall out of it; the half
  second before the drop lets the model stop swaying.
- Before the build both motors must stand at 0: the two marks on the motor line up. Otherwise 355, 45 and 90 point to the
  wrong places.
- SPIKE conventions: a motor's position is an angle from 0 to 359; «перейти … в положение» turns to an angle, not by an
  angle; «самым коротким путём» chooses the shorter of the two ways round. The colour sensor's «цвет» mode answers with a
  colour name or «нет цвета»; codes: 1 фиолетовый, 3 синий, 4 голубой, 6 зелёный, 7 жёлтый, 9 красный, 10 белый, 0 чёрный,
  −1 нет цвета.
- Extra idea from the instruction: light the hub's centre button with the colour that was found.
- Earlier lessons (the teacher's plan): week 5 the colour sensor reacting to colours; week 6 conditions («если … то») with two
  sensors; weeks 9-11 («Манипуляторы и автономия»): «Роборука», «Захваты», «Кисть»; week 12 «По линии»: the colour sensor
  steered a driving robot. Today the sensor decides where each brick goes: the robot sorts by itself.
- Next lesson, do not pre-empt it: week 14, a maze with the gyro.

## 2. File ownership (edit only your own files)

| Owner | Files |
|---|---|
| lead (main thread) | `js/core.js`, `js/robot.js`, `js/hero.js`, `css/start.css`, `src/views/start.html`, `js/blocks.js`, `css/blocks.css`, `js/vm.js`, `js/programs.js`, `js/sim.js`, `js/program.js`, `css/program.css`, `src/views/program.html`, `tests/*`, `src/index.template.html`, `README.md`, this file |
| lesson | `js/lesson.js`, `css/lesson.css`, `src/views/lesson.html` |
| examples | `js/scenes.js`, `js/examples.js`, `css/examples.css`, `src/views/examples.html` |

Everyone builds on last week's file of the same name: keep what fits, change what this model needs, delete what it does not.
The storage prefix is `sortirovka.` (set in `js/core.js`).

## 3. The model (`js/robot.js`)

`RA.createRobot()` builds the sorter procedurally with week 12's kit (rounded boxes, Technic beams with real holes, open
frames, the hub with its LED matrix and buttons, the medium and the large motor, the colour sensor, ribbon cables, materials).
It is our own model: recognisable next to `ref/cover.png`, not a copy of it.

Units: 1 scene unit = 1 LEGO module = 8 mm. Axes of `r.group`: **+Z is the model's front** (where the cradle hangs at motor E
position 0), **+Y up**, **+X the viewer's right** when they face the front. The origin is on the table under the turning axis.
A positive motor E position turns the upper part towards +X (counterclockwise seen from above).

```js
const r = RA.createRobot();   // new instance every call; geometries and materials shared between instances
scene.add(r.group);
r.parts          // {base, turntable, drive, hub, chute, roller, feeder, sensor, cables, bricks}: THREE.Group each
r.PARTS          // [{id, name, role}] in that order, Russian
r.PORTS          // {feeder: 'A', turn: 'E', color: 'C'}
r.BINS           // [{id, name, code, css, angle}] the five chambers, left to right seen from the front:
                 //   blue 290, violet 320, yellow 0, green 45, red 80; code is the SPIKE colour code, angle in degrees −180..180
r.FEEDER         // {take: 355, show: 45, drop: 90}: motor A's three positions
r.DROP_R         // modules from the axis to where a brick falls
r.box            // THREE.Box3 of the model in r.group space
r.setTurn(deg)          // motor E's position: turns the upper part
r.setFeeder(deg)        // motor A's position: tilts the cradle
r.setBricks(list)       // where every brick is now; list of {c, at, …}, see below. Without a call: ten bricks in the chute
r.setLabels(on)         // paper cards of the five colours lying in the chambers
r.setSensorLight(on)    // the sensor's own light
r.setMatrix(arr|null), r.setCenterLight(css|null), r.hubButtons   // as week 12
r.highlight(id|null), r.setExplode(t), r.STAGES, r.setBuildStage(n, t), r.update(dt)   // as week 12
```

A brick in `setBricks`: `c` is its SPIKE colour code (1, 3, 6, 7, 9) and `at` is one of
`{at:'chute', s}` (s = how far up the chute it lies, in bricks: 0 is the lowest place, the next is 1; fractions slide),
`{at:'cradle'}` (rides in the cradle), `{at:'fall', angle, t, to}` (falling from the cradle at upper-part angle `angle`, t from
0 to 1, towards `to`), `{at:'bin', bin, n}` (the n-th brick in chamber `bin`, 0-based) and `{at:'out', angle, n, far}` (missed:
lies on the frames or, with `far`, on the table further out).

Stages (the instruction's order): 1 «Основание с отсеками» (шаги 1–6), 2 «Поворотная опора» (7–13), 3 «Большой мотор и
хаб» (14–19, порт E), 4 «Жёлоб» (20–34), 5 «Валик и опора жёлоба» (35–41), 6 «Подаватель и датчик цвета» (42–49, порты A и C),
7 «Кубики» (50–51).

## 4. Start view (`js/hero.js`, `css/start.css`, `src/views/start.html`)

As week 12, new model and words. The model dead centre on a slow turntable, starting from the cover's view. It works while it
turns: it takes a brick, shows it to the sensor, turns to the chamber and drops it, until the chute is empty, then starts
again. Display title «СОРТИРОВЩИК», kicker «Сортировка по цвету». Spec strip: Моторы: A, E · Датчик цвета: C · Шагов сборки:
51 · Время: 1 час. Button «Начать урок» → lesson. `RA.reducedMotion`: still until dragged.

## 5. Lesson view (`js/lesson.js`, `css/lesson.css`, `src/views/lesson.html`, owner: lesson)

One scrolling page, big type for a projector, same visual language as week 12 (reuse its CSS and components; delete last week's
sections). `Далее` → examples. Every statement must come from §1 or be plain geometry or arithmetic you can check yourself.
Numbers shown by the page's own widgets must agree with §1 (positions 355, 45, 90; chambers 80, 45, 0, 290, 320; speed 15 %).

1. Header: kicker «Урок: сортировщик предметов по цвету», h1 «Манипуляторы и автономия», цель (the teacher's words above),
   facts: 1 час, сборка и разборка, неделя 13; «Что узнаем».
2. Что мы уже умеем (было — стало): the colour sensor reacted to colours (week 5), conditions (week 6), last week the sensor
   steered the robot along a line. Today the sensor decides where each brick goes.
3. Что такое сортировка: things are sorted by a property («признак»): colour, size, weight, shape. Small interactive, plain 2D:
   a handful of objects and buttons «по цвету», «по размеру», «по форме» that regroup them. A machine needs a sensor that can
   measure the property: ours measures colour.
4. Наш робот: the 3D model (`createRobot`, with `setLabels(true)`), parts with `highlight` (PARTS), the ports table (A, E, C).
   Under it the cycle in four steps as a stepper on the same model («Взять», «Показать датчику», «Повернуть», «Сбросить»),
   driven with `setFeeder`, `setTurn`, `setBricks`.
5. Положение мотора: «перейти в положение» turns *to* an angle from 0 to 359, «запустить на … градусов» turns *by* an
   angle. The feeder's three positions 355, 45, 90 and what each does. Interactive: a dial or slider for motor A with a plain
   side view of the cradle. Why 355 and not 0: the cradle has to line up with the chute, a little below level (say only that
   it is 5° before zero).
6. Пять отсеков: the table colour → position of motor E, and a top view (plain 2D) where the student picks a colour and the
   pointer turns there the short way. 290 is 70° to the other side: «самым коротким путём» never goes the long way round.
7. Условие: «если ‹C цвет красный?›, то …». The sensor block is a question with the answer да or нет. Interactive: pick a
   brick colour and see which of the five «если» lights up and where E goes; «нет цвета» lights none. This is the
   «алгоритм выборки»: the program asks the same brick five questions and exactly one says да.
8. Программа: the model's program (§1) as a picture of SPIKE-looking blocks (HTML/CSS as week 12's lesson, SPIKE colours),
   block by block with one line each. The same program is the solution of task 4 (§9), keep them identical.
9. Зачем паузы и почему 15 %: §1's reasons.
10. Настройка: a small table of what goes wrong: кубик упал не в тот отсек (число в блоке «если» для этого цвета),
    кубик упал мимо (модель ещё поворачивалась или число не то), датчик отвечает «нет цвета» (кубик не под датчиком:
    положение 45; порт C), подаватель не взял кубик (пауза после 355; моторы собраны не из положения 0), модель трясёт
    (скорость больше 15 %).
11. Сборка и разборка: the 3D model with the stage stepper (`STAGES`, `setBuildStage`) and an explode slider; pairs; both
    motors at 0 before the build; ports to check (A, E, C); put the ten bricks into the chute; tidy disassembly.
12. Мини-тест: 5 questions with instant explanation, stored with `RA.store` (`lessonQuiz`), `RA.progress.mark('lesson')` at the end.
Footer with the trademark note of week 12.

## 6. Examples view (`js/scenes.js`, `js/examples.js`, `css/examples.css`, `src/views/examples.html`, owner: examples)

Same machinery as week 12 (one shared stage, a phase table per scene, caption timeline, list beside the canvas, the autonomy
level). Six new stories about machines that sort, each answering: где, что делает, по какому признаку сортирует, чем машина
его «видит», насколько она самостоятельна, и «Что общего с нашим роботом». Rename the fact labels to fit («Признак» instead of
«Линия»). Low-poly, clean, same plastic look, readable on a projector. Head: «В жизни» / «Шесть машин, которые сортируют».
Candidates (verify each, replace if unsure): an optical sorter for grain, rice or nuts (a camera and air jets); a recycling
plant's optical sorter for plastics; a parcel sorting centre (a scanner reads the label, the sorter tips the parcel into its
chute); fruit or egg grading by colour, size and weight; a coin sorter or a sieve drum that sorts by size with no sensor at
all; a reverse vending machine for bottles; a post office's letter sorter. Every claim, name and number must be checked with
WebSearch or left out (search with generic words only: no names of people, the school or file paths in a query).

## 7. Blocks (`js/blocks.js`) and interpreter (`js/vm.js`, `js/programs.js`, `tests/vm-check.html`)

As week 12, with these changes:
- Motor stack blocks take several ports, as in the app: the port pill reads «A+E» and its picker toggles ports. The menu key
  `multiple-port` now holds every combination; the single-port fields (reporters, sensors, events) use the new key `port`.
- Defaults for this model: motor blocks start on A, colour-sensor blocks and the colour hat on C.
- The VM runs a motor block on every port named in it and waits for all of them. A port without a motor warns once per run.
  Movement blocks: this model has no wheels; the pair's default A+B warns once and the block is skipped.
- `js/programs.js`: `RA.PROGRAMS`, six `{starter, solution}` XML strings, one per task of §9.

## 8. Simulator (`js/sim.js`)

`RA.createSim(container)` builds the sorter behind `sim.hw`, which is all the VM ever touches. The clock is week 12's: fixed
steps of 0.01 s of simulated time, one per browser task, `hw.tick()` after each.

**Motors.** A: medium, 1110 °/s at 100 %. E: large, 1050 °/s at 100 %. Positions read 0…359. The cradle cannot turn all the
way round: it stops at −40° and at 130°; a motor held against a stop ends its move and the program gets one plain warning.

**Bricks.** The chute holds the task's bricks, lowest first. The rules (numbers are ours: mark them with `shortcut:`):
- while the cradle stands within the take window around 355 for long enough, the lowest brick slides into it and the others
  move down one place;
- the sensor sees the brick's colour while the cradle is within the show window around 45, otherwise «нет цвета»;
- past the drop angle the brick slides out after a moment and falls where the cradle is then: into the chamber within reach
  of that angle, or past all of them;
- a brick in the cradle flies out if the upper part turns too fast.

```js
hw.ports = { A: 'motor', C: 'color', E: 'motor' }
hw.motors            // {A, E}
hw.sensors.color()       // SPIKE code of the brick under the sensor, −1 for «нет цвета»
hw.sensors.reflected()   // 0..100
hw.now(), hw.tick(), hw.sleep(sec)   // and buttons, display, sound, centerLight, onEvent, reset as week 12
```

For the program view: `sim.load(codes)` fills the chute, `sim.reset()` puts everything back (motors at 0, the same bricks in
the chute, chambers empty), `sim.beginRun()` / `sim.endRun()`, `sim.run` = what happened since the program started (bricks
left, per chamber, missed, flung, empty drops, stalls, time), `sim.sensor` = what the sensor sees now, `sim.speed`.

**Picture.** The model on a table, soft shadows, orbit and zoom. A top-view plan in a corner (plain 2D): the five chambers with
their colours and bricks, the chute as a pointer, the brick in the cradle. Without WebGL the plan fills the stage and
everything still works.

## 9. Program view and tasks (`js/program.js`, `css/program.css`, `src/views/program.html`)

Same layout and controls as week 12: blocks left, the model right, splitter, round Play/Stop, tools, the task bar, the hub
panel. Beside it: «Датчик цвета, порт C» (a swatch and the colour's name), the motors' table for A and E (угол, скорость,
мощность), время, «В жёлобе», «Разложено», «Мимо». Every run starts from a full chute.

Six tasks, each with its own program (`program.xml.<n>`), goal, «Подсказка», «Показать решение», «На старт»:

1. «Подаватель». One brick: take it (355), show it to the sensor (45), drop it (90). Starter: the hat, the speed and the
   first move. Passes when a brick was held under the sensor and then dropped.
2. «Нужный отсек». The first brick is green. Before the drop turn the model to the green chamber (E to 45) and afterwards
   back to 0. Starter: the solution of task 1. Passes when the green brick lies in the green chamber.
3. «Выборка: только красные». Ten bricks in an unknown order. Red ones go to the red chamber (80), all the others to the
   middle one (0). Starter: the loop with take, show, an empty «если … иначе» and drop. Passes when both reds are in the red
   chamber and the other eight in the middle one.
4. «Пять цветов». Sort all ten. Starter: the loop with one «если» for red. Solution: the model's program (§1).
5. «Быстрее!». The same sort under a time limit. The student raises the speeds and trims the pauses; too fast and the cradle
   comes up empty or a brick flies out on the turn. Measure the limit in the real simulator: the model's program must be too
   slow, a tuned one must pass with a clear margin.
6. «Пока есть кубики» (со звёздочкой). The chute holds an unknown number of bricks. The program must stop by itself when
   the chute is empty: «повторять пока не ‹C цвет нет цвета?›», with the first brick taken before the loop.

Every check must be honest both ways: the starter fails, the solution passes on a slow and a fast computer, and the usual
wrong programs get a message that says what to change.

## 10. Visual identity

As week 12. Title of the page: «Сортировщик». Top bar: «Неделя 13» · «Манипуляторы и автономия».

## 11. Kazakh copy

Not part of this build.
