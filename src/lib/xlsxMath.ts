// Excel stores equations as floating drawings, not as cell values, so a normal sheet reader
// sees an empty cell. This finds the equations of the first sheet and the cell each one sits on.

import { findOMath, ommlToTex } from './ommlToTex';

export interface SheetEquation { row: number; col: number; tex: string }
export interface SheetMath { equations: SheetEquation[]; /** 0-based rows holding a plain picture */ pictureRows: number[] }

const NONE: SheetMath = { equations: [], pictureRows: [] };
const MAX_XML = 20 * 1024 * 1024;

/** Reads the named text entries of a zip file (xlsx) with the browser's own decompressor. */
async function readZip(buffer: ArrayBuffer): Promise<(path: string) => Promise<string | null>> {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip');
  const files = new Map<string, { method: number; size: number; full: number; at: number }>();
  let p = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    const nameLength = view.getUint16(p + 28, true);
    files.set(new TextDecoder().decode(new Uint8Array(buffer, p + 46, nameLength)), {
      method: view.getUint16(p + 10, true),
      size: view.getUint32(p + 20, true),
      full: view.getUint32(p + 24, true),
      at: view.getUint32(p + 42, true),
    });
    p += 46 + nameLength + view.getUint16(p + 30, true) + view.getUint16(p + 32, true);
  }
  return async (path) => {
    const f = files.get(path);
    if (!f || f.full > MAX_XML) return null;
    const start = f.at + 30 + view.getUint16(f.at + 26, true) + view.getUint16(f.at + 28, true);
    const bytes = new Uint8Array(buffer, start, f.size);
    if (f.method === 0) return new TextDecoder().decode(bytes);
    const stream = new Response(bytes).body!.pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  };
}

const parse = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml');
const tags = (root: Document | Element, local: string) => Array.from(root.getElementsByTagNameNS('*', local));

/** Follows a relationship file and returns the absolute path of a target. */
function target(rels: Document, base: string, match: (r: Element) => boolean): string | null {
  const t = tags(rels, 'Relationship').find(match)?.getAttribute('Target');
  if (!t) return null;
  return new URL(t, `http://x/${base}`).pathname.slice(1);
}

const relsOf = (path: string) => path.replace(/([^/]+)$/, '_rels/$1.rels');

export async function readSheetMath(file: Blob): Promise<SheetMath> {
  if (typeof DecompressionStream === 'undefined') return NONE;
  const read = await readZip(await file.arrayBuffer());
  const [book, bookRels] = await Promise.all([read('xl/workbook.xml'), read('xl/_rels/workbook.xml.rels')]);
  if (!book || !bookRels) return NONE;
  const first = tags(parse(book), 'sheet')[0];
  const id = first && Array.from(first.attributes).find((a) => a.localName === 'id')?.value;
  const sheet = id && target(parse(bookRels), 'xl/workbook.xml', (r) => r.getAttribute('Id') === id);
  const sheetRels = sheet && (await read(relsOf(sheet)));
  if (!sheet || !sheetRels) return NONE;
  const drawing = target(parse(sheetRels), sheet, (r) => /\/drawing$/.test(r.getAttribute('Type') || ''));
  const drawingXml = drawing && (await read(drawing));
  if (!drawingXml) return NONE;

  const equations: SheetEquation[] = [];
  const pictureRows = new Set<number>();
  for (const anchor of [...tags(parse(drawingXml), 'twoCellAnchor'), ...tags(parse(drawingXml), 'oneCellAnchor')]) {
    const from = tags(anchor, 'from')[0];
    if (!from) continue;
    const row = Number(tags(from, 'row')[0]?.textContent);
    const col = Number(tags(from, 'col')[0]?.textContent);
    if (!Number.isInteger(row) || !Number.isInteger(col)) continue;
    const found = findOMath(anchor).map(ommlToTex).filter(Boolean);
    if (found.length) equations.push(...found.map((tex) => ({ row, col, tex })));
    else if (tags(anchor, 'pic').length) pictureRows.add(row);
  }
  return { equations, pictureRows: [...pictureRows].sort((a, b) => a - b) };
}
