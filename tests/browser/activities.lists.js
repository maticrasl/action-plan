/** Page tests: activities with a list of items: ticking, stamps, order, around the app, two devices, phones. */
suite(async () => {
  await step('lists: items to tick off; all ticked means done', async () => {
    fresh('Lists');
    const g = mk('goal', { title: 'Race', progress: 'activities' });
    save();
    setView('activities');
    openForm('activity', null, { contributes: [g.id] });
    const btns = () => [...modal.querySelectorAll('[data-act-kind]')];
    eq(
      btns()
        .map(b => b.dataset.actKind)
        .join(),
      'once,list,routine,listRoutine',
      'four kinds offered',
    );
    btns()[1].click();
    assert(
      $('#listRows') && $('#f-repeat').value === 'none' && !$('#f-status'),
      'list: items, no status, does not repeat',
    );
    assert(
      !$('#listRows').classList.contains('no-ticks') && !modal.querySelector('[data-field="dueDate"]').hidden,
      'list: ticks and due date shown',
    );
    eq($('#listRows').children.length, 1, 'one empty item to start');
    $('#f-title').value = 'Pack';
    $('#f-startDate').value = dateInput(addDays(today(), 1));
    $('#f-dueDate').value = dateInput(addDays(today(), 5));
    submitForm();
    assert(
      modal.open && modal.querySelector('[data-field="list"]').classList.contains('invalid'),
      'an empty list is not saved',
    );
    eq(db.activities.length, 0, 'nothing saved yet');
    const input = i => $('#listRows').children[i].querySelector('.li-input');
    input(0).value = 'Shoes';
    input(0).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    assert(
      modal.open && $('#listRows').children.length === 2 && document.activeElement === input(1),
      'Enter adds the next item and focuses it',
    );
    assert(
      [...$('#listRows').querySelectorAll('.li-input')].every(i => i.getAttribute('enterkeyhint') === 'enter'),
      'a phone keyboard shows Enter, not Next, on items',
    );
    input(1).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true }),
    );
    eq($('#listRows').children.length, 2, 'Enter that finishes typing in an input method adds nothing');
    input(1).value = 'Gels';
    modal.querySelector('[data-li-add]').click();
    input(2).value = 'Watch';
    modal.querySelector('[data-li-add]').click();
    eq($('#listRows').children.length, 4, 'Add item adds a row');
    $('#listRows').children[1].querySelector('[data-li-del]').click();
    eq(
      [...$('#listRows').querySelectorAll('.li-input')].map(i => i.value),
      ['Shoes', 'Watch', ''],
      'remove drops the row',
    );
    submitForm();
    const a = db.activities.find(x => x.title === 'Pack');
    assert(a && isList(a) && !isRoutine(a), 'saved as a list');
    eq(
      a.list.map(i => i.text),
      ['Shoes', 'Watch'],
      'empty rows left out',
    );
    assert(
      a.list.every(i => safeId(i.id) && !i.done),
      'items have ids, none done',
    );
    eq(a.status, 'todo', 'starts to do (its start is tomorrow)');
    eq(
      relsFrom(a.id, 'contributes').map(r => r.to),
      [g.id],
      'linked to the goal',
    );
    // On the card: tick one, then the other.
    toggleListDone(a.id); // ticked items shown, as these checks expect
    render();
    // Items by their place in the list (ticked ones are shown last).
    const tick = i => document.querySelector(`.card.activity [data-li-tick="${a.id}"][data-li="${a.list[i].id}"]`);
    assert(tick(0) && tick(0).getAttribute('aria-checked') === 'false', 'items on the card');
    assert(
      document
        .querySelector(`.card.activity[data-open="${a.id}"]`)
        .textContent.includes(t('list.done', { done: 0, total: 2 })),
      'card shows 0/2 done',
    );
    tick(0).click();
    assert(!modal.open, 'ticking does not open the form');
    assert(a.list[0].done && a.status === 'doing', 'one ticked: in progress');
    eq(goalProgress(g), 0, 'goal not done yet');
    tick(1).click();
    eq(a.status, 'done', 'all ticked: done');
    eq(goalProgress(g), 100, 'goal counts it done');
    eq($('#toast').textContent, t('list.complete', { name: 'Pack' }), 'says it is done');
    tick(1).click();
    eq(a.status, 'doing', 'unticking one: back in progress');
    // The form keeps ids and ticks; ticking all there completes it too.
    const ids = a.list.map(i => i.id);
    openForm('activity', a.id);
    assert(!btns().length && $('#listRows').children.length === 2, 'editing opens the list');
    eq(
      [...$('#listRows').children].map(r => r.dataset.liRow),
      [ids[1], ids[0]],
      'the form lists the ticked item last',
    );
    assert(
      !$('#listRows').children[0].querySelector('.li-check').checked &&
        $('#listRows').children[1].querySelector('.li-check').checked,
      'ticks shown in the form',
    );
    $('#listRows').children[0].querySelector('.li-check').checked = true;
    input(0).value = 'GPS watch';
    submitForm();
    eq(a.list.map(i => i.id).sort(), [...ids].sort(), 'ids kept');
    eq(a.list.find(i => i.id === ids[1]).text, 'GPS watch', 'renamed');
    eq(a.status, 'done', 'all ticked in the form: done');
    // Blocked lists still finish, with the usual warning.
    const pre = mk('activity', { title: 'Register', status: 'todo' });
    rel(a, pre, 'depends');
    a.list[0].done = false;
    a.status = 'doing';
    save();
    render();
    tick(0).click();
    eq($('#toast').textContent, t('acts.notDone', { name: 'Register' }), 'warns about what it waits for');
    // On the overview row: a count.
    assert(activityRow(a).includes('>2/2<'), 'row shows the count');
    // Import: bad items dropped, bad lists removed.
    const d = normalize({
      activities: [
        { id: 'x1', title: 'L', list: [{ id: 'ok', text: 'a' }, { id: '<b>', text: 'x' }, { id: 'n', text: 3 }, null] },
        { id: 'x2', title: 'M', list: 'nope' },
      ],
    });
    eq(
      d.activities[0].list.map(i => i.id),
      ['ok'],
      'unsafe items dropped',
    );
    assert(!('list' in d.activities[1]), 'a list that is not an array is dropped');
    // Resetting progress unticks every item.
    const r = resetProgress(db);
    assert(
      r.activities.find(x => x.id === a.id).list.every(i => !i.done),
      'reset unticks items',
    );
    // Wording in Slovenian.
    changeLanguage('sl');
    openForm('activity');
    eq(btns()[1].querySelector('strong').textContent, I18N.sl.strings['f.actKind.list'], 'Slovenian kind');
    btns()[1].click();
    eq(
      modal.querySelector('[data-li-add]').textContent.trim(),
      '+ ' + I18N.sl.strings['list.add'],
      'Slovenian add button',
    );
    modal.close();
    changeLanguage('en');
  });
  await step('lists: ticks and edits stamp only the items they change', async () => {
    fresh('List times');
    const a = mk('activity', {
      title: 'Pack',
      status: 'todo',
      startDate: addDays(today(), 1),
      dueDate: addDays(today(), 4),
      list: [
        { id: 'p', text: 'Pins', done: false, at: '2000-01-01' },
        { id: 'q', text: 'Cap', done: false, at: '2000-01-01' },
        { id: 'r', text: 'Bib', done: false, at: '2000-01-01' },
      ],
    });
    save();
    setView('activities');
    document.querySelector(`[data-li-tick="${a.id}"][data-li="p"]`).click();
    assert(a.list[0].at > '2000-01-01' && a.list[1].at === '2000-01-01', 'a tick stamps that item only');
    openForm('activity', a.id);
    const rows = () => $('#listRows').children,
      row = id => $(`#listRows [data-li-row="${id}"]`);
    row('q').querySelector('.li-input').value = 'Cap and gloves';
    row('r').querySelector('[data-li-del]').click();
    modal.querySelector('[data-li-add]').click();
    eq(rows()[1].dataset.liRow, '', 'a new item goes above the ticked ones');
    rows()[1].querySelector('.li-input').value = 'Socks';
    submitForm();
    eq(
      a.list.map(i => i.text),
      ['Cap and gloves', 'Socks', 'Pins'],
      'saved in the order shown, ticked last',
    );
    const by = text => a.list.find(i => i.text === text);
    assert(
      by('Cap and gloves').at > '2000-01-01' && by('Socks').at && safeId(by('Socks').id),
      'renamed and new items stamped',
    );
    eq(a.droppedItems, { r: 1 }, 'removed item remembered');
    const pinsAt = by('Pins').at;
    openForm('activity', a.id);
    submitForm();
    eq(by('Pins').at, pinsAt, 'saving unchanged keeps the times');
    const r = resetProgress(db).activities.find(x => x.id === a.id);
    assert(r.list.every(i => !i.done && !i.at) && !r.droppedItems, 'reset clears ticks, times and removals');
    eq(
      normalize({ activities: [{ id: 'z', title: 'Z', droppedItems: { x: 1 } }] }).activities[0].droppedItems,
      { x: 1 },
      'removals without a list kept on import (Q-020): a later list must not get them back',
    );
  });
  await step('lists: ticked items move below the rest, on the card and in the form', () => {
    fresh('Done last');
    const a = mk('activity', {
      title: 'Pack',
      status: 'todo',
      startDate: today(),
      dueDate: addDays(today(), 4),
      list: ['a', 'b', 'c', 'd'].map(id => ({ id, text: id.toUpperCase(), done: false })),
    });
    save();
    setView('activities');
    toggleListDone(a.id); // ticked items shown, as these checks expect
    const shown = () =>
      [...document.querySelectorAll(`.card.activity [data-li-tick="${a.id}"]`)].map(b => b.dataset.li);
    const tick = id => document.querySelector(`[data-li-tick="${a.id}"][data-li="${id}"]`);
    eq(shown(), ['a', 'b', 'c', 'd'], 'in order at first');
    tick('b').click();
    eq(shown(), ['a', 'c', 'd', 'b'], 'ticked one goes to the bottom');
    eq(document.activeElement, tick('b'), 'focus follows the item');
    tick('a').click();
    eq(shown(), ['c', 'd', 'a', 'b'], 'ticked ones keep their own order at the bottom');
    tick('b').click();
    eq(shown(), ['b', 'c', 'd', 'a'], 'unticked goes back to its place among the rest');
    eq(
      a.list.map(i => i.id),
      ['a', 'b', 'c', 'd'],
      'the stored order is unchanged by ticks',
    );
    // A long list: the ticked item moves far down, but the screen stays where it was (no jump to it).
    a.list.push(...Array.from({ length: 80 }, (_, n) => ({ id: 'x' + n, text: 'X' + n, done: false })));
    save();
    render();
    tick('c').scrollIntoView({ block: 'start' });
    const at = tick('b').getBoundingClientRect().top;
    tick('c').click();
    eq(document.activeElement, tick('c'), 'long list: focus follows the item');
    assert(
      tick('c').getBoundingClientRect().top - tick('b').getBoundingClientRect().top > innerHeight,
      'long list: the ticked item went more than a screen down',
    );
    eq(tick('b').getBoundingClientRect().top, at, 'long list: the screen does not move to the ticked item');
    tick('c').click();
    a.list.splice(4);
    save();
    render();
    // In the form: the ticked rows are last; ticking one there moves it down, unticking moves it back up.
    openForm('activity', a.id);
    const rows = () => [...$('#listRows').children].map(r => r.dataset.liRow);
    eq(rows(), ['b', 'c', 'd', 'a'], 'form: ticked last');
    const check = id => $(`#listRows [data-li-row="${id}"] .li-check`);
    check('c').focus();
    check('c').click();
    eq(rows(), ['b', 'd', 'a', 'c'], 'form: ticking moves the row down');
    const toggle = modal.querySelector('[data-li-done-toggle]');
    eq(document.activeElement, toggle, 'form: the ticked row is hidden, so the keyboard waits on Show done');
    toggle.click();
    check('a').focus();
    check('a').click();
    eq(document.activeElement, check('a'), 'form: a row still shown keeps focus on its tick');
    eq(rows(), ['a', 'b', 'd', 'c'], 'form: unticking moves it above the ticked ones');
    modal.querySelector('[data-li-add]').click();
    eq(rows().length, 5, 'added');
    eq(rows()[3], '', 'form: a new item goes above the ticked ones');
    eq(
      document.activeElement,
      $('#listRows').children[3].querySelector('.li-input'),
      'form: Add item puts the cursor in it',
    );
    $('#listRows').children[3].querySelector('.li-input').value = 'E';
    submitForm();
    eq(
      a.list.map(i => i.text),
      ['A', 'B', 'D', 'E', 'C'],
      'saved in the order shown',
    );
    eq(
      a.list.map(i => !!i.done),
      [false, false, false, false, true],
      'ticks saved',
    );
    // A routine list does the same with today's ticks.
    const r = mk('activity', {
      title: 'Morning',
      startDate: addDays(today(), -3),
      dueDate: addDays(today(), 20),
      repeat: { every: 1, unit: 'week', times: 3 },
      checkins: {},
      list: ['x', 'y', 'z'].map(id => ({ id, text: id, done: false })),
    });
    save();
    render();
    const rshown = () => [...document.querySelectorAll(`.rt-items [data-li-tick="${r.id}"]`)].map(b => b.dataset.li);
    tickListItem(r.id, 'x', today());
    eq(rshown(), ['y', 'z', 'x'], 'routine list: today’s ticked item last');
    tickListItem(r.id, 'x', today());
    eq(rshown(), ['x', 'y', 'z'], 'routine list: unticked, back in place');
    deletePlan(plans.current);
  });
  await step('lists: around the app', async () => {
    fresh('Lists around');
    const g = mk('goal', {
      title: 'Race day',
      progress: 'activities',
      startDate: today(),
      deadline: addDays(today(), 20),
    });
    const evil = '<img src=x onerror="window.__xss=1">';
    const a = mk('activity', {
      title: 'Pack',
      status: 'todo',
      startDate: addDays(today(), 1),
      dueDate: addDays(today(), 4),
      list: [
        { id: 'p', text: 'Pins' },
        { id: 'q', text: evil },
        { id: 'r', text: 'Saltsticks' + 'x'.repeat(80) },
      ],
    });
    rel(a, g, 'contributes');
    save();
    // Every view draws it, without errors.
    const before = __errors.length;
    for (const v of ['dashboard', 'goals', 'activities', 'map', 'timeline', 'graphs']) {
      setView(v);
      render();
    }
    eq(__errors.length, before, 'no errors in any view');
    setView('activities');
    // Item text is shown as text.
    assert(!window.__xss && !document.querySelector('.li-ticks img'), 'card: markup in an item is not run');
    assert(
      [...document.querySelectorAll('.li-text')].some(e => e.textContent === evil),
      'card: shown as typed',
    );
    openForm('activity', a.id);
    eq($('#listRows').children[1].querySelector('.li-input').value, evil, 'form: shown as typed');
    assert(!modal.querySelector('.li-rows img'), 'form: markup not run');
    modal.close();
    assert(!activityRow(a).includes('<img'), 'row: nothing unescaped');
    // Search finds a list by its items.
    ui.search = 'saltstick';
    render();
    assert(document.querySelector(`.card.activity[data-open="${a.id}"]`), 'search matches an item');
    ui.search = 'nothing like it';
    render();
    assert(!document.querySelector(`.card.activity[data-open="${a.id}"]`), 'search hides it otherwise');
    ui.search = '';
    render();
    // The keyboard stays on the item ticked, even as the card moves column.
    const tick = id => document.querySelector(`[data-li-tick="${a.id}"][data-li="${id}"]`);
    toggleListDone(a.id); // ticked items shown, as these checks expect
    tick('p').focus();
    tick('p').click();
    eq(document.activeElement, tick('p'), 'focus kept on the ticked item');
    assert(tick('p').closest('.card').querySelector('.check.doing'), 'card now In progress');
    eq(tick('p').getAttribute('aria-checked'), 'true', 'checked state announced');
    // Help mode explains the items.
    setHelp(true);
    const dot = document.querySelector('[data-help-tip="list"]');
    assert(dot && dot.nextElementSibling?.matches('.li-ticks'), 'help dot before the items');
    dot.click();
    eq(
      document.querySelector('.help-pop, .help-tip, [role="tooltip"]')?.textContent,
      t('help.tip.list'),
      'help text shown',
    );
    setHelp(false);
    // Done lists hide with "Hide done"; the circle still moves a list by hand.
    tick('q').click();
    tick('r').click();
    eq(a.status, 'done', 'all ticked: done');
    eq(goalProgress(g), 100, 'goal progress counts it');
    ui.hideDone = true;
    render();
    assert(!document.querySelector(`.card.activity[data-open="${a.id}"]`), 'hidden with Hide done');
    ui.hideDone = false;
    render();
    cycleStatus(a.id);
    eq(a.status, 'todo', 'the circle moves it on by hand');
    tick('p').click();
    assert(
      !a.list[0].done && a.status === 'doing',
      'unticking one of three on a list moved back to To do: the two ticked put it in progress',
    );
    tick('p').click();
    eq(a.status, 'done', 'ticking the last one completes it again');
    openForm('activity', a.id);
    // Title is still required first.
    $('#f-title').value = ' ';
    submitForm();
    assert(modal.querySelector('[data-field="title"].invalid'), 'empty title refused');
    modal.close();
    // Removing every row leaves one empty row to type in; Enter in the middle adds right below.
    openForm('activity', a.id);
    modal.querySelector('[data-li-done-toggle]').click(); // ticked rows shown, as these checks expect
    const rows = () => [...$('#listRows').children];
    // Removing a row moves focus to the next row's remove button – never into its text, which would
    // open the keyboard on a phone.
    const second = rows()[1];
    rows()[0].querySelector('[data-li-del]').click();
    assert(
      document.activeElement === second.querySelector('[data-li-del]') && !document.activeElement.matches('input'),
      'next row’s remove button focused, not its text',
    );
    rows().at(-1).querySelector('[data-li-del]').click();
    assert(
      document.activeElement === rows().at(-1).querySelector('[data-li-del]'),
      'removing the last row focuses the one above',
    );
    while (rows().length > 1) rows()[0].querySelector('[data-li-del]').click();
    rows()[0].querySelector('[data-li-del]').click();
    assert(
      rows().length === 1 &&
        rows()[0].querySelector('.li-input').value === '' &&
        document.activeElement === modal.querySelector('[data-li-add]'),
      'last row removed: a fresh empty one, Add item focused, no text field',
    );
    modal.close();
    openForm('activity', a.id);
    rows()[0]
      .querySelector('.li-input')
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    rows()[1].querySelector('.li-input').value = 'Between';
    submitForm();
    eq(
      a.list.map(i => i.text.slice(0, 10)),
      ['Pins', 'Between', evil.slice(0, 10), 'Saltsticks'],
      'Enter adds below the item',
    );
    eq(a.status, 'doing', 'an unticked item added: back in progress');
    // Saving the form keeps a status set by hand when the ticks do not decide it.
    a.list.forEach(i => (i.done = false));
    a.status = 'doing';
    save();
    openForm('activity', a.id);
    $('#f-description').value = 'Bag by the door';
    submitForm();
    assert(a.status === 'doing' && a.description === 'Bag by the door', 'status kept on save');
    // Export and import keep the list as it is.
    const back = normalize(JSON.parse(JSON.stringify(db))).activities.find(x => x.id === a.id);
    eq(back.list, a.list, 'list survives a round trip');
    // Deleting the list removes it and its links.
    openForm('activity', a.id);
    $('#deleteBtn').click();
    assert(
      !db.activities.some(x => x.id === a.id) && !db.relations.some(r => r.from === a.id),
      'deleted with its links',
    );
  });
  await step('lists: two devices, through the real save path', () => {
    fresh('Two devices');
    const a = mk('activity', {
      title: 'Pack',
      status: 'todo',
      startDate: addDays(today(), 1),
      dueDate: addDays(today(), 4),
      list: [
        { id: 'p', text: 'Pins' },
        { id: 'q', text: 'Cap' },
        { id: 'r', text: 'Bib' },
      ],
    });
    save();
    const other = JSON.parse(JSON.stringify(db));
    // This device: ticks Pins on the card, removes Bib in the form.
    setView('activities');
    document.querySelector(`[data-li-tick="${a.id}"][data-li="p"]`).click();
    openForm('activity', a.id);
    $('#listRows [data-li-row="r"] [data-li-del]').click();
    submitForm();
    // The other device, offline: ticks Cap and adds Gels, a little later.
    const later = new Date(Date.now() + 60000).toISOString();
    const o = other.activities[0];
    o.list[1] = { ...o.list[1], done: true, at: later };
    o.list.push({ id: 'n', text: 'Gels', done: false, at: later });
    o.updatedAt = later;
    const m = mergePlans(db, other).activities.find(x => x.id === a.id);
    eq(
      m.list.map(i => `${i.text}:${i.done ? 'x' : '-'}`).sort(),
      ['Cap:x', 'Gels:-', 'Pins:x'],
      'both ticks kept, Bib stays removed, Gels added',
    );
    eq(m.status, 'doing', 'in progress');
    // Ticking Gels on the merged copy finishes it.
    const m2 = mergePlans(
      { ...emptyDb(), activities: [m] },
      {
        ...emptyDb(),
        activities: [
          {
            ...m,
            updatedAt: new Date(Date.now() + 120000).toISOString(),
            list: m.list.map(i =>
              i.id === 'n' ? { ...i, done: true, at: new Date(Date.now() + 120000).toISOString() } : i,
            ),
          },
        ],
      },
    ).activities[0];
    eq(m2.status, 'done', 'done once the merged list is all ticked');
  });
  await step('lists: marked done with items still open, it stays done after a sync and an edit', () => {
    fresh('Done by hand');
    const a = mk('activity', {
      title: 'Pack',
      status: 'doing',
      startDate: d(-1),
      dueDate: d(2),
      list: [
        { id: 'p', text: 'Pins', done: true },
        { id: 'q', text: 'Cap', done: false },
      ],
    });
    save();
    const drive = clone(db);
    setView('activities');
    cycleStatus(a.id);
    eq(a.status, 'done', 'marked done');
    eq(mergePlans(db, drive).activities[0].status, 'done', 'stays done once synced');
    openForm('activity', a.id);
    $('#f-title').value = 'Pack bags';
    submitForm();
    eq([a.title, a.status], ['Pack bags', 'done'], 'and when its title changes');
    a.list.push({ id: 'r', text: 'Bib', done: false });
    save();
    openForm('activity', a.id);
    $('#listRows [data-li-row="r"] [data-li-del]').click();
    submitForm();
    eq([a.list.length, a.status], [2, 'done'], 'and when an open item is removed');
    // All items removed and a new list made: the other device's old items stay away.
    const old = clone(db);
    openForm('activity', a.id);
    [...$('#listRows').querySelectorAll('.li-input')].forEach(i => (i.value = ''));
    submitForm();
    openForm('activity', a.id);
    clickEl(modal.querySelector('[data-to-list]'));
    $('#listRows .li-input').value = 'Tent';
    submitForm();
    eq(
      mergePlans(db, old).activities[0].list.map(i => i.text),
      ['Tent'],
      'removed items do not come back',
    );
    deletePlan(plans.current);
  });
  await step('lists: a card with long items fits a phone', async () => {
    const a = {
      id: 'ph',
      title: 'Pack',
      status: 'doing',
      dueDate: addDays(today(), 3),
      list: [
        { id: 'a', text: 'Short', done: true },
        { id: 'b', text: 'A'.repeat(120) },
        { id: 'c', text: 'A rather long item that has to wrap over a few lines on a phone screen' },
      ],
    };
    db.activities.push(a);
    toggleListDone('ph'); // ticked items shown, as these checks expect
    const frame = document.createElement('iframe');
    Object.assign(frame.style, {
      width: '390px',
      height: '700px',
      position: 'fixed',
      left: '-9999px',
      top: '0',
      border: '0',
    });
    frame.srcdoc = `<!doctype html><link rel="stylesheet" href="css/styles.css"><body style="margin:0;padding:0 16px">${activityCard(a)}</body>`;
    await new Promise(res => {
      frame.onload = res;
      document.body.append(frame);
    });
    await fontsLoaded(frame.contentDocument);
    const doc = frame.contentDocument,
      card = doc.querySelector('.card').getBoundingClientRect();
    const items = [...doc.querySelectorAll('.li-tick')].map(b => b.getBoundingClientRect());
    assert(
      items.length === 3 && items.every(r => r.left >= card.left && r.right <= card.right + 0.5),
      'items inside the card',
    );
    assert(doc.documentElement.scrollWidth <= 390, `no sideways scroll (${doc.documentElement.scrollWidth})`);
    // Shown as b, c, then the ticked a.
    assert(items[0].height > items[2].height * 2, 'a long item wraps');
    eq(
      [...doc.querySelectorAll('.li-tick')].map(b => b.dataset.li),
      ['b', 'c', 'a'],
      'the ticked item last',
    );
    frame.remove();
    db.activities = db.activities.filter(x => x.id !== 'ph');
  });
  await step('lists: a list and a list routine open on the Overview; items tick there; they stay open', () => {
    fresh('Overview lists');
    const items = () => ['a', 'b'].map(id => ({ id, text: id.toUpperCase(), done: false }));
    const a = mk('activity', { title: 'Pack', status: 'todo', startDate: d(-1), dueDate: d(0), list: items() });
    const r = mk('activity', { title: 'Morning', startDate: d(-3), repeat: { every: 1, unit: 'day' }, list: items() });
    const plain = mk('activity', { title: 'Call', status: 'todo', startDate: d(-1), dueDate: d(0) });
    save();
    setView('dashboard');
    toggleListDone(a.id); // ticked items shown, as these checks expect
    const fold = x => $(`#view [data-li-fold="${x.id}"]`);
    const ticks = x => document.querySelectorAll(`#view [data-li-tick="${x.id}"]`).length;
    assert(fold(a) && fold(r) && !fold(plain), 'a toggle on lists only');
    assert(!ticks(a) && !ticks(r) && fold(a).getAttribute('aria-expanded') === 'false', 'closed at first');
    eq(fold(a).textContent.trim(), t('list.count', { done: 0, total: 2 }), 'the toggle shows the count');
    clickEl(fold(a));
    clickEl(fold(r));
    eq([ticks(a), ticks(r)], [2, 2], 'both open with their items');
    assert(!modal.open, 'the toggle does not open the form');
    clickEl($(`#view [data-li-tick="${a.id}"][data-li="a"]`));
    assert(a.list[0].done && ticks(a) === 2, 'ticked on the Overview, still open after the render');
    clickEl($(`#view [data-li-tick="${r.id}"][data-li="a"]`));
    assert(dayItemsDone(r, today()) === 1, 'a routine item ticked for today');
    clickEl(fold(a));
    assert(!ticks(a) && ticks(r) === 2, 'closes again, the other stays');
    deletePlan(plans.current);
  });
  await step('lists: ticked items hidden on the card and in the form until shown', () => {
    fresh('Hide ticked');
    const a = mk('activity', {
      title: 'Pack',
      status: 'doing',
      startDate: d(-1),
      dueDate: d(2),
      list: [
        { id: 'a', text: 'A', done: true },
        { id: 'b', text: 'B', done: false },
      ],
    });
    const plain = mk('activity', { title: 'Plain', status: 'todo', startDate: d(-1), dueDate: d(2) });
    save();
    setView('activities');
    const shown = () => [...document.querySelectorAll(`.card [data-li-tick="${a.id}"]`)].map(b => b.dataset.li);
    const toggle = () => $(`.card [data-li-show-done="${a.id}"]`);
    eq(shown(), ['b'], 'card: the ticked item is hidden');
    eq(toggle().textContent.trim(), t('list.showDone', { n: 1 }), 'card offers to show it');
    assert(!$(`.card [data-li-show-done="${plain.id}"]`), 'no toggle on a plain activity');
    clickEl(toggle());
    eq(shown(), ['b', 'a'], 'shown after the toggle');
    assert(!modal.open, 'the toggle does not open the form');
    clickEl(toggle());
    eq(shown(), ['b'], 'hidden again');
    clickEl($(`.card [data-li-tick="${a.id}"][data-li="b"]`));
    assert(a.status === 'done' && !shown().length && toggle(), 'ticking the last one hides it too');
    // The form hides ticked rows the same way.
    a.list[1].done = false;
    a.status = 'doing';
    openForm('activity', a.id);
    const visible = () => [...$('#listRows').children].filter(r => r.offsetParent !== null).map(r => r.dataset.liRow);
    const formToggle = () => modal.querySelector('[data-li-done-toggle]');
    eq(visible(), ['b'], 'form: the ticked row is hidden');
    assert(!formToggle().hidden, 'form offers to show it');
    clickEl(formToggle());
    eq(visible(), ['b', 'a'], 'form: shown after the toggle');
    clickEl(formToggle());
    $('#listRows [data-li-row="b"] .li-check').click();
    eq(visible(), [], 'form: a row ticked there hides');
    eq(formToggle().textContent.trim(), t('list.showDone', { n: 2 }), 'the count follows');
    submitForm();
    eq(
      a.list.map(i => i.done),
      [true, true],
      'hidden rows are still saved',
    );
    deletePlan(plans.current);
  });
  await step('lists: ticking or hiding items keeps the page where it is', () => {
    fresh('Keep scroll');
    for (let k = 0; k < 30; k++) mk('activity', { title: 'Filler ' + k, status: 'todo', startDate: d(-1) });
    const a = mk('activity', {
      title: 'Pack',
      status: 'doing',
      startDate: d(-1),
      list: [
        { id: 'a', text: 'A', done: true },
        { id: 'b', text: 'B', done: false },
        { id: 'c', text: 'C', done: false },
      ],
    });
    // Cards after it too, so a shorter card never brings the page's end into view.
    for (let k = 0; k < 30; k++) mk('activity', { title: 'After ' + k, status: 'todo', startDate: d(-1) });
    save();
    setView('activities');
    render();
    const card = () => $(`.card [data-li-tick="${a.id}"]`).closest('.card');
    scrollTo(0, scrollY + card().getBoundingClientRect().top - 40);
    const y = scrollY;
    assert(y > 200, 'scrolled well down the page');
    clickEl($(`.card [data-li-tick="${a.id}"][data-li="b"]`));
    eq(scrollY, y, 'ticking an item keeps the scroll');
    clickEl($(`.card [data-li-show-done="${a.id}"]`));
    eq(scrollY, y, 'showing ticked items keeps the scroll');
    clickEl($('[data-hide-done]'));
    clickEl($('[data-hide-done]'));
    eq(scrollY, y, 'hiding done activities and back keeps the scroll');
    deletePlan(plans.current);
  });
  await step('lists: an activity or routine turns into a list in its form', () => {
    fresh('To list');
    const a = mk('activity', { title: 'Shop', status: 'doing', startDate: d(-1), dueDate: d(2) });
    const r = mk('activity', { title: 'Stretch', startDate: d(-3), dueDate: d(9), repeat: { every: 1, unit: 'day' } });
    save();
    setView('activities');
    openForm('activity', a.id);
    assert(!$('#listRows') && $('#f-status'), 'a plain activity has no items');
    clickEl(modal.querySelector('[data-to-list]'));
    assert($('#listRows') && !$('#f-status') && !modal.querySelector('[data-to-list]'), 'items instead of status');
    eq(document.activeElement, $('#listRows .li-input'), 'the first item is ready to type');
    submitForm();
    assert(!modal.open && !('list' in a) && a.status === 'doing', 'left empty, it stays a plain activity');
    openForm('activity', a.id);
    clickEl(modal.querySelector('[data-to-list]'));
    $('#listRows .li-input').value = 'Milk';
    submitForm();
    assert(isList(a) && a.list[0].text === 'Milk' && a.status === 'doing', 'saved as a list');
    openForm('activity', a.id);
    assert(!modal.querySelector('[data-to-list]'), 'a list is not offered again');
    modal.close();
    openForm('activity', r.id);
    clickEl(modal.querySelector('[data-to-list]'));
    assert($('#listRows').classList.contains('no-ticks'), 'a routine’s items are ticked per day');
    $('#listRows .li-input').value = 'Neck';
    submitForm();
    assert(isListRoutine(r) && r.list[0].text === 'Neck', 'a routine becomes a list routine');
    openForm('activity', null);
    assert(!modal.querySelector('[data-to-list]'), 'not offered while choosing a new activity');
    clickEl(modal.querySelector('[data-act-kind="once"]'));
    clickEl(modal.querySelector('[data-to-list]'));
    $('#f-title').value = 'Trip';
    $('#f-dueDate').value = dateInput(d(3));
    $('#listRows .li-input').value = 'Tent';
    submitForm();
    assert(isList(db.activities.find(x => x.title === 'Trip')), 'a new activity can be made a list while adding it');
    // Without its items (whitespace counts as none) a list is an ordinary activity or routine again.
    for (const x of [a, r]) {
      openForm('activity', x.id);
      [...$('#listRows').querySelectorAll('.li-input')].forEach(i => (i.value = '  '));
      submitForm();
      assert(!modal.open && !('list' in x) && !('listDays' in x), `${x.title}: no list any more`);
    }
    assert(a.status === 'doing' && isRoutine(r), 'the status and the repeat stay');
    deletePlan(plans.current);
  });

  await step('lists: a dot per item in every view but the timeline, the done ones filled', () => {
    fresh('List dots');
    const a = mk('activity', {
      title: 'Pack',
      status: 'doing',
      startDate: d(-1),
      dueDate: d(0),
      list: ['a', 'b', 'c'].map((id, k) => ({ id, text: id, done: !k })),
    });
    save();
    setView('activities');
    setHelp(true);
    assert(!$('[data-help-tip="routineList"]'), 'help: a one-off list gets no routine-list tip');
    assert($('[data-help-tip="list"]'), 'help: it gets the list tip');
    setHelp(false);
    const r = mk('activity', {
      title: 'Morning',
      startDate: d(-3),
      repeat: { every: 1, unit: 'day' },
      list: ['x', 'y'].map(id => ({ id, text: id, done: false })),
    });
    save();
    const dots = el => el && [...el.querySelectorAll('.li-pips > *')].map(i => i.classList.contains('on'));
    const one = [true, false, false];
    setView('activities');
    eq(dots($(`#view .card[data-open="${a.id}"]`)), one, 'the card of a list');
    eq(dots($(`#view .card[data-open="${r.id}"]`)), [false, false], 'the card of a list routine: today’s items');
    for (const v of ['dashboard', 'today']) {
      setView(v);
      eq(dots($(`#view [data-li-fold="${a.id}"]`)), one, `${v}: on the list’s count`);
      eq(dots($(`#view [data-li-fold="${r.id}"]`)), [false, false], `${v}: on the routine’s count`);
    }
    setView('map');
    eq(dots($(`#view [data-map-node="${a.id}"]`)), one, 'map: on the list’s box');
    eq(dots($(`#view [data-map-node="${r.id}"]`)), [false, false], 'map: on the routine’s box');
    const long = mk('activity', {
      title: 'Move house',
      status: 'doing',
      list: Array.from({ length: 30 }, (_, k) => ({ id: 'm' + k, text: 'm' + k, done: k < 10 })),
    });
    save();
    render();
    const box = $(`#view [data-map-node="${long.id}"]`);
    assert(box.querySelector('.li-bar .node-progress') && !box.querySelector('circle'), 'map: thirty items as a bar');
    setView('timeline');
    assert(!$('#view .li-pips'), 'none on the timeline');
    deletePlan(plans.current);
  });
});
