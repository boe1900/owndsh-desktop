import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export async function applyPatch(source, { file, replacements }) {
  const path = join(source, file)
  let content = await readFile(path, 'utf8')
  for (const [before, after, expected = 1] of replacements) {
    assert.ok(before.length > 0, `Empty patch anchor: ${file}`)
    // 复用同一次切分计数并按字面量写回，避免展开替换文本中的 $& 等符号。
    const parts = content.split(before)
    assert.equal(parts.length - 1, expected, `Official Desktop seam changed: ${file}: ${before}`)
    content = parts.join(after)
  }
  await writeFile(path, content)
}
