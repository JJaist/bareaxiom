import { copyFile, mkdir } from 'node:fs/promises';

const destination = new URL('../public/assets/vendor/', import.meta.url);
const packageUrl = import.meta.resolve('jspdf/package.json');

await mkdir(destination, { recursive: true });
await copyFile(
    new URL(import.meta.resolve('jspdf/dist/jspdf.umd.min.js')),
    new URL('jspdf.umd.min.js', destination)
);
await copyFile(new URL('LICENSE', packageUrl), new URL('jspdf.LICENSE.txt', destination));
