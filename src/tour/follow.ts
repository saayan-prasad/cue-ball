import { EXAMPLE_CODE } from '../example';
import { exampleStore } from './example';
import { leagueHref } from '../paths';
import { runTour, type Step } from './tour';

const league = (path = '') => leagueHref(EXAMPLE_CODE, path);
// The example tournament that's still being played.
const LIVE = 't/example-10';

const findText = (selector: string, text: RegExp) =>
  [...document.querySelectorAll(selector)].find((el) => text.test(el.textContent ?? ''));

/** The tutorial for people who follow a league: where to look, nothing to change. */
export function followTutorial(): void {
  // As it was, so the tournament it shows is there.
  exampleStore()?.reset();
  const steps: Step[] = [
    {
      go: '#/choose',
      target: '.landing form',
      text: 'Every league has a code. Type yours here to open its page; whoever runs your league can tell you it. This tutorial uses a made-up example league.',
    },
    {
      go: league(),
      target: '.tournament-list',
      text: 'This is a league’s page. Tournaments being played are at the top, finished ones below. Tap one to see its bracket.',
    },
    {
      go: league(LIVE),
      target: () => findText('.slot', /(Winner|Loser) of match/),
      text: 'Each box is a game. Spots not decided yet say where the player will come from, such as “Winner of match 3”.',
    },
    {
      target: () => findText('button, a', /^Share/),
      text: 'Share gives a link and a QR code, so anyone can follow on their phone as results come in.',
    },
    {
      target: '.footer button',
      text: 'If something looks wrong, tell the app’s owner here. That’s it! Enter your league’s code on the first page to get started, or keep looking around the example league.',
    },
  ];
  runTour('Following a league', steps, () => exampleStore()?.reset());
}
