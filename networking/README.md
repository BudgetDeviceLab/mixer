# Networking

What every game needs to put phones and a TV in the same room. Nothing here may
know about a particular game.

```
host/     runs in Node on the host's laptop
  host.ts       web server, Socket.IO and the QR code
  room.ts       who is connected, reconnecting, and which browser owns which player
  loop.ts       runs a game at a steady rate
  pages.ts      serves a game's pages, through Vite in development
  launch.ts     starts from the command line: port, addresses, stopping
  settings.ts   PORT, PUBLIC_URL, HTTPS and so on
  addresses.ts, ports.ts, tls.ts, names.ts
client/   runs in browsers
  connection.ts the only place that opens a connection to the laptop
  timeline.ts   clock, and showing news slightly in the past
  memory.ts     what a browser remembers between visits
  freshness.ts  notices that a page is out of date
  trouble.ts    reports a phone's errors to the laptop
  fullscreen.ts, keepAwake.ts
shared/   messages every game has
```

A game imports these as `@codemixer/networking/host/room`. `family/snowball/server/app.ts`
shows how they fit together.

## Still inside Snowball

These look reusable, but one game isn't enough to tell what they should look like:

- `client/src/player/prediction.ts`: moving at once and correcting later. It needs the
  game's own movement function.
- `server/people.ts` and `server/photos.ts`: remembering names and selfies, currently
  mixed with costumes.
- Joining, and the TV's special powers, in `server/sockets.ts`.
- `client/src/render/pace.ts`: matching the picture to the graphics chip.
