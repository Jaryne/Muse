// main.js
// Starts the site, loads the first pairing, keeps track of what is showing (the state) and handles every
// click and key press: the theme reel and gear, the toolbar, the mode toggle, flipping the scripture card,
// Surprise me, search, saving, reflections and the pop-up windows.
// ui.js draws the page. The data comes from the other files.

import { loadAuthorProfile } from "./authors.js";
import { hasDossierContent } from "./dossier.js";
import { PAIRINGS, THEMES, getTheme } from "./data/pairings.js";
import { getConnections, getQuoteForPairing } from "./philosophy.js";
import { findPairing, getChapter, getPassage, getThemePairings } from "./scripture.js";
import * as storage from "./storage.js";
import * as ui from "./ui.js";
import { randomItem } from "./util.js";

const state = {
  initialized: false,
  view: "read",
  themeId: THEMES[0].id,
  pairingIndex: 0,
  collection: "bible",
  // The reading mode is one of three: null (Muse), 'compare' or 'contrast'
  mode: null,
  // True while the reel is spinning or the scripture card is turning, so other input waits
  busy: false,
  passage: null,
  quote: null,
  searchResults: [],
  editingReflectionId: null,
  confirmingReflectionId: null,
  // Work to run once the reading view is showing (Surprise me from Search or Saved).
  afterRoute: null,
  status: { running: false, results: new Map() },
  // Each async flow gets a counter so a slow, stale response can never overwrite a newer one.
  tokens: { scripture: 0, quote: 0, chapter: 0, author: 0, search: 0, status: 0, connections: 0 },
};

// Connections already gathered, by quote, so reopening the dossier is instant.
const connectionsCache = new Map();
let commitTimer = null;

const byId = (id) => document.getElementById(id);
const themePairings = () => getThemePairings(state.themeId);
const currentPairing = () => themePairings()[state.pairingIndex];
const themeIndexOf = (id) => THEMES.findIndex((t) => t.id === id);
const controls = () => ({ themeId: state.themeId, pairingIndex: state.pairingIndex, total: themePairings().length, mode: state.mode });
const scriptureRefNow = () => (state.passage ? state.passage.ref : currentPairing()[state.collection === "bom" ? "bom" : "bible"].ref);

/* ---------------------------------------------------------------- helpers */

function notify(message) {
  ui.toast(storage.isPersistent() ? message : `${message} (this session only: browser storage is unavailable)`);
  ui.updateSavedCount(storage.savedCount());
}

function pairingTarget() {
  const pairing = currentPairing();
  const theme = getTheme(state.themeId);
  return {
    pairingId: pairing.id,
    theme: state.themeId,
    themeName: theme ? theme.name : "",
    scriptureRef: scriptureRefNow(),
    scriptureCollection: state.collection,
    quoteAuthor: state.quote ? state.quote.author : pairing.quote.author,
    quoteKey: state.quote ? storage.quoteKey(state.quote) : "",
  };
}

function isResultSaved(result) {
  return result.type === "scripture" ? storage.isScriptureSaved(result.collection, result.ref) : storage.isQuoteSaved(result);
}

/* ---------------------------------------------------------------- routing */

function route() {
  const hash = window.location.hash;
  const match = /^#\/(read|search|saved)\b/.exec(hash);
  // Other in-page anchors (the skip link's #main, say) must not change which view is showing.
  if (!match && state.initialized && hash && hash !== "#") return;
  state.view = match ? match[1] : "read";
  ui.showView(state.view, { focus: state.initialized });
  if (state.view === "saved") renderSavedView();
  if (state.afterRoute) {
    const run = state.afterRoute;
    state.afterRoute = null;
    requestAnimationFrame(run);
  }
}

function navigate(view) {
  if (window.location.hash === `#/${view}`) route();
  else window.location.hash = `#/${view}`;
}

/* --------------------------------------------------------- reading view */

function renderPanels() {
  ui.renderModePanels({ pairing: currentPairing(), themeId: state.themeId, mode: state.mode });
}

function renderReflections() {
  const form = byId("reflection-form");
  const oldLeft = form.getBoundingClientRect().left;
  ui.renderReflectionList(byId("reflection-list"), storage.reflectionsFor(currentPairing().id), {
    editingId: state.editingReflectionId,
    confirmingId: state.confirmingReflectionId,
    scope: "sheet",
  });
  ui.slideFrom(form, oldLeft);
  if (state.view === "saved") renderSavedView();
}

async function loadScripture() {
  const token = ++state.tokens.scripture;
  const pairing = currentPairing();
  state.passage = null;
  ui.renderScriptureCard(null);
  const passage = await getPassage(pairing, state.collection);
  if (token !== state.tokens.scripture) return;
  state.passage = passage;
  ui.renderScriptureCard(passage, storage.isScriptureSaved(passage.collection, passage.ref));
}

async function loadQuote() {
  const token = ++state.tokens.quote;
  const pairing = currentPairing();
  state.quote = null;
  ui.renderQuoteCard(null);
  const quote = await getQuoteForPairing(pairing);
  if (token !== state.tokens.quote) return;
  state.quote = quote;
  ui.renderQuoteCard(quote, storage.isQuoteSaved(quote));
}

function showPairing({ announceIt = false } = {}) {
  const theme = getTheme(state.themeId);
  const total = themePairings().length;
  ui.applyTheme(state.themeId);
  ui.syncControls(controls());
  renderPanels();
  renderReflections();
  loadDraft();
  loadScripture();
  loadQuote();
  if (announceIt) ui.announce(`${theme.name}, pairing ${state.pairingIndex + 1} of ${total}`);
}

// Switches to a theme and pairing. On the reading view the cards are shuffled like a deck.
function commitPairing(themeId, index = 0, { announceIt = true } = {}) {
  if (themeId === state.themeId && index === state.pairingIndex) return;
  keepDraft(); // what is typed so far stays with the pairing it was written for
  if (state.view === "read") ui.shuffleDecks();
  state.themeId = themeId;
  state.pairingIndex = index;
  showPairing({ announceIt });
}

function selectPairing(index) {
  if (state.busy || index === state.pairingIndex || index >= themePairings().length) return;
  commitPairing(state.themeId, index);
}

/* ------------------------------------------------------------------- reel */

// The accent follows the reel at once; the cards wait until the reel has stopped moving.
function queueTheme(index) {
  const themeId = THEMES[index].id;
  ui.applyTheme(themeId);
  clearTimeout(commitTimer);
  commitTimer = setTimeout(() => commitPairing(themeId, 0), 320);
}

function stepTheme(direction) {
  if (state.busy) return;
  queueTheme(ui.reelStep(direction));
}

function gotoTheme(index) {
  if (state.busy || index === ui.reelIndex()) return;
  queueTheme(ui.reelGoto(index));
}

// Spins the reel and lands on a theme (and a pairing in it). Cards and accent change at the landing.
async function spinTo(themeIndex, pairingIndex = 0) {
  state.busy = true;
  clearTimeout(commitTimer);
  ui.revealReel();
  ui.announce("Spinning");
  try {
    await ui.reelSpin(themeIndex);
    commitPairing(THEMES[themeIndex].id, pairingIndex);
  } finally {
    state.busy = false;
  }
}

// The gear: a random theme other than the one showing.
function spin() {
  if (state.busy) return;
  const options = THEMES.map((_, i) => i).filter((i) => i !== ui.reelIndex());
  spinTo(randomItem(options), 0);
}

function surprise() {
  if (state.busy) return;
  const run = () => {
    const current = currentPairing();
    const pairing = randomItem(PAIRINGS.filter((p) => p.id !== current.id));
    const index = getThemePairings(pairing.theme).findIndex((p) => p.id === pairing.id);
    spinTo(themeIndexOf(pairing.theme), Math.max(0, index));
  };
  if (state.view !== "read") {
    state.afterRoute = run;
    navigate("read");
    return;
  }
  run();
}

// Opens a pairing straight away (from a saved reflection), with no spin.
function goToPairing(pairing) {
  clearTimeout(commitTimer);
  keepDraft();
  state.themeId = pairing.theme;
  state.pairingIndex = Math.max(0, themePairings().findIndex((p) => p.id === pairing.id));
  ui.reelSet(themeIndexOf(pairing.theme));
  navigate("read");
  showPairing({ announceIt: true });
}

/* --------------------------------------------------------- modes, flip */

function setMode(mode) {
  state.mode = mode;
  ui.setModeTitle(mode);
  ui.syncControls(controls());
  renderPanels();
  if (mode) {
    if (!ui.isFitLayout()) ui.revealPanels();
    ui.announce(`${mode === "compare" ? "Compare" : "Contrast"} notes shown`);
  } else {
    ui.announce("Notes hidden");
  }
}

// The buttons in the toolbar: press one to turn it on, press it again to turn it off.
function toggleMode(mode) {
  setMode(state.mode === mode ? null : mode);
}

// The toggle in the header goes Muse, then Compare, then Contrast, then back to Muse.
function cycleMode() {
  const order = [null, "compare", "contrast"];
  if (state.view !== "read") navigate("read");
  setMode(order[(order.indexOf(state.mode) + 1) % order.length]);
}

// Clicking the scripture card turns it over to the other collection.
async function flipCollection() {
  if (state.busy || !state.passage) return;
  state.busy = true;
  const next = state.collection === "bible" ? "bom" : "bible";
  try {
    await ui.flipCard(() => {
      state.collection = next;
      loadScripture();
    });
  } finally {
    state.busy = false;
  }
}

/* ------------------------------------------------------------ dialogs */

async function openChapter(ref, translation) {
  const token = ++state.tokens.chapter;
  ui.openChapterDialog(ref);
  try {
    const chapter = await getChapter(ref, translation);
    if (token === state.tokens.chapter) ui.renderChapter(chapter);
  } catch (error) {
    if (token === state.tokens.chapter) ui.renderChapterError(ref, error.message);
  }
}

async function openAuthor(id, name) {
  const token = ++state.tokens.author;
  ui.openAuthorDialog(name);
  try {
    const profile = await loadAuthorProfile({ id: id === "" ? null : id, name });
    if (token === state.tokens.author) ui.renderAuthor(profile);
  } catch (error) {
    if (token === state.tokens.author) ui.renderAuthorError(name, error.message);
  }
}

// Gathers the philosopher's file for the quote on the card. Results are kept so reopening is instant.
async function openConnections() {
  const quote = state.quote;
  if (!quote) return;
  const token = ++state.tokens.connections;
  ui.openConnectionsDialog(quote.author);
  const key = storage.quoteKey(quote);
  let data = connectionsCache.get(key) ?? null;
  if (!data) {
    data = await getConnections(quote).catch(() => null);
    if (hasDossierContent(data)) connectionsCache.set(key, data);
  }
  if (token !== state.tokens.connections) return;
  const theme = getTheme(state.themeId);
  ui.renderConnections(hasDossierContent(data) ? "ready" : "none", { quote, data, themeName: theme ? theme.name : "" });
}

/* -------------------------------------------------------- data status */

// The status checks are only needed when the status window opens, so their file is loaded then
async function runStatus() {
  if (state.status.running) return;
  const { CHECKS, runChecks } = await import("./status.js");
  const token = ++state.tokens.status;
  const results = new Map();
  state.status = { running: true, results };
  ui.renderStatus({ checks: CHECKS, results, running: true });
  await runChecks((result) => {
    if (token !== state.tokens.status) return;
    results.set(result.id, result);
    ui.renderStatus({ checks: CHECKS, results, running: true });
  });
  if (token !== state.tokens.status) return;
  state.status = { running: false, results };
  ui.renderStatus({ checks: CHECKS, results, running: false });
}

function openStatus() {
  ui.openStatusDialog();
  runStatus();
}

async function copyStatus() {
  const { CHECKS, formatReport } = await import("./status.js");
  const done = CHECKS.map((check) => state.status.results.get(check.id)).filter(Boolean);
  const text = formatReport(done, { origin: window.location.origin, userAgent: window.navigator.userAgent });
  try {
    await window.navigator.clipboard.writeText(text);
    ui.showStatusReport(text, true);
  } catch {
    ui.showStatusReport(text);
  }
}

/* ------------------------------------------------------------ bookmarks */

function toggleCurrentScripture(button) {
  if (!state.passage) return;
  const saved = storage.toggleScripture(state.passage);
  ui.setPressed(button, saved);
  notify(saved ? "Passage saved" : "Passage removed");
}

function toggleCurrentQuote(button) {
  if (!state.quote) return;
  const saved = storage.toggleQuote(state.quote);
  ui.setPressed(button, saved);
  notify(saved ? "Quote saved" : "Quote removed");
}

function toggleResult(button) {
  const result = state.searchResults[Number(button.dataset.index)];
  if (!result) return;
  const saved = result.type === "scripture" ? storage.toggleScripture(result) : storage.toggleQuote(result);
  ui.setPressed(button, saved);
  notify(saved ? "Saved" : "Removed");
}

function renderSavedView() {
  ui.renderSaved({
    scripture: storage.listScripture(),
    quotes: storage.listQuotes(),
    reflections: storage.listReflections(),
    editingId: state.editingReflectionId,
    confirmingId: state.confirmingReflectionId,
  });
}

// After the saved list changes, keep the loaded reading cards in step.
function refreshCardSavedStates() {
  const scriptureButton = document.querySelector(`[data-action="save-current-scripture"]`);
  if (scriptureButton && state.passage) ui.setPressed(scriptureButton, storage.isScriptureSaved(state.passage.collection, state.passage.ref));
  const quoteButton = document.querySelector(`[data-action="save-current-quote"]`);
  if (quoteButton && state.quote) ui.setPressed(quoteButton, storage.isQuoteSaved(state.quote));
}

function removeBookmark(kind, id) {
  if (kind === "scripture") storage.removeScripture(id);
  else storage.removeQuote(id);
  renderSavedView();
  refreshCardSavedStates();
  notify("Removed");
  ui.focusElement("#saved-title");
}

/* ----------------------------------------------------------- reflections */

// Drafts: whatever is typed in the reflection box is saved as it is typed, for the pairing it belongs to.
// If the page reloads or the connection drops, the text is still there.
let draftTimer = null;
let draftPairingId = null; // the pairing the text in the box belongs to

// Saves the text in the box right now.
function keepDraft() {
  clearTimeout(draftTimer);
  if (draftPairingId) storage.saveDraft(draftPairingId, byId("reflection-text").value);
}

// Saves the text in the box a moment after the typing stops.
function keepDraftSoon() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(keepDraft, 300);
}

// Puts the saved draft for the current pairing back in the box.
function loadDraft() {
  draftPairingId = currentPairing().id;
  byId("reflection-text").value = storage.getDraft(draftPairingId);
}

function handleReflectionSubmit(event) {
  event.preventDefault();
  const field = event.currentTarget.elements.reflection;
  const text = field.value.trim();
  if (!text) {
    ui.toast("Write something first.");
    field.focus();
    return;
  }
  storage.addReflection({ text, target: pairingTarget() });
  clearTimeout(draftTimer);
  storage.clearDraft(draftPairingId);
  field.value = "";
  renderReflections();
  ui.markSaved(byId("reflection-save"));
  ui.updateSavedCount(storage.savedCount());
  ui.announce("Reflection saved");
}

// Reflections are listed twice: in the pull-up sheet and on the Saved page. A button works on the list it is in.
// The Saved page is drawn again whenever a reflection changes, so the elements are looked up again each time.
const listFor = (from) => (from.closest("#saved-reflections") ? "#saved-reflections" : "#reflection-list");
const inList = (list, selector, id) => document.querySelector(`${list} ${selector.replace("{id}", CSS.escape(id))}`);

function startEdit(id, from) {
  const list = listFor(from);
  state.editingReflectionId = id;
  state.confirmingReflectionId = null;
  renderReflections();
  inList(list, `.note[data-reflection-id="{id}"] textarea`, id)?.focus();
}

function finishEdit(id, save, from) {
  const list = listFor(from);
  if (save) {
    const field = inList(list, `.note[data-reflection-id="{id}"] textarea`, id);
    const text = field ? field.value.trim() : "";
    if (!text) {
      ui.toast("A reflection cannot be empty.");
      if (field) field.focus();
      return;
    }
    storage.updateReflection(id, text);
    notify("Changes saved");
  }
  state.editingReflectionId = null;
  renderReflections();
  inList(list, `[data-action="edit-reflection"][data-id="{id}"]`, id)?.focus();
}

// Delete asks first, in place, instead of using a browser pop-up.
function askDelete(id, from) {
  const list = listFor(from);
  state.confirmingReflectionId = id;
  state.editingReflectionId = null;
  renderReflections();
  inList(list, `[data-action="cancel-delete"][data-id="{id}"]`, id)?.focus();
}

function cancelDelete(id, from) {
  const list = listFor(from);
  state.confirmingReflectionId = null;
  renderReflections();
  inList(list, `[data-action="delete-reflection"][data-id="{id}"]`, id)?.focus();
}

function confirmDelete(id) {
  storage.deleteReflection(id);
  state.confirmingReflectionId = null;
  if (state.editingReflectionId === id) state.editingReflectionId = null;
  renderReflections();
  notify("Reflection deleted");
  ui.focusElement(state.view === "saved" ? "#saved-title" : "#reflection-title");
}

/* ----------------------------------------------------------------- search */

async function handleSearch(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const field = form.elements.q;
  const query = field.value.trim();
  const sources = [...form.querySelectorAll(`input[name="source"]:checked`)].map((input) => input.value);

  if (!query) {
    ui.renderSearchStatus("Type something to search for.");
    field.focus();
    return;
  }
  if (!sources.length) {
    ui.renderSearchStatus("Choose at least one source.");
    return;
  }

  const token = ++state.tokens.search;
  ui.renderSearchLoading(query);
  let outcome;
  try {
    // The search code is only loaded the first time somebody searches
    const { searchAll } = await import("./search.js");
    outcome = await searchAll(query, sources);
  } catch {
    outcome = { query, results: [], notes: ["Something went wrong while searching."] };
  }
  if (token !== state.tokens.search) return;
  state.searchResults = outcome.results;
  ui.renderSearchResults(outcome, isResultSaved);
}

/* ------------------------------------------------------------------ events */

// True when the person has selected text, so a click that ends a text selection does not flip the card.
const hasSelection = () => Boolean(window.getSelection && window.getSelection().toString().trim());

function handleClick(event) {
  const closer = event.target.closest("[data-close]");
  if (closer) {
    ui.closeDialog(closer.closest("dialog"));
    return;
  }

  // Anywhere on the scripture card that is not a control turns the card to the other collection.
  if (!event.target.closest("button, a, input, textarea, select, label") && event.target.closest("#card-scripture") && !hasSelection()) {
    flipCollection();
    return;
  }

  const el = event.target.closest("[data-action], [data-pairing-index], [data-mode], [data-nudge], .nav-btn[data-view]");
  if (!el) return;

  if (el.closest("#main-nav")) ui.closeMenu();
  if (el.dataset.nudge) return stepTheme(Number(el.dataset.nudge));
  if (el.dataset.pairingIndex !== undefined) return selectPairing(Number(el.dataset.pairingIndex));
  if (el.dataset.mode) return toggleMode(el.dataset.mode);
  if (el.dataset.view) return navigate(el.dataset.view);

  switch (el.dataset.action) {
    case "toggle-menu":
      return ui.isMenuOpen() ? ui.closeMenu({ returnFocus: true }) : ui.openMenu();
    case "close-menu":
      return ui.closeMenu({ returnFocus: true });
    case "cycle-mode":
      return cycleMode();
    case "toggle-sheet":
      return ui.isSheetOpen() ? ui.closeSheet() : ui.openSheet();
    case "spin":
      return spin();
    case "surprise":
      return surprise();
    case "flip-collection":
      return flipCollection();
    case "retry-scripture":
      return loadScripture();
    case "retry-quote":
      return loadQuote();
    case "open-connections":
      return openConnections();
    case "open-status":
      return openStatus();
    case "rerun-status":
      return runStatus();
    case "copy-status":
      return copyStatus();
    case "save-current-scripture":
      return toggleCurrentScripture(el);
    case "save-current-quote":
      return toggleCurrentQuote(el);
    case "save-result":
      return toggleResult(el);
    case "open-chapter":
      return openChapter(el.dataset.ref, el.dataset.translation);
    case "open-author":
      return openAuthor(el.dataset.authorId ?? "", el.dataset.authorName ?? "");
    case "remove-scripture":
      return removeBookmark("scripture", el.dataset.id);
    case "remove-quote":
      return removeBookmark("quote", el.dataset.id);
    case "edit-reflection":
      return startEdit(el.dataset.id, el);
    case "save-edit":
      return finishEdit(el.dataset.id, true, el);
    case "cancel-edit":
      return finishEdit(el.dataset.id, false, el);
    case "delete-reflection":
      return askDelete(el.dataset.id, el);
    case "cancel-delete":
      return cancelDelete(el.dataset.id, el);
    case "confirm-delete":
      return confirmDelete(el.dataset.id);
    case "open-pairing": {
      const pairing = findPairing(el.dataset.pairingId);
      if (pairing) goToPairing(pairing);
      else ui.toast("That pairing is no longer available.");
      return undefined;
    }
    default:
      return undefined;
  }
}

// Arrow keys turn the reel; Home and End go to the first and last theme; Space or Enter spins it.
function handleReelKey(event) {
  switch (event.key) {
    case "ArrowDown":
    case "ArrowRight":
      stepTheme(1);
      break;
    case "ArrowUp":
    case "ArrowLeft":
      stepTheme(-1);
      break;
    case "Home":
      gotoTheme(0);
      break;
    case "End":
      gotoTheme(THEMES.length - 1);
      break;
    case " ":
    case "Enter":
      spin();
      break;
    default:
      return;
  }
  event.preventDefault();
}

function handleKeydown(event) {
  if (event.target.closest && event.target.closest("#reel-window")) {
    handleReelKey(event);
    return;
  }
  if (event.key !== "Escape" || event.defaultPrevented) return;
  // Open dialogs close themselves on Escape.
  if (document.querySelector("dialog[open]")) return;
  if (ui.isMenuOpen()) {
    ui.closeMenu({ returnFocus: true });
  } else if (ui.isSheetOpen()) {
    ui.closeSheet();
    byId("sheet-tab").focus({ preventScroll: true });
  }
}

/* ------------------------------------------------- dragging the reel */

const DRAG_STEP = 56; // how many pixels of dragging turn the reel by one theme
const DRAG_START = 6; // the pointer has to move this far before it counts as a drag
const WHEEL_STEP = 70; // how much scrolling turns the reel by one theme
const WHEEL_PAUSE = 400; // after a turn, scrolling is ignored for this many milliseconds

// Drag the reel with a mouse, a finger or a pen. When it is let go it settles on the nearest theme.
function bindReelDrag() {
  const box = byId("reel");
  const win = byId("reel-window");
  let startY = 0;
  let pointerId = null;
  let dragging = false;
  let justDragged = false;

  win.addEventListener("pointerdown", (event) => {
    if (state.busy || (event.pointerType === "mouse" && event.button !== 0)) return;
    pointerId = event.pointerId;
    startY = event.clientY;
    dragging = false;
  });

  win.addEventListener("pointermove", (event) => {
    if (event.pointerId !== pointerId) return;
    const distance = event.clientY - startY;
    if (!dragging) {
      if (Math.abs(distance) < DRAG_START) return;
      dragging = true;
      clearTimeout(commitTimer);
      win.setPointerCapture(pointerId);
      ui.reelGrab();
    }
    // Dragging down brings the previous theme into view, like pulling a real drum
    ui.reelDragBy(-distance / DRAG_STEP);
    ui.applyTheme(THEMES[ui.reelIndex()].id);
  });

  const letGo = (event) => {
    if (event.pointerId !== pointerId) return;
    pointerId = null;
    if (!dragging) return;
    dragging = false;
    const index = ui.reelDrop();
    if (THEMES[index].id === state.themeId) ui.applyTheme(state.themeId);
    else queueTheme(index);
    // The click that follows a drag should not press a button underneath
    justDragged = true;
    setTimeout(() => {
      justDragged = false;
    }, 0);
  };
  win.addEventListener("pointerup", letGo);
  win.addEventListener("pointercancel", letGo);

  box.addEventListener(
    "click",
    (event) => {
      if (!justDragged) return;
      event.stopPropagation();
      event.preventDefault();
    },
    true,
  );

  // The mouse wheel or a trackpad turns the reel one theme at a time
  let scrolled = 0;
  let pausedUntil = 0;
  win.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      if (state.busy || Date.now() < pausedUntil) return;
      // Some mice scroll by lines or pages instead of pixels
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
      scrolled += event.deltaY * unit;
      if (Math.abs(scrolled) < WHEEL_STEP) return;
      stepTheme(scrolled > 0 ? 1 : -1);
      scrolled = 0;
      pausedUntil = Date.now() + WHEEL_PAUSE;
    },
    { passive: false },
  );
}

function bindEvents() {
  document.addEventListener("click", handleClick);
  document.addEventListener("keydown", handleKeydown);
  window.addEventListener("hashchange", route);
  window.addEventListener("storage", () => {
    ui.updateSavedCount(storage.savedCount());
    if (state.view === "saved") renderSavedView();
    renderReflections();
  });
  byId("reflection-form").addEventListener("submit", handleReflectionSubmit);
  byId("search-form").addEventListener("submit", handleSearch);
  bindReelDrag();

  // Whatever is typed in the reflection box is kept, even if the page closes or reloads suddenly
  byId("reflection-text").addEventListener("input", keepDraftSoon);
  window.addEventListener("pagehide", keepDraft);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") keepDraft();
  });

  // Clicking the dimmed backdrop closes a dialog. The connections window has no panel of its own,
  // so a click on the empty space around its papers counts as the backdrop too.
  for (const dialog of document.querySelectorAll("dialog")) {
    dialog.addEventListener("click", (event) => {
      const emptySpace = event.target.matches(".dialog--dossier .dialog__body, .dossier, .file-wrap");
      if (event.target === dialog || emptySpace) ui.closeDialog(dialog);
    });
  }
}

function init() {
  ui.initUi();
  bindEvents();
  route();
  ui.reelSet(themeIndexOf(state.themeId));
  showPairing();
  ui.updateSavedCount(storage.savedCount());
  state.initialized = true;
}

init();
