// authors.js
// Loads a philosopher's profile from the Philosophers API and turns it into HTML for the profile window.
// A field is only shown if the API has it, so a short record gives a short profile.
// The API is not consistent (for example birthLocation is an object but interests is one piece of text),
// so toText() turns anything into plain text. That way an object never shows up as "[object Object]".

import { ApiError, fetchPhilosopher, fetchPhilosopherByName, fetchPhilosophers, formatYear, normalizeQuote, parseEra } from "./api.js";
import { esc, normalize, safeUrl } from "./util.js";

const MAX_WORKS = 12;
const MAX_IDEAS = 8;
const TEXT_KEYS = ["name", "title", "text", "label", "value"];
const IMAGE_HOST = "https://philosophersapi.com";

// Plain text from a string, number, array, or an object that has a name, title or text.
export function toText(value) {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(toText).filter(Boolean).join(", ");
  if (typeof value === "object") {
    for (const key of TEXT_KEYS) {
      const inner = value[key];
      if (typeof inner === "string" || typeof inner === "number") {
        const text = toText(inner);
        if (text) return text;
      }
    }
  }
  return "";
}

// Items of a list field as readable strings.
function toList(value) {
  if (Array.isArray(value)) return value.map(toText).filter(Boolean);
  const text = toText(value);
  return text ? text.split(",").map((part) => part.trim()).filter(Boolean) : [];
}

/* ---------------------------------------------------------------- lifespan */

function yearOf(value) {
  if (typeof value === "number" && Number.isFinite(value) && value !== 0) {
    return value < 0 ? { year: -value, bce: true, era: "BC" } : { year: value, bce: false, era: "" };
  }
  return parseEra(value);
}

// A year as a signed number: "399 BC" -> -399, "1790 AD" -> 1790. Null when it is not a plain year.
function signedYear(value) {
  const parsed = yearOf(value);
  return parsed ? (parsed.bce ? -parsed.year : parsed.year) : null;
}

// "427 BC" + "347 BC" -> "427–347 BCE"; "1723 AD" + "1790 AD" -> "1723–1790".
function lifespanOf(raw) {
  const birth = yearOf(raw.birthYear);
  const death = yearOf(raw.deathYear);
  if (birth && death) {
    if (birth.bce === death.bce) {
      const suffix = birth.bce ? " BCE" : (birth.era || death.era) && (birth.year < 1000 || death.year < 1000) ? " CE" : "";
      return `${birth.year}–${death.year}${suffix}`;
    }
    return `${formatYear(raw.birthYear)} – ${formatYear(raw.deathYear)}`;
  }
  if (birth) return `Born ${birth.bce ? `${birth.year} BCE` : birth.year}`;
  if (death) return `Died ${death.bce ? `${death.year} BCE` : death.year}`;
  // `life` is a span such as "(c.470-399 BCE)", not a biography.
  return toText(raw.life).replace(/^\(|\)$/g, "").replace(/(\d)\s*-\s*(\d)/g, "$1–$2").trim();
}

/* ---------------------------------------------------------------- portrait */

// The API gives picture paths that start at the site root ("/Images/Augustine-of-HippoFull.jpg"),
// so the site's address goes in front. A path that points anywhere else is ignored.
function imageUrl(path) {
  if (typeof path !== "string" || !path.trim()) return "";
  try {
    const url = new URL(path.trim(), IMAGE_HOST);
    return url.origin === IMAGE_HOST ? url.href : "";
  } catch {
    return "";
  }
}

// The portrait is listed under images.fullImages in several sizes. The 600 x 800 one is sharp enough
// for the photo card. An empty string means this philosopher has no picture.
function toPortrait(images) {
  const sizes = images && typeof images === "object" ? images.fullImages : null;
  return sizes && typeof sizes === "object" ? imageUrl(sizes.full600x800) : "";
}

/* ---------------------------------------------------------------- profile */

function toKeyIdeas(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const body = toText(item.text ?? item.idea);
      return body ? { id: item.id ?? null, text: body, order: Number(item.order) || 0 } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.order - b.order);
}

function toQuotes(value, owner) {
  if (!Array.isArray(value)) return [];
  return value
    .map(normalizeQuote)
    .filter(Boolean)
    .map((q) => ({ ...q, author: q.author || owner.name, authorId: q.authorId ?? owner.id }));
}

// Reduce a raw philosopher record to the fields Muse can display.
function normalizeProfile(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const owner = { id: r.id ?? null, name: toText(r.name) };
  return {
    id: owner.id,
    name: owner.name,
    lifespan: lifespanOf(r),
    birthYear: signedYear(r.birthYear),
    deathYear: signedYear(r.deathYear),
    birthLocation: toText(r.birthLocation),
    school: toText(r.school),
    portrait: toPortrait(r.images),
    interests: toList(r.interests),
    about: toText(r.topicalDescription),
    works: toList(r.works),
    keyIdeas: toKeyIdeas(r.keyIdeas),
    quotes: toQuotes(r.quotes, owner),
    iepLink: safeUrl(r.iepLink),
    speLink: safeUrl(r.speLink),
  };
}

/* ------------------------------------------------------------------ lookup */

// Finds a philosopher in the list by name. A full name works, so does the start of one
// ("Seneca" finds "Seneca the Younger"), and so does one word that only one name has.
function matchByName(list, name) {
  const wanted = normalize(name);
  if (!wanted) return null;
  const named = list.filter((p) => p && p.id && toText(p.name)).map((p) => ({ p, key: normalize(toText(p.name)) }));
  const exact = named.find((x) => x.key === wanted);
  if (exact) return exact.p;
  const starts = named.filter((x) => x.key.startsWith(`${wanted} `));
  if (starts.length === 1) return starts[0].p;
  const whole = named.filter((x) => x.key.split(" ").includes(wanted));
  return whole.length === 1 ? whole[0].p : null;
}

// Map of philosopher id -> name, from the cached list. Empty when the list cannot be loaded.
export async function philosopherNames() {
  try {
    const list = await fetchPhilosophers();
    return new Map(list.filter((p) => p && p.id).map((p) => [String(p.id), toText(p.name)]));
  } catch {
    return new Map();
  }
}

// Looks the name up in the list first. If the name is not in the list, it says "not found" without
// asking the API, because the API's 404 answer has no CORS header and the browser would show a confusing CORS error.
async function findByName(name) {
  let list = null;
  try {
    list = await fetchPhilosophers();
  } catch {
    list = null;
  }
  if (!list) return fetchPhilosopherByName(name);
  const match = matchByName(list, name);
  if (!match) {
    throw new ApiError(`${name} is not in the Philosophers API data set, so there is no profile to show.`, { status: 404, host: "philosophersapi.com" });
  }
  return fetchPhilosopher(match.id);
}

// Loads a profile by its id, or by name if there is no id (or the id fails).
// It only fails if both ways fail, and then the caller decides what to show.
export async function loadAuthorProfile({ id = null, name = "" } = {}) {
  let raw = null;
  let firstError = null;
  if (id !== null && id !== undefined && id !== "") {
    try {
      raw = await fetchPhilosopher(id);
    } catch (error) {
      firstError = error;
    }
  }
  if (!raw && name) {
    try {
      raw = await findByName(name);
    } catch (error) {
      throw firstError && error.status !== 404 ? firstError : error;
    }
  }
  if (!raw) throw firstError ?? new ApiError("No author was specified.");

  const profile = normalizeProfile(raw);
  if (!profile.name) profile.name = name;
  return profile;
}

/* ------------------------------------------------------------------ markup */

function moreNote(total, shown) {
  return total > shown ? `<li class="fine">and ${total - shown} more</li>` : "";
}

// Markup for the profile dialog body. Only fields with data are included.
export function profileToHtml(profile) {
  const rows = [];
  const add = (label, html) => {
    if (html) rows.push(`<div class="profile__row"><dt>${esc(label)}</dt><dd>${html}</dd></div>`);
  };

  add("Lived", esc(profile.lifespan));
  add("Born in", esc(profile.birthLocation));
  add("School of thought", esc(profile.school));
  if (profile.interests.length) add("Interests", esc(profile.interests.join(", ")));
  if (profile.about) add("About", `<p>${esc(profile.about)}</p>`);
  if (profile.works.length) {
    const shown = profile.works.slice(0, MAX_WORKS);
    add("Works", `<ul class="plain-list">${shown.map((w) => `<li>${esc(w)}</li>`).join("")}${moreNote(profile.works.length, shown.length)}</ul>`);
  }
  if (profile.keyIdeas.length) {
    const shown = profile.keyIdeas.slice(0, MAX_IDEAS);
    add("Key ideas", `<ul class="plain-list">${shown.map((k) => `<li>${esc(k.text)}</li>`).join("")}${moreNote(profile.keyIdeas.length, shown.length)}</ul>`);
  }

  const links = [];
  if (profile.iepLink) links.push(`<li><a href="${esc(profile.iepLink)}" target="_blank" rel="noopener noreferrer">Internet Encyclopedia of Philosophy</a></li>`);
  if (profile.speLink) links.push(`<li><a href="${esc(profile.speLink)}" target="_blank" rel="noopener noreferrer">Stanford Encyclopedia of Philosophy</a></li>`);
  if (links.length) add("Learn more", `<ul class="plain-list">${links.join("")}</ul>`);

  if (!rows.length) return `<p class="fine">No further details are available for this philosopher.</p>`;
  return `<dl class="profile__list">${rows.join("")}</dl>`;
}
