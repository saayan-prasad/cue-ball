import { goToLeague, leagueHref } from '../paths';
import { canEdit } from '../account';
import type { PageFactory } from '../app';
import { setHidden, type Player, type PlayerId } from '../players';
import { createTournament, defaultName, everyone, nameTaken, startedToday } from '../tournament';
import { choiceDialog } from '../ui/dialog';
import type { Store } from '../store/store';
import { h } from '../ui/dom';
import { playerPicker } from '../ui/playerPicker';

export const newTournamentPage: PageFactory = (ctx, params) => {
  if (!canEdit(ctx.accounts.current())) {
    return {
      el: h(
        'section',
        null,
        h('h1', null, 'New tournament'),
        // Without a league key, only the owner can, and the sign-in page isn't linked.
        ctx.accounts.signIn?.withLeagueKey
          ? [
              h('p', null, 'Sign in with the league key to start a tournament.'),
              h('a', { class: 'button primary', href: leagueHref(ctx.league.code, 'account') }, 'Sign in'),
            ]
          : h('p', null, 'Only whoever runs the league can start a tournament.'),
      ),
    };
  }
  return startTournamentPage(ctx, params);
};

/** Set by New tournament once it has asked about today's tournament, so this page doesn't again. */
let askedBeforeOpening = false;

/**
 * With everyone able to start one, two phones might each start tonight's: if
 * a tournament started today (after `since`, if given) is in progress, offers
 * to open it. 'start' when there's none or they want another anyway; 'open'
 * when they've gone to it; null if they cancelled.
 */
export async function askAboutToday(store: Store, code: string, since?: number): Promise<'start' | 'open' | null> {
  const tonight = startedToday(await store.tournaments());
  if (!tonight || (since !== undefined && tonight.createdAt < since)) return 'start';
  const answer = await choiceDialog({
    title: 'There’s already a tournament in progress today',
    message: `${tonight.name} · ${everyone(tonight).length} players. Open it instead?`,
    list: true,
    choices: [
      { value: 'open', label: 'Open it' },
      { value: 'start', label: 'Start another anyway' },
    ],
  });
  if (answer === 'open') goToLeague(code, `t/${tonight.id}`);
  return answer === 'open' || answer === 'start' ? answer : null;
}

/** New tournament's button: asks about today's tournament first, then opens the page. */
export async function newTournament(store: Store, code: string): Promise<void> {
  if ((await askAboutToday(store, code)) !== 'start') return;
  askedBeforeOpening = true;
  goToLeague(code, 'new');
}

const startTournamentPage: PageFactory = ({ store, league }) => {
  let players: Player[] = [];
  const chosen = new Set<PlayerId>();

  const nameInput = h('input', { type: 'text', value: defaultName(), 'aria-label': 'Tournament name' });
  const start = h('button', { class: 'primary', type: 'submit' }, 'Start tournament');
  const nameError = h('p', { class: 'error', role: 'alert' });
  nameInput.addEventListener('input', () => (nameError.textContent = ''));

  const picker = playerPicker({
    chosen,
    save: (player) => store.savePlayer(player),
    onChange: () => (start.disabled = chosen.size < 2),
  });

  let starting = false;
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (chosen.size < 2 || starting) return;
    starting = true;
    try {
      await startIt();
    } finally {
      starting = false;
    }
  };

  // Asked again at Start only about a tournament started since the question
  // (before this page opened, from New tournament, or here if the page was
  // opened some other way, such as a link).
  let seenAt = Date.now();
  const offerTonights = async (onlyNewer: boolean): Promise<boolean> => {
    const answer = await askAboutToday(store, league.code, onlyNewer ? seenAt : undefined);
    seenAt = Date.now();
    if (answer === 'start') return true;
    if (answer === null && !onlyNewer) goToLeague(league.code);
    return false;
  };
  const askedFirst = askedBeforeOpening;
  askedBeforeOpening = false;
  let alreadyAsked = askedFirst;
  if (!askedFirst) void offerTonights(false).then(() => (alreadyAsked = true));

  const startIt = async () => {
    if (!(await offerTonights(alreadyAsked))) return;
    const name = nameInput.value.trim() || defaultName();
    if (nameTaken(name, await store.tournaments())) {
      nameError.textContent = `There’s already a tournament called “${name}”. Give this one another name.`;
      nameInput.focus();
      nameInput.select();
      return;
    }
    // Someone hidden is playing again, so they're back on the list.
    for (const player of players) {
      if (player.hidden && chosen.has(player.id)) await store.updatePlayer(player.id, (latest) => setHidden(latest, false));
    }
    const tournament = createTournament(name, [...chosen]);
    await store.saveTournament(tournament);
    goToLeague(league.code, `t/${tournament.id}`);
  };

  const stop = store.watchPlayers((latest) => {
    players = latest;
    picker.setPlayers(latest);
  });

  return {
    el: h(
      'form',
      { class: 'new-tournament', onsubmit: submit },
      h('h1', null, 'New tournament'),
      // The name and Start side by side, so Start is in sight without scrolling.
      h('div', { class: 'new-tournament-head' }, h('label', { class: 'field' }, h('span', null, 'Name'), nameInput), start),
      nameError,
      ...picker.el,
      h('p', { class: 'muted' }, 'The draw is random. Late arrivals can still be added after it starts.'),
    ),
    dispose: stop,
  };
};
