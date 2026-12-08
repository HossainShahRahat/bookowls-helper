// Shared storage helpers. Used by content scripts AND the popup.
window.BOH = window.BOH || {};

// "Extension context invalidated" = the extension was updated while this tab
// stayed open. Then storage calls fail; stop quietly instead of throwing.
BOH.isInvalidated = e => /context invalidated/i.test(String((e && e.message) || e));

function bohStorageFailed(e) {
  if (!BOH.isInvalidated(e)) throw e;
  if (typeof BOH.shutdown === 'function') BOH.shutdown();
}

BOH.store = {
  async get(key, fallback) {
    try {
      const result = await chrome.storage.local.get(key);
      return result[key] ?? fallback;
    } catch (e) {
      bohStorageFailed(e);
      return fallback;
    }
  },
  async set(key, value) {
    try {
      await chrome.storage.local.set({ [key]: value });
    } catch (e) {
      bohStorageFailed(e);
    }
  }
};

// Missing notepad: one editable text shared by Shopify, Pathao and the popup.
// Each book is a block separated by a blank line:
//   32258
//   Book name - Paperback
BOH.missing = {
  KEY: 'missingNotepad',

  async text() {
    let t = await BOH.store.get(this.KEY, null);
    if (t === null) {
      // One-time move from the old list format (versions before 1.1)
      const old = await BOH.store.get('missingList', []);
      t = old.map(x => this.format(x)).join('\n\n');
      await BOH.store.set(this.KEY, t);
    }
    return t;
  },

  async setText(t) {
    await BOH.store.set(this.KEY, t);
  },

  format(item) {
    const name = item.variant ? `${item.title} - ${item.variant}` : item.title;
    return [item.sku, name].filter(Boolean).join('\n');
  },

  has(text, item) {
    return text.includes(this.format(item));
  },

  // Adds items that are not already written. Returns how many were added.
  async addMany(items) {
    let t = (await this.text()).replace(/\s+$/, '');
    let added = 0;
    for (const item of items) {
      if (this.has(t, item)) continue;
      t += (t ? '\n\n' : '') + this.format(item);
      added++;
    }
    await this.setText(t);
    return added;
  },

  count(text) {
    return text.split(/\n\s*\n/).filter(b => b.trim()).length;
  }
};

// Display options, changed from the popup. Pages update live.
BOH.prefs = {
  KEY: 'uiPrefs',
  DEFAULTS: { pathaoButton: true, missingButton: true, mapPreview: true, mapMode: 'address' },

  async get() {
    return Object.assign({}, this.DEFAULTS, await BOH.store.get(this.KEY, {}));
  },

  async set(name, value) {
    const p = await this.get();
    p[name] = value;
    await BOH.store.set(this.KEY, p);
  },

  // cb(prefs) now and on every change
  async watch(cb) {
    cb(await this.get());
    chrome.storage.onChanged.addListener(async changes => {
      if (changes[this.KEY]) cb(await this.get());
    });
  }
};
