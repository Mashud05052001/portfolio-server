import { backups, emails, images, mail } from './setup';
import assert from 'node:assert/strict';
import { Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../src/app';
import config from '../src/app/config';
import { contentTypes } from '../src/app/modules/content/contentTypes';
import { prepare } from '../src/app/utils/prepare';

// Needs MongoDB on this computer. It uses its own database and deletes it.

const PNG = Buffer.from('89504e470d0a1a0a00000000', 'hex');
const PDF = Buffer.from('%PDF-1.7 test');

type TRequest = {
  token?: string;
  body?: unknown;
  file?: Buffer;
  cookie?: string;
  ip?: string;
};

let server: Server;
let baseUrl: string;
let token: string;

// A new address for each request, so the request limit isn't reached.
let lastIp = 0;
const getNewIp = () => `10.0.${lastIp >> 8}.${lastIp++ & 255}`;

const send = async (
  method: string,
  path: string,
  { token, body, file, cookie, ip = getNewIp() }: TRequest = {},
) => {
  const headers: Record<string, string> = {
    'x-proxy-secret': 'p'.repeat(32),
    'x-client-ip': ip,
  };
  if (token) headers.authorization = `Bearer ${token}`;
  if (cookie) headers.cookie = cookie;

  let payload: BodyInit | undefined;
  if (file) {
    payload = new FormData();
    payload.append('file', new Blob([new Uint8Array(file)]), 'file');
    if (body) payload.append('data', JSON.stringify(body));
  } else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = typeof body === 'string' ? body : JSON.stringify(body);
  }

  const response = await fetch(baseUrl + path, {
    method,
    headers,
    body: payload,
  });
  const json = await response
    .clone()
    .json()
    .catch(() => null);
  return { status: response.status, data: json?.data, json, response };
};

const getCookie = (response: Response, name: string) =>
  response.headers.getSetCookie().find((text) => text.startsWith(`${name}=`)) ??
  '';

/** The first step of a login, which sends the code. */
const startLogin = (
  password: string,
  ip?: string,
  email = 'admin@test.com',
  cookie?: string,
) => send('POST', '/auth/login', { body: { email, password }, ip, cookie });

const confirmLogin = (cookie: string, code: string) =>
  send('POST', '/auth/login/confirm', { cookie, body: { code } });

/** Starts a login and returns what the second step needs. */
const getCode = async (...args: Parameters<typeof startLogin>) => {
  const started = await startLogin(...args);
  if (started.status !== 200) return { started, cookie: '', code: '' };

  const [cookie] = getCookie(started.response, 'waitingLogin').split(';');
  const [code] = emails.at(-1)?.subject.match(/^\d{6}/) ?? [''];
  return { started, cookie, code };
};

/** Both steps, or only the first one when it is refused. */
const login = async (...args: Parameters<typeof startLogin>) => {
  const { started, cookie, code } = await getCode(...args);
  return started.status === 200 ? confirmLogin(cookie, code) : started;
};

before(async () => {
  await mongoose.connect(config.databaseUrl);
  await mongoose.connection.dropDatabase();
  // Accounts of another app, in case the database address is wrong.
  await mongoose.connection.collection('users').insertMany([{}, {}]);
  await mongoose.disconnect();
  await prepare();
  server = app.listen(0);
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  token = (await login('first-password')).data.accessToken;
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  server.closeAllConnections();
  server.close();
});

const activity = {
  title: 'Title',
  organization: 'Organization',
  period: '2026',
  description: 'Description',
};
const pipeline = {
  streams: [
    { signal: 'visual', input: 'Video', encoder: 'CLIP' },
    { signal: 'audio', input: 'Audio', encoder: 'Whisper' },
  ],
  encoderNote: 'Note',
  fusion: 'Fusion',
  fusionNote: 'Note',
  output: 'Output',
  outputNote: 'Note',
};

/** One complete example of every kind of content. */
const examples: Record<string, Record<string, unknown>> = {
  project: {
    title: 'Plant Pals',
    overview: 'Overview',
    description: '<p>Description</p>',
    tech: ['React'],
    live: 'https://example.com',
    githubClient: 'https://github.com/example',
    githubServer: '',
  },
  blog: {
    title: 'A post',
    category: 'Research',
    overview: 'Overview',
    description: '<p>Description</p>',
  },
  research: {
    title: 'TRICON-AV',
    label: 'Thesis',
    venue: 'ICCIT',
    status: 'Accepted',
    period: '2026',
    points: ['Point'],
    metrics: [{ value: '99%', label: 'Accuracy' }],
    tech: ['PyTorch'],
    pipeline,
  },
  'skill-group': {
    title: 'Frontend',
    skills: [
      { name: 'React', image: '/icons/react.svg' },
      { name: 'Zod' },
      { name: 'Other', image: 'https://example.com/icon.png' },
    ],
  },
  education: {
    course: 'B.Sc.',
    institution: 'SEC',
    period: '2022 - 2026',
    result: '3.85',
    details: '',
  },
  experience: {
    designation: 'Developer',
    company: 'Company',
    period: '2026',
    technologies: ['React'],
  },
  award: { ...activity, highlight: '48th' },
  leadership: activity,
  language: { name: 'Bangla', level: 'Native' },
};

const profile = {
  name: 'Mashudur Rahman Mahi',
  headline: 'Developer',
  buildsLead: 'I build',
  builds: ['web apps'],
  intro: 'Intro',
  workButton: 'See my work',
  resumeButton: 'Download resume',
  stats: [{ value: '3.85', label: 'CGPA' }],
  about: ['Paragraph'],
  highlights: [{ icon: 'research', title: 'AI', description: 'Text' }],
  email: 'me@example.com',
  phone: '',
  location: 'Sylhet',
  github: 'https://github.com/example',
  linkedin: '',
};

/** The first session ends in a test, so later ones start their own. */
const getToken = async () => {
  await mongoose.connection
    .collection<{ _id: string }>('ratelimits')
    .deleteOne({ _id: 'login-all' });
  return (await login('first-password')).data.accessToken as string;
};

const assertHas = (actual: object, expected: object) =>
  assert.deepEqual({ ...actual, ...expected }, actual);

test('every kind of content has an example here', () => {
  assert.deepEqual(
    Object.keys(examples).sort(),
    Object.keys(contentTypes).sort(),
  );
});

for (const [path, example] of Object.entries(examples)) {
  const file = contentTypes[path].hasImage ? PNG : undefined;
  const [firstField] = Object.keys(example);

  test(`${path}: create, edit, reorder, delete and restore`, async () => {
    const url = `/${path}`;
    const items = [];
    for (let i = 0; i < 3; i++) {
      const { status, data } = await send('POST', url, {
        token,
        body: example,
        file,
      });
      assert.equal(status, 200);
      assertHas(data, example);
      items.push(data);
    }
    const [a, b, c] = items.map((item) => item._id);
    const getIds = async () =>
      (await send('GET', `${url}?limit=100`)).data.data.map(
        (item: { _id: string }) => item._id,
      );
    assert.deepEqual(await getIds(), [a, b, c]);

    const edited = await send('PATCH', `${url}/${a}`, {
      token,
      body: { [firstField]: 'Changed', isDeleted: true, order: 99, slug: 'x' },
    });
    assertHas(edited.data, {
      ...example,
      [firstField]: 'Changed',
      isDeleted: false,
      order: 1,
    });
    assert.equal(edited.data.slug, items[0].slug);

    const reorder = (ids: string[]) =>
      send('PATCH', `${url}/order`, { token, body: { ids } });
    assert.equal((await reorder([c, a, b])).status, 200);
    assert.equal((await reorder([a, b])).status, 409);
    assert.equal((await reorder([a, a, b])).status, 409);
    assert.deepEqual(await getIds(), [c, a, b]);

    assert.equal((await send('DELETE', `${url}/${c}`, { token })).status, 200);
    assert.deepEqual(await getIds(), [a, b]);
    assert.equal((await send('GET', `${url}/${c}`)).status, 404);
    assert.equal((await send('GET', `${url}?isDeleted=true`)).status, 401);
    const deleted = await send('GET', `${url}?isDeleted=true`, { token });
    assert.equal(deleted.data.data.length, 1);

    await send('PATCH', `${url}/${c}/restore`, { token });
    assert.deepEqual(await getIds(), [a, b, c]);

    const extra = await send('POST', url, { token, body: example, file });
    const forever = `${url}/${extra.data._id}/forever`;
    assert.equal((await send('DELETE', forever)).status, 401);
    assert.equal((await send('DELETE', forever, { token })).status, 400);
    await send('DELETE', `${url}/${extra.data._id}`, { token });
    assert.equal((await send('DELETE', forever, { token })).status, 200);
    assert.equal((await send('DELETE', forever, { token })).status, 404);
    assert.deepEqual(await getIds(), [a, b, c]);
  });

  test(`${path}: refuses strangers and incomplete content`, async () => {
    const { data } = await send('GET', `/${path}`);
    const url = `/${path}/${data.data[0]._id}`;

    assert.equal(
      (await send('POST', `/${path}`, { body: example })).status,
      401,
    );
    assert.equal((await send('PATCH', url, { body: example })).status, 401);
    assert.equal((await send('DELETE', url)).status, 401);
    assert.equal(
      (await send('PATCH', `/${path}/order`, { body: { ids: [] } })).status,
      401,
    );
    assert.equal(
      (await send('POST', `/${path}`, { token, body: {}, file })).status,
      400,
    );
    assert.equal(
      (await send('PATCH', url, { token, body: { [firstField]: ' ' } })).status,
      400,
    );
    assert.equal((await send('PATCH', url, { token, body: {} })).status, 400);
  });
}

test('pages get an address from their title', async () => {
  const { data } = await send('GET', '/project');
  const slugs = data.data.map((item: { slug: string }) => item.slug);
  assert.deepEqual(slugs.sort(), [
    'plant-pals',
    'plant-pals-2',
    'plant-pals-3',
  ]);
});

test('images are checked first, and replaced ones stay for the backups', async () => {
  const { data } = await send('GET', '/project');
  const [item] = data.data;
  const url = `/project/${item._id}`;
  const uploadedBefore = images.uploaded;

  const fake = await send('PATCH', url, { token, file: Buffer.from('<html>') });
  assert.equal(fake.status, 400);
  const large = Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024)]);
  assert.equal((await send('PATCH', url, { token, file: large })).status, 413);
  const missing = await send('POST', '/project', {
    token,
    body: examples.project,
  });
  assert.equal(missing.status, 400);
  assert.equal(images.uploaded, uploadedBefore);

  const changed = await send('PATCH', url, { token, file: PNG });
  assert.notEqual(changed.data.image, item.image);
  assert.deepEqual(images.deleted, []);
});

test('unsafe links and icons are refused', async () => {
  const unsafe = 'javascript:alert(1)';
  const project = await send('POST', '/project', {
    token,
    body: { ...examples.project, live: unsafe },
    file: PNG,
  });
  const skills = await send('POST', '/skill-group', {
    token,
    body: { title: 'Title', skills: [{ name: 'Name', image: unsafe }] },
  });
  assert.equal(project.status, 400);
  assert.equal(skills.status, 400);
});

test('the profile, photo and resume can be changed', async () => {
  assert.equal((await send('GET', '/profile')).status, 404);
  assert.equal(
    (await send('PATCH', '/profile', { token, body: { name: 'Name' } })).status,
    400,
  );
  assert.equal(
    (await send('PATCH', '/profile', { body: profile })).status,
    401,
  );

  const saved = await send('PATCH', '/profile', { token, body: profile });
  assertHas(saved.data, profile);
  await send('PATCH', '/profile', {
    token,
    body: { headline: 'New', stats: [] },
  });
  const { data } = await send('GET', '/profile');
  assertHas(data, { ...profile, headline: 'New', stats: [] });

  const photo = await send('PUT', '/profile/photo', { token, file: PNG });
  assert.match(photo.data.photo, /^https:/);

  assert.equal((await send('GET', '/profile/resume')).status, 404);
  assert.equal(
    (await send('PUT', '/profile/resume', { token, file: PNG })).status,
    400,
  );
  assert.equal(
    (await send('PUT', '/profile/resume', { file: PDF })).status,
    401,
  );
  await send('PUT', '/profile/resume', { token, file: PDF });
  const { response } = await send('GET', '/profile/resume');
  assert.equal(response.headers.get('content-type'), 'application/pdf');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), PDF);
});

test('sections can be reordered, renamed and hidden', async () => {
  const { data } = await send('GET', '/section');
  const changed = data
    .toReversed()
    .map((section: { id: string }) =>
      section.id === 'awards'
        ? { ...section, title: 'Prizes', isVisible: false }
        : section,
    );

  assert.equal((await send('PUT', '/section', { body: changed })).status, 401);
  assert.equal(
    (await send('PUT', '/section', { token, body: [changed[0], changed[0]] }))
      .status,
    400,
  );
  const saved = await send('PUT', '/section', { token, body: changed });
  assert.deepEqual(saved.data, changed);
});

test('the website gets everything in one request', async () => {
  const { data } = await send('GET', '/content');
  assert.equal(data.profile.name, profile.name);
  assert.equal(data.sections.length, 12);
  for (const path of Object.keys(contentTypes)) {
    assert.equal(data[path].length, 3, path);
  }
});

test('login gives nothing away and stops guessing', async () => {
  const wrongEmail = await login('wrong', '2.2.2.1', 'nobody@test.com');
  const wrongPassword = await login('wrong', '2.2.2.2');
  assert.equal(wrongEmail.status, 401);
  assert.deepEqual(wrongEmail.json, wrongPassword.json);

  const guesses = await Promise.all(
    Array.from({ length: 12 }, () => login('wrong', '3.3.3.3')),
  );
  const checked = guesses.filter(({ status }) => status === 401);
  assert.equal(checked.length, 5);
  assert.equal((await login('first-password', '3.3.3.3')).status, 429);
  // Somebody else's guesses don't lock the admin out.
  assert.equal((await login('first-password', '4.4.4.4')).status, 200);
});

/** How many seconds a token is valid in total. */
const getLifetime = (token: string) => {
  const { iat = 0, exp = 0 } = jwt.decode(token) as jwt.JwtPayload;
  return exp - iat;
};

test('a login lasts one hour, however often it is renewed', async () => {
  const session = await login('first-password');
  const setCookie = getCookie(session.response, 'refreshToken');
  const refreshToken = setCookie.split(';')[0].split('=')[1];
  assert.equal(getLifetime(session.data.accessToken), 60);
  assert.equal(session.data.secondsLeft, 3600);
  assert.equal(getLifetime(refreshToken), 3600);
  // The browser forgets the cookie when it is closed.
  assert.doesNotMatch(setCookie, /Max-Age|Expires/i);

  const { version } = jwt.decode(refreshToken) as jwt.JwtPayload;
  const sign = (letter: string, expiresIn: number) =>
    jwt.sign(
      { email: config.adminEmail, version },
      letter.repeat(32) + config.adminPasswordHash,
      { expiresIn },
    );
  const renew = (secondsLeft: number) =>
    send('POST', '/auth/refresh-token', {
      cookie: `refreshToken=${sign('b', secondsLeft)}`,
    });

  const nearTheEnd = await renew(20);
  assert.equal(nearTheEnd.response.headers.get('set-cookie'), null);
  assert.ok(nearTheEnd.data.secondsLeft <= 20);
  assert.ok(getLifetime(nearTheEnd.data.accessToken) <= 20);
  assert.equal((await renew(-1)).status, 401);

  // An access token can't be used to renew, and an old one stops working.
  assert.equal(
    (
      await send('POST', '/auth/refresh-token', {
        cookie: `refreshToken=${session.data.accessToken}`,
      })
    ).status,
    401,
  );
  const check = async (token: string) =>
    (await send('GET', '/auth/me', { token })).status;
  assert.equal(await check(sign('a', 20)), 200);
  assert.equal(await check(sign('a', -1)), 401);
  // The mark of a known browser gives no access.
  const device = getCookie(session.response, 'knownDevice')
    .split(';')[0]
    .split('=')[1];
  assert.equal(await check(device), 401);
  assert.equal(
    (
      await send('POST', '/auth/refresh-token', {
        cookie: `refreshToken=${device}`,
      })
    ).status,
    401,
  );
});

test('a session renews and ends', async () => {
  const session = await login('first-password');
  const setCookie = getCookie(session.response, 'refreshToken');
  assert.match(setCookie, /HttpOnly; Secure; SameSite=Strict/);
  const [cookie] = setCookie.split(';');

  const renewed = await send('POST', '/auth/refresh-token', { cookie });
  assert.equal(
    (await send('GET', '/auth/me', { token: renewed.data.accessToken })).data
      .email,
    'admin@test.com',
  );

  await send('POST', '/auth/logout', { token: renewed.data.accessToken });
  assert.equal(
    (await send('GET', '/auth/me', { token: renewed.data.accessToken })).status,
    401,
  );
  assert.equal(
    (await send('POST', '/auth/refresh-token', { cookie })).status,
    401,
  );
});

test('a login needs the code from the email', async () => {
  const { started, cookie, code } = await getCode('first-password', '6.6.6.6');
  assert.deepEqual(started.data, { codeSecondsLeft: 60 });
  assert.equal(getCookie(started.response, 'refreshToken'), '');
  assert.match(
    getCookie(started.response, 'waitingLogin'),
    /Max-Age=60;.*HttpOnly; Secure; SameSite=Strict/,
  );
  const email = emails.at(-1);
  assert.equal(email?.to, 'admin@test.com');
  assert.match(email?.text ?? '', /Address: 6\.6\.6\.6/);
  assert.ok(!JSON.stringify(started.json).includes(code));

  const wrong = code === '000000' ? '000001' : '000000';
  assert.equal((await confirmLogin(cookie, wrong)).status, 400);
  // The code is of no use in another browser.
  assert.equal((await confirmLogin('waitingLogin=x', code)).status, 401);
  assert.equal((await confirmLogin('', code)).status, 401);

  // It works once, even when it is sent several times at the same moment.
  const answers = await Promise.all([
    confirmLogin(cookie, code),
    confirmLogin(cookie, code),
  ]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 401]);
});

test('a login code stops after three tries, one minute or a logout', async () => {
  const guessed = await getCode('first-password');
  const wrong = guessed.code === '000000' ? '000001' : '000000';
  const tries = [];
  for (let i = 0; i < 3; i++) {
    tries.push((await confirmLogin(guessed.cookie, wrong)).status);
  }
  assert.deepEqual(tries, [400, 400, 401]);
  assert.equal((await confirmLogin(guessed.cookie, guessed.code)).status, 401);

  const late = await getCode('first-password');
  const codes = mongoose.connection.collection('logincodes');
  const [saved] = await codes.find().sort({ expiresAt: -1 }).toArray();
  const secondsLeft = (saved.expiresAt.getTime() - Date.now()) / 1000;
  assert.ok(secondsLeft > 55 && secondsLeft <= 60);
  assert.ok(!JSON.stringify(saved).includes(late.code));
  await codes.updateMany({}, { $set: { expiresAt: new Date() } });
  assert.equal((await confirmLogin(late.cookie, late.code)).status, 401);

  const waiting = await getCode('first-password');
  await send('POST', '/auth/logout', { token: await getToken() });
  assert.equal((await confirmLogin(waiting.cookie, waiting.code)).status, 401);
});

test('without the email nobody gets in', async () => {
  mail.isBroken = true;
  const answer = await startLogin('first-password');
  mail.isBroken = false;
  assert.equal(answer.status, 503);
  assert.equal(getCookie(answer.response, 'waitingLogin'), '');
});

test('every request must carry the email of the admin', async () => {
  const token = await getToken();
  const { version } = jwt.decode(token) as jwt.JwtPayload;
  const sign = (letter: string, email?: string) =>
    jwt.sign({ email, version }, letter.repeat(32) + config.adminPasswordHash, {
      expiresIn: 60,
    });
  const read = async (token: string) =>
    (await send('GET', '/contact', { token })).status;
  assert.equal(await read(sign('a', 'admin@test.com')), 200);
  assert.equal(await read(sign('a', 'other@test.com')), 401);
  assert.equal(await read(sign('a')), 401);

  // The browser then also loses its login cookie.
  const refused = await send('POST', '/auth/refresh-token', {
    cookie: `refreshToken=${sign('b', 'other@test.com')}`,
  });
  assert.equal(refused.status, 401);
  assert.match(getCookie(refused.response, 'refreshToken'), /=;.*1970/);
});

test('guessing from many addresses stops, but not for the admin', async () => {
  const { response } = await login('first-password');
  const [device] = getCookie(response, 'knownDevice').split(';');

  const guesses = await Promise.all(
    Array.from({ length: 35 }, () => login('wrong')),
  );
  assert.ok(guesses.some(({ status }) => status === 429));
  const stranger = await login('first-password');
  assert.equal(stranger.status, 429);
  assert.match(stranger.json.message, /Try again in \d+ minutes\./);
  const fakeDevice = await login(
    'first-password',
    undefined,
    undefined,
    'knownDevice=fake',
  );
  assert.equal(fakeDevice.status, 429);
  assert.equal(
    (await login('first-password', undefined, undefined, device)).status,
    200,
  );
});

test('contact messages are limited, saved and emailed', async () => {
  const message = {
    name: 'Visitor',
    email: 'visitor@example.com',
    message: 'Hello',
  };
  const write = (device: string, ip?: string, changes = {}) =>
    send('POST', '/contact', { body: { ...message, device, ...changes }, ip });
  const phone = crypto.randomUUID();
  emails.length = 0;

  assert.equal((await write(phone, undefined, { email: 'x' })).status, 400);
  assert.equal((await write('not-an-id')).status, 400);
  assert.equal((await write(phone, '7.7.7.1')).status, 200);
  assert.equal((await write(phone, '7.7.7.2')).status, 200);
  const third = await write(phone, '7.7.7.3');
  assert.equal(third.status, 429);
  assert.match(third.json.message, /Too many messages\. Try again in 60 min/);
  assert.equal(emails.length, 2);
  assert.equal(emails[0].to, profile.email);
  assert.match(emails[0].text, /visitor@example\.com/);

  // Clearing the browser helps only until the address is used up.
  const others = await Promise.all(
    Array.from({ length: 8 }, () => write(crypto.randomUUID(), '7.7.7.9')),
  );
  assert.equal(others.filter(({ status }) => status === 200).length, 5);

  // A message is kept when the email fails.
  mail.isBroken = true;
  assert.equal((await write(crypto.randomUUID())).status, 200);
  mail.isBroken = false;

  assert.equal((await send('GET', '/contact')).status, 401);
  const { data } = await send('GET', '/contact', { token: await getToken() });
  assert.equal(data.length, 8);
  assertHas(data[0], message);
  assert.equal(data[0].device, undefined);
  const url = `/contact/${data[0]._id}`;
  assert.equal((await send('DELETE', url)).status, 401);
  assert.equal(
    (await send('DELETE', url, { token: await getToken() })).status,
    200,
  );

  // Only the website may send, because it knows who the visitor is.
  const direct = await fetch(`${baseUrl}/contact`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...message, device: crypto.randomUUID() }),
  });
  assert.equal(direct.status, 403);
});

test('backups bring everything back', async () => {
  const token = await getToken();
  const daily = (secret: string) =>
    fetch(`${baseUrl}/backup/daily`, {
      headers: { authorization: `Bearer ${secret}` },
    });
  assert.equal((await daily('wrong')).status, 401);
  assert.equal((await send('GET', '/backup')).status, 401);
  assert.equal((await send('POST', '/backup')).status, 401);
  assert.equal(
    (await send('POST', '/backup/restore', { body: { name: 'x' } })).status,
    401,
  );
  assert.equal((await daily('c'.repeat(32))).status, 200);
  assert.doesNotMatch(String([...backups.values()][0]), /visitor@example/);

  const readAll = async () => {
    const { data } = await send('GET', '/content');
    const { response } = await send('GET', '/profile/resume');
    return { data, resume: await response.text() };
  };
  const before = await readAll();
  const [backup] = (await send('GET', '/backup', { token })).data;
  assert.ok(backup.bytes > 1000);

  const [first, second] = before.data.language;
  await send('PATCH', `/language/${first._id}`, {
    token,
    body: { name: 'Changed' },
  });
  await send('DELETE', `/language/${second._id}`, { token });
  await send('DELETE', `/language/${second._id}/forever`, { token });
  await send('POST', '/language', { token, body: examples.language });
  await send('PATCH', '/profile', { token, body: { name: 'Changed' } });
  await send('PUT', '/profile/resume', {
    token,
    file: Buffer.from('%PDF-1.7 other'),
  });
  assert.notDeepEqual(await readAll(), before);

  assert.equal(
    (await send('POST', '/backup/restore', { token, body: { name: 'x' } }))
      .status,
    404,
  );
  const restored = await send('POST', '/backup/restore', {
    token,
    body: { name: backup.name },
  });
  assert.equal(restored.status, 200);
  assert.deepEqual(await readAll(), before);
  // The changed content was saved first, so this can be undone too.
  assert.equal((await send('GET', '/backup', { token })).data.length, 2);

  // Only the newest 30 are kept.
  const [[id, data]] = [...backups];
  const folder = id.slice(0, id.lastIndexOf('/') + 1);
  for (let day = 10; day < 45; day++) {
    backups.set(`${folder}2020-${day}.json`, data);
  }
  await send('POST', '/backup', { token });
  assert.equal(backups.size, 30);
  assert.ok(backups.has(id));
});

test('only images that are unused for long are deleted', async () => {
  const daily = () =>
    fetch(`${baseUrl}/backup/daily`, {
      headers: { authorization: `Bearer ${'c'.repeat(32)}` },
    });
  const unused = mongoose.connection.collection('unusedimages');
  await daily();
  assert.deepEqual(images.deleted, []);
  const waiting = await unused.countDocuments();
  assert.ok(waiting > 0);

  await unused.updateMany({}, { $set: { since: new Date('2026-01-01') } });
  await daily();
  assert.equal(images.deleted.length, waiting);
  assert.equal(await unused.countDocuments(), 0);

  const { data } = await send('GET', '/content');
  const text = JSON.stringify(data);
  images.deleted.forEach((id) => assert.ok(!text.includes(`${id}.png`), id));
});

test('one address can not flood the API', async () => {
  const statuses = await Promise.all(
    Array.from(
      { length: 210 },
      async () => (await send('GET', '/section', { ip: '8.8.8.8' })).status,
    ),
  );
  assert.equal(statuses.filter((status) => status === 200).length, 200);
  assert.equal((await send('GET', '/section', { ip: '8.8.4.4' })).status, 200);
});

test('a forgotten password can be replaced by email', async () => {
  const token = await getToken();
  const forgot = (email: string, ip?: string) =>
    send('POST', '/auth/forgot-password', { body: { email }, ip });
  const reset = (token: string, password: string) =>
    send('POST', '/auth/reset-password', { body: { token, password } });

  emails.length = 0;
  const stranger = await forgot('nobody@test.com');
  assert.equal(emails.length, 0);
  const [first, second] = await Promise.all([
    forgot('Admin@test.com '),
    forgot('admin@test.com'),
  ]);
  assert.deepEqual(stranger.json, first.json);
  assert.equal(second.status, 200);
  assert.equal(emails.length, 2);
  assert.equal(emails[0].to, 'admin@test.com');
  const links = emails.map(
    ({ text }) =>
      text.match(/^http:\/\/localhost:3000\/reset-password#(\S+)$/m)?.[1] ?? '',
  );
  assert.ok(links[0] && links[0] !== links[1]);
  const saved = await mongoose.connection
    .collection('passwordresets')
    .find()
    .toArray();
  assert.ok(!JSON.stringify(saved).includes(links[0]));

  assert.equal((await reset('wrong', 'third-password')).status, 400);
  // A password that is too short doesn't use up the link.
  assert.equal((await reset(links[0], 'short')).status, 400);
  assert.equal((await reset(links[0], 'third-password')).status, 200);
  assert.equal(emails.at(-1)?.subject, 'Your dashboard password was changed');
  assert.equal((await reset(links[0], 'other-password')).status, 400);
  assert.equal((await reset(links[1], 'other-password')).status, 400);

  assert.equal((await send('GET', '/auth/me', { token })).status, 401);
  await mongoose.connection.collection('ratelimits').deleteMany({});
  assert.equal((await login('first-password')).status, 401);
  assert.equal((await login('third-password')).status, 200);
});

test('links for a new password are limited and run out', async () => {
  const forgot = () =>
    send('POST', '/auth/forgot-password', {
      body: { email: 'nobody@test.com' },
      ip: '9.9.9.9',
    });
  const answers = await Promise.all([forgot(), forgot(), forgot(), forgot()]);
  assert.deepEqual(
    answers.map(({ status }) => status).sort(),
    [200, 200, 200, 429],
  );

  emails.length = 0;
  await send('POST', '/auth/forgot-password', {
    body: { email: 'admin@test.com' },
  });
  const token = emails[0].text.match(/#(\S+)/)?.[1];
  await mongoose.connection
    .collection('passwordresets')
    .updateMany({}, { $set: { expiresAt: new Date() } });
  const late = await send('POST', '/auth/reset-password', {
    body: { token, password: 'other-password' },
  });
  assert.equal(late.status, 400);
});

test('a new password ends every session', async () => {
  const token = (await login('third-password')).data.accessToken;
  config.adminPasswordHash = await bcrypt.hash('second-password', 10);
  config.adminEmail = 'new@test.com';
  await mongoose.connection.collection('ratelimits').deleteMany({});

  assert.equal((await send('GET', '/auth/me', { token })).status, 401);
  // Also when the old one was replaced by email before.
  assert.equal((await login('third-password')).status, 401);
  assert.equal((await login('second-password')).status, 401);
  assert.equal(
    (await login('second-password', undefined, 'new@test.com')).status,
    200,
  );
});

test("another app's accounts are never touched", async () => {
  const users = mongoose.connection.collection('users');
  assert.equal(await users.countDocuments(), 2);
});

test('problems get the right answer', async () => {
  const unknownId = '676e684232f0f2e07c7d491c';
  assert.equal((await send('GET', '/nothing')).status, 404);
  assert.equal((await send('GET', `/blog/${unknownId}`)).status, 404);
  assert.equal((await send('GET', '/blog/not-an-id')).status, 400);
  assert.equal((await send('GET', '/blog?a[b]=1&limit=x&sort=$')).status, 200);
  assert.equal((await send('POST', '/auth/login', { body: '{' })).status, 400);
  assert.equal(
    (await send('DELETE', `/blog/${unknownId}`, { token: 'x' })).status,
    401,
  );
});
