// Accept an origin only. Intent data can never supply an arbitrary URL.
export function dashboardUrl(origin) {
  const uri = new URL(origin);
  if (uri.protocol !== 'https:' || origin !== uri.origin) {
    throw Error('Specify a canonical HTTPS origin without credentials, path, query or fragment');
  }
  return uri.origin + '/familie';
}
