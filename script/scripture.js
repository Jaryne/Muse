// scripture.js
// Everything about the Bible and the Book of Mormon: reading references, finding passages for a theme,
// getting a passage for a card (with a saved one if the API fails) and getting a whole chapter for the reader.

import { ApiError, fetchBibleChapter, fetchBibleReference, fetchBomChapter } from "./api.js";
import { getPairing, pairingsForTheme } from "./data/pairings.js";

export const COLLECTIONS = [
  { id: "bible", label: "The Bible", short: "Bible" },
  { id: "bom", label: "The Book of Mormon", short: "Book of Mormon" },
];

const DEFAULT_TRANSLATION = "kjv";

/* ------------------------------------------------------------- book data */

const BIBLE_BOOKS = [
  "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges", "Ruth",
  "1 Samuel", "2 Samuel", "1 Kings", "2 Kings", "1 Chronicles", "2 Chronicles", "Ezra", "Nehemiah",
  "Esther", "Job", "Psalms", "Proverbs", "Ecclesiastes", "Song of Solomon", "Isaiah", "Jeremiah",
  "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel", "Amos", "Obadiah", "Jonah", "Micah", "Nahum",
  "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi", "Matthew", "Mark", "Luke", "John", "Acts",
  "Romans", "1 Corinthians", "2 Corinthians", "Galatians", "Ephesians", "Philippians", "Colossians",
  "1 Thessalonians", "2 Thessalonians", "1 Timothy", "2 Timothy", "Titus", "Philemon", "Hebrews", "James",
  "1 Peter", "2 Peter", "1 John", "2 John", "3 John", "Jude", "Revelation",
];

const BIBLE_ALIASES = {
  gen: "Genesis", ex: "Exodus", exod: "Exodus", lev: "Leviticus", num: "Numbers", deut: "Deuteronomy",
  josh: "Joshua", judg: "Judges", "1sam": "1 Samuel", "2sam": "2 Samuel", "1kgs": "1 Kings", "2kgs": "2 Kings",
  "1chr": "1 Chronicles", "2chr": "2 Chronicles", neh: "Nehemiah", esth: "Esther", psalm: "Psalms", ps: "Psalms",
  prov: "Proverbs", eccl: "Ecclesiastes", eccles: "Ecclesiastes", song: "Song of Solomon",
  "song of songs": "Song of Solomon", canticles: "Song of Solomon", isa: "Isaiah", jer: "Jeremiah",
  lam: "Lamentations", ezek: "Ezekiel", dan: "Daniel", hos: "Hosea", obad: "Obadiah", mic: "Micah",
  nah: "Nahum", hab: "Habakkuk", zeph: "Zephaniah", hag: "Haggai", zech: "Zechariah", mal: "Malachi",
  matt: "Matthew", mk: "Mark", lk: "Luke", jn: "John", rom: "Romans", "1cor": "1 Corinthians",
  "2cor": "2 Corinthians", gal: "Galatians", eph: "Ephesians", phil: "Philippians", col: "Colossians",
  "1thess": "1 Thessalonians", "2thess": "2 Thessalonians", "1tim": "1 Timothy", "2tim": "2 Timothy",
  tit: "Titus", philem: "Philemon", heb: "Hebrews", jas: "James", "1pet": "1 Peter", "2pet": "2 Peter",
  "1jn": "1 John", "2jn": "2 John", "3jn": "3 John", rev: "Revelation", revelations: "Revelation",
};

// Open Scripture book ids: numbered books have no hyphen (1nephi, not 1-nephi).
const BOM_BOOKS = [
  { name: "1 Nephi", slug: "1nephi" },
  { name: "2 Nephi", slug: "2nephi" },
  { name: "Jacob", slug: "jacob" },
  { name: "Enos", slug: "enos" },
  { name: "Jarom", slug: "jarom" },
  { name: "Omni", slug: "omni" },
  { name: "Words of Mormon", slug: "wordsofmormon" },
  { name: "Mosiah", slug: "mosiah" },
  { name: "Alma", slug: "alma" },
  { name: "Helaman", slug: "helaman" },
  { name: "3 Nephi", slug: "3nephi" },
  { name: "4 Nephi", slug: "4nephi" },
  { name: "Mormon", slug: "mormon" },
  { name: "Ether", slug: "ether" },
  { name: "Moroni", slug: "moroni" },
];

const BOM_ALIASES = {
  "1ne": "1 Nephi", "2ne": "2 Nephi", jac: "Jacob", wom: "Words of Mormon", hel: "Helaman",
  "3ne": "3 Nephi", "4ne": "4 Nephi", morm: "Mormon", moro: "Moroni",
};

const bookKey = (text) => String(text).toLowerCase().replace(/[^a-z0-9]/g, "");

const BIBLE_INDEX = new Map();
BIBLE_BOOKS.forEach((name, i) => BIBLE_INDEX.set(bookKey(name), { name, nr: i + 1 }));
for (const [alias, name] of Object.entries(BIBLE_ALIASES)) BIBLE_INDEX.set(bookKey(alias), BIBLE_INDEX.get(bookKey(name)));

const BOM_INDEX = new Map();
BOM_BOOKS.forEach((book) => BOM_INDEX.set(bookKey(book.name), book));
for (const [alias, name] of Object.entries(BOM_ALIASES)) BOM_INDEX.set(bookKey(alias), BOM_INDEX.get(bookKey(name)));

/* ------------------------------------------------------------- references */

const REF_PATTERN = /^\s*((?:[1-4]\s*)?[a-z][a-z.' ]*?)\s*(\d+)(?::(\d+)(?:\s*[-–—]\s*(\d+))?)?\s*$/i;

// Understands "John 3:16", "1 Nephi 3:7", "Psalm 23" and "Alma 37:35-37".
// Gives null if the text is not a reference, so it can be searched as normal words instead.
export function parseReference(input) {
  const match = REF_PATTERN.exec(String(input ?? ""));
  if (!match) return null;
  const key = bookKey(match[1]);
  const bible = BIBLE_INDEX.get(key) ?? null;
  const bom = bible ? null : (BOM_INDEX.get(key) ?? null);
  const book = bible ?? bom;
  const chapter = Number(match[2]);
  if (!book || !chapter) return null;

  const verseStart = match[3] ? Number(match[3]) : null;
  let verseEnd = match[4] ? Number(match[4]) : verseStart;
  if (verseStart !== null && verseEnd < verseStart) verseEnd = verseStart;
  const range = verseStart === null ? "" : `:${verseStart}${verseEnd !== verseStart ? `-${verseEnd}` : ""}`;

  return {
    collection: bible ? "bible" : "bom",
    book: book.name,
    bookNr: bible ? bible.nr : null,
    slug: bom ? bom.slug : null,
    chapter,
    verseStart,
    verseEnd,
    display: `${book.name} ${chapter}${range}`,
    chapterDisplay: `${book.name} ${chapter}`,
  };
}

function selectVerses(verses, start, end) {
  if (start === null || start === undefined) return verses;
  return verses.filter((v) => v.n >= start && v.n <= end);
}

/* ------------------------------------------------------------ theme lookups */

export function getThemePairings(themeId) {
  return pairingsForTheme(themeId);
}

export function findPairing(id) {
  return getPairing(id);
}

/* ---------------------------------------------------------------- passages */

// Bible verses for a reference. The chapter file is tried first (it is documented, it works in browsers,
// and the chapter reader uses it too). The lookup service is the second try. If both fail, the first error is reported.
async function fetchBibleVerses(parsed, translation) {
  let firstError = null;
  try {
    const chapter = await fetchBibleChapter(parsed.bookNr, parsed.chapter, translation);
    const verses = selectVerses(chapter.verses, parsed.verseStart, parsed.verseEnd);
    if (verses.length) return verses;
  } catch (error) {
    firstError = error;
  }
  try {
    const result = await fetchBibleReference(parsed.display, translation);
    const verses = result.verses.filter(
      (v) => (!v.chapter || v.chapter === parsed.chapter) && (parsed.verseStart === null || (v.n >= parsed.verseStart && v.n <= parsed.verseEnd)),
    );
    if (verses.length) return verses;
  } catch (error) {
    firstError ??= error;
  }
  throw firstError ?? new ApiError("Those verses could not be found.", { status: 404 });
}

// Passage text from the APIs for a reference.
// Bible: the chapter file first, then the lookup service. Book of Mormon: reads the chapter and takes the verses asked for.
// Gives { ref, text, verses }.
export async function fetchPassage(parsed, translation = DEFAULT_TRANSLATION) {
  let verses;
  if (parsed.collection === "bom") {
    const chapter = await fetchBomChapter(parsed.slug, parsed.chapter);
    verses = selectVerses(chapter.verses, parsed.verseStart, parsed.verseEnd);
  } else {
    verses = await fetchBibleVerses(parsed, translation);
  }
  if (!verses.length) throw new ApiError("Those verses could not be found.", { status: 404 });
  return { ref: parsed.display, text: verses.map((v) => v.text).join(" "), verses };
}

// The passage shown on a Scripture card. It never fails: if the API does not work,
// the saved excerpt from the pairing is given back with source: 'curated'.
export async function getPassage(pairing, collection) {
  const entry = collection === "bom" ? pairing.bom : pairing.bible;
  const translation = entry.translation ?? DEFAULT_TRANSLATION;
  const base = {
    collection,
    ref: entry.ref,
    translation: collection === "bom" ? "" : translation.toUpperCase(),
  };
  const parsed = parseReference(entry.ref);
  if (!parsed) return { ...base, text: entry.fallback, source: "curated", error: "Unrecognized reference." };
  try {
    const live = await fetchPassage(parsed, translation);
    return { ...base, ref: live.ref, text: live.text, source: "live" };
  } catch (error) {
    return { ...base, text: entry.fallback, source: "curated", error: error.message };
  }
}

const TRANSLATION_NAMES = { KJV: "King James Version" };

// "King James Version" for a KJV Bible passage; empty for the Book of Mormon.
export function translationName(passage) {
  if (!passage || !passage.translation) return "";
  return TRANSLATION_NAMES[passage.translation] ?? passage.translation;
}

/* ------------------------------------------------------------------ chapter */

// The full chapter for the reader. Gives { title, summary, verses: [{ n, text, notes }], notes, highlight, translation }.
export async function getChapter(ref, translation = DEFAULT_TRANSLATION) {
  const parsed = parseReference(ref);
  if (!parsed) throw new ApiError("That reference could not be understood.");
  const code = String(translation || DEFAULT_TRANSLATION).toLowerCase();
  const chapter =
    parsed.collection === "bom"
      ? await fetchBomChapter(parsed.slug, parsed.chapter)
      : await fetchBibleChapter(parsed.bookNr, parsed.chapter, code);
  return {
    ...chapter,
    collection: parsed.collection,
    highlight: parsed.verseStart === null ? null : { start: parsed.verseStart, end: parsed.verseEnd },
  };
}

// True when a reference can be opened in the chapter reader.
export function canReadChapter(ref) {
  return parseReference(ref) !== null;
}
