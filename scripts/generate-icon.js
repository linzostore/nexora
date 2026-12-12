const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const toIco = require('to-ico');
(async () => {
  const root = path.join(__dirname, '..');
  const svg = fs.readFileSync(path.join(root, 'assets', 'nexora.svg'));
  const dir = path.join(root, 'build');
  fs.mkdirSync(dir, { recursive: true });
  const png = await sharp(svg).resize(512, 512).png().toBuffer();
  fs.writeFileSync(path.join(dir, 'icon.png'), png);
  fs.writeFileSync(path.join(dir, 'icon.ico'), await toIco([png]));
  console.log('Nexora Windows icons generated.');
})().catch(err => { console.error(err); process.exit(1); });
