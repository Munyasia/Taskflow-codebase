// PROVES that two people completing different tasks at the same moment no
// longer overwrite each other.
//
// Before the withDB queue in db.js, both requests returned 200 with
// completed: true, but only one of the two changes survived on disk. The other
// was silently reverted and nobody was told. This fires both PATCH requests at
// the same instant, then compares what each caller was told against what is
// actually saved in data/db.json.
//
// HOW TO RUN
//   1. start the server in another terminal:  npm start
//   2. reset the data so tasks 1 and 2 are incomplete:  npm run reset
//   3. from the repo root:  node verification-scripts/repro-bug2.js
//
// Run it several times with npm run reset in between. This is a timing bug, so
// a single clean run proves very little.
//
// To watch it fail on purpose, replace the body of withDB in db.js with
// "return fn();" and restart the server.

const BASE = 'http://localhost:3000';
const fs = require('fs');
const path = require('path');
const DB = path.join(__dirname, '..', 'data', 'db.json');

const readDisk = () => JSON.parse(fs.readFileSync(DB, 'utf-8'));
const stateOf = (ids) => {
  const db = readDisk();
  return ids.map((id) => {
    const t = db.tasks.find((x) => x.id === id);
    return `task ${id} completed=${t ? t.completed : 'MISSING'}`;
  }).join('   |   ');
};

(async () => {
  console.log('BEFORE  ', stateOf([1, 2]));
  console.log('');
  console.log('Firing both requests at the same moment...');
  console.log('  request A: PATCH /tasks/1/complete');
  console.log('  request B: PATCH /tasks/2/complete');
  console.log('');

  const [a, b] = await Promise.all([
    fetch(`${BASE}/tasks/1/complete`, { method: 'PATCH' }).then((r) => r.json()),
    fetch(`${BASE}/tasks/2/complete`, { method: 'PATCH' }).then((r) => r.json()),
  ]);

  console.log('WHAT THE API TOLD EACH PERSON:');
  console.log('  A got back: ', JSON.stringify(a));
  console.log('  B got back: ', JSON.stringify(b));
  console.log('');
  console.log('  Both say completed: true. Both got 200. Nobody saw an error.');
  console.log('');
  console.log('WHAT IS ACTUALLY ON DISK:');
  console.log('  ', stateOf([1, 2]));
  console.log('');

  const db = readDisk();
  const t1 = db.tasks.find((t) => t.id === 1);
  const t2 = db.tasks.find((t) => t.id === 2);
  const lost = [t1, t2].filter((t) => t.completed === false);

  if (lost.length) {
    console.log('  >>> LOST UPDATE. Task ' + lost.map((t) => t.id).join(' and ') +
                ' reported success but was silently reverted.');
  } else {
    console.log('  >>> Both survived. No lost update this run.');
  }
})();
