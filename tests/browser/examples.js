/** Page tests: the examples in empty text fields: one story per form, another each time, the switch in Settings. */
suite(async () => {
  const ph = id => $(`#f-${id}`).placeholder;
  const storyOf = (field, text) => EXAMPLES[lang].find(s => text.includes(s[field]));

  await step('a form shows one story in all its fields, and another one the next time', () => {
    fresh('Examples');
    let last = null;
    const seen = new Set();
    for (let i = 0; i < 30; i++) {
      openForm('goal');
      const s = storyOf('goal', ph('title'));
      assert(s, `an example goal: ${ph('title')}`);
      eq(
        ['metric', 'unit', 'obstacle', 'ifThen', 'cost'].map(k => ph(k)),
        [`e.g. ${s.metric}`, `e.g. ${s.unit}`, s.obstacle, s.ifThen, s.cost],
        'the same story',
      );
      eq(ph('specific'), `${t('f.specificPh')} For example: ${s.specific}`, 'what to write, then an example');
      assert(s !== last, 'not the one shown just before');
      seen.add((last = s));
      modal.close();
    }
    assert(seen.size >= 8, `many stories: ${seen.size} in 30 forms`);
  });

  await step('the other forms: activity, list rows, state, vision, a measurement', () => {
    fresh('Examples');
    openForm('activity', null, { repeat: 'list' });
    const list = storyOf('list', ph('title'));
    addListRow();
    eq(
      [...$$('#listRows .li-input')].map(i => i.placeholder),
      [`e.g. ${list.items[0]}`, `e.g. ${list.items[1]}`],
      'each row another item',
    );
    eq(ph('reward'), list.reward, 'reward');
    modal.close();
    openForm('state');
    eq(ph('valueNote'), `${t('f.valueNotePh')} For example: ${storyOf('state', ph('title')).note}`, 'state');
    modal.close();
    openForm('vision');
    eq(ph('area'), `e.g. ${storyOf('vision', ph('title')).area}`, 'vision');
    modal.close();
    const s = mk('state', { title: 'Weight', unit: 'kg', history: [] });
    openStateValue(s.id, $('#view'));
    assert(storyOf('note', $('[data-amount-note]').placeholder), 'the note on a new measurement');
    closeAmountPop();
  });

  await step('Slovenian forms show the Slovenian stories', () => {
    changeLanguage('sl');
    openForm('goal');
    assert(ph('title').startsWith('npr. ') && storyOf('goal', ph('title')), ph('title'));
    modal.close();
    changeLanguage('en');
  });

  await step('Settings: switched off, only what to write and the date form stay; remembered', () => {
    $('#settingsBtn').click();
    const box = settings.querySelector('[data-setting="examples"]');
    assert(box.checked, 'on by default');
    box.click();
    assert(!ui.examples && prefs.get('examples') === false, 'remembered');
    settings.close();
    openForm('goal');
    eq(
      ['title', 'specific', 'unit', 'obstacle', 'category', 'deadline'].map(ph),
      ['', t('f.specificPh'), '', '', '', 'dd/mm/yyyy'],
      'no examples',
    );
    modal.close();
    openForm('vision');
    eq(ph('title'), t('f.visionPh'), 'a vision says what it is');
    modal.close();
    bootUser();
    assert(!ui.examples, 'still off after a reload');
    setToggle('examples', true);
    openForm('goal');
    assert(storyOf('goal', ph('title')), 'and back on');
    modal.close();
  });
});
