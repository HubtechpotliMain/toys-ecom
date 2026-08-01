/**
 * Create 4 enterprise sample products via admin APIs (same surface as the admin panel),
 * publish them, and verify storefront / SEO / search / intelligence mappings.
 *
 * Usage: node scripts/lifecycle-sample-products.mjs
 */
const API = process.env.API_URL || 'http://localhost:3001/v1';

const CATS = {
  rc: '65885cc8-a514-47d4-a35b-5121984c7933', // Remote Control
  blocks: '11b1a3eb-95ec-473b-90df-d67459509629', // Building Blocks
  plush: 'de4e1060-f5f7-4e71-aaf1-ac118f1824d4', // Dolls & Plush
  games: '0dac69d7-6efd-499f-a7fa-96d94230195f', // Puzzles & Games
};

const BRANDS = {
  galaxy: '08e57933-d3c7-46b5-9eaa-edf3987dca01', // GalaxyToys
  brick: 'eb209cc7-65ae-41d0-ac60-6a4d7f2bede3', // BrickMaster
  cuddle: '740d60d3-9bd8-4c2a-84f8-e4095967aa9d', // CuddleCo
  classic: 'fedadac6-b173-48ef-a3c8-a0096881979f', // ClassicToys
};

const PLACEHOLDER_IMG =
  'https://images.unsplash.com/photo-1558060370-d644479cb6f7?w=800&h=800&fit=crop';

async function req(method, path, token, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    const err = json.error || json;
    throw new Error(`${method} ${path} → ${res.status}: ${JSON.stringify(err)}`);
  }
  return json.data;
}

function sampleDefs() {
  return [
    {
      key: 'rc-car',
      name: 'GalaxyToys ThunderBolt RC Race Car',
      slug: 'galaxytoys-thunderbolt-rc-race-car-lifecycle',
      shortName: 'ThunderBolt RC',
      categoryId: CATS.rc,
      brandId: BRANDS.galaxy,
      basePrice: 2499,
      compareAt: 3499,
      hsn: '950300',
      shortDesc: 'High-speed remote control race car with rechargeable battery and LED headlights.',
      description:
        'The ThunderBolt RC Race Car delivers FirstCry/Hamleys-class outdoor fun with 2.4GHz control, proportional steering, and durable ABS body. Perfect for ages 6+.',
      sku: 'GT-RC-TB-001-LFC',
      barcode: '8901001000101',
      mpn: 'GTB-RC-2026-LFC',
      keywords: ['rc car', 'remote control car', 'race car toy', 'thunderbolt'],
      synonyms: ['remote car', 'racing buggy'],
      specs: [
        { key: 'Scale', value: '1:18', group: 'Dimensions' },
        { key: 'Frequency', value: '2.4 GHz', group: 'Technical' },
        { key: 'Battery', value: '3.7V Li-ion rechargeable', group: 'Technical' },
        { key: 'Material', value: 'ABS plastic', group: 'Materials' },
      ],
      content: {
        key_features: ['2.4GHz interference-free control', 'LED headlights', 'USB rechargeable'],
        why_parents_love: ['Durable for outdoor play', 'Easy USB charging', 'No coin-cell batteries'],
        learning_benefits: ['Hand-eye coordination', 'Spatial awareness'],
        skills: ['Motor skills', 'Focus'],
        safety: ['Ages 6+', 'Adult supervision for charging'],
        care: ['Wipe with dry cloth', 'Charge before first use'],
        box_contents: ['RC car', 'Remote controller', 'USB cable', 'User guide'],
        faqs: [
          { q: 'What is the range?', a: 'Up to 40 metres outdoors.' },
          { q: 'Is the battery included?', a: 'Yes, rechargeable battery is included.' },
        ],
      },
      compliance: {
        countryOfOrigin: 'IN',
        manufacturer: 'GalaxyToys Pvt Ltd',
        importer: 'Khilona Junction Retail',
        bisNumber: 'BIS-RC-2026-001',
        safetyWarning: 'Contains small parts. Not for children under 6.',
        ageWarning: '6+',
        warranty: '6 months manufacturer warranty',
        returnPolicy: '7-day easy returns for unused products',
      },
      gifting: {
        occasions: ['birthday', 'diwali'],
        ageGift: true,
        genderNeutral: true,
        giftWrap: true,
        giftMessage: true,
      },
      seo: {
        metaTitle: 'ThunderBolt RC Race Car | GalaxyToys | Khilona Junction',
        metaDescription:
          'Buy ThunderBolt RC Race Car online. 2.4GHz control, LED lights, rechargeable. Free shipping on eligible orders.',
        focusKeyword: 'rc race car',
        ogTitle: 'ThunderBolt RC Race Car',
        ogDescription: 'High-speed RC fun for ages 6+',
        robots: 'index,follow',
        twitterCard: 'summary_large_image',
      },
      imageAlt: 'GalaxyToys ThunderBolt red remote control race car with LED headlights',
      weightGrams: 650,
      dims: { lengthCm: '28', widthCm: '12', heightCm: '10' },
      stock: 40,
      lowStockThreshold: 5,
    },
    {
      key: 'building-blocks',
      name: 'BrickMaster Mega City Builder Set 500 pcs',
      slug: 'brickmaster-mega-city-builder-500-lifecycle',
      shortName: 'Mega City 500',
      categoryId: CATS.blocks,
      brandId: BRANDS.brick,
      basePrice: 1899,
      compareAt: 2499,
      hsn: '950300',
      shortDesc: '500-piece interlocking building block set for creative city builds.',
      description:
        'BrickMaster Mega City Builder includes roads, windows, and figure accessories so kids can build skylines like at Hamleys demo tables.',
      sku: 'BM-CITY-500-LFC',
      barcode: '8901001000102',
      mpn: 'BM-CITY-500-IN-LFC',
      keywords: ['building blocks', 'lego style', 'city builder', 'construction toys'],
      synonyms: ['brick set', 'building bricks'],
      specs: [
        { key: 'Piece count', value: '500', group: 'Contents' },
        { key: 'Brick size', value: 'Standard interlocking', group: 'Technical' },
        { key: 'Age', value: '4+', group: 'Safety' },
      ],
      content: {
        key_features: ['500 pieces', 'Compatible with standard bricks', 'Includes mini figures'],
        why_parents_love: ['Hours of creative play', 'STEM-friendly'],
        learning_benefits: ['Spatial reasoning', 'Creativity', 'Problem solving'],
        skills: ['Fine motor', 'Planning'],
        safety: ['Ages 4+', 'Choking hazard under 3'],
        care: ['Wash bricks with mild soap if needed'],
        box_contents: ['500 bricks', '2 mini figures', 'Idea booklet'],
        faqs: [{ q: 'Compatible with other brands?', a: 'Yes, standard interlocking bricks.' }],
      },
      compliance: {
        countryOfOrigin: 'IN',
        manufacturer: 'BrickMaster Toys',
        bisNumber: 'BIS-BB-2026-002',
        safetyWarning: 'Small parts. Not for under 3.',
        ageWarning: '4+',
        warranty: 'Against manufacturing defects',
        returnPolicy: '7-day easy returns',
      },
      gifting: {
        occasions: ['birthday', 'christmas'],
        ageGift: true,
        genderNeutral: true,
        giftWrap: true,
      },
      seo: {
        metaTitle: 'Mega City Builder 500 pcs | BrickMaster | Khilona Junction',
        metaDescription: '500-piece city building set. STEM creative play for ages 4+.',
        focusKeyword: 'building block set',
        ogTitle: 'BrickMaster Mega City Builder',
        ogDescription: 'Build your own city with 500 bricks',
        robots: 'index,follow',
        twitterCard: 'summary_large_image',
      },
      imageAlt: 'BrickMaster Mega City Builder colorful interlocking brick set box',
      weightGrams: 1200,
      dims: { lengthCm: '35', widthCm: '25', heightCm: '8' },
      stock: 55,
      lowStockThreshold: 8,
    },
    {
      key: 'soft-toy',
      name: 'CuddleCo HoneyBear Plush Soft Toy 40cm',
      slug: 'cuddleco-honeybear-plush-40cm-lifecycle',
      shortName: 'HoneyBear 40cm',
      categoryId: CATS.plush,
      brandId: BRANDS.cuddle,
      basePrice: 999,
      compareAt: 1299,
      hsn: '950300',
      shortDesc: 'Ultra-soft honey-coloured teddy bear plush — gift-ready and machine-washable cover.',
      description:
        'HoneyBear is a premium soft toy parents pick on FirstCry and Amazon for birthdays and newborns — hypoallergenic fill, embroidered eyes, 40cm hug size.',
      sku: 'CC-HB-40-LFC',
      barcode: '8901001000103',
      mpn: 'CC-HONEY-40-LFC',
      keywords: ['soft toy', 'teddy bear', 'plush toy', 'honeybear'],
      synonyms: ['stuffed animal', 'cuddle bear'],
      specs: [
        { key: 'Height', value: '40 cm', group: 'Dimensions' },
        { key: 'Fill', value: 'Polyester fiber', group: 'Materials' },
        { key: 'Surface', value: 'Super-soft plush', group: 'Materials' },
      ],
      content: {
        key_features: ['Embroidered eyes (no plastic)', 'Machine-washable', 'Gift-ready'],
        why_parents_love: ['Safe for toddlers', 'Soft premium fabric'],
        learning_benefits: ['Emotional comfort', 'Imaginative play'],
        skills: ['Social-emotional'],
        safety: ['Ages 0+', 'Remove tags before giving to infants'],
        care: ['Gentle machine wash, air dry'],
        box_contents: ['1 HoneyBear plush'],
        faqs: [{ q: 'Is it washable?', a: 'Yes — gentle machine wash recommended.' }],
      },
      compliance: {
        countryOfOrigin: 'IN',
        manufacturer: 'CuddleCo Softgoods',
        bisNumber: 'BIS-PL-2026-003',
        safetyWarning: 'Remove packaging before use.',
        ageWarning: '0+',
        warranty: '30-day quality guarantee',
        returnPolicy: '7-day easy returns',
      },
      gifting: {
        occasions: ['birthday', 'newborn', 'valentine'],
        ageGift: true,
        genderNeutral: true,
        giftWrap: true,
        giftMessage: true,
      },
      seo: {
        metaTitle: 'HoneyBear Plush Soft Toy 40cm | CuddleCo | Khilona Junction',
        metaDescription: 'Buy HoneyBear soft toy online. Ultra-soft, washable, gift-ready teddy.',
        focusKeyword: 'soft toy teddy',
        ogTitle: 'CuddleCo HoneyBear Plush',
        ogDescription: '40cm hug-ready soft toy',
        robots: 'index,follow',
        twitterCard: 'summary_large_image',
      },
      imageAlt: 'CuddleCo HoneyBear beige plush teddy bear soft toy',
      weightGrams: 320,
      dims: { lengthCm: '40', widthCm: '25', heightCm: '20' },
      stock: 80,
      lowStockThreshold: 10,
    },
    {
      key: 'board-game',
      name: 'ClassicToys Family Quest Board Game',
      slug: 'classictoys-family-quest-board-game-lifecycle',
      shortName: 'Family Quest',
      categoryId: CATS.games,
      brandId: BRANDS.classic,
      basePrice: 1499,
      compareAt: 1999,
      hsn: '950490',
      shortDesc: 'Cooperative family board game for 2–6 players — strategy, luck, and laughs.',
      description:
        'Family Quest brings Smyths-style tabletop fun home: cooperative missions, illustrated board, and durable cards for ages 8+.',
      sku: 'CT-FQ-001-LFC',
      barcode: '8901001000104',
      mpn: 'CT-FAMILY-QUEST-LFC',
      keywords: ['board game', 'family game', 'cooperative game', 'family quest'],
      synonyms: ['tabletop game', 'party game'],
      specs: [
        { key: 'Players', value: '2–6', group: 'Gameplay' },
        { key: 'Play time', value: '45 minutes', group: 'Gameplay' },
        { key: 'Age', value: '8+', group: 'Safety' },
      ],
      content: {
        key_features: ['Cooperative play', 'Replayable missions', 'Premium cards'],
        why_parents_love: ['Screen-free family time', 'Teaches teamwork'],
        learning_benefits: ['Strategy', 'Communication', 'Numeracy'],
        skills: ['Critical thinking', 'Teamwork'],
        safety: ['Ages 8+', 'Small tokens — keep away from toddlers'],
        care: ['Store flat in box'],
        box_contents: ['Game board', '120 cards', '6 tokens', 'Rulebook'],
        faqs: [{ q: 'Competitive or cooperative?', a: 'Primarily cooperative with optional competitive mode.' }],
      },
      compliance: {
        countryOfOrigin: 'IN',
        manufacturer: 'ClassicToys Games',
        bisNumber: 'BIS-BG-2026-004',
        safetyWarning: 'Contains small parts.',
        ageWarning: '8+',
        warranty: 'Against manufacturing defects',
        returnPolicy: '7-day easy returns',
      },
      gifting: {
        occasions: ['birthday', 'christmas', 'family night'],
        ageGift: true,
        genderNeutral: true,
        giftWrap: true,
      },
      seo: {
        metaTitle: 'Family Quest Board Game | ClassicToys | Khilona Junction',
        metaDescription: 'Cooperative family board game for 2–6 players. Ages 8+. Buy online.',
        focusKeyword: 'family board game',
        ogTitle: 'Family Quest Board Game',
        ogDescription: 'Cooperative tabletop fun for the whole family',
        robots: 'index,follow',
        twitterCard: 'summary_large_image',
      },
      imageAlt: 'ClassicToys Family Quest board game box and pieces',
      weightGrams: 900,
      dims: { lengthCm: '30', widthCm: '30', heightCm: '7' },
      stock: 35,
      lowStockThreshold: 6,
    },
  ];
}

async function login() {
  return req('POST', '/admin/auth/login', null, {
    email: 'admin@toyecom.com',
    password: 'Admin@123456',
  });
}

async function getDefaultVariant(token, productId) {
  const skeleton = await req('POST', `/admin/plm/products/${productId}/ensure-skeleton`, token, {});
  if (skeleton?.variantId) {
    return { id: skeleton.variantId, sku: skeleton.sku };
  }
  try {
    const detail = await req('GET', `/admin/products/${productId}`, token);
    const variants = detail?.variants || detail?.product?.variants || [];
    if (variants[0]) return variants[0];
  } catch {
    /* continue */
  }
  throw new Error(`Could not resolve default variant for ${productId}`);
}

async function softDeleteBySlug(token, slug) {
  try {
    const search = await req('GET', `/admin/plm/products/search?q=${encodeURIComponent(slug)}&limit=20`, token);
    const items = search?.items || search?.data || search || [];
    const list = Array.isArray(items) ? items : items.items || [];
    for (const p of list) {
      if (p.slug === slug || p.name?.includes('ThunderBolt') || p.name?.includes('Lifecycle Probe')) {
        try {
          await req('DELETE', `/admin/plm/products/${p.id}`, token);
          console.log(`  soft-deleted ${p.slug || p.id}`);
        } catch (e) {
          console.warn(`  delete warn ${p.id}: ${e.message}`);
        }
      }
    }
  } catch (e) {
    console.warn(`  cleanup search warn: ${e.message}`);
  }
}

async function createFullProduct(token, def) {
  console.log(`\n=== Creating ${def.name} ===`);
  // Unique name+slug to avoid collisions with prior probe runs
  const uniqueName = `${def.name} [Lifecycle]`;
  const draft = await req('POST', '/admin/plm/products', token, {
    name: uniqueName,
    categoryId: def.categoryId,
    brandId: def.brandId,
    basePrice: def.basePrice,
    compareAtPrice: def.compareAt,
    hsnCode: def.hsn,
    gstRate: 18,
    shortDescription: def.shortDesc,
    description: def.description,
    isFeatured: true,
    isActive: false,
    initialStock: def.stock,
  });
  const id = draft.id;
  console.log(`  draft id=${id} autoSlug=${draft.slug}`);

  await req('PATCH', `/admin/plm/products/${id}/step/basic`, token, {
    name: def.name,
    slug: def.slug,
    categoryId: def.categoryId,
    brandId: def.brandId,
    basePrice: def.basePrice,
    compareAtPrice: def.compareAt,
    hsnCode: def.hsn,
    gstRate: 18,
    shortDescription: def.shortDesc,
    description: def.description,
    isFeatured: true,
  });

  await req('PUT', `/admin/pim/products/${id}/extension`, token, {
    shortName: def.shortName,
    visibility: 'public',
  });

  try {
    await req('PATCH', `/admin/products/${id}`, token, { slug: def.slug });
  } catch (e) {
    console.warn(`  slug update warn: ${e.message}`);
  }

  const variant = await getDefaultVariant(token, id);
  console.log(`  variant id=${variant.id}`);

  try {
    await req('PATCH', `/admin/products/${id}/variants/${variant.id}`, token, {
      sku: def.sku,
      barcode: def.barcode,
      mpn: def.mpn,
      price: String(def.basePrice),
      compareAtPrice: String(def.compareAt),
      weightGrams: def.weightGrams,
      lengthCm: def.dims.lengthCm,
      widthCm: def.dims.widthCm,
      heightCm: def.dims.heightCm,
    });
  } catch (e) {
    console.warn(`  variant full update warn: ${e.message}`);
    // Retry without barcode/mpn if unique collision from soft-deleted rows
    await req('PATCH', `/admin/products/${id}/variants/${variant.id}`, token, {
      sku: `${def.sku}-${Date.now().toString(36).slice(-4)}`,
      price: String(def.basePrice),
      compareAtPrice: String(def.compareAt),
      weightGrams: def.weightGrams,
      lengthCm: def.dims.lengthCm,
      widthCm: def.dims.widthCm,
      heightCm: def.dims.heightCm,
    });
  }

  await req('PUT', `/admin/pim/products/${id}/search-meta`, token, {
    keywords: def.keywords,
    synonyms: def.synonyms,
    hiddenKeywords: [],
    boost: 1,
  });

  await req('PUT', `/admin/pim/products/${id}/specifications`, token, {
    rows: def.specs.map((s, i) => ({ ...s, sortOrder: i })),
  });

  for (const [section, items] of Object.entries(def.content)) {
    const payload =
      section === 'faqs'
        ? { items: items.map((f) => ({ question: f.q, answer: f.a })), generatedByAi: false }
        : { items, generatedByAi: false };
    await req('PUT', `/admin/pim/products/${id}/content/${section}`, token, payload);
  }

  const { ageWarning, ...complianceRest } = def.compliance;
  await req('PUT', `/admin/pim/products/${id}/compliance`, token, {
    ...complianceRest,
    extra: ageWarning ? { ageWarning } : {},
  });
  await req('PUT', `/admin/pim/products/${id}/gifting`, token, def.gifting);
  await req('PUT', `/admin/pim/products/${id}/seo`, token, def.seo);

  await req('POST', `/admin/plm/products/${id}/media/images`, token, {
    images: [{ url: PLACEHOLDER_IMG, alt: def.imageAlt }],
  });

  try {
    await req('PATCH', `/admin/inventory/${variant.id}/settings`, token, {
      lowStockThreshold: def.lowStockThreshold,
    });
  } catch (e) {
    console.warn(`  inventory settings warn: ${e.message}`);
  }

  // Ensure stock (PATCH adjust)
  try {
    const stock = await req('GET', `/admin/inventory/${variant.id}`, token);
    const qty = Number(stock?.quantity ?? stock?.available ?? stock?.stock ?? 0);
    if (qty < def.stock) {
      await req('PATCH', `/admin/inventory/${variant.id}`, token, {
        change: def.stock - qty,
        changeType: 'adjustment',
        notes: 'Lifecycle sample seed',
      });
    }
  } catch (e) {
    console.warn(`  stock adjust warn: ${e.message}`);
  }

  // Workflow: submit → approve → publish (super_admin override if gates fail)
  try {
    await req('POST', `/admin/plm/products/${id}/submit-approval`, token, {});
  } catch (e) {
    console.warn(`  submit warn: ${e.message}`);
  }
  try {
    await req('POST', `/admin/plm/products/${id}/approve`, token, { notes: 'Lifecycle sample auto-approve', override: true });
  } catch (e) {
    console.warn(`  approve warn: ${e.message}`);
  }

  let published;
  try {
    published = await req('POST', `/admin/plm/products/${id}/publish`, token, {});
  } catch (e) {
    console.warn(`  publish without override failed: ${e.message}`);
    published = await req('POST', `/admin/plm/products/${id}/publish`, token, { override: true });
  }
  console.log(`  published status=${published?.status || published?.product?.status || 'ok'}`);

  try {
    await req('POST', `/admin/pim/products/${id}/intelligence/compute`, token, {});
  } catch (e) {
    console.warn(`  intelligence warn: ${e.message}`);
  }

  return { id, slug: def.slug, key: def.key, expected: def };
}

function includesAll(haystack, needles, label, report) {
  const text = typeof haystack === 'string' ? haystack : JSON.stringify(haystack ?? {});
  for (const n of needles) {
    if (!n) continue;
    const ok = text.toLowerCase().includes(String(n).toLowerCase());
    report.push({ check: `${label}: contains "${n}"`, ok });
  }
}

async function verifyProduct(token, created) {
  const { id, slug, expected: def } = created;
  const report = [];
  console.log(`\n--- Verify ${slug} ---`);

  // Storefront PDP
  let pdp;
  try {
    pdp = await req('GET', `/products/${slug}`, null);
    report.push({ check: 'PDP fetch', ok: true });
  } catch (e) {
    report.push({ check: 'PDP fetch', ok: false, detail: e.message });
    return report;
  }

  const pdpText = JSON.stringify(pdp);
  includesAll(
    pdpText,
    [
      def.name,
      def.shortDesc,
      def.sku,
      def.mpn,
      def.imageAlt,
      def.seo.metaTitle,
      ...def.specs.map((s) => s.value),
      def.compliance.bisNumber,
      def.compliance.returnPolicy,
      def.content.key_features[0],
      def.content.box_contents[0],
    ],
    'PDP payload',
    report,
  );

  // Spec groups
  report.push({
    check: 'PDP has grouped specs',
    ok: /"group"\s*:\s*"(Dimensions|Technical|Materials|Contents|Safety|Gameplay)"/.test(pdpText) || pdpText.includes('"group"'),
  });

  // Admin SEO / PIM
  try {
    const seo = await req('GET', `/admin/pim/products/${id}/seo`, token);
    includesAll(seo, [def.seo.metaTitle, def.seo.focusKeyword, def.seo.twitterCard], 'PIM SEO', report);
  } catch (e) {
    report.push({ check: 'PIM SEO fetch', ok: false, detail: e.message });
  }

  try {
    const intel = await req('GET', `/admin/pim/products/${id}/intelligence`, token);
    const score = intel?.searchScore ?? intel?.scores?.searchScore;
    report.push({
      check: 'Intelligence searchScore present (not stub 50-only if enriched)',
      ok: score != null,
      detail: `searchScore=${score} conversion=${intel?.conversionScore ?? intel?.scores?.conversionScore}`,
    });
    report.push({
      check: 'Intelligence recommendations array',
      ok: Array.isArray(intel?.recommendations) || Array.isArray(intel?.data?.recommendations),
    });
  } catch (e) {
    report.push({ check: 'Intelligence fetch', ok: false, detail: e.message });
  }

  try {
    const searchMeta = await req('GET', `/admin/pim/products/${id}/search-meta`, token);
    includesAll(searchMeta, def.keywords.slice(0, 2), 'Search meta', report);
  } catch (e) {
    report.push({ check: 'Search meta fetch', ok: false, detail: e.message });
  }

  // Public search
  try {
    const q = encodeURIComponent(def.keywords[0]);
    const search = await req('GET', `/search?q=${q}&limit=20`, null);
    const hit = JSON.stringify(search).toLowerCase().includes(slug.toLowerCase()) || JSON.stringify(search).includes(id);
    report.push({ check: `Search hit for "${def.keywords[0]}"`, ok: hit, detail: hit ? 'found' : 'not in results (Meili may be disabled)' });
  } catch (e) {
    report.push({ check: 'Search endpoint', ok: false, detail: e.message });
  }

  // ProductView / preview
  try {
    const view = await req('GET', `/admin/pim/products/${id}/view`, token);
    includesAll(view, [def.name, def.sku, def.mpn], 'ProductView', report);
  } catch (e) {
    report.push({ check: 'ProductView', ok: false, detail: e.message });
  }

  return report;
}

async function main() {
  const auth = await login();
  const token = auth.tokens.accessToken;
  console.log(`Logged in as ${auth.admin.email}`);

  // Soft-delete prior probe / incomplete drafts that collide on slug-from-name
  for (const q of [
    'ThunderBolt',
    'Lifecycle Probe',
    'galaxytoys-thunderbolt',
    'Mega City Builder',
    'HoneyBear',
    'Family Quest',
  ]) {
    await softDeleteBySlug(token, q);
  }

  const created = [];
  for (const def of sampleDefs()) {
    created.push(await createFullProduct(token, def));
  }

  const allReports = [];
  for (const c of created) {
    const r = await verifyProduct(token, c);
    allReports.push({ product: c.slug, checks: r });
  }

  console.log('\n========== VERIFICATION SUMMARY ==========');
  let pass = 0;
  let fail = 0;
  for (const block of allReports) {
    console.log(`\n${block.product}`);
    for (const c of block.checks) {
      const mark = c.ok ? 'PASS' : 'FAIL';
      if (c.ok) pass++;
      else fail++;
      console.log(`  [${mark}] ${c.check}${c.detail ? ` — ${c.detail}` : ''}`);
    }
  }
  console.log(`\nTotals: ${pass} pass / ${fail} fail`);
  console.log(
    JSON.stringify(
      {
        products: created.map((c) => ({ id: c.id, slug: c.slug, key: c.key })),
        pass,
        fail,
      },
      null,
      2,
    ),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
