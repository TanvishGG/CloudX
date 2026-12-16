import ignore from 'ignore'
import { parse } from '@babel/parser'
import { HTTPException } from 'hono/http-exception'
import type { Tool, Plan, Document, Activity } from '@/shared/contracts'
import { type Files, inside } from '@/server/ssh/files'
import { fail, hash } from '@/server/core'
import { safeContext } from '@/server/agent/run'
import { readPage } from '@/server/agent/web'

export function syntax(path: string, text: string) {
  try {
    if (path.endsWith('.json')) JSON.parse(text)
    else if (/\.[cm]?[tj]sx?$/.test(path)) {
      parse(text, {
        sourceType: 'unambiguous',
        plugins: [
          ...(/\.[cm]?tsx?$/.test(path) ? ['typescript' as const] : []),
          ...(!path.endsWith('ts') ? ['jsx' as const] : []),
        ],
      })
    } else return { ok: false, summary: 'Syntax checks support JS, JSX, TS, TSX and JSON.' }
    return { ok: true, summary: 'Syntax valid' }
  } catch (e) {
    const loc = (e as { loc?: { line: number; column: number } }).loc
    return {
      ok: false,
      summary: loc ? 'Syntax error at ' + loc.line + ':' + (loc.column + 1) : 'Invalid syntax',
    }
  }
}

export class WorkspaceReader {
  private rules = new Map<string, ReturnType<typeof ignore>>()
  constructor(
    private files: Files,
    private signal: AbortSignal,
  ) {}
  async allowed(path: string, directory = false) {
    this.signal.throwIfAborted()
    inside('/', path)
    if (!path) return directory
    if (
      !safeContext(path, '') ||
      /(^|\/)(?:\.(?!gitignore$|ignore$|cloudideignore$|editorconfig$)|(?:secrets?|credentials?|private|id_ecdsa|id_dsa)(?:[.\/]|$))|\.(?:kdbx|jks|keystore|der|gpg|asc|sqlite|db)$/i.test(
        path,
      ) ||
      path.includes('\\') ||
      /(^|\/)(\.git|\.cache|\.venv|vendor|target|coverage|\.vscode|\.idea|\.kube|\.docker|\.gnupg|\.local|\.npm|\.netrc|\.pypirc|\.bash_history|\.zsh_history|dist|build|node_modules)(\/|$)/i.test(
        path,
      )
    )
      return false
    const parts = path.split('/')
    for (let i = 0; i < parts.length; i++) {
      const dir = parts.slice(0, i).join('/')
      let rules = this.rules.get(dir)
      if (!rules) {
        rules = ignore()
        for (const file of ['.gitignore', '.ignore', '.cloudideignore']) {
          const name = dir ? dir + '/' + file : file
          const stat = await this.files.stat(await this.files.resolve(name))
          if (stat) rules.add((await this.files.read(name)).text)
        }
        this.rules.set(dir, rules)
      }
      if (rules.ignores(parts.slice(i).join('/') + (directory ? '/' : ''))) return false
    }
    return true
  }
  async read(name: string) {
    if (!(await this.allowed(name))) return fail('Ignored or sensitive file.', 403)
    const doc = await this.files.read(name)
    if (!safeContext(doc.path, doc.text)) return fail('File may contain credentials.', 403)
    return doc
  }
  async list(path: string, offset = 0) {
    if (!(await this.allowed(path, true))) return fail('Directory excluded.', 403)
    const { entries, more } = await this.files.list(path, offset)
    const items: string[] = []
    for (const entry of entries) {
      const name = (path ? path + '/' : '') + entry.name
      if (entry.kind === 'link' || !(await this.allowed(name, entry.kind === 'dir'))) continue
      items.push(name + (entry.kind === 'dir' ? '/' : ''))
    }
    return { items, nextOffset: more ? offset + entries.length : undefined }
  }
  async search(path: string, query: string) {
    const dirs = [path],
      matches: string[] = []
    let scanned = 0,
      visited = 0
    while (dirs.length && visited++ < 10 && scanned < 35 && matches.length < 18) {
      const page = await this.list(dirs.shift()!)
      for (const name of page.items) {
        this.signal.throwIfAborted()
        if (name.endsWith('/')) {
          dirs.push(name.slice(0, -1))
          continue
        }
        if (scanned >= 35 || matches.length >= 18) break
        if (
          !/\.(ts|js|jsx|tsx|mjs|cjs|css|md|txt|py|go|rs|java|json|vue|svelte|html|rb|sh|yaml|yml|toml)$/i.test(
            name,
          )
        )
          continue
        scanned++
        try {
          const doc = await this.read(name)
          const lines = doc.text.split('\n')
          for (let i = 0; i < lines.length && matches.length < 18; i++)
            if (lines[i].toLowerCase().includes(query.toLowerCase()))
              matches.push(name + ':' + (i + 1) + ' ' + lines[i].trim().slice(0, 200))
        } catch {
          this.signal.throwIfAborted()
        }
      }
    }
    return { matches, scanned, note: 'Bounded search. Narrow the directory to inspect more.' }
  }
}

type Observation = { tool: Tool; result: unknown }
export class ToolContext {
  focus = new Map<string, number>()
  observations: Observation[] = []
  seen = new Map<string, number>()
  constructor(paths: string[]) {
    for (const p of paths) this.focus.set(p, 0)
  }
  include(path: string, offset = 0) {
    this.focus.delete(path)
    this.focus.set(path, offset)
    if (this.focus.size > 8) this.focus.delete(this.focus.keys().next().value!)
  }
  async documents(reader: WorkspaceReader, versions: Map<string, string>, workspace: boolean) {
    const docs: Document[] = [],
      prompt: { path: string; text: string; offset: number; length: number }[] = []
    let remaining = 60000
    for (const [name, start] of [...this.focus].reverse()) {
      if (remaining <= 0) {
        if (!workspace) return fail('Context exceeds 60,000 characters.')
        break
      }
      const file = await reader.read(name)
      if (versions.has(name) && versions.get(name) !== file.version)
        return fail('File changed outside the agent. Review ' + name + ' before continuing.', 409)
      if (!workspace && file.text.length > remaining)
        return fail('Context exceeds 60,000 characters.')
      const text = file.text.slice(start, start + remaining)
      remaining -= text.length
      versions.set(name, file.version)
      prompt.push({ path: name, text, offset: start, length: file.text.length })
      docs.push(file)
    }
    return { docs, prompt }
  }
  verify(plan: Plan, path: string, text: string) {
    if (!/\.(?:json|[cm]?[tj]sx?)$/.test(path)) return
    const checked = syntax(path, text)
    plan.activity.push({ type: 'check', round: plan.rounds.length, target: path, ...checked })
    this.observations.push({ tool: { type: 'check', path }, result: checked.summary })
    this.observations = this.observations.slice(-5)
  }
  async perform(
    tool: Tool,
    plan: Plan,
    reader: WorkspaceReader,
    files: Files,
    signal: AbortSignal,
  ) {
    const activity: Activity = {
      type: tool.type,
      round: plan.rounds.length,
      target: tool.type === 'web' ? tool.url : tool.path || '.',
      summary: '',
      ok: true,
    }
    let result: unknown
    try {
      signal.throwIfAborted()
      if (tool.type === 'web') {
        if (plan.mode !== 'Agent' || !plan.web) return fail('Web access is disabled.', 403)
        const page = await readPage(tool.url, signal)
        const offset = tool.offset ?? 0
        result = {
          url: page.url,
          text: page.content.slice(offset, offset + 10000),
          length: page.content.length,
        }
        activity.summary = 'Read public page'
      } else {
        if (plan.mode !== 'Agent' || !plan.workspace)
          return fail('Workspace access is disabled.', 403)
        const path = tool.path === '.' ? '' : tool.path
        if (tool.type === 'list') {
          const page = await reader.list(path, tool.offset)
          result = page
          activity.summary = page.items.length + ' entries'
        } else if (tool.type === 'search') {
          const found = await reader.search(path, tool.query)
          result = found
          activity.summary = found.matches.length + ' matches'
        } else if (tool.type === 'mkdir') {
          if (
            !plan.autoApprove ||
            !path ||
            !(await reader.allowed(path, true)) ||
            !/^([a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+$/.test(path)
          )
            return fail(
              'Directory creation requires automatic edits and an ordinary workspace path.',
              403,
            )
          signal.throwIfAborted()
          await files.manage('mkdir', path)
          result = activity.summary = 'Created directory'
        } else {
          const file = await reader.read(path)
          if (tool.type === 'read') {
            this.include(path, tool.offset)
            activity.summary = 'Read file'
            result = { length: file.text.length, version: file.version }
          } else {
            const checked = syntax(path, file.text)
            activity.ok = checked.ok
            result = activity.summary = checked.summary
          }
        }
      }
    } catch (e) {
      signal.throwIfAborted()
      activity.ok = false
      result = activity.summary =
        e instanceof HTTPException ? e.message : 'Unavailable. Try another path or source.'
    }
    plan.activity.push(activity)
    const observation = { tool, result }
    this.observations.push(observation)
    this.observations = this.observations.slice(-5)
    const key = hash(JSON.stringify(observation))
    const repeats = (this.seen.get(key) ?? 0) + 1
    this.seen.set(key, repeats)
    return repeats
  }
}
