// Single-slot private inbox for a single research worker. Only the blob holds personal data.
const { get, put, del, head } = require('@vercel/blob');
const { getCache } = require('@vercel/functions');

function storage(key = 'hoard/pending.json') {
  const cache = getCache({ namespace: 'hoard-v1' });
  return {
    cache,
    async probe(id) {
      // Use an isolated, non-personal record. Never mark a live worker ready during setup.
      const probe = storage('hoard/probe-' + id + '.json');
      await probe.create({ id, created: Date.now(), pcm: 'A'.repeat(300000) });
      const record = await probe.read(true);
      if (record?.job.id !== id) throw Error('Private inbox read failed');
      await probe.remove(record.etag);
      await cache.set('probe', id, { ttl: 120 });
    },
    async read(forDelete = false) {
      // Read the origin revision before the body. A compressed GET can have a weak
      // ETag that Blob refuses as an ifMatch precondition on deletion.
      let revision;
      if (forDelete) {
        try { revision = (await head(key)).etag; }
        catch (e) {
          if (e.name === 'BlobNotFoundError' || e.constructor.name === 'BlobNotFoundError') return null;
          throw e;
        }
      }
      const found = await get(key, { access: 'private', useCache: false, headers: { 'accept-encoding': 'identity' } });
      if (!found) return null;
      if (found.statusCode !== 200) throw Error('Could not read private inbox');
      return { job: await new Response(found.stream).json(), etag: revision || found.blob.etag };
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
