/* Browser integration checks loaded by lab-calendar-smoke.py into a local fixture. */
(async () => {
  const result = document.createElement('pre');
  result.id = 'smoke-result';
  document.body.append(result);
  const failures = [];
  window.addEventListener('error', event => failures.push(event.message));
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const cards = selector => document.querySelectorAll(selector);
  try {
    await new Promise(resolve => setTimeout(resolve, 100));
    WOs = [
      {id:'queue-gas', number:'3001', stage:'running', gas:2},
      {id:'queue-liquid', number:'3002', stage:'running', liq:1},
      {id:'queue-done', number:'3003', stage:'done', gc:1},
    ].map(normalizeWorkOrder);
    switchView('queue');
    const queue = document.getElementById('wo-table');
    const queueSearch = document.getElementById('search');
    const queueShowDone = document.getElementById('show-done');
    const hasColumn = key => !!queue.querySelector('th.col-' + key);
    const checkQueueLayout = () => {
      const headerCount = queue.tHead.rows[0].cells.length;
      for (const row of queue.tBodies[0].rows) {
        check([...row.cells].reduce((total, cell) => total + cell.colSpan, 0) === headerCount,
          'Queue rows match visible headers');
      }
    };
    check(hasColumn('C6GAS') && hasColumn('C6LIQ'), 'Queue shows populated test columns on entry');
    check(!hasColumn('GC-BFVC10MZ') && !hasColumn('C10LIQ'), 'Queue hides empty test columns');
    checkQueueLayout();
    queueSearch.value = '3001';
    queueSearch.dispatchEvent(new Event('input'));
    check(hasColumn('C6GAS') && !hasColumn('C6LIQ'), 'Queue test columns follow search results');
    check(queue.querySelector('td.col-C6GAS').textContent === '2', 'Queue shows the test count');
    checkQueueLayout();
    queueSearch.value = 'no matching work order';
    queueSearch.dispatchEvent(new Event('input'));
    check(!queue.querySelector('th.num') && hasColumn('dueDate') && hasColumn('assignedTo'),
      'Empty search hides all test columns and keeps standard fields');
    checkQueueLayout();
    queueSearch.value = '';
    queueSearch.dispatchEvent(new Event('input'));
    check(hasColumn('C6GAS') && hasColumn('C6LIQ'), 'Clearing search restores populated test columns');
    queueShowDone.click();
    check(hasColumn('GC-BFVC10MZ'), 'Completed work can add a test column');
    queueShowDone.click();
    check(!hasColumn('GC-BFVC10MZ'), 'Hiding completed work removes its test column');
    WOs.push(...[
      {id:'pending-gas', number:'3004', stage:'pending', gas:2},
      {id:'pending-liquid', number:'3005', stage:'pending', liq:1},
    ].map(normalizeWorkOrder));
    switchView('pending');
    const pending = document.getElementById('pending-wo-table');
    check(document.querySelector('#pending-screen #work-order-toolbar'), 'Results Pending displays the queue toolbar');
    const pendingHasColumn = key => !!pending.querySelector('th.col-' + key);
    const checkPendingLayout = () => {
      const headerCount = pending.tHead.rows[0].cells.length;
      for (const row of pending.tBodies[0].rows) {
        check([...row.cells].reduce((total, cell) => total + cell.colSpan, 0) === headerCount,
          'Results Pending rows match visible headers');
      }
    };
    check(pendingHasColumn('C6GAS') && pendingHasColumn('C6LIQ') && !pendingHasColumn('C10LIQ'),
      'Results Pending shows populated test columns and hides empty ones');
    check(pending.querySelector('td.col-C6GAS').textContent === '2', 'Results Pending shows the test count');
    checkPendingLayout();
    queueSearch.value = '3004';
    queueSearch.dispatchEvent(new Event('input'));
    check(pending.querySelectorAll('tr.wo-clickable-row').length === 1 && pendingHasColumn('C6GAS') && !pendingHasColumn('C6LIQ'),
      'Results Pending search filters rows and test columns');
    queueSearch.value = '';
    queueSearch.dispatchEvent(new Event('input'));
    const groupBy = document.getElementById('grp-by');
    groupBy.value = 'none';
    groupBy.dispatchEvent(new Event('change'));
    const sortField = document.getElementById('sort-field');
    const sortDir = document.getElementById('sort-dir');
    sortField.value = 'number';
    sortDir.value = 'desc';
    sortDir.dispatchEvent(new Event('change'));
    check(pending.querySelector('tr.wo-clickable-row').dataset.id === 'pending-liquid', 'Results Pending sort controls order rows');
    pending.querySelector('th.col-number').click();
    check(pending.querySelector('tr.wo-clickable-row').dataset.id === 'pending-gas' && sortDir.value === 'asc',
      'Results Pending header sorting updates the toolbar');
    document.querySelector('#work-order-toolbar .sort-priority-btn').click();
    check(sortField.value === 'priority' && sortDir.value === 'asc', 'Priority First resets Results Pending sorting');
    groupBy.value = 'client';
    groupBy.dispatchEvent(new Event('change'));
    WOs = WOs.filter(w => w.id !== 'pending-liquid');
    render();
    check(!pendingHasColumn('C6LIQ') && pendingHasColumn('C6GAS'), 'Results Pending updates columns when data changes');
    WOs = WOs.filter(w => w.id !== 'pending-gas');
    render();
    check(!pending.querySelector('th.num') && pendingHasColumn('number'), 'Empty Results Pending keeps standard fields');
    checkPendingLayout();
    switchView('queue');
    check(document.querySelector('#queue-screen #work-order-toolbar'), 'Toolbar returns to Queue when switching tabs');

    WOs = [normalizeWorkOrder({id:'partial-sub', number:'3004', stage:'running',
      testRows:[{id:'r1',sampleId:'001',testCode:'C6GAS'}, {id:'r2',sampleId:'002',testCode:'C6GAS'}],
      subcontractedTests:[{rowKey:'r1',labId:'outside'}]})];
    render();
    openModal('partial-sub');
    document.getElementById('modal-move-btn').click();
    check(WOs[0].stage === 'pending', 'Modal moves a partially subcontracted order to Results Pending');
    await saveData();
    check(JSON.parse(localStorage.getItem(STORAGE_KEY))[0].stage === 'pending', 'Save preserves the selected pending stage');
    closeModal();
    lastLoadedWorkOrdersRaw = '';
    await loadData();
    check(WOs[0].stage === 'pending', 'Reload preserves the selected pending stage');
    openModal('partial-sub');
    document.getElementById('modal-move-btn').click();
    await saveData();
    check(JSON.parse(localStorage.getItem(STORAGE_KEY))[0].stage === 'running', 'Modal can move the order back to Running');
    closeModal();

    WOs = [
      {id:'sub-check', number:'4001', dueDate:'2026-11-13', stage:'pending',
        testRows:[{id:'s1',sampleId:'001',testCode:'C6GAS'}, {id:'s2',sampleId:'002',testCode:'C6GAS'}],
        subcontractedTests:[{rowKey:'s1',labId:'lab-a',completedAt:'2026-11-12'}, {rowKey:'s2',labId:'lab-b'}]},
      {id:'sub-already-done', number:'4002', dueDate:'2026-11-14', stage:'done',
        testRows:[{id:'s3',sampleId:'003',testCode:'C6GAS'}], subcontractedTests:[{rowKey:'s3',labId:'lab-b'}]}
    ].map(normalizeWorkOrder);
    switchView('subcontracted');
    const subList = document.getElementById('subcontracted-work-list');
    const subRows = () => [...subList.querySelectorAll('tbody tr')];
    const subAction = (row, label) => [...row.querySelectorAll('button')].find(button => button.textContent === label);
    check(subRows().length === 2 && subRows().every(row => row.cells[0].textContent === '4001'),
      'Existing Done orders are hidden and open orders appear for each lab');
    subAction(subRows()[0], 'Mark Complete').click();
    check(WOs[0].stage === 'done' && WOs[0].complete && !subRows().length, 'Mark Complete hides every lab for the work order');
    check(document.getElementById('p-wo').textContent === '0', 'Completed subcontracted orders no longer count as pending');
    await new Promise(resolve => setTimeout(resolve, 700));
    lastLoadedWorkOrdersRaw = '';
    await loadData();
    check(!subRows().length, 'Completed orders stay hidden after reload');
    const showCompleted = document.getElementById('subcontract-show-completed');
    showCompleted.click();
    check(subRows().length === 3 && subRows().every(row => row.cells[7].textContent === 'Completed'), 'Show completed reveals Done orders from both completion paths');
    const subFrom = document.getElementById('subcontract-due-from');
    const subThrough = document.getElementById('subcontract-due-through');
    subFrom.value = '2026-11-13'; subThrough.value = '2026-11-13'; renderSubcontractedWorkOrders();
    check(subList.querySelectorAll('tbody tr').length === 2, 'Due date range includes its boundaries');
    subFrom.value = '2026-11-15'; renderSubcontractedWorkOrders();
    check(subList.textContent.includes('end date'), 'Invalid due date range is explained');
    subThrough.value = ''; renderSubcontractedWorkOrders();
    check(!subList.querySelectorAll('tbody tr').length, 'Due date range filters rows');
    subFrom.value = ''; renderSubcontractedWorkOrders();
    subAction(subRows()[0], 'Reopen').click();
    check(WOs[0].stage === 'pending' && !WOs[0].complete, 'Reopening a fully subcontracted order returns it to Results Pending');
    showCompleted.click();
    check(subRows().length === 2 && subRows().every(row => row.cells[7].textContent === 'Open'), 'Reopening reveals every lab by default');
    subAction(subRows()[0], '4001').click();
    const modalDone = document.getElementById('modal-done-btn');
    check(modalDone.textContent === 'Done', 'The modal reflects the reopened work order');
    modalDone.click();
    closeModal();
    check(!subRows().length, 'Using Done in the modal also hides every subcontracted row');
    await new Promise(resolve => setTimeout(resolve, 700));
    check(JSON.parse(localStorage.getItem(STORAGE_KEY)).find(wo => wo.id === 'sub-check').stage === 'done', 'Modal Done saves without requiring a second action');

    WOs = [
      {id:'due',number:'1001',client:'Calendar Client',dueDate:'2026-11-13',priority:'HIGH',stage:'running',samples:[{sampleId:'001'}],testRows:[{id:'due-test',sampleId:'001',testCode:'C6GAS'}]},
      {id:'conflict',number:'1002',client:'Other Client',dueDate:'2026-11-20',priority:'LOW',stage:'running',samples:[{sampleId:'001',dueDate:'11/21/26'}]},
      {id:'pending',number:'2001',dueDate:'2026-11-13',stage:'pending'},
      {id:'done',number:'2002',dueDate:'2026-11-13',stage:'done'},
      {id:'undated',number:'1003',client:'No Date Client',stage:'running'},
      {id:'weekend',number:'1004',client:'Weekend Client',dueDate:'2026-11-14',stage:'running'},
      {id:'sub',number:'2003',dueDate:'2026-11-13',stage:'running',testRows:[{id:'r1',sampleId:'001',testCode:'C6GAS'}],subcontractedTests:[{rowKey:'r1',labId:'outside'}]}
    ].map(normalizeWorkOrder);
    labCalendarAnchor = new Date(2026,10,13);
    switchView('calendar');
    check(document.getElementById('calendar-screen').classList.contains('active'), 'Calendar tab');
    check([...cards('#lab-calendar-board .lab-calendar-weekday')].map(day => day.textContent).join(',') === 'Sun,Mon,Tue,Wed,Thu,Fri,Sat', 'Month weekday headings start on Sunday');
    for (const anchor of [new Date(2026, 1, 1), new Date(2026, 7, 1)]) {
      const monthDates = getLabCalendarDates(anchor, 'month');
      check(monthDates[0].getDay() === 0 && monthDates[monthDates.length - 1].getDay() === 6 && monthDates.length % 7 === 0, 'Month grid runs Sunday through Saturday');
    }
    check(cards('#lab-calendar-board [data-wo-id="due"]').length === 1, 'One card per WO due date');
    for (const id of ['pending','done','sub']) check(!cards(`#calendar-screen [data-wo-id="${id}"]`).length, `Exclude ${id}`);
    check(!document.getElementById('lab-calendar-warning').hidden, 'Conflict warning');
    check(document.getElementById('lab-calendar-warning').textContent.includes('2026-11-21'), 'Conflict dates');
    check(!document.getElementById('lab-calendar-undated-section').hidden, 'Undated WO visibility');
    cards('#lab-calendar-board [data-wo-id="due"]')[0].click();
    check(document.getElementById('modal-overlay').classList.contains('open'), 'Original modal opens');
    check(document.getElementById('modal-title').textContent === 'WO 1001', 'Correct WO modal');
    closeModal();
    document.getElementById('lab-calendar-work_week').click();
    check(cards('.lab-calendar-day').length === 5, 'Five work-week days');
    check(document.getElementById('lab-calendar-period').textContent.includes('Nov 9, 2026'), 'Monday start');
    check(!cards('#lab-calendar-board [data-wo-id="weekend"]').length, 'Work week excludes weekend');
    document.getElementById('lab-calendar-search').value = 'Calendar Client';
    document.getElementById('lab-calendar-search').dispatchEvent(new Event('input'));
    check(cards('#lab-calendar-board .lab-calendar-card').length === 1, 'Client search');
    document.getElementById('lab-calendar-search').value = '';
    document.getElementById('lab-calendar-priority').value = 'LOW';
    document.getElementById('lab-calendar-priority').dispatchEvent(new Event('change'));
    check(!cards('#lab-calendar-board .lab-calendar-card').length, 'Priority filter');
    document.getElementById('lab-calendar-priority').value = 'all';
    setLabCalendarView('month');
    check(cards('#lab-calendar-board [data-wo-id="weekend"]').length === 1, 'Month includes weekend');
    check(getLabCalendarDates(new Date(2024,1,29),'month').some(d => labCalendarISO(d) === '2024-02-29'), 'Leap day');
    check(getLabCalendarDates(new Date(2026,2,9),'work_week').map(labCalendarISO).join(',') === '2026-03-09,2026-03-10,2026-03-11,2026-03-12,2026-03-13', 'DST week');
    labCalendarAnchor = new Date(2026,0,31);
    moveLabCalendar(1);
    check(document.getElementById('lab-calendar-period').textContent === 'February 2026', 'Month boundary navigation');
    labCalendarAnchor = new Date(2026,11,1);
    moveLabCalendar(1);
    check(document.getElementById('lab-calendar-period').textContent === 'January 2027', 'Year boundary navigation');
    resetLabCalendar();
    check(labCalendarISO(labCalendarAnchor) === labCalendarISO(new Date()), 'Today navigation');
    labCalendarAnchor = new Date(2026,10,13);
    openModal('due');
    const dueInput = document.getElementById('f-due');
    check(dueInput.type === 'date' && dueInput.value === '2026-11-13', 'Work order date input opens with the saved date');
    dueInput.value = '2026-11-14';
    closeModal();
    check(WOs.find(w => w.id === 'due').dueDate === '2026-11-13', 'Cancel leaves the due date unchanged');
    openModal('due');
    dueInput.value = '';
    saveWO();
    const editedWO = WOs.find(w => w.id === 'due');
    check(editedWO.dueDate === null && cards('#lab-calendar-undated [data-wo-id="due"]').length === 1, 'Clear the deadline and move the order to the undated list');
    openModal('due');
    dueInput.value = '2026-11-14';
    document.getElementById('f-notes').value = 'Browser smoke check';
    saveWO();
    check(editedWO.notes === 'Browser smoke check', 'Original modal save');
    check([editedWO, ...editedWO.samples, ...editedWO.testRows].every(row => row.dueDate === '2026-11-14'), 'Save one due date across the work order, samples, and tests');
    const movedCard = cards('#lab-calendar-board [data-wo-id="due"]')[0];
    check(movedCard?.closest('.lab-calendar-day').querySelector('time').dateTime === '2026-11-14', 'Calendar moves the order to the edited date');
    check(document.querySelector('#wo-tbody [data-id="due"] .col-dueDate').textContent.includes('Nov 14, 2026'), 'Queue shows the edited date');
    openModal('conflict');
    saveWO();
    check(WOs.find(w => w.id === 'conflict').samples[0].dueDate === '11/21/26', 'Saving other fields preserves existing source dates');
    WOs.find(w => w.id === 'due').stage = 'pending';
    render();
    check(!cards('#lab-calendar-board [data-wo-id="due"]').length, 'Stage change refresh');
    for (const name of ['queue','pending','schedule']) {
      switchView(name);
      check(document.getElementById(`${name}-screen`).classList.contains('active'), `Existing ${name} tab`);
    }
    const byId = id => document.getElementById(id);
    check(!document.querySelector('#wo-table .work-order-select, #pending-wo-table .work-order-select'), 'Original work order tables have no bulk controls');
    check(byId('view-subcontracted-btn').nextElementSibling === byId('view-complete-btn'), 'Mark Complete follows Subcontracted Work Orders');
    byId('view-complete-btn').click();
    check(byId('complete-screen').classList.contains('active'), 'Mark Complete opens a dedicated view');
    const checkbox = id => byId('complete-wo-tbody').querySelector('.work-order-select[value="' + id + '"]');
    const selectAll = byId('complete-wo-all');
    const submit = byId('complete-wo-submit');
    const count = byId('complete-wo-count');
    const filter = (id, value) => {
      byId(id).value = value;
      byId(id).dispatchEvent(new Event('input', {bubbles:true}));
    };
    check(submit.disabled && !checkbox('done'), 'Selection requires open orders');
    selectAll.click();
    check(count.textContent === '6 of 6 selected', 'Select all open orders');
    selectAll.click();
    checkbox('conflict').click();
    check(selectAll.indeterminate, 'Individual selection updates select all state');
    render();
    check(checkbox('conflict').checked, 'Selection survives rerender');
    filter('complete-wo-from', '2026-11-13');
    filter('complete-wo-through', '2026-11-14');
    check(submit.disabled && !checkbox('conflict') && !checkbox('undated'), 'Date range clears hidden selection and excludes missing dates');
    selectAll.click();
    check(count.textContent === '4 of 4 selected' && checkbox('weekend').checked, 'Select all respects inclusive dates');
    filter('complete-wo-from', '2026-11-15');
    check(selectAll.disabled && byId('complete-wo-tbody').textContent.includes('end date'), 'Reversed date range cannot select orders');
    byId('work-order-completion-filters').querySelector('button').click();
    filter('complete-wo-client', 'Other Client');
    check(checkbox('conflict') && !checkbox('weekend'), 'Filter by client');
    selectAll.click();
    filter('complete-wo-search', '1003');
    check(submit.disabled && !checkbox('conflict'), 'Search combines with client filter');
    byId('work-order-completion-filters').querySelector('button').click();
    filter('complete-wo-stage', 'running');
    selectAll.click();
    check(count.textContent === '3 of 3 selected', 'Filter and select all running orders');
    const originalConfirm = window.confirm;
    let confirmation = '';
    window.confirm = message => { confirmation = message; return false; };
    submit.click();
    check(confirmation.includes('3 selected work orders'), 'Confirmation shows batch size');
    check(count.textContent === '3 of 3 selected', 'Cancel keeps selection');
    check(WOs.find(w => w.id === 'conflict').stage === 'running', 'Cancel preserves stage');
    window.confirm = () => true;
    submit.click();
    window.confirm = originalConfirm;
    check(submit.disabled && !checkbox('conflict'), 'Completion clears selection and removes completed rows');
    check(['conflict','undated','weekend'].every(id => WOs.some(w => w.id === id && w.stage === 'done' && w.complete)), 'Selected orders completed together');
    check(WOs.find(w => w.id === 'due').stage === 'pending', 'Running completion preserves pending work');
    await new Promise(resolve => setTimeout(resolve, 700));
    const savedWOs = JSON.parse(localStorage.getItem(STORAGE_KEY));
    check(savedWOs.filter(w => w.complete).length === 4, 'Bulk completion persists work orders');
    check(savedWOs.find(w => w.id === 'due').dueDate === '2026-11-14', 'Edited due date persists');
    filter('complete-wo-stage', 'pending');
    checkbox('pending').click();
    checkbox('sub').click();
    window.confirm = () => true;
    submit.click();
    window.confirm = originalConfirm;
    check(WOs.find(w => w.id === 'pending').stage === 'done', 'Results Pending orders can also be completed');
    switchView('subcontracted');
    check(!subRows().length, 'Bulk completion also hides the subcontracted work order');
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0';
    const loaded = new Promise(resolve => frame.onload = resolve);
    frame.src = '__IMPORT_FIXTURE__';
    document.body.append(frame);
    await loaded;
    const importer = frame.contentWindow;
    const header = 'Work Order,Test Code,Sample,Due Date,Client Code\n';
    const valid = header + '123,C6GAS,001,11/13/26,TEST\n123,C6GAS,002,2026-11-13,TEST\n';
    const imported = await importer.buildWOsFromSureChemCSV(valid);
    const wo = imported.workOrders[0];
    check(wo.dueDate === '2026-11-13', 'Canonical imported WO due date');
    check([...wo.samples, ...wo.testRows].every(row => row.dueDate === wo.dueDate), 'All samples inherit WO deadline');
    const conflictCSV = valid + '123,C6GAS,003,11/20/26,TEST\n';
    const dialog = importer.document.getElementById('due-date-dialog');
    const dateInput = importer.document.getElementById('resolved-due-date');
    const waitForDialog = async () => {
      for(let attempt = 0; attempt < 100 && !dialog.open; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
      check(dialog.open, 'Due-date selection opens');
    };
    const resolving = importer.buildWOsFromSureChemCSV(conflictCSV);
    await waitForDialog();
    check(importer.document.getElementById('due-date-message').textContent.includes('123'), 'Prompt identifies WO');
    check(importer.document.getElementById('due-date-options').textContent.includes('2026-11-20'), 'Prompt shows source dates');
    importer.document.getElementById('due-date-apply').click();
    check(dialog.open && !dateInput.checkValidity(), 'Require date selection');
    dateInput.value = '2026-11-19';
    importer.document.getElementById('due-date-form').requestSubmit();
    const resolved = (await resolving).workOrders[0];
    check(resolved.dueDate === '2026-11-19', 'Accept custom chosen date');
    check([...resolved.samples, ...resolved.testRows].every(row => row.dueDate === resolved.dueDate), 'Chosen deadline applies to all samples');
    const cancelling = importer.buildWOsFromSureChemCSV(conflictCSV).then(() => false, error => error.message.includes('No data was saved'));
    await waitForDialog();
    check(dateInput.value === '', 'Reset selection on next import');
    importer.document.getElementById('due-date-cancel').click();
    check(await cancelling, 'Cancel aborts import');
    const multiple = importer.buildWOsFromSureChemCSV(conflictCSV + '456,C6GAS,001,11/14/26,TEST\n456,C6GAS,002,11/21/26,TEST\n');
    await waitForDialog();
    dateInput.value = '2026-11-20';
    importer.document.getElementById('due-date-form').requestSubmit();
    await waitForDialog();
    check(importer.document.getElementById('due-date-message').textContent.includes('456'), 'Next conflicting WO gets its own prompt');
    check(dateInput.value === '', 'Each WO needs an explicit date');
    dateInput.value = '2026-11-21';
    importer.document.getElementById('due-date-form').requestSubmit();
    const chosenOrders = (await multiple).workOrders;
    check(chosenOrders[0].dueDate === '2026-11-20' && chosenOrders[1].dueDate === '2026-11-21', 'Independent dates for multiple WOs');
    check(LabWipDates.iso('2026-02-30') === '', 'Invalid calendar date');
    let invalidRejected = false;
    try { await importer.buildWOsFromSureChemCSV(header + '123,C6GAS,001,2/30/26,TEST\n'); }
    catch (error) { invalidRejected = error.message.includes('invalid due date'); }
    check(invalidRejected, 'Reject impossible imported date');
    check(!failures.length, failures.join('; '));
    switchView('calendar');
    result.textContent = 'PASS: queue columns, calendar and date filters, modal edits, shared work order completion, and import date validation.';
  } catch (error) {
    result.textContent = `FAIL: ${error.stack}`;
  }
})();
