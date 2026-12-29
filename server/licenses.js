// License texts of the installed packages, read from what npm installed, so the list is right after every update.
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

export async function licenses(root) {
  const { packages } = JSON.parse(await readFile(join(root, 'node_modules/.package-lock.json'), 'utf8'))
  const shipped = Object.entries(packages).filter(([, info]) => !info.dev && !info.devOptional)
  const list = await Promise.all(shipped.map(async ([path, info]) => {
    const files = (await readdir(join(root, path))).filter((name) => /^(licen[cs]e|copying|notice)/i.test(name))
    const texts = await Promise.all(files.map((name) => readFile(join(root, path, name), 'utf8')))
    return { name: path.split('node_modules/').at(-1), version: info.version, license: info.license, text: texts.join('\n\n').trim() }
  }))
  return list.sort((a, b) => a.name.localeCompare(b.name))
}
