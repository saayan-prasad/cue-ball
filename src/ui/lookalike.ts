import { cleanName, howItDiffers, newNameProblem, type LookalikeAnswer, type Player } from '../players';
import { choiceDialog, promptDialog } from './dialog';

/**
 * A typed name that only differs from a player's by accents or capitals
 * ("Celine" or "CÉLINE" when there's a Céline): asks whether it's them. If not, asks for a surname or an
 * initial to tell the two apart, such as "Celine M.". Going to another page
 * closes the question and gives 'left'. `players`: everyone, to check the new
 * name against.
 */
export async function askLookalike(typed: string, like: Player, players: () => readonly Player[]): Promise<LookalikeAnswer> {
  const page = location.hash;
  const left = () => location.hash !== page;
  const answer = await choiceDialog({
    title: `${like.name} is already a player. Same person?`,
    message:
      cleanName(typed) === like.name
        ? `There’s already a player called ${like.name}.`
        : `“${cleanName(typed)}” only differs from ${like.name} by ${howItDiffers(typed, like.name)}.`,
    choices: [
      { value: 'same', label: `Yes, ${like.name}` },
      { value: 'other', label: 'No, someone else' },
    ],
  });
  if (left()) return { kind: 'left' };
  if (answer !== 'other') return { kind: answer === 'same' ? 'same' : 'cancel' };
  const name = await promptDialog({
    title: 'Tell them apart',
    message: `Add a surname or an initial, so nobody mixes them up with ${like.name}: for example “${cleanName(typed)} M.”`,
    label: 'Name',
    value: `${cleanName(typed)} `,
    confirm: 'Use this name',
    check: (value) => newNameProblem(players(), value),
  });
  if (left()) return { kind: 'left' };
  return name === null ? { kind: 'cancel' } : { kind: 'new', name };
}
