const recycleBin = new Map();

function toArray(ids) {
  if (!ids) return [];
  if (Array.isArray(ids)) return ids;
  return String(ids)
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

function add(item) {
  recycleBin.set(item.id, item);
}

function addMany(items = []) {
  items.forEach((item) => add(item));
}

function list() {
  return Array.from(recycleBin.values()).sort(
    (a, b) => new Date(b.createTime).getTime() - new Date(a.createTime).getTime()
  );
}

function get(id) {
  return recycleBin.get(id);
}

function remove(ids) {
  const listIds = toArray(ids);
  listIds.forEach((id) => recycleBin.delete(id));
}

function has(id) {
  return recycleBin.has(id);
}

module.exports = {
  add,
  addMany,
  list,
  get,
  remove,
  has,
  toArray
};
