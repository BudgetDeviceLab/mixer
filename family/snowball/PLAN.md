# Plan

GAME_SPEC.md says what to build. This file records how it is built, what is done
and what is left, so work can resume in a fresh session.

## Status

**Phase 4, gameplay refinement: training, winning and playing again, and a choice
between two sets of rules are built (the last two at David's request). The rules
await a try-out on real phones.** Phases 1 and 3
have been played on an Android phone. Phase 2 is partly done (costumes were needed
for phase 3). Next: cookies, then sound.

## Design

One Node process serves the pages and runs the game. Node 26 runs TypeScript
directly, so there is no server build step (only erasable syntax is allowed: no
enums or constructor parameter properties). Vite runs inside the same process in
development, so there is a single port.

What isn't particular to this game lives in `networking/` at the top of the repository:
the web server, connections and reconnecting, the game loop, addresses, HTTPS and the
phone's clock. See its README.

```
shared/    Runs on both sides: constants, village layout, collision, movement, protocol
server/    app.ts       puts the game together with the shared networking
           game.ts      the authoritative game; knows nothing about networking
           sockets.ts   sessions, validation, broadcasting
           people.ts    remembers names, costumes and photos in data/players.json
           bots/        pathfinding and behaviour
client/    src/player/  phone: controls, prediction, HUD
             game.ts    first-person play, shared by training and the real game
             training.ts, lessons.ts   the practice area and what to do in it
             register/  joining: name, photos, costume
           src/host/    television: camera director, overlays, menu
           src/game/    the scene shared by both, including the winner's trophy
           src/render/  village, characters, costumes, faces, snow
tests/     game logic, client netcode, real sockets, HTTPS, startup
e2e/       the real thing in Chrome, with touch input
```

### How the networking works

- Simulation runs at 30 ticks/s; state goes out about 20 times/s (~700 bytes for
  15 players).
- Phones send one numbered input per tick. The server and the phone run the same
  `stepPlayer`, so prediction normally matches exactly and corrections only
  happen when something else moved you.
- The throw cooldown is counted in inputs, not time, so both sides agree on it.
- Other players are drawn 120 ms in the past. When judging a throw, the server
  rewinds targets to what the thrower was seeing (at most 350 ms).
- Snowballs are never in the state updates. A throw event and an impact event are
  enough, because everyone computes the same flight path.
- Photos travel to the server with the join message and are downloaded once by
  each screen from `/photos/<id>/`. `PlayerInfo.photos` carries only the id, which
  is a hash, so sending the same photos again changes nothing. They are sent as
  soon as all three are taken, not when joining, so that a page that breaks or is
  reopened in another window doesn't lose them.
- Each built page carries a version. On connecting, a page checks whether the
  server has a newer one and reloads itself, unless someone is choosing photos.
- Phones build the village before asking to join, and act on the answer at once.
  Anything slow in between would lose events, such as someone else arriving.
- `shared/rules.ts` describes each set of rules as data: starting points, what a hit
  gains or costs, and how the game is won. `Game` holds the current set and acts on
  it. To add another, add an entry there, plus any new kind of behaviour to `Game`.
- The first person in picks the rules (`inside` in `sockets.ts` tracks who is
  playing or on the way in). Every page is sent a `rules` message when that changes.
- Someone knocked out stays in the roster but is left out of the state updates, so
  they vanish from every screen. Their body stays where it was for the next game.
- Winning by points is decided in `Game.finish()` on the server, and being the last
  one standing in `Game.lastStanding()`. Until a new game starts,
  the server ignores inputs and phones stop sending them. Both then clear the
  throw cooldown, so they still agree on it afterwards.
- Training never involves the server. It runs the real movement and snowball code
  against `PRACTICE` in `shared/world.ts`, and joins the village when it's over.
- Snapshots must not be sent as `volatile`: Socket.IO then drops them right after
  any other message, which is exactly when the action is.

- The TV page adapts to the graphics chip (`client/src/render/pace.ts`). Browsers let
  unfinished frames queue up, which on a slow chip showed the game 0.6 to 0.9 seconds
  late. So it never has more than two frames waiting, and steps down through
  `DETAILS` until the chip keeps up. Phones don't use this yet.

### Choices that differ from the spec

- There are two sets of rules to choose from (David, 26 December 2026).
- A game ends when someone reaches 100 points (`ROUND` in `shared/config.ts`), and
  any player can start the next one 20 seconds later. The spec wanted endless play
  with resets only by the host, but David asked for this (22 December 2026).
- Photos are saved to disk on the laptop. The spec says memory only, but David
  asked for them to survive restarts (22 December 2026).
- Snowballs fly at 24 m/s (not 20) and leave 5° above the line of sight. Aiming
  straight at someone then works out to about 15 m, which beginners expect.
- Hitboxes are 0.2 m wider than they look.
- On a portrait screen the game is drawn sideways instead of asking for the phone
  to be turned, because many people keep rotation locked.
- Switching apps on a phone leaves the village at once and rejoins on return.

### Things to know

- It has to run on both macOS and Windows. In npm scripts, use options such as
  `--production` (see `server/env.ts`) and not `NAME=value command`, which the
  Windows shell rejects.
- A VPN on Windows can have any name, so `networking/host/addresses.ts` recognises it by its
  missing hardware address.
- Windows ignores the permissions that keep `data/players.json` private on a Mac.
- `tests/world.test.ts` fails if any part of the village becomes sealed off. Run
  it after changing the layout in `shared/world.ts`.
- Vite must keep `configLoader: 'native'`, or `node --watch` restarts endlessly.
- `crypto.randomUUID` and wake lock don't exist on plain HTTP pages.
- Safari's canvas has no blur filter; soft shadows are drawn in layers.
- The face oval is defined in `PHOTO` (`shared/look.ts`). The guide drawn in
  `client/index.html` and the hood openings in `costumes.ts` have to match it.
- `/?quick` skips registration and training.
- `POINTS_TO_WIN=3 npm run demo` shows the trophy within a minute. For the Advanced
  Rules use `STARTING_POINTS=3`, then press R and 2 on the TV page.
- With 100 points, bots take 9 to 10 minutes to finish a game by the Default Rules
  and 11 to 12 by the Advanced, where the first is knocked out after about 9.
- Starting 3D graphics can block a phone for seconds. Show the next page first
  (see `wardrobe.ts`), or the previous one looks frozen and its buttons dead.
- Phones report errors and freezes to the server's terminal
  (`networking/client/trouble.ts`).
- Browser tests build into `dist-test/`, so they can run during a real game.
- Browser tests run two files at a time. Four at once sometimes left Chrome hanging
  on a laptop that was short of memory.
- Full screen has to be requested directly from a tap, so nothing slow may come
  before `enterFullscreen()`.

## Phases

### 1. Playable foundation
- [x] Project structure, single-port server, Socket.IO, shared game state
- [x] Village with collision, movement, snowballs, scoring
- [x] Touch, keyboard and mouse controls
- [x] Spectator view, QR code, leaderboard
- [x] Bots with pathfinding, and a TV menu to add and remove them (none by default)
- [x] Reconnection that keeps identity and score
- [x] Debug overlay, collision view, automated tests
- [ ] Playtest on real iPhones and Android phones

Brought forward because they were cheap or shape everything else: cartoon faces
with three expressions, character animation, first-person mittens, falling snow,
reticle hinting, HTTPS support.

### 2. Visual design
- [x] Six costumes, each in eight colours
- [ ] Chimney smoke
- [ ] Joining wave and richer idle animation
- [x] Automatic quality adjustment on the TV page
- [ ] The same on slow phones
- [ ] Stop streetlights blocking faces in follow shots

### 3. Personalised characters
- [x] HTTPS server support
- [x] HTTPS on snowball.devicegenius.ai (the DNS record has to match the laptop's
      address on whichever Wi-Fi is used)
- [x] Camera capture with oval guide, retake, review and skip
- [x] File picker with drag and zoom when there is no camera
- [x] Photos on characters, the leaderboard and the phone's score
- [x] Costume picker with live preview
- [x] Returning players can jump straight back in
- [x] Full screen on Android
- [x] Phone menu: new photos or costume, full screen, reload, leave
- [x] Players remembered across restarts
- [ ] Try the camera on real iPhones and Android phones

### 4. Gameplay refinement
- [x] Training
- [x] Winning at 100 points: trophy on the TV, results on phones, play again
- [x] Choice of rules, with knockouts in the Advanced Rules
- [ ] Cookies
- [ ] Aim assistance
- [ ] Sound effects and mute (training already chimes: `client/src/player/sounds.ts`)
- [ ] Humorous commentary (statistics are already collected in `PlayerStats`)

### 5. Entertainment and polish
- [ ] Close-ups on funny moments
- [ ] Awards ceremony
- [ ] Music and fireworks
- [ ] Long-running reliability test
- [ ] Optional instant replays
