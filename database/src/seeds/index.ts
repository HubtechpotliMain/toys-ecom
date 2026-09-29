import { createDatabase } from '../index';
import { getDatabaseUrl } from '../load-env';
import { featureFlags, settings } from '../schema';
import { seedAuth } from './01-auth';
import { seedCatalog } from './02-catalog';
import { seedCollections } from './03-collections';
import { seedMarketing } from './04-marketing';
import { seedCms } from './05-cms';
import { seedCustomers } from './06-customers';
import { seedOrders } from './07-orders';
import { seedWarehouse } from './08-warehouse';
import { seedDiscovery } from './09-discovery';
import { seedPdpContent } from './10-pdp-content';
import { seedPim, seedCatalogRules } from './11-pim';

async function seed() {
  const connectionString = getDatabaseUrl();
  const { db, client } = createDatabase(connectionString);
  const ctx = { db };

  console.log('Seeding database...');

  console.log('[seed] auth');
  await seedAuth(ctx);
  console.log('[seed] catalog');
  await seedCatalog(ctx);
  console.log('[seed] collections');
  await seedCollections(ctx);
  console.log('[seed] discovery');
  await seedDiscovery(ctx);
  console.log('[seed] marketing');
  await seedMarketing(ctx);
  console.log('[seed] cms');
  await seedCms(ctx);
  console.log('[seed] customers');
  await seedCustomers(ctx);
  console.log('[seed] warehouse');
  await seedWarehouse(ctx);
  console.log('[seed] pdp-content');
  await seedPdpContent(ctx);
  console.log('[seed] pim');
  await seedPim(ctx);
  console.log('[seed] catalog-rules');
  await seedCatalogRules(ctx);
  console.log('[seed] orders');
  await seedOrders(ctx);

  console.log('[seed] settings/feature-flags');
  await db
    .insert(settings)
    .values([
      { key: 'store_name', value: 'Khilona Junction', type: 'string', isPublic: true },
      { key: 'store_email', value: 'support@toyecom.com', type: 'string', isPublic: true },
      { key: 'gstin', value: '07AAMCT2923C1Z9', type: 'string', isPublic: true },
      { key: 'free_shipping_threshold', value: '200', type: 'number', isPublic: true },
      { key: 'delivery_sla_days', value: '5', type: 'number', isPublic: false },
      { key: 'plm.publish.min_completeness', value: '90', type: 'number', isPublic: false },
      { key: 'plm.quality.min_publish_score', value: '85', type: 'number', isPublic: false },
      { key: 'plm.workflow.require_approval_before_publish', value: 'true', type: 'boolean', isPublic: false },
    ])
    .onConflictDoNothing();

  // Keep GSTIN current even when settings row already exists from older seeds.
  await db
    .insert(settings)
    .values({ key: 'gstin', value: '07AAMCT2923C1Z9', type: 'string', isPublic: true })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value: '07AAMCT2923C1Z9', isPublic: true, type: 'string' },
    });

  await db
    .insert(featureFlags)
    .values([
      { key: 'google_login', name: 'Google Login', isEnabled: false },
      { key: 'recommendations', name: 'Product Recommendations', isEnabled: true },
    ])
    .onConflictDoNothing();

  console.log('Seed complete.');
  console.log('Admin login: admin@toyecom.com / Admin@123456');
  console.log('Demo customers: *@example.com / Customer@123');
  await client.end();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
