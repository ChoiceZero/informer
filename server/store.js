import { readFile, rename, writeFile } from 'node:fs/promises'

// Without a prototype, so that a branch named __proto__ is a key like any other.
export const plain = (entries) => Object.assign(Object.create(null), entries)

// Waits for all saves, also when one fails, so that nobody gets an answer while a file is still being written.
export async function allSaved(saves) {
  const failed = (await Promise.allSettled(saves)).find((save) => save.status === 'rejected')
  if (failed) throw failed.reason
}

// A small JSON file, replaced as a whole so a crash cannot leave half of it.
export class Store {
  #writes = Promise.resolve()

  constructor(file) {
    this.file = file
  }

  async load(create) {
    try {
      this.data = plain(JSON.parse(await readFile(this.file, 'utf8')))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      this.data = plain(create())
      await this.save()
    }
  }

  save() {
    const text = JSON.stringify(this.data, null, 2)
    const write = this.#writes.then(async () => {
      await writeFile(`${this.file}.tmp`, text, { mode: 0o600 })
      await rename(`${this.file}.tmp`, this.file)
    })
    this.#writes = write.catch(() => {})
    return write
  }

  async clearAll() {
    this.data = plain()
    await this.save()
  }
}
