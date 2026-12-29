import { expect, test } from 'vitest';
import { EXAMPLES, type Story } from './examples';

const ONE_LINE: (keyof Story)[] = ['goal', 'metric', 'unit', 'state', 'activity', 'reward', 'list', 'vision', 'area'];

test('both languages tell the same number of stories, with a text in every field', () => {
  expect(EXAMPLES.sl).toHaveLength(EXAMPLES.en.length);
  expect(EXAMPLES.en.length).toBeGreaterThanOrEqual(20);
  const keys = Object.keys(EXAMPLES.en[0]);
  for (const story of [...EXAMPLES.en, ...EXAMPLES.sl]) {
    expect(Object.keys(story)).toEqual(keys);
    expect(story.items).toHaveLength(4);
    for (const text of Object.values(story).flat()) expect(text.trim()).toBe(text || 'a text');
  }
});

test('one-line examples fit a phone, paragraphs stay short', () => {
  for (const story of [...EXAMPLES.en, ...EXAMPLES.sl])
    for (const [key, value] of Object.entries(story))
      for (const text of [value].flat())
        expect([text, text.length <= (ONE_LINE.includes(key as keyof Story) ? 42 : 90)]).toEqual([text, true]);
});

test('no goal, vision or activity appears twice', () => {
  for (const stories of Object.values(EXAMPLES))
    for (const key of ['goal', 'vision', 'activity', 'list', 'state', 'obstacle'] as const)
      expect(new Set(stories.map(s => s[key])).size).toBe(stories.length);
});
