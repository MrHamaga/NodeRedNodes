// The button service runs alongside Node-RED on the Pi.
export async function queueWheel(send = fetch) {
  const response = await send('http://127.0.0.1:1880/familie/puls', {
    headers: {'X-Familie-Button':'wheel'}, redirect:'error',
    signal: AbortSignal.timeout(2500)
  });
  if (!response.ok || await response.text() !== 'queued') throw Error('Madhjulet unavailable');
}
