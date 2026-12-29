import { readFile, rename, writeFile } from 'node:fs/promises'

// A small JSON file, replaced as a whole so a crash cannot leave half of it.
export class Store {
  #writes = Promise.resolve()

  constructor(file) {
    this.file = file
  }

  async load(create) {
    try {
      this.data = JSON.parse(await readFile(this.file, 'utf8'))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      this.data = create()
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
}
