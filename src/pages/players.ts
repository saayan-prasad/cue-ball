import { canEdit } from '../account';
import type { PageFactory } from '../app';
import { computeKillerRatings, computeRatings, killerRatingSystem, ratingSystem } from '../ratings';
import type { Rating } from '../ratings/types';
import { addedMessage, createPlayers, earlierNames, inLeague, keptIds, keptPlayer, listNames, lookalike, namedAs, renamePlayer, secondTap, setHidden, sortByName, type Player } from '../players';
import { h, replaceChildren } from '../ui/dom';
import { choiceDialog, confirmDialog, promptDialog } from '../ui/dialog';
import { joinedInto, joinPlayers, separatePlayer } from '../join';
import { askLookalike } from '../ui/lookalike';
import { toast } from '../ui/toast';
import type { Tournament } from '../tournament';

export const playersPage: PageFactory = ({ store, accounts }) => {
  const editing = canEdit(accounts.current());
  let players: Player[] = [];
  let tournaments: Tournament[] = [];
  let showHidden = false;
  // Each kind of game has its own ratings; one is shown at a time.
  let bracketRatings = new Map<string, Rating>();
  let killerRatings = new Map<string, Rating>();
  let kind: 'bracket' | 'killer' = 'bracket';
  let ratings = bracketRatings;
  let byRating = false;

  const input = h('input', { type: 'text', placeholder: 'Name, or several: Ann, Bob; Cat', autocomplete: 'off', 'aria-label': 'New player name' });
  const error = h('p', { class: 'error', role: 'alert' });
  // Who was added, so it's clear which names worked.
  const note = h('p', { class: 'added-note', role: 'status' });
  const list = h('div');

  // While names are being added (a question may be open), another Add waits.
  let adding = false;
  // When names were last added: an empty box straight after is the second tap of a double tap.
  let addedAt = 0;
  const add = async (event: SubmitEvent) => {
    event.preventDefault();
    if (adding || secondTap(input.value, addedAt)) return;
    adding = true;
    try {
      const added = await createPlayers(() => players, input.value, (typed, like) => askLookalike(typed, like, () => players));
      if (added.left) return;
      for (const player of added.created) await store.savePlayer(player);
      // Leave only the names that didn't work in the box, so they can be fixed.
      input.value = added.rejected.join(', ');
      const { done, failed } = addedMessage(added);
      note.textContent = done;
      error.textContent = failed;
      addedAt = Date.now();
      input.focus();
    } finally {
      adding = false;
    }
  };

  const update = async (player: Player, change: (latest: Player) => Player) => {
    try {
      await store.updatePlayer(player.id, change);
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const unlimited = () => accounts.current().role === 'owner';

  const giveName = (player: Player, name: string) =>
    update(player, (latest) => renamePlayer(players, latest, name, { unlimited: unlimited() }));

  const bringBack = async (player: Player) => {
    const name = await choiceDialog({
      title: `Earlier names of ${player.name}`,
      message: 'Pick one to go back to it. Earlier names are kept for two weeks.',
      list: true,
      noDefault: true,
      choices: earlierNames(player).map((p) => ({ value: p.name, label: p.name })),
    });
    if (name !== null) await giveName(player, name);
  };

  const others = (player: Player) => players.filter((p) => p.id !== player.id);

  const rename = async (player: Player) => {
    const name = await promptDialog({
      title: `Rename ${player.name}`,
      label: 'Name',
      value: player.name,
      confirm: 'Rename',
      check: (value) => {
        // Another player's name, or one like it ("CÉLINE" when there's a
        // Céline), is asked about next, not refused: they may be one person.
        if (lookalike(players, value, player.id) || namedAs(others(player), value)) return null;
        try {
          renamePlayer(players, player, value, { unlimited: unlimited() });
          return null;
        } catch (e) {
          return (e as Error).message;
        }
      },
    });
    if (name === null) return;
    const like = namedAs(others(player), name) ?? lookalike(players, name, player.id);
    // Not another player, or a name of someone already joined into them (refused there).
    if (!like || keptPlayer(players, like).id === player.id) return giveName(player, name);
    // Céline's name, or "CÉLINE" when there's a Céline: they may be the same person.
    const answer = await askLookalike(name, like, () => others(player));
    if (answer.kind === 'same') await join(player, keptPlayer(players, like));
    else if (answer.kind === 'new') await giveName(player, answer.name);
  };

  /**
   * Joins two players found to be the same person, keeping whichever name is
   * picked (see join.ts). Asks first which name to keep. `other` given: who
   * they are already known to be, as when renaming someone to their name.
   */
  const join = async (player: Player, other?: Player) => {
    if (!other) {
      const pick = await choiceDialog({
        title: `Join ${player.name} with…`,
        message: 'Pick who they really are, when one person has been added twice. Their games are put together, as one player’s.',
        list: true,
        noDefault: true,
        choices: sortByName(inLeague(players).filter((p) => p.id !== player.id)).map((p) => ({
          value: p.id,
          label: p.hidden ? `${p.name} (hidden)` : p.name,
        })),
      });
      other = players.find((p) => p.id === pick);
      if (!other) return;
    }
    // Said straight away, before asking which name to keep.
    try {
      joinPlayers(players, tournaments, player, other);
    } catch (e) {
      return toast((e as Error).message);
    }
    const keep = await choiceDialog({
      title: 'Which name to keep?',
      message: `${player.name} and ${other.name} become one player, under this name. All their games count for them, in old tournaments and ratings. You can separate them again.`,
      noDefault: true,
      choices: [player, other].map((p) => ({ value: p.id, label: p.name })),
    });
    if (keep === null) return;
    const [kept, joined] = keep === player.id ? [player, other] : [other, player];
    try {
      await store.updatePlayer(joined.id, (latest) => joinPlayers(players, tournaments, latest, kept));
      // Still listed if either was: joining a shown player into a hidden one shows them.
      if (kept.hidden && !joined.hidden) await store.updatePlayer(kept.id, (latest) => setHidden(latest, false));
      toast(`Joined ${joined.name} into ${kept.name}.`);
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const separate = async (kept: Player, joined: Player) => {
    const sure = await confirmDialog({
      title: `Separate ${joined.name} from ${kept.name}?`,
      message: `${joined.name} becomes a player of their own again, and their own games count for them, not ${kept.name}.`,
      confirm: 'Separate',
    });
    if (sure) await update(joined, separatePlayer);
  };

  /** Who was joined into this player, and a way to separate them. */
  const alsoKnownAs = (player: Player) => {
    const joined = sortByName(joinedInto(players, player));
    if (joined.length === 0) return null;
    return h(
      'span',
      { class: 'joined-names muted small' },
      `Also played as ${listNames(joined.map((p) => p.name))}`,
      editing && joined.map((j) => h('button', { class: 'link', onclick: () => separate(player, j) }, `Separate ${j.name}`)),
    );
  };

  const row = (player: Player) =>
    h(
      'li',
      { class: 'player-row' },
      h('span', { class: 'player-name' }, player.name),
      h('span', { class: 'spacer' }),
      ratingBadge(ratings.get(player.id)),
      editing && earlierNames(player).length > 0 && h('button', { class: 'link', onclick: () => bringBack(player) }, 'Earlier names'),
      editing && h('button', { class: 'link', onclick: () => rename(player) }, 'Rename'),
      editing && inLeague(players).length > 1 && h('button', { class: 'link', onclick: () => join(player) }, 'Join…'),
      editing &&
        h(
          'button',
          { class: 'link', onclick: () => update(player, (latest) => setHidden(latest, !player.hidden)) },
          player.hidden ? 'Show' : 'Hide',
        ),
      alsoKnownAs(player),
    );

  const render = () => {
    // Someone joined into another player isn't listed: they're that player.
    const sorted = sortByName(inLeague(players));
    if (byRating) sorted.sort((a, b) => (ratings.get(b.id)?.rating ?? -1) - (ratings.get(a.id)?.rating ?? -1));
    const active = sorted.filter((p) => !p.hidden);
    const hidden = sorted.filter((p) => p.hidden);
    replaceChildren(
      list,
      active.length
        ? h('ul', { class: 'player-list card' }, active.map(row))
        : h('p', { class: 'muted' }, 'No players yet. Add everyone who comes along.'),
      hidden.length > 0 &&
        h(
          'div',
          { class: 'hidden-players' },
          h(
            'button',
            { class: 'link', onclick: () => ((showHidden = !showHidden), render()) },
            `${showHidden ? 'Hide' : 'Show'} hidden players (${hidden.length})`,
          ),
          showHidden && h('ul', { class: 'player-list card' }, hidden.map(row)),
        ),
    );
  };

  const sortToggle = h('button', {
    class: 'link',
    onclick: () => {
      byRating = !byRating;
      sortToggle.textContent = byRating ? 'Sort by name' : 'Sort by rating';
      render();
    },
  }, 'Sort by rating');

  const about = h('p', { class: 'muted small' });
  const showKind = (next: typeof kind) => {
    kind = next;
    ratings = kind === 'killer' ? killerRatings : bracketRatings;
    for (const b of kinds.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.kind === kind));
    about.textContent =
      kind === 'killer'
        ? `Killer ratings use ${killerRatingSystem.name}, by the order everyone finished in, and only count finished (locked) games. ` +
          'Everyone starts at 1500. A rating marked “new” is based on fewer than 5 games.'
        : `Double elimination ratings use ${ratingSystem.name} and only count finished (locked) tournaments. ` +
          'Everyone starts at 1500. A rating marked “new” is based on fewer than 10 games.';
    render();
  };
  const kindButton = (value: typeof kind, label: string) =>
    h('button', { class: 'link', 'data-kind': value, onclick: () => showKind(value) }, label);
  const kinds = h(
    'div',
    { class: 'rating-kinds', role: 'group', 'aria-label': 'Ratings for' },
    kindButton('bracket', 'Double elimination'),
    kindButton('killer', 'Killer'),
  );

  // Ratings count someone joined into another player as that player (see join.ts).
  const rate = () => {
    const kept = keptIds(players);
    bracketRatings = computeRatings(tournaments, ratingSystem, kept);
    killerRatings = computeKillerRatings(tournaments, killerRatingSystem, kept);
    showKind(kind);
  };

  const stopTournaments = store.watchTournaments((latest) => {
    tournaments = latest;
    rate();
  });

  const stop = store.watchPlayers((latest) => {
    players = latest;
    rate();
  });

  return {
    el: h(
      'section',
      null,
      h('h1', null, 'Players'),
      h(
        'p',
        { class: 'muted' },
        'Everyone who plays in the league. Hide people who have stopped coming: their old results are kept. ' +
          'Someone added twice? Join the two into one.',
      ),
      editing && h('form', { class: 'row add-player', onsubmit: add }, input, h('button', { class: 'primary' }, 'Add player')),
      note,
      error,
      h('div', { class: 'row' }, kinds, h('span', { class: 'spacer' }), sortToggle),
      list,
      about,
    ),
    dispose: () => {
      stop();
      stopTournaments();
    },
  };
};

function ratingBadge(rating: Rating | undefined): HTMLElement {
  if (!rating) return h('span', { class: 'rating muted', title: 'No finished games yet' }, '—');
  return h(
    'span',
    { class: `rating${rating.provisional ? ' provisional' : ''}`, title: `${rating.games} games` },
    String(Math.round(rating.rating)),
    rating.provisional ? h('span', { class: 'new' }, 'new') : null,
  );
}
