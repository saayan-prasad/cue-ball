import { goToLeague, leagueHref } from '../paths';
import { canEdit } from '../account';
import type { PageFactory } from '../app';
import { PICK_TWO, setHidden, type Player, type PlayerId } from '../players';
import { createKiller, livesProblem, MOST_LIVES, START_LIVES } from '../killer';
import { createTournament, defaultName, everyone, freeName, killerName, MAX_TOURNAMENT_NAME, shuffled, startedToday, tournamentNameProblem, type Tournament } from '../tournament';
import { choiceDialog } from '../ui/dialog';
import type { Store } from '../store/store';
import { h } from '../ui/dom';
import { playerPicker } from '../ui/playerPicker';
import { forgetDraft, loadDraft, saveDraft } from '../draft';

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

// The tournament someone in this tab has already said to start another
// alongside, for each league: they aren't asked about it again.
const askedKey = (code: string) => `cue-ball:asked-tonight:${code}`;
function alreadyAsked(code: string, id: string): boolean {
  try {
    return sessionStorage.getItem(askedKey(code)) === id;
  } catch {
    return false;
  }
}
function rememberAsked(code: string, id: string): void {
  try {
    sessionStorage.setItem(askedKey(code), id);
  } catch {
    // asked again next time
  }
}

/**
 * With everyone able to start one, two phones might each start tonight's: if
 * a tournament started tonight (after `since`, if given) is in progress, offers
 * to open it, once: someone who says to start another anyway isn't asked
 * about that one again in this tab. 'start' when there's none or they want
 * another anyway; 'open' when they've gone to it; null if they cancelled.
 */
export async function askAboutToday(store: Store, code: string, since?: number): Promise<'start' | 'open' | null> {
  const tonight = startedToday(await store.tournaments());
  if (!tonight || (since !== undefined && tonight.createdAt < since) || alreadyAsked(code, tonight.id)) return 'start';
  const answer = await choiceDialog({
    title: 'There’s already a tournament in progress tonight',
    message: `${tonight.name} · ${everyone(tonight).length} players. Open it instead?`,
    list: true,
    choices: [
      { value: 'open', label: 'Open it' },
      { value: 'start', label: 'Start another anyway' },
    ],
  });
  if (answer === 'open') goToLeague(code, `t/${tonight.id}`);
  if (answer === 'start') rememberAsked(code, tonight.id);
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
  // As it was left, if someone went to another page and came back.
  const draft = loadDraft(league.code);
  const chosen = new Set<PlayerId>(draft?.chosen);

  // Double elimination, or Killer with a number of lives.
  let kind: 'bracket' | 'killer' = 'bracket';
  // The league's tournaments, so a second one tonight is offered "… · 2".
  let known: Tournament[] = [];
  const suggested = (k = kind) => freeName(k === 'killer' ? killerName() : defaultName(), known);
  /** Still the name the page gave it, not one typed in. */
  const named = () => [defaultName(), killerName(), suggested('bracket'), suggested('killer')].includes(nameInput.value);
  const nameInput = h('input', { type: 'text', value: draft?.name ?? defaultName(), maxlength: MAX_TOURNAMENT_NAME, 'aria-label': 'Tournament name' });
  const livesInput = h('input', { type: 'number', min: 1, max: MOST_LIVES, value: String(START_LIVES), inputmode: 'numeric', 'aria-label': 'Lives each' });
  const livesField = h('label', { class: 'field lives-field', hidden: true }, h('span', null, 'Lives each'), livesInput);
  // Said on the page: the browser's own bubble is easy to miss, and Start then seemed to do nothing.
  const livesError = h('p', { class: 'error', role: 'alert' });
  livesInput.addEventListener('input', () => (livesError.textContent = ''));
  const how = h('p', { class: 'muted' });
  const kindButton = (value: typeof kind, title: string, hint: string) =>
    h(
      'button',
      { type: 'button', class: 'button choice', 'data-kind': value, onclick: () => setKind(value) },
      h('span', { class: 'choice-title' }, title),
      h('span', { class: 'choice-hint' }, hint),
    );
  const kinds = h(
    'div',
    { class: 'kinds', role: 'group', 'aria-label': 'Kind of tournament' },
    kindButton('bracket', 'Double elimination', 'Brackets: lose twice and you’re out'),
    kindButton('killer', 'Killer', 'Everyone takes turns with a few lives; last one left wins'),
  );
  const remember = () => {
    saveDraft(league.code, { chosen: [...chosen], kind, lives: livesInput.value, name: named() ? undefined : nameInput.value });
  };
  nameInput.addEventListener('input', remember);
  livesInput.addEventListener('input', remember);
  const setKind = (next: typeof kind) => {
    // A name still the one it was given follows the kind, so tonight's two needn't share one.
    const given = named();
    kind = next;
    if (given) nameInput.value = suggested();
    for (const b of kinds.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.kind === kind));
    livesField.hidden = kind !== 'killer';
    livesError.textContent = '';
    remember();
    how.textContent =
      kind === 'killer'
        ? 'The order everyone shoots in is random.'
        : 'The draw is random. Late arrivals can still be added after it starts.';
  };
  const start = h('button', { class: 'primary', type: 'submit' }, 'Start tournament');
  // Another under the list, so it's in reach once everyone is ticked.
  const startBelow = h('button', { class: 'primary start-below', type: 'submit' }, 'Start tournament');
  const nameError = h('p', { class: 'error', role: 'alert' });
  nameInput.addEventListener('input', () => (nameError.textContent = ''));
  // Start is never greyed out: with too few players ticked it says why, by each Start.
  const whoError = h('p', { class: 'error', role: 'alert' });
  const whoErrorBelow = h('p', { class: 'error' });

  const picker = playerPicker({
    chosen,
    save: (player) => store.savePlayer(player),
    onChange: () => {
      if (chosen.size >= 2) whoError.textContent = whoErrorBelow.textContent = '';
      remember();
    },
  });

  let starting = false;
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (starting) return;
    const tooFewLives = kind === 'killer' ? livesProblem(livesInput.value) : null;
    if (tooFewLives) {
      livesError.textContent = tooFewLives;
      livesInput.focus();
    }
    if (chosen.size < 2) whoError.textContent = whoErrorBelow.textContent = PICK_TWO;
    if (tooFewLives || chosen.size < 2) return;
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
    // Another may have started meanwhile: a given name moves on to the next free one.
    const given = named();
    known = await store.tournaments();
    if (given || !nameInput.value.trim()) nameInput.value = suggested();
    const name = nameInput.value.trim();
    const problem = tournamentNameProblem(name, known);
    if (problem) {
      nameError.textContent = problem.startsWith('There’s') ? `${problem} Give this one another name.` : problem;
      nameInput.focus();
      nameInput.select();
      return;
    }
    // Someone hidden is playing again, so they're back on the list.
    for (const player of players) {
      if (player.hidden && chosen.has(player.id)) await store.updatePlayer(player.id, (latest) => setHidden(latest, false));
    }
    const lives = Number(livesInput.value);
    const tournament = kind === 'killer' ? createKiller(name, shuffled([...chosen]), lives) : createTournament(name, [...chosen]);
    await store.saveTournament(tournament);
    forgetDraft(league.code);
    goToLeague(league.code, `t/${tournament.id}`);
  };

  if (draft?.lives) livesInput.value = draft.lives;
  setKind(draft?.kind ?? 'bracket');
  void store.tournaments().then((list) => {
    const given = named();
    known = list;
    if (given) nameInput.value = suggested();
  });

  let firstList = true;
  const stop = store.watchPlayers((latest) => {
    players = latest;
    // Someone remembered who has gone since (the example league starts afresh on reload).
    if (firstList) for (const id of chosen) if (!latest.some((p) => p.id === id)) chosen.delete(id);
    firstList = false;
    picker.setPlayers(latest);
  });

  return {
    el: h(
      'form',
      // Checked here, saying why, not by the browser.
      { class: 'new-tournament', onsubmit: submit, novalidate: true },
      h('h1', null, 'New tournament'),
      // The name and Start side by side, so Start is in sight without scrolling.
      h('div', { class: 'new-tournament-head' }, h('label', { class: 'field' }, h('span', null, 'Name'), nameInput), start),
      nameError,
      whoError,
      kinds,
      livesField,
      livesError,
      ...picker.el,
      how,
      whoErrorBelow,
      startBelow,
    ),
    dispose: stop,
  };
};
