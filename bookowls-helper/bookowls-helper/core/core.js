// Feature registry + small helpers shared by all features.
window.BOH = window.BOH || {};

BOH.features = [];

// Each feature file calls BOH.register({ id, name, site, start })
BOH.register = function (feature) {
  BOH.features.push(feature);
};

// Which site are we on?
BOH.site = location.hostname.includes('shopify') ? 'shopify'
         : location.hostname.includes('pathao') ? 'pathao'
         : 'other';

// Short message at the bottom of the screen. type: 'ok' | 'warn' | 'error'
BOH.toast = function (message, type = 'ok', ms = 2500) {
  const el = document.createElement('div');
  el.className = `boh-toast boh-toast-${type}`;
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
};

// ---------- extension updated while this tab was open ----------
// After the extension is reloaded/updated, the copy running in an already-open
// tab is cut off from Chrome ("Extension context invalidated"). Detect that,
// stop all timers, and ask once for a page refresh.
BOH.timers = [];

BOH.alive = function () {
  try { return !!(chrome.runtime && chrome.runtime.id); } catch (e) { return false; }
};

BOH.shutdown = function () {
  if (BOH.isShutDown) return;
  BOH.isShutDown = true;
  BOH.timers.forEach(clearInterval);
  BOH.timers = [];
  document.querySelectorAll('.boh-fab, .boh-badge, .boh-add-missing, .boh-panel, .boh-notepad')
    .forEach(el => el.remove());
  const bar = document.createElement('div');
  bar.className = 'boh-toast boh-toast-warn';
  bar.setAttribute('data-boh', '');
  bar.style.cursor = 'pointer';
  bar.textContent = 'Book Owls Helper was updated — click here or press F5 to refresh this page';
  bar.onclick = () => location.reload();
  document.body.appendChild(bar);
};

// Safety net: any leftover "context invalidated" error → shut down quietly.
window.addEventListener('unhandledrejection', e => {
  if (BOH.isInvalidated && BOH.isInvalidated(e.reason)) { e.preventDefault(); BOH.shutdown(); }
});
window.addEventListener('error', e => {
  if (BOH.isInvalidated && BOH.isInvalidated(e.error || e.message)) { e.preventDefault(); BOH.shutdown(); }
});

// setInterval that stops by itself when the extension is updated.
BOH.every = function (ms, fn) {
  const id = setInterval(() => {
    if (!BOH.alive()) return BOH.shutdown();
    try { fn(); } catch (e) {
      if (BOH.isInvalidated(e)) return BOH.shutdown();
      console.warn('[BOH]', e);
    }
  }, ms);
  BOH.timers.push(id);
  return id;
};

// Shopify changes pages without a full reload. This calls `callback`
// once now and again every time the URL changes.
BOH.onUrlChange = function (callback) {
  let last = location.href;
  callback(last);
  BOH.every(500, () => {
    if (location.href !== last) {
      last = location.href;
      callback(last);
    }
  });
};

BOH.log = (...args) => console.log('%c[BOH]', 'color:#7b3fe4;font-weight:bold', ...args);

// Tiny event bus so features can talk: BOH.on('order', fn) / BOH.emit('order', data)
BOH._handlers = {};
BOH.on = (name, fn) => (BOH._handlers[name] = BOH._handlers[name] || []).push(fn);
BOH.emit = (name, ...args) => (BOH._handlers[name] || []).forEach(fn => {
  try { fn(...args); } catch (e) { console.error('[BOH] handler error', name, e); }
});
