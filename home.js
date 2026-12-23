/* Главная платформы: приветствие и цифры, «Мои курсы» с прогрессом, каталог (идут, скоро, завершённые), как всё устроено,
   частые вопросы, преподавателям. */
KP.ready(async () => {
  const { $, el, esc, sb } = KP;
  KP.header('catalog'); KP.footer();
  const m = $('#main');
  const s = await KP.info();   // сеанс из памяти браузера — без запроса к серверу
  // запись по ссылке, начатая до входа (код в браузере): после входа её заканчивает сам курс
  try {
    const j = JSON.parse(localStorage.getItem('mobak-lms-v1-join') || 'null');
    if (s.user && !s.needMfa && j && j.code && Date.now() - j.at < 2 * 864e5) { location.replace('courses/mobak/'); return; }
  } catch (e) {}
  m.innerHTML = '';
  if (KP.isNew) return newHome(s);

  // ---------- приветствие ----------
  const hero = el('section', { class: 'hero' });
  if (s.user) {
    const n = KP.nameOf(s.user);
    hero.innerHTML = '<div class="eyebrow">' + esc(KP.ORG || KP.NAME) + '</div><h1>' + (n.first ? 'Здравствуйте, ' + esc(n.first) + '!' : 'Здравствуйте!') + '</h1>' +
      '<p class="lead">Ваши курсы — ниже. Пароль, вход с кодом из приложения и устройства, где выполнен вход, — в разделе <a href="account.html">«Аккаунт и безопасность»</a>.</p>';
  } else {
    hero.innerHTML = '<div class="eyebrow">' + esc(KP.ORG || KP.NAME) + '</div><h1>Курсы, где задачи проверяются прямо в браузере</h1>' +
      '<p class="lead">Теория с разобранными примерами, задачи с личными данными и код на Python, который запускается без установки — на ноутбуке и на телефоне. Одна учётная запись на все курсы.</p>';
    if (sb) {
      const r = el('div', { class: 'row' });
      r.append(el('a', { class: 'btn primary', href: KP.loginUrl({ mode: 'signup' }) }, 'Зарегистрироваться'), el('a', { class: 'btn', href: KP.loginUrl() }, 'Войти'));
      hero.appendChild(r);
    }
  }
  // справа от приветствия на широком экране — фирменный «ключ»: 64 бита, часть горит, несколько мерцают (рисунок, aria-hidden)
  const wrap = el('div', { class: 'hero-wrap' });
  const art = el('div', { class: 'keyart', 'aria-hidden': 'true' });
  const LIT = [0, 3, 6, 9, 10, 13, 17, 20, 22, 27, 28, 31, 34, 37, 41, 44, 45, 50, 52, 55, 58, 61, 63], TW = [5, 18, 26, 39, 47, 56];
  art.innerHTML = '<div class="g">' + Array.from({ length: 64 }, (_, i) => '<i style="--i:' + i + '"' + (LIT.includes(i) ? ' class="on"' : TW.includes(i) ? ' class="tw"' : '') + '></i>').join('') + '</div>';
  wrap.append(hero, art);
  m.appendChild(wrap);
  if (sb && !s.user) {
    const st = el('div', { class: 'facts stats', 'aria-label': 'Платформа в цифрах' });
    hero.appendChild(st);
    sb.rpc('platform_stats').then(({ data }) => {
      if (!data) return st.remove();
      st.innerHTML = [[data.courses, KP.plural(data.courses, 'курс идёт', 'курса идут', 'курсов идут')], [data.students, KP.plural(data.students, 'студент', 'студента', 'студентов')],
        [data.submissions, KP.plural(data.submissions, 'решение сдано', 'решения сдано', 'решений сдано')]].map(([n, t]) => '<div><b>' + Number(n).toLocaleString('ru-RU') + '</b><span>' + t + '</span></div>').join('');
    });
  }
  if (s.needMfa) m.appendChild(el('div', { class: 'note warn', role: 'alert' }, 'Подтвердите вход кодом из приложения-аутентификатора — без этого курсы закрыты. <a href="' + esc(KP.loginUrl({ mfa: '1' })) + '">Подтвердить</a>'));

  // приветствие уже на экране; каталог, мои курсы и прогресс — тремя запросами одновременно, а не по очереди
  const wait = el('div', { class: 'loading', style: 'min-height:100vh' }, 'Загрузка…');
  m.appendChild(wait);
  const signed = !!(sb && s.user && !s.needMfa);
  let mine = [], mineErr = null, prog = {};
  const [cat, my, pr] = await Promise.all([KP.catalog(),
    KP.myCourses().catch(e => { mineErr = e; return []; }),
    signed ? sb.rpc('my_progress') : { data: [] }]).finally(() => wait.remove());
  mine = my;
  (pr.data || []).forEach(x => { prog[x.course] = x; });
  const bySlug = Object.fromEntries(cat.courses.map(c => [c.slug, c]));

  // ---------- мои курсы ----------
  if (s.user && !s.needMfa) {
    m.appendChild(el('div', { class: 'section-h', id: 'my' }, '<h2>Мои курсы</h2>'));
    const g = el('div', { class: 'grid' });
    if (mineErr) g.appendChild(el('div', { class: 'note bad' }, 'Не удалось загрузить ваши курсы: ' + esc(KP.errText(mineErr))));
    const ROLE = { teacher: 'Преподаватель', admin: 'Руководитель курса', assistant: 'Ассистент' };
    for (const x of mine) {
      const c = bySlug[x.course];
      if (!c) continue;
      if (x.status === 'enrolled') {
        const staff = !!ROLE[x.role];
        g.appendChild(KP.courseCard(c, { href: (c.path || 'course.html?c=' + encodeURIComponent(c.slug)) + (staff && c.path && !/^https:/.test(c.path) ? '#teacher' : ''),
          tags: (staff ? '<span class="tag accent">' + esc(ROLE[x.role]) + '</span>' : '<span class="tag ok">Вы записаны</span>') + (x.group_name ? '<span class="tag">' + esc(x.group_name) + '</span>' : ''),
          progress: staff ? null : prog[x.course], cta: staff ? 'Открыть панель →' : 'Продолжить обучение →' }));
      } else if (x.status === 'pending') {
        g.appendChild(KP.courseCard(c, { href: 'course.html?c=' + encodeURIComponent(c.slug), tags: '<span class="tag warn">Заявка ждёт преподавателя</span>', cta: 'Посмотреть заявку →' }));
      } else if (x.status === 'rejected') {
        g.appendChild(KP.courseCard(c, { href: 'course.html?c=' + encodeURIComponent(c.slug), tags: '<span class="tag bad">Заявка отклонена</span>', cta: 'Подробнее →' }));
      }
    }
    if (!g.children.length) g.appendChild(el('div', { class: 'empty' }, 'Вы пока не записаны ни на один курс. Откройте ссылку для записи от преподавателя — или выберите курс ниже и подайте заявку.'));
    m.appendChild(g);
  }

  // ---------- каталог ----------
  const visible = cat.courses.filter(c => c.status !== 'hidden');
  const groups = [['open', 'Курсы', 'catalog'], ['soon', 'Скоро', 'soon'], ['archived', 'Завершённые', 'archived']];
  for (const [st, title, id] of groups) {
    const list = visible.filter(c => (c.status || 'open') === st);
    if (!list.length && st !== 'open') continue;
    const head = el('div', { class: 'section-h', id }, '<h2>' + title + '</h2>' + (st === 'open' ? '<span class="small">' + list.length + ' ' + KP.plural(list.length, 'курс', 'курса', 'курсов') + '</span>' : ''));
    const grid = el('div', { class: 'grid' });
    list.forEach(c => grid.appendChild(KP.courseCard(c, { href: 'course.html?c=' + encodeURIComponent(c.slug), cta: st === 'soon' ? 'Что будет в курсе →' : 'Подробнее о курсе →', text: c.summary })));
    if (!list.length) grid.appendChild(el('div', { class: 'empty' }, 'Сейчас набора нет — загляните позже.'));
    if (st === 'archived') { const d = el('details', { class: 'arch' }, '<summary><h2 style="display:inline">' + title + '</h2></summary>'); d.appendChild(grid); m.appendChild(d); }
    else m.append(head, grid);
  }

  // ---------- как устроено, вопросы, преподавателям ----------
  m.appendChild(el('div', { class: 'section-h' }, '<h2>Как это устроено</h2>'));
  m.appendChild(el('div', { class: 'steps3' },
    '<div><h3>Учётная запись</h3><p class="small">Почта и код из письма или аккаунт Google. Потом можно задать пароль и включить вход с кодом из приложения.</p></div>' +
    '<div><h3>Запись на курс</h3><p class="small">По ссылке преподавателя для вашей группы — сразу. Без ссылки — заявкой: её рассматривает преподаватель.</p></div>' +
    '<div><h3>Учёба</h3><p class="small">Уроки, задачи и контрольные. Решения проверяются в браузере и на сервере, баллы и сроки — в кабинете курса.</p></div>'));

  m.appendChild(el('div', { class: 'section-h', id: 'faq' }, '<h2>Частые вопросы</h2>'));
  m.appendChild(faqList());

  const contact = KP.CONFIG && KP.CONFIG.platform && KP.CONFIG.platform.contact;
  m.appendChild(el('section', { class: 'card teach' }, '<h2>Преподавателям</h2><p>Свой курс на платформе: уроки и задачи с проверкой в браузере, группы и запись по ссылке, сроки, ведомость с баллами модулей вуза, устные проверки, контрольные на паре в Safe Exam Browser.</p>' +
    (contact ? '<a class="btn" href="mailto:' + esc(contact) + '">Написать нам</a>' : '<p class="small">Напишите руководителю платформы — добавим курс в каталог.</p>')));

  if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }

  function faqList() {
    const FAQ = [
    ['Нужно ли что-то устанавливать?', 'Нет. Код на Python запускается и проверяется прямо в браузере — на ноутбуке, планшете и телефоне. Для контрольной на паре преподаватель может попросить Safe Exam Browser.'],
    ['Не приходит письмо с кодом', 'Подождите пару минут и проверьте папки «Спам» и «Промоакции». Код можно запросить снова через минуту. Если письма нет совсем — проверьте почту на опечатки или напишите преподавателю.'],
    ['Как записаться на курс?', 'Проще всего — по ссылке преподавателя для вашей группы: после входа вы сразу в группе. Если ссылки нет, откройте страницу курса и подайте заявку — преподаватель добавит вас в группу.'],
    ['Зачем вход с кодом из приложения?', 'Это второй фактор: даже если пароль украдут, без вашего телефона войти не получится. Включается в «Аккаунте и безопасности» за минуту — понадобится Google Authenticator, Яндекс Ключ или похожее приложение.'],
    ['Забыл пароль', 'На странице входа нажмите «Забыли пароль?»: придёт код на почту, по нему вы войдёте и сразу зададите новый пароль.'],
    ['Кто видит мои ответы и баллы?', 'Вы, преподаватель и ассистент вашей группы, руководитель курса. Другие студенты видят только таблицу лидеров — и ваше имя в ней, только если вы сами это включили. Подробнее — на странице «Обработка данных».'],
  ];
    return el('div', { class: 'faq' }, FAQ.map(([q, a]) => '<details><summary>' + esc(q) + '</summary><p>' + esc(a) + '</p></details>').join(''));
  }

  /* ---------- новый вид «Сборка»: цветное поле «что делать», под ним курсы и частые вопросы ---------- */
  async function newHome(s) {
    const ROLE = { teacher: 'Вы преподаватель курса.', admin: 'Вы руководитель курса.', assistant: 'Вы ассистент курса.' };
    const field = el('section', { class: 'n-now', id: 'my' }, '<div class="n-in"></div>'), box = field.firstChild;
    const rest = el('div', { class: 'n-in n-home' });
    m.append(field, rest);
    const first = s.user ? KP.nameOf(s.user).first : '', hello = s.user ? (first ? 'Здравствуйте, ' + first : 'Здравствуйте') : '';
    const fill = (title, text, button, note) => {
      box.innerHTML = (hello ? '<p class="n-hello">' + esc(hello) + '</p>' : '') + '<h1>' + esc(title) + '</h1>' + (text ? '<p class="n-lead">' + esc(text) + '</p>' : '');
      if (!button && !note) return;
      const r = el('div', { class: 'n-row' });
      if (button) r.appendChild(el('a', { class: 'n-btn', href: button[1] }, esc(button[0])));
      if (note) r.appendChild(el('p', { class: 'n-note' }, esc(note)));
      box.appendChild(r);
    };
    if (!s.user) fill('Уроки и задачи в одном месте', 'Читайте уроки, решайте задачи и смотрите свои баллы. Всё открывается в браузере, на телефоне и на компьютере.',
      sb && ['Войти', KP.loginUrl()], sb && 'Впервые здесь? Откройте ссылку, которую прислал преподаватель.');
    else if (s.needMfa) fill('Подтвердите вход', 'Введите код из приложения-аутентификатора, без этого курсы закрыты.', ['Ввести код', KP.loginUrl({ mfa: '1' })]);
    else fill('Ваши курсы', 'Загружаем…');
    const wait = el('div', { class: 'loading' }, 'Загрузка…');
    rest.appendChild(wait);
    const signed = !!(sb && s.user && !s.needMfa);
    let mineErr = null;
    const [cat, mine, pr] = await Promise.all([KP.catalog(), KP.myCourses().catch(e => { mineErr = e; return []; }),
      signed ? sb.rpc('my_progress') : { data: [] }]).finally(() => wait.remove());
    const prog = Object.fromEntries((pr.data || []).map(x => [x.course, x]));
    const bySlug = Object.fromEntries(cat.courses.map(c => [c.slug, c]));
    const page = c => 'course.html?c=' + encodeURIComponent(c.slug);
    const points = p => p && p.total ? 'Набрано ' + String(Math.round(p.points * 10) / 10).replace('.', ',') + ' из ' + p.total + ' баллов.' : '';
    // что за курс у человека: состояние, строка о нём и куда ведёт кнопка
    const view = x => {
      const c = bySlug[x.course];
      if (x.status === 'pending') return { c, title: 'Заявка ждёт преподавателя', text: c.title + '. Курс откроется, когда преподаватель добавит вас в группу.', button: ['Посмотреть заявку', page(c)] };
      if (x.status === 'rejected') return { c, title: 'Заявка отклонена', text: c.title + '. На странице курса написано, что делать дальше.', button: ['Открыть страницу курса', page(c)] };
      const staff = !!ROLE[x.role], group = x.group_name && !staff ? 'Группа ' + x.group_name + '.' : '';
      const text = staff ? ROLE[x.role] : [group, points(prog[x.course])].filter(Boolean).join(' ');
      if (!c.path) return { c, title: c.title, text: (text + ' Материалы курса появятся здесь позже.').trim(), button: ['Открыть страницу курса', page(c)] };
      return { c, title: c.title, text, button: staff && !/^https:/.test(c.path) ? ['Открыть кабинет', c.path + '#teacher'] : [staff ? 'Открыть курс' : 'Продолжить', c.path] };
    };
    // сверху — курс, который человек ведёт или проходит; заявки — после
    const rank = x => x.status === 'enrolled' ? (ROLE[x.role] ? 0 : 1) : x.status === 'pending' ? 2 : 3;
    const own = mine.filter(x => bySlug[x.course]).sort((a, b) => rank(a) - rank(b)).map(view);
    if (signed) {
      if (mineErr) fill('Не удалось загрузить ваши курсы', 'Проверьте интернет и откройте страницу ещё раз.', ['Обновить', location.pathname]);
      else if (!own.length) fill('Вы пока не записаны на курс', 'Откройте ссылку, которую прислал преподаватель. Или выберите курс ниже и подайте заявку.');
      else fill(own[0].title, own[0].text, own[0].button);
    }
    const row = (href, title, lines) => el('a', { class: 'n-course', href }, '<b>' + esc(title) + '</b>' + lines.filter(Boolean).map(t => '<span>' + esc(t) + '</span>').join(''));
    const section = (title, id, list) => {
      rest.appendChild(el('h2', { id }, title));
      list.forEach(x => rest.appendChild(x));
    };
    if (own.length > 1) section('Ещё ваши курсы', 'mine', own.slice(1).map(v => row(v.button[1], v.c.title, [v.title === v.c.title ? v.text : v.title])));
    const taken = new Set(own.map(v => v.c.slug));
    const card = c => row(page(c), c.title, [[c.term, c.teacher && 'Преподаватель ' + c.teacher].filter(Boolean).join('. '), c.summary]);
    const list = st => cat.courses.filter(c => c.status !== 'hidden' && (c.status || 'open') === st && !taken.has(c.slug)).map(card);
    const open = list('open'), soon = list('soon'), old = list('archived');
    if (open.length || !own.length) section(own.length ? 'Другие курсы' : 'Курсы', 'catalog', open.length ? open : [el('p', {}, 'Сейчас набора нет.')]);
    if (soon.length) section('Скоро начнутся', 'soon', soon);
    if (old.length) {
      const d = el('details', { class: 'arch', id: 'archived' }, '<summary>Завершённые курсы</summary>');
      old.forEach(x => d.appendChild(x)); rest.appendChild(d);
    }
    section('Частые вопросы', 'faq', [faqList()]);
    if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
  }
});
