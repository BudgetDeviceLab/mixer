# Christmas Snowball Showdown

A multiplayer snowball fight for the living room. A laptop runs the game and
shows it on the TV; everyone else joins by scanning a QR code with their phone.

[AGENTS.md](AGENTS.md) says how it is built, for people and coding agents alike.

## Run it

Runs on macOS and Windows. Needs Node 26 (on a Mac, `nvm use` in the top folder of the
repository picks it up from `.nvmrc`). Run `npm install` in the top
folder first, and these commands from this one.

```sh
npm start        # optimised build, for the real event
npm run dev      # development, reloads as you edit
npm run demo     # the same, starting with six bots
```

The terminal prints two addresses: open the **Television** one on the laptop and
scan the QR code with a phone. The port is 3000, or the next free one if that is
busy.

Some commands below put a setting in front, as in `POINTS_TO_WIN=3 npm run demo`.
In PowerShell, write `$env:POINTS_TO_WIN=3; npm run demo` instead. It then stays set
until you close that window.

## Playing

| | Phone | Computer |
|---|---|---|
| Move | Left thumb, anywhere on the left | WASD or arrow keys |
| Aim | Drag anywhere on the right | Click once, then move the mouse |
| Throw | Snowball button (drag from it to keep aiming) | Click or Space |

The ring turns red when a throw would probably hit. Phones locked to portrait
work too: the game is drawn sideways, so just turn the phone.

On Android the game fills the screen when you start playing. If you leave full
screen, a button in the top right corner brings it back. iPhones don't let web
pages do this; adding the page to the Home Screen from the Share menu has the
same effect.

### Training

The first time someone plays, they practice in a clearing of their own: walk to a
present, aim at a snowman, hit it. It takes about 20 seconds and can be skipped.
**Menu → Practice the controls** on the phone runs it again.

### Rules

There are two sets of rules:

- **Default Rules**: score a point for every hit. The first to 100 wins.
- **Advanced Rules**: start with 100 points and lose one each time you're hit. At
  zero you're out, and watch the rest from above. The last one standing wins.

Everyone in the village plays by the same rules. The first person in picks them,
and later arrivals are told what they are. They can be changed after every win, or
at any time by pressing R on the TV. Changing them starts a new game.

In the Advanced Rules, late arrivals start with full points. Someone whose phone
has been gone for 30 seconds no longer counts as standing. Once only bots are left,
the one with the most points wins, so that nobody has to wait for them.

### Winning

The fight stops, the TV shows a trophy with the winner's face on it, and every
phone says who won and where its owner came. After 20 seconds a **Play again**
button appears on the phones, with the rules to play by. Whoever taps it first
starts a new game. On the TV, R does the same without the wait. Bots can win too.

For a quick look, let the bots fight it out: run `POINTS_TO_WIN=3 npm run demo`, or
`STARTING_POINTS=3 npm run demo` and press R, then 2, on the TV page.

### Faces and costumes

Joining asks for a name, three photos (happy, fierce, shocked) and a costume.
Photos can be retaken, chosen from the phone, or skipped for a cartoon face.

Names, costumes and photos are saved in `data/players.json` on the laptop, so
everyone is recognised after a restart. Git ignores that folder, and nothing is
sent anywhere else. To forget everyone, stop the server and delete the file. To
remove one person's photos, have them choose a cartoon face instead.

A phone is recognised by its browser, so opening the game in a different browser
or a private window counts as a new player.

### Phone menu

The button in the top right corner offers the training, new photos or another
costume, full screen, reloading the page, and leaving the game. Scores are kept
throughout. "I'm someone else" on the welcome screen lets another person use the
same phone.

If something breaks on a phone, or it freezes, the details appear in the terminal
running the server.

### TV menu

Move the mouse and click **Menu**, or use the keys. The village has no bots until
you add some.

| Key | Action |
|---|---|
| F | Fullscreen |
| Q | Enlarge the QR code |
| C | Camera: automatic, whole village, follow the action |
| L | Full leaderboard |
| B / Shift+B | Add / remove a practice bot |
| R | New game: then 1 or 2 for the rules, Y for the same again, or N to carry on |

Bots and new games only work on the computer running the server.

## Settings

Copy `.env.example` to `.env`. Everything is optional.

| Variable | Purpose |
|---|---|
| `PORT` | Port to use. If set and busy, the server stops instead of moving on |
| `PUBLIC_URL` | Address in the QR code. Detected from Wi-Fi if unset |
| `BOTS` | Bots to start with, 0-16 |
| `POINTS_TO_WIN` | Default Rules: points needed to win, 100 if unset |
| `STARTING_POINTS` | Advanced Rules: points to start with, 100 if unset |
| `HTTPS_ENABLED`, `SSL_CERT_PATH`, `SSL_KEY_PATH` | Serve over HTTPS |
| `SSL_CA_PATH` | Intermediate certificates, if in a separate file |
| `SSL_KEY_PASSPHRASE` | Only if the key file has a password |

How the game feels (speeds, cooldown, hit forgiveness, bot skill) is tuned in
`shared/config.ts`, the rules in `shared/rules.ts`; graphics settings are in `client/src/render/quality.ts`.

### HTTPS

Browsers only allow the camera, and keeping the screen awake, on HTTPS pages.

1. Point a DNS name covered by your certificate at the laptop's Wi-Fi address.
2. Put the certificate and private key in `certs/`, which git ignores.
3. Set the variables above, with `PUBLIC_URL` as the full `https://` address
   including the port.

At startup the server warns if that name doesn't lead to this laptop, which happens
whenever you move to a different Wi-Fi network. Update the DNS record to match.

The server checks the files at startup and says what is wrong if, for example,
the key belongs to a different certificate.

## If a phone can't connect

- It must be on the same Wi-Fi as the laptop, not mobile data or a guest network.
- Guest and office networks often stop devices from talking to each other. A
  phone hotspot is a quick way to check.
- If macOS or Windows asks whether Node may accept incoming connections, allow it.
  On Windows, allow it for the kind of network you are on, private or public.
- If the QR code shows the wrong address, set `PUBLIC_URL`.

## If the TV picture is slow

The TV page simplifies its picture until the computer keeps up: first without the
light from the lamps, then less sharp. Every so often it tries a better picture
again. Add `?debug` to the address to see the frame rate and the resolution in use.

Many Windows laptops have two graphics chips, and Chrome may use the slower one. To
change that, open Settings → System → Display → Graphics, add Chrome, choose **High
performance** in its options, and restart Chrome.

## Development

```sh
npm run check      # types and unit tests
npm run test:e2e   # plays the game in real Chrome (must be installed)
```

Handy addresses:

| Address | |
|---|---|
| `/?quick` | Joins straight away with a random name, without training. Every tab is a new player |
| `/?debug` or the `` ` `` key | Frame rate, resolution, ping, player and snowball counts, tick rate |
| `/?colliders` | Outlines of everything solid |

These combine, as in `/?quick&debug`. `debug` and `colliders` also work on `/host`.
