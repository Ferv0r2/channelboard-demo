import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { decodeBytes } from '../src/domain/csv';
import { parseExport, type ParsedExport } from '../src/domain/parsers';
import { SAMPLE_FILES, type SampleFile } from '../src/demo/seed';

export function sampleText(id: SampleFile['id']): string {
  const file = SAMPLE_FILES.find((s) => s.id === id)!;
  const bytes = readFileSync(fileURLToPath(new URL(`../public/samples/${file.fileName}`, import.meta.url)));
  return decodeBytes(new Uint8Array(bytes)).text;
}

export function parseSample(id: SampleFile['id']): ParsedExport {
  const result = parseExport(sampleText(id));
  if (!result.ok) throw new Error(result.error);
  return result;
}
