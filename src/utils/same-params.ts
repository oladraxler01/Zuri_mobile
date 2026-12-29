/**
 * One screen per question asked of it: pushing a screen that is already open with the same
 * parameters goes to that one. A double tap on Ask used to open two, so Back seemed not to work.
 */
export const sameParams = (name: string, params: object): string =>
  `${name}?${JSON.stringify(Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== '').sort(([a], [b]) => a.localeCompare(b)))}`;
