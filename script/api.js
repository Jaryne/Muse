// api.js
// Every request the website makes to the three APIs (getBible, Open Scripture and the Philosophers API) is in this file.
// Each function asks for data, checks it and gives it back in a simple shape that the other files can use.
// Answers are kept while the page is open, so the same request is not sent twice.
// If an API does not work, the site shows its saved passages instead.
//
// The web addresses that are used:
//   getBible chapter:  api.getbible.net/v3/{translation}/{book number}/{chapter}.json
//   getBible lookup:   query.getbible.net/v3/{translation}/{reference}
//   getBible search:   search.getbible.net/v3/{translation}/{words}
//   Open Scripture:    openscriptureapi.org/api/scriptures/v1/lds/en/...
//   Philosophers API:  philosophersapi.com/api/...
// If an API changes its address, change it in the URLS list below.

import { pick } from './util.js';

const BASE = {
  getbibleChapter: 'https://api.getbible.net/v3',
  getbibleQuery: 'https://query.getbible.net/v3',
  getbibleSearch: 'https://search.getbible.net/v3',
  openScripture: 'https://openscriptureapi.org/api/scriptures/v1/lds/en',
  philosophers: 'https://philosophersapi.com/api',
};

// A scripture reference as a URL path segment: spaces are encoded, but ":" "," ";" stay readable, as a browser address bar would send them.
const referencePath = (reference) => encodeURIComponent(reference).replace(/%3A/gi, ':').replace(/%2C/gi, ',').replace(/%3B/gi, ';');

// The one place to adjust endpoint patterns.
export const URLS = {
  bibleChapter: (translation, bookNr, chapter) => `${BASE.getbibleChapter}/${translation}/${bookNr}/${chapter}.json`,
  bibleQuery: (translation, reference) => `${BASE.getbibleQuery}/${translation}/${referencePath(reference)}`,
  bibleSearch: (translation, words) => `${BASE.getbibleSearch}/${translation}/${encodeURIComponent(words)}`,
  bomChapter: (bookId, chapter) => `${BASE.openScripture}/volume/bookofmormon/${bookId}/${chapter}`,
  bomSearch: (words, limit = 12) => `${BASE.openScripture}/search?q=${encodeURIComponent(words)}&volume=bookofmormon&limit=${limit}`,
  quotes: () => `${BASE.philosophers}/quotes`,
  quoteSearch: (keyword) => `${BASE.philosophers}/quotes/search?keyword=${encodeURIComponent(keyword)}`,
  quote: (id) => `${BASE.philosophers}/quotes/${encodeURIComponent(id)}`,
  philosophers: () => `${BASE.philosophers}/philosophers`,
  philosopherSearch: (keyword) => `${BASE.philosophers}/philosophers/search?keyword=${encodeURIComponent(keyword)}`,
  philosopher: (id) => `${BASE.philosophers}/philosophers/${encodeURIComponent(id)}`,
  philosopherByName: (name) => `${BASE.philosophers}/philosophers/name/${encodeURIComponent(name)}`,
  keyIdea: (id) => `${BASE.philosophers}/keyideas/${encodeURIComponent(id)}`,
};

const TIMEOUT_MS = 12000;

export class ApiError extends Error {
  constructor(message, { status = 0, cause, host = '' } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.host = host;
    if (cause) this.cause = cause;
  }
}

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return 'the service';
  }
}

/* ------------------------------------------------------------ fetch core */

async function getJson(url) {
  const host = hostOf(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    let response;
    try {
      response = await fetch(url, { signal: controller.signal });
    } catch (cause) {
      const timedOut = controller.signal.aborted;
      console.warn(`[Muse] ${host} ${timedOut ? 'timed out' : 'could not be reached'}:`, url, cause);
      throw new ApiError(
        timedOut ? `${host} did not answer in time.` : `${host} could not be reached (offline, or the browser blocked the request).`,
        { cause, host },
      );
    }
    if (!response.ok) {
      console.warn(`[Muse] ${host} answered HTTP ${response.status}:`, url);
      throw new ApiError(response.status === 404 ? `${host}: nothing was found there (404).` : `${host} returned an error (${response.status}).`, {
        status: response.status,
        host,
      });
    }
    try {
      return await response.json();
    } catch (cause) {
      console.warn(`[Muse] ${host} sent data that could not be read:`, url, cause);
      throw new ApiError(`${host} sent data that could not be read.`, { cause, host });
    }
  } finally {
    clearTimeout(timer);
  }
}

const cache = new Map();

// Successful responses are reused for the session; failures are never cached.
function cachedJson(url) {
  if (!cache.has(url)) {
    const request = getJson(url);
    cache.set(url, request);
    request.catch(() => cache.delete(url));
  }
  return cache.get(url);
}

// One uncached request, for the Data status check. Resolves to the parsed JSON.
export function probe(url) {
  return getJson(url);
}

// Gets the data (from the kept answers if it can) and reads it with the function given.
// If reading fails (empty or the wrong shape), the kept answer is thrown away so trying again can work.
async function load(url, read) {
  const data = await cachedJson(url);
  try {
    return read(data);
  } catch (error) {
    cache.delete(url);
    throw error;
  }
}

/* --------------------------------------------------------------- helpers */

function asArray(data) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    for (const key of ['results', 'data', 'items', 'quotes', 'philosophers', 'keyIdeas', 'verses', 'hits']) {
      if (Array.isArray(data[key])) return data[key];
    }
  }
  return [];
}

function stripTags(text) {
  return String(text ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

// Editorial data contains both prose and structural metadata. Only read fields
// that are explicitly intended to contain note text; never stringify records.
function noteStrings(value) {
  if (typeof value === 'string') {
    const text = stripTags(value);
    if (!text || /^\d+$/.test(text) || /^[\W_]+$/.test(text)) return [];
    if (/^chapter\s+\d+\.?$/i.test(text) || /^(?:milestone|¶|w)$/i.test(text)) return [];
    return /[a-z]{2}/i.test(text) ? [text] : [];
  }

  if (Array.isArray(value)) return value.flatMap(noteStrings);
  if (!value || typeof value !== 'object') return [];

  const textKeys = ['text', 'note', 'content', 'description', 'html'];
  const collectionKeys = ['notes', 'items', 'entries', 'editorial', 'annotations'];
  return [...textKeys, ...collectionKeys].flatMap((key) =>
    Object.prototype.hasOwnProperty.call(value, key) ? noteStrings(value[key]) : [],
  );
}

// API versions may return the book name as either a string or a small object.
function readableBookTitle(value) {
  if (typeof value === 'string') return stripTags(value);
  if (!value || typeof value !== 'object') return '';
  for (const key of ['title', 'name', 'long', 'short', 'fullName', 'bookTitle']) {
    const result = readableBookTitle(value[key]);
    if (result) return result;
  }
  return '';
}

// Years come as text like "399 BC", "1789 AD" or "0044 BC".
// This gives { year, bce, era }, or null if the text is not a plain year.
export function parseEra(value) {
  const match = /^\s*0*(\d{1,4})\s*(BCE|BC|CE|AD)?\s*$/i.exec(String(value ?? ''));
  if (!match) return null;
  const era = (match[2] ?? '').toUpperCase();
  return { year: Number(match[1]), bce: era === 'BC' || era === 'BCE', era };
}

// "399 BC" -> "399 BCE", "180 AD" -> "180 CE", "1789 AD" -> "1789", "0044 BC" -> "44 BCE".
export function formatYear(value) {
  const parsed = parseEra(value);
  if (!parsed) return String(value ?? '').trim();
  if (parsed.bce) return `${parsed.year} BCE`;
  return parsed.era && parsed.year < 1000 ? `${parsed.year} CE` : String(parsed.year);
}

/* --------------------------------------------------------------- getBible */

const verseNumberOf = (raw) => raw.verse ?? raw.verse_nr ?? raw.v;

// Finds verse-like objects anywhere in a response, whatever the wrapper looks like.
function collectVerses(node, out = []) {
  if (Array.isArray(node)) {
    for (const item of node) collectVerses(item, out);
  } else if (node && typeof node === 'object') {
    const n = verseNumberOf(node);
    if (typeof node.text === 'string' && n !== undefined && n !== null) {
      out.push(node);
    } else {
      for (const value of Object.values(node)) collectVerses(value, out);
    }
  }
  return out;
}

function normalizeBibleVerse(raw) {
  const name = typeof raw.name === 'string' ? raw.name : '';
  const book = typeof raw.book_name === 'string' && raw.book_name ? raw.book_name : name.replace(/\s+\d+:\d+.*$/, '');
  const chapter = Number(raw.chapter ?? raw.chapter_nr ?? /(\d+):\d+/.exec(name)?.[1]);
  return {
    book,
    chapter,
    n: Number(verseNumberOf(raw)),
    name,
    text: stripTags(raw.text),
    paragraph: Boolean(raw.paragraph),
  };
}

function uniqueSortedVerses(list) {
  const seen = new Set();
  return list
    .filter((v) => Number.isFinite(v.n) && v.text)
    .filter((v) => {
      const key = `${v.chapter}:${v.n}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.chapter - b.chapter || a.n - b.n);
}

// Look up one reference (e.g. "James 1:5", "John 3:16-18") via the getBible query service.
export function fetchBibleReference(reference, translation = 'kjv') {
  return load(URLS.bibleQuery(translation, reference), (data) => {
    const verses = uniqueSortedVerses(collectVerses(data).map(normalizeBibleVerse));
    if (!verses.length) throw new ApiError('No verses were returned for that reference.', { status: 404 });
    return { translation, verses };
  });
}

// Keyword search via the getBible search service. Resolves to [] when nothing matches.
export async function searchBible(words, translation = 'kjv') {
  const data = await cachedJson(URLS.bibleSearch(translation, words));
  return uniqueSortedVerses(collectVerses(data).map(normalizeBibleVerse));
}

// A full chapter from the static getBible JSON, including any editorial notes.
export function fetchBibleChapter(bookNr, chapter, translation = 'kjv') {
  return load(URLS.bibleChapter(translation, bookNr, chapter), (data) => {
    const source = Array.isArray(data?.verses) ? data.verses : collectVerses(data);
    const verses = uniqueSortedVerses(source.map(normalizeBibleVerse));
    if (!verses.length) throw new ApiError('That chapter came back empty.', { status: 404 });
    const title = typeof data.name === 'string' && data.name ? data.name : `${data.book_name ?? verses[0].book} ${data.chapter ?? chapter}`;
    return {
      title,
      translation: typeof data.translation === 'string' && data.translation ? data.translation : translation.toUpperCase(),
      summary: '',
      verses: verses.map((v) => ({ n: v.n, text: v.text, notes: [] })),
      notes: noteStrings(data.editorial).slice(0, 12),
    };
  });
}

/* --------------------------------------------------------- Open Scripture */

// A Book of Mormon chapter. Verse numbers come from the array index.
export function fetchBomChapter(bookId, chapter) {
  return load(URLS.bomChapter(bookId, chapter), (data) => {
    const root = data && typeof data === 'object' && data.chapter && typeof data.chapter === 'object' ? data.chapter : data;
    const raw = Array.isArray(root?.verses) ? root.verses : [];
    // Verse numbers come from the array position, so blanks are kept in place (not filtered out) until display.
    const verses = raw
      .map((item, index) => ({
        n: index + 1,
        text: stripTags(typeof item === 'string' ? item : (pick(item, ['text', 'verse']) ?? '')),
        notes: item && typeof item === 'object' ? noteStrings(item.footNotes).slice(0, 8) : [],
      }))
      .filter((v) => v.text);
    if (!verses.length) throw new ApiError('That chapter came back empty.', { status: 404 });
    const bookTitle = readableBookTitle(root.bookTitle) || readableBookTitle(root.book) || readableBookTitle(root.title) || bookId;
    const chapterNumber = typeof root.number === 'string' || typeof root.number === 'number' ? root.number : chapter;
    return {
      title: `${bookTitle} ${chapterNumber}`,
      translation: '',
      summary: typeof root.summary === 'string' ? stripTags(root.summary) : '',
      verses,
      notes: [],
    };
  });
}

// Full-text search of the Book of Mormon. Each result is { ref, text }.
export async function searchBom(words) {
  const data = await cachedJson(URLS.bomSearch(words));
  const out = [];
  for (const item of asArray(data)) {
    if (!item || typeof item !== 'object') continue;
    const text = pick(item, ['text', 'verseText', 'content', 'snippet']);
    if (!text) continue;
    let ref = pick(item, ['reference', 'ref', 'title', 'citation']);
    if (!ref) {
      const book = pick(item, ['bookTitle', 'book']);
      const chapter = pick(item, ['chapterNumber', 'chapter']);
      const verse = pick(item, ['verseNumber', 'verse']);
      if (book && chapter) ref = `${book} ${chapter}${verse ? `:${verse}` : ''}`;
    }
    out.push({ ref: ref ? String(ref) : '', text: stripTags(text) });
  }
  return out;
}

/* ------------------------------------------------------ Philosophers API */

// Quotes from the list, search and detail requests all end up in the same shape.
// The list and search answers only have the philosopher's id. The detail request also has the name.
export function normalizeQuote(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const text = pick(raw, ['quote', 'text']);
  if (!text) return null;
  const person = raw.philosopher && typeof raw.philosopher === 'object' ? raw.philosopher : {};
  return {
    id: raw.id ?? null,
    text: String(text).trim(),
    author: String(pick(person, ['name']) ?? pick(raw, ['author', 'philosopherName']) ?? '').trim(),
    authorId: person.id ?? raw.philosopherID ?? null,
    work: String(pick(raw, ['work']) ?? '').trim(),
    year: formatYear(pick(raw, ['year'])),
  };
}

export function fetchQuotes() {
  return load(URLS.quotes(), (data) => {
    const quotes = asArray(data).map(normalizeQuote).filter(Boolean);
    if (!quotes.length) throw new ApiError('The quotes list came back empty.');
    return quotes;
  });
}

// Keyword search. An empty array is a valid answer (nothing matched).
export function searchQuotes(keyword) {
  return load(URLS.quoteSearch(keyword), (data) => asArray(data).map(normalizeQuote).filter(Boolean));
}

// Detail endpoint: the full philosopher object and relatedQuotes. May 404 for some ids.
export function fetchQuoteDetail(id) {
  return load(URLS.quote(id), (data) => {
    const raw = Array.isArray(data) ? data[0] : data;
    const quote = normalizeQuote(raw);
    if (!quote) throw new ApiError('No detail was returned for that quote.', { status: 404 });
    return { ...quote, related: asArray(raw?.relatedQuotes).map(normalizeQuote).filter(Boolean) };
  });
}

export function fetchPhilosophers() {
  return load(URLS.philosophers(), (data) => {
    const list = asArray(data);
    if (!list.length) throw new ApiError('The philosophers list came back empty.');
    return list;
  });
}

// Keyword search. An empty array is a valid answer.
export function searchPhilosophers(keyword) {
  return load(URLS.philosopherSearch(keyword), (data) => asArray(data));
}

function readRecord(data, message) {
  const raw = Array.isArray(data) ? data[0] : data;
  if (!raw || typeof raw !== 'object') throw new ApiError(message, { status: 404 });
  return raw;
}

// Full details: quotes, birthLocation, works and keyIdeas are included.
export function fetchPhilosopher(id) {
  return load(URLS.philosopher(id), (data) => readRecord(data, 'No profile was returned.'));
}

export function fetchPhilosopherByName(name) {
  return load(URLS.philosopherByName(name), (data) => readRecord(data, 'No profile was returned.'));
}

export function fetchKeyIdea(id) {
  return load(URLS.keyIdea(id), (data) => readRecord(data, 'No detail was returned.'));
}
