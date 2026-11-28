// Экран 5. Игра: бег по дороге, семена, ограждения, дыры, ворота с заданиями, сердца и очки.
// Здесь правила и ход игры. Интерфейс (панель, вопрос, ответы, окно «Выйти?») рисует hud.js, экран конца endCard.js.
import * as THREE from 'three';
import { setCameraMode } from '../cameraRig.js';
import { state } from '../state.js';
import {
  LANES, SPEED_START, SPEED_MAX, SPEED_GROWTH, LIVES, INVULN_TIME, SEED_POINTS,
  QUESTIONS_TO_WIN, GATE_EVERY_ROWS, CORRECT_POINTS,
  FEEDBACK_TIME, JOY_HOP_HEIGHT, JOY_HOP_SPEED,
} from '../config.js';
import { createTrack } from '../obstacles.js';
import { createGates } from '../gates.js';
import { pickQuestions, prepareQuestion, imagesOf } from '../questions.js';
import { preloadImages } from '../images.js';
import { createMedal } from '../medal.js';
import { playSfx, playMusic, stopMusic } from '../audio.js';
import { createHud } from './hud.js';
import { createEndCard } from './endCard.js';

export function createGameScreen(ctx) {
  const track = createTrack(ctx.scene);
  const gates = createGates(ctx.scene);
  const medal = createMedal();
  let hero = null;
  let laneIndex = 1, heroX = 0, speed = SPEED_START, hintTimer = 0;
  let lives = LIVES, score = 0, invuln = 0, finished = false;
  let freeze = 0;       // пока больше нуля, герой играет Hit_B или Death_A, а мир стоит
  let paused = false;   // открыто окно «Выйти?»: всё стоит, пока игрок не выберет
  // задания
  let queue = [], gatesSpawned = 0, rowsSinceGate = 0, answered = 0, correctCount = 0;
  let shownGate = null, waiting = false, runToken = 0;
  // ответ, конец игры
  let feedback = 0;     // сколько ещё секунд показывать красное/зелёное внизу
  let ending = null;    // {won, t}: игра уже решена, ждём паузу перед экраном конца
  let endWon = false, endTime = 0;   // победа ли на экране конца и сколько секунд он уже показан

  const hud = createHud({
    lives: LIVES,
    onPause() { paused = true; stopMusic(); },
    onResume() { paused = false; playMusic('game'); },
    onExit() { ctx.goTo('hero'); },
  });
  const endCard = createEndCard({
    onAgain() { startRun(); },
    onHome() { ctx.goTo('hero'); },
  });

  function renderHud() {
    hud.setScore(score);
    hud.setProgress(answered, queue.length || QUESTIONS_TO_WIN);
    hud.setLives(lives);
  }

  function showGateUi(q) {
    hud.showQuestion(q, laneIndex);
    hud.setHint('fade');
  }
  // После ответа: тот же вопрос, но с зелёной и красной колонками
  function showFeedbackUi(q, lane) {
    if (!shownGate || shownGate.q !== q) showGateUi(q);
    shownGate = null;
    feedback = FEEDBACK_TIME;
    hud.showResult(q, lane);
  }

  // Игра решена (победа или конец сердец). Ещё немного бежим, чтобы ребёнок увидел результат последнего ответа.
  function scheduleEnd(won, delay) {
    if (ending || finished) return;
    ending = { won, t: delay };
  }

  // Показываем экран конца: герой лицом к игроку, лес вырастает вокруг него
  function endRun(won) {
    finished = true; ending = null; feedback = 0; freeze = 0;
    stopMusic(); playSfx(won ? 'victory' : 'gameOver');   // музыка замолкает, играет звук победы или проигрыша
    hud.hideQuestion(); shownGate = null;
    gates.clear(); track.clear();
    ctx.mood.reset();
    ctx.world.hide();
    ctx.menuStage.show();
    setCameraMode(ctx.camera, 'menu');
    hero.root.visible = true;
    hero.root.position.set(0, 0, 0);
    hero.root.rotation.set(0, 0, 0);          // лицом к игроку
    hero.root.scale.setScalar(1);
    hero.mixer.timeScale = 1;
    endWon = won; endTime = 0;
    if (won) {
      hero.setPose(hero.hasJoyClip ? 'joy' : 'idle');   // радость: прыжки (если анимации нет, герой подпрыгивает, см. update)
      medal.attach(hero.root, hero.chest);                // медаль на груди
    } else {
      hero.setPose('idle');                              // поражение: спокойная поза ожидания
    }
    ctx.forest.showAtEnd(correctCount);
    hud.setHint('off');
    hud.setHomeVisible(false);                            // на экране конца есть своя кнопка «Главная»
    endCard.show({ won, correct: correctCount, total: queue.length, score });
  }

  // force: неверный ответ отнимает сердце всегда, даже во время мерцания после ошибки
  function loseHeart(force = false) {
    if (finished || ending) return;
    if (!force && invuln > 0) return;
    lives--;
    playSfx(force ? 'wrong' : 'collision');   // неверный ответ или удар/дыра
    renderHud();
    if (lives <= 0) {
      // Сердца закончились: герой играет Death_A, мир стоит, потом экран конца
      invuln = 0; hero.root.visible = true;
      const len = hero.death() ? hero.clipLength('Death_A') : 0;
      freeze = 999;                                         // мир стоит до экрана конца
      scheduleEnd(false, Math.max(len + 0.3, force ? FEEDBACK_TIME : 0.5));
    } else if (force) {
      invuln = INVULN_TIME;                                 // неверный ответ: только мерцание, без анимации
    } else if (hero.hitB()) {
      freeze = hero.clipLength('Hit_B');                    // удар или дыра: Hit_B, герой и мир стоят, мерцания нет
    }
  }

  async function startRun() {
    const token = ++runToken;
    playMusic('game');
    waiting = true; paused = false; ending = null; feedback = 0; freeze = 0;
    endCard.hide(); hud.closeDialog(); hud.hideQuestion(); shownGate = null;
    hud.setHomeVisible(true); hud.setHint('off');
    gates.clear(); track.clear();
    hero.root.visible = false;
    medal.detach(); endWon = false;
    ctx.world.hide();
    ctx.menuStage.hide();
    ctx.mood.reset();
    ctx.forest.reset();
    setCameraMode(ctx.camera, 'game');
    hud.setWait('Загрузка заданий…');

    queue = pickQuestions(ctx.questions, state.section, QUESTIONS_TO_WIN).map(prepareQuestion);
    lives = LIVES; score = 0; invuln = 0; answered = 0; correctCount = 0;
    renderHud();
    if (!queue.length) { hud.setWait('Для этого раздела пока нет заданий'); return; }
    await preloadImages(queue.flatMap(imagesOf));
    if (token !== runToken) return;          // игрок уже ушёл с экрана
    hud.setWait(null);

    gatesSpawned = 0; rowsSinceGate = 0;
    laneIndex = 1; heroX = 0; speed = SPEED_START; hintTimer = 0;
    hero.root.visible = true;
    hero.root.position.set(0, 0, 0);
    hero.root.scale.setScalar(1);
    hero.root.rotation.set(0, Math.PI, 0);   // спиной к камере
    hero.mixer.timeScale = 1;
    hero.setPose('run');
    ctx.world.show();
    track.reset();
    hud.setHint('on');
    finished = false;
    waiting = false;
  }

  function moveLane(dir) {
    if (finished || waiting || paused || freeze > 0) return;
    laneIndex = THREE.MathUtils.clamp(laneIndex + dir, 0, 2);
    hud.setHint('fade');
    hud.setLane(laneIndex);
  }

  const events = {
    onSeed() { if (ending) return; score += SEED_POINTS; playSfx('seed'); renderHud(); },
    onHit() { loseHeart(); },
    // дорога спрашивает, пора ли ставить ворота
    wantGate() { return !ending && gatesSpawned < queue.length && rowsSinceGate >= GATE_EVERY_ROWS; },
    spawnGate(z) { gates.spawn(queue[gatesSpawned++], z); rowsSinceGate = 0; },
    onRow() { rowsSinceGate++; },
    // герой пробежал ворота по дорожке lane
    onGate(q, lane) {
      if (ending || finished) return;
      const ok = lane === q.correctLane;   // на закрытой дорожке correctLane не совпадёт: считается ошибкой
      answered++;
      gates.reveal(q, lane);               // окна в мире: правильное зеленеет, выбранное неверное краснеет
      showFeedbackUi(q, lane);             // то же внизу экрана
      if (ok) {
        correctCount++; score += CORRECT_POINTS;
        playSfx('correct');
        ctx.forest.plant();                // вырастает дерево
      } else {
        ctx.mood.sadden();                 // мир сереет и потом возвращает цвет
        loseHeart(true);                   // сердце теряется, герой мерцает
      }
      renderHud();
      if (!ending && answered >= queue.length) scheduleEnd(true, FEEDBACK_TIME);
    },
  };

  return {
    enter() {
      setCameraMode(ctx.camera, 'game');
      hero = ctx.heroes[state.heroIndex];
      ctx.scene.add(hero.root);
      hud.show();
      ctx.input.setHandlers({
        swipe: (dir) => moveLane(dir),
        tap: (side) => moveLane(side),
        key: (dir) => moveLane(dir),
      });
      startRun();
    },
    exit() {
      runToken++; waiting = false; paused = false;
      ctx.input.clear();
      ending = null; feedback = 0; freeze = 0;
      medal.detach();
      track.clear();
      gates.clear();
      hud.closeDialog();
      hud.hideQuestion();
      ctx.mood.reset();
      ctx.forest.hide();
      ctx.menuStage.hide();
      if (hero) { ctx.scene.remove(hero.root); hero.root.visible = true; hero.root.position.y = 0; hero.mixer.timeScale = 1; }
      ctx.world.hide();
      endCard.hide();
      hud.hide();
    },
    update(dt) {
      if (waiting || paused) return;
      ctx.forest.update(dt, (finished || freeze > 0) ? 0 : speed);
      if (finished) {                                    // экран конца: лес растёт, герой стоит или радуется
        hero.mixer.update(dt);
        if (endWon) {
          endTime += dt;
          if (!hero.hasJoyClip) hero.root.position.y = Math.abs(Math.sin(endTime * JOY_HOP_SPEED)) * JOY_HOP_HEIGHT;
          medal.update(dt);
        }
        return;
      }

      // Пауза: герой доигрывает Hit_B или Death_A, дорога, ворота и лес стоят
      if (freeze > 0) {
        freeze -= dt;
        ctx.mood.update(dt);
        if (feedback > 0) { feedback -= dt; if (feedback <= 0) { feedback = 0; hud.hideQuestion(); } }
        hero.mixer.timeScale = 1;
        hero.mixer.update(dt);
        if (ending) { ending.t -= dt; if (ending.t <= 0) endRun(ending.won); }
        return;
      }

      hintTimer += dt;
      if (hintTimer > 8) hud.setHint('fade');

      ctx.mood.update(dt);
      speed = Math.min(SPEED_MAX, speed + SPEED_GROWTH * dt);
      ctx.world.update(dt, speed);

      // Плавный переход между дорожками
      const diff = LANES[laneIndex] - heroX;
      heroX += diff * Math.min(1, 12 * dt);
      hero.root.position.x = heroX;
      hero.root.rotation.y = Math.PI - diff * 0.25;
      hero.root.rotation.z = -diff * 0.06;

      track.update(dt, speed, heroX, events);
      if (finished) return;
      gates.update(dt, speed, heroX, events);
      if (finished) return;

      // Вопрос и ответы на экране: для ближайших ворот. После ответа несколько секунд показываем результат.
      if (feedback > 0) {
        feedback -= dt;
        if (feedback <= 0) { feedback = 0; hud.hideQuestion(); }
      } else {
        const g = gates.next();
        if (g !== shownGate) {
          shownGate = g;
          if (g) showGateUi(g.q); else hud.hideQuestion();
        }
      }

      // Мерцание после неверного ответа
      if (invuln > 0) {
        invuln -= dt;
        hero.root.visible = invuln <= 0 ? true : Math.floor(invuln / 0.08) % 2 === 0;
      }

      hero.mixer.timeScale = speed / 10;
      hero.mixer.update(dt);

      // Пауза перед экраном конца закончилась
      if (ending) {
        ending.t -= dt;
        if (ending.t <= 0) endRun(ending.won);
      }
    },
  };
}
