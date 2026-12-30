# Code Mixer

Play a game together, change its rules with an AI coding tool, and play your own
version while everyone is still in the room.

```
website/           the public website: plain HTML, CSS and JavaScript
server/            Spring Boot: serves the website and the REST APIs behind it
networking/        TypeScript shared by every game: phones and a TV joining a laptop
family/snowball/   the first game. Other games go in <category>/<game>/
workspace/         what customers get around the games: instructions for their coding agent
tools/             publishing the games, and getting a computer ready to run the server
```

`networking/` runs on the host's laptop and in browsers. `server/` runs online.
A game on home Wi-Fi doesn't need `server/` at all.

## Running

Needs Node 26. The server also needs JDK 25 and MySQL 8.4, set up once as described in
[server/README.md](server/README.md). Maven downloads itself the first time.

| | From | Command |
|---|---|---|
| Install the games | here | `npm install` |
| Snowball | here | `npm run snowball`, or `npm run snowball:demo` with six bots |
| Website and server | here | `npm run server start`, then http://localhost:8088. Also `stop`, `restart` and `log` |

Edits to `website/` show up on reloading the page. To debug the server in IntelliJ, open this
folder; [server/README.md](server/README.md) has the details.

## Checking

| | From | Command |
|---|---|---|
| Networking and games | here | `npm run check` |
| Snowball in real Chrome | `family/snowball/` | `npm run test:e2e` |
| Server | `server/` | `.\mvnw verify` |
