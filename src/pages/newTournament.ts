import { goToLeague, leagueHref } from '../paths';
import { canEdit } from '../account';
import type { PageFactory } from '../app';
import { createPlayers, setHidden, sortByName, type Player, type PlayerId } from '../players';
import { createTournament, defaultName, everyone, nameTaken, startedToday } from '../tournament';
import { choiceDialog } from '../ui/dialog';
import type { Store } from '../store/store';
import { h, replaceChildren } from '../ui/dom';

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
  let showHidden = false;

  const nameInput = h('input', { type: 'text', value: defaultName(), 'aria-label': 'Tournament name' });
  const list = h('div', { class: 'pick-list' });
  const count = h('span', { class: 'muted' });
  const start = h('button', { class: 'primary', type: 'submit' }, 'Start tournament');
  const newName = h('input', { type: 'text', placeholder: 'Someone new? (Ann, Bob, ...)', autocomplete: 'off', 'aria-label': 'New player name' });
  const error = h('p', { class: 'error', role: 'alert' });
  const nameError = h('p', { class: 'error', role: 'alert' });
  nameInput.addEventListener('input', () => (nameError.textContent = ''));

  const update = () => {
    count.textContent = `${chosen.size} chosen`;
    start.disabled = chosen.size < 2;
  };

  const pickBox = (p: Player) =>
    h(
      'label',
      { class: 'pick' },
      h('input', {
        type: 'checkbox',
        checked: chosen.has(p.id),
        onchange: (e: Event) => {
          if ((e.target as HTMLInputElement).checked) chosen.add(p.id);
          else chosen.delete(p.id);
          update();
        },
      }),
      h('span', null, p.name),
    );

  const render = () => {
    const sorted = sortByName(players);
    const active = sorted.filter((p) => !p.hidden);
    // A hidden player who has been picked stays on show, so they can be unpicked.
    const hidden = sorted.filter((p) => p.hidden);
    replaceChildren(
      list,
      active.length === 0 && h('p', { class: 'muted' }, 'Add the players below.'),
      active.map(pickBox),
      hidden.length > 0 &&
        h(
          'div',
          { class: 'pick-hidden' },
          h(
            'button',
            { type: 'button', class: 'link', onclick: () => ((showHidden = !showHidden), render()) },
            `${showHidden ? 'Hide' : 'Show'} hidden players (${hidden.length})`,
          ),
        ),
      hidden.filter((p) => showHidden || chosen.has(p.id)).map(pickBox),
    );
    update();
  };

  const addPlayer = async () => {
    const { created, rejected, problems } = createPlayers(players, newName.value);
    for (const player of created) {
      chosen.add(player.id);
      await store.savePlayer(player);
    }
    // Leave only the names that didn't work in the box, so they can be fixed.
    newName.value = rejected.join(', ');
    error.textContent = problems.join(' ');
  };

  // The box sits inside the tournament form, so Enter would otherwise start
  // the tournament. Make it add the player instead.
  newName.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void addPlayer();
    }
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
    render();
  });

  return {
    el: h(
      'form',
      { class: 'new-tournament', onsubmit: submit },
      h('h1', null, 'New tournament'),
      // The name and Start side by side, so Start is in sight without scrolling.
      h('div', { class: 'new-tournament-head' }, h('label', { class: 'field' }, h('span', null, 'Name'), nameInput), start),
      nameError,
      h(
        'div',
        { class: 'row who' },
        h('h2', null, "Who's playing?"),
        h('button', { type: 'button', class: 'link', onclick: () => (players.filter((p) => !p.hidden).forEach((p) => chosen.add(p.id)), render()) }, 'Everyone'),
        h('button', { type: 'button', class: 'link', onclick: () => (chosen.clear(), render()) }, 'Nobody'),
        h('span', { class: 'spacer' }),
        count,
      ),
      list,
      h(
        'div',
        { class: 'row new-names' },
        newName,
        h('button', { type: 'button', onclick: addPlayer }, 'Add'),
      ),
      error,
      h('p', { class: 'muted' }, 'The draw is random. Late arrivals can still be added after it starts.'),
    ),
    dispose: stop,
  };
};
