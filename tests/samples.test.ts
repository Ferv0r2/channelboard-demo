import { describe, expect, it } from 'vitest';
import { SAMPLE_FILES, buildSampleTexts } from '../src/demo/seed';
import { sampleText } from './helpers';

describe('shipped sample files', () => {
  it.each(SAMPLE_FILES.map((s) => [s.fileName, s.id] as const))('%s matches the generator (run `pnpm samples` if this fails)', (_name, id) => {
    expect(sampleText(id).replace(/^﻿/, '')).toBe(buildSampleTexts()[id].replace(/^﻿/, ''));
  });
});
