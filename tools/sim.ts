/**
 * Симуляция ботами на настоящем движке правил, без графики (план 14).
 *
 *   npm run sim                                  — все уровни, все боты
 *   npm run sim -- --level 4 --runs 2000         — один уровень
 *   npm run sim -- --bot careful --p 0.65 --median 8
 *   npm run sim -- --task                        — как на заданиях от ИИ: дольше и неровнее
 *
 * Раунды раздаются по ядрам: у каждого процесса свой кусок сидов, поэтому итог не зависит от их числа.
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { balance } from '../src/config/balance';
import { levelById, levels } from '../src/config/levels';
import { BOTS, type BotKind } from '../src/core/bots';
import { addSums, reportOf, sumRuns, taskSide, type SimOptions, type SimSum } from './simCore';

interface Job {
  level: number;
  bot: BotKind;
  opt: SimOptions;
  from: number;
  to: number;
}

const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

if (process.send) {
  process.on('message', (job: Job) => {
    process.send!(sumRuns(levelById(job.level), job.bot, job.opt, job.from, job.to));
  });
} else await main();

async function main(): Promise<void> {
  const runs = Number(arg('runs') ?? 400);
  const p = Number(arg('p') ?? 0.8);
  const task = process.argv.includes('--task');
  const median = Number(arg('median') ?? (task ? balance.paceTask.tMedByLevel.B1 : 5));
  const seed = Number(arg('seed') ?? 1);
  const picked = arg('level');
  const list = picked ? picked.split(',').map((id) => levelById(Number(id))) : levels;
  const bots = (arg('bot')?.split(',') as BotKind[] | undefined) ?? BOTS;
  const opt: SimOptions = { p, seed, ...(task ? taskSide(median) : { medianSec: median }) };

  const pct = (x: number): string => `${Math.round(x * 100)}`.padStart(3);
  const NAMES: Record<BotKind, string> = {
    careful: 'внимательный',
    noLost: 'без пропажи',
    nearest: 'на ближайшую',
    ahead: 'под ноги',
  };

  const cores = Math.max(1, Number(arg('jobs') ?? availableParallelism()));
  const cells = list.flatMap((cfg) => bots.map((bot) => ({ cfg, bot, sums: [] as SimSum[] })));
  const jobs = cells.flatMap((cell) =>
    Array.from({ length: Math.ceil(runs / 50) }, (_, i) => ({
      cell,
      job: {
        level: cell.cfg.id,
        bot: cell.bot,
        opt,
        from: i * 50,
        to: Math.min(runs, (i + 1) * 50),
      } satisfies Job,
    })),
  );
  await Promise.all(
    Array.from({ length: Math.min(cores, jobs.length) }, async () => {
      const worker = fork(fileURLToPath(import.meta.url), { execArgv: process.execArgv });
      let answer: (sum: SimSum) => void = () => undefined;
      worker.on('message', (m) => answer(m as SimSum));
      worker.on('error', (e) => {
        throw e;
      });
      for (let next = jobs.shift(); next; next = jobs.shift()) {
        const { cell, job } = next;
        cell.sums.push(
          await new Promise<SimSum>((resolve) => {
            answer = resolve;
            worker.send(job);
          }),
        );
      }
      worker.disconnect();
    }),
  );

  console.log(`Раундов: ${runs}, p = ${p}, медиана ответа ${median} с${task ? ', задания от ИИ' : ''}\n`);
  console.log(
    [
      'Ур.',
      'Бот'.padEnd(13),
      ' ★',
      ' ★★',
      '★★★',
      'темно/миг',
      'шагов',
      'миганий',
      'все в луче',
      'минут',
    ].join(' | '),
  );
  for (const { cfg, bot, sums } of cells) {
    const r = reportOf(sums.reduce(addSums));
    console.log(
      [
        (cfg.endless ? '∞' : String(cfg.id)).padEnd(3),
        NAMES[bot].padEnd(13),
        pct(r.win),
        pct(r.two),
        pct(r.three),
        `${pct(r.causes.dark)}/${pct(r.causes.blink)}`.padEnd(9),
        r.steps.toFixed(1).padStart(5),
        r.blinks.toFixed(1).padStart(7),
        `${pct(r.allLit)} %`.padEnd(10),
        (r.seconds / 60).toFixed(1).padStart(5),
      ].join(' | '),
    );
  }
}
