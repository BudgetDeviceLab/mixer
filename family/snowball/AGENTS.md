# Snowball Fight

A first-person snowball fight. README.md explains playing it, settings and what to do when a
phone can't connect.

## Finding your way

- `shared/config.ts`: speeds, cooldown, points, bots. **Start here for most changes.**
- `shared/rules.ts`: the sets of rules to choose from, and how each is won
- `server/game.ts`: the game itself. It decides every throw, hit and score
- `shared/simulation.ts`: moving and throwing. Runs on both the laptop and the phones, and
  they must agree, so never use random numbers or the time in it
- `shared/protocol.ts`: messages between the laptop and the browsers
- `client/src/player/`: the phone. `client/src/host/`: the TV. `client/src/render/`: how it looks

Node runs the TypeScript directly, so don't use enums or constructor parameter properties.

## Making a change

1. Say in a sentence what will be different when they play.
2. Make the change, then run `npm run check`.
3. Restart the game so they can try it. `npm run dev` restarts by itself, and
   `npm run demo` adds six bots, for trying things alone. Don't restart in the middle of a
   game without asking.

## Saving versions

They are learning how developers work, so use git and name what you do as you do it.

- **After every change that works, commit it.** Write the message as something they would
  recognize, such as "Every third snowball splits in three". One idea per commit.
- **For an experiment, make a branch**, such as `idea/giant-snowballs`. If they like it,
  merge it into `main`. If not, go back to `main` and leave the branch.
- **Then `git push`**, which saves it to their Code Mixer account (`git push -u origin <branch>`
  for a new branch). Free accounts can't: git then says that saving online needs a paid
  account. That isn't an error to fix. Mention it once, and don't keep trying.
- To go back, look through `git log --oneline` together, then use `git revert`. Never
  rewrite history: the server refuses it.

Never commit `.env` or the `data/` folder. `data/` holds players' names and photos.

## Getting Code Mixer's updates

`git fetch`, then merge `origin/original` if that branch exists, or `origin/main` if it
doesn't. Their changes come first: when both changed the same thing, explain the choice and
let them make it. Run `npm run check` afterwards.
