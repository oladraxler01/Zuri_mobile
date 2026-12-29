/** The phone's file system for tests, kept in memory. Used through jest.setup.ts. */
export const disk = new Map<string, string>();
export const folders = new Set<string>();
/** Set to make every write fail, as on a full phone. */
export const trouble = { full: false };
/** Where an upload goes; a test sets it. */
export const uploads = { to: async (_url: string, _bytes: string): Promise<{ status: number }> => ({ status: 200 }) };

const path = (...parts: (string | { uri: string })[]) =>
  parts.map((p) => (typeof p === 'string' ? p : p.uri).replace(/\/+$/, '')).join('/');

export class File {
  uri: string;
  constructor(...parts: (string | { uri: string })[]) {
    this.uri = path(...parts);
  }
  get exists() {
    return disk.has(this.uri);
  }
  get size() {
    return disk.get(this.uri)?.length ?? 0;
  }
  get extension() {
    return /\.[^./]+$/.exec(this.uri)?.[0] ?? '';
  }
  create() {
    disk.set(this.uri, '');
  }
  async upload(url: string) {
    return uploads.to(url, await this.text());
  }
  delete() {
    if (!disk.delete(this.uri)) throw new Error('no such file');
  }
  async text() {
    const v = disk.get(this.uri);
    if (v === undefined) throw new Error('no such file');
    return v;
  }
  async write(v: string) {
    await Promise.resolve();
    if (trouble.full) throw new Error('No space left on device');
    disk.set(this.uri, v);
  }
  moveSync(to: File, o?: { overwrite?: boolean }) {
    this.copySync(to, o);
    disk.delete(this.uri);
    this.uri = to.uri;
  }
  copySync(to: File, o?: { overwrite?: boolean }) {
    const v = disk.get(this.uri);
    if (v === undefined) throw new Error('no such file');
    if (disk.has(to.uri) && !o?.overwrite) throw new Error('already exists');
    disk.set(to.uri, v);
  }
  async move(to: File, o?: { overwrite?: boolean }) {
    await Promise.resolve();
    this.moveSync(to, o);
  }
  async copy(to: File, o?: { overwrite?: boolean }) {
    await Promise.resolve();
    this.copySync(to, o);
  }
}

export class Directory {
  uri: string;
  constructor(...parts: (string | { uri: string })[]) {
    this.uri = path(...parts);
  }
  get exists() {
    return folders.has(this.uri);
  }
  create() {
    folders.add(this.uri);
  }
  delete() {
    folders.delete(this.uri);
    [...disk.keys()].filter((k) => k.startsWith(`${this.uri}/`)).forEach((k) => disk.delete(k));
  }
}

export const Paths = { document: 'file:///doc', cache: 'file:///cache', availableDiskSpace: 10_000_000_000 };
export const UploadType = { BINARY_CONTENT: 0, MULTIPART: 1 };
export function emptyDisk() {
  disk.clear();
  folders.clear();
  trouble.full = false;
}
