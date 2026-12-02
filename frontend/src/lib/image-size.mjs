/**
 * L55 — dimensions intrinsèques d'une image de `frontend/public/`, lues au build dans son
 * en-tête (PNG : bloc IHDR ; JPEG : segment SOF). Elles vont dans les attributs width et
 * height de chaque <img> : le navigateur réserve la bonne place avant le chargement, la page
 * ne saute pas quand l'image arrive. Module pur (fs seulement), testé par node --test
 * (scripts/images-dist.test.mjs). Sans dépendance : les images du site sont des JPEG et PNG.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Le build tourne depuis frontend/ (comme pngSize de nouveautes.astro) : import.meta.url
// désigne alors le module empaqueté dans dist/, pas src/lib/.
const PUBLIC = join(process.cwd(), 'public');

/** @type {Map<string, { width: number, height: number }>} */
const cache = new Map();

// Marqueurs JPEG sans longueur : SOI (D8), TEM (01), RST0 à RST7 (D0 à D7).
const isStandalone = (m) => m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7);
// SOF0 à SOF15 (C0 à CF), hors DHT (C4), JPG (C8) et DAC (CC) : portent hauteur puis largeur.
const isFrameStart = (m) => m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;

/** @param {Buffer} buf @returns {{ width: number, height: number } | null} */
function jpegSize(buf) {
  let i = 2;
  while (i + 9 < buf.length) {
    const marker = buf[i + 1];
    if (buf[i] !== 0xff || marker === 0xff) i += 1; // octet de bourrage
    else if (isStandalone(marker)) i += 2;
    else if (isFrameStart(marker)) return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
    else i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}

/**
 * Dimensions d'un JPEG ou d'un PNG (contenu du fichier), ou null si le format n'est pas reconnu.
 * @param {Buffer} buf @returns {{ width: number, height: number } | null}
 */
export function sizeOfBuffer(buf) {
  if (buf.length >= 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) return jpegSize(buf);
  return null;
}

/**
 * Dimensions de l'image servie à `src` (chemin absolu du site, ex. « /species/x.jpg »).
 * Le build échoue sur une image absente ou illisible : une <img> sans dimensions
 * redécalerait la page, mieux vaut le savoir avant la mise en ligne.
 * @param {string} src @returns {{ width: number, height: number }}
 */
export function imageSize(src) {
  const hit = cache.get(src);
  if (hit) return hit;
  if (!src.startsWith('/') || src.startsWith('//')) throw new Error(`imageSize : ${src} n'est pas une image du site (chemin /… attendu)`);
  const size = sizeOfBuffer(readFileSync(join(PUBLIC, decodeURIComponent(src.slice(1)))));
  if (!size || !size.width || !size.height) throw new Error(`imageSize : dimensions illisibles pour ${src}`);
  cache.set(src, size);
  return size;
}
