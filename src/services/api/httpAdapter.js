import { request } from './request';

// The revision of every record as this page knows it. It goes along with each update, so the server can refuse
// a change to a record that someone else has saved since.
const revs = new Map();
let known = 0; // the number of the last save this page has seen

/** Same interface as mockAdapter, backed by the TestDeck server. */
export const httpAdapter = {
  async loadAll() {
    const { change, collections, revs: lists } = await request('/data');
    revs.clear();
    Object.entries(collections).forEach(([c, records]) => records.forEach((r, i) => revs.set(`${c}/${r.id}`, lists[c][i])));
    known = change;
    return collections;
  },

  /** Returns { refresh }: true when the server changed more than was asked for. */
  async commit(ops) {
    const saved = await request('/batch', { method: 'POST', body: { ops: ops.map((o) => (o.type === 'update' ? { ...o, rev: revs.get(`${o.collection}/${o.id}`) } : o)) } });
    ops.forEach((o) => (o.type === 'remove' ? revs.delete(`${o.collection}/${o.id}`) : revs.set(`${o.collection}/${o.id}`, saved.change)));
    if (saved.change === known + 1) known = saved.change; // otherwise someone else saved in between, and the next check finds that
    return saved;
  },

  /** Whether anything was saved that this page has not seen. */
  hasNews: async () => (await request('/change')).change !== known,

  reset: () => request('/reset', { method: 'POST' }),
  backup: () => request('/backup'),
  restore: (data) => request('/backup', { method: 'PUT', body: data }),
};
