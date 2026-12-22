import bcrypt from 'bcrypt';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

// Asks for a password and prints its hash for the .env file. What you type is
// not shown and not saved anywhere.

const SALT_ROUNDS = 12;
const MIN_LENGTH = 12;

const hidden = new Writable({ write: (_text, _encoding, done) => done() });
const input = createInterface({
  input: process.stdin,
  output: hidden,
  terminal: process.stdin.isTTY,
});

console.log('Type the new password and press Enter. It stays invisible.');
input.once('line', async (password) => {
  input.close();
  // bcrypt reads only the first 72 bytes of a password.
  if (password.length < MIN_LENGTH || Buffer.byteLength(password) > 72) {
    console.error(`Use a password of ${MIN_LENGTH} to 72 characters.`);
    process.exitCode = 1;
    return;
  }

  const hash = await bcrypt.hash(password, SALT_ROUNDS);
  console.log(`\nPut this line in the .env file:\n`);
  console.log(`ADMIN_PASSWORD_HASH='${hash}'`);
  console.log(`\nOn Vercel, use the value without the two ' marks.`);
});
