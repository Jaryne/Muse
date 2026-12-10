// status.js
// Sends one small request to every API the site uses, from the browser being used, and reports what came back.
// The site shows saved passages when an API fails. This shows which one failed and why.
// It does not touch the page. ui.js shows the results.

import { URLS, probe } from "./api.js";

// Known ids from the curated pairings (Socrates), used so the checks hit real records.
const SAMPLE = {
  quoteId: "9CC6DED1-5D01-4F44-B691-346EF94F134A",
  philosopherId: "3F7ED55D-F092-445A-99BB-3C232FC9A132",
};

function shapeOf(data) {
  if (Array.isArray(data)) return `a list of ${data.length}`;
  if (data && typeof data === "object") return `an object with ${Object.keys(data).slice(0, 6).join(", ") || "no keys"}`;
  return typeof data;
}

function hasText(node, depth = 0) {
  if (depth > 6 || !node) return false;
  if (Array.isArray(node)) return node.some((item) => hasText(item, depth + 1));
  if (typeof node === "object") {
    return (typeof node.text === "string" && node.text.length > 0) || Object.values(node).some((value) => hasText(value, depth + 1));
  }
  return false;
}

function listOf(data) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    for (const key of ["results", "data", "items", "quotes", "philosophers"]) {
      if (Array.isArray(data[key])) return data[key];
    }
  }
  return null;
}

// Each check returns a short description of what it found, or throws if the shape is wrong.
export const CHECKS = [
  {
    id: "bible-chapter",
    label: "Bible chapter",
    url: () => URLS.bibleChapter("kjv", 59, 1),
    verify: (data) => {
      if (!Array.isArray(data?.verses) || !data.verses.length) throw new Error(`expected verses, got ${shapeOf(data)}`);
      return `James 1, ${data.verses.length} verses`;
    },
  },
  {
    id: "bible-reference",
    label: "Bible reference lookup",
    url: () => URLS.bibleQuery("kjv", "James 1:5"),
    verify: (data) => {
      if (!hasText(data)) throw new Error(`no verse text found in ${shapeOf(data)}`);
      return "James 1:5 found";
    },
  },
  {
    id: "bible-search",
    label: "Bible search",
    url: () => URLS.bibleSearch("kjv", "wisdom"),
    verify: (data) => {
      if (!data || typeof data !== "object") throw new Error(`expected an object, got ${shapeOf(data)}`);
      return hasText(data) ? "results with verse text" : `answered with ${shapeOf(data)}`;
    },
  },
  {
    id: "bom-chapter",
    label: "Book of Mormon chapter",
    url: () => URLS.bomChapter("alma", 37),
    verify: (data) => {
      // The chapter may be wrapped as { chapter: { verses } } or sit at the top level; Muse reads both.
      const verses = (data?.chapter && typeof data.chapter === "object" ? data.chapter : data)?.verses;
      if (!Array.isArray(verses) || !verses.length) throw new Error(`expected a list of verses, got ${shapeOf(data)}`);
      return `Alma 37, ${verses.length} verses`;
    },
  },
  {
    id: "bom-search",
    label: "Book of Mormon search",
    url: () => URLS.bomSearch("wisdom", 3),
    verify: (data) => {
      const list = listOf(data);
      if (!list) throw new Error(`expected a list of results, got ${shapeOf(data)}`);
      return `${list.length} results`;
    },
  },
  {
    id: "quote",
    label: "Philosophy quote by id",
    url: () => URLS.quote(SAMPLE.quoteId),
    verify: (data) => {
      const quote = Array.isArray(data) ? data[0] : data;
      if (typeof quote?.quote !== "string") throw new Error(`expected a quote, got ${shapeOf(data)}`);
      return quote.philosopher?.name ? `by ${quote.philosopher.name}` : "quote found, no author name";
    },
  },
  {
    id: "quote-search",
    label: "Philosophy quote search",
    url: () => URLS.quoteSearch("wisdom"),
    verify: (data) => {
      const list = listOf(data);
      if (!list) throw new Error(`expected a list, got ${shapeOf(data)}`);
      return `${list.length} quotes`;
    },
  },
  {
    id: "philosopher-search",
    label: "Philosopher search",
    url: () => URLS.philosopherSearch("socrates"),
    verify: (data) => {
      const list = listOf(data);
      if (!list) throw new Error(`expected a list, got ${shapeOf(data)}`);
      return `${list.length} philosophers`;
    },
  },
  {
    id: "philosopher",
    label: "Philosopher profile",
    url: () => URLS.philosopher(SAMPLE.philosopherId),
    verify: (data) => {
      const person = Array.isArray(data) ? data[0] : data;
      if (typeof person?.name !== "string") throw new Error(`expected a profile, got ${shapeOf(data)}`);
      const where = person.birthLocation && typeof person.birthLocation === "object" ? "birthLocation is an object" : "no birthLocation";
      return `${person.name}; ${where}`;
    },
  },
];

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

// Runs every check at once. `onResult` is called as each one finishes. Resolves to all results, in list order.
export async function runChecks(onResult = () => {}, checks = CHECKS) {
  return Promise.all(
    checks.map(async (check) => {
      const url = check.url();
      const started = Date.now();
      let result;
      try {
        const data = await probe(url);
        result = { id: check.id, label: check.label, host: hostOf(url), url, ok: true, ms: Date.now() - started, detail: check.verify(data) };
      } catch (error) {
        result = { id: check.id, label: check.label, host: hostOf(url), url, ok: false, ms: Date.now() - started, detail: error.message };
      }
      onResult(result);
      return result;
    }),
  );
}

// Plain-text report for pasting into a message or an issue.
export function formatReport(results, { origin = "", userAgent = "", time = new Date().toISOString() } = {}) {
  const lines = ["Muse data status", `Page: ${origin || "unknown"}`, `Time: ${time}`, `Browser: ${userAgent || "unknown"}`, ""];
  for (const r of results) {
    lines.push(`${r.ok ? "OK  " : "FAIL"}  ${r.label} (${r.host})  ${r.ms} ms  ${r.detail}`);
    if (!r.ok) lines.push(`      ${r.url}`);
  }
  const failed = results.filter((r) => !r.ok).length;
  lines.push("", failed ? `${failed} of ${results.length} checks failed.` : `All ${results.length} checks passed.`);
  return lines.join("\n");
}
