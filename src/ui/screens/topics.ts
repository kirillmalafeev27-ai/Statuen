import { ru } from '../../i18n/ru';
import type { AiStatus } from '../../shared/questions/quizApi';
import {
  BASE_LEXICAL_TOPICS,
  CEFR_LEVELS,
  EXTRA_LEXICAL_TOPICS,
  GRAMMAR_GROUPS,
  MAX_GRAMMAR_TOPICS,
  VOCAB_TOPICS,
  isVocabTopic,
  type QuizConfig,
} from '../../shared/questions/topics';
import { choice, row } from '../controls';
import { button, cutButton, el, icon } from '../dom';
import { Gallery, exhibitsOf } from '../Gallery';
import { dress } from '../paper';
import type { Screen } from './Screen';

const NEW: QuizConfig = {
  level: 'A2',
  lexicalTopic: null,
  grammarTopics: [],
  wortstellung: false,
  listening: false,
};

/** Папка с темами: открываешь — внутри ярлычки */
function folder(title: string, open: boolean, ...content: HTMLElement[]) {
  const name = el('span', { class: 'folder__name', text: title });
  const count = el('span', { class: 'folder__count' });
  const inside = el('div', { class: 'folder__inside' }, el('div', { class: 'folder__sheet' }, ...content));
  const front = button(
    {
      class: 'folder__front',
      paper: 'cream',
      onClick: () => pull(front.getAttribute('aria-expanded') !== 'true'),
    },
    name,
    count,
    icon('step', 'icon folder__arrow'),
  );
  const pull = (on: boolean): void => {
    front.setAttribute('aria-expanded', String(on));
    root.classList.toggle('is-open', on);
    inside.inert = !on;
  };
  const root = el('section', { class: 'folder' }, front, inside);
  pull(open);
  return {
    root,
    set(n: number, text = title): void {
      name.textContent = text;
      count.textContent = n ? String(n) : '';
      count.hidden = n === 0;
    },
  };
}

/** Кто сочинит задания. Пустая строка — всё идёт как надо, говорить не о чем */
function noteOf({ by, ready, why }: AiStatus): string {
  const q = ru.quiz;
  if (by === null) return q.noServer;
  if (by === 'claude') return why === 'limit' ? q.limit : why === 'denied' ? q.denied : q.claude;
  return ready ? '' : q.noKey;
}

/**
 * Выбор вопросов: уровень, до пяти тем, о чём задания, порядок слов и аудирование. Всё выбранное тут
 * же вешают на стену музея; нажатие на картину снимает её.
 */
export function topicsScreen(o: {
  /** высота стены, CSS px */
  tall: number;
  initial: QuizConfig | null;
  status: Promise<AiStatus>;
  /** открыто кнопкой «Играть»: после выбора — сразу в музей */
  go: boolean;
  calm: boolean;
  sound: { pick: () => void; drop: () => void; hang: () => void };
  done: (c: QuizConfig) => void;
  bank: () => void;
  back: () => void;
}): Screen {
  const q = ru.quiz;
  let open = false;
  const cur: QuizConfig = { ...NEW, ...o.initial, grammarTopics: [...(o.initial?.grammarTopics ?? [])] };

  const toggle = (topic: string): void => {
    const at = cur.grammarTopics.indexOf(topic);
    if (at >= 0) cur.grammarTopics.splice(at, 1);
    else if (cur.grammarTopics.length < MAX_GRAMMAR_TOPICS) cur.grammarTopics.push(topic);
    if (at >= 0) o.sound.drop();
    else o.sound.hang();
    sync();
  };

  const gallery = new Gallery(o.tall, (key) => {
    if (key === 'order') cur.wortstellung = false;
    else if (key === 'audio') cur.listening = false;
    else cur.grammarTopics = cur.grammarTopics.filter((t) => t !== key);
    o.sound.drop();
    sync();
  });

  // ── папки с темами
  const chips: { root: HTMLButtonElement; topic: string }[] = [];
  const topicBox = (topics: readonly string[]): HTMLElement =>
    el(
      'div',
      { class: 'chips', attrs: { lang: 'de' } },
      ...topics.map((topic) => {
        const root = button({ class: 'chip', paper: 'tag', onClick: () => toggle(topic) }, topic);
        chips.push({ root, topic });
        return root;
      }),
    );
  const groups = [
    { id: 'vocab' as const, topics: VOCAB_TOPICS, note: q.vocabNote },
    ...GRAMMAR_GROUPS.map((g) => ({ ...g, note: null })),
  ];
  // открыты папки, где уже что-то выбрано, а в первый раз — глаголы: видно, что внутри
  const opened = (topics: readonly string[], id: string): boolean =>
    cur.grammarTopics.length ? topics.some((t) => cur.grammarTopics.includes(t)) : id === 'verbs';
  const folders = groups.map(({ id, topics, note }) => ({
    topics,
    box: folder(
      q.groups[id],
      opened(topics, id),
      topicBox(topics),
      ...(note ? [el('p', { class: 'folder__note', text: note })] : []),
    ),
  }));

  // ── о чём задания: одна тема или любая
  const subjects: { root: HTMLButtonElement; topic: string | null }[] = [];
  const subject = (topic: string | null, text: string): HTMLElement => {
    const root = button(
      {
        class: 'chip',
        paper: 'tag',
        attrs: { role: 'radio' },
        onClick: () => {
          cur.lexicalTopic = topic;
          o.sound.pick();
          sync();
        },
      },
      text,
    );
    subjects.push({ root, topic });
    return root;
  };
  const about = folder(
    q.about,
    false,
    el(
      'div',
      { attrs: { role: 'radiogroup', 'aria-label': q.about } },
      el('div', { class: 'chips' }, subject(null, q.anything)),
      el('p', { class: 'folder__note', text: q.wider }),
      el('div', { class: 'chips', attrs: { lang: 'de' } }, ...EXTRA_LEXICAL_TOPICS.map((t) => subject(t, t))),
      el('p', { class: 'folder__note', text: q.everyday }),
      el('div', { class: 'chips', attrs: { lang: 'de' } }, ...BASE_LEXICAL_TOPICS.map((t) => subject(t, t))),
    ),
  );

  // ── порядок слов и аудирование
  const yesNo = [
    { value: true, text: ru.settings.on },
    { value: false, text: ru.settings.off },
  ];
  const orderNote = el('span', { class: 'row__note' });
  const order = choice(
    q.order,
    yesNo,
    () => cur.wortstellung,
    (v) => {
      cur.wortstellung = v;
      if (v) o.sound.hang();
      else o.sound.drop();
      sync();
    },
  );
  const orderRow = row(q.order, order, orderNote);
  const listening = choice(
    q.listening,
    yesNo,
    () => cur.listening,
    (v) => {
      cur.listening = v;
      if (v) o.sound.hang();
      else o.sound.drop();
      sync();
    },
  );

  const level = choice(
    q.level,
    CEFR_LEVELS.map((l) => ({ value: l, text: l, title: `${l}, ${q.levels[l]}` })),
    () => cur.level,
    (v) => {
      cur.level = v;
      o.sound.pick();
      sync();
    },
  );
  const levelName = el('span', { class: 'row__note' });
  const count = el('h3', { class: 'topics__count', attrs: { 'aria-live': 'polite' } });
  const note = el('p', { class: 'topics__note', attrs: { role: 'status', hidden: '' } });
  void o.status.then((s) => {
    note.textContent = noteOf(s);
    note.hidden = note.textContent === '';
  });
  const done = cutButton(
    {
      class: 'btn',
      face: 'gold',
      onClick: () => o.done({ ...cur, grammarTopics: [...cur.grammarTopics] }),
    },
    o.go ? icon('play') : null,
    el('span', { text: o.go ? q.go : q.done }),
  );

  const mark = (b: HTMLButtonElement, attr: 'aria-pressed' | 'aria-checked', on: boolean): void => {
    b.setAttribute(attr, String(on));
    dress(b, on ? 'tagOn' : 'tag');
  };
  const sync = (): void => {
    const n = cur.grammarTopics.length;
    count.textContent = q.count(n, MAX_GRAMMAR_TOPICS);
    for (const { root, topic } of chips) {
      const on = cur.grammarTopics.includes(topic);
      mark(root, 'aria-pressed', on);
      root.disabled = !on && n >= MAX_GRAMMAR_TOPICS;
    }
    for (const { topics, box } of folders)
      box.set(topics.filter((t) => cur.grammarTopics.includes(t)).length);
    for (const { root, topic } of subjects) mark(root, 'aria-checked', topic === cur.lexicalTopic);
    about.set(0, cur.lexicalTopic ?? q.anything);
    // порядок слов — на материале первой грамматической темы: у наборов слов его нет
    const grammar = cur.grammarTopics.find((t) => !isVocabTopic(t)) ?? null;
    if (!grammar) cur.wortstellung = false;
    orderNote.textContent = q.orderNote(grammar);
    orderRow.classList.toggle('is-locked', !grammar);
    order.inert = !grammar;
    order.paint();
    listening.paint();
    levelName.textContent = q.levels[cur.level];
    done.disabled = n === 0 && !cur.listening;
    if (open) gallery.set(exhibitsOf(cur), o.calm);
  };

  const root = el(
    'div',
    { class: 'screen topics', attrs: { role: 'dialog', 'aria-label': q.title } },
    el(
      'div',
      { class: 'card topics__card', paper: 'sheetTeal' },
      el(
        'header',
        { class: 'topics__head' },
        el('h2', { class: 'card__title', text: q.title }),
        button({ class: 'round-button', paper: 'round', onClick: o.back, label: q.close }, icon('cross')),
      ),
      gallery.root,
      el('div', { class: 'topics__level' }, el('p', { class: 'row__name', text: q.level }, levelName), level),
      el(
        'div',
        { class: 'topics__scroll' },
        el(
          'div',
          { class: 'topics__list' },
          count,
          ...folders.map((d) => d.box.root),
          el('h3', { class: 'topics__count', text: q.about }),
          about.root,
        ),
        el('div', { class: 'topics__more' }, orderRow, row(q.listening, listening, q.listeningNote)),
      ),
      note,
      el(
        'div',
        { class: 'topics__foot' },
        cutButton({ class: 'btn', face: 'cream', onClick: o.bank }, el('span', { text: q.bank })),
        done,
      ),
    ),
  );
  sync();
  return {
    root,
    focus: done,
    back: o.back,
    dim: true,
    blur: true,
    shown: () => gallery.paint(),
    // картины вешают, когда экран уже виден
    visible: () => {
      open = true;
      gallery.set(exhibitsOf(cur), o.calm);
    },
  };
}
