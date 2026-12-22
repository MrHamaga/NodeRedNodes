// Ignore the first reports on each subscription. They may describe older presses.
export function createTrigger(launch, now = Date.now) {
  let busy = false;
  let readyAt = now() + 3000;
  return {
    reconnect() { readyAt = now() + 3000; },
    async press(count) {
      if (busy || (count !== 1 && count !== 2) || now() < readyAt) return;
      readyAt = now() + 6000;
      busy = true;
      try { await launch(count); }
      finally { busy = false; }
    }
  };
}

export function bindSwitch(events, event, trigger, connected) {
  if (!events[event]?.on) throw Error('Switch does not support the configured event');
  events[event].on(data => {
    if (!connected()) return;
    const count = event === 'multiPressComplete' ? data.totalNumberOfPressesCounted : 1;
    trigger.press(count).catch(() => console.error('TV launch failed'));
  });
}
