/**
 * Parent-facing buying guides and FAQs for the largest category pages,
 * rendered BELOW the product grid on page 1 of the clean category URL only
 * (never on filtered, sorted, paginated or subcategory views, so the text
 * exists at exactly one URL).
 *
 * Rules this copy follows (seo/DECISIONS.md D-9):
 *  - General buying advice, or store facts that are published on the site:
 *    free delivery from ₹300 (₹49 below), ₹10 cash-on-delivery handling fee,
 *    7-day returns on unused items in original packaging
 *    (apps/api/src/modules/cart/shipping-rule.ts, /policies/shipping-policy,
 *    /returns). No delivery-time promise: the policy gives none.
 *  - No claim about a specific product, brand, certification (BIS/ISI) or
 *    count of products. Anything product-specific points the reader to the
 *    product page's own specifications.
 *  - FAQs authored in admin (SEO → FAQs) win: these are used only when a
 *    category has none.
 */

export interface CategoryGuideSection {
  heading: string;
  body: string;
}

export interface CategoryContent {
  guideTitle: string;
  sections: CategoryGuideSection[];
  faqs: Array<{ question: string; answer: string }>;
}

const DELIVERY_FAQ = {
  question: 'Is delivery free?',
  answer:
    'Delivery is free across India on orders of ₹300 or more. Orders below ₹300 carry a ₹49 delivery charge. The checkout shows the exact amount before you pay.',
};
const COD_FAQ = {
  question: 'Can I pay cash on delivery?',
  answer:
    'Yes, cash on delivery is available at checkout for serviceable pin codes. A ₹10 handling fee applies to cash-on-delivery orders; prepaid orders never pay it.',
};
const RETURNS_FAQ = {
  question: 'What if the toy is not right for my child?',
  answer:
    'Most products can be returned within 7 days of delivery if they are unused and in their original packaging. See the returns page for the full policy.',
};

export const CATEGORY_CONTENT: Record<string, CategoryContent> = {
  'remote-control-rc': {
    guideTitle: 'How to choose a remote control toy',
    sections: [
      {
        heading: 'Match the toy to the age',
        body: 'Younger children (around 3 to 5) do best with simple controls: forward, back, left and right, chunky buttons and a sturdy body that survives bumps into furniture. From about 6, children can handle stunt cars, faster cars and toys with more functions. Teenagers and adults often prefer higher-speed models and drones. Always go by the age printed on the product page rather than the look of the toy.',
      },
      {
        heading: 'Batteries and charging',
        body: 'Check the Battery line in each product’s specifications. Rechargeable cars usually charge through a USB cable and save money on cells over time; many remotes still take AA batteries. Plan a charging routine so playtime does not end mid-race.',
      },
      {
        heading: 'Indoor or outdoor play',
        body: 'Small cars and stunt cars suit smooth indoor floors. For gardens, parks and rough ground, look for bigger wheels and a higher body. Keep RC toys away from water, mud and loose sand unless the product says otherwise.',
      },
      {
        heading: 'Gifting tip',
        body: 'A remote wali car is one of the easiest birthday gifts for boys and girls alike. If the battery is not included, add a pack of cells so it can be played with straight out of the box.',
      },
    ],
    faqs: [
      {
        question: 'What is the best age for a remote control car?',
        answer:
          'Simple two-channel cars suit children from around 3 years with an adult nearby. Stunt and faster cars suit ages 6 and up. Each product page shows the recommended age.',
      },
      {
        question: 'Do RC toys come with batteries?',
        answer:
          'It depends on the toy. The Battery line and the in-the-box list on each product page say whether batteries or a charging cable are included.',
      },
      DELIVERY_FAQ,
      COD_FAQ,
      RETURNS_FAQ,
    ],
  },

  diecast: {
    guideTitle: 'A buying guide to diecast cars and vehicles',
    sections: [
      {
        heading: 'What “scale” means',
        body: 'Diecast models are described by scale. 1:64 is pocket-sized, the classic small collector car. 1:32 and 1:24 are larger, with more visible detail such as opening doors. Bigger numbers after the colon mean smaller models. Check the scale on the product page before buying a set to match an existing collection.',
      },
      {
        heading: 'Play car or display model',
        body: 'Pull-back and friction diecast cars are made to be raced across the floor, which makes them good toys for young children. Detailed models with small parts are better kept as display pieces for older children and adult collectors. The age on each product page is the guide.',
      },
      {
        heading: 'Starting a collection',
        body: 'Many children start with a few cars of one type (racing cars, trucks or emergency vehicles) and grow from there. A display case or shelf keeps a collection dust-free and stops small parts from getting lost.',
      },
      {
        heading: 'Gifting and care',
        body: 'Diecast cars make good return gifts and small rewards because they are affordable and easy to wrap. Wipe models with a soft dry cloth, keep them away from damp, and store sets in their box or a case so wheels and mirrors stay intact.',
      },
    ],
    faqs: [
      {
        question: 'Which diecast scale is best for children?',
        answer:
          'Small 1:64 cars are easy for small hands and pockets. Larger 1:32 and 1:24 models show more detail and suit older children and collectors.',
      },
      {
        question: 'Are diecast cars safe for toddlers?',
        answer:
          'Some diecast models have small parts and are not meant for children under 3. Follow the age on the product page and supervise young children.',
      },
      DELIVERY_FAQ,
      COD_FAQ,
      RETURNS_FAQ,
    ],
  },

  'action-figure': {
    guideTitle: 'How to choose an action figure',
    sections: [
      {
        heading: 'For play or for display',
        body: 'Action figures made for play have fewer small accessories and a sturdier build. Collectible figures, including anime figures, are often detailed display pieces with stands and small parts, and suit older children, teenagers and adult fans. The age on the product page tells you which kind a figure is.',
      },
      {
        heading: 'Size and articulation',
        body: 'Check the size in the product specifications: a figure that looks large in photos may be small in the hand. Figures with more joints can be posed in more ways, which matters for children who build stories and battles around them.',
      },
      {
        heading: 'Pretend play value',
        body: 'Figures encourage storytelling and role play. Pairing a figure with a vehicle or playset from the same theme often gets more play out of both.',
      },
      {
        heading: 'Checking what is included',
        body: 'Some figures come with stands, swappable hands, weapons or effect parts; others are a single figure. The in-the-box list and photos on each product page show what you get, which helps when the figure is a gift for a fan who already knows the character well.',
      },
    ],
    faqs: [
      {
        question: 'Are anime figures suitable for young children?',
        answer:
          'Many anime figures are collectibles with small parts, meant for older children and adults. Check the recommended age on each product page.',
      },
      {
        question: 'How big are the figures?',
        answer: 'Sizes vary by product. The specifications on each product page list the size where it is known.',
      },
      DELIVERY_FAQ,
      COD_FAQ,
      RETURNS_FAQ,
    ],
  },

  'plush-soft-toys': {
    guideTitle: 'Choosing a soft toy',
    sections: [
      {
        heading: 'For babies and toddlers',
        body: 'For the youngest children, choose soft toys without small detachable parts such as buttons or loose ribbons, and with stitching that holds firm when you tug it. Follow the age shown on each product page, and keep very large soft toys out of a baby’s cot.',
      },
      {
        heading: 'Size and texture',
        body: 'Small soft toys travel well and fit in a school bag; large teddy bears make a statement gift. Check the size in the specifications, since photos can make a toy look bigger or smaller than it is.',
      },
      {
        heading: 'Gifts and occasions',
        body: 'Soft toys are popular gifts for birthdays, baby showers and festivals. Devotional soft toys, such as Bal Gopal and other deity soft toys, are also given at festivals and kept in children’s rooms.',
      },
      {
        heading: 'Keeping them clean',
        body: 'Follow the care instructions on the product page. Surface cleaning with a damp cloth suits most soft toys; dry them fully before play.',
      },
      {
        heading: 'Choosing by personality',
        body: 'Some children want a cuddly companion for bedtime, others a character from a favourite cartoon. A small soft toy is also a gentle way to welcome a new sibling or comfort a child on a long journey.',
      },
    ],
    faqs: [
      {
        question: 'Are soft toys safe for newborns?',
        answer:
          'Only choose soft toys whose product page gives an age that covers newborns, without small detachable parts, and never leave a soft toy in a sleeping baby’s cot.',
      },
      {
        question: 'Can soft toys be washed?',
        answer: 'It depends on the toy. Each product page lists care instructions where they are known.',
      },
      DELIVERY_FAQ,
      COD_FAQ,
      RETURNS_FAQ,
    ],
  },

  'musical-toy': {
    guideTitle: 'How to choose a musical toy',
    sections: [
      {
        heading: 'By age',
        body: 'Babies respond to rattles, soft sounds and lights. Toddlers enjoy pressing buttons that play songs and animal sounds. Older children can move on to toy pianos, drums, guitars and microphones that let them make their own music. Go by the age shown on each product page.',
      },
      {
        heading: 'Volume and batteries',
        body: 'Electronic musical toys need batteries; the specifications say which type. Some toys have a volume switch, which parents appreciate on long days at home.',
      },
      {
        heading: 'What children learn',
        body: 'Musical play builds a sense of rhythm, listening skills and cause and effect: press a key, hear a note. Singing along to a toy is also an easy way to build vocabulary.',
      },
      {
        heading: 'Choosing a first instrument',
        body: 'A toy keyboard, drum or guitar is a good way to find out whether a child enjoys making music before buying a real instrument. Look for keys and strings sized for small hands, and for toys that play a range of notes rather than only recorded songs, so the child creates sounds instead of just pressing play.',
      },
    ],
    faqs: [
      {
        question: 'What is a good first musical toy for a baby?',
        answer:
          'A simple rattle or a soft toy with gentle sounds is a common first choice. Check that the product page’s age covers your baby.',
      },
      {
        question: 'Do musical toys need batteries?',
        answer:
          'Electronic musical toys usually do. The specifications on each product page list the battery type where it is known.',
      },
      DELIVERY_FAQ,
      COD_FAQ,
      RETURNS_FAQ,
    ],
  },

  'educational-learning': {
    guideTitle: 'Choosing educational toys',
    sections: [
      {
        heading: 'Pick the skill, then the toy',
        body: 'Decide what you want the toy to help with: early numbers and letters, fine motor skills, problem solving, or curiosity about science. Puzzles, flash cards and sorting toys suit early learning; building kits and science sets suit older children.',
      },
      {
        heading: 'Right challenge for the age',
        body: 'A toy that is too easy gets dropped, and one that is too hard frustrates. Use the age on the product page as the starting point, and step up a level as your child masters it.',
      },
      {
        heading: 'Play together',
        body: 'Educational toys work best when an adult joins in for the first few sessions: reading instructions together, asking questions and celebrating small wins.',
      },
      {
        heading: 'Screen-free learning',
        body: 'Hands-on toys give children a break from screens while still keeping their minds busy. Puzzles, counting toys, alphabet sets and simple science kits can be played alone or with family, and they build patience and concentration a little at a time. Rotating a few toys every couple of weeks keeps them interesting.',
      },
    ],
    faqs: [
      {
        question: 'Which educational toys suit a 3-year-old?',
        answer:
          'Simple puzzles, shape sorters, stacking toys and picture cards are common choices. Each product page shows the recommended age.',
      },
      {
        question: 'Are educational toys only for school-age children?',
        answer:
          'No. Toys that build early skills, such as stacking, sorting and matching, are made for babies and toddlers too. Look at the age on each product page.',
      },
      DELIVERY_FAQ,
      COD_FAQ,
      RETURNS_FAQ,
    ],
  },

  'role-pretend-play': {
    guideTitle: 'A guide to pretend play sets',
    sections: [
      {
        heading: 'Why pretend play matters',
        body: 'Kitchen sets, doctor sets and tool kits let children copy the grown-ups around them. This kind of play builds language, social skills and imagination, and it often keeps siblings playing together.',
      },
      {
        heading: 'Choosing a set',
        body: 'Check the in-the-box list on the product page to see how many pieces a set has, and the age to see whether the pieces are suitable for younger children. Larger sets suit shared play; smaller sets travel well.',
      },
      {
        heading: 'Getting more from a set',
        body: 'Mixing sets, such as a kitchen set with a play food set, makes the story bigger and gives more children a role. A small storage box keeps all the pieces together after play.',
      },
      {
        heading: 'Pretend play by age',
        body: 'Two- and three-year-olds copy simple everyday actions such as stirring a pot or listening with a toy stethoscope. Four- to six-year-olds build longer stories with roles for friends, and older children often add their own rules and props. Choosing a set that leaves room for imagination keeps it in play for years.',
      },
    ],
    faqs: [
      {
        question: 'From what age can children play with a kitchen set?',
        answer:
          'Many children start pretend cooking at around 2 to 3 years. Small pieces may not suit younger children, so check the age on each product page.',
      },
      {
        question: 'How many pieces are in a set?',
        answer: 'It varies. The in-the-box list on each product page shows what is included where it is known.',
      },
      DELIVERY_FAQ,
      COD_FAQ,
      RETURNS_FAQ,
    ],
  },

  'baby-toddler': {
    guideTitle: 'Choosing toys for babies and toddlers',
    sections: [
      {
        heading: 'Safety first',
        body: 'For children under 3, avoid toys with small parts that could be swallowed. Check that the age on the product page covers your child, that batteries are behind a screwed cover, and that there are no sharp edges. Supervise play with any new toy.',
      },
      {
        heading: 'By stage',
        body: 'Newborns respond to contrast, gentle sounds and soft textures. From a few months, babies enjoy rattles and teethers they can grip. Crawlers like push-and-go toys, and new walkers like push-along and ride-on toys. Toddlers move on to stacking, sorting and simple pretend play.',
      },
      {
        heading: 'Easy to clean',
        body: 'Babies put toys in their mouths, so choose toys that are easy to wipe clean and follow the care instructions on the product page.',
      },
      {
        heading: 'Gifts for new parents',
        body: 'For a baby shower or a first birthday, practical toys that grow with the child tend to be used the longest, for example a set of stacking cups, a push-along toy or a soft book. If you are unsure of the age, choose something with a wide age range on the product page.',
      },
    ],
    faqs: [
      {
        question: 'What toys are good for a 1-year-old?',
        answer:
          'Push-along toys, stacking cups, simple musical toys and chunky blocks are common choices. Check that the age on each product page covers your child.',
      },
      {
        question: 'How do I know a toy is safe for my baby?',
        answer:
          'Use the age on the product page, avoid small detachable parts for children under 3, and supervise play. Product pages list materials and safety notes where they are known.',
      },
      DELIVERY_FAQ,
      COD_FAQ,
      RETURNS_FAQ,
    ],
  },
};

export function categoryContentFor(slug: string): CategoryContent | null {
  return CATEGORY_CONTENT[slug.toLowerCase()] ?? null;
}

/** Word count of a guide's body text (tests keep each within 150–300). */
export function guideWordCount(content: CategoryContent): number {
  return content.sections
    .map((s) => s.body)
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;
}
