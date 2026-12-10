// dossier.js
// Builds the "Philosophical Connections" window for one philosopher: the quote, some counts, a timeline
// of their life, their works, linked thinkers and a few more quotes.
// Everything comes from the Philosophers API data that getConnections() collected. Nothing is made up:
// a part with no data is left out, the bars are plain counts (the number is written next to each bar),
// and the portrait is the picture the API gives for that philosopher (the card has no photo if there is none).
// These functions only take data and return HTML, so they never touch the page.

import { quoteDetails } from "./philosophy.js";
import { esc, icon, truncate } from "./util.js";

// The timeline runs from 800 BCE to 2000 CE, which covers every philosopher in the data set.
const AXIS_MIN = -800;
const AXIS_MAX = 2000;
const AXIS_TICKS = [[-800, "800 BCE"], [0, "1 CE"], [1000, "1000"], [2000, "2000"]];
const CLIP_TILTS = [-1.4, 1.1, -0.7, 1.6, -1.1, 0.8];
const MAX_SLOTS = 6;
const MAX_IDEAS = 4;

// Two pages of an old newspaper and a plain sheet lie under the file. They only decorate, so screen readers skip them.
// The newspaper is a picture (images/newspaper.jpg), set as their background in the CSS (.paper).
export const PAPERS = `
        <div class="paper paper--back" aria-hidden="true"></div>
        <div class="paper paper--left" aria-hidden="true"></div>
        <div class="paper paper--right" aria-hidden="true"></div>`;

const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const round = (n) => Math.round(n * 100) / 100;

// Where a year sits on the timeline, as a percentage from the left edge.
function axisPercent(year) {
  return round(clamp(((year - AXIS_MIN) / (AXIS_MAX - AXIS_MIN)) * 100, 0, 100));
}

// The lifetime bar: { from, span } in percent, or null when no year is known.
function lifeBar(birthYear, deathYear) {
  const hasBirth = Number.isFinite(birthYear);
  const hasDeath = Number.isFinite(deathYear);
  if (!hasBirth && !hasDeath) return null;
  const a = hasBirth ? birthYear : deathYear;
  const b = hasDeath ? deathYear : birthYear;
  const from = axisPercent(Math.min(a, b));
  const to = axisPercent(Math.max(a, b));
  return { from, span: round(Math.max(0, to - from)) };
}

// Counts shown as bars. Each bar is the count compared with the biggest count in the list,
// with a small minimum so a count of one can still be seen. Counts of zero are left out.
function statsFor(data) {
  const profile = data.profile;
  const rows = [
    { key: "works", label: "Works", icon: "book-open-variant", n: profile ? profile.works.length : data.works.length },
    { key: "ideas", label: "Key ideas", icon: "lightbulb-outline", n: profile ? profile.keyIdeas.length : data.keyIdeas.length },
    { key: "quotes", label: "Quotes", icon: "format-quote-open", n: profile ? profile.quotes.length : data.more.length },
    { key: "linked", label: "Linked", icon: "hub-outline", n: data.linked.length },
  ].filter((row) => row.n > 0);
  const max = Math.max(1, ...rows.map((row) => row.n));
  return rows.map((row) => ({ ...row, pct: Math.max(6, Math.round((row.n / max) * 100)) }));
}

// Small label on a linked-philosopher chip.
function linkLabel(note) {
  if (/^disagrees/i.test(note ?? "")) return "Disagrees";
  if (/^agrees/i.test(note ?? "")) return "Agrees";
  return "Related";
}

const authorButton = (name, id, label = name) =>
  `<button type="button" class="link-btn" data-action="open-author" data-author-name="${esc(name)}" data-author-id="${esc(id ?? "")}">${esc(label)}</button>`;

function statsHtml(rows) {
  if (!rows.length) return "";
  return `
    <div class="stats" role="list" aria-label="At a glance">
      ${rows
        .map(
          (row) => `
        <div class="stat" role="listitem">
          ${icon(row.icon)}
          <span class="stat__label">${esc(row.label)}</span>
          <span class="stat__bar" aria-hidden="true"><i style="--w:${row.pct}%"></i></span>
          <span class="stat__n">${row.n}</span>
        </div>`,
        )
        .join("")}
    </div>`;
}

function eraHtml(profile) {
  if (!profile) return "";
  const bar = lifeBar(profile.birthYear, profile.deathYear);
  if (!bar && !profile.lifespan) return "";
  const axis = bar
    ? `<div class="era__axis" aria-hidden="true"><span class="era__life" style="--from:${bar.from}%;--span:${bar.span}%"></span></div>
       <div class="era__ticks" aria-hidden="true">${AXIS_TICKS.map(([year, label]) => `<span style="left:${axisPercent(year)}%">${esc(label)}</span>`).join("")}</div>`
    : "";
  return `
    <div class="era">
      <p class="era__label"><span>Lifetime</span>${profile.lifespan ? `<strong>${esc(profile.lifespan)}</strong>` : ""}</p>
      ${axis}
      ${profile.birthLocation ? `<p class="fine era__place">Born in ${esc(profile.birthLocation)}.</p>` : ""}
    </div>`;
}

function worksHtml(works) {
  const shown = works.slice(0, MAX_SLOTS);
  if (!shown.length) return "";
  return `
    <section class="file__section">
      <h4 class="slots-title">Works</h4>
      <ul class="slots">
        ${shown.map((work) => `<li class="slot">${icon("book-open-page-variant")}<span>${esc(truncate(work, 60))}</span></li>`).join("")}
      </ul>
      ${works.length > shown.length ? `<p class="fine">and ${works.length - shown.length} more</p>` : ""}
    </section>`;
}

function ideasHtml(ideas) {
  const shown = ideas.slice(0, MAX_IDEAS);
  if (!shown.length) return "";
  return `
    <section class="file__section">
      <h4 class="slots-title">Key ideas</h4>
      <ul class="file__ideas">${shown.map((idea) => `<li>${esc(truncate(idea.text, 200))}</li>`).join("")}</ul>
    </section>`;
}

function linkedHtml(linked) {
  if (!linked.length) return "";
  return `
    <div class="file__links">
      <h4 class="links-title">Linked philosophers</h4>
      <div class="chips">
        ${linked
          .map((person) => {
            const label = linkLabel(person.note);
            const aria = person.note ? `${person.name} (${person.note.toLowerCase()})` : person.name;
            return `<button type="button" class="chip" data-action="open-author" data-author-name="${esc(person.name)}" data-author-id="${esc(person.id ?? "")}" aria-label="${esc(aria)}"><span>${esc(person.name)}</span><small>${esc(label)}</small></button>`;
          })
          .join("")}
      </div>
    </div>`;
}

function clipHtml(quote, index, { withAuthor }) {
  const details = quoteDetails(quote);
  const byline = withAuthor && quote.author ? authorButton(quote.author, quote.authorId) : "";
  const cite = [byline, details ? esc(details) : ""].filter(Boolean).join(withAuthor && byline && details ? ", " : "");
  return `
    <figure class="clip" style="--r:${CLIP_TILTS[index % CLIP_TILTS.length]}deg">
      <p>&ldquo;${esc(truncate(quote.text, 190))}&rdquo;</p>
      ${cite ? `<figcaption class="fine">${cite}</figcaption>` : ""}
    </figure>`;
}

function clippingsHtml(title, quotes, opts) {
  if (!quotes.length) return "";
  return `
    <div class="clippings">
      <h4 class="clippings__title">${esc(title)}</h4>
      ${quotes.map((quote, i) => clipHtml(quote, i, opts)).join("")}
    </div>`;
}

// True when there is anything worth showing besides the quote itself.
export function hasDossierContent(data) {
  return Boolean(data) && (Boolean(data.profile) || ["related", "more", "works", "keyIdeas", "linked"].some((key) => data[key].length > 0));
}

// The whole window for one quote. `quote` is the quote on the card and `data` is what getConnections() gave back.
export function dossierHtml({ quote, data, themeName = "" }) {
  const profile = data.profile ?? null;
  const name = profile?.name || quote.author || "This philosopher";
  const authorId = profile?.id ?? quote.authorId ?? "";
  const about = profile?.about ? truncate(profile.about, 280) : "";
  const kicker = profile?.school || "Philosopher";
  const cite = quoteDetails(quote);
  const lifeLine = profile?.lifespan || "";

  // The polaroid shows the first letter of the name. If the API has a portrait, it fades in over the letter.
  const initial = [...name.trim()][0] ?? "?";
  const photo = profile?.portrait
    ? `<img class="polaroid__img" src="${esc(profile.portrait)}" width="600" height="800" alt="Portrait of ${esc(name)}">`
    : "";
  const polaroid = `
            <figure class="polaroid file__photo">
              <div class="polaroid__photo"><span class="polaroid__initial" aria-hidden="true">${esc(initial.toUpperCase())}</span>${photo}</div>
              ${lifeLine ? `<figcaption>${esc(lifeLine)}</figcaption>` : ""}
            </figure>`;

  const tip = data.linked.length
    ? `<p class="tape-tip">Choose a name to read that philosopher's profile.</p>`
    : "<span></span>";

  const facts = statsHtml(statsFor(data)) + eraHtml(profile);

  return `
    <div class="dossier">
      <div class="file-wrap">${PAPERS}
        <article class="file" aria-labelledby="file-name">
          <header class="file__head">
            <p class="file__ghost" aria-hidden="true">Dossier</p>
            ${icon("hub-outline")}<p class="file__title">Philosophical connections</p>
          </header>
          <div class="file__grid">
            <div class="file__id">
              ${themeName ? `<p class="ticket">${esc(themeName)}</p>` : ""}
              <p class="file__kicker">${esc(kicker)}</p>
              <h3 class="file__name" id="file-name">${esc(name)}</h3>
              ${about ? `<p class="file__about">${esc(about)}</p>` : ""}
            </div>
            ${polaroid}
            <blockquote class="file__quote">
              ${icon("format-quote-open", "q-open")}
              <p>${esc(quote.text)}</p>
              ${cite ? `<footer class="file__cite">${esc(cite)}</footer>` : ""}
              ${icon("format-quote-close", "q-close")}
            </blockquote>
          </div>
          ${facts ? `<div class="file__facts">${facts}</div>` : ""}
          ${worksHtml(data.works)}
          ${ideasHtml(data.keyIdeas)}
          ${linkedHtml(data.linked)}
          ${clippingsHtml("Related quotes", data.related, { withAuthor: true })}
          ${clippingsHtml(`More from ${name}`, data.more, { withAuthor: false })}
          <footer class="file__foot">
            ${tip}
            <button type="button" class="ribbon" data-action="open-author" data-author-name="${esc(name)}" data-author-id="${esc(authorId)}">${icon("account-outline")}Read about ${esc(name)}</button>
          </footer>
        </article>
      </div>
    </div>`;
}