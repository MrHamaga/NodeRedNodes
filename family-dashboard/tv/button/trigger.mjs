// Ignore the first reports on each subscription. They may describe older presses.
export function createTrigger(launch, now = Date.now) {
  let busy = false;
  let readyAt = now() + 3000;
  return {
    reconnect() { readyAt = now() + 3000; },
    async press(count) {
      if (busy || ![1,2,'long'].includes(count) || now() < readyAt) return;
      readyAt = now() + 6000;
      busy = true;
      try { await launch(count); }
      finally { busy = false; }
    }
  };
}

export function bindSwitch(events, event, trigger, connected) {
  if (!events[event]?.on) throw Error('Switch does not support the configured event');
  const send = press => {
    if (connected()) trigger.press(press).catch(() => console.error('TV launch failed'));
  };
  // A hold can end in both a release and a multi-press report, even
  // after the normal cooldown. Only a new press starts another gesture.
  let held = false;
  if (event === 'multiPressComplete' && events.longPress?.on) {
    events.initialPress?.on(() => { held = false; });
    events.longPress.on(() => {
      if (held) return;
      held = true;
      send('long');
    });
  }
  events[event].on(data => {
    if (held) { held = false; return; }
    const count = event === 'multiPressComplete' ? data.totalNumberOfPressesCounted : 1;
    if (count === 1 || count === 2) send(count);
  });
}
