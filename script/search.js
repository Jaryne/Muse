// search.js
// Searches the Bible, the Book of Mormon and the philosophy data for a word or a reference
// and puts all the results in one list for the page.
// Each source is searched on its own. If one fails, the others still show, and the failed one
// uses the saved pairings instead, with a note that says why.
// A result looks like one of these:
//   { type: 'scripture', source, collection, ref, text, translation }
//   { type: 'quote',     source: 'philosophy', id, text, author, authorId, work, year }
//   { type: 'author',    source: 'philosophy', id, name, school }

import { fetchPhilosophers, fetchQuotes, searchBible, searchBom, searchPhilosophers, searchQuotes } from "./api.js";
import { philosopherNames, toText } from "./authors.js";
import { PAIRINGS } from "./data/pairings.js";
import { fetchPassage, parseReference } from "./scripture.js";
import { normalize } from "./util.js";

const SOURCES = ["bible", "bom", "philosophy"];

const LABELS = { bible: "Bible", bom: "Book of Mormon", philosophy: "Philosophy" };
const MAX_PER_SOURCE = 12;
const CHAPTER_PREVIEW_VERSES = 6;

const tokens = (query) => normalize(query).split(" ").filter(Boolean);
const matchesAll = (text, toks) => {
  const haystack = normalize(text);
  return toks.every((t) => haystack.includes(t));
};

/* -------------------------------------------------------------- scripture */

function scriptureResult(collection, ref, text) {
  return {
    type: "scripture",
    source: collection,
    collection,
    ref,
    text,
    translation: collection === "bible" ? "KJV" : "",
  };
}

// Reference lookups ("John 3:16", "Alma 32") read the passage directly.
async function lookupReference(parsed) {
  const live = await fetchPassage(parsed);
  const wholeChapter = parsed.verseStart === null;
  const verses = wholeChapter ? live.verses.slice(0, CHAPTER_PREVIEW_VERSES) : live.verses;
  const text = verses.map((v) => v.text).join(" ") + (wholeChapter && live.verses.length > verses.length ? " …" : "");
  return [scriptureResult(parsed.collection, wholeChapter ? parsed.chapterDisplay : parsed.display, text)];
}

async function searchBibleSource(query) {
  const parsed = parseReference(query);
  if (parsed) return parsed.collection === "bible" ? lookupReference(parsed) : [];
  const verses = await searchBible(query);
  return verses.slice(0, MAX_PER_SOURCE).map((v) => scriptureResult("bible", `${v.book} ${v.chapter}:${v.n}`, v.text));
}

async function searchBomSource(query) {
  const parsed = parseReference(query);
  if (parsed) return parsed.collection === "bom" ? lookupReference(parsed) : [];
  const hits = await searchBom(query);
  return hits.slice(0, MAX_PER_SOURCE).map((h) => scriptureResult("bom", h.ref, h.text));
}

/* ------------------------------------------------------------- philosophy */

// The Philosophers API searches quotes and philosophers separately. Search results only have the
// philosopher's id, so the names come from the kept philosopher list.
// If both searches fail, the full lists are filtered in the browser instead.
async function searchPhilosophySource(query) {
  const toks = tokens(query);
  const [quoteSearch, peopleSearch] = await Promise.allSettled([searchQuotes(query), searchPhilosophers(query)]);
  let quotes = quoteSearch.status === "fulfilled" ? quoteSearch.value : null;
  let people = peopleSearch.status === "fulfilled" ? peopleSearch.value : null;

  if (quotes === null && people === null) {
    const [quoteList, peopleList] = await Promise.allSettled([fetchQuotes(), fetchPhilosophers()]);
    if (quoteList.status === "rejected" && peopleList.status === "rejected") throw quoteSearch.reason;
    if (quoteList.status === "fulfilled") quotes = quoteList.value.filter((q) => matchesAll(`${q.text} ${q.work}`, toks));
    if (peopleList.status === "fulfilled") people = peopleList.value.filter((p) => matchesAll(toText(p?.name), toks));
  }

  const names = quotes && quotes.some((q) => !q.author) ? await philosopherNames() : new Map();
  const items = [];
  for (const p of (people ?? []).slice(0, 3)) {
    const name = toText(p?.name);
    if (name) items.push({ type: "author", source: "philosophy", id: p.id ?? null, name, school: toText(p.school) });
  }
  for (const q of (quotes ?? []).slice(0, MAX_PER_SOURCE)) {
    items.push({
      type: "quote",
      source: "philosophy",
      id: q.id,
      text: q.text,
      author: q.author || names.get(String(q.authorId)) || "",
      authorId: q.authorId,
      work: q.work,
      year: q.year,
    });
  }
  return items;
}

/* ---------------------------------------------------- curated fallbacks */

function curatedScripture(collection, query) {
  const parsed = parseReference(query);
  const toks = tokens(query);
  const seen = new Set();
  const out = [];
  for (const pairing of PAIRINGS) {
    const entry = collection === "bom" ? pairing.bom : pairing.bible;
    if (seen.has(entry.ref)) continue;
    const hit = parsed
      ? parsed.collection === collection && normalize(entry.ref).startsWith(normalize(parsed.chapterDisplay))
      : matchesAll(`${entry.ref} ${entry.fallback}`, toks);
    if (hit) {
      seen.add(entry.ref);
      out.push(scriptureResult(collection, entry.ref, entry.fallback));
    }
  }
  return out;
}

function curatedPhilosophy(query) {
  const toks = tokens(query);
  const out = [];
  const seen = new Set();
  for (const { quote } of PAIRINGS) {
    if (seen.has(quote.fallback)) continue;
    if (matchesAll(`${quote.fallback} ${quote.author} ${quote.work}`, toks)) {
      seen.add(quote.fallback);
      out.push({
        type: "quote",
        source: "philosophy",
        id: quote.id ?? null,
        text: quote.fallback,
        author: quote.author,
        authorId: quote.authorId ?? null,
        work: quote.work ?? "",
        year: quote.year ?? "",
      });
    }
  }
  return out;
}

/* ------------------------------------------------------------------- main */

const RUNNERS = {
  bible: { live: searchBibleSource, curated: (q) => curatedScripture("bible", q) },
  bom: { live: searchBomSource, curated: (q) => curatedScripture("bom", q) },
  philosophy: { live: searchPhilosophySource, curated: curatedPhilosophy },
};

// Searches the chosen sources. Gives { query, results, notes }. `notes` explains any source that could not be reached.
export async function searchAll(query, sources = SOURCES) {
  const q = String(query ?? "").trim();
  const chosen = SOURCES.filter((s) => sources.includes(s));
  if (!q || !chosen.length) return { query: q, results: [], notes: [] };

  const settled = await Promise.allSettled(chosen.map((s) => RUNNERS[s].live(q)));
  const results = [];
  const notes = [];

  settled.forEach((outcome, i) => {
    const source = chosen[i];
    if (outcome.status === "fulfilled") {
      results.push(...outcome.value);
      return;
    }
    const curated = RUNNERS[source].curated(q);
    results.push(...curated);
    const reason = outcome.reason?.message ?? "Live search is unavailable right now.";
    notes.push(
      curated.length
        ? `${LABELS[source]}: ${reason} These come from Muse's saved passages instead.`
        : `${LABELS[source]}: ${reason} Nothing in Muse's saved passages matched either.`,
    );
  });

  return { query: q, results, notes };
}
