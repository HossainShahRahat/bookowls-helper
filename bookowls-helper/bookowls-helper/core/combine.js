// Combine list: orders of the SAME customer that go out in ONE Pathao parcel.
// Started by a "dispatch with previous/next" note. After that, every order of
// the same customer (same phone) that you open is added automatically.
// Stored as: combineGroups = { [customerKey]: { key, name, phone, orders: { [orderId]: {...} } } }
window.BOH = window.BOH || {};

BOH.combine = {
  KEY: 'combineGroups',
  MAX_AGE_MS: 7 * 24 * 60 * 60 * 1000, // forget lists older than 7 days

  customerKey(order) {
    return order.phone || (order.name || '').trim().toLowerCase();
  },

  async all() {
    const groups = await BOH.store.get(this.KEY, {});
    const now = Date.now();
    let changed = false;
    for (const k of Object.keys(groups)) {
      if (now - (groups[k].updatedAt || 0) > this.MAX_AGE_MS) { delete groups[k]; changed = true; }
    }
    if (changed) await BOH.store.set(this.KEY, groups);
    return groups;
  },

  async get(key) {
    return (await this.all())[key] || null;
  },

  // Add/refresh this order in its customer's list.
  // Only STARTS a list when the note says dispatch with previous/next.
  async attach(order) {
    const key = this.customerKey(order);
    if (!key || !order.orderId) return null;

    const groups = await this.all();
    let group = groups[key];
    if (!group && !order.dispatch) return null;

    if (!group) group = { key, name: order.name, phone: order.phone, orders: {}, createdAt: Date.now() };

    const old = group.orders[order.orderId];
    group.orders[order.orderId] = {
      orderId: order.orderId,
      orderName: order.orderName || '(no number)',
      // A paid order adds 0. Keep a price staff edited by hand.
      price: old && old.edited ? old.price : (order.description === 'PAID' ? 0 : order.balance),
      edited: old ? !!old.edited : false,
      note: order.note,
      addedAt: old ? old.addedAt : Date.now()
    };
    group.updatedAt = Date.now();
    groups[key] = group;
    await BOH.store.set(this.KEY, groups);
    return group;
  },

  async setPrice(key, orderId, price) {
    const groups = await this.all();
    const o = groups[key] && groups[key].orders[orderId];
    if (!o) return;
    o.price = price;
    o.edited = true;
    groups[key].updatedAt = Date.now();
    await BOH.store.set(this.KEY, groups);
  },

  async removeOrder(key, orderId) {
    const groups = await this.all();
    if (!groups[key]) return;
    delete groups[key].orders[orderId];
    if (!Object.keys(groups[key].orders).length) delete groups[key];
    await BOH.store.set(this.KEY, groups);
  },

  async clear(key) {
    const groups = await this.all();
    delete groups[key];
    await BOH.store.set(this.KEY, groups);
  },

  list(group) {
    return Object.values(group.orders).sort((a, b) => a.addedAt - b.addedAt);
  },

  total(group) {
    return this.list(group).reduce((s, o) => s + (Number(o.price) || 0), 0);
  }
};
