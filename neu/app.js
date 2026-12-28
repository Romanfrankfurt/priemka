/* Приёмка авто — Lemax. Один файл, без сборки.
   Работает поверх того же прокси, что и рабочая форма (config.js). */
(() => {
'use strict';

/* ---------- Справочники (как в рабочей форме) ---------- */
const P = (pts) => 'M' + pts.map((p) => p.join(' ')).join('L') + 'Z';
const mir = (pts) => pts.map(([x, y]) => [300 - x, y]).reverse();
const ZONES = [
  { id: 'front_bumper', label: 'Бампер передний', d: 'M84 24Q150 8 216 24L220 54L175 54L175 72L125 72L125 54L80 54Z', cx: 150, cy: 38 },
  { id: 'hood', label: 'Капот', d: P([[80,72],[220,72],[216,168],[84,168]]), cx: 150, cy: 120 },
  { id: 'windshield', label: 'Лобовое стекло', d: P([[84,170],[216,170],[204,218],[96,218]]), cx: 150, cy: 194 },
  { id: 'roof', label: 'Крыша', d: P([[96,220],[204,220],[204,338],[96,338]]), cx: 150, cy: 279 },
  { id: 'rear_window', label: 'Заднее стекло', d: P([[96,340],[204,340],[216,382],[84,382]]), cx: 150, cy: 360 },
  { id: 'trunk', label: 'Крышка багажника', d: P([[84,384],[216,384],[220,468],[80,468]]), cx: 150, cy: 426 },
  { id: 'rear_bumper', label: 'Бампер задний', d: 'M80 486L125 486L125 468L175 468L175 486L220 486L216 514Q150 530 84 514Z', cx: 150, cy: 500 }
];
const PAIRS = [
  ['fender_f', 'Крыло переднее левое', 'Крыло переднее правое', [[44,62],[78,62],[78,168],[44,168]]],
  ['door_f', 'Дверь передняя левая', 'Дверь передняя правая', [[44,170],[78,170],[78,262],[44,262]]],
  ['door_r', 'Дверь задняя левая', 'Дверь задняя правая', [[44,264],[78,264],[78,356],[44,356]]],
  ['fender_r', 'Крыло заднее левое', 'Крыло заднее правое', [[44,358],[78,358],[78,470],[44,470]]],
  ['headlight', 'Фара левая', 'Фара правая', [[80,54],[125,54],[125,72],[80,72]]],
  ['taillight', 'Фонарь левый', 'Фонарь правый', [[80,468],[125,468],[125,486],[80,486]]],
  ['wheel_f', 'Колесо переднее левое', 'Колесо переднее правое', [[22,84],[44,84],[44,142],[22,142]]],
  ['wheel_r', 'Колесо заднее левое', 'Колесо заднее правое', [[22,390],[44,390],[44,448],[22,448]]],
  ['mirror', 'Зеркало левое', 'Зеркало правое', [[26,174],[46,172],[46,196],[28,198]]]
];
for (const [id, l, r, pts] of PAIRS) {
  const cx = pts.reduce((a, p) => a + p[0], 0) / 4, cy = pts.reduce((a, p) => a + p[1], 0) / 4;
  ZONES.push({ id: id + '_l', label: l, d: P(pts), cx, cy });
  ZONES.push({ id: id + '_r', label: r, d: P(mir(pts)), cx: 300 - cx, cy });
}
const ZMAP = Object.fromEntries(ZONES.map((z) => [z.id, z]));
const TYPES = ['Царапина', 'Вмятина', 'Скол', 'Трещина', 'Ржавчина', 'Следы ремонта / перекраска', 'Разбито', 'Отсутствует'];
const SEV = ['Лёгкое', 'Среднее', 'Сильное'];
const SEVLIT = ['#F0C24B', '#EE8F3A', '#D9453B'];
const KEYS = ['1', '2', '3+'];
const SEASONS = [['S', 'Лето'], ['W', 'Зима'], ['GJ', 'Всесезон']];
const WEARS = ['Протектор в норме', 'Износ, скоро замена', 'Нужна замена'];
const CHECKS = [
  ['Состояние', [['interior_clean', 'Салон чистый'], ['interior_ok', 'Обивка и пластик без повреждений'], ['dash_ok', 'На приборной панели ничего не горит'], ['glass_ok', 'Боковые стёкла целые']]],
  ['Комплект', [['spare', 'Запасное колесо или ремкомплект'], ['triangle', 'Знак, жилет, аптечка'], ['cable', 'Зарядный кабель (электро- и гибрид)']]],
  ['Документы', [['brief', 'Brief (Zulassungsbescheinigung II)'], ['coc', 'COC'], ['hu', 'HU/AU']]]
];
const CHECKLABEL = Object.fromEntries(CHECKS.flatMap(([, a]) => a));
const TDCHECKS = [['td_engine', 'Двигатель работает ровно'], ['td_gear', 'КПП переключается без проблем'], ['td_brakes', 'Тормоза в порядке'], ['td_steer', 'Руль и подвеска без стуков и увода'], ['td_noise', 'Посторонних шумов нет']];
const TDLABEL = Object.fromEntries(TDCHECKS);
const STEPS = ['Автомобиль', 'Осмотр кузова', 'Состояние и комплект', 'Тест-драйв', 'Заметки'];
const SIZES = [150, 175, 200];
const K_SIZE = 'priemka2-size', K_DRAFT = 'priemka2-draft-v1', K_PASS = 'priemka-pass', K_LANG = 'priemka2-lang';

/* ---------- Состояние ---------- */
const S = {
  step: 0, size: 175, emp: '', vin: '', plate: '', card: null,
  mileage: '', paint: '', paintNote: '', keys: '', season: '', wear: '', checks: {}, td: '', tdNote: '', note: '',
  damages: [], said: [], tdChecks: {}, lang: 'ru-RU', sent: false
};
let vinPhoto = null, platePhoto = null;   // {blob, url}
let cards = null, cardsLoading = null, cardsErr = null;
let panel = '', pickerQ = '', zone = '', kind = '', level = '', dnote = '', err = '';
let dphotos = [];                          // фото в окне повреждения: [{blob,url}]
let dictText = '', dictParsed = null, dictErr = '';
let rec = null, readCtl = null, uid = 1;

/* ---------- Мелкие помощники ---------- */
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
const fmtDate = (d = new Date()) => d.toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
const norm = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9#?]/g, '');
const status = (t, ms = 3200) => {
  const el = $('#status');
  if (!t) { el.hidden = true; el.textContent = ''; return; }
  el.textContent = t; el.hidden = false;
  clearTimeout(status.t); status.t = setTimeout(() => { el.hidden = true; }, ms);
};
const chips = (box, items, getV, getL, cur, on, cls) => {
  box.replaceChildren(...items.map((it, i) => {
    const v = getV(it, i);
    const b = h('button', { type: 'button', class: 'chip' + (cls ? ' ' + cls(i) : ''), 'aria-pressed': String(cur() === v) }, getL(it, i));
    b.addEventListener('click', () => on(cur() === v ? '' : v));
    return b;
  }));
};
const field = (label, input) => h('label', { class: 'pi-field' }, h('span', {}, label), input);

/* ---------- Сохранение черновика ---------- */
let saveT = 0;
const save = () => {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    store.set(K_DRAFT, {
      ...S, sent: false,
      damages: S.damages.map((d) => ({ zone: d.zone, type: d.type, sev: d.sev, note: d.note, photos: 0 })),
      card: S.card ? { id: S.card.id, name: S.card.name, list: S.card.list, url: S.card.url } : null
    });
  }, 250);
};
const restore = () => {
  const d = store.get(K_DRAFT);
  if (!d) return false;
  const any = (d.damages && d.damages.length) || d.vin || d.plate || d.card || d.mileage || d.note || Object.keys(d.checks || {}).length;
  if (!any) return false;
  Object.assign(S, d, { sent: false, step: 0 });
  S.damages = (d.damages || []).map((x) => ({ ...x, photos: [], id: uid++ }));
  S.said = d.said || [];
  return true;
};

/* ---------- Прокси (как в рабочей форме) ---------- */
const api = () => String(window.APP_API || '').replace(/\/$/, '');
const getPass = () => { try { return localStorage.getItem(K_PASS) || ''; } catch { return ''; } };
const setPass = (v) => { try { v ? localStorage.setItem(K_PASS, v) : localStorage.removeItem(K_PASS); } catch {} };
const askPass = () => { const p = window.prompt('Пароль приложения'); if (p) setPass(p.trim()); return !!p; };
const mkErr = (code, message) => ({ code, message });
async function call(path, init, retry) {
  if (!api() || /ВАШ/.test(api())) throw mkErr('tool_error', 'не задан адрес прокси в файле config.js');
  if (!getPass() && !askPass()) throw mkErr('bad_password', 'нет пароля');
  let r;
  try { r = await fetch(api() + path, { ...(init || {}), headers: { ...((init && init.headers) || {}), 'x-pass': getPass() } }); }
  catch { throw mkErr('server_unavailable', 'нет связи с прокси'); }
  if (r.status === 401) { setPass(''); if (!retry && askPass()) return call(path, init, true); throw mkErr('bad_password', 'неверный пароль'); }
  let data = null; try { data = await r.json(); } catch {}
  if (!r.ok) throw mkErr(r.status === 422 ? 'invalid_json' : 'tool_error', (data && data.error) || ('ошибка ' + r.status));
  return data;
}
const b64 = (blob) => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1]); f.onerror = no; f.readAsDataURL(blob); });
const msgOf = (e) => {
  switch (e && e.code) {
    case 'bad_password': return 'Неверный пароль приложения.';
    case 'tool_error': return 'Ошибка: ' + (e.message || 'неизвестная');
    case 'server_unavailable': case 'upstream_error': return 'Сервер не ответил. Попробуйте через минуту.';
    case 'invalid_json': case 'empty_completion': case 'refused': return 'Не удалось прочитать ответ.';
    case 'rate_limited': return 'Слишком много запросов. Подождите минуту.';
    case 'image_rejected': return 'Фото не подошло по формату или размеру.';
    default: return 'Не получилось (' + ((e && (e.message || e.code)) || 'ошибка') + ')';
  }
};
const shrink = async (file, max = 1600, q = 0.85) => {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const r = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * r)); c.height = Math.max(1, Math.round(img.naturalHeight * r));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', q));
    return { blob, url: c.toDataURL('image/jpeg', q) };
  } finally { URL.revokeObjectURL(url); }
};

/* ---------- Шапка и панель ---------- */
const renderHeader = () => {
  $('#stamp').textContent = new Date().toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
  $('#sizeSum').textContent = 'Размер текста: ' + S.size + '%';
  chips($('#sizeChips'), SIZES, (v) => v, (v) => v + '%', () => S.size, (v) => { if (v) { S.size = v; store.set(K_SIZE, v); applySize(); renderHeader(); } });
  $('#header').className = S.step > 0 ? 'pi-top pi-top-compact' : 'pi-top';
};
const applySize = () => { $('#app').style.fontSize = (S.size / 100) + 'rem'; };
const renderBar = () => {
  $('#sumCar').textContent = S.card ? S.card.name : 'Авто не выбрано';
  $('#sumDmg').textContent = 'Повреждений: ' + S.damages.length + (paintSet() ? '' : ' · покраска не указана');
  $('#btnNext').hidden = S.step >= STEPS.length - 1;
  $('#btnPrev').hidden = S.step === 0;
  $('#progress').textContent = 'Шаг ' + (S.step + 1) + ' из ' + STEPS.length;
  $('#title').textContent = STEPS[S.step];
};
const scrollTop = () => {
  const jump = () => {
    try { if (app) app.scrollTop = 0; } catch {}
    try { $('#top').scrollIntoView({ block: 'start' }); } catch {}
    try { window.scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; } catch {}
  };
  jump(); requestAnimationFrame(jump); [60, 200, 450].forEach((ms) => setTimeout(jump, ms));
};
const go = (i) => {
  S.step = Math.max(0, Math.min(STEPS.length - 1, i));
  panel = ''; err = '';
  renderHeader(); renderBar(); renderStep(); renderPanel(); scrollTop(); save();
};

/* ---------- Схема и список повреждений ---------- */
const diagramSvg = () => {
  const worst = {};
  S.damages.forEach((d) => { worst[d.zone] = Math.max(worst[d.zone] ?? -1, d.sev); });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'pi-car');
  svg.setAttribute('viewBox', '0 -16 300 566');
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', 'Схема автомобиля сверху');
  const text = (x, y, t) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'text'); e.setAttribute('x', x); e.setAttribute('y', y); e.textContent = t; return e; };
  svg.append(text(150, 0, 'ПЕРЕД'));
  for (const z of ZONES) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', z.d);
    p.setAttribute('class', worst[z.id] === undefined ? 'pi-hit' : 'pi-hit pi-s' + worst[z.id]);
    p.setAttribute('tabindex', '0');
    p.setAttribute('role', 'button');
    p.setAttribute('aria-label', z.label);
    p.addEventListener('click', () => openZone(z.id));
    p.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openZone(z.id); } });
    svg.append(p);
  }
  svg.append(text(150, 546, 'ЗАД'));
  return svg;
};
const damageList = () => {
  if (!S.damages.length) return h('p', { class: 'pi-hint' }, 'Повреждений пока нет.');
  return h('ol', { class: 'pi-damage' }, ...S.damages.map((d, i) => h('li', {},
    h('span', { class: 'pi-no' }, String(i + 1)),
    h('div', {},
      h('div', { class: 'pi-tt' }, ZMAP[d.zone] ? ZMAP[d.zone].label : d.zone),
      h('div', { class: 'pi-sub' }, d.type + ', ' + SEV[d.sev].toLowerCase() + (d.photos && d.photos.length ? ' · фото: ' + d.photos.length : '')),
      d.note ? h('div', { class: 'pi-sub' }, d.note) : null),
    h('button', { type: 'button', class: 'pi-rm', 'aria-label': 'Удалить повреждение ' + (i + 1), onclick: () => removeDamage(i) }, '×'))));
};
const ynRow = (label, get, set) => {
  const v = get();
  const mk = (val, txt) => h('button', { type: 'button', 'aria-pressed': String(v === val), onclick: () => { set(v === val ? '' : val); renderStep(); save(); } }, txt);
  return h('div', { class: 'pi-crow' }, h('span', {}, label), h('div', { class: 'pi-yn' }, mk('y', 'Да'), mk('n', 'Нет')));
};
const photoTile = (name, get, set) => {
  const cur = get();
  const inp = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
  inp.addEventListener('change', async () => {
    const f = inp.files && inp.files[0];
    inp.value = '';
    if (!f) return;
    try { set(await shrink(f, 1600, 0.85)); renderStep(); }
    catch { status('Не удалось открыть фото'); }
  });
  const btn = h('button', { type: 'button', class: cur ? 'pi-tile pi-has' : 'pi-tile', 'aria-pressed': String(!!cur) },
    h('span', { class: 'pi-cap' }, name),
    cur ? h('img', { class: 'pi-thimg', src: cur.url, alt: '' }) : h('span', { class: 'pi-thumbnote', 'aria-hidden': 'true' }, 'Снять фото'),
    cur ? h('span', { class: 'pi-thumbnote', 'aria-hidden': 'true' }, 'Нажмите, чтобы переснять') : null);
  btn.addEventListener('click', () => inp.click());
  return h('div', {}, btn, inp);
};
const langField = () => {
  const sel = h('select', { 'aria-label': 'Язык диктовки' }, h('option', { value: 'ru-RU' }, 'Русский'), h('option', { value: 'de-DE' }, 'Deutsch'));
  sel.value = S.lang;
  sel.addEventListener('change', () => { S.lang = sel.value; store.set(K_LANG, sel.value); });
  return h('label', { class: 'pi-field' }, h('span', {}, 'Язык'), sel);
};

const renderStep = () => {
  const box = $('#body');
  const nodes = [];
  if (S.step === 0) {
    const emp = h('input', { type: 'text', value: S.emp, placeholder: 'Имя сотрудника', autocomplete: 'off' });
    emp.addEventListener('input', () => { S.emp = emp.value; save(); });
    nodes.push(field('Кто осматривает *', emp));
    nodes.push(h('div', { class: 'pi-ocr' },
      h('p', { class: 'pi-hint' }, 'Сфотографируйте номер кузова (VIN) и номерной знак. Приложение прочитает их и найдёт карточку в Trello.'),
      h('div', { class: 'pi-tiles' }, photoTile('Номер кузова', () => vinPhoto, (v) => { vinPhoto = v; }), photoTile('Номерной знак', () => platePhoto, (v) => { platePhoto = v; })),
      h('button', { type: 'button', class: 'pi-primary', disabled: !(vinPhoto || platePhoto), onclick: readPhotos }, 'Распознать по фото')));
    const vin = h('input', { type: 'text', class: 'pi-mono', value: S.vin, placeholder: '17 символов', autocomplete: 'off', autocapitalize: 'characters' });
    vin.addEventListener('input', () => { S.vin = vin.value.toUpperCase().replace(/\s/g, ''); save(); });
    const plate = h('input', { type: 'text', class: 'pi-mono', value: S.plate, placeholder: 'Например 2ASP989', autocomplete: 'off', autocapitalize: 'characters' });
    plate.addEventListener('input', () => { S.plate = plate.value.toUpperCase().replace(/\s/g, ''); save(); });
    nodes.push(h('div', { class: 'pi-row2' }, field('VIN', vin), field('Номер', plate)));
    nodes.push(h('div', { class: 'pi-acts2' },
      h('button', { type: 'button', onclick: () => findCard(false) }, 'Найти карточку'),
      h('button', { type: 'button', 'aria-expanded': String(panel === 'picker'), onclick: () => { pickerQ = ''; panel = 'picker'; renderPanel(); } }, 'Выбрать из списка')));
    if (S.card) nodes.push(h('div', { class: 'pi-carbox' },
      h('div', { class: 'pi-nm' }, S.card.name),
      h('div', { class: 'pi-meta' }, 'Карточка Trello' + (S.card.list ? ', список «' + S.card.list + '»' : '')),
      h('button', { type: 'button', class: 'pi-linkbtn', onclick: () => { S.card = null; renderStep(); renderBar(); save(); } }, 'Выбрать другую')));
  }
  if (S.step === 1) {
    nodes.push(h('button', { type: 'button', class: 'pi-primary', onclick: () => { dictText = ''; dictParsed = null; dictErr = ''; panel = 'dict'; renderPanel(); } }, 'Надиктовать повреждения голосом'));
    nodes.push(h('p', { class: 'pi-hint' }, 'Или нажмите на деталь, где есть повреждение. Одна деталь может иметь несколько повреждений.'));
    nodes.push(h('div', { class: 'pi-diagram' }, diagramSvg(),
      h('div', { class: 'pi-legend' }, h('span', {}, h('i', { class: 'pi-i0' }), 'лёгкое'), h('span', {}, h('i', { class: 'pi-i1' }), 'среднее'), h('span', {}, h('i', { class: 'pi-i2' }), 'сильное'))));
    nodes.push(h('details', { class: 'pi-list' }, h('summary', {}, 'Детали крупным списком'),
      h('div', { class: 'pi-stack' }, ...ZONES.map((z) => h('button', { type: 'button', onclick: () => openZone(z.id) }, z.label)))));
    nodes.push(damageList());
    const needNote = S.paint === 'painted' || S.paint === 'doubt';
    const pn = h('input', { type: 'text', value: S.paintNote, placeholder: S.paint === 'doubt' ? 'например толщина больше на задней двери' : 'например капот, правое крыло', autocomplete: 'off' });
    pn.addEventListener('input', () => { S.paintNote = pn.value; save(); });
    nodes.push(h('div', { class: 'pi-panel2 pi-must', id: 'paintBox' },
      h('h3', {}, 'Покраска автомобиля *'),
      h('p', { class: 'pi-hint' }, 'Отметьте результат проверки. Без этой отметки приёмку закончить нельзя.'),
      h('div', { class: 'pi-chips', id: 'paintChips' }),
      needNote ? field(S.paint === 'doubt' ? 'Что смущает' : 'Какие детали красили', pn) : null));
  }
  if (S.step === 2) {
    const mil = h('input', { type: 'text', inputmode: 'numeric', value: S.mileage, placeholder: 'например 164260', autocomplete: 'off' });
    mil.addEventListener('input', () => { S.mileage = mil.value.replace(/[^\d]/g, ''); save(); });
    nodes.push(field('Пробег, км', mil));
    nodes.push(h('div', { class: 'pi-group' }, h('div', { class: 'pi-label' }, 'Ключи'), h('div', { class: 'pi-chips', id: 'keysChips' })));
    nodes.push(h('div', { class: 'pi-group' }, h('div', { class: 'pi-label' }, 'Шины'), h('div', { class: 'pi-chips', id: 'seasonChips' }), h('div', { class: 'pi-chips', id: 'wearChips', style: 'margin-top:6px' })));
    for (const [title, items] of CHECKS) {
      nodes.push(h('div', { class: 'pi-panel2' }, h('h3', {}, title),
        ...items.map(([id, label]) => ynRow(label, () => S.checks[id] || '', (v) => { if (v) S.checks[id] = v; else delete S.checks[id]; }))));
    }
  }
  if (S.step === 3) {
    nodes.push(h('div', { class: 'pi-group' }, h('div', { class: 'pi-chips', id: 'tdChips' })));
    nodes.push(h('div', { class: 'pi-panel2' }, ...TDCHECKS.map(([id, label]) => ynRow(label,
      () => (S.tdChecks && S.tdChecks[id]) || '',
      (v) => { S.tdChecks = S.tdChecks || {}; if (v) S.tdChecks[id] = v; else delete S.tdChecks[id]; }))));
    const res = h('textarea', { rows: 3, placeholder: 'Как едет, шумы, вибрации, ошибки на панели…' });
    res.value = S.tdNote;
    res.addEventListener('input', () => { S.tdNote = res.value; save(); });
    nodes.push(field('Результат тест-драйва', res));
    nodes.push(h('div', { class: 'pi-acts2' }, h('button', { type: 'button', onclick: () => dictateInto(res, (v) => { S.tdNote = v; save(); }) }, 'Говорить'), langField()));
  }
  if (S.step === 4) {
    const nt = h('textarea', { rows: 4, placeholder: 'Всё, что не вошло в списки выше' });
    nt.value = S.note;
    nt.addEventListener('input', () => { S.note = nt.value; save(); });
    nodes.push(field('Свободный текст, если нужно', nt));
    nodes.push(h('button', { type: 'button', onclick: () => dictateInto(nt, (v) => { S.note = v; save(); }) }, 'Говорить'));
    nodes.push(h('div', { class: 'pi-acts2' }, langField()));
    const noCar = !S.card;
    if (noCar) nodes.push(h('p', { class: 'pi-err' }, 'Сначала выберите автомобиль на первом шаге: без него PDF и запись в Trello не нужны.'));
    else if (S.sent) nodes.push(h('p', { class: 'pi-hint' }, 'В Trello уже записано.'));
    nodes.push(h('div', { class: 'pi-acts2' },
      h('button', { type: 'button', disabled: noCar, onclick: () => { panel = 'pdf'; renderPanel(); } }, 'PDF'),
      h('button', { type: 'button', class: 'pi-primary', disabled: noCar || S.sent, onclick: openSend }, 'В Trello')));
  }
  box.replaceChildren(...nodes.filter(Boolean));
  if (S.step === 1) chips($('#paintChips'), [['ok', 'Измерено, отклонений нет'], ['painted', 'Крашена'], ['doubt', 'Есть сомнения']], (x) => x[0], (x) => x[1], () => S.paint, (v) => { S.paint = v; save(); if (v) status(''); renderStep(); renderBar(); });
  if (S.step === 2) {
    chips($('#keysChips'), KEYS, (k) => k, (k) => k, () => S.keys, (v) => { S.keys = v; save(); renderStep(); });
    chips($('#seasonChips'), SEASONS, (s) => s[0], (s) => s[1], () => S.season, (v) => { S.season = v; save(); renderStep(); });
    chips($('#wearChips'), WEARS, (w) => w, (w) => w, () => S.wear, (v) => { S.wear = v; save(); renderStep(); });
  }
  if (S.step === 3) chips($('#tdChips'), [['y', 'Проведён'], ['n', 'Не проводился']], (x) => x[0], (x) => x[1], () => S.td, (v) => { S.td = v; save(); renderStep(); });
};

/* ---------- Окна (панели) ---------- */
const closePanel = () => { panel = ''; err = ''; renderPanel(); };
const renderPanel = () => {
  const box = $('#panel');
  if (!panel) { box.replaceChildren(); return; }
  const nodes = [];
  if (panel === 'picker') {
    const q = h('input', { type: 'text', value: pickerQ, placeholder: 'Поиск по названию', autocomplete: 'off', 'aria-label': 'Поиск карточки' });
    const list = h('div', { class: 'pi-cands' });
    const draw = () => {
      const t = q.value.trim().toUpperCase();
      pickerQ = q.value;
      const src = cards || [];
      const f = src.filter((c) => !t || (c.name + ' ' + (c.desc || '').slice(0, 80)).toUpperCase().includes(t)).slice(0, 30);
      list.replaceChildren(...(f.length ? f.map((c) => h('button', { type: 'button', class: 'pi-cand', onclick: () => { choose(c); closePanel(); } }, h('b', {}, c.name), h('span', {}, c.list || ''))) : [h('p', { class: 'pi-hint' }, cardsErr ? msgOf(cardsErr) : 'Ничего не найдено')]));
    };
    q.addEventListener('input', draw);
    if (!cards && !cardsErr) { list.append(h('p', { class: 'pi-hint' }, 'Загружаю список из Trello…')); withCards().then(() => { draw(); renderBar(); }); }
    draw();
    nodes.push(h('div', { class: 'pi-panel' }, h('h3', {}, 'Выбрать из списка'), field('Поиск по названию', q), list,
      h('button', { type: 'button', onclick: closePanel }, 'Отмена')));
  }
  if (panel === 'damage') {
    const z = ZMAP[zone];
    const old = S.damages.filter((d) => d.zone === zone);
    const typeBox = h('div', { class: 'pi-chips' }), sevBox = h('div', { class: 'pi-chips' });
    const note = h('input', { type: 'text', value: dnote, placeholder: 'Комментарий, необязательно' });
    note.addEventListener('input', () => { dnote = note.value; });
    const thumbs = h('div', { class: 'pi-thumbs' });
    const cam = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
    cam.addEventListener('change', async () => {
      const f = cam.files && cam.files[0]; cam.value = '';
      if (!f) return;
      try { dphotos.push(await shrink(f, 1600, 0.85)); drawThumbs(); } catch { status('Не удалось открыть фото'); }
    });
    const drawThumbs = () => thumbs.replaceChildren(
      ...dphotos.map((p, i) => h('span', { class: 'pi-th' }, h('img', { src: p.url, alt: '', style: 'width:100%;height:100%;object-fit:cover;border-radius:.4em' }),
        h('button', { type: 'button', class: 'pi-rm', 'aria-label': 'Убрать фото', onclick: () => { dphotos.splice(i, 1); drawThumbs(); } }, '×'))),
      h('button', { type: 'button', class: 'pi-small', onclick: () => cam.click() }, dphotos.length ? 'Снять ещё' : 'Снять фото'), cam);
    chips(typeBox, TYPES, (t) => t, (t) => t, () => kind, (v) => { kind = v; err = ''; draw(); });
    chips(sevBox, SEV, (s, i) => i, (s) => s, () => level, (v) => { level = v === '' ? '' : v; err = ''; draw(); }, (i) => 's' + i);
    function draw() {
      chips(typeBox, TYPES, (t) => t, (t) => t, () => kind, (v) => { kind = v; err = ''; draw(); });
      chips(sevBox, SEV, (s, i) => i, (s) => s, () => level, (v) => { level = v === '' ? '' : v; err = ''; draw(); });
      const eb = $('#dmgErr'); if (eb) { eb.textContent = err; eb.hidden = !err; }
    }
    drawThumbs();
    nodes.push(h('div', { class: 'pi-panel' },
      h('h3', {}, z.label),
      old.length ? h('div', { class: 'pi-dlist' }, ...old.map((d) => h('div', { class: 'pi-dmg' },
        h('div', {}, h('div', { class: 'pi-tt' }, d.type), h('div', { class: 'pi-sub' }, SEV[d.sev].toLowerCase() + (d.note ? ', ' + d.note : ''))),
        h('button', { type: 'button', class: 'pi-rm', 'aria-label': 'Удалить', onclick: () => { removeDamage(S.damages.indexOf(d)); openZone(zone); } }, '×')))) : null,
      h('div', { class: 'pi-group' }, h('div', { class: 'pi-label' }, 'Что повреждено'), typeBox),
      h('div', { class: 'pi-group' }, h('div', { class: 'pi-label' }, 'Насколько сильно'), sevBox),
      h('div', { class: 'pi-group' }, h('div', { class: 'pi-label' }, 'Фото (можно несколько)'), thumbs),
      field('Комментарий', note),
      h('p', { class: 'pi-err', id: 'dmgErr', role: 'alert', hidden: !err }, err),
      h('div', { class: 'pi-acts2' },
        h('button', { type: 'button', onclick: closePanel }, 'Отмена'),
        h('button', { type: 'button', class: 'pi-primary', onclick: saveDamage }, 'Добавить'))));
  }
  if (panel === 'dict') {
    const ta = h('textarea', { rows: 3, placeholder: 'Нажмите «Говорить» или диктуйте микрофоном на клавиатуре телефона. Пример: «на правом переднем крыле лёгкая царапина 5 сантиметров».' });
    ta.value = dictText;
    ta.addEventListener('input', () => { dictText = ta.value; });
    const out = h('div', { style: 'display:grid;gap:10px;margin-top:10px' });
    const drawOut = () => {
      if (!dictParsed) { out.replaceChildren(); return; }
      const P2 = dictParsed;
      const nodes2 = [h('div', { class: 'pi-label' }, 'Продиктовано'), h('div', { class: 'pi-sub' }, P2.text)];
      nodes2.push(h('div', { class: 'pi-label' }, P2.items.length ? 'Разобрано: повреждения' : 'Повреждения не найдены'));
      P2.items.forEach((it, i) => nodes2.push(h('div', { class: 'pi-panel2' },
        h('div', { class: 'pi-pv' },
          sel(ZONES.map((z) => [z.id, z.label]), it.zone, (v) => { it.zone = v; }),
          h('div', { class: 'pi-sel2' },
            sel([['', 'Что повреждено?'], ...TYPES.map((t) => [t, t])], it.type, (v) => { it.type = v; }),
            sel([['-1', 'Насколько сильно?'], ...SEV.map((t, j) => [j, t])], it.sev, (v) => { it.sev = Number(v); })),
          (() => { const n = h('input', { type: 'text', value: it.note || '', placeholder: 'Подробности' }); n.addEventListener('input', () => { it.note = n.value; }); return n; })(),
          h('button', { type: 'button', class: 'pi-linkbtn', onclick: () => { P2.items.splice(i, 1); drawOut(); } }, 'Убрать это повреждение')))));
      if (P2.td) {
        nodes2.push(h('div', { class: 'pi-label' }, 'Разобрано: тест-драйв'));
        nodes2.push(h('div', { class: 'pi-panel2' },
          sel([['', 'Проведён или нет?'], ['y', 'Проведён'], ['n', 'Не проводился']], P2.td.done, (v) => { P2.td.done = v; }),
          ...Object.entries(P2.td.checks || {}).filter(([id]) => TDLABEL[id]).map(([id, v]) => h('div', {}, (v ? '✓ ' : '✗ ') + TDLABEL[id])),
          (() => { const n = h('textarea', { rows: 2, placeholder: 'Результат' }); n.value = P2.td.result || ''; n.addEventListener('input', () => { P2.td.result = n.value; }); return n; })()));
      }
      if (P2.note) {
        nodes2.push(h('div', { class: 'pi-label' }, 'Разобрано: заметка'));
        nodes2.push((() => { const n = h('textarea', { rows: 2 }); n.value = P2.note; n.addEventListener('input', () => { P2.note = n.value; }); return n; })());
      }
      out.replaceChildren(...nodes2);
    };
    drawOut();
    const mic = micBtn(ta);
    nodes.push(h('div', { class: 'pi-panel' }, h('h3', {}, 'Диктовка'),
      langField(), field('Текст', ta),
      mic ? h('div', { class: 'pi-acts2' }, mic) : h('p', { class: 'pi-hint' }, 'В этом браузере нет кнопки «Говорить». Используйте микрофон на клавиатуре телефона.'),
      out,
      h('p', { class: 'pi-err', role: 'alert', hidden: !dictErr, style: 'white-space:pre-line' }, dictErr),
      dictErr === MIC_HELP ? copyLinkBtn() : null,
      h('div', { class: 'pi-acts2' },
        h('button', { type: 'button', onclick: closePanel }, 'Отмена'),
        h('button', { type: 'button', class: 'pi-primary', onclick: (e) => parseDict(e.currentTarget) }, dictParsed ? 'Разобрать ещё раз' : 'Разобрать')),
      dictParsed ? h('button', { type: 'button', class: 'pi-primary', onclick: applyParsed }, 'Добавить в отчёт') : null));
  }
  if (panel === 'pdf') {
    nodes.push(h('div', { class: 'pi-panel' }, h('h3', {}, 'Отчёт'),
      h('div', { class: 'pi-carbox' }, h('div', { class: 'pi-nm' }, S.card ? S.card.name : 'Авто не выбрано'), h('div', { class: 'pi-meta' }, 'Повреждений: ' + S.damages.length + (S.emp ? ' · ' + S.emp : ''))),
      h('p', { class: 'pi-hint' }, 'PDF собирается на телефоне: карточка, схема повреждений, все пункты и фото.'),
      h('div', { class: 'pi-acts2' },
        h('button', { type: 'button', onclick: closePanel }, 'Закрыть'),
        h('button', { type: 'button', class: 'pi-primary', onclick: (e) => savePdf(e.currentTarget) }, 'Скачать PDF'))));
  }
  if (panel === 'new') {
    nodes.push(h('div', { class: 'pi-panel' }, h('h3', {}, 'Начать новую приёмку?'),
      h('p', { class: 'pi-hint' }, 'Всё введённое сейчас будет стёрто.'),
      h('div', { class: 'pi-acts2' },
        h('button', { type: 'button', onclick: closePanel }, 'Отмена'),
        h('button', { type: 'button', class: 'pi-primary', onclick: () => { clearAll(); closePanel(); } }, 'Стереть и начать'))));
  }
  if (panel === 'send') {
    const goBtn = h('button', { type: 'button', class: 'pi-primary' }, 'Отправить');
    goBtn.addEventListener('click', () => sendToTrello(goBtn));
    nodes.push(h('div', { class: 'pi-panel' }, h('h3', {}, 'Отправить в Trello?'),
      h('div', { class: 'pi-carbox' }, h('div', { class: 'pi-nm' }, S.card.name), h('div', { class: 'pi-meta' }, 'Повреждений: ' + S.damages.length + (S.emp ? ' · ' + S.emp : ''))),
      h('p', { class: 'pi-hint' }, 'PDF прикрепится к карточке файлом, и добавится комментарий с текстом отчёта.' + (S.damages.some((d) => d.photos && d.photos.length) ? ' Фото в Trello не передаются: они остаются в PDF.' : '')),
      h('p', { class: 'pi-err', id: 'sendErr', role: 'alert', hidden: true }),
      h('div', { class: 'pi-acts2' },
        h('button', { type: 'button', onclick: closePanel }, 'Отмена'),
        h('button', { type: 'button', onclick: () => copyText(buildComment()) }, 'Скопировать текст'),
        goBtn)));
  }
  if (panel === 'sent') {
    nodes.push(h('div', { class: 'pi-panel' }, h('h3', {}, 'Отправлено'),
      h('p', { class: 'pi-ok' }, 'Отчёт добавлен в карточку «' + (S.card ? S.card.name : '') + '».'),
      h('p', { class: 'pi-hint' }, 'PDF приложен к карточке файлом. Фото остались в PDF.'),
      S.card && S.card.url ? h('a', { class: 'pi-linkbtn', href: S.card.url, target: '_blank', rel: 'noopener' }, 'Открыть карточку') : null,
      h('div', { class: 'pi-acts2' },
        h('button', { type: 'button', onclick: closePanel }, 'Закрыть'),
        h('button', { type: 'button', onclick: () => { clearAll(); closePanel(); } }, 'Новая приёмка'))));
  }
  box.replaceChildren(...nodes.filter(Boolean));
  const first = box.querySelector('input, textarea, select');
  if (panel === 'picker' && first) first.focus();
};
const sel = (opts, cur, on) => {
  const e = h('select', {}, ...opts.map(([v, t]) => h('option', { value: String(v) }, t)));
  e.value = String(cur);
  e.addEventListener('change', () => on(e.value));
  return e;
};

/* ---------- Карточки Trello ---------- */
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
    if (got === null) throw mkErr('tool_error', 'неожиданный формат ответа (' + Object.keys(p || {}).join(', ') + ')');
    cards = got; cardsErr = null; return true;
  })().catch((e) => { cardsErr = e; throw e; }).finally(() => { cardsLoading = null; });
  return cardsLoading;
};
const withCards = async () => { try { await loadCards(); return { live: true }; } catch (e) { return { live: false, err: e }; } };
const match = () => {
  const v = norm(S.vin).replace(/#/g, ''), p = norm(S.plate).replace(/#/g, '');
  const l6 = v.slice(-6), l3 = v.slice(-3);
  return (cards || []).map((c) => {
    const hay = norm(c.name + ' ' + c.desc);
    let sc = 0;
    if (v.length === 17 && !v.includes('?') && hay.includes(v)) sc += 100;
    else if (l6.length === 6 && !l6.includes('?') && hay.includes(l6)) sc += 60;
    else if (l3.length === 3 && !l3.includes('?') && hay.includes('#' + l3)) sc += 25;
    if (p.length >= 4 && !p.includes('?') && hay.includes(p)) sc += 80;
    return { c, sc };
  }).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc);
};
const choose = (c) => { S.card = c; renderStep(); renderBar(); save(); status('Карточка выбрана: ' + c.name); };
const carArea = () => $('#body');
const showCands = (list, title) => {
  const box = carArea();
  const el = h('div', { class: 'pi-cands' }, h('span', { class: 'pi-label' }, title),
    ...list.slice(0, 6).map(({ c }) => h('button', { type: 'button', class: 'pi-cand', onclick: () => { choose(c); renderStep(); } }, h('b', {}, c.name), h('span', {}, c.list || ''))));
  box.append(el);
};
const findCard = async (quiet) => {
  if (!S.vin && !S.plate) { if (!quiet) status('Введите VIN или номер'); return; }
  status('Ищу карточку в Trello…', 8000);
  const r = await withCards();
  if (!r.live) { status(msgOf(r.err) + '. Список карточек недоступен, выберите вручную.', 6000); return; }
  const m = match();
  if (m.length && m[0].sc >= 60 && (!m[1] || m[1].sc < m[0].sc)) {
    choose(m[0].c);
    renderStep();
    return;
  }
  status('');
  if (m.length) { showCands(m, 'Несколько подходящих, выберите'); return; }
  status('Подходящей карточки нет. Проверьте номера или выберите из списка.', 6000);
};

/* ---------- Повреждения ---------- */
const openZone = (zid) => {
  zone = zid; kind = ''; level = ''; dnote = ''; dphotos = []; err = ''; panel = 'damage'; renderPanel();
};
const saveDamage = () => {
  if (!kind) { err = 'Выберите, что повреждено.'; renderPanel(); return; }
  if (level === '') { err = 'Выберите, насколько сильно.'; renderPanel(); return; }
  S.damages.push({ id: uid++, zone, type: kind, sev: Number(level), note: dnote.trim(), photos: dphotos.slice() });
  const name = ZMAP[zone].label;
  closePanel();
  renderStep(); renderBar(); save();
  status('Добавлено: ' + name);
};
const removeDamage = (i) => {
  S.damages.splice(i, 1);
  renderStep(); renderBar(); save();
};

/* ---------- Распознавание по фото ---------- */
const readPhotos = async () => {
  const imgs = [], desc = [];
  if (vinPhoto) { imgs.push(vinPhoto.blob); desc.push('Изображение ' + imgs.length + ': табличка или выбитый номер кузова (VIN).'); }
  if (platePhoto) { imgs.push(platePhoto.blob); desc.push('Изображение ' + imgs.length + ': номерной знак автомобиля.'); }
  if (!imgs.length) return;
  status('Читаю фото…', 20000);
  readCtl = new AbortController();
  const prompt = 'На фото данные автомобиля. ' + desc.join(' ') + ' Прочитай символы точно, по одному. VIN состоит из 17 символов: цифры и заглавные латинские буквы, кроме I, O и Q. Если символ нечитаем, поставь на его место «?». Номерной знак перепиши как напечатан, без пробелов и дефисов, без обозначения страны. Если нужного фото нет или текст не виден, верни для этого поля null. Ответь только JSON вида {"vin": строка или null, "plate": строка или null}.';
  try {
    const r = await call('/api/ocr', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt, images: await Promise.all(imgs.map(b64)) }), signal: readCtl.signal });
    const vin = r && typeof r.vin === 'string' ? r.vin.toUpperCase().replace(/[\s-]/g, '') : '';
    const plate = r && typeof r.plate === 'string' ? r.plate.toUpperCase().replace(/[\s-]/g, '') : '';
    if (vin) S.vin = vin.slice(0, 17);
    if (plate) S.plate = plate.slice(0, 12);
    renderStep(); save();
    if (!vin && !plate) status('На фото ничего не прочиталось. Снимите ближе или введите вручную.', 6000);
    else {
      if (vin && (vin.length !== 17 || vin.includes('?'))) status('VIN прочитан не полностью, проверьте символы', 5000);
      else status('');
      await findCard(true);
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    status(msgOf(e) + ' Введите номера вручную.', 6000);
  } finally { readCtl = null; }
};

/* ---------- Диктовка ---------- */
const MIC_HELP = [
  'Микрофон закрыт: страница открыта внутри WhatsApp или другого приложения.',
  'Откройте её в Safari: «Поделиться» сверху → «Открыть в Safari», потом «Говорить» → «Разрешить».',
  'Если и в Safari не пускает: Настройки → Safari → Микрофон → «Разрешить».',
  'Или без микрофона: нажмите микрофон на клавиатуре в поле «Текст».'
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
      rec = new SR(); rec.lang = S.lang; rec.continuous = true; rec.interimResults = false;
      rec.onresult = (e) => { let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript + ' '; ta.value = (base ? base + ' ' : '') + t.trim(); ta.dispatchEvent(new Event('input')); };
      rec.onend = () => { rec = null; b.textContent = 'Говорить'; };
      rec.onerror = (e) => {
        const blocked = e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture';
        if (blocked) { dictErr = MIC_HELP; renderPanel(); }
        else status('Не удалось распознать речь. Можно микрофоном на клавиатуре телефона.', 4500);
      };
      b.textContent = 'Стоп'; rec.start();
    } catch { rec = null; dictErr = MIC_HELP; renderPanel(); }
  });
  return b;
};
const dictateInto = (ta, set) => {
  const b = micBtn(ta);
  if (!b) { status('В этом браузере нет диктовки. Используйте микрофон на клавиатуре телефона.', 5000); return; }
  const onInput = () => set(ta.value);
  ta.addEventListener('input', onInput);
  b.click();
  setTimeout(() => ta.removeEventListener('input', onInput), 120000);
};
const SCHEMA = () => ({ zones: ZONES.map((z) => ({ id: z.id, label: z.label })), types: TYPES, sevs: SEV, tdChecks: TDCHECKS.map(([id, label]) => ({ id, label })) });
const parseDict = async (btn) => {
  const text = (dictText || '').trim();
  dictErr = '';
  if (!text) { dictErr = 'Сначала продиктуйте или напишите текст.'; renderPanel(); return; }
  btn.disabled = true; btn.textContent = 'Разбираю…';
  try {
    const r = await call('/api/parse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, schema: SCHEMA() }) });
    const items = (Array.isArray(r.damages) ? r.damages : []).filter((d) => d && ZMAP[d.zone]).map((d) => ({
      zone: d.zone, type: TYPES.includes(d.type) ? d.type : '', sev: Number.isInteger(d.sev) && d.sev >= 0 && d.sev < SEV.length ? d.sev : -1, note: d.note || ''
    }));
    const t = r.testdrive || {};
    const hasTd = t.done === true || t.done === false || (t.result && String(t.result).trim()) || Object.keys(t.checks || {}).length;
    const checks = {};
    for (const [id, v] of Object.entries(t.checks || {})) if (TDLABEL[id] && typeof v === 'boolean') checks[id] = v;
    dictParsed = { text, items, td: hasTd ? { done: t.done === true ? 'y' : t.done === false ? 'n' : '', checks, result: t.result || '' } : null, note: r.note ? String(r.note) : '' };
  } catch (e) {
    dictErr = msgOf(e) + '. Можно добавить повреждения нажатием на деталь.';
  }
  renderPanel();
};
const applyParsed = () => {
  const P2 = dictParsed;
  if (!P2) return;
  const bad = P2.items.find((it) => !it.type || it.sev < 0);
  if (bad) { dictErr = 'У каждого повреждения выберите, что повреждено и насколько сильно.'; renderPanel(); return; }
  P2.items.forEach((it) => S.damages.push({ id: uid++, zone: it.zone, type: it.type, sev: it.sev, note: (it.note || '').trim(), photos: [] }));
  if (P2.td) {
    if (P2.td.done) S.td = P2.td.done;
    S.tdChecks = S.tdChecks || {};
    for (const [id, v] of Object.entries(P2.td.checks)) S.tdChecks[id] = v ? 'y' : 'n';
    if ((P2.td.result || '').trim()) S.tdNote = (S.tdNote ? S.tdNote.trim() + '\n' : '') + P2.td.result.trim();
  }
  if (P2.note && P2.note.trim()) S.note = (S.note ? S.note.trim() + '\n' : '') + P2.note.trim();
  S.said.push(P2.text);
  dictParsed = null; dictText = '';
  closePanel();
  renderStep(); renderBar(); save();
  status('Добавлено из диктовки');
};

/* ---------- Отчёт ---------- */
const tireLine = () => {
  const s = SEASONS.find((x) => x[0] === S.season);
  return [s ? s[0] + ' (' + s[1].toLowerCase() + ')' : '', S.wear].filter(Boolean).join(', ');
};
const tdUsed = () => !!(S.td || (S.tdNote || '').trim() || Object.keys(S.tdChecks || {}).length);
const buildComment = () => {
  const L = [];
  L.push('**Приёмка автомобиля** · ' + fmtDate());
  if (S.emp) L.push('Осматривал: ' + S.emp);
  if (S.vin || S.plate) L.push('VIN: ' + (S.vin || '—') + ' · Номер: ' + (S.plate || '—'));
  if (S.mileage) L.push('Пробег: ' + S.mileage + ' км');
  if (S.paint) L.push('Покраска: ' + paintLine());
  if (S.keys) L.push('Ключи: ' + S.keys);
  if (S.season || S.wear) L.push('Reifen: ' + tireLine());
  L.push('');
  L.push(S.damages.length ? '**Повреждения (' + S.damages.length + '):**' : '**Повреждений не отмечено**');
  S.damages.forEach((d, i) => L.push((i + 1) + '. ' + (ZMAP[d.zone] ? ZMAP[d.zone].label : d.zone) + ': ' + d.type.toLowerCase() + ', ' + SEV[d.sev].toLowerCase() + (d.note ? '. ' + d.note : '') + (d.photos && d.photos.length ? ' (фото: ' + d.photos.length + ', в PDF)' : '')));
  const yes = [], no = [];
  for (const [id, label] of Object.entries(CHECKLABEL)) { if (S.checks[id] === 'y') yes.push(label); else if (S.checks[id] === 'n') no.push(label); }
  if (no.length) { L.push(''); L.push('**Нет / проблема:**'); no.forEach((x) => L.push('- ' + x)); }
  if (yes.length) { L.push(''); L.push('**В порядке:** ' + yes.join('; ')); }
  if (tdUsed()) {
    L.push(''); L.push('**Тест-драйв:** ' + (S.td === 'y' ? 'проведён' : S.td === 'n' ? 'не проводился' : 'данные ниже'));
    const tn = TDCHECKS.filter(([id]) => (S.tdChecks || {})[id] === 'n').map(([, l]) => l), ty = TDCHECKS.filter(([id]) => (S.tdChecks || {})[id] === 'y').map(([, l]) => l);
    if (tn.length) L.push('Проблемы: ' + tn.join('; '));
    if (ty.length) L.push('В порядке: ' + ty.join('; '));
    if ((S.tdNote || '').trim()) L.push('Результат: ' + S.tdNote.trim());
  }
  if ((S.note || '').trim()) { L.push(''); L.push('**Заметки:** ' + S.note.trim()); }
  if (S.said.length) { L.push(''); L.push('**Продиктовано:**'); S.said.forEach((t) => L.push('> ' + t.replace(/\s*\n\s*/g, ' '))); }
  return L.join('\n');
};
const reportBlocks = () => {
  const B = [];
  const rows = [['Автомобиль', S.card ? S.card.name : '—'], ['VIN', S.vin || '—'], ['Номер', S.plate || '—'], ['Пробег', S.mileage ? S.mileage + ' км' : '—'], ['Покраска', paintLine()], ['Ключи', S.keys || '—'], ['Шины', tireLine() || '—']];
  B.push(h('div', { class: 'rb' }, h('div', { class: 'rt' }, 'Приёмка автомобиля'), h('div', { class: 'rs' }, fmtDate() + (S.emp ? ' · ' + S.emp : '')),
    h('table', {}, ...rows.map(([k, v]) => h('tr', {}, h('td', {}, k), h('td', {}, v))))));
  const worst = {};
  S.damages.forEach((d) => { worst[d.zone] = Math.max(worst[d.zone] ?? -1, d.sev); });
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="566" viewBox="0 -16 300 566">' +
    ZONES.map((z) => '<path d="' + z.d + '" fill="' + (worst[z.id] === undefined ? '#F7F9FB' : SEVLIT[worst[z.id]]) + '" stroke="#566472" stroke-width="1.4"/>').join('') +
    '<g font-family="Arial,sans-serif" font-size="11" font-weight="700" fill="#566472" text-anchor="middle" letter-spacing="1.5"><text x="150" y="-3">ПЕРЕД</text><text x="150" y="546">ЗАД</text></g></svg>';
  B.push(h('div', { class: 'rb', style: 'text-align:center' }, h('h4', { style: 'text-align:left' }, 'Схема повреждений'),
    h('img', { src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), width: 300, height: 566, alt: '' }),
    h('div', { style: 'color:#566472;font-size:12px' }, 'Жёлтый: лёгкое · оранжевый: среднее · красный: сильное')));
  S.damages.forEach((d, i) => B.push(h('div', { class: 'rb' }, h('div', { class: 'rd' },
    h('div', { class: 'no' }, String(i + 1)),
    h('div', {}, h('b', {}, ZMAP[d.zone] ? ZMAP[d.zone].label : d.zone), h('div', {}, d.type + ', ' + SEV[d.sev].toLowerCase()),
      d.note ? h('div', { style: 'color:#566472' }, d.note) : null,
      d.photos && d.photos.length ? h('div', { class: 'pg' }, ...d.photos.map((p) => h('img', { src: p.url || p, alt: '' }))) : null)))));
  const items = Object.entries(CHECKLABEL).map(([id, label]) => { const v = S.checks[id]; return h('div', {}, (v === 'y' ? '✓ ' : v === 'n' ? '✗ ' : '– ') + label); });
  B.push(h('div', { class: 'rb' }, h('h4', {}, 'Состояние и комплект'), h('div', { class: 'two' }, ...items),
    h('div', { style: 'color:#566472;font-size:12px;margin-top:6px' }, '✓ да · ✗ нет · – не проверено')));
  if (tdUsed()) {
    const ti = TDCHECKS.map(([id, label]) => { const v = (S.tdChecks || {})[id]; return h('div', {}, (v === 'y' ? '✓ ' : v === 'n' ? '✗ ' : '– ') + label); });
    B.push(h('div', { class: 'rb' }, h('h4', {}, 'Тест-драйв: ' + (S.td === 'y' ? 'проведён' : S.td === 'n' ? 'не проводился' : '—')), h('div', { class: 'two' }, ...ti),
      (S.tdNote || '').trim() ? h('div', { style: 'white-space:pre-wrap;margin-top:6px' }, S.tdNote.trim()) : null));
  }
  if (S.said.length) B.push(h('div', { class: 'rb' }, h('h4', {}, 'Продиктовано'), ...S.said.map((t) => h('div', { class: 'said' }, t))));
  if ((S.note || '').trim()) B.push(h('div', { class: 'rb' }, h('h4', {}, 'Заметки'), h('div', { style: 'white-space:pre-wrap' }, S.note.trim())));
  return B;
};
const pdfName = () => 'Priemka_' + ((S.plate || S.vin || 'auto').replace(/[^A-Z0-9]/gi, '') || 'auto') + '_' + new Date().toISOString().slice(0, 10) + '.pdf';
const ensurePdfLibs = async () => {
  if (window.jspdf && window.html2canvas) return true;
  const load = (src) => new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src; s.onload = () => ok(true); s.onerror = () => no(false);
    document.head.append(s);
  });
  try {
    if (!window.jspdf) await load('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
    if (!window.html2canvas) await load('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
  } catch {}
  return !!(window.jspdf && window.html2canvas);
};
const makePdf = async () => {
  if (!(await ensurePdfLibs())) throw mkErr('lib', 'Библиотека PDF не загрузилась');
  const root = $('#report');
  root.replaceChildren(...reportBlocks());
  await Promise.all([...root.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
  let y = 10;
  for (const el of [...root.children]) {
    const cv = await window.html2canvas(el, { scale: 2, backgroundColor: '#ffffff', logging: false });
    const hh = cv.height * 190 / cv.width;
    if (y + hh > 287 && y > 10) { pdf.addPage(); y = 10; }
    pdf.addImage(cv.toDataURL('image/jpeg', 0.88), 'JPEG', 10, y, 190, hh);
    y += hh + 2;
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
const savePdf = async (btn) => {
  if (needPaint()) return;
  const old = btn.textContent; btn.disabled = true; btn.textContent = '…';
  try {
    const blob = await makePdf();
    await saveBlob(blob, pdfName());
    status('PDF готов');
  } catch (e) {
    if (e && e.code === 'declined') return;
    status(e && e.code === 'lib' ? e.message : 'Не удалось сохранить PDF. Попробуйте ещё раз.', 5000);
  } finally { btn.disabled = false; btn.textContent = old; }
};

/* ---------- Отправка в Trello ---------- */
const copyText = async (text) => {
  try { await navigator.clipboard.writeText(text); status('Отчёт скопирован'); return; } catch {}
  const ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0', readonly: true });
  ta.value = text; document.body.append(ta); ta.select();
  let done = false; try { done = document.execCommand('copy'); } catch {}
  ta.remove();
  status(done ? 'Отчёт скопирован' : 'Не удалось скопировать. Выделите текст вручную.', 4000);
};
const needEmployee = () => {
  if ((S.emp || '').trim()) return false;
  go(0);
  status('Укажите, кто осматривает', 5000);
  const el = $('#body input');
  if (el) setTimeout(() => el.focus(), 300);
  return true;
};
const paintSet = () => S.paint === 'ok' || S.paint === 'painted' || S.paint === 'doubt';
const paintLine = () => {
  const n = (S.paintNote || '').trim();
  if (S.paint === 'ok') return 'измерено толщиномером, отклонений от заводских значений нет';
  if (S.paint === 'painted') return 'крашена' + (n ? ': ' + n : '');
  if (S.paint === 'doubt') return 'есть сомнения' + (n ? ': ' + n : '') + ', на проверку продавцу';
  return '—';
};
const needPaint = () => {
  if (paintSet()) return false;
  if (S.step !== 1) go(1);
  status('Отметьте покраску: замер, крашеные детали или сомнения', 6000);
  setTimeout(() => { const el = $('#paintBox'); if (el) el.scrollIntoView({ block: 'center' }); }, 350);
  return true;
};
const openSend = () => {
  if (needEmployee()) return;
  if (needPaint()) return;
  if (!S.card) { status('Сначала выберите автомобиль', 4000); go(0); return; }
  panel = 'send'; renderPanel();
};
const sendToTrello = async (btn) => {
  const eb = $('#sendErr');
  btn.disabled = true; btn.textContent = 'Собираю PDF…'; if (eb) eb.hidden = true;
  let attached = false, upErr = '';
  try {
    try {
      const blob = await makePdf();
      const fd = new FormData();
      fd.append('cardId', S.card.id);
      fd.append('name', pdfName());
      fd.append('file', blob, pdfName());
      btn.textContent = 'Отправляю…';
      await call('/api/attach', { method: 'POST', body: fd });
      attached = true;
    } catch (e) { upErr = msgOf(e); }
    btn.textContent = 'Отправляю…';
    const text = buildComment() + (attached ? '\n\n**PDF-отчёт приложен к карточке файлом.**' : '\n\n(PDF не удалось приложить)');
    await call('/api/comment', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cardId: S.card.id, text }) });
    S.sent = true;
    store.del(K_DRAFT);
    panel = 'sent'; renderPanel(); renderBar();
  } catch (e) {
    if (eb) { eb.textContent = msgOf(e) + (e && (e.code === 'server_unavailable' || e.code === 'upstream_error') ? ' Перед повтором проверьте карточку: комментарий мог уже появиться.' : ' Можно скопировать текст и вставить вручную.'); eb.hidden = false; }
    btn.disabled = false; btn.textContent = 'Отправить ещё раз';
  }
};

/* ---------- Новая приёмка ---------- */
const clearAll = () => {
  Object.assign(S, { step: 0, emp: '', vin: '', plate: '', card: null, mileage: '', paint: '', paintNote: '', keys: '', season: '', wear: '', checks: {}, td: '', tdChecks: {}, tdNote: '', note: '', damages: [], said: [], sent: false });
  vinPhoto = null; platePhoto = null; dphotos = []; dictParsed = null; dictText = '';
  store.del(K_DRAFT);
  renderHeader(); renderBar(); renderStep(); renderPanel(); scrollTop();
};

/* ---------- Запуск ---------- */
let app = null;
const framed = (() => { try { return window.top !== window.self; } catch { return true; } })();
const applyCap = () => {
  if (!framed) { document.documentElement.style.removeProperty('--pi-cap'); return; }
  const screenH = window.screen.height;
  if (!screenH) return;
  document.documentElement.style.setProperty('--pi-cap', Math.min(760, Math.max(380, Math.round(screenH - 270))) + 'px');
};
const SKELETON = [
  '<div class="pi-anchor" id="top"></div>',
  '<header class="pi-top" id="header">',
  '  <p class="pi-kicker">LEMAX · ПРИЁМКА</p>',
  '  <h1>Приёмка авто</h1>',
  '  <div class="pi-toprow">',
  '    <p class="pi-stamp" id="stamp"></p>',
  '    <button type="button" class="pi-linkbtn" id="btnNew">Новая приёмка</button>',
  '  </div>',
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
  '  <div class="pi-sum"><b id="sumCar">Авто не выбрано</b><span id="sumDmg">Повреждений: 0</span></div>',
  '</div>',
  '<nav class="pi-actions" aria-label="Шаги приёмки">',
  '  <button type="button" class="pi-primary" id="btnNext">Дальше</button>',
  '  <button type="button" id="btnPrev" hidden>Назад</button>',
  '</nav>',
  '<div id="report" class="pi-report" aria-hidden="true"></div>'
].join('\n');

const init = () => {
  const size = store.get(K_SIZE);
  if (SIZES.includes(size)) S.size = size;
  const lang = store.get(K_LANG);
  if (lang) S.lang = lang;
  restore();
  applyCap();
  window.addEventListener('resize', applyCap);
  window.addEventListener('orientationchange', applyCap);
  applySize(); renderHeader(); renderBar(); renderStep(); renderPanel();
  $('#btnNew').addEventListener('click', () => { panel = 'new'; renderPanel(); });
  $('#btnNext').addEventListener('click', () => { if (S.step === 1 && needPaint()) return; go(S.step + 1); });
  $('#btnPrev').addEventListener('click', () => go(S.step - 1));
};

const mount = (root) => {
  const host = root || document.getElementById('pi-root') || document.body;
  const el = document.createElement('main');
  el.className = 'pi-app';
  el.id = 'app';
  el.innerHTML = SKELETON;
  host.replaceChildren(el);
  app = el;
  init();
};

window.Priemka = { mount, makePdf, buildComment, state: S };
if (!window.__PI_MANUAL_MOUNT__) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mount());
  else mount();
}
})();
