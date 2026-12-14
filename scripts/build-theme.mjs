// Builds the WordPress theme from wordpress/theme + the widget build in dist/:
//   dist-theme/reverse-auction/        the theme folder
//   dist-theme/reverse-auction.zip     upload it in WordPress: Appearance → Themes → Add New → Upload Theme
// Run after `vite build` (npm run build does both).
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const SLUG = 'reverse-auction';
const out = join(root, 'dist-theme');
const theme = join(out, SLUG);

if (!existsSync(join(root, 'dist/auction.js'))) {
  console.error('dist/auction.js not found — run vite build first');
  process.exit(1);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(join(theme, 'assets'), { recursive: true });
cpSync(join(root, 'wordpress/theme'), theme, { recursive: true });
cpSync(join(root, 'dist/auction.js'), join(theme, 'assets/auction.js'));
cpSync(join(root, 'dist/img'), join(theme, 'assets/img'), { recursive: true });
cpSync(join(root, 'dist/i18n'), join(theme, 'assets/i18n'), { recursive: true });

// ---- zip (stored paths start with the theme folder, as WordPress expects) ----
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
};
walk(theme);

const local = [];
const central = [];
let offset = 0;
const dosTime = (d) => ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff;
const dosDate = (d) => (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;
for (const file of files) {
  const name = Buffer.from(relative(out, file).split(sep).join('/'));
  const data = readFileSync(file);
  const packed = deflateRawSync(data, { level: 9 });
  const useDeflate = packed.length < data.length;
  const body = useDeflate ? packed : data;
  const crc = crc32(data) >>> 0;
  const now = statSync(file).mtime;
  const head = Buffer.alloc(30);
  head.writeUInt32LE(0x04034b50, 0);
  head.writeUInt16LE(20, 4);
  head.writeUInt16LE(0x0800, 6); // UTF-8 names
  head.writeUInt16LE(useDeflate ? 8 : 0, 8);
  head.writeUInt16LE(dosTime(now), 10);
  head.writeUInt16LE(dosDate(now), 12);
  head.writeUInt32LE(crc, 14);
  head.writeUInt32LE(body.length, 18);
  head.writeUInt32LE(data.length, 22);
  head.writeUInt16LE(name.length, 26);
  local.push(head, name, body);

  const cen = Buffer.alloc(46);
  cen.writeUInt32LE(0x02014b50, 0);
  cen.writeUInt16LE(20, 4);
  cen.writeUInt16LE(20, 6);
  cen.writeUInt16LE(0x0800, 8);
  cen.writeUInt16LE(useDeflate ? 8 : 0, 10);
  cen.writeUInt16LE(dosTime(now), 12);
  cen.writeUInt16LE(dosDate(now), 14);
  cen.writeUInt32LE(crc, 16);
  cen.writeUInt32LE(body.length, 20);
  cen.writeUInt32LE(data.length, 24);
  cen.writeUInt16LE(name.length, 28);
  cen.writeUInt32LE(offset, 42);
  central.push(cen, name);
  offset += head.length + name.length + body.length;
}
const centralSize = central.reduce((s, b) => s + b.length, 0);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(centralSize, 12);
end.writeUInt32LE(offset, 16);
const zip = Buffer.concat([...local, ...central, end]);
writeFileSync(join(out, `${SLUG}.zip`), zip);
console.log(`theme: dist-theme/${SLUG}/ (${files.length} files), dist-theme/${SLUG}.zip (${(zip.length / 1024).toFixed(0)} KB)`);
