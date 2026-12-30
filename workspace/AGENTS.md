# Code Mixer

A host runs a game from this folder on a laptop connected to a TV. Everyone else joins from
a phone browser on the same Wi-Fi. The person you are helping may be new to coding: use
plain words, make one change at a time, and let them see it working.

## Layout

- `networking/` is shared by every game, and read-only: the server refuses changes to it.
  Don't edit it. If a game needs something different, write it inside the game.
- `family/<game>/` and `my/<game>/` are games. Each is a **separate git repository**, so run
  git commands inside the game's folder. Each has its own AGENTS.md.

## Running

- `npm install` here, once, and again after adding a game or updating.
- `npm start` in a game's folder. Node.js 26 runs the TypeScript directly.

## Updating the shared code

`git pull` here, then `npm install`. Afterwards run `npm run check` in the games.
