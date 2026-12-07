// philosophy.js
// Loads the philosophy quote for each pairing, gets it ready for the cards, and collects the
// "Philosophical Connections" from the Philosophers API: related quotes, more from the same philosopher,
// works, key ideas and linked philosophers.
// Each pairing names its quote by the API's id. The quote lists have no author names and the wording
// can change, so the id is the only reliable way to find the quote.

import { fetchKeyIdea, fetchQuoteDetail } from './api.js';
import { loadAuthorProfile, philosopherNames } from './authors.js';
import { normalize } from './util.js';

// The quote shown on a Philosophy card. It never fails: if the API is down or has no such quote,
// the saved text from the pairing is used and `error` says why.
export async function getQuoteForPairing(pairing) {
  const spec = pairing.quote;
  const curated = {
    id: spec.id ?? null,
    text: spec.fallback,
    author: spec.author,
    authorId: spec.authorId ?? null,
    work: spec.work ?? '',
    year: spec.year ?? '',
    related: [],
    source: 'curated',
  };
  if (!spec.id) return { ...curated, error: 'This pairing has no quote id.' };

  try {
    const live = await fetchQuoteDetail(spec.id);
    return {
      ...live,
      author: live.author || spec.author,
      authorId: live.authorId ?? spec.authorId ?? null,
      work: live.work || spec.work || '',
      year: live.year || spec.year || '',
      source: 'live',
    };
  } catch (error) {
    return { ...curated, error: error.message };
  }
}

// "Apology, 399 BCE" style line, skipping whichever parts are blank.
export function quoteDetails(quote) {
  return [quote.work, quote.year].filter(Boolean).join(', ');
}

/* ------------------------------------------------------------ connections */

// Agreeing/disagreeing key ideas, mapped to the philosophers behind them.
async function keyIdeaLinks(keyIdeas, ownName) {
  const candidates = keyIdeas.filter((k) => k.id !== null && k.id !== undefined).slice(0, 3);
  if (!candidates.length) return [];
  const settled = await Promise.allSettled(candidates.map((k) => fetchKeyIdea(k.id)));

  let names = null;
  const links = [];
  for (const result of settled) {
    if (result.status !== 'fulfilled') continue;
    for (const [field, note] of [['agreeingKeyIdeas', 'Agrees with a key idea'], ['disagreeingKeyIdeas', 'Disagrees with a key idea']]) {
      const list = Array.isArray(result.value[field]) ? result.value[field].slice(0, 3) : [];
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const personId = item.philosopher?.id ?? item.philosopherID ?? null;
        let name = item.philosopher?.name ?? item.philosopherName ?? '';
        if (!name && personId !== null) {
          names ??= await philosopherNames();
          name = names.get(String(personId)) ?? '';
        }
        if (name && name !== ownName) links.push({ name, id: personId, note });
      }
    }
  }
  return links;
}

// Extra things for a quote. It never fails: a part that could not load is just empty.
// It gives { related, more, works, keyIdeas, linked, profile } (profile is null if it could not load).
export async function getConnections(quote) {
  const out = { related: [], more: [], works: [], keyIdeas: [], linked: [], profile: null };
  const own = normalize(quote.text);
  const hasAuthor = Boolean(quote.author) || (quote.authorId !== null && quote.authorId !== undefined);
  // "Quoted in Plato's Apology" says where a quote was found, not what the philosopher wrote.
  const ownWork = /^quoted in\b/i.test(quote.work ?? '') ? '' : String(quote.work ?? '').trim();

  out.related = (quote.related ?? []).filter((r) => normalize(r.text) !== own).slice(0, 4);
  if (out.related.some((r) => !r.author && r.authorId)) {
    // Related quotes carry only the philosopher's id; look the names up in the cached list.
    const names = await philosopherNames();
    out.related = out.related.map((r) => (r.author || !r.authorId ? r : { ...r, author: names.get(String(r.authorId)) ?? '' }));
  }

  let keyIdeaPeople = [];
  if (hasAuthor) {
    try {
      const profile = await loadAuthorProfile({ id: quote.authorId, name: quote.author });
      out.profile = profile;
      out.more = profile.quotes.filter((q) => normalize(q.text) !== own && !out.related.some((r) => r.id === q.id)).slice(0, 3);
      const works = [ownWork, ...profile.works].map((w) => String(w ?? '').trim()).filter(Boolean);
      out.works = [...new Set(works)].slice(0, 8);
      out.keyIdeas = profile.keyIdeas.slice(0, 4);
      keyIdeaPeople = await keyIdeaLinks(profile.keyIdeas, profile.name).catch(() => []);
    } catch {
      if (ownWork) out.works = [ownWork];
    }
  } else if (ownWork) {
    out.works = [ownWork];
  }

  const linked = new Map();
  for (const r of out.related) {
    if (r.author && r.author !== quote.author && !linked.has(r.author)) {
      linked.set(r.author, { name: r.author, id: r.authorId, note: 'Appears among related quotes' });
    }
  }
  for (const person of keyIdeaPeople) {
    if (!linked.has(person.name)) linked.set(person.name, person);
  }
  out.linked = [...linked.values()].slice(0, 6);
  return out;
}
