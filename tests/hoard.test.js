const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { handle, validate } = require('../lib/hoard');

const valid = { consent: true, email: 'test@example.org', format: 'wav', pcm: 'AAA=' };
const secret = createHash('sha256').update('local-test').digest('hex');
function fixture() {
  const entries = new Map();
  let record;
  const store = {
    cache: { get: async k => entries.get(k), delete: async k => entries.delete(k),
             set: async (k,v) => entries.set(k, v) },
    read: async () => record,
    create: async job => {
      if (record) throw Error('Conflict');
      record = { job, etag: job.id };
    },
    remove: async etag => { assert.equal(record.etag, etag); record = null; }
  };
  return (body, worker = false, now = Date.now()) => handle({
    method: 'POST', headers: { 'content-type': 'application/json',
      authorization: worker ? 'Bearer local-test' : 'Bearer wrong' }, body
  }, store, secret, now);
}

test('duration is strictly under 60 seconds for WAV and MP3', () => {
  for (const format of ['wav', 'mp3']) {
    for (const samples of [959999, 960000, 960001, 976000]) {
      const pcm = Buffer.alloc(2*samples).toString('base64');
      const error = validate({ ...valid, format, pcm, duration: 1 });
      if (samples < 960000) assert.equal(error, undefined);
      else assert.match(error[1].error, /shorter/);
    }
  }
});
test('rejects invalid or empty data, header injection, missing consent and unsupported types', () => {
  for (const patch of [{pcm: ''}, {pcm: 'AAB'}, {pcm: 'YQ=='}, {format:'ogg'},
                      {email:'test@example.org\r\nCc:a@b.org'}, {email:'a@b'}, {consent:false}])
    assert.equal(validate({...valid,...patch})[0], 400);
});
test('does not accept without a working service and hides the queue', async () => {
  const call = fixture();
  assert.equal((await call(valid))[0],503);
  assert.equal((await call({action:'poll'}))[0],401);
  assert.equal((await call({action:'ack'}))[0],401);
});
test('single slot survives concurrent requests, bad acknowledgments and retries', async () => {
  const call = fixture();
  await call({action:'poll',full:true},true);
  const results = await Promise.all([call(valid),call(valid)]);
  assert.deepEqual(results.map(r=>r[0]).sort(),[202,429]);
  const job = (await call({action:'poll'},true))[1].job;
  assert.equal(job.email,valid.email);
  assert.equal((await call({action:'ack',id:'bad'},true))[0],409);
  assert.equal((await call({action:'poll'},true))[1].job.id,job.id);
  assert.equal((await call({action:'ack',id:job.id},true))[0],200);
  assert.equal((await call({action:'poll',full:true},true))[1].job,null);
  assert.equal((await call(valid))[0],429);
});
test('old heartbeats and expired uploads are rejected', async () => {
  const call = fixture();
  const start = Date.now();
  await call({action:'poll',full:true},true,start);
  assert.equal((await call(valid,false,start+96000))[0],503);
  assert.equal((await call(valid,false,start+15000))[0],202);
  assert.equal((await call({action:'poll',full:true},true,start+86500000))[1].job,null);
});
