import { marked } from 'marked'
import DOMPurify from 'dompurify'

// A README or attachment is a section of the page. Do not import another main
// landmark, automatic resource requests, forms or host-level headings with it.
function fragment(html) {
  return DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true, USE_PROFILES: { html: true },
    FORBID_TAGS: ['main', 'style', 'video', 'audio', 'source', 'picture', 'form', 'input', 'button', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['style', 'src', 'srcset', 'poster', 'ping', 'id', 'name', 'role', 'autofocus', 'tabindex']
  })
}

export function embeddedMarkdown(source, linkBase) {
  const content = fragment(marked.parse(source, { breaks: true, gfm: true }))
  for (const heading of content.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
    const level = Math.min(6, Number(heading.localName[1]) + 3)
    const child = document.createElement('h' + level)
    child.append(...heading.childNodes)
    heading.replaceWith(child)
  }
  for (const image of content.querySelectorAll('img')) {
    image.replaceWith(document.createTextNode(image.getAttribute('alt') || ''))
  }
  for (const link of content.querySelectorAll('a[href]')) {
    try {
      const url = new URL(link.getAttribute('href'), linkBase)
      if (!['https:', 'http:', 'mailto:'].includes(url.protocol)) throw new Error()
      link.href = url.href
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
    } catch { link.removeAttribute('href') }
  }
  const container = document.createElement('div')
  container.append(content)
  return container.innerHTML
}

export function citationText(html) {
  return fragment(html).textContent.trim()
}
