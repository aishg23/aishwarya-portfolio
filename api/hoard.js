const { storage } = require('../lib/inbox');
const { handle } = require('../lib/hoard');

module.exports = async function (req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const [code, body] = await handle(req, storage(), process.env.HOARD_WORKER_SHA256);
    res.status(code).json(body);
  } catch {
    res.status(503).json({ error: 'The demo is unavailable. Please try again later.' });
  }
};
