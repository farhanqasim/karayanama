/** Runtime app settings (stored in the DB) with a short in-process cache. */
const repo = require('../repositories/settings.repo');

let cache = null;
let cacheAt = 0;
const TTL_MS = 15_000;

async function getAll(force = false) {
  if (!force && cache && Date.now() - cacheAt < TTL_MS) return cache;
  cache = Object.fromEntries((await repo.all()).map((r) => [r.key, r.value]));
  cacheAt = Date.now();
  return cache;
}
const get = async (key, fallback = null) => { const all = await getAll(); return key in all ? all[key] : fallback; };
const getBool = async (key) => ['1', 'true', 'yes', 'on'].includes(String(await get(key, 'false')).toLowerCase());
async function set(key, value) { await repo.upsert(key, value); cache = null; }

module.exports = { getAll, get, getBool, set };
