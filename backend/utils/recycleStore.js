const fs = require('fs');
const path = require('path');

const storageDir = path.join(__dirname, '..', 'storage');
const recycleFile = path.join(storageDir, 'recycle.json');
const recycleBin = new Map();

function ensureStorage() {
  if (!fs.existsSync(storageDir)) {
    fs.mkdirSync(storageDir, { recursive: true });
  }
  if (!fs.existsSync(recycleFile)) {
    fs.writeFileSync(recycleFile, JSON.stringify([], null, 2));
  }
}

function load() {
  try {
    ensureStorage();
    const raw = fs.readFileSync(recycleFile, 'utf8');
    const list = JSON.parse(raw);
    recycleBin.clear();
    list.forEach((item) => {
      if (item && item.id) {
        recycleBin.set(item.id, item);
      }
    });
  } catch (error) {
    console.error('Error loading recycle storage:', error);
    recycleBin.clear();
  }
}

function save() {
  try {
    ensureStorage();
    const list = Array.from(recycleBin.values());
    fs.writeFileSync(recycleFile, JSON.stringify(list, null, 2));
    return true;
  } catch (error) {
    console.error('Error saving recycle storage:', error);
    return false;
  }
}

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
  save();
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
  save();
}

function has(id) {
  return recycleBin.has(id);
}

load();

module.exports = {
  add,
  addMany,
  list,
  get,
  remove,
  has,
  toArray,
  load
};
