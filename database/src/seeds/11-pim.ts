import {
  attributeGroups,
  attributeSetAttributes,
  attributeSetBrands,
  attributeSets,
  attributes,
  attributeValues,
  brands,
  catalogRules,
  productTemplates,
  productTypes,
} from '../schema';
import { eq } from 'drizzle-orm';
import type { SeedContext } from './types';

/**
 * PIM Phase 0 seed — idempotent.
 * 13 toy product types, attribute groups, shared attributes, per-type attribute sets,
 * brand-aware set examples, and one-click product templates.
 */

const GROUPS: Array<{ code: string; name: string; sort: number }> = [
  { code: 'general', name: 'General', sort: 0 },
  { code: 'dimensions', name: 'Dimensions & Weight', sort: 10 },
  { code: 'battery', name: 'Battery & Power', sort: 20 },
  { code: 'learning', name: 'Learning & Development', sort: 30 },
  { code: 'safety', name: 'Safety & Care', sort: 40 },
  { code: 'shipping', name: 'Shipping', sort: 50 },
  { code: 'compliance', name: 'Compliance', sort: 60 },
  { code: 'theme', name: 'Theme & Character', sort: 70 },
  { code: 'rc', name: 'Remote Control', sort: 80 },
];

// code -> dataType -> select options (if select/multiselect)
type AttrSeed = { name: string; type: string; options?: string[] };

/** Keys of SHARED_ATTRS are the canonical attribute.code — never slugify display names. */
const SHARED_ATTRS: Record<string, AttrSeed> = {
  material: { name: 'Material', type: 'select', options: ['Plastic', 'Wood', 'Fabric', 'Metal', 'Plush', 'Rubber', 'Cardboard', 'Mixed'] },
  color: { name: 'Color', type: 'select', options: ['Red', 'Blue', 'Green', 'Yellow', 'Pink', 'Multicolor', 'Black', 'White', 'Orange', 'Purple'] },
  age_group: { name: 'Age Group', type: 'select', options: ['0-2', '3-5', '6-8', '9-12', '13+'] },
  skill_development: { name: 'Skill Development', type: 'multiselect', options: ['Motor Skills', 'Problem Solving', 'Creativity', 'Hand-Eye Coordination', 'Social Skills', 'Logical Thinking', 'Imagination', 'STEM'] },
  educational_objective: { name: 'Educational Objective', type: 'text' },
  learning_outcome: { name: 'Learning Outcome', type: 'text' },
  toy_theme: { name: 'Toy Theme', type: 'select', options: ['Animals', 'Vehicles', 'Dinosaurs', 'Space', 'Superheroes', 'Princess', 'Construction', 'Nature', 'Fantasy', 'Sports'] },
  indoor: { name: 'Indoor', type: 'boolean' },
  outdoor: { name: 'Outdoor', type: 'boolean' },
  stem: { name: 'STEM', type: 'boolean' },
  montessori: { name: 'Montessori', type: 'boolean' },
  licensed_character: { name: 'Licensed Character', type: 'text' },
  assembly_required: { name: 'Assembly Required', type: 'boolean' },
  difficulty_level: { name: 'Difficulty Level', type: 'select', options: ['Beginner', 'Intermediate', 'Advanced', 'Expert'] },
  number_of_pieces: { name: 'Number of Pieces', type: 'number' },
  battery_required: { name: 'Battery Required', type: 'boolean' },
  battery_type: { name: 'Battery Type', type: 'select', options: ['AA', 'AAA', 'C', 'D', '9V', 'Rechargeable Li-ion', 'Built-in'] },
  rechargeable: { name: 'Rechargeable', type: 'boolean' },
  washable: { name: 'Washable', type: 'boolean' },
  waterproof: { name: 'Waterproof', type: 'boolean' },
  fragile: { name: 'Fragile', type: 'boolean' },
  max_load: { name: 'Maximum Load (kg)', type: 'number' },
  motor_power: { name: 'Motor Power', type: 'text' },
  remote_included: { name: 'Remote Included', type: 'boolean' },
  control_range: { name: 'Control Range (m)', type: 'number' },
  running_time: { name: 'Running Time (min)', type: 'number' },
  charging_time: { name: 'Charging Time (min)', type: 'number' },
  fabric_type: { name: 'Fabric Type', type: 'select', options: ['Cotton', 'Polyester', 'Plush', 'Velvet', 'Fleece', 'Organic Cotton'] },
  language: { name: 'Language', type: 'select', options: ['English', 'Hindi', 'Tamil', 'Bilingual'] },
  scale: { name: 'Scale', type: 'select', options: ['1:64', '1:43', '1:32', '1:24', '1:18', '1:12'] },
  series: { name: 'Series', type: 'text' },
  edition: { name: 'Edition', type: 'select', options: ['Standard', 'Special', 'Limited', 'Collector'] },
  compatibility: { name: 'Compatibility', type: 'text' },
  pages: { name: 'Pages', type: 'number' },
  author: { name: 'Author', type: 'text' },
  publisher: { name: 'Publisher', type: 'text' },
  game_duration: { name: 'Game Duration (min)', type: 'number' },
  players: { name: 'Players', type: 'select', options: ['1', '2', '2-4', '2-6', '4+'] },
  instrument_type: { name: 'Instrument Type', type: 'select', options: ['Keyboard', 'Drums', 'Guitar', 'Xylophone', 'Wind', 'Multi'] },
};

const PRODUCT_TYPES: Array<{ code: string; name: string; icon: string }> = [
  { code: 'toy-cars', name: 'Toy Cars', icon: 'car' },
  { code: 'action-figures', name: 'Action Figures', icon: 'user' },
  { code: 'soft-toys', name: 'Soft Toys', icon: 'teddy' },
  { code: 'educational-toys', name: 'Educational Toys', icon: 'book' },
  { code: 'ride-on-toys', name: 'Ride On Toys', icon: 'bike' },
  { code: 'stem-toys', name: 'STEM Toys', icon: 'flask' },
  { code: 'board-games', name: 'Board Games', icon: 'dice' },
  { code: 'puzzles', name: 'Puzzles', icon: 'puzzle' },
  { code: 'books', name: 'Books', icon: 'book-open' },
  { code: 'rc-toys', name: 'RC Toys', icon: 'remote' },
  { code: 'musical-toys', name: 'Musical Toys', icon: 'music' },
  { code: 'outdoor-toys', name: 'Outdoor Toys', icon: 'sun' },
  { code: 'collectibles', name: 'Collectibles', icon: 'star' },
];

// Per-type attribute composition: [attrCode, required, group, variantAxis?]
type SetLine = { attr: string; required?: boolean; group: string; axis?: boolean };

const TYPE_SETS: Record<string, SetLine[]> = {
  'toy-cars': [
    { attr: 'material', required: true, group: 'general' },
    { attr: 'color', group: 'general', axis: true },
    { attr: 'scale', group: 'general' },
    { attr: 'age_group', required: true, group: 'general' },
    { attr: 'battery_required', group: 'battery' },
    { attr: 'remote_included', group: 'rc' },
    { attr: 'washable', group: 'safety' },
  ],
  'action-figures': [
    { attr: 'material', required: true, group: 'general' },
    { attr: 'licensed_character', group: 'theme' },
    { attr: 'toy_theme', group: 'theme' },
    { attr: 'age_group', required: true, group: 'general' },
    { attr: 'number_of_pieces', group: 'general' },
    { attr: 'assembly_required', group: 'general' },
    { attr: 'edition', group: 'general' },
  ],
  'soft-toys': [
    { attr: 'fabric_type', required: true, group: 'general' },
    { attr: 'color', group: 'general', axis: true },
    { attr: 'age_group', required: true, group: 'general' },
    { attr: 'washable', group: 'safety' },
    { attr: 'toy_theme', group: 'theme' },
  ],
  'educational-toys': [
    { attr: 'stem', group: 'learning' },
    { attr: 'montessori', group: 'learning' },
    { attr: 'skill_development', required: true, group: 'learning' },
    { attr: 'educational_objective', group: 'learning' },
    { attr: 'learning_outcome', group: 'learning' },
    { attr: 'age_group', required: true, group: 'general' },
    { attr: 'language', group: 'learning' },
  ],
  'ride-on-toys': [
    { attr: 'max_load', required: true, group: 'dimensions' },
    { attr: 'battery_required', group: 'battery' },
    { attr: 'rechargeable', group: 'battery' },
    { attr: 'running_time', group: 'battery' },
    { attr: 'charging_time', group: 'battery' },
    { attr: 'age_group', required: true, group: 'general' },
    { attr: 'assembly_required', group: 'general' },
    { attr: 'outdoor', group: 'general' },
  ],
  'stem-toys': [
    { attr: 'stem', required: true, group: 'learning' },
    { attr: 'skill_development', required: true, group: 'learning' },
    { attr: 'educational_objective', group: 'learning' },
    { attr: 'difficulty_level', group: 'learning' },
    { attr: 'number_of_pieces', group: 'general' },
    { attr: 'age_group', required: true, group: 'general' },
  ],
  'board-games': [
    { attr: 'players', required: true, group: 'general' },
    { attr: 'game_duration', group: 'general' },
    { attr: 'difficulty_level', group: 'general' },
    { attr: 'age_group', required: true, group: 'general' },
    { attr: 'skill_development', group: 'learning' },
    { attr: 'toy_theme', group: 'theme' },
  ],
  puzzles: [
    { attr: 'number_of_pieces', required: true, group: 'general' },
    { attr: 'difficulty_level', group: 'general' },
    { attr: 'material', group: 'general' },
    { attr: 'age_group', required: true, group: 'general' },
    { attr: 'toy_theme', group: 'theme' },
  ],
  books: [
    { attr: 'author', required: true, group: 'general' },
    { attr: 'publisher', group: 'general' },
    { attr: 'pages', group: 'general' },
    { attr: 'language', required: true, group: 'general' },
    { attr: 'age_group', required: true, group: 'general' },
  ],
  'rc-toys': [
    { attr: 'remote_included', required: true, group: 'rc' },
    { attr: 'control_range', group: 'rc' },
    { attr: 'battery_required', required: true, group: 'battery' },
    { attr: 'battery_type', group: 'battery' },
    { attr: 'rechargeable', group: 'battery' },
    { attr: 'running_time', group: 'battery' },
    { attr: 'charging_time', group: 'battery' },
    { attr: 'motor_power', group: 'rc' },
    { attr: 'scale', group: 'general' },
    { attr: 'age_group', required: true, group: 'general' },
  ],
  'musical-toys': [
    { attr: 'instrument_type', required: true, group: 'general' },
    { attr: 'battery_required', group: 'battery' },
    { attr: 'material', group: 'general' },
    { attr: 'age_group', required: true, group: 'general' },
    { attr: 'skill_development', group: 'learning' },
  ],
  'outdoor-toys': [
    { attr: 'outdoor', required: true, group: 'general' },
    { attr: 'material', group: 'general' },
    { attr: 'max_load', group: 'dimensions' },
    { attr: 'assembly_required', group: 'general' },
    { attr: 'age_group', required: true, group: 'general' },
    { attr: 'waterproof', group: 'safety' },
  ],
  collectibles: [
    { attr: 'edition', required: true, group: 'general' },
    { attr: 'series', group: 'general' },
    { attr: 'licensed_character', group: 'theme' },
    { attr: 'material', group: 'general' },
    { attr: 'scale', group: 'general' },
    { attr: 'age_group', required: true, group: 'general' },
  ],
};

// Brand-aware extra attributes (applied in addition to the type set)
const BRAND_SETS: Array<{ brandMatch: RegExp; code: string; name: string; attrs: SetLine[] }> = [
  {
    brandMatch: /lego|brick/i,
    code: 'brand-building-blocks',
    name: 'Building Blocks (Brand)',
    attrs: [
      { attr: 'number_of_pieces', required: true, group: 'general' },
      { attr: 'compatibility', group: 'general' },
      { attr: 'toy_theme', group: 'theme' },
      { attr: 'difficulty_level', group: 'general' },
    ],
  },
  {
    brandMatch: /hot wheels|diecast|speed/i,
    code: 'brand-diecast-cars',
    name: 'Diecast Cars (Brand)',
    attrs: [
      { attr: 'scale', required: true, group: 'general' },
      { attr: 'series', group: 'general' },
      { attr: 'edition', group: 'general' },
      { attr: 'material', group: 'general' },
    ],
  },
];

async function upsertAttribute(db: SeedContext['db'], code: string, seed: AttrSeed): Promise<string> {
  const byCode = await db.select().from(attributes).where(eq(attributes.code, code)).limit(1);
  let id = byCode[0]?.id as string | undefined;
  if (!id) {
    const byName = await db.select().from(attributes).where(eq(attributes.name, seed.name)).limit(1);
    if (byName[0]) {
      id = byName[0].id;
      await db.update(attributes).set({ code, type: seed.type, name: seed.name }).where(eq(attributes.id, id));
    } else {
      const [row] = await db.insert(attributes).values({ code, name: seed.name, type: seed.type }).returning();
      id = row!.id;
    }
  } else {
    await db.update(attributes).set({ name: seed.name, type: seed.type }).where(eq(attributes.id, id));
  }
  if (seed.options?.length) {
    for (let i = 0; i < seed.options.length; i++) {
      await db
        .insert(attributeValues)
        .values({ attributeId: id, value: seed.options[i]!, sortOrder: i })
        .onConflictDoNothing();
    }
  }
  return id;
}

export async function seedPim({ db }: SeedContext) {
  // 1. Attribute groups
  const groupIdByCode = new Map<string, string>();
  for (const g of GROUPS) {
    const existing = await db.select().from(attributeGroups).where(eq(attributeGroups.code, g.code)).limit(1);
    let id = existing[0]?.id as string | undefined;
    if (!id) {
      const [row] = await db.insert(attributeGroups).values({ code: g.code, name: g.name, sortOrder: g.sort }).returning();
      id = row!.id;
    }
    groupIdByCode.set(g.code, id);
  }

  // 2. Shared attributes
  const attrIdByCode = new Map<string, string>();
  for (const [code, seed] of Object.entries(SHARED_ATTRS)) {
    attrIdByCode.set(code, await upsertAttribute(db, code, seed));
  }

  // 3. Product types
  const typeIdByCode = new Map<string, string>();
  for (let i = 0; i < PRODUCT_TYPES.length; i++) {
    const t = PRODUCT_TYPES[i]!;
    const existing = await db.select().from(productTypes).where(eq(productTypes.code, t.code)).limit(1);
    let id = existing[0]?.id as string | undefined;
    if (!id) {
      const [row] = await db.insert(productTypes).values({ code: t.code, name: t.name, icon: t.icon, sortOrder: i }).returning();
      id = row!.id;
    }
    typeIdByCode.set(t.code, id);
  }

  // 4. Attribute sets per type
  const setIdByCode = new Map<string, string>();
  for (const [typeCode, lines] of Object.entries(TYPE_SETS)) {
    const typeId = typeIdByCode.get(typeCode)!;
    const setCode = `set-${typeCode}`;
    const existing = await db.select().from(attributeSets).where(eq(attributeSets.code, setCode)).limit(1);
    let setId = existing[0]?.id as string | undefined;
    if (!setId) {
      const [row] = await db
        .insert(attributeSets)
        .values({ code: setCode, name: `${PRODUCT_TYPES.find((p) => p.code === typeCode)!.name} Set`, productTypeId: typeId })
        .returning();
      setId = row!.id;
    }
    setIdByCode.set(setCode, setId);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      await db
        .insert(attributeSetAttributes)
        .values({
          attributeSetId: setId,
          attributeId: attrIdByCode.get(line.attr)!,
          groupId: groupIdByCode.get(line.group) ?? null,
          required: line.required ?? false,
          dataType: SHARED_ATTRS[line.attr]!.type,
          variantAxis: line.axis ?? false,
          sortOrder: i,
        })
        .onConflictDoNothing();
    }
  }

  // 5. Brand-aware sets
  const allBrands = await db.select({ id: brands.id, name: brands.name }).from(brands);
  for (const bs of BRAND_SETS) {
    const matched = allBrands.filter((b) => bs.brandMatch.test(b.name));
    if (!matched.length) continue;
    const existing = await db.select().from(attributeSets).where(eq(attributeSets.code, bs.code)).limit(1);
    let setId = existing[0]?.id as string | undefined;
    if (!setId) {
      const [row] = await db.insert(attributeSets).values({ code: bs.code, name: bs.name }).returning();
      setId = row!.id;
    }
    for (let i = 0; i < bs.attrs.length; i++) {
      const line = bs.attrs[i]!;
      await db
        .insert(attributeSetAttributes)
        .values({
          attributeSetId: setId,
          attributeId: attrIdByCode.get(line.attr)!,
          groupId: groupIdByCode.get(line.group) ?? null,
          required: line.required ?? false,
          dataType: SHARED_ATTRS[line.attr]!.type,
          sortOrder: i,
        })
        .onConflictDoNothing();
    }
    for (const b of matched) {
      await db.insert(attributeSetBrands).values({ attributeSetId: setId, brandId: b.id }).onConflictDoNothing();
    }
  }

  // 6. Product templates (one per type, with sensible defaults + content seeds)
  const TEMPLATE_DEFAULTS: Record<string, Record<string, unknown>> = {
    'toy-cars': { gstRate: 18, hsnCode: '9503', battery_required: false },
    'rc-toys': { gstRate: 18, hsnCode: '9503', battery_required: true, remote_included: true },
    'soft-toys': { gstRate: 12, hsnCode: '9503', washable: true },
    'board-games': { gstRate: 12, hsnCode: '9504' },
    books: { gstRate: 0, hsnCode: '4901' },
    'stem-toys': { gstRate: 18, hsnCode: '9503', stem: true },
  };

  for (const t of PRODUCT_TYPES) {
    const code = `tpl-${t.code}`;
    const existing = await db.select().from(productTemplates).where(eq(productTemplates.code, code)).limit(1);
    if (existing[0]) continue;
    await db.insert(productTemplates).values({
      code,
      name: `${t.name} Template`,
      productTypeId: typeIdByCode.get(t.code)!,
      attributeSetId: setIdByCode.get(`set-${t.code}`) ?? null,
      icon: t.icon,
      defaults: TEMPLATE_DEFAULTS[t.code] ?? { gstRate: 18, hsnCode: '9503' },
      contentSeeds: {
        sections: ['key_features', 'learning_benefits', 'why_parents_love', 'safety', 'whats_included', 'faqs'],
      },
    });
  }

  console.log(`[seed] pim: ${PRODUCT_TYPES.length} types, ${Object.keys(SHARED_ATTRS).length} attributes, ${Object.keys(TYPE_SETS).length} type sets, ${BRAND_SETS.length} brand sets`);
}

/** Seed sample catalog rules (Ride On / RC) — declarative requirements, not UI hardcoding. */
export async function seedCatalogRules({ db }: SeedContext) {
  const types = await db.select().from(productTypes);
  const byCode = new Map(types.map((t) => [t.code, t.id]));

  const samples: Array<{
    code: string;
    name: string;
    typeCode: string;
    attrs: string[];
    compliance: string[];
  }> = [
    {
      code: 'rule-ride-on',
      name: 'Ride On required fields',
      typeCode: 'ride-on-toys',
      attrs: ['max_load', 'battery_required', 'rechargeable', 'running_time', 'charging_time'],
      compliance: ['manufacturer', 'bisNumber', 'safetyWarning'],
    },
    {
      code: 'rule-rc-toys',
      name: 'RC Toys required fields',
      typeCode: 'rc-toys',
      attrs: ['remote_included', 'battery_required', 'control_range'],
      compliance: ['manufacturer', 'safetyWarning'],
    },
    {
      code: 'rule-soft-toys',
      name: 'Soft Toys required fields',
      typeCode: 'soft-toys',
      attrs: ['fabric_type', 'washable', 'age_group'],
      compliance: ['manufacturer', 'countryOfOrigin'],
    },
  ];

  for (const s of samples) {
    const typeId = byCode.get(s.typeCode);
    if (!typeId) continue;
    await db
      .insert(catalogRules)
      .values({
        code: s.code,
        name: s.name,
        scope: 'product_type',
        productTypeId: typeId,
        requiredAttributes: s.attrs,
        requiredComplianceFields: s.compliance,
        requiredContentSections: ['key_features', 'safety'],
        requiredMediaRoles: ['thumbnail', 'gallery'],
        priority: 50,
        isActive: true,
      })
      .onConflictDoNothing();
  }
  console.log('[seed] catalog rules:', samples.length);
}
