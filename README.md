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
- **Live on every phone**, for any number of pubs, each opened by its own code.
- **Report a problem** from any page, read only by the owner.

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

## Pubs, signing in and saving

The live site saves to [Firebase](https://firebase.google.com) (Firestore), so every
phone sees the bracket update live.

- **Pubs:** the site opens on **Enter your pub code**. Each pub has its own code (such as
  `noiret_pool`), players, tournaments and ratings, and its pages live under
  `#/g/<code>/`, so shared links and QR codes open the right pub. A phone remembers the
  last pub it opened; **Switch pub** asks again. Nobody can list the pubs.
- **Anyone** with a pub's code or link can follow its results without signing in.
- **The owner** signs in with an email and password (**Sign in** at the top), and can do
  everything in every pub: create pubs (**Create a new pub** on the code page), set a
  pub's name, record results and unlock any finished tournament.
- **A pub key** (optional, off until set up) lets whoever runs that pub's nights record
  results. A phone asks for it once and remembers it; signed in with it, **Pub > Change the
  pub key** changes it. It only works for its own pub, and it can unlock a tournament for
  24 hours after it is finished.
- **Report a problem**, at the bottom of every page, sends the owner a message with the
  pub and page it came from. Only the owner can read them, on **Reports** at the top.

A pub's code never changes, but its name does, so a group can move pubs and keep its
history. The server enforces all of this through `firestore.rules`, whatever the app
does. Each phone keeps a copy of a pub's results and downloads only what changed since
its last visit, which keeps pubs well within Firebase's free plan.

All saving goes through one interface (`src/backend.ts`, with `src/store/store.ts` for a
pub's data) and logins through another (`src/account.ts`), with a browser-only version
of each, so another backend could replace Firebase without changing the rest of the app.
**Download a backup** of a pub now and then anyway.

## Running it locally

You need [Node.js](https://nodejs.org) 22.12 or newer.

```
npm install
npm run dev
```

Then open the address it prints (usually http://localhost:5173). This saves in the
browser only, so trying things out never touches the real results. To use the live
Firebase data instead, run `npm run dev:online`.

## Tests

The tournament logic, ratings, storage and backups have unit tests:

```
npm test
```

The security rules and the Firebase storage are tested on Firebase's emulator, which
needs Java 21 or newer. It runs on a made-up project, never the live one:

```
npm run test:emulator
```

GitHub runs both on every push (`.github/workflows/ci.yml`).

## Firebase setup (once)

1. Create a project at [console.firebase.google.com](https://console.firebase.google.com)
   on the free Spark plan, and register a web app. Put its settings in `FIREBASE` in
   `src/config.ts`, and the project id in `.firebaserc`.
2. **Authentication > Sign-in method:** turn on **Email/Password**. Then, under
   **Settings > User actions**, untick **Enable create (sign-up)**, so nobody can make
   their own account.
3. **Authentication > Users:** add the owner, with a real email so **Forgot password?**
   works. Put the owner's **User UID** in `OWNER_UID` in `src/config.ts` and in
   `firestore.rules`.
4. **Firestore Database:** create one (Standard edition, production mode), in a location
   near where the games are played.
5. Deploy (below), sign in as the owner and create the first pub.

### Giving a pub a pub key

1. **Authentication > Users > Add user:** an email that is only a name, never used for
   mail, such as `noiret_pool@cueball-tuesdays.web.app`, and the pub key as its password
   (6 characters or more).
2. **Firestore Database > Data > groups > the pub's code:** add a field `pubEmail`
   (string) with that email.

That pub's sign-in page then asks for its key. To turn the key off, delete the field. To
reset a forgotten key, delete the user and add it again with the same email.

## Deploying

Log in once with the Google account that owns the Firebase project:

```
npx firebase login
```

Then, whenever there's something new to publish:

```
npm run deploy
```

It runs the tests, builds the site and publishes it together with the security rules.
The site appears at `https://<project-id>.web.app`. To use your own domain, add it under
**Hosting** in the Firebase console.

## Renaming

The name shown in the app is set in one place: `APP_NAME` in `src/config.ts`. Also change
the `<title>` in `index.html`, the `name` in `package.json` and the heading of this README.
The storage key prefix in `src/store/local.ts`, pub codes and the `app` field in backups
(`src/backup.ts`) must stay `cue-ball`, or saved data and old backups won't be found.

## Ratings

Ratings are never stored. They are worked out from the results of every locked tournament
each time, so the system can be changed (`ratingSystem` in `src/ratings/index.ts`) and
everything recalculated. Each tournament is one Glicko-2 rating period, and its length is
scaled by how many games it had (20 games count as one full period), so missing a small
night counts for less than missing a big one. A rating is marked "new" until 10 games.
