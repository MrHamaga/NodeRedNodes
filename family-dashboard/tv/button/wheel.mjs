// The button service runs alongside Node-RED on the Pi.
export async function queueButton(press, send = fetch) {
  if (press === 1) return;
  const action = press === 2 ? 'wheel' : press === 'long' ? 'birdcam' : null;
  if (!action) throw Error('Unknown button action');
  const response = await send('http://127.0.0.1:1880/familie/puls', {
    headers: {'X-Familie-Button':action}, redirect:'error',
    signal: AbortSignal.timeout(2500)
  });
  if (!response.ok || await response.text() !== 'queued') throw Error(action+' unavailable');
}
