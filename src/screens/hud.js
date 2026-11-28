// Интерфейс игрового экрана: верхняя панель, плашка вопроса, колонки ответов, подсказка и окно «Выйти?».
// Здесь только показ. Правила игры живут в game.js, стили лежат в style.css (блок «Игровой экран»).
import { makeScreenRoot } from '../ui.js';
import { IMAGES_DIR } from '../config.js';

// Запускает CSS-анимацию заново (убрать класс, дать браузеру «заметить» и вернуть)
function replay(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

// Подбираем размер шрифта так, чтобы каждое слово поместилось в колонку целиком (без переносов по буквам)
function fitWord(word) {
  const col = word.parentElement;
  let size = parseFloat(getComputedStyle(col).fontSize);
  while (word.scrollWidth > word.clientWidth + 0.5 && size > 9) {
    size -= 0.5;
    col.style.fontSize = size + 'px';
  }
}

// onPause и onResume: окно «Выйти?» открылось или закрылось кнопкой «Продолжить» (игру нужно остановить или продолжить)
// onExit: нажали «Выйти»
export function createHud({ lives, onPause, onResume, onExit }) {
  const hearts = '<span class="ic ic-heart heart"></span>'.repeat(lives);
  const column = '<div class="col"></div>';
  const s = makeScreenRoot(`
    <div class="hudTop">
      <div class="hudLeft">
        <button class="arrow mini" id="home" aria-label="Выйти в главное меню"><span class="ic ic-house"></span></button>
        <div class="pill"><span class="ic ic-plant"></span><span id="score">0</span></div>
      </div>
      <div class="pill cream" id="progress"></div>
      <div class="pill hearts">${hearts}</div>
    </div>
    <div class="qbox" id="qbox">
      <div class="qplate">
        <p class="qtext" id="qtext"></p>
        <img class="qimg" id="qimg" alt="">
      </div>
    </div>
    <p class="waitText" id="wait"></p>
    <div class="cols" id="cols">${column.repeat(3)}</div>
    <p class="hintPill" id="hint">Свайп влево/вправо<br>или касание левой/правой половины</p>
    <div class="dialog" id="dialog">
      <div class="dialogCard">
        <h2>Выйти из игры?</h2>
        <button class="btn secondary small" id="resume">Продолжить</button>
        <button class="btn main small" id="leave">Выйти</button>
      </div>
    </div>
  `, 'overlay hud');

  const heartEls = [...s.root.querySelectorAll('.heart')];
  const colEls = [...s.root.querySelectorAll('.col')];
  const qbox = s.$('#qbox'), colsBox = s.$('#cols'), qimg = s.$('#qimg');
  const hint = s.$('#hint'), wait = s.$('#wait'), dialog = s.$('#dialog'), home = s.$('#home');
  let resultShown = false;   // пока показан результат ответа, рамку «где стоит герой» не трогаем

  function openDialog() { dialog.classList.add('open'); onPause(); }
  function closeDialog() { dialog.classList.remove('open'); }
  home.addEventListener('click', openDialog);
  s.$('#resume').addEventListener('click', () => { closeDialog(); onResume(); });
  s.$('#leave').addEventListener('click', () => { closeDialog(); onExit(); });

  // Колонка той дорожки, на которой стоит герой, подсвечена
  function setLane(lane) {
    if (resultShown) return;
    colEls.forEach((el, i) => el.classList.toggle('on', i === lane));
  }

  return {
    show() { s.show(); },
    hide() { s.hide(); },
    closeDialog,
    setHomeVisible(visible) { home.style.visibility = visible ? '' : 'hidden'; },   // место кнопки остаётся, панель не «прыгает»

    setScore(n) { s.$('#score').textContent = n; },
    setProgress(answered, total) { s.$('#progress').textContent = answered + '/' + total; },
    // Потерянные сердца серые; сердце, которое только что потерялось, «вздрагивает» (анимация в style.css)
    setLives(n) { heartEls.forEach((el, i) => el.classList.toggle('lost', i >= n)); },

    // Подсказка про управление: 'on' показать, 'fade' плавно убрать, 'off' спрятать совсем
    setHint(mode) {
      hint.style.display = mode === 'off' ? 'none' : '';
      hint.style.opacity = mode === 'on' ? '1' : '0';
    },
    // Крупная надпись по центру («Загрузка заданий…»); null: убрать
    setWait(text) {
      wait.textContent = text || '';
      wait.classList.toggle('open', !!text);
    },

    // Вопрос сверху и ответы колонками внизу (левая колонка = левая дорожка)
    showQuestion(q, lane) {
      resultShown = false;
      s.$('#qtext').textContent = q.text;
      if (q.image) { qimg.src = IMAGES_DIR + q.image; qimg.style.display = 'block'; }
      else { qimg.removeAttribute('src'); qimg.style.display = 'none'; }
      const words = [];
      colEls.forEach((el, i) => {
        const opt = q.slots[i];
        el.replaceChildren();
        el.className = opt ? 'col' : 'col closed';   // закрытая дорожка: полосатый барьер, как в мире
        el.style.fontSize = '';
        if (!opt) return;
        if (opt.type === 'image') {
          const im = document.createElement('img');
          im.src = IMAGES_DIR + opt.value; im.alt = '';
          el.appendChild(im);
        } else {
          const word = document.createElement('span');
          word.className = 'word';
          word.textContent = opt.value;
          el.appendChild(word);
          words.push(word);
        }
      });
      qbox.classList.add('open'); colsBox.classList.add('open');
      replay(qbox, 'pop'); replay(colsBox, 'pop');   // плавное появление нового вопроса
      words.forEach(fitWord);                         // колонки уже видны, можно мерить
      setLane(lane);
    },
    // После ответа: правильная колонка зеленеет, выбранная неверная краснеет, у обеих значок ✓ или ✗
    showResult(q, lane) {
      resultShown = true;
      colEls.forEach((el, i) => {
        el.classList.remove('on');
        const mode = i === q.correctLane ? 'good' : (i === lane ? 'bad' : null);
        if (!mode) { el.classList.add('dim'); return; }
        el.classList.add(mode);
        el.insertAdjacentHTML('beforeend',
          `<span class="badge ${mode}"><span class="ic ${mode === 'good' ? 'ic-check' : 'ic-cross'}"></span></span>`);
      });
    },
    hideQuestion() {
      resultShown = false;
      qbox.classList.remove('open'); colsBox.classList.remove('open');
    },
    setLane,
  };
}
