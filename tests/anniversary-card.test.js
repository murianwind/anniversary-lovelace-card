// 기념일 카드 표시 명세. 실행: node --test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// 시간대를 바꾸는 테스트가 끝난 뒤 되돌렸는지 비교할 처음 값
const INITIAL_TZ = process.env.TZ;

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'anniversary-card.js'), 'utf8');

function loadCard() {
  const registry = {};
  class HTMLElement {
    querySelectorAll() { return []; }
  }
  vm.runInNewContext(SOURCE, {
    HTMLElement,
    window: {},
    customElements: { define: (name, cls) => { registry[name] = cls; } },
  });
  return registry['anniversary-card'];
}

// Given 센서 속성과 카드 설정 / When 카드를 그리면 / Then 그려진 HTML
function render(attributes, config = {}) {
  const Card = loadCard();
  const card = new Card();
  card.setConfig({ entities: ['sensor.a'], numberofdays: 365, ...config });
  card.hass = {
    states: {
      'sensor.a': {
        state: '10',
        attributes: {
          friendly_name: '생일 주인공',
          type: 'birth',
          upcoming_date: '2027-04-16',
          upcoming_count: 15,
          korean_age: 16,
          is_lunar: false,
          is_mmdd: false,
          lunar_date: '2012-03-26',
          ...attributes,
        },
      },
    },
  };
  return card.innerHTML;
}

test('세는 나이는 횟수와 따로 윗첨자로 보여준다', () => {
  const html = render({}, { showkage: true });
  assert.match(html, /생일 주인공 \(15번째\) <sup>16<\/sup>/);
});

for (const [label, korean_age] of [['숨긴(-)', '-'], ['없는', undefined]]) {
  test(`${label} 세는 나이는 윗첨자를 만들지 않는다`, () => {
    const html = render({ korean_age }, { showkage: true });
    assert.ok(!html.includes('<sup>'), html);
  });
}

test('showkage를 켜지 않으면 윗첨자가 없다', () => {
  assert.ok(!render({}).includes('<sup>'));
});

test('MM-DD 기념일은 횟수를 보여주지 않는다', () => {
  const html = render({ is_mmdd: true, upcoming_count: '-', korean_age: '-' });
  assert.ok(!html.includes('번째'), html);
});

for (const [showdate, expected] of [
  ['solar', '(4.16)'],
  ['lunar', '(음3.26)'],
  ['both', '(4.16/음3.26)'],
]) {
  test(`음력 기념일은 showdate=${showdate} 설정대로 날짜를 보여준다`, () => {
    const html = render({ is_lunar: true }, { showdate });
    assert.ok(html.includes(expected), html);
  });
}

test('윤달 표시가 붙은 음력 날짜도 월.일로 보여준다', () => {
  const html = render({ is_lunar: true, lunar_date: '2023-02-10 (윤달)' }, { showdate: 'lunar' });
  assert.ok(html.includes('(음2.10)'), html);
});

test('평년 양력에 없는 음력 2월 30일도 그대로 보여준다', () => {
  const html = render({ is_lunar: true, lunar_date: '1990-02-30' }, { showdate: 'lunar' });
  assert.ok(html.includes('(음2.30)'), html);
});

for (const showdate of ['lunar', 'both']) {
  test(`음력 날짜를 읽을 수 없으면 showdate=${showdate}여도 양력 날짜만 보여준다`, () => {
    const html = render({ is_lunar: true, lunar_date: undefined }, { showdate });
    assert.ok(html.includes('(4.16)'), html);
  });
}

test("문자열 'True'로 온 is_lunar, is_mmdd도 참으로 본다", () => {
  const html = render({ is_lunar: 'True', is_mmdd: 'True' }, { showdate: 'lunar' });
  assert.ok(html.includes('(음3.26)') && !html.includes('번째'), html);
});

for (const type of ['todo', 'event']) {
  test(`type이 ${type}이면 몇 번째인지 보여주지 않는다`, () => {
    assert.ok(!render({ type }).includes('번째'));
  });
}

// --- 보안: 외부 값은 HTML로 해석하지 않는다 -----------------------------------

const MARKUP = '<img src=x onerror="alert(1)">';

test('센서 이름에 마크업이 있어도 글자로 보여준다', () => {
  const html = render({ friendly_name: `A&B ${MARKUP}` });
  assert.ok(!html.includes('<img'), html);
  assert.ok(html.includes('A&amp;B &lt;img src=x onerror=&quot;alert(1)&quot;&gt;'), html);
});

test('카드 제목에 마크업이 있어도 글자로 보여준다', () => {
  const html = render({}, { title: MARKUP });
  assert.ok(!html.includes('<img'), html);
  assert.ok(html.includes('&lt;img'), html);
});

test("아이콘 속성의 따옴표가 icon 속성 밖으로 나가지 않는다", () => {
  const html = render({ icon: `mdi:x" onmouseover="alert(1)` });
  assert.ok(!html.includes('" onmouseover="'), html);
  assert.ok(html.includes('icon="mdi:x&quot; onmouseover=&quot;alert(1)"'), html);
});

for (const [label, state] of [['오늘', '0'], ['다가올', '10']]) {
  test(`${label} 항목도 엔티티 ID의 따옴표가 data-id 속성 밖으로 나가지 않는다`, () => {
    const Card = loadCard();
    const card = new Card();
    const id = `sensor.a" onclick="alert(1)`;
    card.setConfig({ entities: [id], numberofdays: 365 });
    card.hass = { states: { [id]: { state, attributes: { upcoming_date: '2027-04-16', type: 'birth', upcoming_count: 15 } } } };
    assert.ok(!card.innerHTML.includes('" onclick="'), card.innerHTML);
    assert.ok(card.innerHTML.includes('data-id="sensor.a&quot; onclick=&quot;alert(1)"'), card.innerHTML);
  });
}

test('횟수 속성에 마크업이 있어도 태그로 해석하지 않는다', () => {
  const html = render({ upcoming_count: MARKUP });
  assert.ok(!html.includes('<img'), html);
});

// --- 다시 그리기: 설정한 센서나 설정이 바뀌면 바로 다시 그린다 -----------------

const sensorState = (name, state, upcoming_date) => ({
  state, attributes: { friendly_name: name, type: 'etc', upcoming_date, upcoming_count: 1 },
});

function countRenders(card) {
  const counter = { n: 0 };
  const original = card.render.bind(card);
  card.render = () => { counter.n += 1; original(); };
  return counter;
}

test('두 번째 센서만 바뀌어도 다시 그린다', () => {
  const Card = loadCard();
  const card = new Card();
  card.setConfig({ entities: ['sensor.a', 'sensor.b'], numberofdays: 365 });
  const a = sensorState('첫째', '10', '2027-01-10');
  card.hass = { states: { 'sensor.a': a, 'sensor.b': sensorState('둘째', '20', '2027-01-20') } };
  card.hass = { states: { 'sensor.a': a, 'sensor.b': sensorState('둘째 바뀜', '20', '2027-01-20') } };
  assert.ok(card.innerHTML.includes('둘째 바뀜'), card.innerHTML);
});

test('첫 센서의 속성만 바뀌어도 다시 그린다', () => {
  const Card = loadCard();
  const card = new Card();
  card.setConfig({ entities: ['sensor.a'], numberofdays: 365 });
  card.hass = { states: { 'sensor.a': sensorState('이전 이름', '10', '2027-01-10') } };
  card.hass = { states: { 'sensor.a': sensorState('새 이름', '10', '2027-01-10') } };
  assert.ok(card.innerHTML.includes('새 이름'), card.innerHTML);
});

test('설정한 센서가 그대로면 hass가 갱신돼도 다시 그리지 않는다', () => {
  const Card = loadCard();
  const card = new Card();
  card.setConfig({ entities: ['sensor.missing', 'sensor.a'], numberofdays: 365 });
  const a = sensorState('첫째', '10', '2027-01-10');
  const other1 = sensorState('다른 센서', '1', '2027-01-01');
  card.hass = { states: { 'sensor.a': a, 'sensor.other': other1 } };
  const renders = countRenders(card);
  card.hass = { states: { 'sensor.a': a, 'sensor.other': sensorState('다른 센서', '2', '2027-01-01') } };
  assert.strictEqual(renders.n, 0);
});

test('설정을 바꾸면 센서가 그대로여도 바로 다시 그린다', () => {
  const Card = loadCard();
  const card = new Card();
  const hass = { states: { 'sensor.a': sensorState('첫째', '10', '2027-01-10') } };
  card.setConfig({ entities: ['sensor.a'], numberofdays: 365, title: '이전 제목' });
  card.hass = hass;
  card.setConfig({ entities: ['sensor.a'], numberofdays: 365, title: '새 제목' });
  assert.ok(card.innerHTML.includes('새 제목'), card.innerHTML);
});

test('설정한 센서가 나중에 생기면 카드에 나타난다', () => {
  const Card = loadCard();
  const card = new Card();
  card.setConfig({ entities: ['sensor.a'], numberofdays: 365 });
  card.hass = { states: {} };
  card.hass = { states: { 'sensor.a': sensorState('새로 생긴 센서', '10', '2027-01-10') } };
  assert.ok(card.innerHTML.includes('새로 생긴 센서'), card.innerHTML);
});

test('표시 중인 센서가 사라지면 카드에서도 없어진다', () => {
  const Card = loadCard();
  const card = new Card();
  card.setConfig({ entities: ['sensor.a'], numberofdays: 365 });
  card.hass = { states: { 'sensor.a': sensorState('사라질 센서', '10', '2027-01-10') } };
  card.hass = { states: {} };
  assert.ok(!card.innerHTML.includes('사라질 센서'), card.innerHTML);
});

// --- 표시: 날짜·언어·표시 일수·횟수 -----------------------------------------

test('UTC보다 느린 시간대에서도 다가올 날짜를 그대로 보여준다', () => {
  const saved = process.env.TZ;
  process.env.TZ = 'America/Los_Angeles';
  try {
    assert.ok(render({}).includes('(4.16)'));
  } finally {
    if (saved === undefined) delete process.env.TZ;
    else process.env.TZ = saved;
  }
});

test('영어 표시는 숫자와 단어를 띄어 쓴다', () => {
  const html = render({}, { lang: 'en' });
  assert.ok(html.includes('(15 years)') && html.includes('10 days (4.16)'), html);
});

for (const [numberofdays, expected] of [
  [5, 'No anniversaries in the next 5 days.'],
  [1, 'No anniversaries in the next 1 day.'],
  [0, 'No anniversaries today.'],
]) {
  test(`영어 표시에서 ${numberofdays}일 안에 기념일이 없으면 "${expected}"를 보여준다`, () => {
    const html = render({}, { lang: 'en', numberofdays });
    assert.ok(html.includes(expected), html);
  });
}

test('시간대 테스트는 끝난 뒤 TZ를 원래대로 둔다', () => {
  assert.strictEqual(process.env.TZ, INITIAL_TZ);
});

for (const [lang, expected] of [['EN', 'Anniversary'], ['ko-KR', '기념일'], ['ja', '기념일']]) {
  test(`lang이 ${lang}이어도 카드를 그린다`, () => {
    assert.ok(render({}, { lang }).includes(`<div class="card-header">${expected}</div>`));
  });
}

test('numberofdays가 0이면 오늘 기념일만 보여준다', () => {
  const html = render({}, { numberofdays: 0 });
  assert.ok(!html.includes('생일 주인공') && html.includes('예정된 기념일이 없습니다.'), html);
});

for (const [label, upcoming_count] of [['계산하지 못한(-)', '-'], ['첫날인(0)', 0]]) {
  test(`${label} 횟수는 몇 번째로 보여주지 않는다`, () => {
    const html = render({ upcoming_count });
    assert.ok(html.includes('생일 주인공') && !html.includes('번째'), html);
  });
}

test('다가올 날짜를 계산하지 못한 센서는 오늘 기념일로 보여주지 않는다', () => {
  const Card = loadCard();
  const card = new Card();
  card.setConfig({ entities: ['sensor.a'], numberofdays: 365 });
  card.hass = { states: { 'sensor.a': { state: 'unknown', attributes: {
    friendly_name: '계산 실패', type: 'birth', upcoming_date: '-', upcoming_count: '-' } } } };
  assert.ok(!card.innerHTML.includes('계산 실패'), card.innerHTML);
});

// --- 음력 날짜: 그해 실제 음력 날짜를 보여준다 ----------------------------------

for (const [showdate, expected] of [
  ['both', '(4.16/음2.29(2.30))'],
  ['lunar', '(음2.29(2.30))'],
  ['solar', '(4.16)'],
]) {
  test(`음력 30일이 없는 해에는 showdate=${showdate}이면 ${expected}로 보여준다`, () => {
    const html = render({ is_lunar: true, lunar_date: '1994-02-30', upcoming_lunar_date: '2026-02-29' }, { showdate });
    assert.ok(html.includes(expected), html);
  });
}

test('그해 음력 날짜가 원래 날짜와 같으면 괄호를 붙이지 않는다', () => {
  const html = render({ is_lunar: true, lunar_date: '1994-02-30', upcoming_lunar_date: '2027-02-30' }, { showdate: 'both' });
  assert.ok(html.includes('(4.16/음2.30)'), html);
});

test('윤달 기념일이 평달로 오는 해에도 월·일이 같으면 괄호를 붙이지 않는다', () => {
  const html = render({ is_lunar: true, lunar_date: '2023-02-10 (윤달)', upcoming_lunar_date: '2026-02-10' }, { showdate: 'lunar' });
  assert.ok(html.includes('(음2.10)'), html);
});

for (const [label, upcoming_lunar_date] of [['없는(이전 계산기)', undefined], ['대시(-)인', '-']]) {
  test(`다가올 음력 날짜가 ${label} 센서는 원래 음력 날짜를 보여준다`, () => {
    const html = render({ is_lunar: true, lunar_date: '1994-02-30', upcoming_lunar_date }, { showdate: 'lunar' });
    assert.ok(html.includes('(음2.30)'), html);
  });
}

// --- 영어 횟수 표시: 첫 번째는 단수 (#17) ------------------------------------

for (const [upcoming_count, expected] of [[1, '(1 year)'], [2, '(2 years)']]) {
  test(`영어 표시에서 ${upcoming_count}번째 기념일은 "${expected}"로 보여준다`, () => {
    const html = render({ upcoming_count }, { lang: 'en' });
    assert.ok(html.includes(`생일 주인공 ${expected}`), html);
  });
}

// --- 보안: 설정값도 HTML로 해석하지 않는다 ----------------------------------

test("영어 '기념일 없음' 문구의 numberofdays에 마크업이 있어도 글자로 보여준다", () => {
  const html = render({}, { lang: 'en', numberofdays: MARKUP });
  assert.ok(!html.includes('<img'), html);
  assert.ok(html.includes('No anniversaries in the next &lt;img'), html);
});
