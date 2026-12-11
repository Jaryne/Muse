// ui.js
// Everything that changes the page is here: the header and menu, the theme reel, the reading cards,
// the compare / contrast note, the reflection sheet, the connections window, the chapter reader,
// the author profiles, the search results, the saved list and the data status window.
// main.js gives this file plain data. This file never talks to the network or to storage.
// Any text that comes from outside goes through esc() before it is put into the page.

import { profileToHtml } from "./authors.js";
import { THEMES, THEME_PROMPTS, pairingsForTheme } from "./data/pairings.js";
import { PAPERS, dossierHtml, hasDossierContent } from "./dossier.js";
import { quoteDetails } from "./philosophy.js";
import { COLLECTIONS, canReadChapter, translationName } from "./scripture.js";
import { esc, formatDate, icon, truncate } from "./util.js";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const DEFAULT_TITLE = "Muse | Scripture & Philosophy";
const VIEW_TITLES = { read: DEFAULT_TITLE, search: "Muse | Search", saved: "Muse | Saved" };

const reducedMotion = () => Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
const scrollBehavior = () => (reducedMotion() ? "auto" : "smooth");
const headerHeight = () => ($("#site-header") ? $("#site-header").offsetHeight : 0);
const setInert = (nodes, on) => nodes.forEach((node) => node && node.toggleAttribute("inert", on));

// On a big screen (the same size as in the stylesheet) the whole reading page fits the window
const fitQuery = window.matchMedia("(min-width: 1280px) and (min-height: 640px)");
export const isFitLayout = () => fitQuery.matches;

/* ------------------------------------------------------------------ setup */

// Builds the controls that depend on data, once, so buttons keep keyboard focus later.
export function initUi() {
  // One face on the reel's drum for each theme
  $("#reel-drum").innerHTML = THEMES.map((t, i) => `<div class="reel__face" style="--i:${i}">${esc(t.name)}</div>`).join("");
  syncReelAria();

  // One number button for each pairing (as many as the biggest theme has)
  const most = Math.max(...THEMES.map((t) => pairingsForTheme(t.id).length));
  $("#toolbar-nums").innerHTML = Array.from({ length: most }, (_, i) =>
    `<button type="button" class="tool-btn" data-pairing-index="${i}" aria-pressed="false" aria-label="Pairing ${i + 1}">${i + 1}<span class="tip" aria-hidden="true">Pairing ${i + 1}</span></button>`,
  ).join("");

  // The header gets a background once the page has scrolled
  const header = $("#site-header");
  const markScrolled = () => header.classList.toggle("is-scrolled", window.scrollY > 4);
  window.addEventListener("scroll", markScrolled, { passive: true });
  markScrolled();

  // The hamburger menu is for tablets and phones. Close it if the window grows past that size.
  const small = window.matchMedia("(max-width: 1023px)");
  small.addEventListener("change", (event) => {
    if (!event.matches) closeMenu();
  });

  watchSizes();

  // The one entrance: the sheets behind each card fan out
  const stage = $("#stage");
  stage.classList.add("is-dealing");
  setTimeout(() => stage.classList.remove("is-dealing"), 1800);
}

// Puts the page in a theme. The colours, the plants, the reel and the card sheets all follow.
export function applyTheme(themeId) {
  if (document.body.dataset.theme !== themeId) document.body.dataset.theme = themeId;
}

const MODE_NAMES = { compare: "Compare", contrast: "Contrast" };

// Brings the controls in step with what is showing.
export function syncControls({ themeId, pairingIndex, total, mode }) {
  const theme = THEMES.find((t) => t.id === themeId);
  $("#theme-blurb").textContent = theme ? theme.blurb : "";
  for (const btn of $$("[data-pairing-index]")) {
    const index = Number(btn.dataset.pairingIndex);
    btn.hidden = index >= total;
    btn.setAttribute("aria-pressed", String(index === pairingIndex));
  }
  for (const btn of $$(".tool-btn[data-mode]")) btn.setAttribute("aria-pressed", String(btn.dataset.mode === mode));

  // The toggle in the header shows which of the three modes is on
  const toggle = $("#mode-toggle");
  toggle.dataset.state = mode || "muse";
  toggle.setAttribute("aria-label", `Reading mode: ${MODE_NAMES[mode] || "Muse"}. Press to change.`);
}

// The big word beside the reel: Muse, Compare or Contrast.
export function setModeTitle(mode) {
  const title = $("#mode-title");
  const text = $("#mode-title-text");
  const next = MODE_NAMES[mode] || "Muse";
  if (text.textContent === next) return;
  text.textContent = next;
  title.classList.remove("is-swapping");
  void title.offsetWidth; // restart the animation
  title.classList.add("is-swapping");
  setTimeout(() => title.classList.remove("is-swapping"), 450);
}

/* ------------------------------------------------------- fitting the text */

const SMALLEST_TEXT = 15; // px: the quote text never shrinks below this
const SMALLEST_NOTE = 13;

// On a big screen the cards have a fixed height. If a quote is too long for its card,
// the text is made a little smaller until it fits.
function fitCardText(card) {
  const text = $(".quote-text", card);
  if (!text) return;
  text.style.fontSize = ""; // start from the size in the stylesheet
  if (!isFitLayout()) return;
  let size = parseFloat(window.getComputedStyle(text).fontSize);
  while (size > SMALLEST_TEXT && text.scrollHeight > text.clientHeight + 1) {
    size -= 0.5;
    text.style.fontSize = `${size}px`;
  }
}

// The same for the compare / contrast note in the middle.
function fitNote() {
  const note = $(".note-paper");
  if (!note) return;
  note.style.fontSize = "";
  if (!isFitLayout()) return;
  const top = note.getBoundingClientRect().top;
  // the text must end above the bottom padding, so the space at the bottom matches the space at the top
  const fits = () => {
    const bottom = note.lastElementChild.getBoundingClientRect().bottom - top;
    return bottom <= note.clientHeight - parseFloat(window.getComputedStyle(note).paddingBottom) + 1;
  };
  let size = parseFloat(window.getComputedStyle(note).fontSize);
  while (size > SMALLEST_NOTE && !fits()) {
    size -= 0.5;
    note.style.fontSize = `${size}px`;
  }
}

function fitAll() {
  fitCardText($("#card-scripture"));
  fitCardText($("#card-philosophy"));
  fitNote();
}

// Fits the text again whenever a card changes size, and tells the stylesheet how tall the open sheet is.
function watchSizes() {
  if (typeof window.ResizeObserver !== "function") return;
  const cards = new window.ResizeObserver(fitAll);
  cards.observe($("#card-scripture"));
  cards.observe($("#card-philosophy"));
  cards.observe($("#mode-panels"));

  const sheet = new window.ResizeObserver(() => {
    document.documentElement.style.setProperty("--sheet-h", `${$("#sheet").offsetHeight}px`);
  });
  sheet.observe($("#sheet"));

  fitQuery.addEventListener("change", fitAll);
}

// On smaller screens the page scrolls, so a card that gets taller or shorter would make the page jump.
// This makes the change and then grows or shrinks the box smoothly from the old height to the new one.
let resizeTimer = null;

function smoothResize(box, change) {
  // On a big screen the cards never change height, so there is nothing to animate
  if (isFitLayout() || reducedMotion()) {
    change();
    return;
  }
  const before = box.offsetHeight; // the height on screen right now
  clearTimeout(resizeTimer);
  box.style.transition = "none";
  box.style.height = "";
  change();
  const after = box.offsetHeight; // the height with the new content
  if (before === after) {
    box.style.transition = "";
    return;
  }
  box.style.height = `${before}px`;
  void box.offsetHeight; // apply the starting height before animating
  box.style.transition = "height 0.45s cubic-bezier(0.2, 0.8, 0.25, 1)";
  box.style.height = `${after}px`;
  resizeTimer = setTimeout(() => {
    box.style.height = "";
    box.style.transition = "";
  }, 480);
}

/* ------------------------------------------------------------------- reel */

// The theme reel is a six-sided drum seen through one window, like one reel of a slot machine.
// `pos` counts faces, so the theme showing is pos modulo six. Moving it is a CSS transition on --pos.
// While it is being dragged, pos can sit between two faces.
const reel = { pos: 0, startPos: 0, timer: null };
const faces = THEMES.length;

export const reelIndex = () => ((Math.round(reel.pos) % faces) + faces) % faces;

function syncReelAria() {
  const win = $("#reel-window");
  if (!win) return;
  const index = reelIndex();
  win.setAttribute("aria-valuenow", String(index + 1));
  win.setAttribute("aria-valuetext", THEMES[index].name);
}

function setReelPos(pos, ms, ease) {
  reel.pos = pos;
  const el = $("#reel");
  el.style.setProperty("--spin-ms", `${ms}ms`);
  if (ease) el.style.setProperty("--spin-ease", ease);
  $("#reel-drum").style.setProperty("--pos", String(pos));
  syncReelAria();
}

// Jump to a theme without any motion (first load, or opening a saved pairing).
export function reelSet(index) {
  setReelPos(reel.pos - reelIndex() + index, 0);
}

const STEP_EASE = "cubic-bezier(0.25, 1, 0.4, 1.12)";

// Move one face up (-1) or down (1). Returns the theme index now showing.
export function reelStep(direction) {
  setReelPos(reel.pos + (direction < 0 ? -1 : 1), reducedMotion() ? 0 : 460, STEP_EASE);
  return reelIndex();
}

// Move to a theme by the shortest way round. Returns the theme index now showing.
export function reelGoto(index) {
  let delta = (((index - reelIndex()) % faces) + faces) % faces;
  if (delta > faces / 2) delta -= faces;
  setReelPos(reel.pos + delta, reducedMotion() ? 0 : 560, STEP_EASE);
  return reelIndex();
}

// Dragging the reel: grab it, move it by a number of faces (a fraction is fine), then let go.
export function reelGrab() {
  reel.pos = Math.round(reel.pos);
  reel.startPos = reel.pos;
  $("#reel-drum").classList.add("is-held");
  $("#reel-window").classList.add("is-dragging");
}

export function reelDragBy(offset) {
  reel.pos = reel.startPos + offset;
  $("#reel-drum").style.setProperty("--pos", String(reel.pos));
  syncReelAria();
}

// Lets go: the reel settles on the nearest face. Returns the theme index now showing.
export function reelDrop() {
  $("#reel-drum").classList.remove("is-held");
  $("#reel-window").classList.remove("is-dragging");
  setReelPos(Math.round(reel.pos), reducedMotion() ? 0 : 380, STEP_EASE);
  return reelIndex();
}

// The gear turns three times as the reel spins, on top of its slow idle turn.
function spinGear(ms) {
  const gear = $("#gear .icon");
  if (!gear || typeof gear.animate !== "function") return;
  gear.animate(
    [{ transform: "rotate(0deg)" }, { transform: "rotate(1080deg)" }],
    { duration: ms, easing: "cubic-bezier(0.12, 0.72, 0.2, 1)", composite: "add" },
  );
}

// Spins like a slot machine and settles on a theme: two or three full turns plus the way to the target,
// a fast start that slows down and clicks into place. Finishes once it has landed.
export function reelSpin(index) {
  const forward = (((index - reelIndex()) % faces) + faces) % faces;
  const total = forward + faces * (2 + Math.floor(Math.random() * 2));
  if (reducedMotion()) {
    setReelPos(reel.pos + total, 0);
    return Promise.resolve();
  }
  const ms = 2300 + Math.round(Math.random() * 500);
  const el = $("#reel");
  el.classList.add("is-spinning");
  spinGear(ms);
  setReelPos(reel.pos + total, ms, "cubic-bezier(0.1, 0.7, 0.2, 1.03)");
  return new Promise((resolve) => {
    clearTimeout(reel.timer);
    reel.timer = setTimeout(() => {
      el.classList.remove("is-spinning");
      resolve();
    }, ms + 60);
  });
}

/* -------------------------------------------------------------------- menu */

export const isMenuOpen = () => $("#site-header").classList.contains("is-menu-open");

export function openMenu() {
  $("#site-header").classList.add("is-menu-open");
  $("#scrim").classList.add("is-open");
  const btn = $("#menu-btn");
  btn.setAttribute("aria-expanded", "true");
  btn.setAttribute("aria-label", "Close menu");
  setInert([$("#main"), $(".site-footer"), $("#sheet")], true);
}

export function closeMenu({ returnFocus = false } = {}) {
  if (!isMenuOpen()) return;
  $("#site-header").classList.remove("is-menu-open");
  $("#scrim").classList.remove("is-open");
  const btn = $("#menu-btn");
  btn.setAttribute("aria-expanded", "false");
  btn.setAttribute("aria-label", "Open menu");
  setInert([$("#main"), $(".site-footer"), $("#sheet")], false);
  if (returnFocus) btn.focus();
}

/* ------------------------------------------------------------------ views */

export function showView(view, { focus = false } = {}) {
  for (const name of Object.keys(VIEW_TITLES)) {
    const section = $(`#view-${name}`);
    if (section) section.hidden = name !== view;
  }
  for (const btn of $$(".nav-btn[data-view]")) {
    if (btn.dataset.view === view) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  }
  document.body.dataset.view = view;
  document.title = VIEW_TITLES[view] ?? DEFAULT_TITLE;

  // The reflection sheet belongs to the reading view only.
  const sheet = $("#sheet");
  if (sheet) {
    sheet.hidden = view !== "read";
    if (view !== "read") closeSheet({ restore: false });
  }
  closeMenu();

  if (focus) {
    const heading = $(`#view-${view} h1`);
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }
    window.scrollTo(0, 0);
  }
}

// Moves keyboard focus to an element that is not normally focusable (a heading, say).
export function focusElement(selector) {
  const el = $(selector);
  if (!el) return;
  if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
  el.focus();
}

// Makes sure the reel is on screen before it spins (Surprise me can be used from far down the page).
export function revealReel() {
  const rect = $("#reel").getBoundingClientRect();
  const top = headerHeight();
  if (rect.top >= top && rect.bottom <= window.innerHeight) return;
  window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - top - 24), behavior: scrollBehavior() });
}

// On a smaller screen the note opens below the cards. Once it has opened, scroll down to it.
export function revealPanels() {
  setTimeout(() => {
    const panels = $("#mode-panels");
    if (!panels.children.length) return;
    const rect = panels.getBoundingClientRect();
    if (rect.top > window.innerHeight * 0.6 || rect.top < headerHeight()) {
      panels.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
    }
  }, reducedMotion() ? 0 : 500);
}

export function setPressed(button, pressed) {
  button.setAttribute("aria-pressed", String(Boolean(pressed)));
}

export function updateSavedCount(count) {
  const badge = $("#saved-count");
  badge.hidden = count === 0;
  badge.textContent = String(count);
  badge.setAttribute("aria-label", `${count} saved`);
}

let toastTimer = null;
let toastClearTimer = null;

export function toast(message) {
  const el = $("#toast");
  clearTimeout(toastTimer);
  clearTimeout(toastClearTimer);
  el.textContent = message;
  el.classList.add("is-visible");
  toastTimer = setTimeout(() => {
    el.classList.remove("is-visible");
    // Empty the box once it has faded out, so no invisible text is left on the page.
    toastClearTimer = setTimeout(() => {
      el.textContent = "";
    }, 400);
  }, 2800);
}

// Screen-reader-only announcement (no visual toast).
export function announce(message) {
  const el = $("#announcer");
  el.textContent = "";
  setTimeout(() => {
    el.textContent = message;
  }, 50);
}

/* ------------------------------------------------------ reflection sheet */

let sheetScroll = 0;

// The parts of the page that go quiet while the sheet is open. They are also switched off for the keyboard
// and screen readers, so only the cards and the sheet can be used.
const behindSheet = () => [...$$(".site-header > *"), $(".headline"), $(".standfirst"), $(".toolbar"), $("#mode-panels"), $(".site-footer")];

export const isSheetOpen = () => $("#sheet").classList.contains("is-open");

// Pulls the sheet up. On a smaller screen the cards are scrolled to sit just under the header, above the sheet.
export function openSheet() {
  const sheet = $("#sheet");
  if (!sheet || sheet.hidden || isSheetOpen()) return;
  sheetScroll = window.scrollY;
  $("#sheet-panel").removeAttribute("inert");
  setInert(behindSheet(), true);
  sheet.classList.add("is-open");
  document.body.classList.add("is-reflecting");
  const tab = $("#sheet-tab");
  tab.setAttribute("aria-expanded", "true");
  tab.setAttribute("aria-label", "Close your reflection");
  if (isFitLayout()) return;
  requestAnimationFrame(() => {
    const top = $("#cards").getBoundingClientRect().top + window.scrollY - headerHeight() - 20;
    window.scrollTo({ top: Math.max(0, top), behavior: scrollBehavior() });
  });
}

export function closeSheet({ restore = true } = {}) {
  const sheet = $("#sheet");
  if (!sheet || !isSheetOpen()) return;
  sheet.classList.remove("is-open");
  document.body.classList.remove("is-reflecting");
  setInert(behindSheet(), false);
  $("#sheet-panel").setAttribute("inert", "");
  const tab = $("#sheet-tab");
  tab.setAttribute("aria-expanded", "false");
  tab.setAttribute("aria-label", "Open your reflection");
  if (restore && !isFitLayout()) window.scrollTo({ top: sheetScroll, behavior: scrollBehavior() });
}

// The writing box moves sideways when the list of reflections beside it appears or disappears.
// This slides it from where it was (oldLeft) to where it is now, instead of jumping.
export function slideFrom(element, oldLeft) {
  const shift = oldLeft - element.getBoundingClientRect().left;
  if (!shift || !$("#sheet").classList.contains("is-open")) return;
  element.style.transition = "none";
  element.style.transform = `translateX(${shift}px)`;
  element.getBoundingClientRect(); // makes the browser use this position before the slide starts
  element.style.transition = "transform 0.5s var(--ease)";
  element.style.transform = "";
}

// The save button shows a check mark for a moment after the reflection is saved.
export function markSaved(button) {
  button.classList.add("is-saved");
  setTimeout(() => button.classList.remove("is-saved"), 1800);
}

/* -------------------------------------------------- card shuffle and flip */

// Deals the next pairing like a deck of cards: a copy of the card on top is lifted out and slipped to the back
// while the real card, already showing the new pairing, comes forward.
// The copies are only decoration, so they are hidden from screen readers and have no ids.
export function shuffleDecks() {
  if (reducedMotion()) return;
  for (const id of ["card-scripture", "card-philosophy"]) {
    const card = $(`#${id}`);
    if (!card || !card.firstElementChild) continue;
    const ghost = card.cloneNode(true);
    ghost.removeAttribute("id");
    ghost.removeAttribute("aria-labelledby");
    ghost.removeAttribute("aria-busy");
    for (const node of $$("[id]", ghost)) node.removeAttribute("id");
    ghost.setAttribute("aria-hidden", "true");
    ghost.setAttribute("inert", "");
    ghost.classList.remove("is-arriving", "is-flipping-in", "is-flipping-out");
    ghost.classList.add("card--ghost");
    card.parentElement.appendChild(ghost);
    const drop = (event) => {
      if (!event || event.target === ghost) ghost.remove();
    };
    ghost.addEventListener("animationend", drop);
    setTimeout(() => ghost.remove(), 1200);

    card.classList.remove("is-arriving");
    void card.offsetWidth; // restart the animation
    card.classList.add("is-arriving");
    card.addEventListener("animationend", (event) => {
      if (event.target === card) card.classList.remove("is-arriving");
    });
  }
}

// Turns the scripture card over. `swap` runs while the card is edge-on, so the new text arrives on the other side.
export function flipCard(swap) {
  if (reducedMotion()) {
    swap();
    return Promise.resolve();
  }
  const card = $("#card-scripture");
  card.classList.remove("is-arriving");
  card.classList.add("is-flipping-out");
  return new Promise((resolve) => {
    setTimeout(() => {
      swap();
      card.classList.remove("is-flipping-out");
      card.classList.add("is-flipping-in");
      setTimeout(() => {
        card.classList.remove("is-flipping-in");
        resolve();
      }, 360);
    }, 230);
  });
}

/* ------------------------------------------------------------ reading cards */

function bookmarkButton(action, saved, what) {
  return `<button type="button" class="bookmark" data-action="${esc(action)}" aria-pressed="${saved}" aria-label="Save ${esc(what)}">${icon("bookmark-outline", "bm-off")}${icon("bookmark", "bm-on")}</button>`;
}

// Shown on a card when the live source failed and a saved copy is showing instead.
function noticeHtml({ what, reason, retry }) {
  return `
    <div class="card__notice" role="note">
      <p><strong>Showing ${esc(what)}.</strong> ${esc(reason || "The live source could not be reached.")}</p>
      <button type="button" class="link-btn" data-action="${esc(retry)}">Try again</button>
    </div>`;
}

// Puts new content in a card. On a smaller screen the page height changes smoothly.
function setCard(el, html) {
  smoothResize($("#cards"), () => {
    el.innerHTML = html;
    fitCardText(el);
  });
}

export function renderScriptureCard(passage, saved = false) {
  const el = $("#card-scripture");
  if (!passage) {
    el.setAttribute("aria-busy", "true");
    setCard(el, `<div class="card__body"><h2 class="visually-hidden" id="scripture-heading">Scripture</h2><p class="skeleton">Loading passage…</p></div>`);
    return;
  }
  el.removeAttribute("aria-busy");
  const notice =
    passage.source === "curated"
      ? noticeHtml({ what: "a saved excerpt", reason: passage.error, retry: "retry-scripture" })
      : "";
  const current = COLLECTIONS.find((c) => c.id === passage.collection) ?? COLLECTIONS[0];
  const other = COLLECTIONS.find((c) => c.id !== current.id) ?? COLLECTIONS[1];
  const translation = translationName(passage);
  const chapter = canReadChapter(passage.ref)
    ? `<button type="button" class="card-link" data-action="open-chapter" data-ref="${esc(passage.ref)}" data-translation="${esc(passage.translation)}">Read full chapter</button>`
    : "";
  setCard(el, `
    <div class="card__body">
      <div class="card__head">
        <div class="card__id">
          <button type="button" class="flip" data-action="flip-collection" aria-label="${esc(current.label)}. Switch to ${esc(other.label)}">
            <span>${esc(current.label)}</span>${icon("swap-horizontal")}
          </button>
          <h2 class="card__title" id="scripture-heading">${esc(passage.ref)}</h2>
          ${translation ? `<p class="card__meta">${esc(translation)}</p>` : ""}
        </div>
        ${bookmarkButton("save-current-scripture", saved, "passage")}
      </div>
      <blockquote class="quote-text">${esc(passage.text)}</blockquote>
      ${notice}
      <div class="card__foot">${chapter}</div>
    </div>`);
}

export function renderQuoteCard(quote, saved = false) {
  const el = $("#card-philosophy");
  if (!quote) {
    el.setAttribute("aria-busy", "true");
    setCard(el, `<div class="card__body"><h2 class="visually-hidden" id="philosophy-heading">Philosophy</h2><p class="skeleton">Loading quote…</p></div>`);
    return;
  }
  el.removeAttribute("aria-busy");
  const notice =
    quote.source === "curated"
      ? noticeHtml({ what: "a saved quote", reason: quote.error, retry: "retry-quote" })
      : "";
  const details = quoteDetails(quote);
  const about = quote.author
    ? `<button type="button" class="card-link" data-action="open-author" data-author-name="${esc(quote.author)}" data-author-id="${esc(quote.authorId ?? "")}">Read about ${esc(quote.author)}</button>`
    : "";
  setCard(el, `
    <div class="card__body">
      <div class="card__head">
        <div class="card__id">
          <p class="card__label">Philosophy</p>
          <h2 class="card__title" id="philosophy-heading">${esc(quote.author || "Unknown author")}</h2>
          ${details ? `<p class="card__meta">${esc(details)}</p>` : ""}
        </div>
        ${bookmarkButton("save-current-quote", saved, "quote")}
      </div>
      <blockquote class="quote-text">&ldquo;${esc(quote.text)}&rdquo;</blockquote>
      ${notice}
      <div class="card__foot">
        ${about}
        <button type="button" class="card-link" data-action="open-connections">Philosophical connections</button>
      </div>
    </div>`);
}

/* --------------------------------------------------- compare / contrast */

// The note between the cards: a short text about the pairing and three questions.
function notePaperHtml(kind, pairing, themeId) {
  const prompts = THEME_PROMPTS[themeId]?.[kind] ?? [];
  const title = kind === "compare" ? "Look for shared ground" : "Look for differences";
  const text = kind === "compare" ? pairing.compare : pairing.contrast;
  return `
    <div class="mid__clip">
      <section class="note-paper" aria-labelledby="note-title">
        <h2 id="note-title" class="note-paper__title">${title}</h2>
        <p class="note-paper__text">${esc(text)}</p>
        <h3 class="note-paper__sub">Questions to consider</h3>
        <ul class="prompt-list">${prompts.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
      </section>
    </div>`;
}

let noteTimer = null;
let layoutTimer = null;

// On a big screen the note sits in the middle column, between the cards. On smaller screens it opens below them.
const FADE_OUT = 200; // ms, a little longer than the fade-out in the stylesheet (.decks.is-changing)

// The middle column opens and closes while the cards are faded out, then the cards fade back in.
// Sliding the cards narrower made their text re-wrap on every frame, which looked like shaking.
function changeLayout(change) {
  const cards = $("#cards");
  clearTimeout(layoutTimer);
  cards.classList.add("is-changing");
  layoutTimer = setTimeout(() => {
    layoutTimer = null;
    change();
    cards.classList.remove("is-changing");
  }, FADE_OUT);
}

// Shows the note for whichever mode is on, or folds it away when there is none.
export function renderModePanels({ pairing, themeId, mode }) {
  const box = $("#mode-panels");
  const cards = $("#cards");
  const key = mode ? `${mode}:${pairing.id}` : "";
  if (box.dataset.key === key) return; // already showing this one
  box.dataset.key = key;
  clearTimeout(noteTimer);
  const fades = isFitLayout() && !reducedMotion(); // big screens: the cards fade while the middle column changes

  if (!mode) {
    const note = $(".note-paper", box);
    if (!note && !cards.classList.contains("has-note") && !layoutTimer) return; // nothing is open
    if (fades) {
      changeLayout(() => {
        cards.classList.remove("has-note");
        box.innerHTML = "";
      });
    } else {
      // stacked cards: the note fades while its row folds shut, then it is removed
      cards.classList.remove("has-note");
      if (note) note.classList.add("is-leaving");
      noteTimer = setTimeout(() => {
        box.innerHTML = "";
      }, reducedMotion() ? 0 : 600);
    }
    return;
  }

  const showNote = (swapped) => {
    cards.classList.add("has-note");
    box.innerHTML = notePaperHtml(mode, pairing, themeId);
    if (swapped) $(".note-paper", box).classList.add("is-swapped");
    fitNote();
  };
  const oldNote = $(".note-paper", box);
  const wasOpen = cards.classList.contains("has-note") && !layoutTimer;
  if (fades && !wasOpen) {
    changeLayout(() => showNote(false));
  } else if (oldNote && wasOpen && !reducedMotion()) {
    // compare to contrast (or the next pairing): the old note fades out, then the new one fades in
    oldNote.classList.add("is-leaving");
    noteTimer = setTimeout(() => showNote(true), 200);
  } else {
    showNote(false);
  }
}

/* ------------------------------------------------------------ connections */

const dossierNote = (inner) => `<div class="dossier dossier--note"><div class="file-wrap">${PAPERS}<div class="file file--note">${inner}</div></div></div>`;

export function openConnectionsDialog(author) {
  $("#connections-title").textContent = author ? `Philosophical connections: ${author}` : "Philosophical connections";
  $("#connections-body").innerHTML = dossierNote(`<p class="skeleton">Gathering the file…</p>`);
  openDialog($("#connections-dialog"));
  fitDossier();
}

// The portrait fades in over the letter once it has loaded. If it cant load, the letter will stay.
function watchPortrait(body) {
  const picture = $(".polaroid__img", body);
  if (!picture) return;
  if (picture.complete) {
    if (picture.naturalWidth > 0) picture.classList.add("is-loaded");
    else picture.remove();
    return;
  }
  picture.addEventListener("load", () => picture.classList.add("is-loaded"));
  picture.addEventListener("error", () => picture.remove());
}

// On a wide window the file is laid out in columns at a fixed size (see "The philosopher file on wide screens" in the stylesheet) and then shrunk with the CSS zoom property just enough to fit the window, so all of it shows at once.
// The zoom is only worked out when the file opens or the window is resized. If someone zooms the page in
// afterwards, it stays as it is, so the small print can be read by zooming in.
const wideFile = window.matchMedia("(min-width: 960px) and (orientation: landscape)");
const SMALLEST_FILE = 0.5; // below this the file is left to scroll
const FILE_COLUMNS = [4, 5, 6, 3]; // the numbers of columns to try, in this order
let pageRatio = window.devicePixelRatio;

function fitDossier() {
  const dialog = $("#connections-dialog");
  const body = $("#connections-body");
  const dossier = $(".dossier", body);
  if (!dialog.open || !dossier) return;
  dossier.style.zoom = "";
  dossier.style.removeProperty("--columns");
  dialog.style.removeProperty("--close-right");
  if (!wideFile.matches) return;

  // How much of its natural size the file can keep and still fit in the window for each number of columns.
  // The first number of columns that fits at full size wins. If none does, the one that keeps the most win.
  const fitsWith = (columns) => {
    dossier.style.setProperty("--columns", columns);
    return Math.min(1, body.offsetWidth / dossier.offsetWidth, body.offsetHeight / dossier.offsetHeight);
  };
  let columns = FILE_COLUMNS[0];
  let fits = 0;
  for (const tryColumns of FILE_COLUMNS) {
    const tryFits = fitsWith(tryColumns);
    if (tryFits > fits) {
      columns = tryColumns;
      fits = tryFits;
    }
    if (tryFits === 1) break;
  }
  dossier.style.setProperty("--columns", columns);
  const zoom = Math.max(SMALLEST_FILE, Math.floor(fits * 100) / 100);
  dossier.style.zoom = zoom;

  // the close button sits at the top right corner of the papers
  const gap = (body.offsetWidth - dossier.offsetWidth * zoom) / 2;
  dialog.style.setProperty("--close-right", `${Math.max(18, gap + 60 * zoom)}px`);
}

window.addEventListener("resize", () => {
  // Zooming the page changes the pixel ratio and resizing the window does not
  const zoomed = window.devicePixelRatio !== pageRatio;
  pageRatio = window.devicePixelRatio;
  if (!zoomed) fitDossier();
});
wideFile.addEventListener("change", fitDossier);

// `status` is 'loading', 'ready' or 'none'.
export function renderConnections(status, { quote = null, data = null, themeName = "" } = {}) {
  const body = $("#connections-body");
  if (status === "loading") {
    body.innerHTML = dossierNote(`<p class="skeleton">Gathering the file…</p>`);
    fitDossier();
    return;
  }
  if (status === "ready" && quote && hasDossierContent(data)) {
    body.innerHTML = dossierHtml({ quote, data, themeName });
    watchPortrait(body);
  } else {
    body.innerHTML = dossierNote(`<p class="fine">No connections found for this quote.</p>`);
  }
  body.scrollTop = 0;
  fitDossier();
  if (document.fonts) document.fonts.ready.then(fitDossier);
}

/* ------------------------------------------------------------ reflections */

function reflectionMeta(r) {
  const t = r.target ?? {};
  const about = [t.scriptureRef, t.quoteAuthor].filter(Boolean).join(" and ");
  let written = `Written ${formatDate(r.createdAt)}`;
  if (about) written += ` on ${about}`;
  if (t.themeName) written += ` (${t.themeName})`;
  const edited = r.updatedAt && r.updatedAt !== r.createdAt ? ` Edited ${formatDate(r.updatedAt)}.` : "";
  return `${written}.${edited}`;
}

function reflectionHtml(r, { editing, confirming, withPairingLink, scope }) {
  const t = r.target ?? {};
  const meta = reflectionMeta(r);
  const id = esc(r.id);

  if (editing) {
    return `
      <article class="note" data-reflection-id="${id}">
        <p class="note__meta">${esc(meta)}</p>
        <label class="field-label" for="edit-${scope}-${id}">Edit reflection</label>
        <textarea id="edit-${scope}-${id}" rows="4" maxlength="4000">${esc(r.text)}</textarea>
        <div class="note__actions">
          <button type="button" class="icon-btn" data-action="save-edit" data-id="${id}" aria-label="Save changes">${icon("check")}</button>
          <button type="button" class="icon-btn" data-action="cancel-edit" data-id="${id}" aria-label="Cancel">${icon("close")}</button>
        </div>
      </article>`;
  }
  if (confirming) {
    return `
      <article class="note note--confirm" data-reflection-id="${id}">
        <p class="note__meta">${esc(meta)}</p>
        <p class="note__text">${esc(truncate(r.text, 160))}</p>
        <p class="note__ask" role="alert">Delete this reflection? This can't be undone.</p>
        <div class="note__actions">
          <button type="button" class="btn btn--small btn--danger" data-action="confirm-delete" data-id="${id}">${icon("delete-outline")}Delete</button>
          <button type="button" class="btn btn--small" data-action="cancel-delete" data-id="${id}">Keep it</button>
        </div>
      </article>`;
  }
  const pairingLink =
    withPairingLink && t.pairingId
      ? `<button type="button" class="btn btn--small" data-action="open-pairing" data-pairing-id="${esc(t.pairingId)}">${icon("open-in-new")}Open pairing</button>`
      : "";
  return `
    <article class="note" data-reflection-id="${id}">
      <p class="note__meta">${esc(meta)}</p>
      <p class="note__text">${esc(r.text)}</p>
      <div class="note__actions">
        <button type="button" class="btn btn--small" data-action="edit-reflection" data-id="${id}">${icon("pencil-outline")}Edit</button>
        <button type="button" class="btn btn--small btn--danger" data-action="delete-reflection" data-id="${id}">${icon("delete-outline")}Delete</button>
        ${pairingLink}
      </div>
    </article>`;
}

export function renderReflectionList(container, reflections, { editingId = null, confirmingId = null, withPairingLink = false, emptyText = "", scope = "sheet" } = {}) {
  if (!reflections.length) {
    container.innerHTML = emptyText ? `<p class="empty">${esc(emptyText)}</p>` : "";
    return;
  }
  container.innerHTML = reflections
    .map((r) => reflectionHtml(r, { editing: r.id === editingId, confirming: r.id === confirmingId, withPairingLink, scope }))
    .join("");
}

/* ----------------------------------------------------------------- search */

const GROUPS = [
  ["bible", "The Bible"],
  ["bom", "The Book of Mormon"],
  ["philosophy", "Philosophy"],
];

function collectionTag(r) {
  if (r.collection === "bom") return "Book of Mormon";
  return r.translation ? `Bible (${r.translation})` : "Bible";
}

const chapterLink = (ref, translation) =>
  canReadChapter(ref)
    ? `<button type="button" class="card-link" data-action="open-chapter" data-ref="${esc(ref)}" data-translation="${esc(translation ?? "")}">Read full chapter</button>`
    : "";

const aboutLink = (name, id) =>
  name ? `<button type="button" class="card-link" data-action="open-author" data-author-name="${esc(name)}" data-author-id="${esc(id ?? "")}">Read about ${esc(name)}</button>` : "";

function resultHtml(r, index, saved) {
  if (r.type === "author") {
    return `
      <article class="result">
        <div class="result__top"><h3 class="result__title">${esc(r.name)}</h3><span class="tag">Philosopher</span></div>
        ${r.school ? `<p class="result__text">School of thought: ${esc(r.school)}</p>` : ""}
        <div class="result__actions">${aboutLink(r.name, r.id)}</div>
      </article>`;
  }
  if (r.type === "quote") {
    const details = quoteDetails(r);
    return `
      <article class="result">
        <div class="result__top">
          <h3 class="result__title">${esc(r.author || "Unknown author")}</h3>
          <span class="tag">Quote</span>
          ${details ? `<span class="fine">${esc(details)}</span>` : ""}
        </div>
        <p class="result__text">&ldquo;${esc(truncate(r.text, 420))}&rdquo;</p>
        <div class="result__actions">${aboutLink(r.author, r.authorId)}</div>
        <button type="button" class="bookmark" data-action="save-result" data-index="${index}" aria-pressed="${saved}" aria-label="Save quote">${icon("bookmark-outline", "bm-off")}${icon("bookmark", "bm-on")}</button>
      </article>`;
  }
  return `
    <article class="result">
      <div class="result__top"><h3 class="result__title">${esc(r.ref || "Book of Mormon passage")}</h3><span class="tag">${esc(collectionTag(r))}</span></div>
      <p class="result__text">${esc(truncate(r.text, 420))}</p>
      ${r.ref ? `<div class="result__actions">${chapterLink(r.ref, r.translation)}</div>` : ""}
      ${r.ref ? `<button type="button" class="bookmark" data-action="save-result" data-index="${index}" aria-pressed="${saved}" aria-label="Save passage">${icon("bookmark-outline", "bm-off")}${icon("bookmark", "bm-on")}</button>` : ""}
    </article>`;
}

export function renderSearchStatus(message) {
  $("#search-status").textContent = message;
}

export function renderSearchLoading(query) {
  renderSearchStatus(`Searching for "${query}"…`);
  $("#search-results").innerHTML = "";
  $("#search-results").setAttribute("aria-busy", "true");
}

export function renderSearchResults({ query, results, notes }, isSaved) {
  const count = results.length;
  const summary = count
    ? `${count} result${count === 1 ? "" : "s"} for "${query}"`
    : `No results for "${query}".`;
  $("#search-status").innerHTML = `${esc(summary)}${notes.map((n) => `<span class="warn">${esc(n)}</span>`).join("")}`;

  const target = $("#search-results");
  target.removeAttribute("aria-busy");
  target.innerHTML = GROUPS.map(([key, label]) => {
    const items = results.map((r, index) => ({ r, index })).filter(({ r }) => r.source === key);
    if (!items.length) return "";
    return `
      <section class="saved-section" aria-labelledby="results-${key}">
        <h2 id="results-${key}">${esc(label)} <span class="fine">(${items.length})</span></h2>
        <div class="result-list">${items.map(({ r, index }) => resultHtml(r, index, r.type === "author" ? false : isSaved(r))).join("")}</div>
      </section>`;
  }).join("");
}

/* ------------------------------------------------------------------ saved */

function savedScriptureHtml(b) {
  return `
    <article class="result">
      <div class="result__top"><h3 class="result__title">${esc(b.ref)}</h3><span class="tag">${esc(collectionTag(b))}</span></div>
      <p class="result__text">${esc(truncate(b.text, 420))}</p>
      <div class="result__actions">
        ${chapterLink(b.ref, b.translation)}
        <button type="button" class="btn btn--small btn--danger" data-action="remove-scripture" data-id="${esc(b.id)}">${icon("delete-outline")}Remove passage</button>
      </div>
    </article>`;
}

function savedQuoteHtml(q) {
  const details = quoteDetails(q);
  return `
    <article class="result">
      <div class="result__top">
        <h3 class="result__title">${esc(q.author || "Unknown author")}</h3>
        <span class="tag">Quote</span>
        ${details ? `<span class="fine">${esc(details)}</span>` : ""}
      </div>
      <p class="result__text">&ldquo;${esc(truncate(q.text, 420))}&rdquo;</p>
      <div class="result__actions">
        ${aboutLink(q.author, q.authorId)}
        <button type="button" class="btn btn--small btn--danger" data-action="remove-quote" data-id="${esc(q.id)}">${icon("delete-outline")}Remove quote</button>
      </div>
    </article>`;
}

export function renderSaved({ scripture, quotes, reflections, editingId, confirmingId }) {
  $("#saved-body").innerHTML = `
    <section class="saved-section" aria-labelledby="saved-scripture-title">
      <h2 id="saved-scripture-title">Scripture</h2>
      ${scripture.length
      ? `<div class="result-list">${scripture.map(savedScriptureHtml).join("")}</div>`
      : `<p class="empty">No saved passages yet.</p>`}
    </section>
    <section class="saved-section" aria-labelledby="saved-quotes-title">
      <h2 id="saved-quotes-title">Philosophy quotes</h2>
      ${quotes.length
      ? `<div class="result-list">${quotes.map(savedQuoteHtml).join("")}</div>`
      : `<p class="empty">No saved quotes yet.</p>`}
    </section>
    <section class="saved-section" aria-labelledby="saved-reflections-title">
      <h2 id="saved-reflections-title">Reflections</h2>
      <div id="saved-reflections" class="reflection-list"></div>
    </section>`;
  renderReflectionList($("#saved-reflections"), reflections, {
    editingId,
    confirmingId,
    withPairingLink: true,
    scope: "saved",
    emptyText: "No reflections yet.",
  });
}

/* ---------------------------------------------------------------- dialogs */

function openDialog(dialog) {
  if (dialog.open) return;
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

export function closeDialog(dialog) {
  if (!dialog.open) return;
  if (typeof dialog.close === "function") dialog.close();
  else dialog.removeAttribute("open");
}

export function openChapterDialog(ref) {
  $("#chapter-title").textContent = ref;
  $("#chapter-body").innerHTML = `<p class="skeleton">Loading chapter…</p>`;
  openDialog($("#chapter-dialog"));
}

export function renderChapter(chapter) {
  $("#chapter-title").textContent = chapter.translation ? `${chapter.title} (${chapter.translation})` : chapter.title;
  const hl = chapter.highlight;
  const verses = chapter.verses
    .map((v) => {
      const target = hl && v.n >= hl.start && v.n <= hl.end;
      const notes = v.notes && v.notes.length ? `<small class="fine"> Notes: ${esc(v.notes.join("; "))}</small>` : "";
      return `<li${target ? ` class="is-target" aria-current="true"` : ""}><span class="vnum"><span class="visually-hidden">Verse </span>${v.n}</span><span class="vtext">${esc(v.text)}${notes}</span></li>`;
    })
    .join("");
  const summary = chapter.summary ? `<p class="chapter-summary"><strong>Chapter summary.</strong> ${esc(chapter.summary)}</p>` : "";
  const notes = chapter.notes && chapter.notes.length
    ? `<h3 class="links-title">Editorial notes</h3><ul class="plain-list">${chapter.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>`
    : "";
  $("#chapter-body").innerHTML = `${summary}<ul class="verses">${verses}</ul>${notes}`;
  // Bring the chosen verse to the middle by scrolling the chapter text only.
  // (scrollIntoView would also move the dialog itself and cut off its title.)
  const first = $("#chapter-body .is-target");
  if (first) {
    requestAnimationFrame(() => {
      const text = $("#chapter-body");
      const gap = first.getBoundingClientRect().top - text.getBoundingClientRect().top;
      text.scrollTop += gap - (text.clientHeight - first.offsetHeight) / 2;
    });
  }
}

export function renderChapterError(ref, message) {
  $("#chapter-body").innerHTML = `
    <p>The full chapter for ${esc(ref)} could not be loaded.</p>
    <p class="fine">${esc(message)}</p>`;
}

export function openAuthorDialog(name) {
  $("#author-title").textContent = name || "Philosopher";
  $("#author-body").innerHTML = `<p class="skeleton">Loading profile…</p>`;
  openDialog($("#author-dialog"));
}

export function renderAuthor(profile) {
  if (profile.name) $("#author-title").textContent = profile.name;
  $("#author-body").innerHTML = `<div class="profile">${profileToHtml(profile)}</div>`;
}

export function renderAuthorError(name, message) {
  $("#author-body").innerHTML = `
    <p>No profile is available for ${esc(name || "this philosopher")}.</p>
    <p class="fine">${esc(message)}</p>`;
}

/* ------------------------------------------------------------ data status */

export function openStatusDialog() {
  $("#status-body").innerHTML = `
    <p class="status-summary" id="status-summary" role="status"></p>
    <ul class="status-list" id="status-list"></ul>
    <div class="status-actions">
      <button type="button" class="btn btn--primary" id="status-rerun" data-action="rerun-status">${icon("refresh")}Run checks again</button>
      <button type="button" class="btn" data-action="copy-status">${icon("content-copy")}Copy report</button>
    </div>
    <div id="status-report"></div>`;
  openDialog($("#status-dialog"));
}

// Draws the checks. Each row shows Checking until its result arrives.
export function renderStatus({ checks, results, running }) {
  const list = $("#status-list");
  if (!list) return;
  list.innerHTML = checks
    .map((check) => {
      const r = results.get(check.id);
      if (!r) {
        return `<li class="status-item" data-pending><span class="status-item__mark">Checking</span><div><p class="status-item__label">${esc(check.label)}</p></div></li>`;
      }
      return `
        <li class="status-item" data-ok="${r.ok}">
          <span class="status-item__mark">${r.ok ? "OK" : "Failed"}</span>
          <div>
            <p class="status-item__label">${esc(r.label)} <span class="fine">${esc(r.host)}</span></p>
            <p class="status-item__detail">${esc(r.detail)} (${r.ms} ms)</p>
          </div>
        </li>`;
    })
    .join("");

  const done = [...results.values()];
  const failed = done.filter((r) => !r.ok).length;
  let summary = "Checking…";
  if (!running) summary = failed ? `${failed} of ${done.length} checks failed.` : `All ${done.length} checks passed.`;
  $("#status-summary").textContent = summary;
  const rerun = $("#status-rerun");
  if (rerun) rerun.disabled = running;
}

// Fallback when the clipboard is blocked: show the report so it can be copied by hand.
export function showStatusReport(text, copied = false) {
  const target = $("#status-report");
  if (!target) return;
  if (copied) {
    target.innerHTML = `<p class="fine" role="status">Report copied to the clipboard.</p>`;
    return;
  }
  target.innerHTML = `
    <label class="field-label" for="status-report-text">Select and copy this report</label>
    <textarea id="status-report-text" readonly rows="8"></textarea>`;
  const area = $("#status-report-text");
  area.value = text;
  area.focus();
  area.select();
}