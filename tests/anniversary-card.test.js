// 기념일 카드 표시 명세. 실행: node --test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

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
