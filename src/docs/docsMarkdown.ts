/** Turns the rendered API docs into Markdown, for the "Copy all docs" button. Code samples use the language shown. */

const clean = (s: string) => s.replace(/\s+/g, ' ')

function inline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return clean(node.textContent ?? '')
  if (!(node instanceof Element)) return ''
  if (node.tagName === 'BR') return '\n'
  if (node.tagName === 'svg' || node.tagName === 'BUTTON') return ''
  const text = Array.from(node.childNodes).map(inline).join('')
  if (!text.trim()) return text
  if (node.tagName === 'CODE') return `\`${text.trim()}\``
  if (node.tagName === 'STRONG' || node.tagName === 'B') return `**${text.trim()}**`
  if (node.tagName === 'A') {
    const href = node.getAttribute('href') ?? ''
    return /^https?:/.test(href) ? `[${text.trim()}](${href})` : text
  }
  return text
}

const line = (el: Element) => clean(inline(el)).trim()
const fence = (code: string) => '```\n' + code.replace(/\n+$/, '') + '\n```'

function table(el: Element): string {
  const rows = Array.from(el.querySelectorAll('tr')).map((tr) =>
    Array.from(tr.children).map((c) => line(c).replace(/\|/g, '\\|')),
  )
  if (!rows.length) return ''
  const row = (cells: string[]) => `| ${cells.join(' | ')} |`
  return [row(rows[0]), row(rows[0].map(() => '---')), ...rows.slice(1).map(row)].join('\n')
}

const BLOCK = 'p,ul,ol,pre,table,div,h3,h4,dl'

function block(el: Element): string[] {
  const tag = el.tagName
  if (el.classList.contains('wd-codeblock')) {
    const title = el.querySelector('.wd-codetitle')?.textContent?.trim() || el.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim()
    const code = el.querySelector('pre')?.textContent ?? ''
    return [...(title ? [`**${title}**`] : []), fence(code)]
  }
  if (el.classList.contains('wd-endpoint')) {
    return [`**${el.querySelector('.wd-method')?.textContent?.trim() ?? ''}** \`${el.querySelector('code')?.textContent?.trim() ?? ''}\``]
  }
  if (el.classList.contains('wd-fields')) {
    const fields = Array.from(el.querySelectorAll('.wd-field')).map((f) => {
      const name = f.querySelector('dt code')?.textContent?.trim() ?? ''
      const type = f.querySelector('.wd-type')?.textContent?.trim()
      const req = f.querySelector('.wd-req') ? 'required' : ''
      const meta = [type, req].filter(Boolean).join(', ')
      const desc = f.querySelector('dd')
      return `- \`${name}\`${meta ? ` (${meta})` : ''}${desc ? `: ${line(desc)}` : ''}`
    })
    const heading = el.querySelector('h4')?.textContent?.trim()
    return [...(heading ? [`#### ${heading}`] : []), fields.join('\n')]
  }
  if (el.classList.contains('wd-note')) {
    const text = el.querySelector(BLOCK) ? blocks(el).join('\n\n') : line(el)
    return [text.split('\n').map((l) => `> ${l}`).join('\n')]
  }
  if (tag === 'H3') return [`### ${line(el)}`]
  if (tag === 'H4') return [`#### ${line(el)}`]
  if (tag === 'UL' || tag === 'OL') {
    return [Array.from(el.children).map((li, i) => `${tag === 'OL' ? `${i + 1}.` : '-'} ${line(li)}`).join('\n')]
  }
  if (tag === 'TABLE') return [table(el)]
  if (tag === 'PRE') return [fence(el.textContent ?? '')]
  if (tag === 'DIV' && el.querySelector(BLOCK)) return blocks(el)
  return [line(el)]
}

function blocks(el: Element): string[] {
  return Array.from(el.children).flatMap(block).filter(Boolean)
}

export function docsToMarkdown(main: Element): string {
  const parts = ['# WisoPay API documentation']
  for (const section of Array.from(main.querySelectorAll('[data-section]'))) {
    const title = section.querySelector('h2')?.textContent?.trim()
    if (title) parts.push(`## ${title}`)
    const prose = section.querySelector('.wd-prose')
    if (prose) parts.push(...Array.from(prose.children).filter((c) => c.tagName !== 'H2').flatMap(block).filter(Boolean))
    const aside = section.querySelector('.wd-aside')
    if (aside) parts.push(...blocks(aside))
  }
  return parts.join('\n\n') + '\n'
}

/** Copies text, with a fallback for browsers or frames that block the clipboard API. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}
