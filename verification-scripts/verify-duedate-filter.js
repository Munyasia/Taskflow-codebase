// PROVES that the due date filter on GET /tasks behaves correctly, including
// the cases that are easy to get wrong.
//
// 33 checks covering: existing callers that send no filter are unaffected,
// range boundaries are inclusive at both ends, tasks with a null dueDate are
// excluded from any date range, filtering happens before pagination and total
// reports the match count, invalid dates are rejected with 400 rather than
// silently ignored, and POST refuses a dueDate that is not a real date.
//
// HOW TO RUN
//   1. start the server in another terminal:  npm start
//   2. reset the data to seed state:  npm run reset
//   3. from the repo root:  node verification-scripts/verify-duedate-filter.js
//
// Exits 0 if everything passes, 1 if anything fails.
//
// The POST validation checks create a few tasks, so run npm run reset again
// afterwards if you want the seed data back.

const BASE = 'http://localhost:3000';

let passed = 0;
let failed = 0;

async function get(qs) {
  const res = await fetch(`${BASE}/tasks${qs}`);
  let body = null;
  try {
    body = await res.json();
  } catch (e) {
    body = null;
  }
  return { status: res.status, body };
}

function check(name, condition, detail) {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${name}`);
    if (detail !== undefined) console.log(`        got: ${JSON.stringify(detail)}`);
  }
}

function section(name) {
  console.log('');
  console.log(name);
}

(async () => {
  console.log('Due date filter checks');
  console.log('Seed data: 12 tasks, dates 2026-08-10 to 2026-09-01, task 7 has dueDate null');

  // ---------------------------------------------------------------
  section('Backwards compatibility');

  const none = await get('?pageSize=100');
  check('no filter returns all 12 tasks', none.body.total === 12 && none.body.tasks.length === 12, none.body.total);
  check('no filter still paginates as before', (await get('?page=1&pageSize=5')).body.tasks.length === 5);

  // ---------------------------------------------------------------
  section('Filtering works');

  const aug = await get('?dueFrom=2026-08-01&dueTo=2026-08-31&pageSize=100');
  const augIds = aug.body.tasks.map((t) => t.id);
  check('August range excludes the September task (id 11)', !augIds.includes(11), augIds);
  check('August range excludes the undated task (id 7)', !augIds.includes(7), augIds);

  const openFrom = await get('?dueFrom=2026-08-25&pageSize=100');
  check(
    'open ended dueFrom returns only dates on or after it',
    openFrom.body.tasks.every((t) => t.dueDate >= '2026-08-25'),
    openFrom.body.tasks.map((t) => t.dueDate)
  );

  const openTo = await get('?dueTo=2026-08-15&pageSize=100');
  check(
    'open ended dueTo returns only dates on or before it',
    openTo.body.tasks.every((t) => t.dueDate <= '2026-08-15'),
    openTo.body.tasks.map((t) => t.dueDate)
  );

  // ---------------------------------------------------------------
  section('Boundaries are inclusive');

  const lower = await get('?dueFrom=2026-08-10&dueTo=2026-08-10&pageSize=100');
  check(
    'same day range returns that day (task 4, 2026-08-10)',
    lower.body.total === 1 && lower.body.tasks[0].id === 4,
    lower.body
  );

  const edge = await get('?dueFrom=2026-08-10&dueTo=2026-08-18&pageSize=100');
  const edgeDates = edge.body.tasks.map((t) => t.dueDate);
  check('range includes both end dates', edgeDates.includes('2026-08-10') && edgeDates.includes('2026-08-18'), edgeDates);

  // ---------------------------------------------------------------
  section('Undated tasks');

  const all = await get('?pageSize=100');
  check('task 7 (dueDate null) is present with no filter', all.body.tasks.some((t) => t.id === 7));

  const wide = await get('?dueFrom=1900-01-01&dueTo=2999-12-31&pageSize=100');
  check(
    'task 7 is excluded even by a range covering everything',
    !wide.body.tasks.some((t) => t.id === 7),
    wide.body.tasks.map((t) => t.id)
  );

  // ---------------------------------------------------------------
  section('Filter combines with pagination');

  const p1 = await get('?dueFrom=2026-08-01&dueTo=2026-08-31&page=1&pageSize=3');
  const p2 = await get('?dueFrom=2026-08-01&dueTo=2026-08-31&page=2&pageSize=3');
  const augTotal = aug.body.total; // the same filter, unpaginated
  check(
    'total reports the number of matches, not all 12 tasks',
    p1.body.total === augTotal && augTotal < 12,
    { paged: p1.body.total, unpaged: augTotal }
  );
  check('page 1 and page 2 do not overlap', p1.body.tasks.every((t) => !p2.body.tasks.some((u) => u.id === t.id)));
  check('page size is respected under filtering', p1.body.tasks.length === 3, p1.body.tasks.length);

  const past = await get('?dueFrom=2026-08-01&dueTo=2026-08-31&page=99&pageSize=5');
  check('page past the end returns an empty list, not an error', past.status === 200 && past.body.tasks.length === 0, past.status);

  // ---------------------------------------------------------------
  section('Filters that match nothing or everything');

  const nothing = await get('?dueFrom=2030-01-01&dueTo=2030-12-31');
  check('no matches returns 200 with an empty list', nothing.status === 200 && nothing.body.total === 0, nothing.body);

  // ---------------------------------------------------------------
  section('Bad input is rejected, not ignored');

  const bad = [
    ['?dueFrom=banana', 'not a date at all'],
    ['?dueFrom=2026-02-30', 'day that does not exist'],
    ['?dueFrom=2026-13-01', 'month that does not exist'],
    ['?dueFrom=20/08/2026', 'wrong format'],
    ['?dueFrom=2026-08-20T14:30:00Z', 'timestamp instead of a date'],
    ['?dueFrom=', 'empty value'],
    ['?dueTo=nope', 'bad dueTo'],
    ['?dueFrom=2026-08-01&dueFrom=2026-08-02', 'same parameter twice'],
    ['?dueFrom=2026-09-01&dueTo=2026-08-01', 'range the wrong way round'],
  ];

  for (const [qs, label] of bad) {
    const r = await get(qs);
    check(`400 for ${label}`, r.status === 400, { status: r.status, body: r.body });
  }

  // ---------------------------------------------------------------
  section('Unknown parameters are ignored');

  const typo = await get('?duefrom=2026-08-01&pageSize=100');
  check('a typo in the parameter name does not crash, returns everything', typo.status === 200 && typo.body.total === 12, typo.body.total);

  // ---------------------------------------------------------------
  section('POST now rejects invalid dueDate');

  for (const value of ['"banana"', '"2026-13-45"', '"20/08/2026"', '12345', 'true']) {
    const res = await fetch(`${BASE}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: `{"title":"date validation test","dueDate":${value}}`,
    });
    check(`400 for dueDate ${value}`, res.status === 400, res.status);
  }

  const okDate = await fetch(`${BASE}/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"title":"valid date","dueDate":"2026-08-20"}',
  });
  check('201 for a valid dueDate', okDate.status === 201, okDate.status);

  const noDate = await fetch(`${BASE}/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"title":"no date at all"}',
  });
  check('201 when dueDate is left out entirely', noDate.status === 201, noDate.status);

  const nullDate = await fetch(`${BASE}/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"title":"explicit null","dueDate":null}',
  });
  check('201 when dueDate is explicitly null', nullDate.status === 201, nullDate.status);

  // ---------------------------------------------------------------
  console.log('');
  console.log(`${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
})();
