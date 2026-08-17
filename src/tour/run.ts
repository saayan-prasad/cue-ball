import { champion, recordResult, resolve } from '../bracket/resolve';
import { PRACTICE_CODE } from '../example';
import { leagueHref } from '../paths';
import { everyone, type Tournament } from '../tournament';
import { practiceStore } from './practice';
import { answerDialog, buttonLabelled, runTour, waitFor, type Step } from './tour';

const league = (path = '') => leagueHref(PRACTICE_CODE, path);

/**
 * The tutorial for running a league, in the practice league: the person does
 * each thing themselves, or taps "Do it for me".
 */
export function runTutorial(): void {
  const store = practiceStore();
  if (!store) return;
  store.reset();

  // The tournament the person starts, and counts noted when a step begins.
  let tid = '';
  let before = 0;
  const current = async (): Promise<Tournament | undefined> => (tid ? store.tournament(tid) : undefined);
  const click = async (find: () => HTMLElement | null | undefined) => (await waitFor(find)).click();

  const steps: Step[] = [
    {
      go: league(),
      target: '.example-notice',
      text: 'This is a practice league, a copy of the example where you can try anything: nothing is saved. Let’s run a whole tournament.',
    },
    {
      go: league('players'),
      target: '.add-player',
      text: 'First, the players. Type a name and press Add player. You can add several at once with commas, like: Sam, Toni',
      start: async () => void (before = (await store.players()).length),
      done: async () => (await store.players()).length > before,
      doIt: async () => {
        const form = await waitFor(() => document.querySelector<HTMLFormElement>('.add-player'));
        form.querySelector('input')!.value = 'Sam, Toni';
        form.requestSubmit();
      },
    },
    {
      target: () => buttonLabelled('Rename'),
      text: 'Rename fixes a typo. Hide takes someone off the list once they stop coming; their old results are kept.',
    },
    {
      go: league(),
      target: () => buttonLabelled('New tournament'),
      text: 'Now start tonight’s tournament: tap New tournament.',
      done: () => location.hash === league('new'),
      doIt: async () => void (location.hash = league('new')),
    },
    {
      target: '.new-tournament',
      text: 'Tick who’s playing tonight, or tap Everyone, then Start tournament. The draw is random.',
      done: () => {
        const match = location.hash.match(/\/t\/([^/]+)$/);
        if (match && !match[1].startsWith('example-')) tid = match[1];
        return tid !== '';
      },
      doIt: async () => {
        await click(() => buttonLabelled('Everyone'));
        (await waitFor(() => document.querySelector<HTMLFormElement>('.new-tournament'))).requestSubmit();
      },
    },
    {
      target: '.match.state-ready',
      text: 'The highlighted games are ready to play. When one finishes, tap the winner’s name and confirm.',
      start: async () => void (before = (await current())?.bracket.results.length ?? 0),
      done: async () => ((await current())?.bracket.results.length ?? 0) > before,
      doIt: async () => {
        await click(() => document.querySelector<HTMLElement>('.match.state-ready .pick-winner'));
        await answerDialog('ok');
      },
    },
    {
      target: '.undo',
      text: 'Tapped the wrong name? Undo puts the game back as not played. Try it.',
      start: async () => void (before = (await current())?.bracket.results.length ?? 0),
      done: async () => ((await current())?.bracket.results.length ?? 0) < before,
      doIt: async () => {
        await click(() => document.querySelector<HTMLElement>('.undo'));
        await answerDialog('ok');
      },
    },
    {
      target: () => buttonLabelled('Add late player'),
      text: 'Someone turned up late? Add late player fits them in without changing games already played: into the winners bracket while it’s early, or the losers bracket later on.',
      start: async () => {
        const t = await current();
        before = t ? everyone(t).length : 0;
      },
      done: async () => {
        const t = await current();
        return !!t && everyone(t).length > before;
      },
      doIt: async () => {
        await click(() => buttonLabelled('Add late player'));
        await answerDialog('ok', 'Quinn');
        const dialog = await waitFor(() => document.querySelector('dialog[open]'));
        const winners = [...dialog.querySelectorAll('button')].some((b) => b.value === 'W');
        await answerDialog(winners ? 'W' : 'L');
      },
    },
    {
      target: () => buttonLabelled('Undo adding'),
      text: 'Added someone by mistake? This button undoes it, as long as they haven’t played yet.',
    },
    {
      target: () => buttonLabelled('Withdraw a player'),
      text: 'Someone has to leave early? Withdraw a player: their games that haven’t been played go to their opponents.',
      done: async () => ((await current())?.bracket.withdrawn?.length ?? 0) > 0,
      doIt: async () => {
        await click(() => buttonLabelled('Withdraw a player'));
        const dialog = await waitFor(() => document.querySelector('dialog[open]'));
        const first = await waitFor(() => dialog.querySelector<HTMLButtonElement>('.choice-list button'));
        await answerDialog(first.value);
      },
    },
    {
      target: () => buttonLabelled('Mix up'),
      text: 'Before their games start, Mix up draws again the players who haven’t played yet, if the first draw looks unfair.',
    },
    {
      target: '.tree',
      text: 'We won’t make you tap every game. Play the rest yourself, or tap Do it for me to finish them all.',
      done: async () => {
        const t = await current();
        return !!t && champion(resolve(t.bracket)) !== undefined;
      },
      doIt: async () => {
        for (let i = 0; i < 100; i++) {
          const t = await current();
          if (!t) return;
          const ready = [...resolve(t.bracket).values()].find((v) => v.state === 'ready');
          if (!ready) return;
          const [a, b] = ready.players as [string, string];
          await store.updateTournament(t.id, (latest) => ({
            ...latest,
            bracket: recordResult(latest.bracket, ready.match.id, Math.random() < 0.5 ? a : b),
          }));
        }
      },
    },
    {
      target: '.standings',
      text: 'It’s over: here are the final standings.',
    },
    {
      target: () => buttonLabelled('Finish and lock'),
      text: 'When everyone agrees the results are right, tap Finish and lock. Locked tournaments count for ratings and can’t be changed by accident.',
      done: async () => !!(await current())?.locked,
      doIt: async () => {
        await click(() => buttonLabelled('Finish and lock'));
        await answerDialog('ok');
      },
    },
    {
      target: () => buttonLabelled('Unlock'),
      text: 'Spotted a mistake afterwards? It can still be unlocked for 24 hours.',
    },
    {
      target: () => buttonLabelled('Big screen'),
      text: 'Big screen shows the bracket on a TV at the venue, and Share gives a link and a QR code so everyone can follow on their phones.',
    },
    {
      go: league('players'),
      target: '.player-list',
      text: 'The ratings now include tonight’s results.',
    },
    {
      go: '#/choose',
      target: '.request-league',
      text: 'That’s it! To run a real league, request a league code here, and the app’s owner will set it up. The practice league stays here for you to play with, until you reload the page.',
    },
  ];
  runTour('Running a league', steps);
}
