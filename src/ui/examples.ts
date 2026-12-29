/** The examples in empty text fields: another story each time a form opens, none when switched off in Settings. */
import { EXAMPLES, type Story } from '../i18n/examples';
import { lang, t, type TextKey } from '../i18n/index';
import { ui } from '../store/state';

let story = -1;
let row = 0; // list rows take the story's items in turn

// Before a form is drawn: any story but the one shown last.
export function nextStory() {
  const n = EXAMPLES[lang].length;
  story = story < 0 ? Math.floor(Math.random() * n) : (story + 1 + Math.floor(Math.random() * (n - 1))) % n;
  row = 0;
}
const now = (): Story => {
  if (story < 0) nextStory();
  return EXAMPLES[lang][story];
};

type Field = Exclude<keyof Story, 'items'>;

// The words alone, for a field whose label they answer.
export const example = (field: Field) => (ui.examples ? now()[field] : '');
// "e.g. …", for a name or a word.
export const eg = (field: Field) => (ui.examples ? t('f.eg', { example: now()[field] }) : '');
// What to write there, which stays when the examples are off, then an example of it.
export const hintEg = (hint: TextKey, field: Field) =>
  ui.examples ? t('f.hintEg', { hint: t(hint), example: now()[field] }) : t(hint);
export const egItem = () => (ui.examples ? t('f.eg', { example: now().items[row++ % now().items.length] }) : '');
