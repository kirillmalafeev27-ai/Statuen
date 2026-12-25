import { mountStatues } from './embed';
import { bankQuestions, quizQuestions } from './shared/questions/source';

const box = document.getElementById('game')!;
const q = new URLSearchParams(window.location.search);

if (import.meta.env.DEV && q.get('scene') === 'hall') {
  // зал для теста света и контраста (план 8.5) — только в dev-сборке
  void import('./app/hall').then((m) => m.showHall(box, q));
} else {
  const num = (key: string): number | undefined => (q.has(key) ? Number(q.get(key)) : undefined);
  box.replaceChildren();
  mountStatues(box, {
    // ?q=bank — только встроенные вопросы, без выбора тем
    questions: q.get('q') === 'bank' ? bankQuestions() : quizQuestions(),
    ...(q.has('level') ? { level: num('level')! } : {}),
    ...(import.meta.env.DEV && q.has('seed') ? { test: { seed: num('seed')! } } : {}),
  });
}
