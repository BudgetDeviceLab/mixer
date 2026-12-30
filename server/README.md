# Server

Serves the website, the APIs behind it and the customers' git repositories.

## Setting up a computer

1. In the top folder, run `node tools/new-config.mjs`. It writes `config.json` with a new
   database password, and `create-database.sql` to go with it. Git ignores both.
2. Create the databases, giving MySQL's root password when asked:

   ```powershell
   cmd /c '"C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" -u root -p < create-database.sql'
   ```

   Then delete `create-database.sql`.
3. Publish the games. In the top folder:

   ```sh
   npm run publish-games -- "What's new, in plain words"
   ```

   Only committed work is published. Add `--uncommitted` to try something out.

`config.json` also holds the address, port, certificate and two switches:
`log-sign-in-codes` prints sign-in codes here in place of sending them, and
`allow-test-upgrade` shows an Upgrade button that takes no payment. **Turn both off before
real customers arrive.** Environment variables override it.

## Running

For everyday work, from the top folder:

```sh
npm run server start      # or stop, restart, status, log
```

It runs in the background at http://localhost:8088, only for this computer. The log, with
the sign-in codes, is `server/.running/server.log`. To watch it in PowerShell:
`Get-Content server\.running\server.log -Wait`.

### IntelliJ

Open the top folder, which has a `pom.xml` for all of the Java servers, and set the project's
SDK to JDK 25. Three run configurations come with it:

| | |
|---|---|
| Attach to the running server | Debugs the server started above, without restarting it |
| Server (development) | Starts one from IntelliJ. Run `npm run server stop` first |
| Server (for real) | The same, with only `config.json`: HTTPS and the real database |

### For real

`.\mvnw package`, then `java -jar target\codemixer-server-0.1.0.jar`, both from this folder.

Development has a database of its own, `codemixer_dev`. It uses the same repositories unless
`codemixer.repositories` says otherwise.

## Changing the tables

Tables are the classes in `db_model`. In development, Hibernate adds what is missing by
itself. For the real database, write the same change as SQL in
`src/main/resources/db/migration/V2__what_changed.sql`, and so on. The scripts run by
themselves at startup, in order, once each. If the result doesn't match the classes, the
server says what is different and doesn't start.

All dates are UTC.

## Repositories

```
data/repositories/originals/<game>.git                what we publish, shared by everyone
data/repositories/customers/<address>/<game>.git      a customer's own, from their first push
```

A customer uses one address before and after upgrading. Their work is on `main`, and our
updates arrive on `original`. The rules are in `git_server/GitAccessFilter.java` (who can do
what) and `git_server/PushRules.java` (what can be pushed). The setup text is in
`src/main/resources/setup-text.txt`, and the instructions their agent reads are in
`workspace/AGENTS.md` and each game's `AGENTS.md`.

Back up MySQL and `data/repositories` together.
