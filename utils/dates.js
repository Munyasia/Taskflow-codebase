const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// the regex alone lets 2026-02-30 through, so round trip it too
function isValidDate(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;

  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return false;

  return parsed.toISOString().slice(0, 10) === value;
}

module.exports = { isValidDate };
