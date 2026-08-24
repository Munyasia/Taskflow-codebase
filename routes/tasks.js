const express = require('express');
const router = express.Router();
const { readDB, writeDB, withDB, delay } = require('../db');
const { notifyAssignee } = require('../utils/notify');
const { isValidDate } = require('../utils/dates');

function readDateParam(query, name) {
  const raw = query[name];

  if (raw === undefined) return { ok: true, value: null };

  // express hands back an array if the param shows up twice
  if (Array.isArray(raw)) {
    return { ok: false, error: `${name} was given more than once` };
  }

  if (!isValidDate(raw)) {
    return { ok: false, error: `${name} must be a date in YYYY-MM-DD format` };
  }

  return { ok: true, value: raw };
}

// GET /tasks?page=1&pageSize=5&dueFrom=2026-08-01&dueTo=2026-08-31
router.get('/', async (req, res) => {
  const from = readDateParam(req.query, 'dueFrom');
  if (!from.ok) return res.status(400).json({ error: from.error });

  const to = readDateParam(req.query, 'dueTo');
  if (!to.ok) return res.status(400).json({ error: to.error });

  if (from.value && to.value && from.value > to.value) {
    return res.status(400).json({ error: 'dueFrom must not be after dueTo' });
  }

  const db = await readDB();
  const page = parseInt(req.query.page) || 1;
  const pageSize = parseInt(req.query.pageSize) || 5;

  const filtering = Boolean(from.value || to.value);

  // filter first. paginate first and the pages come back ragged
  const matching = filtering
    ? db.tasks.filter((task) => {
        // no date means not due, so it never matches a range
        if (!isValidDate(task.dueDate)) return false;

        if (from.value && task.dueDate < from.value) return false;
        if (to.value && task.dueDate > to.value) return false;

        return true;
      })
    : db.tasks;

  const start = (page - 1) * pageSize;
  const tasks = matching.slice(start, start + pageSize);

  res.json({ page, pageSize, total: matching.length, tasks });
});

// GET /tasks/:id
router.get('/:id', async (req, res) => {
  const db = await readDB();
  const task = db.tasks.find((t) => t.id === Number(req.params.id));
  if (!task) return res.status(404).json({ error: 'Task not found' });
  res.json(task);
});

// POST /tasks
router.post('/', async (req, res) => {
  const { title, assigneeId, dueDate } = req.body;

  if (!title) {
    return res.status(400).json({ error: 'title is required' });
  }

  if (dueDate !== undefined && dueDate !== null && !isValidDate(dueDate)) {
    return res
      .status(400)
      .json({ error: 'dueDate must be a date in YYYY-MM-DD format, or null' });
  }

  // without the lock two POSTs can pick the same id
  const newTask = await withDB(async () => {
    const db = await readDB();

    const task = {
      id: db.tasks.length ? Math.max(...db.tasks.map((t) => t.id)) + 1 : 1,
      title,
      assigneeId: assigneeId ?? null,
      completed: false,
      dueDate: dueDate ?? null,
    };

    db.tasks.push(task);
    await writeDB(db);
    return task;
  });

  res.status(201).json(newTask);
});

// PATCH /tasks/:id/complete
router.patch('/:id/complete', async (req, res) => {
  const id = Number(req.params.id);

  // read + write has to be one unit or a concurrent write wipes it
  const task = await withDB(async () => {
    const db = await readDB();
    const found = db.tasks.find((t) => t.id === id);
    if (!found) return null;

    await delay(150);

    found.completed = true;
    await writeDB(db);
    return found;
  });

  if (!task) return res.status(404).json({ error: 'Task not found' });

  // outside the lock, it never touches the db
  await notifyAssignee(task);

  res.json(task);
});

// DELETE /tasks/:id
router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);

  await withDB(async () => {
    const db = await readDB();
    db.tasks = db.tasks.filter((t) => t.id !== id);
    await writeDB(db);
  });

  res.status(204).end();
});

module.exports = router;
