# Cue Ball

A tracker for double-elimination pool tournaments, made for a weekly pub night.
Pick who's playing, get a random draw, and tap the winner's name after each game.

- **Double elimination:** everyone gets two lives. Losers drop into the losers bracket,
  and the winner of that meets the winners-bracket champion in the grand final, with a
  reset match if the losers-bracket player wins the first one.
- **No padding with byes:** each round pairs up as many players as possible. With an odd
  number, one player waits and plays first in the next round, so nobody waits twice in a row.
- **Late arrivals:** add someone after the start. They go into the winners bracket if the
  games they'd change haven't been played, or straight into the losers bracket. Games already
  played never change, and it can be undone.
- **Mix up** the players who haven't played yet, and undo the mix if people had already started.
- **Undo** any result, as long as no later result depends on it.
- **Withdrawals:** a player who leaves early forfeits their remaining games.
- **Finish and lock:** a finished tournament is locked, so nobody changes it by accident. It
  can be unlocked for 24 hours to fix a mistake; after that only the owner can unlock it.
- **Ratings** ([Glicko-2](http://www.glicko.net/glicko/glicko2.pdf)) from every locked tournament.
- **Big screen** view for a TV, a **share link and QR code**, dark mode, and **backups**.

## How to use it

1. **Players:** add everyone who comes along. Type several names at once with commas:
   `Ann, Bob, Cat`. Hide people who stop coming; their results are kept.
2. **New tournament:** tick who's playing tonight and press **Start tournament**.
3. **After each game:** tap the winner's name and confirm. Tapped the wrong one?
   Press **Undo** on that match.
4. **When it's over:** check the standings and press **Finish and lock**. Ratings update
   on the players page.

Match numbers help people find their game: a spot not decided yet says where its player
comes from, such as "Winner of match 3" or "Loser of match 6".

## Saving data

For now everything is saved in the browser of the device running the tournaments, so the
same phone or laptop should be used each week. Use **Download a backup** on the
tournaments page now and then. A backup can be restored on another device.

All saving goes through one interface (`src/store/store.ts`), and logins through another
(`src/account.ts`), so an online backend can be added without changing the rest of the
app. With one, other phones will see the bracket live, and each pub can have its own
login.

## Running it locally

You need [Node.js](https://nodejs.org) 22.12 or newer.

```
npm install
npm run dev
```

Then open the address it prints (usually http://localhost:5173).

## Tests

The tournament logic, ratings, storage and backups have unit tests:

```
npm test
```

## Deploying

Every push to `main` is tested, built and published to GitHub Pages by
`.github/workflows/deploy.yml`. The first time, in the repository's
**Settings > Pages**, set **Source** to **GitHub Actions**. The site appears at
`https://<user>.github.io/<repository>/`.

## Renaming

The name shown in the app is set in one place: `APP_NAME` in `src/config.ts`. Also change
the `<title>` in `index.html`, the `name` in `package.json` and the heading of this README.
The storage key prefix in `src/store/local.ts` and the `app` field in backups
(`src/backup.ts`) must stay `cue-ball`, or saved data and old backups won't be found.

## Ratings

Ratings are never stored. They are worked out from the results of every locked tournament
each time, so the system can be changed (`ratingSystem` in `src/ratings/index.ts`) and
everything recalculated. Each tournament is one Glicko-2 rating period, and its length is
scaled by how many games it had (20 games count as one full period), so missing a small
night counts for less than missing a big one. A rating is marked "new" until 10 games.
