/**
 * Labelled relevance set for the product search (synthetic queries, written
 * Oct 2026 against the live catalogue). A product is RELEVANT to a query when
 * its predicate holds on the indexed document — labels are computed, not
 * hand-picked ids, so they stay valid as the catalogue grows.
 *
 * kinds:
 *  exact     — the word a shopper would use for the product type
 *  plural    — plural / different number than the catalogue uses
 *  typo      — misspellings (expectCorrection = the word we should land on)
 *  synonym   — Hinglish, synonyms, run-together words
 *  partial   — prefixes, as typed into the dropdown
 *  category  — category / subcategory intent
 *  intent    — price / age phrases
 *  negative  — the store does not sell it; the right answer is zero results
 */
export interface DocLike {
  name: string;
  categoryName: string | null;
  subcategoryName: string | null;
  keywords: string[];
  basePrice: number;
  ageMin: number | null;
  ageMax: number | null;
}

export type Kind = 'exact' | 'plural' | 'typo' | 'synonym' | 'partial' | 'category' | 'intent' | 'negative';

export interface LabelledQuery {
  q: string;
  kind: Kind;
  relevant?: (d: DocLike) => boolean;
  /** For typo queries: a word the applied/suggested correction should contain. */
  expectCorrection?: string;
}

const name = (re: RegExp) => (d: DocLike) => re.test(d.name);
const cat = (re: RegExp) => (d: DocLike) => re.test(d.categoryName ?? '') || re.test(d.subcategoryName ?? '');
const either = (...fs: Array<(d: DocLike) => boolean>) => (d: DocLike) => fs.some((f) => f(d));
const both = (...fs: Array<(d: DocLike) => boolean>) => (d: DocLike) => fs.every((f) => f(d));

const RC = /\b(rc|remote)\b/i;
const CAR = /\bcars?\b/i;
const rcCar = both(name(RC), name(CAR));
const drone = name(/drone/i);
const puzzle = either(name(/puzzle|jigsaw/i), cat(/puzzle/i));
const doll = name(/\bdolls?\b/i);
const barbie = name(/barbie/i);
const plush = either(name(/soft toy|plush|teddy|stuffed/i), cat(/plush|soft toy|teddy/i));
const gun = name(/\bgun|blaster/i);
const diecast = either(name(/die[\s-]?cast/i), cat(/die[\s-]?cast/i));
const boardGame = either(name(/board game|ludo|chess|snake/i), cat(/board game/i));

export const QUERIES: LabelledQuery[] = [
  // exact
  { q: 'car', kind: 'exact', relevant: name(CAR) },
  { q: 'rc car', kind: 'exact', relevant: rcCar },
  { q: 'remote control car', kind: 'exact', relevant: rcCar },
  { q: 'drone', kind: 'exact', relevant: drone },
  { q: 'puzzle', kind: 'exact', relevant: puzzle },
  { q: 'doll', kind: 'exact', relevant: doll },
  { q: 'barbie', kind: 'exact', relevant: barbie },
  { q: 'piano', kind: 'exact', relevant: name(/piano|keyboard/i) },
  { q: 'kitchen set', kind: 'exact', relevant: name(/kitchen/i) },
  { q: 'demon slayer', kind: 'exact', relevant: name(/demon slayer/i) },
  { q: 'naruto', kind: 'exact', relevant: name(/naruto|kakashi/i) },
  { q: 'anime figure', kind: 'exact', relevant: both(name(/anime/i), name(/figure/i)) },
  { q: 'action figure', kind: 'exact', relevant: name(/figure/i) },
  { q: 'train', kind: 'exact', relevant: name(/train/i) },
  { q: 'tractor', kind: 'exact', relevant: name(/tractor/i) },
  { q: 'police car', kind: 'exact', relevant: name(/police/i) },
  { q: 'teether', kind: 'exact', relevant: name(/teether/i) },
  { q: 'walkie talkie', kind: 'exact', relevant: name(/walkie/i) },
  { q: 'scooter', kind: 'exact', relevant: name(/scoot/i) },
  { q: 'slide', kind: 'exact', relevant: name(/\bslide/i) },
  { q: 'board game', kind: 'exact', relevant: boardGame },
  { q: 'building blocks', kind: 'exact', relevant: name(/block/i) },
  { q: 'toy gun', kind: 'exact', relevant: gun },
  { q: 'robot', kind: 'exact', relevant: name(/robot/i) },
  { q: 'helicopter', kind: 'exact', relevant: name(/helicopter/i) },
  { q: 'bus', kind: 'exact', relevant: name(/\bbus\b/i) },
  { q: 'truck', kind: 'exact', relevant: name(/truck/i) },
  { q: 'guitar', kind: 'exact', relevant: name(/guitar/i) },
  { q: 'clay', kind: 'exact', relevant: name(/clay|dough/i) },
  { q: 'keychain', kind: 'exact', relevant: name(/key\s?chain/i) },
  { q: 'teddy bear', kind: 'exact', relevant: name(/teddy/i) },
  { q: 'soft toy', kind: 'exact', relevant: plush },
  { q: 'pokemon', kind: 'exact', relevant: name(/pokemon/i) },
  { q: 'jcb', kind: 'exact', relevant: name(/jcb/i) },
  { q: 'dinosaur', kind: 'exact', relevant: name(/dino/i) },
  { q: 'monster truck', kind: 'exact', relevant: name(/monster/i) },
  { q: 'lamborghini', kind: 'exact', relevant: name(/lamborghini/i) },
  { q: 'bmw', kind: 'exact', relevant: name(/bmw/i) },
  { q: 'chess', kind: 'exact', relevant: name(/chess/i) },
  { q: 'ludo', kind: 'exact', relevant: name(/ludo/i) },
  { q: 'cricket bat', kind: 'exact', relevant: name(/cricket/i) },
  { q: 'football', kind: 'exact', relevant: name(/football/i) },
  { q: 'xylophone', kind: 'exact', relevant: name(/xylophone/i) },
  { q: 'cube', kind: 'exact', relevant: name(/cube/i) },
  { q: 'rattle', kind: 'exact', relevant: name(/rattle/i) },
  { q: 'die cast car', kind: 'exact', relevant: diecast },
  { q: '1:24 die cast', kind: 'exact', relevant: name(/1\s?:\s?24/i) },
  { q: '1:32 scale', kind: 'exact', relevant: name(/1\s?:\s?32/i) },
  { q: 'stunt car', kind: 'exact', relevant: name(/stunt/i) },
  { q: 'magnetic blocks', kind: 'exact', relevant: name(/magnetic/i) },
  { q: 'doctor set', kind: 'exact', relevant: name(/doctor/i) },
  { q: 'gel blaster', kind: 'exact', relevant: name(/gel/i) },
  { q: 'labubu', kind: 'exact', relevant: name(/labubu/i) },
  { q: 'hulk', kind: 'exact', relevant: name(/hulk/i) },
  { q: 'spider web shooter', kind: 'exact', relevant: name(/web shooter/i) },
  { q: 'bobblehead', kind: 'exact', relevant: name(/bobble/i) },

  // plural / number
  { q: 'rc cars', kind: 'plural', relevant: rcCar },
  { q: 'cars', kind: 'plural', relevant: name(CAR) },
  { q: 'board games', kind: 'plural', relevant: boardGame },
  { q: 'puzzles', kind: 'plural', relevant: puzzle },
  { q: 'dolls', kind: 'plural', relevant: doll },
  { q: 'drones', kind: 'plural', relevant: drone },
  { q: 'soft toys', kind: 'plural', relevant: plush },
  { q: 'action figures', kind: 'plural', relevant: name(/figure/i) },
  { q: 'keychains', kind: 'plural', relevant: name(/key\s?chain/i) },

  // typos
  { q: 'puzle', kind: 'typo', relevant: puzzle, expectCorrection: 'puzzle' },
  { q: 'barbi doll', kind: 'typo', relevant: barbie, expectCorrection: 'barbie' },
  { q: 'helicoptor', kind: 'typo', relevant: name(/helicopter/i), expectCorrection: 'helicopter' },
  { q: 'walky talky', kind: 'typo', relevant: name(/walkie/i) },
  { q: 'teddi bear', kind: 'typo', relevant: name(/teddy/i), expectCorrection: 'teddy' },
  { q: 'dinosour', kind: 'typo', relevant: name(/dino/i), expectCorrection: 'dinosaur' },
  { q: 'pokemn', kind: 'typo', relevant: name(/pokemon/i), expectCorrection: 'pokemon' },
  { q: 'keychian', kind: 'typo', relevant: name(/key\s?chain/i), expectCorrection: 'keychain' },
  { q: 'xylofone', kind: 'typo', relevant: name(/xylophone/i), expectCorrection: 'xylophone' },
  { q: 'kitchn set', kind: 'typo', relevant: name(/kitchen/i), expectCorrection: 'kitchen' },
  { q: 'guiter', kind: 'typo', relevant: name(/guitar/i), expectCorrection: 'guitar' },
  { q: 'tractr', kind: 'typo', relevant: name(/tractor/i), expectCorrection: 'tractor' },
  { q: 'lamborgini', kind: 'typo', relevant: name(/lamborghini/i), expectCorrection: 'lamborghini' },
  { q: 'demon slayr', kind: 'typo', relevant: name(/demon slayer/i), expectCorrection: 'slayer' },
  { q: 'helicopetr', kind: 'typo', relevant: name(/helicopter/i), expectCorrection: 'helicopter' },
  { q: 'scooty', kind: 'typo', relevant: name(/scoot/i) },
  { q: 'xylophne', kind: 'typo', relevant: name(/xylophone/i), expectCorrection: 'xylophone' },
  { q: 'robbot', kind: 'typo', relevant: name(/robot/i), expectCorrection: 'robot' },
  { q: 'tedy bear', kind: 'typo', relevant: name(/teddy/i), expectCorrection: 'teddy' },
  { q: 'giutar', kind: 'typo', relevant: name(/guitar/i), expectCorrection: 'guitar' },

  // synonyms / Hinglish / run-together
  { q: 'softtoy', kind: 'synonym', relevant: plush, expectCorrection: 'soft toy' },
  { q: 'diecast car', kind: 'synonym', relevant: diecast },
  { q: 'gaadi', kind: 'synonym', relevant: name(CAR) },
  { q: 'remote wali gaadi', kind: 'synonym', relevant: rcCar },
  { q: 'remote wali car', kind: 'synonym', relevant: rcCar },
  { q: 'gudiya', kind: 'synonym', relevant: doll },
  { q: 'bandook', kind: 'synonym', relevant: gun },
  { q: 'plushie', kind: 'synonym', relevant: plush },
  { q: 'stuffed toy', kind: 'synonym', relevant: plush },
  { q: 'jigsaw', kind: 'synonym', relevant: puzzle },
  { q: 'remote control helicopter', kind: 'synonym', relevant: name(/helicopter/i) },
  { q: 'toy car for kids', kind: 'synonym', relevant: name(CAR) },
  { q: 'khilona gaadi', kind: 'synonym', relevant: name(CAR) },
  { q: 'key chain', kind: 'synonym', relevant: name(/key\s?chain/i) },

  // partial / prefix
  { q: 'dro', kind: 'partial', relevant: drone },
  { q: 'puz', kind: 'partial', relevant: puzzle },
  { q: 'helic', kind: 'partial', relevant: name(/helicopter/i) },
  { q: 'walk', kind: 'partial', relevant: name(/walk/i) },
  { q: 'kitch', kind: 'partial', relevant: name(/kitchen/i) },
  { q: 'demon sla', kind: 'partial', relevant: name(/demon slayer/i) },
  { q: 'rc c', kind: 'partial', relevant: rcCar },

  // category intent
  { q: 'outdoor', kind: 'category', relevant: either(cat(/outdoor/i), name(/outdoor/i)) },
  { q: 'musical toys', kind: 'category', relevant: either(cat(/musical/i), name(/music|piano|guitar|xylophone/i)) },
  { q: 'educational toys', kind: 'category', relevant: either(cat(/educational|learning|stem/i), name(/educational|learning/i)) },
  { q: 'stem', kind: 'category', relevant: either(cat(/stem/i), name(/stem/i)) },
  { q: 'baby toys', kind: 'category', relevant: either(cat(/baby|toddler/i), name(/baby/i)) },
  { q: 'arts and crafts', kind: 'category', relevant: either(cat(/arts|craft|drawing|clay/i), name(/craft|art/i)) },
  { q: 'collectibles', kind: 'category', relevant: either(cat(/collectible|keychain/i), name(/collectible/i)) },
  { q: 'pretend play', kind: 'category', relevant: either(cat(/pretend|role play|kitchen|doctor/i), name(/pretend/i)) },

  // intent
  { q: 'rc car under 1000', kind: 'intent', relevant: (d) => rcCar(d) && d.basePrice <= 1000 },
  { q: 'soft toy under 500', kind: 'intent', relevant: (d) => plush(d) && d.basePrice <= 500 },
  {
    q: 'gift for 5 year old',
    kind: 'intent',
    relevant: (d) => d.ageMin == null || ((d.ageMin ?? 0) <= 71 && (d.ageMax ?? 999) >= 60),
  },
  { q: 'puzzle for 3 year old', kind: 'intent', relevant: (d) => puzzle(d) && (d.ageMin == null || ((d.ageMin ?? 0) <= 47 && (d.ageMax ?? 999) >= 36)) },
  { q: 'remote wali car 1500 se kam', kind: 'intent', relevant: (d) => rcCar(d) && d.basePrice <= 1500 },

  // negative — not sold here
  { q: 'hot wheels', kind: 'negative' },
  { q: 'hotwheels', kind: 'negative' },
  { q: 'lego', kind: 'negative' },
  { q: 'sex toys', kind: 'negative' },
  { q: 'adult toys', kind: 'negative' },
  { q: 'ferrari', kind: 'negative' },
  { q: 'volleyball', kind: 'negative' },
  { q: 'iphone', kind: 'negative' },
  { q: 'nerf', kind: 'negative' },
  { q: 'laptop', kind: 'exact', relevant: name(/laptop|computer|notebook/i) },
];
