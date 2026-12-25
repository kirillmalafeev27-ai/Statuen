/** Пример встраивания: игра живёт в блоке посреди прокручиваемой страницы и убирает за собой */
import { mountStatues } from '../src/embed';
import bank from '../src/shared/questions/bank.de.json';
import { LocalBankProvider } from '../src/shared/questions/LocalBankProvider';
import type { Question } from '../src/shared/questions/types';

const slot = document.getElementById('slot')!;
const log = document.getElementById('log')!;
const q = new URLSearchParams(window.location.search);
let game: ReturnType<typeof mountStatues> | null = null;

const mount = (): void => {
  game?.destroy();
  game = mountStatues(slot, {
    questions: new LocalBankProvider(bank as Question[]),
    onFinish: (r) => (log.textContent = JSON.stringify(r, null, 2)),
    test: { seed: Number(q.get('seed') ?? 1) },
  });
};
document.getElementById('mount')!.addEventListener('click', mount);
document.getElementById('destroy')!.addEventListener('click', () => {
  game?.destroy();
  game = null;
});
mount();
