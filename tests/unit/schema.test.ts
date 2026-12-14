import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { defaults, limits } from '../../src/core/config.js';

it('keeps configuration defaults and ranges aligned with the editor schema', () => {
  const schema = JSON.parse(readFileSync('repolens.schema.json', 'utf8'));
  expect(Object.keys(schema.properties).sort()).toEqual(
    ['$schema', ...Object.keys(defaults)].sort(),
  );
  for (const [key, value] of Object.entries(defaults))
    expect(schema.properties[key].default).toEqual(value);
  for (const [key, [minimum, maximum]] of Object.entries(limits))
    expect(schema.properties[key]).toMatchObject({ minimum, maximum });
});
