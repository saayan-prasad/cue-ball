# Cue Ball

A tracker for double-elimination pool tournaments and games of Killer, made for a weekly
league night. Pick who's playing, get a random draw, and tap the winner's name after each game.

**Try it:** [cueball-tuesdays.web.app](https://cueball-tuesdays.web.app). Choose
**Explore the example league** on the first page to try everything without a code.

**Why:** I've played in several casual pool leagues, and the tournament trackers they used
were either insecure or too complicated for an organiser who isn't technical. Cue Ball keeps
it simple: the organiser taps the winner's name and every phone updates live, while the
server's security rules decide who can change what.

- **Double elimination:** everyone gets two lives. Losers drop into the losers bracket,
  and the winner of that meets the winners-bracket champion in the grand final, with a
  reset match if the losers-bracket player wins the first one.
- **Killer:** everyone takes turns in the same order, starting with 3 lives (or as many as
  chosen). After each shot, tap **Keep**, **Lose** or **Gain**: there's no most, and anyone
  who loses their last life is out. The last player left wins. **Undo** takes back the last shot.
- **No padding with byes:** each round pairs up as many players as possible. With an odd
  number, one player waits and plays first in the next round, so nobody waits twice in a row.
- **Late arrivals:** add someone after the start. They go into the winners bracket if the
  games they'd change haven't been played, or straight into the losers bracket. Games already
  played never change, and it can be undone.
- **Undo** any result, as long as no later result depends on it.
- **Edit players:** until the first result is recorded, the list of players can be changed.
- **Withdrawals:** a player who leaves early forfeits their remaining games.
- **Finish and lock:** a finished tournament is locked, so nobody changes it by accident. It
  can be unlocked for 24 hours to fix a mistake; after that only the owner can unlock it.
- **Ratings** from every locked tournament, separately for each kind:
  [Glicko-2](http://www.glicko.net/glicko/glicko2.pdf) for double elimination, and
  [Weng-Lin](https://jmlr.org/papers/v12/weng11a.html) for Killer.
- **Big screen** view for a TV, a **share link and QR code**, and **backups**.
- **Zoom** a bracket on a phone: pinch it, use − and +, or **Fit** to see all of it at once.
  It opens at full size, with names big enough to read, at the first round with a game to play.
  Scrolling stops at each round, and rounds scrolled past on the left make room: the later
  rounds close up, so they aren't held apart by matches out of sight.
- **Themes:** Grey, Warm grey, Solarized, Catppuccin, Gruvbox, Nord, Rosé Pine, Tokyo Night,
  and, with more contrast, High contrast, GitHub and Dracula,
  each in light and dark or following the phone's setting, from **Change theme** at the bottom of every
  page. Dracula, light or dark as the phone is set, until a phone picks another. Each phone remembers its own; colours are in `src/style.css`, names in `src/ui/theme.ts`.
- **Live on every phone**, for any number of leagues, each opened by its own code.
- **Report a problem** from any page, read only by the owner.
- **Tutorials** for following a league and for running one, and an **example league** where
  anyone can try everything.
- **Request a league** from the code page; the owner approves it in one tap.

## How to use it

1. **Players:** add everyone who comes along. Type several names at once with commas:
   `Ann, Bob, Cat`. Hide people who stop coming; their results are kept.
2. **New tournament:** choose **Double elimination** or **Killer** (and how many lives), tick
   who's playing tonight and press **Start tournament**.
3. **After each game:** tap the winner's name and confirm. Tapped the wrong one?
   Press **Undo** on that match.
4. **When it's over:** check the standings and press **Finish and lock**. Ratings update
   on the players page.

Match numbers help people find their game: a spot not decided yet says where its player
comes from, such as "Winner of match 3" or "Loser of match 6".

## Tutorials and the example league

The first time someone opens the app, it asks whether they'd like a tutorial: one for
**following a league** (where to look) or one for **running a league** (doing it). They can say
no, or skip at any step. A **Website tutorial** button on the code page, the list of
tournaments and every tournament page brings it back.

Everything to tap is a button, not a blue link, so it's easy to see and hit on a phone.

- **The example league** (`#/g/example`) is a made-up league where anyone can try everything,
  as if they ran it, but nothing is saved: reloading the page starts it again. It's part of
  the site (`src/example/league.json`, made by `npm run make:example`), so it costs no
  Firebase reads.
- **The tutorials** start it afresh and use it. The one for running a league starts a
  tournament there and goes through recording a result, late players, withdrawals and
  finishing; each step can be done by the person or with **Do it for me**.

## Leagues, signing in and saving

The live site saves to [Firebase](https://firebase.google.com) (Firestore), so every
phone sees the bracket update live.

- **Leagues:** the site opens on **Enter your league code**. Each league has its own code (such as
  `tuesday-league`), players, tournaments and ratings, and its pages live under
  `#/g/<code>/`, so shared links and QR codes open the right league. A phone remembers the
  last league it opened, and the code page lists the leagues it has opened before (✕ takes one
  off); **Switch league** and **Cue Ball** at the top lead there. Nobody can list the leagues.
- **Anyone** with a league's code or link can run it, without signing in: record and undo
  results, add, rename and withdraw players, start tournaments, and finish and lock them.
  Only the owner can unlock a finished tournament. A player's name can change three times in
  any two weeks (the owner isn't limited), and **Earlier names** on the Players page brings
  an old one back for two weeks after it was changed. Players can be hidden but not deleted.
- **A restricted league** (none yet; set `restricted: true` on its document in Firestore) is
  only changed with its league key or by the owner; everyone else can only look. This is
  the start of a "secure" option for leagues that need it.
- **The owner** signs in with an email and password at `<site>/#/backroom` (`OWNER_PAGE` in
  `src/config.ts`). Nothing links
  there, so others don't see a sign-in (unless a league has a league key). Once signed
  in, **Owner** at the top leads back to it to sign out. The owner can do
  everything in every league: create leagues (**Create a new league** on the code page), set a
  league's venue, record results and unlock any finished tournament.
- **Deleting a league:** **Delete this league**, at the bottom of its Tournaments page, is only
  shown to the owner. It closes the league for everyone straight away but keeps its data for
  90 days (`LEAGUE_KEPT_FOR` in `src/deletedLeagues.ts`), and **Bring back** on the code page
  opens it again. After that, the next time the owner visits the code page it is removed for
  good and its code can be used again.
- **A league key** (optional, off until set up) lets whoever runs a restricted league's nights
  record results. A phone asks for it once and remembers it; signed in with it, **League > Change the
  league key** changes it. It only works for its own league, and it can unlock a tournament for
  24 hours after it is finished.
- **Report a problem**, at the bottom of every page, sends the owner a message with the
  league and page it came from. Only the owner can read them, on **Reports** at the top.
- **Request a league**, on the code page, asks the owner for a league: its name, the code
  wanted, where it plays, and how to reach the person asking. Requests appear on **Reports**,
  where **Approve** creates the league; then let the person know (the app sends no emails).
  A phone can send 5 requests a day, and the server accepts at most 100 a day from everyone
  together, counted in `limits/requests-<day>`. Someone could get round the phone limit by
  clearing their browser, and use up the day's 100; if that ever happens, Firebase
  [App Check](https://firebase.google.com/docs/app-check) can keep out scripts.

A league's code never changes, but where it plays can, so a league can move venues and
keep its history. The server enforces all of this through `firestore.rules`, whatever the app
does. Each phone keeps a copy of a league's results and downloads only what changed since
its last visit, which keeps leagues well within Firebase's free plan.

All saving goes through one interface (`src/backend.ts`, with `src/store/store.ts` for a
league's data) and logins through another (`src/account.ts`), with a browser-only version
of each, so another backend could replace Firebase without changing the rest of the app.
**Download a backup** of a league now and then anyway. Anyone can download one, but only the
owner is offered **Restore from a backup**, as it can replace results. If the league already
has tournaments, it warns what would be overwritten and asks for the league's code.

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
5. Deploy (below), sign in as the owner and create the first league.

### Giving a league a league key

1. **Authentication > Users > Add user:** an email that is only a name, never used for
   mail, such as `tuesday-league@cueball-tuesdays.web.app`, and the league key as its password
   (6 characters or more).
2. **Firestore Database > Data > groups > the league's code:** add a field `keyEmail`
   (string) with that email.

That league's sign-in page then asks for its key. To turn the key off, delete the field. To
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
The storage key prefix in `src/store/local.ts`, league codes and the `app` field in backups
(`src/backup.ts`) must stay `cue-ball`, or saved data and old backups won't be found.

## Ratings

Ratings are never stored. They are worked out from the results of every locked tournament
each time, so the system can be changed (`ratingSystem` in `src/ratings/index.ts`) and
everything recalculated. Each tournament is one Glicko-2 rating period, and its length is
scaled by how many games it had (20 games count as one full period), so missing a small
night counts for less than missing a big one. A rating is marked "new" until 10 games.

Killer has its own ratings (`killerRatingSystem`), because being good at one doesn't make
someone good at the other; the Players page switches between the two. A game of Killer ends
in a finishing order rather than wins and losses, so it's rated with the Weng-Lin system's
Plackett-Luce model (the one OpenSkill uses), made for games where everyone plays at once:
each game is rated once, as a whole. Splitting it into a win over everyone who went out
earlier would count one 8-player game as 28 results and swing ratings far too much. Killer
ratings start at 1500 too, and are marked "new" until 5 games.
