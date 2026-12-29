import { addToLosers, addToWinners } from '../bracket/late';
import { recordResult, resolve, stillIn, withdraw } from '../bracket/resolve';
import { EXAMPLE_CODE } from '../example';
import { finish, markEnd } from '../lock';
import { leagueHref } from '../paths';
import { createPlayer, createPlayers, findByName } from '../players';
import { createTournament, defaultName, everyone, freeName, isKiller, killerName, shuffled, type BracketTournament } from '../tournament';
import { createKiller, shoot } from '../killer';
import { exampleStore } from './example';
import { buttonLabelled, runTour, type Step } from './tour';

const league = (path = '') => leagueHref(EXAMPLE_CODE, path);

/**
 * The tutorial for running a league, in the example league: the person does
 * each thing themselves, or taps "Do it for me".
 */
export function runTutorial(): void {
  const store = exampleStore();
  if (!store) return;
  store.reset();

  // The tournament the person starts, and counts noted when a step begins.
  let tid = '';
  let before = 0;
  // The game of Killer the tutorial starts.
  let killerId = '';
  // The tutorial's tournament is a double elimination one.
  const current = async (): Promise<BracketTournament | undefined> => {
    const t = tid ? await store.tournament(tid) : undefined;
    return t && !isKiller(t) ? t : undefined;
  };
  // Do it for me changes the example league directly rather than pressing
  // the buttons, so no dialogs flash up and get answered by themselves.
  const changeIt = async (update: (t: BracketTournament) => BracketTournament) => {
    if (tid) await store.updateTournament(tid, (t) => (isKiller(t) ? t : markEnd(update(t))));
  };
  /** Every game still to play, decided at random. */
  const playRest = (t: BracketTournament): BracketTournament => {
    let bracket = t.bracket;
    for (let i = 0; i < 200; i++) {
      const next = [...resolve(bracket).values()].find((v) => v.state === 'ready');
      if (!next) break;
      const [a, b] = next.players as [string, string];
      bracket = recordResult(bracket, next.match.id, Math.random() < 0.5 ? a : b);
    }
    return { ...t, bracket };
  };
  const firstReady = (t: BracketTournament) => [...resolve(t.bracket).values()].find((v) => v.state === 'ready');

  const steps: Step[] = [
    {
      go: league('players'),
      target: '.add-player',
      text: 'This is the example league, where you can try anything: nothing is saved. Let’s run a whole tournament. First, the players: type a name and press Add player. You can add several at once with commas, like: Sam, Toni',
      start: async () => void (before = (await store.players()).length),
      done: async () => (await store.players()).length > before,
      doIt: async () => {
        // Straight into the league, not through the box, so a phone's keyboard doesn't open.
        const { created } = await createPlayers(await store.players(), 'Sam, Toni');
        for (const player of created) await store.savePlayer(player);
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
      target: () => buttonLabelled('Finish and lock'),
      // Skips the rest of the games: tapping a name to choose a winner needs no tutorial.
      start: () => changeIt(playRest),
      text: 'Skipping to the end of the tournament: it’s over! When everyone agrees the results are right, tap Finish and lock: it then counts for ratings and can’t be changed by accident (if something’s wrong, the app’s owner can unlock it). Big screen shows the bracket on a TV at the venue, and Share gives a link and QR code for everyone’s phones.',
      done: async () => !!(await current())?.locked,
      doIt: () => changeIt((t) => finish(t)),
    },
    {
      // Killer, briefly: a game of it ready to play, and one shot to record.
      start: async () => {
        const players = (await store.players()).filter((p) => !p.hidden).map((p) => p.id);
        const playing = (await current()) ? everyone((await current())!) : players;
        const game = createKiller(freeName(killerName(), await store.tournaments()), shuffled(playing).slice(0, 6), 2);
        await store.saveTournament(game);
        killerId = game.id;
        location.hash = league(`t/${game.id}`);
      },
      target: '.killer-actions',
      text: 'There’s also Killer, picked on New tournament: everyone takes turns, each with a few lives, and the last one left wins. Here’s a game: after each shot, tap Keep, Lose (they missed) or Gain for whoever’s turn it is. Record one shot.',
      done: async () => {
        const game = killerId ? await store.tournament(killerId) : undefined;
        return !!game && isKiller(game) && game.shots.length > 0;
      },
      doIt: async () => {
        if (killerId) await store.updateTournament(killerId, (t) => (isKiller(t) ? shoot(t, 'lose', t.shots.length) : t));
      },
    },
    {
      go: '#/choose',
      target: '.request-league',
      text: 'That’s it! To run a real league, request a league code here, and the app’s owner will set it up. The example league is here for you to play with, until you reload the page.',
    },
  ];
  // Afterwards the example league is as it was, not left with the tutorial's tournament.
  runTour('Running a league', steps, () => store.reset());
}
