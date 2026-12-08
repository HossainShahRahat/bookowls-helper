// Loaded LAST. Starts every feature that belongs to this site and is enabled.
(async function () {
  const settings = await BOH.store.get('settings', {});

  for (const feature of BOH.features) {
    if (feature.site !== BOH.site) continue;
    if (settings[feature.id] === false) continue; // turned off in settings

    try {
      feature.start();
      BOH.log('started:', feature.name);
    } catch (err) {
      console.error('[BOH] feature failed:', feature.id, err);
    }
  }
})();
