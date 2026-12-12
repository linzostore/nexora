const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const toIco = require('to-ico');

(async () => {
  const root = path.join(__dirname, '..');
  const svg = fs.readFileSync(path.join(root, 'assets', 'nexora.svg'));
  const dir = path.join(root, 'build');
  fs.mkdirSync(dir, { recursive: true });

  // ICO directory entries store dimensions in one byte; 256px is encoded as 0.
  // Generate standard Windows icon sizes instead of passing an invalid 512px image.
  const sizes = [256, 128, 64, 48, 32, 16];
  const pngs = await Promise.all(
    sizes.map(size => sharp(svg).resize(size, size).png().toBuffer())
  );

  const png = await sharp(svg).resize(256, 256).png().toBuffer();
  fs.writeFileSync(path.join(dir, 'icon.png'), png);
  fs.writeFileSync(path.join(dir, 'icon.ico'), await toIco(pngs));
  console.log('Nexora Windows icons generated.');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
