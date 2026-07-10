const fs = require('node:fs');
const path = require('node:path');
const sharp = require('../../api/node_modules/sharp');

const brandingDir = path.resolve(__dirname, '../public/branding');
const srcLogo = path.join(brandingDir, 'logo.png');
const bg = { r: 250, g: 250, b: 248, alpha: 1 };

async function resizeIcon(size, filename) {
  await sharp(srcLogo)
    .resize(size, size, { fit: 'contain', background: bg })
    .png()
    .toFile(path.join(brandingDir, filename));
}

async function main() {
  const sizes = [
    [16, 'icon-16x16.png'],
    [32, 'icon-32x32.png'],
    [180, 'apple-touch-icon.png'],
    [192, 'icon-192x192.png'],
    [512, 'icon-512x512.png'],
  ];

  for (const [size, file] of sizes) {
    await resizeIcon(size, file);
    console.log('wrote', file);
  }

  const toIco = require('to-ico');
  const icon16 = fs.readFileSync(path.join(brandingDir, 'icon-16x16.png'));
  const icon32 = fs.readFileSync(path.join(brandingDir, 'icon-32x32.png'));
  const ico = await toIco([icon16, icon32]);
  fs.writeFileSync(path.join(brandingDir, 'favicon.ico'), ico);
  console.log('wrote favicon.ico');

  const manifest = {
    name: 'Khilona Junction',
    short_name: 'Khilona',
    description: "India's premium toy destination — The Station of Joy",
    start_url: '/',
    display: 'standalone',
    background_color: '#FAFAF8',
    theme_color: '#E85D04',
    icons: [
      {
        src: '/branding/icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/branding/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/branding/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };

  fs.writeFileSync(
    path.join(brandingDir, 'site.webmanifest'),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  console.log('wrote site.webmanifest');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
