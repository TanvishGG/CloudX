import { posix as fs } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { SFTPWrapper, Stats } from 'ssh2'
import type { Document, Entry } from '@/shared/contracts'
import { hash, fail } from '@/server/core'
export const maxFile = 1024 * 1024
export function inside(root: string, relative: string) {
  if (
    relative.startsWith('/') ||
    relative.split('/').includes('..') ||
    /[\x00-\x1f]/.test(relative)
  )
    return fail('Invalid workspace path', 403)
  const full = fs.resolve(root, relative)
  if (full !== root && !full.startsWith(root === '/' ? '/' : root + '/'))
    return fail('Path outside workspace', 403)
  return full
}
type Done<T> = (err: Error | null | undefined, val: T) => void
export const call = <T>(fn: (cb: Done<T>) => void) =>
  new Promise<T>((resolve, reject) => fn((err, val) => (err ? reject(err) : resolve(val))))
const perform = (fn: (cb: (err?: Error | null) => void) => void) =>
  new Promise<void>((resolve, reject) => fn((err) => (err ? reject(err) : resolve())))
export const canonical = (s: SFTPWrapper, p: string) => call<string>((cb) => s.realpath(p, cb))
const writers = new Set<string>()
export class Files {
  constructor(
    readonly s: SFTPWrapper,
    readonly root: string,
    readonly resource: string,
  ) {}
  async resolve(p: string) {
    const full = inside(this.root, p)
    const parent = full === this.root ? full : fs.dirname(full)
    if ((await canonical(this.s, parent)) !== parent) return fail('Linked paths are disabled.', 403)
    return full
  }
  async stat(full: string) {
    try {
      return await call<Stats>((cb) => this.s.lstat(full, cb))
    } catch (e) {
      if ((e as { code?: number }).code === 2) return null
      throw e
    }
  }
  async list(p: string, offset = 0) {
    const dir = await this.resolve(p)
    if (!(await this.stat(dir))?.isDirectory()) return fail('Directory unavailable', 404)
    const handle = await call<Buffer>((cb) => this.s.opendir(dir, cb))
    const entries: Entry[] = []
    try {
      let seen = 0
      while (entries.length < 201) {
        const batch = await call<import('ssh2').FileEntry[] | false>((cb) =>
          this.s.readdir(handle, cb),
        ).catch((e) => {
          if (e.code === 1) return false as const
          throw e
        })
        if (!batch || !batch.length) break
        for (const { filename: name, attrs } of batch) {
          if (
            !name ||
            name === '.' ||
            name === '..' ||
            /[\/\x00-\x1f]/.test(name) ||
            seen++ < offset
          )
            continue
          const kind =
            (attrs.mode & 0o170000) === 0o040000
              ? 'dir'
              : (attrs.mode & 0o170000) === 0o120000
                ? 'link'
                : (attrs.mode & 0o170000) === 0o100000
                  ? 'file'
                  : 'other'
          entries.push({ name, kind, size: attrs.size, mode: attrs.mode & 511 })
          if (entries.length === 201) break
        }
      }
      return { entries: entries.slice(0, 200), more: entries.length > 200 }
    } finally {
      await perform((cb) => this.s.close(handle, cb))
    }
  }
  async read(path: string): Promise<Document> {
    const full = await this.resolve(path)
    const stat = await this.stat(full)
    if (!stat?.isFile()) return fail('File unavailable or linked', 404)
    if (stat.size > maxFile) return fail('File exceeds 1 MiB')
    const chunks: Buffer[] = []
    let count = 0
    for await (const chunk of this.s.createReadStream(full, { start: 0, end: maxFile })) {
      count += chunk.length
      if (count > maxFile) return fail('File exceeds 1 MiB')
      chunks.push(chunk)
    }
    const data = Buffer.concat(chunks)
    const text = data.toString()
    if (data.includes(0) || !data.equals(Buffer.from(text)))
      return fail('Only UTF-8 text is editable')
    return { path, text, version: stat.mtime + ':' + hash(data) }
  }
  async mutate<T>(path: string, fn: (full: string) => Promise<T>) {
    const full = await this.resolve(path)
    if (full === this.root) return fail('Workspace root is protected.', 403)
    const key = JSON.stringify([this.resource, full])
    if (writers.has(key)) return fail('Another write is in progress.', 409)
    writers.add(key)
    try {
      return await fn(full)
    } finally {
      writers.delete(key)
    }
  }
  async check(path: string, version: string) {
    if ((await this.read(path)).version !== version)
      fail('File changed remotely. Reopen it before saving.', 409)
  }
  async save(path: string, text: string, version: string | null) {
    if (Buffer.byteLength(text) > maxFile || text.includes('\0'))
      return fail('Unsupported file contents')
    return this.mutate(path, async (full) => {
      const stat = await this.stat(full)
      if (version === null) {
        if (stat) return fail('File already exists', 409)
        await perform((cb) => this.s.writeFile(full, text, { flag: 'wx', mode: 0o600 }, cb))
      } else {
        if (!stat?.isFile()) return fail('File moved or deleted', 409)
        await this.check(path, version)
        const temp = fs.join(fs.dirname(full), '.cloudx-' + randomUUID())
        try {
          await perform((cb) => this.s.writeFile(temp, text, { flag: 'wx', mode: 0o600 }, cb))
          await perform((cb) => this.s.chmod(temp, stat.mode & 511, cb))
          await this.check(path, version)
          await perform((cb) => this.s.ext_openssh_rename(temp, full, cb))
        } catch (e) {
          this.s.unlink(temp, () => {})
          throw e
        }
      }
      const current = await this.read(path)
      if (current.text !== text) return fail('File changed during save.', 409)
      return current
    })
  }
  async manage(
    action: 'mkdir' | 'delete' | 'move' | 'copy',
    path: string,
    to?: string,
    version?: string,
  ) {
    if (action === 'copy' && to) return this.save(to, (await this.read(path)).text, null)
    await this.mutate(path, async (full) => {
      if (action === 'mkdir') return perform((cb) => this.s.mkdir(full, cb))
      const st = await this.stat(full)
      if (action === 'move' && to) {
        const dest = await this.resolve(to)
        if (await this.stat(dest)) return fail('Destination exists', 409)
        return perform((cb) => this.s.rename(full, dest, cb))
      }
      if (action === 'delete') {
        if (st?.isDirectory()) return perform((cb) => this.s.rmdir(full, cb))
        if (!version) return fail('Read the file before deleting it.', 409)
        await this.check(path, version)
        return perform((cb) => this.s.unlink(full, cb))
      }
      return fail('Missing destination')
    })
  }
}
