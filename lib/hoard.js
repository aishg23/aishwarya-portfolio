const { createHash, randomUUID, timingSafeEqual } = require('node:crypto');

const unavailable = [503, { error: 'The demo is offline. Please try again later.' }];
const busy = [429, { error: 'The demo is busy. Please try again in a few minutes.' }];
const shorter = [400, { error: 'Choose a recording shorter than 60 seconds.' }];
const digest = value => createHash('sha256').update(value).digest();
const ageLimit = 24 * 3600 * 1000;

function validate(body) {
  if (!['wav', 'mp3'].includes(body?.format) || body.consent !== true)
    return [400, { error: 'Choose a WAV or MP3 you have permission to share.' }];
  if (typeof body.email !== 'string' || body.email.length > 254 ||
      !/^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(body.email) ||
      /[\r\n]|\.\.|^\.|\.@|@-|-$|\.-|-\.|^-/.test(body.email))
    return [400, { error: 'Enter a valid email address.' }];
  if (typeof body.pcm !== 'string' || !body.pcm)
    return [400, { error: 'Choose a readable recording.' }];
  // Always count real samples. Neither duration metadata nor client timestamps are trusted.
  const bytes = Buffer.from(body.pcm, 'base64');
  if (bytes.length >= 60 * 16000 * 2) return shorter;
  if (!bytes.length || bytes.length % 2 || bytes.toString('base64') !== body.pcm)
    return [400, { error: 'Invalid audio data.' }];
}

async function readActive(store, now) {
  const record = await store.read();
  if (record && now - record.job.created >= ageLimit) {
    await store.remove(record.etag);
    return null;
  }
  return record;
}

async function handle(req, store, secret, now = Date.now()) {
  const { cache } = store;
  if (req.method !== 'POST') return [405, {}];
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') return [415, {}];
  const b = req.body;
  if (b?.action) {
    const auth = req.headers.authorization || '';
    if (!/^[a-f0-9]{64}$/.test(secret || '') || !auth.startsWith('Bearer ') ||
        !timingSafeEqual(digest(auth.slice(7)), Buffer.from(secret, 'hex'))) return [401, {}];
    if (b.action === 'status') {
      const record = await store.read();
      return [200, { pending: !!record, revision: !!record?.etag,
        ready: (await cache.get('ready')) > now - 95000 }];
    }
    if (b.action === 'check') {
      if (b.id) return [200, { available: await cache.get('probe') === b.id }];
      const id = randomUUID();
      await store.probe(id);
      return [200, { id }];
    }
    if (b.action === 'ack') {
      const record = await store.read(true);
      if (record && record.job.id !== b.id) return [409, {}];
      if (record) {
        try {
          await store.remove(record.etag);
        } catch (err) {
          const kind = /^[a-zA-Z]+Error$/.test(err.name) ? err.name : 'Error';
          return [503, { stage: 'remove', kind, revision: !!record.etag }];
        }
      }
      await cache.delete('pending');
      await cache.set('ready', now, { ttl: 95 });
      return [200, {}];
    }
    if (b.action !== 'poll') return [400, {}];
    // Cache only a hint. A full poll on startup and every ten minutes recovers cache misses.
    const check = b.full === true || await cache.get('pending');
    const job = check ? (await readActive(store, now))?.job : null;
    if (job) {
      await cache.delete('ready');
      return [200, { job }];
    }
    await cache.set('ready', now, { ttl: 95 });
    return [200, { job: null }];
  }
  const invalid = validate(b);
  if (invalid) return invalid;
  if (!secret || !((await cache.get('ready')) > now - 95000)) return unavailable;
  const ip = req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || 'local';
  const limits = ['ip-' + ip, 'mail-' + b.email.toLowerCase()].map(s => digest(s).toString('hex'));
  const day = 'daily-' + Math.floor(now / 86400000);
  const count = Number(await cache.get(day) || 0);
  if (count >= 20 || await cache.get(limits[0]) || await cache.get(limits[1])) return busy;
  if (await readActive(store, now)) return busy;
  try {
    await store.create({ id: randomUUID(), created: now, email: b.email, pcm: b.pcm });
  } catch (err) {
    if (await store.read()) return busy;
    throw err;
  }
  await Promise.allSettled([
    cache.set('pending', true, { ttl: 86400 }),
    cache.set(day, count + 1, { ttl: 86400 }),
    ...limits.map(k => cache.set(k, true, { ttl: 300 }))
  ]);
  return [202, { accepted: true }];
}
module.exports = { handle, validate };
