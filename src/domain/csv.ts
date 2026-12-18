export interface CsvRecord {
  cells: string[];
  /** 1-based line where the record starts in the source file. */
  line: number;
}

export interface DecodedText {
  text: string;
  encoding: string;
}

/** Channel exports arrive as UTF-8 with or without a BOM, UTF-16LE from spreadsheet "Unicode text", or Windows-1252. */
export function decodeBytes(bytes: Uint8Array): DecodedText {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'UTF-8 (BOM)' };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), encoding: 'UTF-16LE' };
  }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'UTF-8' };
  } catch {
    return { text: new TextDecoder('windows-1252').decode(bytes), encoding: 'Windows-1252' };
  }
}

/**
 * RFC 4180 tokenizer that keeps line numbers, so row errors can point at the
 * line a person sees in a text editor. Tabs win over commas when the head of
 * the file has more of them.
 */
export function parseCsv(input: string): CsvRecord[] {
  const text = input.replace(/^﻿/, '');
  const head = text.slice(0, 4000);
  const delimiter = (head.match(/\t/g)?.length ?? 0) > (head.match(/,/g)?.length ?? 0) ? '\t' : ',';
  const records: CsvRecord[] = [];
  let cells: string[] = [];
  let field = '';
  let quoted = false;
  let line = 1;
  let start = 1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else {
        if (c === '\n') line++;
        field += c;
      }
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      cells.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      cells.push(field);
      records.push({ cells, line: start });
      cells = [];
      field = '';
      line++;
      start = line;
    } else field += c;
  }
  if (field !== '' || cells.length) {
    cells.push(field);
    records.push({ cells, line: start });
  }
  return records;
}

export const quoteCell = (v: string | number): string => `"${String(v).replace(/"/g, '""')}"`;

/** Quote only when the value needs it. */
export const csvCell = (v: string | number): string => (/[\s,"]/.test(String(v)) ? quoteCell(v) : String(v));

export const toCsv = (rows: (string | number)[][]): string =>
  '﻿' + rows.map((r) => r.map((v) => (/[",\r\n]/.test(String(v)) ? quoteCell(v) : String(v))).join(',')).join('\r\n');
