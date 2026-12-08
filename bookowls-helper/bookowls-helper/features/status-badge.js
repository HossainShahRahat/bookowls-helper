// Step 1: small badge in the corner showing how many books are in the missing list.
// Click it to open the missing notepad.
(function () {
  function start() {
    const badge = document.createElement('div');
    badge.className = 'boh-badge';
    badge.title = 'Open missing notepad';
    document.body.appendChild(badge);

    async function refresh() {
      badge.textContent = `📝 Missing: ${BOH.missing.count(await BOH.missing.text())}`;
    }

    badge.addEventListener('click', () => BOH.notepad && BOH.notepad.open());

    // Update live when the list changes anywhere (popup, other tab…)
    chrome.storage.onChanged.addListener(changes => {
      if (changes[BOH.missing.KEY]) refresh();
    });

    refresh();
    BOH.prefs.watch(p => (badge.style.display = p.missingButton ? 'block' : 'none'));
  }

  BOH.register({ id: 'status-badge-shopify', name: 'Status badge', site: 'shopify', start });
  BOH.register({ id: 'status-badge-pathao', name: 'Status badge', site: 'pathao', start });
})();
