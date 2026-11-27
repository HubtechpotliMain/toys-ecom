import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs'; import path from 'node:path';
const dir = process.argv[2]; const skip = new Set(process.argv.slice(3));
const j = JSON.parse(fs.readFileSync(path.join(dir, 'meta/_journal.json'), 'utf8'));
const db = new PGlite();
const split = (s) => s.split('--> statement-breakpoint').map((x) => x.trim()).filter(Boolean);
for (const e of j.entries) {
  if (skip.has(e.tag.slice(0, 4)) || e.tag.startsWith('0099')) continue;
  for (const st of split(fs.readFileSync(path.join(dir, `${e.tag}.sql`), 'utf8'))) { try { await db.exec(st); } catch {} }
}
console.log('courier_shipments before 0099:', (await db.query(`select to_regclass('public.courier_shipments') t`)).rows[0].t);
for (const st of split(fs.readFileSync(path.join(dir, '0099_manual_courier_shipments.sql'), 'utf8'))) await db.exec(st);
for (const st of split(fs.readFileSync(path.join(dir, '0099_manual_courier_shipments.sql'), 'utf8'))) await db.exec(st);
const t = await db.query(`select string_agg(table_name, ',' order by table_name) n from information_schema.tables where table_name in ('courier_shipments','courier_tracking_events','manual_shipment_details','order_holds','idempotency_keys','shipment_notification_outbox','courier_provider_settings')`);
console.log('after 0099 (applied twice):', t.rows[0].n);
