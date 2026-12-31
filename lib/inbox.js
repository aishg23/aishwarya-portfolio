// Single-slot private inbox for a single research worker. Only the blob holds personal data.
const { get, put, del } = require('@vercel/blob');
const { getCache } = require('@vercel/functions');

const key = 'hoard/pending.json';
function storage() {
  const cache = getCache({ namespace: 'hoard-v1' });
  return {
    cache,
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
