import type { PageFactory } from '../app';
import { createPlayers, nameProblem, renamePlayer, setHidden, sortByName, type Player } from '../players';
import { h, replaceChildren } from '../ui/dom';
import { promptDialog } from '../ui/dialog';

export const playersPage: PageFactory = ({ store }) => {
  let players: Player[] = [];
  let showHidden = false;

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

  const rename = async (player: Player) => {
    const name = await promptDialog({
      title: `Rename ${player.name}`,
      label: 'Name',
      value: player.name,
      confirm: 'Rename',
      check: (value) => nameProblem(players, value, player.id),
    });
    if (name !== null) await store.savePlayer(renamePlayer(players, player, name));
  };

  const row = (player: Player) =>
    h(
      'li',
      { class: 'player-row' },
      h('span', { class: 'player-name' }, player.name),
      h('span', { class: 'spacer' }),
      h('button', { class: 'link', onclick: () => rename(player) }, 'Rename'),
      h(
        'button',
        { class: 'link', onclick: () => store.savePlayer(setHidden(player, !player.hidden)) },
        player.hidden ? 'Show' : 'Hide',
      ),
    );

  const render = () => {
    const sorted = sortByName(players);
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
        'Everyone who plays at the pub. Hide people who have stopped coming: their old results are kept.',
      ),
      h('form', { class: 'row add-player', onsubmit: add }, input, h('button', { class: 'primary' }, 'Add player')),
      error,
      list,
    ),
    dispose: stop,
  };
};
