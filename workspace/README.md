# Your Code Mixer folder

```
networking/        shared by every game: gets phones and a TV into the same room
family/snowball/   a game, with its own history. This is the part to change
```

Everything outside the games is shared and read-only. Change anything you like inside a
game: that part is yours.

To start a game, go into its folder and run `npm start`. To get the latest shared code,
run `git pull` in this folder and then `npm install`.
