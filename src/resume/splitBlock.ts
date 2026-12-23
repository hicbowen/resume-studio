// Oversized blocks only. Measure a detached copy in the same column so even
// nested lists, wrapped URLs and skill rows retain their actual CSS and width.
function largestFit(count: number, fits: (length: number) => boolean) {
  let low = 0
  let high = count
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (fits(mid)) low = mid
    else high = mid - 1
  }
  return low
}

// Move the fitting prefix from source into target. Descend only into the
// child crossing the page boundary, keeping complete siblings intact.
function takePrefix(source: HTMLElement, target: HTMLElement, fits: () => boolean) {
  const nodes = Array.from(source.childNodes)
  const count = largestFit(nodes.length, (length) => {
    target.replaceChildren(...nodes.slice(0, length))
    return fits()
  })
  target.replaceChildren(...nodes.slice(0, count))
  source.replaceChildren(...nodes.slice(count))
  const next = source.firstChild
  if (next instanceof Text) {
    const text = next.data
    const ends = Array.from(new Intl.Segmenter().segment(text), ({ index, segment }) => index + segment.length)
    const prefix = document.createTextNode('')
    target.append(prefix)
    const length = largestFit(ends.length, (n) => {
      prefix.data = text.slice(0, ends[n - 1])
      return fits()
    })
    const end = ends[length - 1] ?? 0
    if (!end) prefix.remove()
    else {
      prefix.data = text.slice(0, end)
      next.data = text.slice(end)
    }
  } else if (next instanceof HTMLElement && next.hasChildNodes()) {
    const child = next.cloneNode(false) as HTMLElement
    target.append(child)
    // Prefer an intact list item or skill on the following page.
    if (count && source.matches('.resume-highlights, .resume-skill-list')) child.remove()
    else {
      takePrefix(next, child, fits)
      if (!child.hasChildNodes()) child.remove()
      else next.classList.add('is-continuation')
    }
  }
}

export function splitBlock(element: HTMLElement, height: number, remaining: number) {
  const source = element.cloneNode(true) as HTMLElement
  const parts: { content: HTMLElement; height: number }[] = []
  // Leave enough room for a heading and the first lines of text.
  let limit = remaining >= height * 0.25 ? remaining : height
  while (source.hasChildNodes()) {
    const part = source.cloneNode(false) as HTMLElement
    element.after(part)
    try {
      takePrefix(source, part, () => part.getBoundingClientRect().height <= limit)
      if (!part.hasChildNodes()) throw new Error('简历内容无法放入 A4 页面。')
      parts.push({ content: part, height: part.getBoundingClientRect().height })
    } finally {
      part.remove()
    }
    limit = height
  }
  return parts
}
