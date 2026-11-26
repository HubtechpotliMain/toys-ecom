/**
 * Reviewed Hindi-script vocabulary for an Indian toy store.
 *
 * The catalogue is in English, so a query typed on a Hindi keyboard (or
 * spoken to voice typing) is rewritten into Latin letters before anything
 * else reads it. Three reviewed lists, kept apart because they mean different
 * things:
 *
 * 1. HINDI_PRODUCT_TERMS: a thing the shop sells, mapped to the word the
 *    CATALOGUE uses for it (गाड़ी -> car). Every target is checked against
 *    the catalogue by a test (`search-hindi.spec.ts`): an entry may never
 *    point at a word that finds nothing.
 * 2. HINDI_FUNCTION_TERMS: words that are not products (fillers, relations,
 *    occasions, budget and age words, things the shop does not stock), mapped
 *    to the Latin spelling the rest of the pipeline already reads
 *    (के लिए -> ke liye, साल -> saal).
 * 3. HINDI_PHRASES: two or three words that only mean something together
 *    (हवाई जहाज -> plane).
 *
 * A word in none of them is transliterated by rule (`devanagari.ts`). A
 * transliterated word is a guess at a spelling, so it is never auto-corrected
 * into a catalogue word (see `query-plan.ts`): घड़ी (a watch) must not
 * silently become "gadi" (a car).
 *
 * Keys are written naturally; lookups ignore nukta, chandrabindu and
 * half-nasal differences (गाड़ी = गाडी, बन्दर = बंदर).
 */
import { hasDevanagari, hindiKey, transliterateDevanagari } from './devanagari';

export const HINDI_PRODUCT_TERMS: Record<string, string> = {
  // vehicles
  'गाड़ी': 'car', 'गाड़ियां': 'car', 'गाड़ियों': 'car', 'कार': 'car', 'कारें': 'car', 'कारों': 'car',
  'रेल': 'train', 'रेलगाड़ी': 'train', 'ट्रेन': 'train', 'ट्रैक': 'track',
  'बस': 'bus', 'ट्रक': 'truck', 'ट्रैक्टर': 'tractor', 'जेसीबी': 'jcb', 'जीप': 'jeep', 'टैंक': 'tank',
  'बाइक': 'bike', 'मोटरसाइकिल': 'motorcycle', 'साइकिल': 'cycle', 'स्कूटर': 'scooter', 'स्कूटी': 'scooty',
  'हेलीकॉप्टर': 'helicopter', 'हेलिकॉप्टर': 'helicopter', 'हेलीकाप्टर': 'helicopter', 'हेलिकाप्टर': 'helicopter',
  'जहाज': 'plane', 'हवाईजहाज': 'plane', 'प्लेन': 'plane', 'ड्रोन': 'drone', 'नाव': 'boat',
  'पुलिस': 'police', 'एम्बुलेंस': 'ambulance', 'मॉडल': 'model', 'राइड': 'ride',
  // remote control and power
  'रिमोट': 'remote', 'कंट्रोल': 'control', 'रिमोटकंट्रोल': 'remote control', 'आरसी': 'rc',
  'रेसिंग': 'racing', 'स्टंट': 'stunt', 'बैटरी': 'battery', 'इलेक्ट्रिक': 'electric', 'उड़ने': 'flying',
  // dolls, soft toys, figures
  'गुड़िया': 'doll', 'गुड़ियां': 'doll', 'गुड़ियों': 'doll', 'गुड्डा': 'doll', 'गुड्डी': 'doll', 'डॉल': 'doll', 'बार्बी': 'barbie',
  'भालू': 'teddy', 'टेडी': 'teddy', 'बियर': 'bear', 'टेडीबियर': 'teddy bear', 'सॉफ्ट': 'soft', 'प्लश': 'plush',
  'रोबोट': 'robot', 'फिगर': 'figure', 'एक्शन': 'action', 'एनीमे': 'anime', 'एनिमे': 'anime', 'कार्टून': 'cartoon',
  'नारुतो': 'naruto', 'पोकेमॉन': 'pokemon', 'यूनिकॉर्न': 'unicorn', 'राजकुमारी': 'princess',
  // animals
  'जानवर': 'animal', 'एनिमल': 'animal',
  'हाथी': 'elephant', 'घोड़ा': 'horse', 'बंदर': 'monkey', 'कुत्ता': 'dog', 'बिल्ली': 'cat',
  'खरगोश': 'rabbit', 'बतख': 'duck', 'बत्तख': 'duck', 'पांडा': 'panda', 'डायनासोर': 'dinosaur', 'ड्रैगन': 'dragon',
  // guns and outdoor
  'बंदूक': 'gun', 'गन': 'gun', 'पिस्तौल': 'gun', 'ब्लास्टर': 'blaster',
  'गेंद': 'ball', 'बॉल': 'ball', 'बैट': 'bat', 'बल्ला': 'bat', 'क्रिकेट': 'cricket',
  'फुटबॉल': 'football', 'फुटबाल': 'football',
  'स्लाइड': 'slide', 'झूला': 'swing', 'बबल': 'bubble', 'बुलबुला': 'bubble', 'पानी': 'water', 'वॉटर': 'water', 'घर': 'house', 'हाउस': 'house',
  // games and learning
  'गेम': 'game', 'गेम्स': 'game', 'खेल': 'game', 'बोर्ड': 'board',
  'पज़ल': 'puzzle', 'पहेली': 'puzzle', 'ब्लॉक': 'blocks', 'ब्लॉक्स': 'blocks', 'ब्लाक': 'blocks',
  'लूडो': 'ludo', 'शतरंज': 'chess', 'कैरम': 'carrom', 'कार्ड': 'cards', 'ताश': 'cards',
  'किताब': 'book', 'ड्राइंग': 'drawing', 'रंग': 'colour', 'क्ले': 'clay', 'मिट्टी': 'clay',
  'लकड़ी': 'wooden', 'मैग्नेटिक': 'magnetic', 'चुंबक': 'magnetic', 'कैमरा': 'camera',
  'फोन': 'phone', 'मोबाइल': 'phone',
  // pretend play and music
  'किचन': 'kitchen', 'रसोई': 'kitchen', 'सेट': 'set', 'डॉक्टर': 'doctor', 'मेकअप': 'makeup',
  'पियानो': 'piano', 'गिटार': 'guitar', 'ढोल': 'drum', 'ड्रम': 'drum',
  'म्यूजिकल': 'musical', 'म्यूजिक': 'music', 'संगीत': 'music', 'लाइट': 'light',
  'कीचेन': 'keychain',
  // baby
  'बेबी': 'baby', 'झुनझुना': 'rattle',
};

export const HINDI_FUNCTION_TERMS: Record<string, string> = {
  // "toy" and fillers
  'खिलौना': 'khilona', 'खिलौने': 'khilone', 'खिलौनों': 'khilone', 'खिलौनें': 'khilone',
  'खिलोना': 'khilona', 'खिलोने': 'khilone', 'टॉय': 'toy', 'टॉयज': 'toys',
  'के': 'ke', 'की': 'ki', 'का': 'ka', 'को': 'ko', 'लिए': 'liye', 'लिये': 'liye', 'और': 'aur',
  'वाली': 'wali', 'वाला': 'wala', 'वाले': 'wale',
  // children and who it is for
  'बच्चे': 'bacche', 'बच्चा': 'bacche', 'बच्चों': 'bachon', 'बच्ची': 'bacche',
  'लड़का': 'ladka', 'लड़के': 'ladke', 'लड़कों': 'ladko', 'लड़की': 'ladki', 'लड़कियों': 'ladkiyon', 'लड़कियां': 'ladkiyon',
  'बेटा': 'beta', 'बेटे': 'beta', 'बेटी': 'beti', 'भाई': 'bhai', 'बहन': 'behen',
  'भतीजा': 'bhatija', 'भतीजे': 'bhatije', 'भतीजी': 'bhatiji', 'भांजा': 'bhanja', 'भांजे': 'bhanje', 'भांजी': 'bhanji',
  // age
  'साल': 'saal', 'वर्ष': 'saal', 'महीने': 'mahine', 'महीना': 'mahine', 'डेढ़': 'dedh',
  // budget
  'रुपये': 'rs', 'रुपए': 'rs', 'रुपया': 'rs', 'रुपयों': 'rs', 'रू': 'rs', 'रु': 'rs',
  'से': 'se', 'कम': 'kam', 'अंदर': 'andar', 'तक': 'tak',
  'नीचे': 'neeche', 'ज्यादा': 'zyada', 'ऊपर': 'upar', 'सस्ता': 'sasta', 'सस्ते': 'sasta', 'सस्ती': 'sasta',
  // size
  'छोटा': 'chhota', 'छोटी': 'chhota', 'बड़ा': 'bada', 'बड़ी': 'bada',
  // gifts and occasions
  'गिफ्ट': 'gift', 'तोहफा': 'gift', 'उपहार': 'gift', 'रिटर्न': 'return',
  'जन्मदिन': 'birthday', 'बर्थडे': 'birthday', 'होली': 'holi', 'पिचकारी': 'pichkari',
  'दिवाली': 'diwali', 'दीवाली': 'diwali', 'दीपावली': 'diwali', 'राखी': 'rakhi', 'रक्षाबंधन': 'rakhi', 'क्रिसमस': 'christmas',
  // Things parents ask for that the shop does not stock, by their real name
  // (so nothing "corrects" them into something else).
  'घड़ी': 'watch', 'पतंग': 'kite', 'गुब्बारा': 'balloon', 'गुब्बारे': 'balloon',
  // Adult-intent words, spelt the way the block list (`isBlockedQuery`) reads them:
  // this is a children's store in every script.
  'सेक्स': 'sex', 'सैक्स': 'sex', 'सेक्सी': 'sexy', 'सैक्सी': 'sexy', 'पोर्न': 'porn', 'एडल्ट': 'adult', 'अडल्ट': 'adult', 'कंडोम': 'condom',
};

/** Words that only mean something together. Checked before single words; longest first. */
export const HINDI_PHRASES: Record<string, string> = {
  'हवाई जहाज': 'plane',
  'पानी का जहाज': 'boat',
  'पानी वाला जहाज': 'boat',
  'बोर्ड गेम': 'board game',
  'रिमोट कंट्रोल': 'remote control',
};

function keyed(source: Record<string, string>): Map<string, string> {
  return new Map(Object.entries(source).map(([word, latin]) => [word.split(' ').map(hindiKey).join(' '), latin]));
}
const PRODUCT = keyed(HINDI_PRODUCT_TERMS);
const FUNCTION = keyed(HINDI_FUNCTION_TERMS);
const PHRASES = keyed(HINDI_PHRASES);
const MAX_PHRASE_WORDS = 3;

export type HindiWordKind = 'product' | 'function' | 'phrase' | 'completed' | 'transliterated';

export interface LatinRewrite {
  /** The query in Latin letters; equal to the input when it had no Hindi script. */
  text: string;
  /** Each Hindi-script word (or phrase) and what it was read as, in order. */
  words: Array<{ from: string; as: string; kind: HindiWordKind }>;
}

export interface RewriteOptions {
  /**
   * The last word may still be being typed (the dropdown): if it is the
   * beginning of exactly one catalogue word's worth of dictionary entries
   * (गाड़ -> गाड़ी), read it as that word.
   */
  completeLastWord?: boolean;
}

/** The single catalogue word every dictionary entry starting with `prefix` maps to, if there is exactly one. */
function completePrefix(prefix: string): string | undefined {
  if ([...prefix].length < 2) return undefined;
  const targets = new Set<string>();
  for (const [key, latin] of PRODUCT) if (key.startsWith(prefix)) targets.add(latin);
  return targets.size === 1 ? [...targets][0] : undefined;
}

/**
 * Rewrite the Hindi-script words of a normalised query into Latin letters.
 * Latin words pass through untouched, so "remote वाली गाड़ी" becomes
 * "remote wali car".
 */
export function rewriteHindiScript(query: string, options: RewriteOptions = {}): LatinRewrite {
  if (!hasDevanagari(query)) return { text: query, words: [] };
  const tokens = query.split(' ').filter(Boolean);
  const keys = tokens.map((t) => (hasDevanagari(t) ? hindiKey(t) : null));
  const words: LatinRewrite['words'] = [];
  const out: string[] = [];

  for (let i = 0; i < tokens.length; ) {
    const token = tokens[i]!;
    const key = keys[i];
    if (key == null) {
      out.push(token);
      i++;
      continue;
    }
    let matched = false;
    for (let n = Math.min(MAX_PHRASE_WORDS, tokens.length - i); n >= 2 && !matched; n--) {
      const span = keys.slice(i, i + n);
      if (span.some((k) => k == null)) continue;
      const phrase = PHRASES.get(span.join(' '));
      if (phrase === undefined) continue;
      words.push({ from: tokens.slice(i, i + n).join(' '), as: phrase, kind: 'phrase' });
      out.push(phrase);
      i += n;
      matched = true;
    }
    if (matched) continue;

    const product = PRODUCT.get(key);
    const fn = product === undefined ? FUNCTION.get(key) : undefined;
    const completed =
      product === undefined && fn === undefined && options.completeLastWord && i === tokens.length - 1 ? completePrefix(key) : undefined;
    const as = product ?? fn ?? completed ?? transliterateDevanagari(token);
    const kind: HindiWordKind =
      product !== undefined ? 'product' : fn !== undefined ? 'function' : completed !== undefined ? 'completed' : 'transliterated';
    words.push({ from: token, as, kind });
    if (as) out.push(as);
    i++;
  }
  return { text: out.join(' '), words };
}
