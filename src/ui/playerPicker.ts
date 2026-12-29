import { addedMessage, createPlayers, inLeague, keptIds, secondTap, sortByName, type Player, type PlayerId } from '../players';
import { h, replaceChildren } from './dom';
import { askLookalike } from './lookalike';

/**
 * "Who's playing?": a box to tick for each player in the league, and a place
 * to add someone new. `chosen` is kept up to date as boxes are ticked.
 */
export function playerPicker(options: {
  chosen: Set<PlayerId>;
  /** Saves someone new, who is then playing too. */
  save: (player: Player) => Promise<void>;
  onChange: () => void;
}): { el: HTMLElement[]; setPlayers: (players: Player[]) => void } {
  const { chosen, save, onChange } = options;
  let players: Player[] = [];
  let showHidden = false;

  const list = h('div', { class: 'pick-list' });
  const count = h('span', { class: 'muted' });
  const newName = h('input', { type: 'text', placeholder: 'Someone new? (Ann, Bob, ...)', autocomplete: 'off', 'aria-label': 'New player name' });
  const error = h('p', { class: 'error', role: 'alert' });
  const note = h('p', { class: 'added-note', role: 'status' });

  const update = () => {
    count.textContent = `${chosen.size} chosen`;
    onChange();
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
    // Someone joined into another player isn't listed: they're that player (see join.ts).
    const sorted = sortByName(inLeague(players));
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

  // While names are being added (a question may be open), another Add waits.
  let adding = false;
  // When names were last added: an empty box straight after is the second tap of a double tap.
  let addedAt = 0;
  const addPlayer = async () => {
    if (adding || secondTap(newName.value, addedAt)) return;
    adding = true;
    try {
      const added = await createPlayers(() => players, newName.value, (typed, like) => askLookalike(typed, like, () => players));
      if (added.left) return;
      for (const player of added.created) {
        chosen.add(player.id);
        await save(player);
      }
      // Typed the name of someone already in the league: they're playing, so tick them.
      for (const player of added.existing) chosen.add(player.id);
      if (added.existing.length > 0) render();
      // Leave only the names that didn't work in the box, so they can be fixed.
      newName.value = added.rejected.join(', ');
      const { done, failed } = addedMessage(added, { ticking: true });
      note.textContent = done;
      error.textContent = failed;
      addedAt = Date.now();
    } finally {
      adding = false;
    }
  };

  // The box sits inside a form, so Enter would otherwise submit it. Make it
  // add the player instead.
  newName.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void addPlayer();
    }
  });

  return {
    el: [
      h(
        'div',
        { class: 'row who' },
        h('h2', null, "Who's playing?"),
        h('button', { type: 'button', class: 'link', onclick: () => (inLeague(players).filter((p) => !p.hidden).forEach((p) => chosen.add(p.id)), render()) }, 'Everyone'),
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
      note,
      error,
    ],
    setPlayers: (latest) => {
      players = latest;
      // Someone ticked who has since been joined into another player: tick that player instead.
      const kept = keptIds(latest);
      for (const id of [...chosen]) {
        if (kept(id) !== id) {
          chosen.delete(id);
          chosen.add(kept(id));
        }
      }
      render();
    },
  };
}
