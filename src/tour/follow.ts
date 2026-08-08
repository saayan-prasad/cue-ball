import { EXAMPLE_CODE } from '../example';
import { leagueHref } from '../paths';
import { runTour, type Step } from './tour';

const league = (path = '') => leagueHref(EXAMPLE_CODE, path);
// The example tournament that's still being played.
const LIVE = 't/example-10';

const findText = (selector: string, text: RegExp) =>
  [...document.querySelectorAll(selector)].find((el) => text.test(el.textContent ?? ''));

/** The tutorial for people who follow a league: where to look, nothing to change. */
export function followTutorial(): void {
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
      target: '.match.state-ready',
      text: 'Each box is a game. The highlighted ones are ready to be played now.',
    },
    {
      target: () => findText('.slot', /(Winner|Loser) of match/),
      text: 'Spots not decided yet say where the player will come from, such as “Winner of match 3”.',
    },
    {
      target: () => findText('.side-title', /Losers bracket/),
      text: 'It’s double elimination: lose once and you drop into the losers bracket, lose twice and you’re out. The winners of both brackets meet in the grand final.',
    },
    {
      target: () => findText('button, a', /^Big screen/),
      text: 'Big screen shows the bracket on a TV. Share gives a link and a QR code, so anyone can follow on their phone as results come in.',
    },
    {
      go: league('players'),
      target: '.player-list',
      text: 'Everyone in the league has a rating, which changes after each finished tournament. Everyone starts at 1500.',
    },
    {
      target: '.footer button',
      text: 'If something looks wrong, tell the app’s owner here.',
    },
    {
      go: '#/choose',
      target: '.landing form',
      text: 'That’s it! Enter your league’s code to get started, or keep looking around the example league.',
    },
  ];
  runTour('Following a league', steps);
}
