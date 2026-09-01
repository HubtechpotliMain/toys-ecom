#!/usr/bin/env node
/**
 * Generate the shipped login artwork from the source plates.
 *
 * Source  : design/login-source/*.png   (~1.24 MB each, brand-supplied)
 * Output  : apps/{web,admin}/public/login/*.{avif,webp}   (~25-39 KB each)
 *
 * The sign-in screens use a <picture> with real art direction — the desktop
 * plate is 16:9 with its toys in the lower corners, the mobile plate is 9:16
 * with a different composition, and they are not crops of one another — so
 * next/image can't serve them and the formats have to be produced ahead of
 * time. Run this after replacing a plate.
 *
 * Uses sharp, which already ships as a Next.js dependency.
 */
import sharp from 'sharp';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const PLATES = [
  { src: 'login-desktop.png', out: 'login-desktop', maxWidth: 2048 },
  { src: 'login-mobile.png', out: 'login-mobile', maxWidth: 1080 },
];

const TARGETS = ['apps/web/public/login', 'apps/admin/public/login'];

for (const target of TARGETS) {
  const dir = resolve(root, target);
  await mkdir(dir, { recursive: true });

  for (const plate of PLATES) {
    const srcPath = resolve(root, 'design/login-source', plate.src);
    const meta = await sharp(srcPath).metadata();
    const before = (await stat(srcPath)).size;

    const base = sharp(srcPath).resize({
      width: Math.min(plate.maxWidth, meta.width ?? plate.maxWidth),
      withoutEnlargement: true,
    });

    const avif = await base.clone().avif({ quality: 55, effort: 6 }).toBuffer();
    const webp = await base.clone().webp({ quality: 78 }).toBuffer();

    await writeFile(resolve(dir, `${plate.out}.avif`), avif);
    await writeFile(resolve(dir, `${plate.out}.webp`), webp);

    const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
    console.log(
      `${target}/${plate.out}  ${meta.width}x${meta.height}  ` +
        `png ${kb(before)} -> avif ${kb(avif.length)} | webp ${kb(webp.length)}`,
    );
  }
}
