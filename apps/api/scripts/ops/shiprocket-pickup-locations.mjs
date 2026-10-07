#!/usr/bin/env node
/**
 * Prints the pickup addresses configured on the Shiprocket account that
 * SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD belong to, and says whether
 * SHIPROCKET_PICKUP_LOCATION matches one of them.
 *
 * This is the answer to "Wrong Pickup location entered": Shiprocket matches
 * `pickup_location` against a pickup address NICKNAME, exactly, and this shows
 * the real nicknames instead of guessing.
 *
 * Usage (reads the deployed env, never prints it):
 *   railway run node apps/api/scripts/ops/shiprocket-pickup-locations.mjs
 *
 * Reads only. Creates nothing, ships nothing, and prints no credential or token.
 */
const email = process.env.SHIPROCKET_EMAIL;
const password = process.env.SHIPROCKET_PASSWORD;
const configured = process.env.SHIPROCKET_PICKUP_LOCATION?.trim() || null;
const BASE = 'https://apiv2.shiprocket.in/v1/external';

if (!email || !password) {
  console.error('SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD are not set in this environment.');
  process.exit(1);
}

const norm = (s) => (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

async function main() {
  const authRes = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(20_000),
  });
  const auth = await authRes.json().catch(() => ({}));
  if (!auth.token) {
    // Never echoes the request body — it holds the password.
    console.error(`Shiprocket authentication failed (HTTP ${authRes.status}): ${auth.message ?? 'no token returned'}`);
    process.exit(2);
  }
  console.log(`✓ Authenticated as ${email.replace(/(.{2}).*(@.*)/, '$1***$2')}`);

  const res = await fetch(`${BASE}/settings/company/pickup`, {
    headers: { Authorization: `Bearer ${auth.token}` },
    signal: AbortSignal.timeout(20_000),
  });
  const body = await res.json().catch(() => ({}));
  const rows = body?.data?.shipping_address ?? body?.shipping_address ?? [];

  if (!rows.length) {
    console.error('\n✗ This Shiprocket account has NO pickup addresses.');
    console.error('  Add and verify one: Settings → Company → Pickup Addresses in Shiprocket.');
    process.exit(3);
  }

  console.log(`\nPickup addresses on this account (${rows.length}):\n`);
  for (const r of rows) {
    const active = r.status === undefined || Number(r.status) === 1;
    console.log(`  ${active ? '●' : '○'} "${r.pickup_location}"`);
    console.log(
      `      ${[r.address, r.address_2, r.city, r.state, r.pin_code].filter(Boolean).join(', ')}`,
    );
    if (!active) console.log('      NOT VERIFIED — cannot be shipped from until verified.');
  }

  const activeNames = rows
    .filter((r) => r.status === undefined || Number(r.status) === 1)
    .map((r) => r.pickup_location);

  console.log('\n— Configuration —');
  if (!configured) {
    if (activeNames.length === 1) {
      console.log(`SHIPROCKET_PICKUP_LOCATION is unset. One active address exists ("${activeNames[0]}"),`);
      console.log('so it is selected automatically. Setting the variable is optional but explicit.');
    } else {
      console.log('SHIPROCKET_PICKUP_LOCATION is unset and several active addresses exist.');
      console.log(`Set it to exactly one of: ${activeNames.map((n) => `"${n}"`).join(', ')}`);
      process.exitCode = 4;
    }
    return;
  }

  const match = activeNames.find((n) => norm(n) === norm(configured));
  if (match) {
    console.log(`✓ SHIPROCKET_PICKUP_LOCATION="${configured}" matches "${match}".`);
    if (match !== configured) {
      console.log(`  (Differs by case/whitespace; the exact account spelling "${match}" is sent.)`);
    }
  } else {
    console.error(`\n✗ SHIPROCKET_PICKUP_LOCATION="${configured}" matches NO active pickup address.`);
    console.error('  This is what produces "Wrong Pickup location entered".');
    console.error(`  Set it to exactly one of: ${activeNames.map((n) => `"${n}"`).join(', ')}`);
    process.exitCode = 5;
  }
}

main().catch((err) => {
  console.error(`Failed: ${err?.message ?? err}`);
  process.exit(1);
});
