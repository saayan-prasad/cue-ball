import { addToLosers, addToWinners } from '../bracket/late';
import { champion, recordResult, resolve, stillIn, withdraw } from '../bracket/resolve';
import { PRACTICE_CODE } from '../example';
import { finish } from '../lock';
import { leagueHref } from '../paths';
import { createPlayer, findByName } from '../players';
import { createTournament, defaultName, everyone, type Tournament } from '../tournament';
import { practiceStore } from './practice';
import { showTap } from './tapDemo';
import { buttonLabelled, runTour, tourRunning, waitFor, type Step } from './tour';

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
  // Do it for me changes the practice league directly rather than pressing
  // the buttons, so no dialogs flash up and get answered by themselves.
  const changeIt = async (update: (t: Tournament) => Tournament) => {
    if (tid) await store.updateTournament(tid, update);
  };
  const firstReady = (t: Tournament) => [...resolve(t.bracket).values()].find((v) => v.state === 'ready');

  const steps: Step[] = [
    {
      go: league('players'),
      target: '.add-player',
      text: 'This is a practice league, a copy of the example where you can try anything: nothing is saved. Let’s run a whole tournament. First, the players: type a name and press Add player. You can add several at once with commas, like: Sam, Toni',
      start: async () => void (before = (await store.players()).length),
      done: async () => (await store.players()).length > before,
      doIt: async () => {
        const form = await waitFor(() => document.querySelector<HTMLFormElement>('.add-player'));
        form.querySelector('input')!.value = 'Sam, Toni';
        form.requestSubmit();
      },
    },
    {
      go: league('new'),
      target: '.new-tournament',
      text: 'Now start tonight’s tournament (New tournament on the league’s page): tick who’s playing, or tap Everyone, then Start tournament. The draw is random.',
      done: () => {
        const match = location.hash.match(/\/t\/([^/]+)$/);
        if (match && !match[1].startsWith('example-')) tid = match[1];
        return tid !== '';
      },
      doIt: async () => {
        const players = (await store.players()).filter((p) => !p.hidden);
        const tournament = createTournament(defaultName(), players.map((p) => p.id));
        await store.saveTournament(tournament);
        location.hash = league(`t/${tournament.id}`);
      },
    },
    {
      target: '.match.state-ready',
      text: 'The highlighted games are ready to play. When one finishes, tap the winner’s name and confirm. (Tapped the wrong name? Undo on the game puts it back.)',
      start: async () => void (before = (await current())?.bracket.results.length ?? 0),
      done: async () => ((await current())?.bracket.results.length ?? 0) > before,
      doIt: () =>
        changeIt((t) => {
          const ready = firstReady(t);
          return ready ? { ...t, bracket: recordResult(t.bracket, ready.match.id, ready.players[0]!) } : t;
        }),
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
        const players = await store.players();
        const t = await current();
        if (!t) return;
        // Someone not already in the tournament.
        const name = ['Quinn', 'Rosa', 'Theo', 'Uma'].find((n) => {
          const found = findByName(players, n);
          return !found || !everyone(t).includes(found.id);
        })!;
        const player = findByName(players, name) ?? createPlayer(players, name);
        await store.savePlayer(player);
        await changeIt((latest) => {
          const late = latest.lateLosers ?? [];
          const undo = { label: `Undo adding ${player.name}`, players: latest.players, lateLosers: late };
          const winners = addToWinners(latest.bracket, latest.players, player.id, late);
          if (winners) return { ...latest, players: winners.draw, bracket: winners.bracket, undo };
          const losers = addToLosers(latest.bracket, latest.players, player.id, late);
          return losers ? { ...latest, lateLosers: losers.lateLosers, bracket: losers.bracket, undo } : latest;
        });
      },
    },
    {
      target: () => buttonLabelled('Withdraw a player'),
      text: 'Someone has to leave early? Withdraw a player: their games that haven’t been played go to their opponents.',
      done: async () => ((await current())?.bracket.withdrawn?.length ?? 0) > 0,
      doIt: () =>
        changeIt((t) => {
          const [leaving] = stillIn(t.bracket, everyone(t));
          return leaving ? { ...t, bracket: withdraw(t.bracket, leaving) } : t;
        }),
    },
    {
      target: '.tree',
      text: 'On a real night, tap a player’s name to choose who won each game as it finishes. Here’s one, then the tutorial skips to the end of the tournament.',
      done: async () => {
        const t = await current();
        return !!t && champion(resolve(t.bracket)) !== undefined;
      },
      auto: async () => {
        const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
        await pause(500);
        // One game, shown being tapped (see tapDemo.ts).
        const slot = document.querySelector<HTMLElement>('.match.state-ready .pick-winner');
        const match = slot?.closest<HTMLElement>('.match');
        const matchId = match?.dataset.match;
        // The tapped name's place in its game: the top or bottom player.
        const seat = slot && match ? [...match.querySelectorAll('.slot')].indexOf(slot) : 0;
        if (slot) await showTap(slot);
        if (!tourRunning()) return; // skipped
        const t = await current();
        const ready = t && [...resolve(t.bracket).values()].find((v) => v.match.id === matchId && v.state === 'ready');
        if (ready) {
          const winner = ready.players[seat] ?? ready.players[0]!;
          await changeIt((latest) => ({ ...latest, bracket: recordResult(latest.bracket, ready.match.id, winner) }));
          await pause(700);
        }
        if (!tourRunning()) return;
        // Then everything else at once.
        await changeIt((latest) => {
          let bracket = latest.bracket;
          for (let i = 0; i < 200; i++) {
            const next = [...resolve(bracket).values()].find((v) => v.state === 'ready');
            if (!next) break;
            const [a, b] = next.players as [string, string];
            bracket = recordResult(bracket, next.match.id, Math.random() < 0.5 ? a : b);
          }
          return { ...latest, bracket };
        });
      },
    },
    {
      target: () => buttonLabelled('Finish and lock'),
      text: 'It’s over! When everyone agrees the results are right, tap Finish and lock: it then counts for ratings and can’t be changed by accident (it can be unlocked for 24 hours). Big screen shows the bracket on a TV at the venue, and Share gives a link and QR code for everyone’s phones.',
      done: async () => !!(await current())?.locked,
      doIt: () => changeIt((t) => finish(t)),
    },
    {
      go: '#/choose',
      target: '.request-league',
      text: 'That’s it! To run a real league, request a league code here, and the app’s owner will set it up. The practice league stays here for you to play with, until you reload the page.',
    },
  ];
  runTour('Running a league', steps);
}
