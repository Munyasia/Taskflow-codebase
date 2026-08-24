const fs = require('fs').promises;
const path = require('path');

const DB_PATH = path.join(__dirname, 'data', 'db.json');
const TMP_PATH = `${DB_PATH}.tmp`;

async function readDB() {
  const raw = await fs.readFile(DB_PATH, 'utf-8');
  return JSON.parse(raw);
}

// temp file + rename so nobody reads a half written file
async function writeDB(data) {
  await fs.writeFile(TMP_PATH, JSON.stringify(data, null, 2));
  await fs.rename(TMP_PATH, DB_PATH);
}

// runs read-modify-write blocks one at a time. single process only
let queue = Promise.resolve();

function withDB(fn) {
  const result = queue.then(fn);
  // swallow, otherwise one bad block wedges every write behind it
  queue = result.then(
    () => {},
    () => {}
  );
  return result;
}

// This simulates real-world DB/network latency so timing-dependent bugs behave the way they would against a real database.
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = { readDB, writeDB, withDB, delay };
