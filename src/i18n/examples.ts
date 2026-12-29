/** Examples for empty text fields: the shape of a story, and the stories of each language. */
import { examplesEn } from './examples.en';
import { examplesSl } from './examples.sl';
import type { Lang } from './index';

// One plan told through the forms' fields. A sentence that follows "For example:" starts in lower
// case where it continues the label, and every text is short enough for a phone.
export interface Story {
  goal: string;
  specific: string;
  metric: string;
  unit: string;
  obstacle: string;
  ifThen: string;
  relevant: string;
  cost: string;
  state: string;
  stateDesc: string;
  activity: string;
  details: string;
  reward: string; // follows "After I do it, I…"
  list: string;
  items: string[]; // of the list, one per row
  vision: string;
  visionDesc: string;
  avoid: string;
  area: string; // of a vision, or a goal's category
  note: string; // on a measurement
}

export const EXAMPLES: Record<Lang, Story[]> = { en: examplesEn, sl: examplesSl };
