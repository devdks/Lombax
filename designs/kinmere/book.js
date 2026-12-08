export {
  basin,
  home,
  isPresent,
  year,
  span,
  now,
  relatives,
  linkParent,
  linkPartners,
} from '../braidwater/family.js'
export const key = 'lombax.kinmere.1'
export function example(variant = 'expanded') {
  const rows = [
    [
      'orla',
      'Orla Venn',
      'Venn',
      '1926',
      '2012',
      'Ran the ferry at the east landing.',
    ],
    [
      'mara',
      'Mara Venn',
      'Venn',
      '1953',
      '',
      'Kept a field diary of the low-water crossings.',
    ],
    [
      'robin',
      'Robin Hale',
      'Hale',
      '1955',
      '',
      'Surveyed the reed beds above the ferry.',
    ],
    [
      'iris',
      'Iris Venn',
      'Venn',
      '1959',
      '2018',
      'Kept the local rainfall register.',
    ],
    [
      'nell',
      'Nell Venn',
      'Venn',
      '1982',
      '',
      'Drew the islands as they appeared each summer.',
    ],
    ['kit', 'Kit Venn', 'Venn', '1987', '', 'Restored the ferry bell.'],
    [
      'ada',
      'Ada Hale',
      'Hale',
      '1930',
      '2001',
      'Passed her brass compass on to Robin.',
    ],
  ]
  if (variant === 'expanded')
    rows.push(
      [
        'camille',
        'Camille Baye',
        'Baye',
        '1959',
        '',
        'Mapped the reed islands at the mouth of the river.',
      ],
      [
        'jules',
        'Jules Venn',
        'Venn',
        '1994',
        '',
        'Recorded the spring calls of the marsh birds.',
      ],
    )
  const book = {
    families: ['Venn', 'Hale'].map((name) => ({ id: name, name })),
    people: rows.map(([id, name, family, born, died, note]) => ({
      id,
      name,
      family,
      born,
      died,
      note,
      place: 'East landing',
    })),
    pairs: [['mara', 'robin']],
    descent: [
      ['orla', 'mara'],
      ['ada', 'robin'],
      ['mara', 'nell'],
      ['robin', 'nell'],
      ['mara', 'kit'],
      ['robin', 'kit'],
    ],
  }
  if (variant === 'expanded') {
    book.families.push({ id: 'Baye', name: 'Baye' })
    book.pairs.push(['mara', 'camille'])
    book.descent.push(['mara', 'jules'], ['camille', 'jules'])
  }
  return book
}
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
