/** Page tests: dragging the selected timeline bar to move its dates, and a grip to move one end. */
suite(async () => {
  await step('timeline: dragging the selected bar moves its dates; a grip moves one end', async () => {
    fresh('Drag dates');
    const now = today();
    const g = mk('goal', { title: 'Goal', startDate: addDays(now, -10), deadline: addDays(now, 20) });
    const a = mk('activity', { title: 'Act', startDate: now, dueDate: addDays(now, 5) });
    const m = mk('activity', { title: 'Milestone', dueDate: addDays(now, 8) });
    const r = mk('activity', { title: 'Routine', startDate: now, repeat: { every: 1, unit: 'day', count: 5 } });
    r.dueDate = lastOccurrence(r, 5);
    rel(a, g, 'contributes');
    rel(m, g, 'contributes');
    save();
    ui.tlPx = TL.ZOOM.week;
    ui.tlDeps = true;
    setView('timeline');
    const px = ui.tlPx;
    // Selected with its dates open for changing, as a click on its bar does.
    const sel = id => {
      ui.mapSelected = ui.tlDates = id;
      ui.mapRel = null;
      render();
    };
    const row = id => $(`[data-tl-node="${id}"]`);
    const mouse = (type, el, x, y = 100) =>
      el.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 3,
          pointerType: 'mouse',
          button: 0,
          clientX: x,
          clientY: y,
        }),
      );
    const touch = (type, el, x, y = 100) =>
      el.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 4,
          pointerType: 'touch',
          clientX: x,
          clientY: y,
        }),
      );
    const click = el => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    // A single click, not read as the second of a double-click.
    const click1 = el => {
      lastNodeClick = { id: null, t: 0 };
      click(el);
    };
    const wait = ms => new Promise(res => setTimeout(res, ms));
    const drag = (el, days, steps = 3) => {
      mouse('pointerdown', el, 400);
      for (let k = 1; k <= steps; k++) mouse('pointermove', document, 400 + (days * px * k) / steps);
      mouse('pointerup', document, 400 + days * px);
      click(el);
    };

    // Only the selected item can be dragged, and only once its bar (not just its row) was clicked.
    assert(!$('[data-tl-drag]'), 'nothing selected: nothing to drag');
    click1(row(a.id).querySelector('.tl-label'));
    assert(ui.mapSelected === a.id && row(a.id).classList.contains('selected'), 'a click on the row selects it');
    assert(!$('[data-tl-drag]') && !$('.tl-grip'), 'but offers no dates to drag');
    assert(
      viewEl.textContent.includes(t('tl.datesHint')) && !viewEl.textContent.includes(t('tl.dragHint')),
      'the hint says to tap the bar',
    );
    click1(row(a.id).querySelector('.tl-bar'));
    assert(ui.mapSelected === a.id && ui.tlDates === a.id, 'a click on its bar keeps it selected, now with its dates');
    assert(
      row(a.id).querySelector('.tl-bar.tl-drag') && row(a.id).querySelectorAll('.tl-grip').length === 2,
      'grips appear',
    );
    click1(row(a.id).querySelector('.tl-grip'));
    assert(!ui.mapSelected && !ui.tlDates, 'a grip is part of the bar: a second click there deselects');
    click1(row(a.id).querySelector('.tl-bar'));
    click1(row(a.id).querySelector('.tl-label'));
    assert(ui.mapSelected === a.id && !ui.tlDates && !$('.tl-grip'), 'a click on the row goes back to selecting only');
    click1(row(a.id).querySelector('.tl-bar'));
    click(row(a.id).querySelector('.tl-bar'));
    assert(modal.open, 'a double-click on the bar still edits');
    modal.close();
    ui.mapSelected = ui.tlDates = a.id;
    render();
    click1(row(a.id).querySelector('.tl-bar'));
    assert(!ui.mapSelected && !ui.tlDates, 'a second click on the bar deselects');
    click1(row(m.id).querySelector('.tl-milestone'));
    assert(ui.tlDates === m.id && row(m.id).querySelector('.tl-milestone.tl-drag'), 'a milestone counts as its bar');
    // Selected another way (the menu, Show in): selecting only.
    ui.mapSelected = null;
    render();
    runCtxAction('highlight', a.id);
    assert(ui.mapSelected === a.id && !$('[data-tl-drag]'), 'highlighting from the menu: no dates');
    // On a touch screen, a long-press on the bar of a row that is only selected opens the menu.
    touch('pointerdown', row(a.id).querySelector('.tl-bar'), 400);
    await wait(LONG_PRESS_MS + 80);
    touch('pointerup', document, 400);
    assert(
      !ctxMenu.hidden && !$('.tl-scroll').classList.contains('tl-dragging'),
      'long-press on a selected row: the menu, not a drag',
    );
    closeCtxMenu();
    await wait(20);
    sel(a.id);
    assert(
      row(a.id).querySelector('.tl-bar.tl-drag') && row(a.id).querySelectorAll('.tl-grip').length === 2,
      'the selected bar and its two grips',
    );
    assert(viewEl.textContent.includes(t('tl.dragHint')), 'the hint says how');

    // Moving the whole bar: the view follows during the drag, before it is let go.
    const left0 = parseFloat(row(a.id).querySelector('.tl-bar').style.left);
    mouse('pointerdown', row(a.id).querySelector('.tl-bar'), 400);
    mouse('pointermove', document, 402);
    eq(a.startDate, now, 'a 2px wobble does not drag');
    mouse('pointermove', document, 400 + 3 * px + 3);
    eq(parseFloat(row(a.id).querySelector('.tl-bar').style.left), left0 + 3 * px, 'the bar follows at once');
    eq(
      $('.tl-drag-tip').textContent,
      `${fmtDate(addDays(now, 3))} – ${fmtDate(addDays(now, 8))}`,
      'its dates follow at once',
    );
    eq(a.startDate, now, 'not saved until let go');
    eq(
      $('.tl-drag-tip')?.textContent,
      `${fmtDate(addDays(now, 3))} – ${fmtDate(addDays(now, 8))}`,
      'a label above shows the new dates',
    );
    const tipR = $('.tl-drag-tip').getBoundingClientRect(),
      barR = row(a.id).querySelector('.tl-bar').getBoundingClientRect();
    assert(tipR.bottom <= barR.top && tipR.width > 0, 'the label sits above the bar');
    mouse('pointerup', document, 400 + 3 * px + 3);
    click(row(a.id));
    eq([a.startDate, a.dueDate], [addDays(now, 3), addDays(now, 8)], 'moved by three days');
    eq(ui.mapSelected, a.id, 'still selected after the drag');
    assert(
      JSON.parse(localStorage.getItem(planKey(plans.current))).activities.find(x => x.id === a.id).startDate ===
        addDays(now, 3),
      'saved',
    );
    assert(row(a.id).querySelector('.tl-bar.tl-drag'), 'redrawn and still draggable');

    assert(!$('.tl-drag-tip'), 'the label goes when the bar is let go');
    // A grip changes one end only, and never past the other end; the label names that date.
    mouse('pointerdown', row(a.id).querySelector('[data-tl-edge="end"]'), 400);
    mouse('pointermove', document, 400 + 6);
    eq(
      $('.tl-drag-tip')?.textContent,
      `${t('f.dueDate')}: ${fmtDate(addDays(now, 8))}`,
      'the label shows from the start of the drag',
    );
    mouse('pointermove', document, 400 + 2 * px);
    eq(
      $('.tl-drag-tip').textContent,
      `${t('f.dueDate')}: ${fmtDate(addDays(now, 10))}`,
      'end grip: the label names the due date',
    );
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    mouse('pointerup', document, 400 + 2 * px);
    assert(!$('.tl-drag-tip') && a.dueDate === addDays(now, 8), 'Esc removes the label and keeps the date');
    drag(row(a.id).querySelector('[data-tl-edge="end"]'), 4);
    eq([a.startDate, a.dueDate], [addDays(now, 3), addDays(now, 12)], 'end grip: due date only');
    drag(row(a.id).querySelector('[data-tl-edge="start"]'), -2);
    eq([a.startDate, a.dueDate], [addDays(now, 1), addDays(now, 12)], 'start grip: start date only');
    drag(row(a.id).querySelector('[data-tl-edge="end"]'), -30);
    eq([a.startDate, a.dueDate], [addDays(now, 1), addDays(now, 1)], 'an activity can shrink to one day');
    // A goal's deadline stays after its start.
    sel(g.id);
    drag(row(g.id).querySelector('[data-tl-edge="start"]'), 60);
    eq([g.startDate, g.deadline], [addDays(now, 19), addDays(now, 20)], 'a goal keeps its start before the deadline');
    mouse('pointerdown', row(g.id).querySelector('[data-tl-edge="end"]'), 400);
    mouse('pointermove', document, 400 + px);
    eq(
      $('.tl-drag-tip').textContent,
      `${t('f.deadline')}: ${fmtDate(addDays(now, 21))}`,
      'the end of a goal is its deadline',
    );
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    mouse('pointerup', document, 400 + px);

    // Esc puts it back.
    sel(a.id);
    mouse('pointerdown', row(a.id).querySelector('.tl-bar'), 400);
    mouse('pointermove', document, 400 + 5 * px);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    mouse('pointerup', document, 400 + 5 * px);
    click(row(a.id));
    eq(a.startDate, addDays(now, 1), 'Esc: not moved');
    assert(row(a.id).getAttribute('aria-label').includes('Tomorrow – tomorrow'), 'Esc: drawn where it was');
    eq(ui.mapSelected, a.id, 'Esc during a drag keeps the selection');

    // A plain click on the selected bar still deselects it, and nothing moves.
    const before = JSON.stringify(a);
    mouse('pointerdown', row(a.id).querySelector('.tl-bar'), 400);
    mouse('pointerup', document, 400);
    click1(row(a.id).querySelector('.tl-bar'));
    eq(ui.mapSelected, null, 'a click deselects');
    eq(JSON.stringify(a), before, 'a click changes nothing');

    // A milestone (one date) moves that date.
    sel(m.id);
    assert(
      row(m.id).querySelector('.tl-milestone.tl-drag') && !row(m.id).querySelector('.tl-grip'),
      'a milestone moves whole',
    );
    drag(row(m.id).querySelector('.tl-milestone'), -2);
    eq([m.startDate || '', m.dueDate], ['', addDays(now, 6)], 'the milestone moved, no start date added');

    // A routine that runs a set number of times only moves; its end follows its start.
    sel(r.id);
    assert(
      !row(r.id).querySelector('.tl-grip') && viewEl.textContent.includes(t('tl.dragHintMove')),
      'no grips on a counted routine',
    );
    drag(row(r.id).querySelector('.tl-bar'), 2);
    eq([r.startDate, r.dueDate], [addDays(now, 2), addDays(now, 6)], 'the routine moved with its end');

    // The drag stops at the ends of the timeline as drawn.
    sel(a.id);
    const to = Number($('.tl-scroll').dataset.to);
    drag(row(a.id).querySelector('.tl-bar'), 5000);
    eq(a.dueDate, dayStr(to), 'stops at the end of the timeline');

    // Unselected bars pan as before.
    ui.mapSelected = null;
    render();
    const scroll = $('.main');
    $('.tl-scroll').setPointerCapture = () => {}; // a synthetic pointer cannot be captured
    scroll.scrollLeft = (scroll.scrollWidth - scroll.clientWidth) / 2;
    const sl = scroll.scrollLeft;
    mouse('pointerdown', row(g.id).querySelector('.tl-bar'), 400);
    mouse('pointermove', document, 300);
    mouse('pointerup', document, 300);
    assert(scroll.scrollLeft !== sl, 'an unselected bar pans the timeline');
    eq(g.deadline, addDays(now, 20), 'and keeps its dates');

    // Touch: moving before the long-press is up scrolls (no drag); after it, the bar drags.
    sel(a.id);
    const start = a.startDate;
    touch('pointerdown', row(a.id).querySelector('.tl-bar'), 400);
    touch('pointermove', document, 400 + 3 * px);
    await wait(LONG_PRESS_MS + 80);
    touch('pointermove', document, 400 + 6 * px);
    touch('pointerup', document, 400 + 6 * px);
    eq(a.startDate, start, 'a swipe does not drag');
    assert(ctxMenu.hidden, 'nor open the menu');
    touch('pointerdown', row(a.id).querySelector('.tl-bar'), 400);
    await wait(LONG_PRESS_MS + 80);
    assert($('.tl-scroll').classList.contains('tl-dragging') && ctxMenu.hidden, 'a long-press picks the bar up');
    const tm = new TouchEvent('touchmove', { bubbles: true, cancelable: true });
    row(a.id).querySelector('.tl-bar').dispatchEvent(tm);
    assert(tm.defaultPrevented, 'and the page does not scroll');
    touch('pointermove', document, 400 - 2 * px);
    touch('pointerup', document, 400 - 2 * px);
    eq(a.startDate, addDays(start, -2), 'long-press and drag moves the dates');
    eq(ui.mapSelected, a.id, 'still selected');
    assert(!$('.tl-scroll').classList.contains('tl-dragging'), 'put down');
    // A long-press let go without moving opens the menu, as elsewhere.
    touch('pointerdown', row(a.id).querySelector('[data-tl-edge="end"]'), 400);
    await wait(LONG_PRESS_MS + 80);
    touch('pointerup', document, 400);
    assert(!ctxMenu.hidden && ctxMenu.dataset.id === a.id, 'a long-press without moving opens the menu');
    eq(ctxMenu.querySelector('.ctx-head strong').title, a.title, 'the menu heading shows the whole title on hover');
    closeCtxMenu();
    eq(a.startDate, addDays(start, -2), 'and changes nothing');
    deletePlan(plans.current);
    return `px=${px}`;
  });

  await step('timeline: the item name beside a short bar does not cover its grips', async () => {
    fresh('Grip under name');
    const now = today();
    const a = mk('activity', {
      title: 'A long activity name beside its bar',
      startDate: addDays(now, 22),
      dueDate: addDays(now, 22),
    });
    // Under two goals, so its name carries the ↻ mark too.
    const g1 = mk('goal', { title: 'G1', startDate: now, deadline: addDays(now, 40) });
    const g2 = mk('goal', { title: 'G2', startDate: now, deadline: addDays(now, 50) });
    rel(a, g1, 'contributes');
    rel(a, g2, 'contributes');
    save();
    ui.tlPx = TL.ZOOM.week;
    setView('timeline');
    ui.mapSelected = ui.tlDates = null;
    render();
    // Not selected, so no grips: the ↻ takes the pointer and its own tooltip names the other goals.
    const mark = $(`[data-tl-node="${a.id}"] .tl-also`);
    mark.scrollIntoView({ block: 'center', inline: 'center' });
    const m = mark.getBoundingClientRect();
    assert(document.elementFromPoint(m.left + m.width / 2, m.top + m.height / 2) === mark, 'the ↻ can be hovered');
    // Selected by its name: no grips are drawn, so the ↻ keeps its tooltip.
    ui.mapSelected = a.id;
    render();
    const named = $(`[data-tl-node="${a.id}"] .tl-also`);
    named.scrollIntoView({ block: 'center', inline: 'center' });
    const nm = named.getBoundingClientRect();
    assert(
      document.elementFromPoint(nm.left + nm.width / 2, nm.top + nm.height / 2) === named,
      'selected without grips: the ↻ can be hovered',
    );
    ui.mapSelected = ui.tlDates = a.id;
    render();
    const node = $(`[data-tl-node="${a.id}"]`);
    const sel = node.querySelector('.tl-also');
    assert(sel, 'the name carries the ↻ mark');
    sel.scrollIntoView({ block: 'center', inline: 'center' });
    const s = sel.getBoundingClientRect();
    assert(
      document.elementFromPoint(s.left + s.width / 2, s.top + s.height / 2) !== sel,
      'selected: presses go through the ↻, which may cover a grip',
    );
    assert(
      // The first of its two rows may sit under either goal; the tooltip names the other one.
      ['G1', 'G2'].some(g => node.querySelector('.tl-bar').title.includes(t('tl.alsoUnder', { goals: g }))),
      'hovering the bar names the other goal',
    );
    const grips = [...node.querySelectorAll('.tl-grip')];
    eq(grips.length, 2, 'two grips');
    // Near the view's right edge the name sticks inside the view, over the bar's end.
    const scroll = $('.tl-scroll'),
      bar = $(`[data-tl-node="${a.id}"] .tl-bar`);
    scroll.scrollLeft = bar.offsetLeft + bar.offsetWidth + 20 - scroll.clientWidth;
    await new Promise(r => setTimeout(r, 20));
    for (const g of grips) {
      const r = g.getBoundingClientRect();
      for (let x = Math.ceil(r.left) + 1; x < r.right - 1; x += 2)
        assert(document.elementFromPoint(x, r.top + r.height / 2) === g, `${g.dataset.tlEdge} grip at x=${x}`);
    }
    deletePlan(plans.current);
  });

  await step('timeline: a bar held at the edge of the screen scrolls the timeline along', async () => {
    fresh('Edge');
    const a = mk('activity', { title: 'Act', startDate: today(), dueDate: d(2) });
    mk('activity', { title: 'Far', startDate: d(300), dueDate: d(310) });
    save();
    ui.tlPx = TL.ZOOM.week;
    ui.mapSelected = ui.tlDates = a.id;
    setView('timeline');
    const box = scrollBox($('.tl-scroll')),
      r = box.getBoundingClientRect();
    box.scrollLeft = 0;
    const mouse = (type, el, x) =>
      el.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId: 5,
          pointerType: 'mouse',
          button: 0,
          clientX: x,
          clientY: 100,
        }),
      );
    const wait = ms => new Promise(res => setTimeout(res, ms));
    const from = r.right - 200;
    mouse('pointerdown', $(`[data-tl-node="${a.id}"] .tl-bar`), from);
    mouse('pointermove', document, from + 10);
    await wait(100);
    eq(box.scrollLeft, 0, 'away from the edge it stays');
    mouse('pointermove', document, r.right - 4);
    await wait(300);
    const moved = box.scrollLeft;
    assert(moved > 50, 'scrolls at the right edge: ' + moved);
    mouse('pointerup', document, r.right - 4);
    const days = dayNum(a.startDate) - dayNum(today());
    assert(days >= Math.floor((196 + moved) / ui.tlPx), `moved past the screen: ${days} days`);
    const at = box.scrollLeft;
    await wait(100);
    eq(box.scrollLeft, at, 'stops once let go');
    deletePlan(plans.current);
  });

  await step("timeline: a press on the selected bar's name, in it or beside it, moves its dates too", async () => {
    fresh('Drag by name');
    const long = mk('activity', { title: 'Long', startDate: d(1), dueDate: d(40) }),
      short = mk('activity', { title: 'Short one with a long name', startDate: d(3), dueDate: d(3) });
    save();
    ui.tlPx = TL.ZOOM.week;
    setView('timeline');
    const at = (el, type, x, y, Ev = PointerEvent) =>
      el.dispatchEvent(
        new Ev(type, {
          bubbles: true,
          cancelable: true,
          detail: 1,
          pointerId: 6,
          pointerType: 'mouse',
          button: 0,
          clientX: x,
          clientY: y,
        }),
      );
    for (const [a, inside] of [
      [long, true],
      [short, false],
    ]) {
      ui.mapSelected = ui.tlDates = null;
      lastNodeClick = { id: null, t: 0 };
      render();
      const name = () => $(`[data-tl-node="${a.id}"] .tl-title`);
      name().scrollIntoView({ block: 'center', inline: 'center' });
      eq(!!name().closest('.tl-bar-label.in'), inside, `${a.title}: name ${inside ? 'in' : 'beside'} its bar`);
      let r = name().getBoundingClientRect(),
        x = r.left + 4,
        y = r.top + r.height / 2;
      // As the browser sends them: down and up where the press was, then the click.
      const press = (moves = 0) => {
        const el = document.elementFromPoint(x, y);
        at(el, 'pointerdown', x, y);
        for (let k = 1; k <= moves; k++) at(document, 'pointermove', x + k * ui.tlPx, y);
        at(document, 'pointerup', x + moves * ui.tlPx, y);
        at(el, 'click', x + moves * ui.tlPx, y, MouseEvent);
        return new Promise(res => setTimeout(res, 20)); // what the press leaves settles before the next
      };
      await press();
      eq([ui.mapSelected, ui.tlDates], [a.id, a.id], `${a.title}: a click on its name offers its dates`);
      r = name().getBoundingClientRect();
      x = r.left + 4;
      y = r.top + r.height / 2;
      const start = a.startDate,
        box = scrollBox($('.tl-scroll')),
        left = box.scrollLeft;
      await press(3);
      eq([ui.mapSelected, ui.tlDates], [a.id, a.id], `${a.title}: still selected after the drag`);
      eq(box.scrollLeft, left, `${a.title}: the timeline does not pan along`);
      eq(dayNum(a.startDate) - dayNum(start), 3, `${a.title}: dragged by its name, it moves`);
    }
    deletePlan(plans.current);
  });

  await step('timeline: a tap anywhere but an item or a control deselects, the filters bar too', () => {
    fresh('Deselect');
    mk('goal', { title: 'G', category: 'Home', startDate: today(), deadline: d(20) });
    const a = mk('activity', { title: 'Act', startDate: today(), dueDate: d(5) });
    save();
    setView('timeline');
    // As a tap: a press first, then the click.
    const tap = el => {
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, pointerType: 'touch' }));
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    };
    const pick = () => {
      ui.mapSelected = ui.tlDates = a.id;
      render();
    };
    pick();
    tap($('#view .toolbar'));
    eq([ui.mapSelected, ui.tlDates], [null, null], 'the filters bar');
    pick();
    tap($('#view .toolbar select'));
    eq(ui.mapSelected, a.id, 'not a filter itself');
    tap($('#view .sel-desc') || $('#view > p.meta'));
    eq(ui.mapSelected, null, 'below the timeline');
    pick();
    tap(viewEl);
    eq(ui.mapSelected, null, 'the page around it');
    deletePlan(plans.current);
  });
});
