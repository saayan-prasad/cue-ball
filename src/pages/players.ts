import { canEdit } from '../account';
import type { PageFactory } from '../app';
import { computeRatings, ratingSystem } from '../ratings';
import type { Rating } from '../ratings/types';
import { createPlayers, earlierNames, renamePlayer, setHidden, sortByName, type Player } from '../players';
import { h, replaceChildren } from '../ui/dom';
import { choiceDialog, promptDialog } from '../ui/dialog';
import { toast } from '../ui/toast';

export const playersPage: PageFactory = ({ store, accounts }) => {
  const editing = canEdit(accounts.current());
  let players: Player[] = [];
  let showHidden = false;
  let ratings = new Map<string, Rating>();
  let byRating = false;

  const input = h('input', { type: 'text', placeholder: 'Name, or several: Ann, Bob, Cat', autocomplete: 'off', 'aria-label': 'New player name' });
  const error = h('p', { class: 'error', role: 'alert' });
  const list = h('div');

  const add = async (event: SubmitEvent) => {
    event.preventDefault();
    const { created, rejected, problems } = createPlayers(players, input.value);
    for (const player of created) await store.savePlayer(player);
    // Leave only the names that didn't work in the box, so they can be fixed.
    input.value = rejected.join(', ');
    error.textContent = problems.join(' ');
    input.focus();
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
      choices: earlierNames(player).map((p) => ({ value: p.name, label: p.name })),
    });
    if (name !== null) await giveName(player, name);
  };

  const rename = async (player: Player) => {
    const name = await promptDialog({
      title: `Rename ${player.name}`,
      label: 'Name',
      value: player.name,
      confirm: 'Rename',
      check: (value) => {
        try {
          renamePlayer(players, player, value, { unlimited: unlimited() });
          return null;
        } catch (e) {
          return (e as Error).message;
        }
      },
    });
    if (name !== null) await giveName(player, name);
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
      editing &&
        h(
          'button',
          { class: 'link', onclick: () => update(player, (latest) => setHidden(latest, !player.hidden)) },
          player.hidden ? 'Show' : 'Hide',
        ),
    );

  const render = () => {
    const sorted = sortByName(players);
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

  const stopTournaments = store.watchTournaments((tournaments) => {
    ratings = computeRatings(tournaments);
    render();
  });

  const stop = store.watchPlayers((latest) => {
    players = latest;
    render();
  });

  return {
    el: h(
      'section',
      null,
      h('h1', null, 'Players'),
      h(
        'p',
        { class: 'muted' },
        'Everyone who plays in the league. Hide people who have stopped coming: their old results are kept.',
      ),
      editing && h('form', { class: 'row add-player', onsubmit: add }, input, h('button', { class: 'primary' }, 'Add player')),
      error,
      h('div', { class: 'row' }, h('span', { class: 'spacer' }), sortToggle),
      list,
      h(
        'p',
        { class: 'muted small' },
        `Ratings use ${ratingSystem.name} and only count finished (locked) tournaments. `,
        'Everyone starts at 1500. A rating marked “new” is based on fewer than 10 games.',
      ),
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
