/* Резервация — Lemax. Пробная страница в том же виде, что и «Приёмка».
   Поля — по стандарту рабочей формы резервации. Пишет только локально: ничего в Trello, Dropbox или клиенту. */
(() => {
'use strict';

const STEPS = ['Автомобиль', 'Покупатель', 'Условия', 'Документ'];
const LANGS = [['DE', 'Deutsch'], ['EN', 'English'], ['RU', 'Русский']];
const PAYERS = [['SELLER', 'Продавец (Lemax)'], ['BUYER', 'Покупатель'], ['AGREED', 'По договорённости']];
const DEPBACK = [['keep', 'Не возвращается'], ['part', 'Частично'], ['back', 'Возвращается']];
const pctOf = () => Math.max(0, Math.min(100, Number(String(R.depPct || '').replace(/[^\d]/g, '')) || 0));
const wantRetained = () => Math.round(num(R.price) * pctOf() / 100);
const retained = () => Math.min(num(R.deposit), wantRetained());
const refund = () => Math.max(0, num(R.deposit) - retained());
const depTooBig = () => R.depMode === 'part' && wantRetained() > num(R.deposit);
const depRuleText = () => {
  const t = T[R.lang] || T.DE;
  if (R.depMode === 'back') return t.depBack;
  if (R.depMode === 'part') return depTooBig() ? t.depKeep : pctOf() + ' % = ' + eur(retained()) + ' · ' + t.depRestBack;
  return t.depKeep;
};
const depLineText = () => {
  const t = T[R.lang] || T.DE;
  if (R.depMode === 'back') return t.depLineBack;
  if (R.depMode === 'part') return depTooBig() ? t.depLine : t.depLinePart.split('{pct}').join(String(pctOf())).split('{sum}').join(eur(retained()));
  return t.depLine;
};
const PAYER_TEXT = {
  DE: { SELLER: 'Verkäufer (Lemax)', BUYER: 'Käufer', AGREED: 'nach Vereinbarung' },
  EN: { SELLER: 'Seller (Lemax)', BUYER: 'Buyer', AGREED: 'as agreed' },
  RU: { SELLER: 'Продавец (Lemax)', BUYER: 'Покупатель', AGREED: 'по договорённости' }
};
const SIZES = [150, 175, 200];
const K_SIZE = 'reserv2-size', K_DRAFT = 'reserv2-draft-v1', K_PASS = 'priemka-pass';

const R = {
  step: 0, size: 175, emp: '', vin: '', plate: '', card: null, carName: '',
  buyer: '', phone: '', address: '', lang: 'DE',
  price: '', deposit: '', until: '', terms: '', work: '', payer: '', note: '',
  nr: '', nrAuto: true, version: '01', depMode: 'keep', depPct: 10, dlPath: '/ТЕСТ РЕЗЕРВ'
};
let panel = '', err = '', cards = null, cardsLoading = null, cardsErr = null, pickerQ = '';
let dictText = '', dictErr = '', rec = null;

const $ = (s) => document.querySelector(s);
const h = (t, a = {}, ...c) => {
  const e = document.createElement(t);
  for (const [k, v] of Object.entries(a)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const x of c.flat()) if (x != null && x !== false) e.append(x.nodeType ? x : document.createTextNode(x));
  return e;
};
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
const today = () => new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const num = (v) => { const n = Number(String(v || '').replace(/[^\d]/g, '')); return isFinite(n) ? n : 0; };
const eur = (v) => (v === '' || v == null || !num(v) ? '—' : num(v).toLocaleString('de-DE') + ' €');
const balance = () => (num(R.price) ? num(R.price) - num(R.deposit) : '');
const status = (t, ms = 3200) => {
  const el = $('#status');
  if (!t) { el.hidden = true; el.textContent = ''; return; }
  el.textContent = t; el.hidden = false;
  clearTimeout(status.t); status.t = setTimeout(() => { el.hidden = true; }, ms);
};
const chips = (box, items, getV, getL, cur, on) => {
  box.replaceChildren(...items.map((it, i) => {
    const v = getV(it, i);
    const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(cur() === v) }, getL(it, i));
    b.addEventListener('click', () => on(cur() === v ? '' : v));
    return b;
  }));
};
const field = (label, input, hint) => h('label', { class: 'pi-field' }, h('span', {}, label), input, hint ? h('span', { class: 'pi-sub' }, hint) : null);

/* ---------- Черновик ---------- */
let saveT = 0;
const save = () => {
  clearTimeout(saveT);
  saveT = setTimeout(() => store.set(K_DRAFT, { ...R, card: R.card ? { id: R.card.id, name: R.card.name, list: R.card.list, url: R.card.url } : null }), 250);
};
const restore = () => {
  const d = store.get(K_DRAFT);
  if (!d) return false;
  const any = d.vin || d.plate || d.buyer || d.card || d.terms || d.price;
  if (!any) return false;
  Object.assign(R, d, { step: 0 });
  if (typeof R.nrAuto !== 'boolean') R.nrAuto = !R.nr;
  return true;
};

/* ---------- Прокси (тот же, что у рабочей формы) ---------- */
const api = () => String(window.APP_API || '').replace(/\/$/, '');
const getPass = () => { try { return localStorage.getItem(K_PASS) || ''; } catch { return ''; } };
const setPass = (v) => { try { v ? localStorage.setItem(K_PASS, v) : localStorage.removeItem(K_PASS); } catch {} };
const askPass = () => { const p = window.prompt('Пароль приложения'); if (p) setPass(p.trim()); return !!p; };
const mkErr = (code, message) => ({ code, message });
async function call(path, init, retry) {
  if (!api() || /ВАШ/.test(api())) throw mkErr('tool_error', 'не задан адрес прокси в config.js');
  if (!getPass() && !askPass()) throw mkErr('bad_password', 'нет пароля');
  let r;
  try { r = await fetch(api() + path, { ...(init || {}), headers: { ...((init && init.headers) || {}), 'x-pass': getPass() } }); }
  catch { throw mkErr('server_unavailable', 'нет связи с прокси'); }
  if (r.status === 401) { setPass(''); if (!retry && askPass()) return call(path, init, true); throw mkErr('bad_password', 'неверный пароль'); }
  let data = null; try { data = await r.json(); } catch {}
  if (!r.ok) throw mkErr(r.status === 422 ? 'invalid_json' : 'tool_error', (data && data.error) || ('ошибка ' + r.status));
  return data;
}
const msgOf = (e) => {
  switch (e && e.code) {
    case 'bad_password': return 'Неверный пароль приложения.';
    case 'server_unavailable': case 'upstream_error': return 'Сервер не ответил. Попробуйте через минуту.';
    default: return 'Не получилось (' + ((e && (e.message || e.code)) || 'ошибка') + ')';
  }
};
const EXCL = /^отгружен/i;
const extra = (c) => [].concat((c.comments || []).map((m) => m && (m.text || '')), (c.checklists || []).map((l) => JSON.stringify((l && (l.items || l.checkItems || l.name)) || ''))).join(' ');
const toCard = (c, list) => ({ id: c.id, name: c.name || '', desc: ((c.desc ?? c.description ?? '') + ' ' + extra(c)).replace(/\u200c/g, ' '), url: c.url || c.webUrl || c.shortUrl || '', list: list || '' });
const extract = (p) => {
  if (!p || typeof p !== 'object') return null;
  if (Array.isArray(p)) return p.filter((c) => c && c.id).map((c) => toCard(c, (c.list && c.list.name) || c.list || ''));
  const out = [];
  if (Array.isArray(p.lists)) {
    for (const l of p.lists) { if (EXCL.test(l.name || '')) continue; for (const c of l.cards || []) out.push(toCard(c, l.name)); }
    return out;
  }
  const nodes = Array.isArray(p.cards) ? p.cards : (p.cards && Array.isArray(p.cards.nodes) ? p.cards.nodes : null);
  if (!nodes) return null;
  for (const c of nodes) { const ln = (c.list && c.list.name) || ''; if (EXCL.test(ln)) continue; out.push(toCard(c, ln)); }
  return out;
};
const loadCards = () => {
  if (cards) return Promise.resolve(true);
  if (cardsLoading) return cardsLoading;
  cardsLoading = (async () => {
    const p = await call('/api/cards');
    const got = extract(p);
    if (got === null) throw mkErr('tool_error', 'неожиданный формат ответа');
    cards = got; cardsErr = null; return true;
  })().catch((e) => { cardsErr = e; throw e; }).finally(() => { cardsLoading = null; });
  return cardsLoading;
};
const withCards = async () => { try { await loadCards(); return { live: true }; } catch (e) { return { live: false, err: e }; } };
const norm = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9#?]/g, '');
const matchCards = () => {
  const v = norm(R.vin).replace(/#/g, ''), p = norm(R.plate).replace(/#/g, '');
  const l6 = v.slice(-6), l3 = v.slice(-3);
  return (cards || []).map((c) => {
    const hay = norm(c.name + ' ' + c.desc);
    let sc = 0;
    if (v.length === 17 && !v.includes('?') && hay.includes(v)) sc += 100;
    else if (l6.length === 6 && !l6.includes('?') && hay.includes(l6)) sc += 60;
    else if (l3.length === 3 && !l3.includes('?') && hay.includes('#' + l3)) sc += 45;
    if (p.length >= 4 && !p.includes('?') && hay.includes(p)) sc += 80;
    return { c, sc };
  }).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc);
};
const suggestNr = (c) => {
  const m = String((c && c.name) || '').match(/#\s*(\d{2,6})/);
  if (m) return m[1] + '-R001';
  return R.nr || 'R001';
};
const choose = (c) => {
  R.card = c;
  if (R.nrAuto || !R.nr || /^R\d+$/.test(R.nr)) { R.nr = suggestNr(c); R.nrAuto = true; }
  renderStep(); renderBar(); save();
  status('Автомобиль выбран: ' + c.name);
};
const findCard = async () => {
  if (!R.vin && !R.plate) { status('Введите VIN, номер или внутренний номер'); return; }
  status('Ищу карточку в Trello…', 8000);
  const r = await withCards();
  if (!r.live) { status(msgOf(r.err) + '. Впишите данные вручную.', 6000); return; }
  const m = matchCards();
  if (m.length && m[0].sc >= 45 && (!m[1] || m[1].sc < m[0].sc)) { choose(m[0].c); status(''); return; }
  status('');
  if (m.length) { panel = 'picker'; pickerQ = ''; renderPanel(); return; }
  status('Подходящей карточки нет. Проверьте номер или выберите из списка.', 6000);
};

/* ---------- Отрисовка ---------- */
const renderHeader = () => {
  $('#sizeSum').textContent = 'Размер текста: ' + R.size + '%';
  chips($('#sizeChips'), SIZES, (v) => v, (v) => v + '%', () => R.size, (v) => { if (v) { R.size = v; store.set(K_SIZE, v); applySize(); renderHeader(); } });
  $('#header').className = R.step > 0 ? 'pi-top pi-top-compact' : 'pi-top';
};
const applySize = () => { $('#app').style.fontSize = (R.size / 100) + 'rem'; };
const renderBar = () => {
  $('#sumCar').textContent = R.card ? R.card.name : (R.carName || 'Автомобиль не выбран');
  $('#sumDmg').textContent = 'Резервация ' + (R.nr || '—') + ' · v' + (R.version || '01');
  $('#btnNext').hidden = R.step >= STEPS.length - 1;
  $('#btnPrev').hidden = R.step === 0;
  $('#progress').textContent = 'Шаг ' + (R.step + 1) + ' из ' + STEPS.length;
  $('#title').textContent = STEPS[R.step];
};
const scrollTop = () => {
  const jump = () => {
    try { if (app) app.scrollTop = 0; } catch {}
    try { $('#top').scrollIntoView({ block: 'start' }); } catch {}
    try { window.scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; } catch {}
  };
  jump(); requestAnimationFrame(jump); [60, 200, 450].forEach((ms) => setTimeout(jump, ms));
};
const go = (i) => { R.step = Math.max(0, Math.min(STEPS.length - 1, i)); panel = ''; err = ''; renderHeader(); renderBar(); renderStep(); renderPanel(); scrollTop(); save(); };

const textInput = (value, placeholder, onInput, opts = {}) => {
  const el = h('input', { type: opts.num ? 'text' : 'text', inputmode: opts.num ? 'numeric' : null, class: opts.mono ? 'pi-mono' : null, value: value, placeholder: placeholder, autocomplete: 'off' });
  el.addEventListener('input', () => { onInput(el.value); save(); });
  return el;
};

const renderStep = () => {
  const box = $('#body');
  const n = [];
  if (R.step === 0) {
    n.push(h('div', { class: 'pi-acts2' },
      h('button', { type: 'button', onclick: () => { dictText = ''; dictErr = ''; panel = 'dict'; renderPanel(); } }, 'Надиктовать голосом')));
    n.push(h('p', { class: 'pi-hint' }, 'Скажите машину, покупателя, телефон, цену, аванс и срок: что распознается — заполнится, остальное впишете руками.'));
    n.push(field('Имя сотрудника *', textInput(R.emp, 'Кто оформляет резервацию', (v) => { R.emp = v; })));
    n.push(field('Марка и модель', textInput(R.carName, 'например Peugeot e-208 #480', (v) => {
      R.carName = v;
      if (R.nrAuto) {
        const m = v.match(/#\s*(\d{2,6})/);
        R.nr = m ? m[1] + '-R001' : '';
        renderBar();
      }
    })));
    n.push(h('p', { class: 'pi-hint' }, 'Введите VIN, госномер или внутренний номер (3–4 цифры) и нажмите «Найти карточку». Карточка нужна, чтобы резервация попала в нужное авто. Если карточка не находится, марку и модель можно вписать выше.'));
    n.push(h('div', { class: 'pi-row2' },
      field('VIN', textInput(R.vin, '17 символов', (v) => { R.vin = v.toUpperCase().replace(/\s/g, ''); }, { mono: true })),
      field('Госномер', textInput(R.plate, 'например 2ASP989', (v) => { R.plate = v.toUpperCase().replace(/\s/g, ''); }, { mono: true }))));
    n.push(h('div', { class: 'pi-acts2' },
      h('button', { type: 'button', onclick: findCard }, 'Найти карточку'),
      h('button', { type: 'button', onclick: () => { pickerQ = ''; panel = 'picker'; renderPanel(); } }, 'Выбрать из списка')));
    if (R.card) n.push(h('div', { class: 'pi-carbox' },
      h('div', { class: 'pi-nm' }, R.card.name),
      h('div', { class: 'pi-meta' }, 'Карточка Trello' + (R.card.list ? ', список «' + R.card.list + '»' : '')),
      h('button', { type: 'button', class: 'pi-linkbtn', onclick: () => { R.card = null; renderStep(); renderBar(); save(); } }, 'Выбрать другую')));
  }
  if (R.step === 1) {
    n.push(field('Имя покупателя *', textInput(R.buyer, 'Фамилия, имя', (v) => { R.buyer = v; })));
    n.push(field('Телефон *', textInput(R.phone, '+49 …', (v) => { R.phone = v; })));
    const addr = h('textarea', { rows: 3, placeholder: 'Улица, дом, индекс, город' });
    addr.value = R.address;
    addr.addEventListener('input', () => { R.address = addr.value; save(); });
    n.push(field('Адрес', addr));
    n.push(h('div', { class: 'pi-group' }, h('div', { class: 'pi-label' }, 'Язык документа для клиента'),
      h('div', { class: 'pi-chips', id: 'langChips' })));
    n.push(h('p', { class: 'pi-hint' }, 'Немецкий — по умолчанию. Русский — только для внутренних проб.'));
  }
  if (R.step === 2) {
    n.push(h('div', { class: 'pi-row2' },
      field('Цена, EUR', textInput(R.price, 'например 12500', (v) => { R.price = v.replace(/[^\d]/g, ''); renderBalance(); })),
      field('Аванс, EUR', textInput(R.deposit, 'обычно 500', (v) => { R.deposit = v.replace(/[^\d]/g, ''); renderBalance(); }))));
    n.push(h('div', { class: 'pi-panel2' }, h('div', { class: 'pi-label' }, 'Остаток к оплате'), h('div', { class: 'pi-sum' }, h('b', { id: 'bal' }, eur(balance())))));
    n.push(h('div', { class: 'pi-group' }, h('div', { class: 'pi-label' }, 'Аванс, если клиент откажется'), h('div', { class: 'pi-chips', id: 'depChips' })));
    if (R.depMode === 'part') {
      n.push(h('div', { class: 'pi-row2' },
        field('Удержать, % от цены', textInput(String(R.depPct ?? ''), '10', (v) => { R.depPct = v.replace(/[^\d]/g, ''); save(); renderStep(); })),
        h('div', { class: 'pi-panel2' }, h('div', { class: 'pi-label' }, 'Удержим / вернём'), h('div', { class: 'pi-sum' }, h('b', {}, eur(retained()) + ' / ' + eur(refund()))))));
      if (depTooBig()) n.push(h('p', { class: 'pi-err' }, 'Удержание (' + eur(wantRetained()) + ') больше аванса (' + eur(num(R.deposit)) + '). В документ пойдёт весь аванс: проверьте сумму аванса или процент.'));
    }
    n.push(h('p', { class: 'pi-hint' }, 'По умолчанию не возвращается. «Частично» — удерживаем процент от цены, остаток аванса возвращаем. Эта строка попадёт в документ клиенту.'));
    n.push(field('Резерв действует до', textInput(R.until, 'например 15.01.2027 или 14 дней', (v) => { R.until = v; })));
    const work = h('textarea', { rows: 3, placeholder: 'Например: TÜV neu, Winterreifen, Zulassung — что именно делает Lemax' });
    work.value = R.work;
    work.addEventListener('input', () => { R.work = work.value; save(); });
    n.push(field('Согласованные работы', work));
    n.push(h('div', { class: 'pi-group' }, h('div', { class: 'pi-label' }, 'Кто оплачивает работы'), h('div', { class: 'pi-chips', id: 'payerChips' })));
    n.push(h('p', { class: 'pi-hint' }, 'Обязательно: именно здесь возникают споры.'));
    const terms = h('textarea', { rows: 4, placeholder: 'Что ещё договорились: сроки, доставка, оплата, обмен, гарантия' });
    terms.value = R.terms;
    terms.addEventListener('input', () => { R.terms = terms.value; save(); });
    n.push(field('Условия / договорённости', terms));
    const note = h('textarea', { rows: 3, placeholder: 'Только для INTERN: клиент этого не увидит' });
    note.value = R.note;
    note.addEventListener('input', () => { R.note = note.value; save(); });
    n.push(field('Внутренняя заметка (только INTERN)', note));
  }
  if (R.step === 3) {
    n.push(h('div', { class: 'pi-row2' },
      field('Номер резерва', textInput(R.nr, 'например 480-R001', (v) => { R.nr = v; R.nrAuto = false; renderBar(); })),
      field('Версия', textInput(R.version, '01', (v) => { R.version = v.replace(/[^\d]/g, '') || '01'; renderBar(); }))));
    n.push(h('div', { class: 'pi-panel2' },
      h('div', { class: 'pi-label' }, 'Что уйдёт в документ'),
      h('dl', {},
        h('dt', {}, 'Автомобиль'), h('dd', {}, (R.card ? R.card.name : R.carName) || 'не выбран'),
        h('dt', {}, 'Покупатель'), h('dd', {}, [R.buyer, R.phone].filter(Boolean).join(' · ') || 'не указан'),
        h('dt', {}, 'Цена и аванс'), h('dd', {}, eur(R.price) + ' · аванс ' + eur(R.deposit) + ' · остаток ' + eur(balance())),
        h('dt', {}, 'Аванс при отказе'), h('dd', {}, depRuleText()),
        h('dt', {}, 'Резерв до'), h('dd', {}, R.until || 'не указано'),
        h('dt', {}, 'Работы и оплата'), h('dd', {}, [R.work, R.payer ? ((PAYER_TEXT[R.lang] || PAYER_TEXT.DE)[R.payer] || R.payer) : ''].filter(Boolean).join(' · ') || 'не указано'))));
    const miss = missing();
    if (miss.length) n.push(h('p', { class: 'pi-err' }, 'Сначала заполните: ' + miss.join(', ') + '.'));
    n.push(h('div', { class: 'pi-acts2' },
      h('button', { type: 'button', class: 'pi-primary', disabled: miss.length > 0, onclick: (e) => makeDoc(e.currentTarget, 'KUNDE') }, 'PDF для клиента'),
      h('button', { type: 'button', disabled: miss.length > 0, onclick: (e) => makeDoc(e.currentTarget, 'INTERN') }, 'PDF INTERN')));
    n.push(field('Папка в Dropbox', textInput(R.dlPath, '/ТЕСТ РЕЗЕРВ', (v) => { R.dlPath = v; save(); }), 'Для настоящей машины замените на её папку.'));
    n.push(h('div', { class: 'pi-acts2' },
      h('button', { type: 'button', class: 'pi-primary', disabled: miss.length > 0 || !R.card, onclick: (e) => saveCloud(e.currentTarget) }, 'В Dropbox и в Trello')));
    n.push(h('p', { class: 'pi-hint' }, R.card ? 'Кладёт PDF клиента в папку и отмечает карточку в Trello. Пробная версия: остальное никуда не уходит.' : 'Чтобы сохранить в Trello, выберите карточку из списка на первом шаге.'));
  }
  box.replaceChildren(...n.filter(Boolean));
  if (R.step === 1) chips($('#langChips'), LANGS, (x) => x[0], (x) => x[1], () => R.lang, (v) => { R.lang = v || 'DE'; save(); renderStep(); });
  if (R.step === 2) chips($('#payerChips'), PAYERS, (x) => x[0], (x) => x[1], () => R.payer, (v) => { R.payer = v; save(); renderStep(); });
  if (R.step === 2) chips($('#depChips'), DEPBACK, (x) => x[0], (x) => x[1], () => R.depMode, (v) => { R.depMode = v || 'keep'; save(); renderStep(); });
};
const renderBalance = () => { const el = $('#bal'); if (el) el.textContent = eur(balance()); };

/* ---------- Окно выбора карточки ---------- */
const renderPanel = () => {
  const box = $('#panel');
  const reveal = () => setTimeout(() => {
    try { box.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch {}
  }, 30);
  if (panel === 'dict') {
    const ta = h('textarea', { rows: 6, placeholder: 'Например: машина 480, покупатель господин Лотц, телефон +49 170 1234567, цена 15900, аванс 500, резерв до 15.01.2027, работы TÜV и зимние шины, оплачивает продавец' });
    ta.value = dictText;
    ta.addEventListener('input', () => { dictText = ta.value; });
    const mic = micBtn(ta);
    box.replaceChildren(h('div', { class: 'pi-panel' },
      h('h3', {}, 'Надиктовать'),
      h('p', { class: 'pi-hint' }, 'Говорите обычными словами. Заполнится то, что разобралось, остальное допишете руками.'),
      field('Что сказали', ta),
      dictErr ? h('p', { class: 'pi-err', role: 'alert', style: 'white-space:pre-line' }, dictErr) : null,
      dictErr === MIC_HELP ? copyLinkBtn() : null,
      mic ? null : h('p', { class: 'pi-hint' }, 'В этом браузере нет кнопки «Говорить». Диктуйте микрофоном на клавиатуре телефона.'),
      h('div', { class: 'pi-acts2' },
        mic,
        h('button', { type: 'button', class: 'pi-primary', onclick: applyDict }, 'Разобрать и заполнить')),
      h('button', { type: 'button', onclick: () => { panel = ''; renderPanel(); } }, 'Отмена')));
    reveal();
    return;
  }
  if (panel !== 'picker') { box.replaceChildren(); return; }
  const q = h('input', { type: 'text', value: pickerQ, placeholder: 'Поиск по названию', autocomplete: 'off', 'aria-label': 'Поиск карточки' });
  const list = h('div', { class: 'pi-cands' });
  const draw = () => {
    pickerQ = q.value;
    const t = q.value.trim().toUpperCase();
    const src = cards || [];
    const f = src.filter((c) => !t || (c.name + ' ' + (c.desc || '').slice(0, 80)).toUpperCase().includes(t)).slice(0, 30);
    list.replaceChildren(...(f.length ? f.map((c) => h('button', { type: 'button', class: 'pi-cand', onclick: () => { choose(c); panel = ''; renderPanel(); } }, h('b', {}, c.name), h('span', {}, c.list || ''))) : [h('p', { class: 'pi-hint' }, cardsErr ? msgOf(cardsErr) : 'Ничего не найдено')]));
  };
  q.addEventListener('input', draw);
  if (!cards && !cardsErr) { list.append(h('p', { class: 'pi-hint' }, 'Загружаю список из Trello…')); withCards().then(draw); }
  draw();
  box.replaceChildren(h('div', { class: 'pi-panel' }, h('h3', {}, 'Выбрать автомобиль'), field('Поиск по названию', q), list,
    h('button', { type: 'button', onclick: () => { panel = ''; renderPanel(); } }, 'Отмена')));
  reveal();
};

/* ---------- Диктовка ---------- */
const MIC_HELP = [
  'Микрофон закрыт: страница открыта внутри WhatsApp или другого приложения.',
  'Откройте её в Safari: «Поделиться» сверху → «Открыть в Safari», потом «Говорить» → «Разрешить».',
  'Если и в Safari не пускает: Настройки → Safari → Микрофон → «Разрешить».',
  'Или без микрофона: нажмите микрофон на клавиатуре в поле «Что сказали».'
].join('\n');
const copyLinkBtn = () => {
  const b = h('button', { type: 'button' }, 'Скопировать ссылку');
  b.addEventListener('click', async () => {
    const url = location.href;
    try { await navigator.clipboard.writeText(url); b.textContent = 'Ссылка скопирована'; return; } catch {}
    try {
      const t = document.createElement('textarea');
      t.value = url; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
      b.textContent = 'Ссылка скопирована';
    } catch { b.textContent = 'Скопируйте адрес: ' + url; }
  });
  return b;
};
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const micBtn = (ta) => {
  if (!SR) return null;
  const b = h('button', { type: 'button' }, 'Говорить');
  b.addEventListener('click', () => {
    if (rec) { try { rec.stop(); } catch {} return; }
    const base = ta.value.trim();
    try {
      rec = new SR();
      rec.lang = 'ru-RU';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (e) => {
        let t = '';
        for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript + ' ';
        ta.value = (base ? base + ' ' : '') + t.trim();
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      };
      rec.onend = () => { rec = null; b.textContent = 'Говорить'; };
      rec.onerror = (e) => {
        const blocked = e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture';
        dictErr = blocked ? MIC_HELP : 'Не удалось распознать речь. Можно надиктовать микрофоном на клавиатуре телефона.';
        renderPanel();
      };
      b.textContent = 'Стоп';
      rec.start();
    } catch { rec = null; dictErr = MIC_HELP; renderPanel(); }
  });
  return b;
};
const parseDictText = (raw) => {
  const t = String(raw || '').replace(/\s+/g, ' ').trim();
  const f = {};
  const vin = t.match(/\b([A-HJ-NPR-Z0-9]{17})\b/);
  if (vin) f.vin = vin[1];
  const ph = t.match(/(\+?\d[\d\s\-()]{8,}\d)/);
  if (ph) { const d = ph[1].replace(/[^\d+]/g, ''); if (d.replace(/\D/g, '').length >= 8) f.phone = d; }
  const card = t.match(/#\s*(\d{2,6})/)
    || t.match(/(?:^|[\s,.;:])(?:машин[а-яё]*|авто[а-яё]*|автомобил[а-яё]*|карточк[а-яё]*)\s*(?:номер\s*)?(\d{2,6})(?!\d)/i)
    || t.match(/(?:^|[\s,.;:])номер\s*(?:машин[а-яё]*|авто[а-яё]*|автомобил[а-яё]*|карточк[а-яё]*)\s*(\d{2,6})(?!\d)/i);
  if (card) f.cardNr = card[1];
  const money = (re) => {
    const m = t.match(re);
    if (!m) return '';
    const raw = m[1].trim();
    if (/^\d{1,2}[.\/]\d{1,2}[.\/]\d{2,4}$/.test(raw)) return '';
    return raw.replace(/[^\d]/g, '');
  };
  const price = money(/(?:цена|стоит|стоимость|продаём|отдаём)\s*[:—\-]?\s*(\d[\d\s.]{1,9})/i);
  if (price) f.price = price;
  const dep = money(/(?:аванс|задаток|предоплат[а-яё]*)\s*[:—\-]?\s*(\d[\d\s.]{0,8})/i);
  if (dep) f.deposit = dep;
  const pl = t.match(/номерн[а-яё]*\s*знак[а-яё]*\s*([A-ZÄÖÜ]{1,3}\s?[A-Z]{1,2}\s?\d{1,4})/i);
  if (pl) f.plate = pl[1].toUpperCase().replace(/[\s-]/g, '');
  const dt = t.match(/(?:до|срок[а-яё]*|резерв[а-яё]*)\s*(?:до\s*)?(\d{1,2}[.\/]\d{1,2}[.\/]\d{2,4})/i);
  if (dt) f.until = dt[1].replace(/\//g, '.');
  const bm = t.match(/(?:^|[\s,.;:])(?:покупател[а-яё]*|клиент[а-яё]*)\s*[:\-]?\s*([^,.;]{2,60})/i);
  if (bm) {
    let v = bm[1].trim();
    v = v.replace(/\b(телефон|тел|номер|цена|аванс|до|работы|адрес)\b[\s\S]*$/i, '').trim();
    if (v) f.buyer = v;
  }
  const paySeller = /(?:за счёт\s*(?:продав[а-яё]*|лемакс|lemax))|(?:(?:продав[а-яё]*|лемакс|lemax)\s*(?:платит|оплач[а-яё]*))|(?:(?:платит|оплачивает|оплачиваем)\s*(?:за\s*)?(?:продав[а-яё]*|лемакс|lemax))/i;
  const payBuyer = /(?:за счёт\s*(?:покупател[а-яё]*|клиент[а-яё]*))|(?:(?:покупател[а-яё]*|клиент[а-яё]*)\s*(?:платит|оплач[а-яё]*))|(?:(?:платит|оплачивает|оплачиваем)\s*(?:за\s*)?(?:покупател[а-яё]*|клиент[а-яё]*))/i;
  if (paySeller.test(t)) f.payer = 'SELLER';
  else if (payBuyer.test(t)) f.payer = 'BUYER';
  else if (/по договорённости|пополам/i.test(t)) f.payer = 'AGREED';
  const marks = [
    ['work', /(?:согласованные работы|работы|сделать|подготовить|подготовка)/i],
    ['terms', /(?:договорённости|договорились|условия|прочее)/i],
    ['note', /(?:заметка|для себя|внутри)/i],
    ['address', /(?:адрес|проживает|живёт)/i]
  ];
  const hits = [];
  for (const [k, re] of marks) { const m = t.match(re); if (m) hits.push({ k, start: m.index, end: m.index + m[0].length }); }
  hits.sort((a, b) => a.start - b.start);
  for (let i = 0; i < hits.length; i++) {
    const stop = i + 1 < hits.length ? hits[i + 1].start : t.length;
    const v = t.slice(hits[i].end, stop).replace(/^[\s:—\-]+/, '').replace(/[.;]+$/, '').trim();
    if (v && !f[hits[i].k]) f[hits[i].k] = v;
  }
  for (const k of ['work', 'terms', 'note', 'address']) {
    if (!f[k]) continue;
    f[k] = f[k]
      .replace(/[,;]?\s*(?:оплачивает|оплачиваем|платит|за счёт)\s*[^,.;]*/gi, '')
      .replace(/(?:^|[\s,.;:])(?:машин[а-яё]*|авто[а-яё]*|автомобил[а-яё]*)\s*\d{2,6}/gi, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/^[\s,.;:—\-]+|[\s,.;:—\-]+$/g, '')
      .trim();
    if (!f[k]) delete f[k];
  }
  return f;
};
const applyDict = () => {
  const text = (dictText || '').trim();
  dictErr = '';
  if (!text) { dictErr = 'Сначала надиктуйте или напишите текст.'; renderPanel(); return; }
  const f = parseDictText(text);
  const got = [];
  if (f.vin) { R.vin = f.vin; got.push('VIN'); }
  if (f.plate) { R.plate = f.plate; got.push('госномер'); }
  if (f.cardNr) { if (!R.carName) R.carName = '#' + f.cardNr; if (R.nrAuto) R.nr = f.cardNr + '-R001'; got.push('машина'); }
  if (f.buyer) { R.buyer = f.buyer; got.push('покупатель'); }
  if (f.phone) { R.phone = f.phone; got.push('телефон'); }
  if (f.address) { R.address = f.address; got.push('адрес'); }
  if (f.price) { R.price = f.price; got.push('цена'); }
  if (f.deposit) { R.deposit = f.deposit; got.push('аванс'); }
  if (f.until) { R.until = f.until; got.push('резерв до'); }
  if (f.payer) { R.payer = f.payer; got.push('кто оплачивает'); }
  if (f.work) { R.work = f.work; got.push('работы'); }
  if (f.terms) { R.terms = f.terms; got.push('договорённости'); }
  if (f.note) { R.note = f.note; got.push('заметка'); }
  dictText = '';
  panel = '';
  save();
  renderBar(); renderStep(); renderPanel(); scrollTop();
  if (got.length) status('Распознано: ' + got.join(', ') + '. Проверьте и допишите остальное.', 9000);
  else status('Ничего не разобрал. Впишите руками или скажите другими словами.', 7000);
};

/* ---------- Документ ---------- */
const T = {
  DE: {
    title: 'Reservierungsbestätigung', intern: 'Reservierung – interne Aufnahme',
    intro: 'Hiermit bestätigen wir die folgenden Vereinbarungen zur Reservierung des nachstehenden Fahrzeugs.',
    car: 'Fahrzeug', vin: 'FIN / VIN', plate: 'Kennzeichen', buyer: 'Käufer', phone: 'Telefon', addr: 'Anschrift',
    price: 'Kaufpreis', dep: 'Anzahlung', rest: 'Restbetrag', until: 'Reservierung gültig bis',
    work: 'Vereinbarte Arbeiten', payer: 'Kostenübernahme', terms: 'Weitere Vereinbarungen',
    note: 'Interne Notiz', emp: 'Mitarbeiter', date: 'Datum', nr: 'Reservierung Nr.', ver: 'Version',
    depLine: 'Die Anzahlung wird mit dem Kaufpreis verrechnet. Bei Nichtabnahme des Fahrzeugs bleibt die Anzahlung bei Lemax e.K.',
    depLineBack: 'Die Anzahlung wird mit dem Kaufpreis verrechnet. Bei Nichtabnahme des Fahrzeugs wird die Anzahlung vollständig an den Käufer zurückgezahlt.',
    depRule: 'Anzahlung bei Nichtabnahme', depKeep: 'bleibt bei Lemax e.K.', depBack: 'wird zurückgezahlt', depRestBack: 'Rest wird zurückgezahlt',
    depLinePart: 'Die Anzahlung wird mit dem Kaufpreis verrechnet. Bei Nichtabnahme des Fahrzeugs werden {pct} % des Kaufpreises ({sum}) einbehalten; der Rest der Anzahlung wird an den Käufer zurückgezahlt. Der Käufer kann nachweisen, dass kein oder ein wesentlich geringerer Schaden entstanden ist.',
    sign: 'Mit der Unterschrift bestätigt der Käufer die oben festgehaltenen Vereinbarungen.',
    seller: 'Lemax e.K.', cust: 'Käufer', only: 'Nur für den internen Gebrauch'
  },
  EN: {
    title: 'Reservation confirmation', intern: 'Reservation – internal record',
    intro: 'We confirm the following agreements for the reservation of the vehicle below.',
    car: 'Vehicle', vin: 'VIN', plate: 'Registration', buyer: 'Buyer', phone: 'Phone', addr: 'Address',
    price: 'Price', dep: 'Deposit', rest: 'Balance', until: 'Reservation valid until',
    work: 'Agreed work', payer: 'Costs borne by', terms: 'Further agreements',
    note: 'Internal note', emp: 'Employee', date: 'Date', nr: 'Reservation no.', ver: 'Version',
    depLine: 'The deposit is offset against the purchase price. If the vehicle is not taken, the deposit remains with Lemax e.K.',
    depLineBack: 'The deposit is offset against the purchase price. If the vehicle is not taken, the deposit is refunded in full to the buyer.',
    depRule: 'Deposit if not taken', depKeep: 'remains with Lemax e.K.', depBack: 'is refunded', depRestBack: 'rest is refunded',
    depLinePart: 'The deposit is offset against the purchase price. If the vehicle is not taken, {pct} % of the purchase price ({sum}) is retained; the rest of the deposit is refunded to the buyer. The buyer may prove that no damage, or substantially less damage, was caused.',
    sign: 'By signing, the buyer confirms the agreements recorded above.',
    seller: 'Lemax e.K.', cust: 'Buyer', only: 'For internal use only'
  },
  RU: {
    title: 'Подтверждение резервации', intern: 'Резервация — внутренняя запись',
    intro: 'Настоящим подтверждаем следующие договорённости о резервации указанного автомобиля.',
    car: 'Автомобиль', vin: 'VIN', plate: 'Госномер', buyer: 'Покупатель', phone: 'Телефон', addr: 'Адрес',
    price: 'Цена', dep: 'Аванс', rest: 'Остаток', until: 'Резерв действует до',
    work: 'Согласованные работы', payer: 'Кто оплачивает', terms: 'Прочие договорённости',
    note: 'Внутренняя заметка', emp: 'Сотрудник', date: 'Дата', nr: 'Номер резервации', ver: 'Версия',
    depLine: 'Аванс засчитывается в цену. При отказе от автомобиля аванс остаётся у Lemax e.K.',
    depLineBack: 'Аванс засчитывается в цену. При отказе от автомобиля аванс полностью возвращается покупателю.',
    depRule: 'Аванс при отказе', depKeep: 'остаётся у Lemax e.K.', depBack: 'возвращается', depRestBack: 'остаток возвращается',
    depLinePart: 'Аванс засчитывается в цену. При отказе от автомобиля удерживается {pct} % цены ({sum}); остаток аванса возвращается покупателю. Покупатель вправе доказать, что ущерба нет или он существенно меньше.',
    sign: 'Подписью покупатель подтверждает зафиксированные выше договорённости.',
    seller: 'Lemax e.K.', cust: 'Покупатель', only: 'Только для внутреннего пользования'
  }
};
const missing = () => {
  const m = [];
  if (!(R.emp || '').trim()) m.push('имя сотрудника');
  if (!R.card && !(R.carName || '').trim()) m.push('автомобиль');
  if (!(R.buyer || '').trim()) m.push('имя покупателя');
  if (!(R.phone || '').trim()) m.push('телефон покупателя');
  if (!num(R.price)) m.push('цену');
  if (!(R.nr || '').trim()) m.push('номер резерва');
  return m;
};
const docBlocks = (kind) => {
  const t = T[R.lang] || T.DE;
  const B = [];
  const row = (k, v) => h('tr', {}, h('td', {}, k), h('td', {}, v || '—'));
  B.push(h('div', { class: 'rb' },
    h('div', { class: 'rt' }, kind === 'INTERN' ? t.intern : t.title),
    h('div', { class: 'rs' }, 'Lemax e.K. · ' + t.nr + ' ' + (R.nr || '—') + ' · ' + t.ver + ' ' + (R.version || '01') + ' · ' + today()),
    kind === 'INTERN' ? h('div', { style: 'color:#8d1f14;font-weight:700;font-size:12px' }, t.only) : null,
    h('div', { style: 'margin:6px 0 10px' }, t.intro),
    h('table', {},
      row(t.car, R.card ? R.card.name : (R.carName || '')),
      row(t.vin, R.vin), row(t.plate, R.plate),
      row(t.buyer, R.buyer), row(t.phone, R.phone), row(t.addr, R.address))));
  B.push(h('div', { class: 'rb' },
    h('table', {},
      row(t.price, eur(R.price)), row(t.dep, eur(R.deposit)), row(t.rest, eur(balance())),
      row(t.depRule, depRuleText()), row(t.until, R.until)),
    h('div', { style: 'margin-top:8px;font-size:12px;color:#3A4754' }, depLineText())));
  if ((R.work || '').trim() || R.payer) {
    B.push(h('div', { class: 'rb' }, h('h4', {}, t.work),
      (R.work || '').trim() ? h('div', { style: 'white-space:pre-wrap' }, R.work.trim()) : null,
      R.payer ? h('div', { style: 'margin-top:6px' }, t.payer + ': ' + ((PAYER_TEXT[R.lang] || PAYER_TEXT.DE)[R.payer] || R.payer)) : null));
  }
  if ((R.terms || '').trim()) B.push(h('div', { class: 'rb' }, h('h4', {}, t.terms), h('div', { style: 'white-space:pre-wrap' }, R.terms.trim())));
  if (kind === 'INTERN' && (R.note || '').trim()) B.push(h('div', { class: 'rb' }, h('h4', {}, t.note), h('div', { style: 'white-space:pre-wrap' }, R.note.trim())));
  if (kind === 'INTERN') B.push(h('div', { class: 'rb' }, h('table', {}, row(t.emp, R.emp), row(t.date, today()))));
  else B.push(h('div', { class: 'rb' }, h('div', { style: 'font-size:12px;margin-bottom:14px' }, t.sign),
    h('div', { style: 'display:flex;gap:20px' },
      h('div', { style: 'flex:1;border-top:1px solid #13202B;padding-top:4px;font-size:12px' }, t.seller),
      h('div', { style: 'flex:1;border-top:1px solid #13202B;padding-top:4px;font-size:12px' }, t.cust))));
  return B;
};
const ensurePdfLibs = async () => {
  if (window.jspdf && window.html2canvas) return true;
  const load = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = () => ok(true); s.onerror = () => no(false); document.head.append(s); });
  try {
    if (!window.jspdf) await load('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
    if (!window.html2canvas) await load('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
  } catch {}
  return !!(window.jspdf && window.html2canvas);
};
const buildPdf = async (kind) => {
  if (!(await ensurePdfLibs())) throw mkErr('lib', 'Библиотека PDF не загрузилась');
  if (typeof window.LemaxPdf === 'function' && window.jspdf && window.jspdf.jsPDF) {
    return window.LemaxPdf(window.jspdf.jsPDF, kind, R, T, PAYER_TEXT).output('blob');
  }
  const root = $('#report');
  root.replaceChildren(...docBlocks(kind));
  await Promise.all([...root.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
  let y = 12;
  for (const el of [...root.children]) {
    const cv = await window.html2canvas(el, { scale: 2, backgroundColor: '#ffffff', logging: false });
    const hh = cv.height * 186 / cv.width;
    if (y + hh > 285 && y > 12) { pdf.addPage(); y = 12; }
    pdf.addImage(cv.toDataURL('image/jpeg', 0.9), 'JPEG', 12, y, 186, hh);
    y += hh + 3;
  }
  root.replaceChildren();
  return pdf.output('blob');
};
const saveBlob = async (blob, filename) => {
  try {
    const file = new File([blob], filename, { type: blob.type || 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
      await navigator.share({ files: [file] });
      return 'saved';
    }
  } catch (e) { if (e && e.name === 'AbortError') throw mkErr('declined', ''); }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  return 'saved';
};
const fileName = (kind) => {
  const base = (R.nr || 'R').replace(/[^\w-]/g, '') + '_v' + (R.version || '01');
  return base + (kind === 'INTERN' ? '_INTERN' : '_KUNDE-' + (R.lang || 'DE')) + '.pdf';
};
const saveCloud = async (btn) => {
  const m = missing();
  if (m.length) { status('Заполните: ' + m.join(', '), 6000); return; }
  if (!R.card || !R.card.id) { status('Выберите карточку из списка на первом шаге', 6000); return; }
  const old = btn.textContent;
  btn.disabled = true; btn.textContent = 'Сохраняю…';
  try {
    const blob = await buildPdf('KUNDE');
    const name = fileName('KUNDE');
    const fd = new FormData();
    fd.append('cardId', R.card.id);
    fd.append('name', name);
    fd.append('path', (R.dlPath || '').trim());
    fd.append('comment', 'Резервация ' + (R.nr || '') + ' от ' + today() + ': ' + eur(R.price) + ', аванс ' + eur(R.deposit) + ' (' + (R.depMode === 'back' ? 'возвращается' : R.depMode === 'part' ? pctOf() + ' % удерживается' : 'не возвращается') + '). PDF: ' + name);
    fd.append('file', blob, name);
    const data = await call('/api/reservierung', { method: 'POST', body: fd });
    status('Готово: ' + (data.dropbox ? 'PDF в Dropbox, ' : '') + 'карточка отмечена', 9000);
  } catch (e) {
    status(msgOf(e), 7000);
  } finally { btn.disabled = false; btn.textContent = old; }
};
const makeDoc = async (btn, kind) => {
  const m = missing();
  if (m.length) { status('Заполните: ' + m.join(', '), 6000); return; }
  const old = btn.textContent;
  btn.disabled = true; btn.textContent = 'Собираю…';
  try {
    const blob = await buildPdf(kind);
    await saveBlob(blob, fileName(kind));
    status(kind === 'INTERN' ? 'PDF INTERN готов' : 'PDF для клиента готов');
  } catch (e) {
    if (e && e.code === 'declined') return;
    status(e && e.code === 'lib' ? e.message : 'Не удалось собрать PDF. Попробуйте ещё раз.', 5000);
  } finally { btn.disabled = false; btn.textContent = old; }
};

/* ---------- Запуск ---------- */
let app = null;
const SKELETON = [
  '<div class="pi-anchor" id="top"></div>',
  '<header class="pi-top" id="header">',
  '  <p class="pi-kicker">LEMAX · РЕЗЕРВАЦИЯ</p>',
  '  <h1>Резервация</h1>',
  '  <div class="pi-toprow">',
  '    <p class="pi-stamp" id="stamp"></p>',
  '    <button type="button" class="pi-linkbtn" id="btnNew">Новая резервация</button>',
  '  </div>',
  '  <p class="pi-hint">Пробная версия: документ собирается на телефоне, никуда не отправляется.</p>',
  '  <details class="pi-settings">',
  '    <summary id="sizeSum">Размер текста: 175%</summary>',
  '    <div class="pi-chips" id="sizeChips"></div>',
  '  </details>',
  '</header>',
  '<div id="panel"></div>',
  '<p class="pi-progress" id="progress"></p>',
  '<h2 id="title"></h2>',
  '<div id="body"></div>',
  '<p class="pi-message" id="status" role="status" hidden></p>',
  '<div class="pi-bar">',
  '  <div class="pi-sum"><b id="sumCar">Автомобиль не выбран</b><span id="sumDmg">Резервация —</span></div>',
  '</div>',
  '<nav class="pi-actions" aria-label="Шаги резервации">',
  '  <button type="button" class="pi-primary" id="btnNext">Дальше</button>',
  '  <button type="button" id="btnPrev" hidden>Назад</button>',
  '</nav>',
  '<div id="report" class="pi-report" aria-hidden="true"></div>'
].join('\n');
const init = () => {
  const size = store.get(K_SIZE);
  if (SIZES.includes(size)) R.size = size;
  restore();
  applySize(); renderHeader(); renderBar(); renderStep(); renderPanel();
  $('#stamp').textContent = today();
  $('#btnNew').addEventListener('click', () => {
    Object.assign(R, { step: 0, emp: '', vin: '', plate: '', card: null, carName: '', buyer: '', phone: '', address: '', lang: 'DE', price: '', deposit: '', until: '', terms: '', work: '', payer: '', note: '', nr: '', nrAuto: true, version: '01', depMode: 'keep', depPct: 10, dlPath: '/ТЕСТ РЕЗЕРВ' });
    store.del(K_DRAFT); renderHeader(); renderBar(); renderStep(); renderPanel(); scrollTop();
  });
  $('#btnNext').addEventListener('click', () => go(R.step + 1));
  $('#btnPrev').addEventListener('click', () => go(R.step - 1));
};
const framed = (() => { try { return window.top !== window.self; } catch { return true; } })();
const applyCap = () => {
  if (!framed) { document.documentElement.style.removeProperty('--pi-cap'); return; }
  const sh = window.screen.height;
  if (!sh) return;
  document.documentElement.style.setProperty('--pi-cap', Math.min(760, Math.max(380, Math.round(sh - 270))) + 'px');
};
const mount = (root) => {
  const host = root || document.getElementById('pi-root') || document.body;
  const el = document.createElement('main');
  el.className = 'pi-app'; el.id = 'app'; el.innerHTML = SKELETON;
  host.replaceChildren(el);
  app = el;
  applyCap();
  window.addEventListener('resize', applyCap);
  init();
};
const renderDoc = (kind) => {
  const r = document.getElementById('report');
  r.replaceChildren(...docBlocks(kind));
  r.style.cssText = 'position:static;left:auto;width:794px;max-width:100%;background:#fff;margin:8px auto;padding:0';
  return r.children.length;
};
window.Reserv = { mount, buildPdf, renderDoc, state: R };
if (!window.__RES_MANUAL_MOUNT__) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mount());
  else mount();
}
})();
