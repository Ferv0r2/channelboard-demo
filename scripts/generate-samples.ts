import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SAMPLE_FILES, buildSampleTexts } from '../src/demo/seed';

const dir = fileURLToPath(new URL('../public/samples/', import.meta.url));
const texts = buildSampleTexts();
for (const s of SAMPLE_FILES) {
  writeFileSync(dir + s.fileName, texts[s.id]);
  console.log(`wrote public/samples/${s.fileName}`);
}
