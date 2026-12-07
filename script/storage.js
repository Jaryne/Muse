// storage.js
// Saves, reads, updates and deletes the saved passages, saved quotes, reflections and drafts in localStorage.
// Everything read back is checked first, so a broken or edited value is ignored instead of breaking the site.
// If localStorage is full or blocked, the data is kept in memory until the page is closed.

import { makeId, normalize } from './util.js';

const KEYS = {
  scripture: 'muse.bookmarks.scripture.v1',
  quotes: 'muse.bookmarks.quotes.v1',
  reflections: 'muse.reflections.v1',
};

const MAX_REFLECTION_LENGTH = 4000;

const memory = new Map();
const unpersisted = new Set();

/* ------------------------------------------------------------------ core */

const isText = (v) => typeof v === 'string' && v.trim() !== '';

function readList(key, isValid) {
  if (unpersisted.has(key)) return [...(memory.get(key) ?? [])];

  let raw;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return [...(memory.get(key) ?? [])];
  }
  if (raw === null) return [];

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const seen = new Set();
  return parsed.filter((item) => {
    if (!item || typeof item !== 'object' || !isText(item.id) || !isValid(item) || seen.has(item.id)) {
      return false;
    }
    seen.add(item.id);
    return true;
  });
}

function writeList(key, list) {
  memory.set(key, list);
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
    unpersisted.delete(key);
    return true;
  } catch {
    unpersisted.add(key);
    return false;
  }
}

// True while every write has reached localStorage.
export function isPersistent() {
  return unpersisted.size === 0;
}

const newestFirst = (a, b) => String(b.savedAt ?? b.updatedAt ?? '').localeCompare(String(a.savedAt ?? a.updatedAt ?? ''));
const now = () => new Date().toISOString();
const clip = (v, max = 300) => String(v ?? '').slice(0, max);

/* ------------------------------------------------------------ scripture */

const isScripture = (b) => isText(b.ref) && isText(b.text) && isText(b.collection);

// Unique ID built from the collection and the reference, e.g. "bible:john-3-16".
function scriptureId(collection, ref) {
  return `${collection}:${normalize(ref).replace(/ /g, '-')}`;
}

export function listScripture() {
  return readList(KEYS.scripture, isScripture).sort(newestFirst);
}

export function isScriptureSaved(collection, ref) {
  const id = scriptureId(collection, ref);
  return readList(KEYS.scripture, isScripture).some((b) => b.id === id);
}

// Saves the passage if it is new; returns { added, id }.
function saveScripture({ collection, ref, text, translation = '' }) {
  if (!isText(collection) || !isText(ref) || !isText(text)) return { added: false, id: null };
  const id = scriptureId(collection, ref);
  const list = readList(KEYS.scripture, isScripture);
  if (list.some((b) => b.id === id)) return { added: false, id };
  list.push({ id, collection, ref: clip(ref, 120), text: clip(text, 4000), translation: clip(translation, 40), savedAt: now() });
  writeList(KEYS.scripture, list);
  return { added: true, id };
}

export function removeScripture(id) {
  const list = readList(KEYS.scripture, isScripture);
  const next = list.filter((b) => b.id !== id);
  if (next.length !== list.length) writeList(KEYS.scripture, next);
  return next.length !== list.length;
}

// Saves or removes; returns true when the passage is saved afterwards.
export function toggleScripture(passage) {
  const id = scriptureId(passage.collection, passage.ref);
  if (readList(KEYS.scripture, isScripture).some((b) => b.id === id)) {
    removeScripture(id);
    return false;
  }
  return saveScripture(passage).added;
}

/* --------------------------------------------------------------- quotes */

const isQuote = (q) => isText(q.text);

// The API quote id when there is one, otherwise a normalized text key.
export function quoteKey(quote) {
  if (quote.id !== undefined && quote.id !== null && String(quote.id).trim() !== '') return `q:${quote.id}`;
  const slug = normalize(`${quote.author ?? ''} ${quote.text ?? ''}`).slice(0, 80).trim().replace(/ /g, '-');
  return `q:${slug}`;
}

export function listQuotes() {
  return readList(KEYS.quotes, isQuote).sort(newestFirst);
}

export function isQuoteSaved(quote) {
  const id = quoteKey(quote);
  return readList(KEYS.quotes, isQuote).some((q) => q.id === id);
}

function saveQuote(quote) {
  if (!quote || !isText(quote.text)) return { added: false, id: null };
  const id = quoteKey(quote);
  const list = readList(KEYS.quotes, isQuote);
  if (list.some((q) => q.id === id)) return { added: false, id };
  list.push({
    id,
    text: clip(quote.text, 4000),
    author: clip(quote.author, 120),
    authorId: quote.authorId ?? null,
    work: clip(quote.work, 200),
    year: clip(quote.year, 20),
    savedAt: now(),
  });
  writeList(KEYS.quotes, list);
  return { added: true, id };
}

export function removeQuote(id) {
  const list = readList(KEYS.quotes, isQuote);
  const next = list.filter((q) => q.id !== id);
  if (next.length !== list.length) writeList(KEYS.quotes, next);
  return next.length !== list.length;
}

export function toggleQuote(quote) {
  const id = quoteKey(quote);
  if (readList(KEYS.quotes, isQuote).some((q) => q.id === id)) {
    removeQuote(id);
    return false;
  }
  return saveQuote(quote).added;
}

/* ---------------------------------------------------------- reflections */

const TARGET_FIELDS = ['pairingId', 'theme', 'themeName', 'scriptureRef', 'scriptureCollection', 'quoteAuthor', 'quoteKey'];

function cleanTarget(target) {
  const out = {};
  if (target && typeof target === 'object') {
    for (const field of TARGET_FIELDS) {
      if (isText(target[field])) out[field] = clip(target[field], 200);
    }
  }
  return out;
}

const isReflection = (r) => isText(r.text);

function normalizeReflection(r) {
  return { ...r, target: cleanTarget(r.target) };
}

export function listReflections() {
  return readList(KEYS.reflections, isReflection)
    .map(normalizeReflection)
    .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')));
}

export function reflectionsFor(pairingId) {
  return listReflections().filter((r) => r.target.pairingId === pairingId);
}

// Adds a reflection linked to a passage/quote/theme. Returns it, or null if the text is blank.
export function addReflection({ text, target }) {
  const clean = String(text ?? '').trim().slice(0, MAX_REFLECTION_LENGTH);
  if (!clean) return null;
  const stamp = now();
  const item = { id: makeId(), text: clean, target: cleanTarget(target), createdAt: stamp, updatedAt: stamp };
  const list = readList(KEYS.reflections, isReflection);
  list.push(item);
  writeList(KEYS.reflections, list);
  return item;
}

export function updateReflection(id, text) {
  const clean = String(text ?? '').trim().slice(0, MAX_REFLECTION_LENGTH);
  if (!clean) return false;
  const list = readList(KEYS.reflections, isReflection);
  const item = list.find((r) => r.id === id);
  if (!item) return false;
  item.text = clean;
  item.updatedAt = now();
  writeList(KEYS.reflections, list);
  return true;
}

export function deleteReflection(id) {
  const list = readList(KEYS.reflections, isReflection);
  const next = list.filter((r) => r.id !== id);
  if (next.length !== list.length) writeList(KEYS.reflections, next);
  return next.length !== list.length;
}

/* --------------------------------------------------------------- drafts */

// A draft is what someone has typed in the reflection box but not saved yet.
// It is kept for each pairing, so a reload or a lost connection does not lose it.
const DRAFTS_KEY = 'muse.drafts.v1';

function readDrafts() {
  try {
    const drafts = JSON.parse(window.localStorage.getItem(DRAFTS_KEY) || '{}');
    return drafts && typeof drafts === 'object' && !Array.isArray(drafts) ? drafts : {};
  } catch {
    return memory.get(DRAFTS_KEY) ?? {};
  }
}

export function getDraft(pairingId) {
  const text = readDrafts()[pairingId];
  return typeof text === 'string' ? text : '';
}

// Keeps the text for this pairing. Empty text removes the draft.
export function saveDraft(pairingId, text) {
  const drafts = { ...readDrafts() };
  if (String(text).trim()) drafts[pairingId] = String(text).slice(0, MAX_REFLECTION_LENGTH);
  else delete drafts[pairingId];
  memory.set(DRAFTS_KEY, drafts);
  try {
    window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
  } catch {
    // Storage is full or blocked: the draft stays in memory until the page closes
  }
}

export function clearDraft(pairingId) {
  saveDraft(pairingId, '');
}

/* ---------------------------------------------------------------- misc */

export function savedCount() {
  return (
    readList(KEYS.scripture, isScripture).length +
    readList(KEYS.quotes, isQuote).length +
    readList(KEYS.reflections, isReflection).length
  );
}
