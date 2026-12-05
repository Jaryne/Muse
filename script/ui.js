const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const DEFAULT_TITLE = 'Muse';
const VIEW_TITLES = { read: DEFAULT_TITLE, search: 'Muse: search', saved: 'Muse: saved' };

export const reducedMotion = () => Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const scrollBehavior = () => (reducedMotion() ? 'auto' : 'smooth');
const headerHeight = () => ($('#site-header') ? $('#site-header').offsetHeight : 0);
const setInert = (nodes, on) => nodes.forEach((node) => node && node.toggleAttribute('inert', on));