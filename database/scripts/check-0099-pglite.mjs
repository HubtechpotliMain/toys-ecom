// Replays the journal on PGlite, then 0099 up → down → up, and checks the result.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
const journal = JSON.parse(fs.readFileSync(path.join(dir, 'meta/_journal.json'), 'utf8'));
const db = new PGlite();
const split = (sql) => sql.split('--> statement-breakpoint').map((s) => s.trim()).filter(Boolean);
const skipped = [];
async function run(file, tolerant) {
  for (const stmt of split(fs.readFileSync(file, 'utf8'))) {
    try {
      await db.exec(stmt);
    } catch (e) {
      if (!tolerant) throw new Error(`${path.basename(file)}: ${e.message}\n${stmt.slice(0, 300)}`);
      skipped.push(`${path.basename(file)}: ${e.message.split('\n')[0]}`);
    }
  }
}
for (const e of journal.entries.filter((x) => x.tag !== '0099_manual_courier_shipments')) {
  await run(path.join(dir, `${e.tag}.sql`), true);
}
console.log(`base replay done; ${skipped.length} statements skipped on PGlite (extensions etc.)`);
const required = ['orders', 'courier_shipments', 'courier_tracking_events', 'admin_roles', 'admin_permissions', 'admin_role_permissions'];
for (const t of required) {
  const r = await db.query(`select to_regclass('public.${t}') as t`);
  if (!r.rows[0].t) throw new Error(`base table missing: ${t}`);
}
await db.exec(`insert into admin_roles (name) values ('super_admin'),('admin'),('product_manager'),('reviewer') on conflict do nothing`);

const up = path.join(dir, '0099_manual_courier_shipments.sql');
const down = path.join(dir, 'down/0099_down.sql');
async function check(label) {
  const tables = await db.query(
    `select table_name from information_schema.tables where table_name in ('manual_shipment_details','order_holds','idempotency_keys','shipment_notification_outbox') order by 1`,
  );
  const grants = await db.query(
    `select r.name role, p.name perm from admin_role_permissions rp join admin_roles r on r.id=rp.role_id join admin_permissions p on p.id=rp.permission_id where p.name like 'orders:%' and p.name in ('orders:manual_ship','orders:shipment_correct','orders:cod_verify') order by 1,2`,
  );
  console.log(label, tables.rows.map((r) => r.table_name).join(','), '|', grants.rows.map((g) => `${g.role}:${g.perm}`).join(','));
  return { tables: tables.rows.length, grants: grants.rows.length };
}
await run(up, false);
const a = await check('up   ');
await run(up, false); // idempotent re-run
await run(down, false);
const b = await check('down ');
await run(up, false);
const c = await check('up2  ');
if (a.tables !== 4 || a.grants !== 4 || b.tables !== 0 || b.grants !== 0 || c.tables !== 4 || c.grants !== 4) {
  throw new Error('unexpected state');
}

// Constraint checks.
const order = await db.query(`select id from orders limit 1`);
console.log('orders rows', order.rows.length);
const expectFail = async (label, sql) => {
  try { await db.exec(sql); throw new Error(`${label}: expected failure`); }
  catch (e) { if (e.message.endsWith('expected failure')) throw e; console.log('refused as expected:', label); }
};
await db.exec(`insert into courier_shipments (id, order_id, provider, idempotency_key, status, package_snapshot, payment_mode, tracking_id)
  select gen_random_uuid(), o.id, 'manual', 'k1', 'BOOKED', '{}'::jsonb, 'PREPAID', 'awb123' from (select gen_random_uuid() id) o where false`);
await expectFail('http tracking url', `insert into manual_shipment_details (shipment_id, partner_key, tracking_url, booked_at) values (gen_random_uuid(),'x','http://a','2026-11-01')`);
await expectFail('hold reason', `insert into order_holds (order_id, reason_code) values (gen_random_uuid(),'bogus')`);
console.log('OK');
