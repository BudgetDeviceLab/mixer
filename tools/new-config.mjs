/**
 * Gets a computer ready to run the server: writes server/config.json with a new database
 * password, and the SQL that creates the databases to go with it. Git ignores both.
 *
 *     node tools/new-config.mjs
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const server = path.join(root, 'server');
const configFile = path.join(server, 'config.json');
if (existsSync(configFile)) {
  console.error('server/config.json already exists, so nothing was changed.');
  process.exit(1);
}

const password = randomBytes(18).toString('base64url');
const config = JSON.parse(readFileSync(path.join(server, 'config.example.json'), 'utf8'));
config.spring.datasource.password = password;
writeFileSync(configFile, `${JSON.stringify(config, null, 2)}\n`);

// Compares text exactly: MySQL's usual collation treats different email addresses as the same.
const exact = 'character set utf8mb4 collate utf8mb4_0900_bin';
writeFileSync(path.join(server, 'create-database.sql'), `create database codemixer ${exact};
create database codemixer_dev ${exact};
create user 'codemixer'@'localhost' identified by '${password}';
grant all on codemixer.* to 'codemixer'@'localhost';
grant all on codemixer_dev.* to 'codemixer'@'localhost';
`);
console.log('Wrote server/config.json and server/create-database.sql.');

// Browsers need the certificate followed by its intermediates, in one file.
const certs = path.join(root, 'certs');
const files = existsSync(certs) ? readdirSync(certs) : [];
const own = files.find((f) => f.endsWith('.crt') && f !== 'site.crt');
const intermediates = files.find((f) => f.endsWith('.ca-bundle'));
if (own && intermediates) {
  const parts = [own, intermediates].map((f) => readFileSync(path.join(certs, f), 'utf8').trimEnd());
  writeFileSync(path.join(certs, 'site.crt'), `${parts.join('\n')}\n`);
  console.log(`Wrote certs/site.crt from ${own} and ${intermediates}.`);
} else {
  console.log('No .crt and .ca-bundle in certs/, so HTTPS needs setting up in config.json.');
}
