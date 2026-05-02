import type { PageFactory } from '../app';
import { createPlayers, sortByName, type Player, type PlayerId } from '../players';
import { navigate } from '../router';
import { createTournament, defaultName } from '../tournament';
import { h, replaceChildren } from '../ui/dom';

export const newTournamentPage: PageFactory = ({ store }) => {
  let players: Player[] = [];
  const chosen = new Set<PlayerId>();

  const nameInput = h('input', { type: 'text', value: defaultName(), 'aria-label': 'Tournament name' });
  const list = h('div', { class: 'pick-list' });
  const count = h('span', { class: 'muted' });
  const start = h('button', { class: 'primary', type: 'submit' }, 'Start tournament');
  const newName = h('input', { type: 'text', placeholder: 'Someone new? (Ann, Bob, ...)', autocomplete: 'off', 'aria-label': 'New player name' });
  const error = h('p', { class: 'error', role: 'alert' });

  const update = () => {
    count.textContent = `${chosen.size} chosen`;
    start.disabled = chosen.size < 2;
  };

  const render = () => {
    const active = sortByName(players.filter((p) => !p.hidden));
    replaceChildren(
      list,
      active.length === 0 && h('p', { class: 'muted' }, 'Add the players below.'),
      active.map((p) =>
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
        ),
      ),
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

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (chosen.size < 2) return;
    const tournament = createTournament(nameInput.value, [...chosen]);
    await store.saveTournament(tournament);
    navigate(`t/${tournament.id}`);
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
      h('label', { class: 'field' }, h('span', null, 'Name'), nameInput),
      h('h2', null, "Who's playing?"),
      h(
        'div',
        { class: 'row' },
        h('button', { type: 'button', class: 'link', onclick: () => (players.filter((p) => !p.hidden).forEach((p) => chosen.add(p.id)), render()) }, 'Everyone'),
        h('button', { type: 'button', class: 'link', onclick: () => (chosen.clear(), render()) }, 'Nobody'),
        h('span', { class: 'spacer' }),
        count,
      ),
      list,
      h(
        'div',
        { class: 'row' },
        newName,
        h('button', { type: 'button', onclick: addPlayer }, 'Add'),
      ),
      error,
      h('p', { class: 'muted' }, 'The draw is random. Late arrivals can still be added after it starts.'),
      h('div', { class: 'row' }, start),
    ),
    dispose: stop,
  };
};
