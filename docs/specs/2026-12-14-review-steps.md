# Review steps that turn green and fold (draft, waiting for the owner: Q-021)

## What

The owner asked: "Make reviews more user friendly: steps are marked green and collapse as they are
done." (The second half, a finished period shown green, is built: `headHtml(…, done)`.)

Each numbered step of the weekly, monthly and yearly review can be done. A done step's number turns
into a green tick and the step folds to its title; tapping the title opens it again. The next step
that is not done stays open. Finish works as before, whether or not every step is done.

When is a step done? Two readings (Q-021):

1. **The person says so** (recommended): a small "Done" button ends every step. Predictable, and it
   works the same for steps that only show something (The month, Is it working?) and for text.
2. **The app decides**: done when what it asks is done (every state measured, nothing left to fix,
   both text boxes filled, the one thing chosen, every goal or vision has a choice). Steps that only
   show something would need a button anyway, and a step can fold before it was read (What you did
   with nothing forgotten would open folded).

## Data

Which steps are done: `reviewSteps.<period>` in `prefs` (this device, this user), a list of step
numbers, beside the text draft. Cleared with the draft on Finish. A finished review shows every
step green and folded. No change to stored reviews, sync, export or backup.

## Modules

- `views/review-frame.ts`: `sectionHtml` takes the period and whether the step is done; the store
  of done steps; a finished review counts all done.
- `views/review.ts`: the Done button and the folded title's click.
- `views/review-week.ts`, `review-month.ts`, `review-year.ts`: pass the period (no rules of their own
  under reading 1).
- `styles/review.css`: the green tick on the number, the folded step.
- `i18n/en.ts`, `sl.ts`: the button text; the Guide's review article.

## Tests (page tests, `tests/browser/review.week.js` and `review.month.js`)

- Done folds the step to its title with a green tick; the title opens it again; the others stay open.
- Done steps are kept when the view is left and opened again (same period), not for another period.
- Finish clears them; the finished review shows every step done.
- Keyboard: the folded title is a button with `aria-expanded`.
