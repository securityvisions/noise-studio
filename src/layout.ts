import type { Genre } from './data'

// A navigation aid. The API supplies positions and names, not a genre tree.
export const families: [number, number, string, string, RegExp][] = [
  [
    223,
    0,
    'الکترونیک',
    'Electronic',
    /electro|techno|house|garage|trance|dubstep|drum and bass|edm|synth|rave|breakbeat|hardstyle/,
  ],
  [4, 1, 'هیپ‌هاپ', 'Hip hop', /\brap|hop|trap|drill|phonk|grime/],
  [0, 2, 'پاپ', 'Pop', /pop/],
  [832, 19, 'ایران', 'Iran', /persian|iranian/],
  [165, 3, 'فولک و کانتری', 'Folk & country', /folk|country|bluegrass|singer-songwriter/],
  [
    994,
    5,
    'امبینت و تجربی',
    'Ambient & experimental',
    /ambient|experimental|noise|drone|meditation|new age|soundtrack/,
  ],
  [150, 6, 'کلاسیک', 'Classical', /classical|orchestr|opera|baroque|violin|piano|choir|choral/],
  [2, 7, 'راک و متال', 'Rock & metal', /rock|metal|punk|core|grunge|emo\b/],
  [676, 24, 'موسیقی جهان', 'Global sounds', /world/],
  [378, 9, 'جز و سول', 'Jazz & soul', /jazz|soul|blues|r&b|gospel|swing/],
  [
    336,
    10,
    'رقص و ریتم',
    'Dance & rhythm',
    /reggae|funk|dance|disco|latin|salsa|afrobeat|bachata|cumbia|samba|dembow|dub\b/,
  ],
]
export type Group = { indexes: number[]; anchor: number; family?: number }
export function groupMap(gs: Genre[]) {
  const buckets = families.map(() => [] as number[])
  gs.forEach((g, i) => {
    const exact = families.findIndex((f) => f[0] === g.id)
    const inferred = [3, 1, 7, 2, 0, 5, 6, 9, 4, 10].find((k) => families[k][4].test(g.name.toLowerCase()))
    buckets[exact >= 0 ? exact : (inferred ?? 8)].push(i)
  })
  return buckets
    .map((indexes, family) => {
      const main = indexes.find((i) => gs[i].id === families[family][0]) ?? indexes[0]
      return { indexes, anchor: main, family }
    })
    .filter((g) => g.indexes.length)
}

// Prioritise recognisable subgenres before spatial subdivision. An entry is
// used only when its named representative exists in this API response.
const guides: Record<number, [string, RegExp][]> = {
  0: [
    ['techno', /techno/],
    ['house', /house/],
    ['trance', /trance/],
    ['drum and bass', /drum and bass/],
    ['dubstep', /dubstep/],
    ['synthpop', /synth/],
    ['edm', /edm/],
    ['garage', /garage/],
  ],
  1: [
    ['trap', /trap/],
    ['drill', /drill/],
    ['phonk', /phonk/],
    ['grime', /grime/],
    ['rap', /\brap\b/],
  ],
  2: [
    ['k-pop', /\bk-pop/],
    ['j-pop', /\bj-pop/],
    ['indie pop', /indie pop/],
    ['dance pop', /dance pop|pop dance/],
    ['latin pop', /latin pop/],
    ['synthpop', /synth/],
    ['art pop', /art pop/],
  ],
  3: [['persian hip hop', /hip hop|rap|trap|drill/]],
  4: [
    ['country', /country/],
    ['bluegrass', /bluegrass/],
    ['singer-songwriter', /singer-songwriter/],
  ],
  5: [
    ['soundtrack', /soundtrack/],
    ['experimental', /experimental/],
    ['white noise', /noise/],
    ['meditation', /meditation/],
    ['new age', /new age/],
  ],
  6: [
    ['baroque', /baroque/],
    ['classical piano', /piano/],
    ['opera', /opera/],
    ['choral', /choir|choral/],
  ],
  7: [
    ['metal', /metal/],
    ['punk', /punk/],
    ['grunge', /grunge/],
    ['indie rock', /indie rock/],
    ['alternative rock', /alternative rock/],
    ['hard rock', /hard rock/],
    ['classic rock', /classic rock/],
  ],
  9: [
    ['blues', /blues/],
    ['r&b', /r&b/],
    ['soul', /soul/],
    ['swing', /swing/],
    ['gospel', /gospel/],
  ],
  10: [
    ['reggaeton', /reggaeton/],
    ['disco', /disco/],
    ['afrobeats', /afrobeat/],
    ['salsa', /salsa/],
    ['samba', /samba/],
    ['funk', /funk/],
    ['cumbia', /cumbia/],
  ],
}

// Keep a playable node in the centre. Subdivide its neighbours spatially,
// using the most prominent recording in each region as its next entry.
export function inside(group: Group, gs: Genre[]): Group[] {
  const other = group.indexes.filter((i) => i !== group.anchor)
  const grouped: Group[] = []
  let rest = other
  for (const [name, pattern] of guides[group.family ?? -1] ?? []) {
    const anchor = rest.find((i) => gs[i].name === name)
    if (anchor === undefined) continue
    const indexes = rest.filter((i) => pattern.test(gs[i].name))
    if (!indexes.includes(anchor)) continue
    grouped.push({ anchor, indexes })
    rest = rest.filter((i) => !pattern.test(gs[i].name))
  }
  const regions = rest.length ? [rest] : []
  while (regions.length + grouped.length < 10) {
    regions.sort((a, b) => b.length - a.length)
    if (!regions[0] || regions[0].length <= 1) break
    const block = regions.shift()!
    const span = (key: 'left' | 'top') => {
      const ns = block.map((i) => gs[i][key])
      return Math.max(...ns) - Math.min(...ns)
    }
    const axis = span('left') * 15 > span('top') ? 'left' : 'top'
    block.sort((a, b) => gs[a][axis] - gs[b][axis])
    regions.push(block.splice(0, Math.floor(block.length / 2)), block)
  }
  return [
    { anchor: group.anchor, indexes: [group.anchor] },
    ...grouped,
    ...regions.map((indexes) => ({
      indexes,
      anchor: indexes.reduce((a, b) => (gs[a].weight >= gs[b].weight ? a : b)),
    })),
  ]
}

export function locate(index: number, roots: Group[], gs: Genre[]) {
  const path: Group[] = []
  let next = roots.find((g) => g.indexes.includes(index))
  while (next && next.indexes.length > 1) {
    path.push(next)
    if (next.anchor === index) break
    next = inside(next, gs).find((g) => g.indexes.includes(index))
  }
  return path
}

// The first slot is the selected genre itself, not a new branch.
export function branchCount(group: Group, genres: Genre[]) {
  return group.indexes.length > 1 ? inside(group, genres).length - 1 : 0
}
