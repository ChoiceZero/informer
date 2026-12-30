// Parses `git diff` output into files with numbered lines.
export function parsePatch(patch) {
  const files = []
  let file, oldLine, newLine, inHunk
  for (const line of patch.replace(/\n$/, '').split('\n')) {
    if (line.startsWith('diff --git ')) {
      file = { path: '', oldPath: '', status: 'changed', added: 0, removed: 0, binary: false, lines: [] }
      const same = /^diff --git a\/(.+) b\/\1$/.exec(line)
      const quoted = /^diff --git ("(?:[^"\\]|\\.)*") ("(?:[^"\\]|\\.)*")$/.exec(line)
      if (same) file.path = file.oldPath = same[1]
      else if (quoted) [file.oldPath, file.path] = quoted.slice(1).map((name) => unquote(name).slice(2))
      files.push(file)
      inHunk = false
      continue
    }
    if (!file) continue
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)
    if (hunk) {
      oldLine = Number(hunk[1])
      newLine = Number(hunk[2])
      if (inHunk) file.lines.push({ type: 'gap' })
      inHunk = true
    } else if (!inHunk) {
      if (line.startsWith('new file')) file.status = 'added'
      else if (line.startsWith('deleted file')) file.status = 'deleted'
      else if (line.startsWith('rename from ')) [file.status, file.oldPath] = ['renamed', unquote(line.slice(12))]
      else if (line.startsWith('rename to ')) file.path = unquote(line.slice(10))
      else if (line.startsWith('Binary files ')) file.binary = true
      else if (line.startsWith('--- ') && line !== '--- /dev/null') file.oldPath = unquote(line.slice(4)).slice(2)
      else if (line.startsWith('+++ ') && line !== '+++ /dev/null') file.path = unquote(line.slice(4)).slice(2)
      file.path ||= file.oldPath
    } else if (line[0] === '+') {
      file.added++
      file.lines.push({ type: 'added', text: line.slice(1), new: newLine++ })
    } else if (line[0] === '-') {
      file.removed++
      file.lines.push({ type: 'removed', text: line.slice(1), old: oldLine++ })
    } else if (line[0] === ' ') file.lines.push({ type: 'same', text: line.slice(1), old: oldLine++, new: newLine++ })
  }
  return files
}

// Git quotes unusual paths as C strings with octal bytes, and ends paths that contain spaces with a tab.
function unquote(path) {
  const text = path.replace(/\t$/, '')
  if (!text.startsWith('"')) return text
  const bytes = []
  const escapes = { n: 10, t: 9, r: 13, '"': 34, '\\': 92 }
  for (const [, octal, escaped, plain] of text.slice(1, -1).matchAll(/\\([0-7]{3})|\\(.)|([^\\]+)/g)) {
    if (octal) bytes.push(parseInt(octal, 8))
    else if (escaped) bytes.push(escapes[escaped] ?? escaped.charCodeAt(0))
    else bytes.push(...new TextEncoder().encode(plain))
  }
  return new TextDecoder().decode(new Uint8Array(bytes))
}
