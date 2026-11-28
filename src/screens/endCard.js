// Экран конца игры (победа или поражение): герой стоит лицом к игроку, вокруг растёт лес (это делает game.js),
// внизу карточка с итогом и две кнопки. Внешний вид пока как в V1, на этапе 5 его переделаем.
import { makeScreenRoot } from '../ui.js';

export function createEndCard({ onAgain, onHome }) {
  const s = makeScreenRoot(`
    <div class="endCard">
      <h2 class="title" id="endTitle"></h2>
      <p class="big" id="endText"></p>
      <div class="endButtons">
        <button class="btn" id="again">Ещё раз</button>
        <button class="btn secondary" id="home">Главная</button>
      </div>
    </div>
  `, 'overlay endScreen');
  s.$('#again').addEventListener('click', onAgain);
  s.$('#home').addEventListener('click', onHome);

  return {
    show({ won, correct, total, score }) {
      s.$('#endTitle').textContent = won ? 'Ты — Юный эколог!' : 'Сердца закончились';
      s.$('#endText').innerHTML = won
        ? `Ты вырастил лес: ${correct} <br>Очки: ${score}`
        : `Верных ответов: ${correct} из ${total}<br>Очки: ${score}`;
      s.show();
    },
    hide() { s.hide(); },
  };
}
