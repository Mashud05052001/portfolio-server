import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { hashPassword, newPasswordSchema } from './app/utils/password';

// Asks for a password and prints its hash for the .env file. What you type is
// not shown and not saved anywhere.

const hidden = new Writable({ write: (_text, _encoding, done) => done() });
const input = createInterface({
  input: process.stdin,
  output: hidden,
  terminal: process.stdin.isTTY,
});

console.log('Type the new password and press Enter. It stays invisible.');
input.once('line', async (text) => {
  input.close();
  const password = newPasswordSchema.safeParse(text);
  if (!password.success) {
    console.error(`${password.error.issues[0].message}.`);
    process.exitCode = 1;
    return;
  }

  const hash = await hashPassword(password.data);
  console.log(`\nPut this line in the .env file:\n`);
  console.log(`ADMIN_PASSWORD_HASH='${hash}'`);
  console.log(`\nOn Vercel, use the value without the two ' marks.`);
});
