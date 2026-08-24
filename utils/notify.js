const { readDB } = require('../db');

// This notifies a task's assignee that something happened to their task.
async function notifyAssignee(task) {
  // unassigned is normal, nothing to look up
  if (task.assigneeId === null || task.assigneeId === undefined) {
    console.log(`Task "${task.title}" has no assignee, skipping notification`);
    return false;
  }

  const db = await readDB();
  const assignee = db.users.find((u) => u.id === task.assigneeId);

  // assigneeId is not a real foreign key, so this can still miss
  if (!assignee) {
    console.warn(
      `Task "${task.title}" is assigned to unknown user ${task.assigneeId}, skipping notification`
    );
    return false;
  }

  console.log(`Notifying ${assignee.name} about task "${task.title}"`);
  return true;
}

module.exports = { notifyAssignee };
