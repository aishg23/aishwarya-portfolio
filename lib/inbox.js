// Single-slot private inbox for a single research worker. Only the blob holds personal data.
const { get, put, del } = require('@vercel/blob');
const { getCache } = require('@vercel/functions');

function storage(key = 'hoard/pending.json') {
  const cache = getCache({ namespace: 'hoard-v1' });
  return {
    cache,
    async probe(id) {
      // Use an isolated, non-personal record. Never mark a live worker ready during setup.
      const probe = storage('hoard/probe-' + id + '.json');
      await probe.create({ id, created: Date.now() });
      const record = await probe.read();
      if (record?.job.id !== id) throw Error('Private inbox read failed');
      await probe.remove(record.etag);
      await cache.set('probe', id, { ttl: 120 });
    },
    async read() {
      const found = await get(key, { access: 'private', useCache: false });
      if (!found) return null;
      if (found.statusCode !== 200) throw Error('Could not read private inbox');
      return { job: await new Response(found.stream).json(), etag: found.blob.etag };
    },
    async create(job) {
      await put(key, JSON.stringify(job), {
        access: 'private', contentType: 'application/json',
        addRandomSuffix: false, allowOverwrite: false, cacheControlMaxAge: 60, ttlDays: 1
      });
    },
    async remove(etag) {
      if (!etag) throw Error('Missing revision');
      await del(key, { ifMatch: etag });
    }
  };
}
module.exports = { storage };
