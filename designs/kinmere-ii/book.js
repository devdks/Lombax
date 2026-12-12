export {
  example,
  basin,
  home,
  isPresent,
  year,
  span,
  now,
  relatives,
  linkParent,
  linkPartners,
} from '../kinmere/book.js'
import { example } from '../kinmere/book.js'

export const key = 'lombax.kinmere-ii.1'
export function getSavedBook() {
  const raw = localStorage.getItem(key)
  return raw === null ? null : JSON.parse(raw)
}
export function changeBook(update, exampleId) {
  function save() {
    const saved = getSavedBook()
    // Recheck inside the lock. Another tab may have saved a book since opening the form.
    if (exampleId ? saved !== null : saved === null)
      throw Error('The book changed. Reopen the family book.')
    const book = saved ?? example(exampleId)
    update(book)
    localStorage.setItem(key, JSON.stringify(book))
    return book
  }
  return navigator.locks ? navigator.locks.request(key, save) : save()
}
