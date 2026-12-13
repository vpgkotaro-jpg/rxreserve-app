(function () {
  'use strict';
  const L = window.RxLogic;
  const KEY = 'rxreserve.v1';
  const $ = id => document.getElementById(id);
  const blank = () => ({ version: 1, target: 7, margin: 30, sample: false, person: { name: '', conditions: '', contact: '' }, medicines: [] });
  let state = blank(), lastSaved = null, storageBlocked = false, editingId = null, pendingConfirm = null;
  let formBaseline = '', detailsDirty = false;
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const node = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  function feedback(message) { $('feedback').textContent = message; }
  function storageError(message) {
    $('storage-error').hidden = false;
    $('storage-error').textContent = message;
  }
  function assertState(value) {
    if (!value || value.version !== 1 || ![3, 7, 14].includes(value.target) ||
        !Number.isInteger(value.margin) || value.margin < 0 || value.margin > 3650 ||
        typeof value.sample !== 'boolean' || !Array.isArray(value.medicines) || !value.person ||
        !['name', 'conditions', 'contact'].every(k => typeof value.person[k] === 'string')) throw new Error('Invalid saved kit.');
    const ids = new Set();
    for (const m of value.medicines) {
      if (!m || Object.keys(L.validateMedicine(m)).length || typeof m.id !== 'string' || !m.id || ids.has(m.id) ||
          typeof m.strength !== 'string' || typeof m.storage !== 'string' || typeof m.critical !== 'boolean') throw new Error('Invalid saved medicine.');
      L.swapDate(m.expiry, value.margin);
      ids.add(m.id);
    }
  }
  function load() {
    try {
      lastSaved = localStorage.getItem(KEY);
      if (lastSaved !== null) { const saved = JSON.parse(lastSaved); assertState(saved); state = saved; }
    } catch (error) {
      storageBlocked = true;
      storageError('Your saved kit could not be read. Existing data has been left untouched; editing is blocked to avoid overwriting it. Check browser storage permissions and reload, or use Clear all data to explicitly reset it.');
    }
  }
  function persist(next) {
    if (storageBlocked) { feedback('Not saved. Resolve the storage warning first. Your input is still here.'); return false; }
    try {
      // Never overwrite changes made by another tab, including a tab that cleared the kit.
      if (localStorage.getItem(KEY) !== lastSaved) {
        storageBlocked = true;
        storageError('Your kit changed in another tab. This tab has not overwritten it. Copy any unsaved input, then reload to see the latest kit.');
        return false;
      }
      assertState(next);
      const serialized = JSON.stringify(next);
      localStorage.setItem(KEY, serialized);
      lastSaved = serialized;
      state = next;
      $('storage-error').hidden = true;
      return true;
    } catch (error) {
      storageError('Changes were not saved. Browser storage may be full or disabled. Your previous saved kit and current form input have been kept. Allow storage or free space, then try again.');
      return false;
    }
  }
  function confirmAction(title, message, label, action) {
    $('confirm-title').textContent = title;
    $('confirm-message').textContent = message;
    $('confirm-accept').textContent = label;
    pendingConfirm = action;
    $('confirm-dialog').showModal();
    $('confirm-cancel').focus();
  }
  $('confirm-cancel').addEventListener('click', () => { pendingConfirm = null; $('confirm-dialog').close(); });
  $('confirm-dialog').addEventListener('cancel', () => { pendingConfirm = null; });
  $('confirm-accept').addEventListener('click', () => {
    const action = pendingConfirm; pendingConfirm = null; $('confirm-dialog').close();
    if (action) action();
  });
  function renderOverview() {
    const summary = L.overall(state.medicines, today());
    $('overall-days').textContent = summary.days === null ? '—' : summary.days;
    $('overall-label').textContent = summary.days === null ? 'Add your first medicine to check your backup.' :
      summary.critical ? 'Minimum across critical medicines. Expired supply counts as zero.' : 'Minimum across all medicines. Expired supply counts as zero.';
    $('overall-message').textContent = summary.days === null ? 'Start with what you have.' : summary.days >= state.target ? 'Your priority supply meets the target.' : 'Your kit needs a little attention.';
    $('overall-detail').textContent = summary.days === null ? 'Count only the medicines set aside in your disaster kit.' :
      `Your target is ${state.target} days. ${summary.days >= state.target ? 'Keep checking expiry dates and storage conditions.' : 'Check the missing units and rotation dates below.'}`;
    const short = state.medicines.filter(m => m.expiry < today() || L.shortfall(m, state.target) > 0).length;
    $('other-shortfalls').textContent = short ? `${short} medicine${short === 1 ? '' : 's'} below target or expired across the whole kit.` : '';
    $('day-track').replaceChildren(...Array.from({ length: state.target }, (_, i) => node('span', summary.days !== null && i < summary.days ? 'filled' : '')));
    $('target').value = state.target;
    $('medicine-count').textContent = state.medicines.length;
    $('sample-banner').hidden = !state.sample;
  }
  function renderMedicines() {
    const list = $('medicine-list'); list.replaceChildren();
    if (!state.medicines.length) {
      const empty = node('div', 'empty-state');
      empty.append(node('span', 'empty-icon', '+'), node('h3', '', 'Make room for peace of mind.'), node('p', '', 'Add the medicines in your backup kit, or explore a fictional kit with sample data.'));
      const add = node('button', 'button secondary', 'Add your first medicine'); add.addEventListener('click', () => openMedicine()); empty.append(add); list.append(empty);
      return;
    }
    state.medicines.forEach(m => {
      const expired = m.expiry < today(), days = L.coverage(m), missing = L.shortfall(m, state.target);
      const card = node('article', 'medicine-card');
      const top = node('div', 'medicine-top'), title = node('div', 'medicine-title');
      title.append(node('h3', '', m.name));
      if (m.critical) title.append(node('span', 'badge critical', 'Critical'));
      title.append(node('p', 'medicine-strength', `${m.strength || 'Strength not entered'} · ${L.schedule(m)}`));
      const actions = node('div', 'medicine-actions');
      const edit = node('button', 'text-button', 'Edit'); edit.setAttribute('aria-label', `Edit ${m.name}`); edit.addEventListener('click', () => openMedicine(m));
      const remove = node('button', 'text-button danger', 'Delete'); remove.setAttribute('aria-label', `Delete ${m.name}`);
      remove.addEventListener('click', () => confirmAction('Delete this medicine?', `${m.name} will be removed from this kit and the shelter card.`, 'Delete medicine', () => {
        if (persist({ ...state, medicines: state.medicines.filter(item => item.id !== m.id) })) { render(); feedback(`${m.name} deleted.`); $('add-medicine').focus(); }
      }));
      actions.append(edit, remove); top.append(title, actions); card.append(top);
      const metrics = node('div', 'medicine-metrics'), count = node('div');
      count.append(node('strong', '', `${days} days`), node('span', '', ` / ${state.target}-day target`));
      metrics.append(count, node('div', `stock-message ${!missing && !expired ? 'ready' : ''}`, expired ? 'Expired · replace this supply' : missing ? `Add ${missing} unit${missing === 1 ? '' : 's'}` : 'Target covered'));
      const progress = node('progress'); progress.max = state.target; progress.value = expired ? 0 : Math.min(days, state.target); progress.setAttribute('aria-label', `${m.name}: ${expired ? 'expired supply, zero usable' : days} days of ${state.target}`);
      const bottom = node('div', 'medicine-footer'); bottom.append(node('span', '', `${m.units} units in kit`), node('span', '', `Earliest expiry ${m.expiry}`));
      card.append(metrics, progress, bottom);
      if (expired) card.append(node('p', 'small danger', 'Day count shows quantity only; expired supply is excluded from overall readiness.'));
      if (m.storage) card.append(node('p', 'storage-note', m.storage));
      list.append(card);
    });
  }
  function renderRotation() {
    const list = $('rotation-list'); list.replaceChildren();
    if (!state.medicines.length) list.append(node('li', 'rotation-empty', 'Your swap dates will appear here.'));
    L.rotationList(state.medicines, state.margin, today()).forEach(m => {
      const li = node('li'), content = node('div'), heading = node('div', 'rotation-item-heading');
      heading.append(node('strong', '', m.name));
      if (m.status !== 'upcoming') heading.append(node('span', `badge ${m.status === 'expired' ? 'expired' : 'warning'}`, m.status === 'expired' ? 'Expired' : 'Swap now'));
      const time = node('time', '', m.swap); time.dateTime = m.swap;
      content.append(heading, time, node('p', '', `Expires ${m.expiry}`));
      li.append(node('span', `rotation-marker ${m.status}`), content); list.append(li);
    });
    $('export-calendar').disabled = !state.medicines.length;
  }
  function cardElement() {
    const card = node('div');
    const header = node('div', 'card-header'); header.append(node('strong', '', 'RxReserve'), node('span', '', `Medicine information / お薬情報 · ${today()}${state.sample ? ' · FICTIONAL SAMPLE / 架空のサンプル' : ''}`)); card.append(header);
    const columns = node('div', 'card-columns');
    for (const language of ['en', 'ja']) {
      const ja = language === 'ja', column = node('div', 'card-column'); column.lang = language;
      column.append(node('h3', '', ja ? '避難所用お薬カード' : 'Shelter medicine card'));
      const entries = [[ja ? '氏名' : 'Name', state.person.name], [ja ? '病名' : 'Conditions', state.person.conditions], [ja ? '処方元・薬局の連絡先' : 'Clinic / pharmacy contact', state.person.contact]];
      entries.forEach(([label, value]) => column.append(node('p', '', `${label}: ${value || '—'}`)));
      column.append(node('p', '', ja ? '単位は薬の表示に従います。' : 'Units follow the medicine label.'));
      if (!state.medicines.length) column.append(node('p', '', ja ? '薬はまだ登録されていません。' : 'No medicines recorded yet.'));
      state.medicines.forEach(m => {
        const item = node('div', 'card-medicine'); item.append(node('strong', '', `${m.name}${m.strength ? ' — ' + m.strength : ''}`), node('p', '', L.schedule(m, language)));
        item.append(node('p', m.critical ? 'card-critical' : '', m.critical ? (ja ? '重要：服用の中断は危険です' : 'Critical: missing doses is dangerous') : (ja ? '重要フラグ：なし' : 'Critical flag: no')));
        item.append(node('p', '', `${ja ? '保管' : 'Storage'}: ${m.storage || '—'}`)); column.append(item);
      }); columns.append(column);
    }
    card.append(columns, node('p', 'card-footnote', 'Patient-entered information; verify with the prescription. / 本人入力の情報です。処方内容を確認してください。'));
    return card;
  }
  function render() { renderOverview(); renderMedicines(); renderRotation(); $('card-preview').replaceChildren(cardElement()); }
  function fillPerson() {
    $('person-name').value = state.person.name; $('conditions').value = state.person.conditions; $('contact').value = state.person.contact;
    detailsDirty = false; $('person-save-status').textContent = 'Optional details are saved when you press Save.';
  }
  function formSnapshot() { return JSON.stringify(Array.from(new FormData($('medicine-form')).entries())); }
  function openMedicine(m) {
    $('medicine-form').reset(); editingId = m ? m.id : null;
    $('medicine-dialog-title').textContent = m ? 'Edit medicine' : 'Add a medicine';
    for (const key of ['name', 'dose', 'intakes', 'units', 'expiry']) { $(`${key}-error`).textContent = ''; (key === 'name' ? $('medicine-name') : $(key)).removeAttribute('aria-invalid'); }
    $('medicine-save-error').textContent = '';
    if (m) for (const key of ['name', 'strength', 'dose', 'intakes', 'units', 'expiry', 'storage', 'critical']) {
      const input = $('medicine-form').elements.namedItem(key);
      if (key === 'critical') input.checked = m[key]; else input.value = m[key];
    }
    formBaseline = formSnapshot(); $('medicine-dialog').showModal(); $('medicine-name').focus();
  }
  function closeMedicine() {
    if (formSnapshot() !== formBaseline) confirmAction('Discard these edits?', 'Your unsaved medicine details will be discarded. The saved kit will stay as it was.', 'Discard edits', () => $('medicine-dialog').close());
    else $('medicine-dialog').close();
  }
  $('add-medicine').addEventListener('click', () => openMedicine());
  $('close-medicine').addEventListener('click', closeMedicine); $('cancel-medicine').addEventListener('click', closeMedicine);
  $('medicine-dialog').addEventListener('cancel', event => { event.preventDefault(); closeMedicine(); });
  $('medicine-form').addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget), m = {};
    for (const key of ['name', 'strength', 'dose', 'intakes', 'units', 'expiry', 'storage']) m[key] = String(data.get(key) || '').trim();
    m.critical = data.has('critical');
    const errors = L.validateMedicine(m);
    if (!errors.expiry) { try { L.swapDate(m.expiry, state.margin); } catch (error) { errors.expiry = error.message; } }
    for (const key of ['name', 'dose', 'intakes', 'units', 'expiry']) {
      $(`${key}-error`).textContent = errors[key] || '';
      $('medicine-form').elements.namedItem(key).setAttribute('aria-invalid', String(Boolean(errors[key])));
    }
    if (Object.keys(errors).length) { $('medicine-form').elements.namedItem(Object.keys(errors)[0]).focus(); return; }
    for (const key of ['dose', 'intakes', 'units']) m[key] = Number(m[key]);
    m.id = editingId || (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : `medicine-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    const medicines = editingId ? state.medicines.map(item => item.id === editingId ? m : item) : [...state.medicines, m];
    if (!persist({ ...state, medicines })) { $('medicine-save-error').textContent = 'Not saved. Check the storage warning. Your entries have been kept in this form.'; return; }
    $('medicine-dialog').close(); render(); feedback(`${m.name} saved on this device.`); $('add-medicine').focus();
  });
  $('target').addEventListener('change', event => {
    if (persist({ ...state, target: Number(event.target.value) })) { render(); feedback(`Backup target set to ${state.target} days.`); }
    else event.target.value = state.target;
  });
  $('margin-form').addEventListener('submit', event => {
    event.preventDefault(); const raw = $('margin').value, margin = Number(raw);
    let error = raw.trim() === '' || !Number.isInteger(margin) || margin < 0 || margin > 3650 ? 'Enter a whole number from 0 to 3650 days.' : '';
    if (!error) { try { state.medicines.forEach(m => L.swapDate(m.expiry, margin)); } catch (e) { error = e.message; } }
    $('margin-error').textContent = error; $('margin').setAttribute('aria-invalid', String(Boolean(error)));
    if (error) { $('margin').focus(); return; }
    if (persist({ ...state, margin })) { $('margin').value = state.margin; render(); feedback(`Swap reminders set to ${margin} days before expiry.`); }
  });
  $('person-form').addEventListener('input', () => { detailsDirty = true; $('person-save-status').textContent = 'Unsaved changes. Save to update the card.'; });
  $('person-form').addEventListener('submit', event => {
    event.preventDefault();
    const person = { name: $('person-name').value.trim(), conditions: $('conditions').value.trim(), contact: $('contact').value.trim() };
    if (persist({ ...state, person })) { detailsDirty = false; $('card-preview').replaceChildren(cardElement()); $('person-save-status').textContent = 'Card details saved on this device.'; feedback('Card details saved.'); }
  });
  function cardReady() {
    if (detailsDirty) { feedback('Save your personal details before printing or copying the updated card.'); $('person-form').querySelector('button').focus(); return false; }
    return true;
  }
  $('copy-card').addEventListener('click', async () => {
    if (!cardReady()) return;
    const text = (state.sample ? 'FICTIONAL SAMPLE / 架空のサンプル\n' : '') + L.cardText(state.person, state.medicines);
    try {
      if (!navigator.clipboard || !window.isSecureContext) throw new Error('Clipboard not available');
      await navigator.clipboard.writeText(text); feedback('Bilingual shelter card copied.');
    } catch (error) { $('card-text').value = text; $('text-dialog').showModal(); $('card-text').focus(); $('card-text').select(); }
  });
  $('close-text').addEventListener('click', () => $('text-dialog').close());
  function preparePrint() {
    const content = $('print-content'), shell = $('print-root');
    const card = node('div', 'card-preview'); card.append(cardElement()); content.replaceChildren(card);
    // Measure using the actual print styles, so every entry fits without truncation.
    content.style.transform = 'none';
    const height = content.scrollHeight;
    if (height && shell.clientHeight) content.style.transform = `scale(${Math.min(1, (shell.clientHeight - 4) / height)})`;
  }
  window.addEventListener('beforeprint', preparePrint);
  $('print-card').addEventListener('click', () => { if (cardReady()) window.print(); });
  function download(data, type, filename) {
    const url = URL.createObjectURL(new Blob([data], { type })); const link = node('a');
    link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  $('export-calendar').addEventListener('click', () => {
    try { download(L.generateICS(state.medicines, state.margin, new Date().toISOString()), 'text/calendar;charset=utf-8', 'rxreserve-reminders.ics'); feedback('Calendar file downloaded. Import it into your calendar to enable reminders.'); }
    catch (error) { feedback(`Calendar not exported: ${error.message}`); }
  });
  function loadSample() {
    const next = blank(); next.sample = true;
    next.person = { name: 'Haru Tanaka (fictional)', conditions: 'Epilepsy; hypertension; seasonal allergies / てんかん・高血圧・季節性アレルギー', contact: 'Example Community Clinic / 架空の診療所 (demonstration only)' };
    next.medicines = [
      { id: 'sample-levetiracetam', name: 'Levetiracetam / レベチラセタム', strength: '500 mg tablet / 錠', dose: 1, intakes: 2, units: 10, expiry: L.addDays(today(), 20), storage: 'Keep in original blister / PTP sheet. Follow label temperature limits. / 元のPTPシートで保管。温度は薬の表示に従う。', critical: true },
      { id: 'sample-amlodipine', name: 'Amlodipine / アムロジピン', strength: '5 mg tablet / 錠', dose: 1, intakes: 1, units: 14, expiry: L.addDays(today(), 180), storage: 'Keep dry in original packaging. / 元の包装で湿気を避けて保管。', critical: false },
      { id: 'sample-cetirizine', name: 'Cetirizine / セチリジン', strength: '10 mg tablet / 錠', dose: 1, intakes: 1, units: 7, expiry: L.addDays(today(), 90), storage: 'Follow the dispensing label. / 調剤時の表示に従う。', critical: false }
    ];
    if (persist(next)) { $('margin').value = state.margin; fillPerson(); render(); feedback('Fictional sample kit loaded. These example schedules are not treatment advice.'); }
  }
  $('sample-button').addEventListener('click', () => {
    if (state.medicines.length || Object.values(state.person).some(Boolean) || detailsDirty)
      confirmAction('Replace this kit with a sample?', 'Your current medicines and personal details will be replaced with fictional examples. This cannot be undone.', 'Load sample kit', loadSample);
    else loadSample();
  });
  $('clear-data').addEventListener('click', () => confirmAction('Clear all RxReserve data?', 'All medicines, personal details, and settings saved by RxReserve in this browser will be permanently removed. Data belonging to other apps is not affected.', 'Clear all data', () => {
    try {
      localStorage.removeItem(KEY);
      if (localStorage.getItem(KEY) !== null) throw new Error('Removal failed');
      lastSaved = null; storageBlocked = false; state = blank();
      $('storage-error').hidden = true; $('margin-error').textContent = ''; $('margin').removeAttribute('aria-invalid');
      $('medicine-form').reset(); $('card-text').value = ''; $('print-content').replaceChildren();
      $('margin').value = state.margin; fillPerson(); render(); feedback('All RxReserve data cleared from this browser.');
    } catch (error) { storageError('Data could not be cleared. Check browser storage permissions and try again. The saved kit has not been replaced.'); }
  }));
  window.addEventListener('storage', event => {
    if (event.key === KEY || event.key === null) {
      storageBlocked = true;
      storageError('Your kit changed in another tab. Copy any unsaved input, then reload. This tab will not overwrite those changes.');
    }
  });
  window.addEventListener('beforeunload', event => {
    if (detailsDirty || $('margin').value !== String(state.margin) || ($('medicine-dialog').open && formSnapshot() !== formBaseline)) { event.preventDefault(); event.returnValue = ''; }
  });
  // Refresh expiry status after midnight or when returning to a previously open tab.
  let renderedDay = today();
  function refreshDay() { if (renderedDay !== today()) { renderedDay = today(); render(); } }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDay(); });
  window.setInterval(refreshDay, 60000);
  load(); $('margin').value = state.margin; fillPerson(); render();
  if ('serviceWorker' in navigator && ['http:', 'https:'].includes(location.protocol) && window.isSecureContext) {
    navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => {
      $('offline-status').textContent = 'Ready for offline use';
    }).catch(() => { $('offline-status').textContent = 'Offline cache unavailable'; });
  } else $('offline-status').textContent = location.protocol === 'file:' ? 'Local file · offline cache unavailable' : 'Stored on this device';
})();
