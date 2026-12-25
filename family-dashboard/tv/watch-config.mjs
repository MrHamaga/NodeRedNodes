// Only known shortcuts enter the guide. Keep TV provider identifiers in the native app.
export function tvAssets(catalog, watch={}) {
  const {channels={}, favourites=[], tunerPackage='', inputPackage='', ps5Input=''}=watch;
  if (!channels || typeof channels!=='object' || Array.isArray(channels) ||
      Object.entries(channels).some(([key,id])=>!/^ch(?:[1-9]|10|11)$/.test(key)||!Number.isSafeInteger(id)||id<1))
    throw Error('Expected positive TV provider row IDs keyed by ch1 through ch11');
  if (![tunerPackage,inputPackage].every(p=>typeof p==='string'&&(!p||/^[\w]+(?:\.[\w]+)+$/.test(p))) ||
      typeof ps5Input!=='string'||ps5Input.length>300||/[\x00-\x1f]/.test(ps5Input))
    throw Error('Invalid TV package or input identifier');
  if (!Array.isArray(favourites)||favourites.length>600||
      favourites.some(s=>typeof s!=='string'||!s.trim()||s.length>140||/[<>\x00-\x1f]/.test(s)))
    throw Error('Expected favourite team names');
  const stations=catalog.stations.map(([key,[name,action]])=>
    [key,action&&(!action.startsWith('ch')||channels[action])?[name,action]:[name]]);
  const guide={...catalog,stations,defaults:favourites,channels:Object.keys(channels),ps5:!!ps5Input};
  return {guide,device:{channels,tunerPackage,inputPackage,ps5Input}};
}
