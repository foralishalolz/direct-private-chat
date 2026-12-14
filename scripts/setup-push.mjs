import { existsSync, appendFileSync, readFileSync } from 'node:fs';
import { generateVAPIDKeys } from 'web-push';
// Create one local VAPID identity. Never print private material or replace an existing key pair.
const file = '.env.local';
const subject = process.argv[2];
if (!subject || !/^(https:\/\/[^\s/]+(?:\/[^\s]*)?|mailto:[^\s@]+@[^\s@]+)$/.test(subject))
  throw Error('Supply your public HTTPS contact URL or a mailto contact address.');
if (
  process.env.VAPID_PRIVATE_KEY ||
  process.env.VAPID_PUBLIC_KEY ||
  [file, '.env'].some(
    (path) =>
      existsSync(path) && /^VAPID_(?:PRIVATE_KEY|PUBLIC_KEY|SUBJECT)=/m.test(readFileSync(path, 'utf8')),
  )
)
  throw Error('VAPID configuration already exists. Reuse your existing keys.');
const keys = generateVAPIDKeys();
appendFileSync(
  file,
  `\nVAPID_SUBJECT=${subject}\nVAPID_PUBLIC_KEY=${keys.publicKey}\nVAPID_PRIVATE_KEY=${keys.privateKey}\n`,
  { mode: 0o600 },
);
console.log('Saved server-only push configuration to .env.local. Keep this file private.');
