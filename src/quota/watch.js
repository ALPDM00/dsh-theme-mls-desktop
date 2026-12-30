// Subscribe to the same live log changes as the desktop's native quota notice.
// Do not read the last change on subscribe. It can belong to a previous visit.
function createQuotaWatcher(onFailure) {
  const active = new Map();
  let closed = false;

  function listen(id, binding) {
    const source = binding.eventSource;
    const state = { binding, failed: false, lastSeq: -1 };
    state.stop = source.subscribe(() => {
      if (active.get(id) !== state) return;
      const { change } = source.getSnapshot();
      if (!change || change.kind !== 'append') return;
      for (const { event } of change.entries) {
        if (event.type !== 'turn/start' && event.type !== 'turn/end') continue;
        if (typeof event.seq === 'number') {
          if (event.seq <= state.lastSeq) continue;
          state.lastSeq = event.seq;
        }
        const reason = event.type === 'turn/end' && event.data.reason;
        const code = reason && reason.kind === 'error' && reason.error && reason.error.code;
        state.failed = code === 'QUOTA' || code === 'ACCOUNT_QUOTA';
        if (state.failed) onFailure(id);
      }
    });
    active.set(id, state);
  }

  function sync(sessions, snapshot, current) {
    if (closed || typeof sessions.binding !== 'function') return;
    const live = new Map();
    const rows = snapshot.byId || {};
    for (const id of Object.keys(rows)) {
      const row = rows[id];
      if (id !== current && !(row && row.retainedBy && Object.keys(row.retainedBy).length)) continue;
      try {
        const binding = sessions.binding(id);
        if (!binding || !binding.eventSource || typeof binding.eventSource.subscribe !== 'function') continue;
        if (id !== current) {
          const info = sessions.retainInfo(id).getSnapshot();
          if (!info.retainedFacets || !info.retainedFacets.conversation) continue;
        }
        live.set(id, binding);
      } catch (_) { /* Generation released while the list was publishing. */ }
    }
    for (const [id, state] of active) {
      if (live.get(id) === state.binding) continue;
      active.delete(id);
      state.stop();
    }
    for (const [id, binding] of live) {
      if (!active.has(id)) listen(id, binding);
    }
  }

  function dispose() {
    closed = true;
    for (const state of active.values()) state.stop();
    active.clear();
  }
  return { sync, dispose, failed: id => !!(active.get(id) && active.get(id).failed) };
}
