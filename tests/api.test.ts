import { images } from './setup';
import assert from 'node:assert/strict';
import { Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../src/app';
import config from '../src/app/config';
import { syncAdmin } from '../src/app/modules/auth/syncAdmin';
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

const send = async (
  method: string,
  path: string,
  { token, body, file, cookie, ip = '1.1.1.1' }: TRequest = {},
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

const login = (password: string, ip?: string, email = 'admin@test.com') =>
  send('POST', '/auth/login', { body: { email, password }, ip });

before(async () => {
  await mongoose.connect(config.databaseUrl);
  await mongoose.connection.dropDatabase();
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

test('images are checked first, and replaced ones are removed', async () => {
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
  assert.ok(
    images.deleted.includes(`folder/${item.image.match(/(\d+)\.png/)[1]}`),
  );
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
  const setCookie = session.response.headers.get('set-cookie') ?? '';
  const refreshToken = setCookie.split(';')[0].split('=')[1];
  assert.equal(getLifetime(session.data.accessToken), 60);
  assert.equal(session.data.secondsLeft, 3600);
  assert.equal(getLifetime(refreshToken), 3600);
  // The browser forgets the cookie when it is closed.
  assert.doesNotMatch(setCookie, /Max-Age|Expires/i);

  const { id, version } = jwt.decode(refreshToken) as jwt.JwtPayload;
  const renew = (secondsLeft: number) =>
    send('POST', '/auth/refresh-token', {
      cookie: `refreshToken=${jwt.sign({ id, version }, 'b'.repeat(32), {
        expiresIn: secondsLeft,
      })}`,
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
  const expired = jwt.sign({ id, version }, 'a'.repeat(32), { expiresIn: -1 });
  assert.equal((await send('GET', '/auth/me', { token: expired })).status, 401);
});

test('a session renews and ends', async () => {
  const session = await login('first-password');
  const setCookie = session.response.headers.get('set-cookie') ?? '';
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

test('the login follows the .env file', async () => {
  config.adminPassword = 'second-password';
  config.adminEmail = 'new@test.com';
  await syncAdmin();

  assert.equal((await login('first-password', '5.5.5.1')).status, 401);
  assert.equal(
    (await login('second-password', '5.5.5.2', 'new@test.com')).status,
    200,
  );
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
