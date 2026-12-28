// 센서 속성의 참/거짓은 불리언이지만 문자열('True')로 오는 경우도 받는다.
const isTrue = (value) => String(value).toLowerCase() === 'true';

// 센서 속성과 설정값은 외부에서 온 글자다. HTML 문자열에 넣기 전에 반드시 이스케이프한다.
const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);

// 언어별 문구. 숫자와 단어 사이에는 space를 넣는다.
const MESSAGES = {
  ko: { title: '기념일', today: '오늘', tomorrow: '내일', none: () => '예정된 기념일이 없습니다.', days: '일 후', years: () => '번째', space: '' },
  en: { title: 'Anniversary', today: 'Today', tomorrow: 'Tomorrow', none: (days) => (days === 0 ? 'No anniversaries today.' : `No anniversaries in the next ${days} ${days === 1 ? 'day' : 'days'}.`), days: 'days', years: (count) => (count === 1 ? 'year' : 'years'), space: ' ' },
};

// lang은 대소문자와 지역 표기(ko-KR)를 무시하고, 지원하지 않는 언어면 한국어로 보여준다.
const messagesFor = (lang) => MESSAGES[String(lang || 'ko').toLowerCase().split('-')[0]] || MESSAGES.ko;

// 센서의 날짜 문자열(YYYY-MM-DD...)에서 월·일을 읽는다. Date로 바꾸면 UTC 자정으로
// 해석돼 UTC보다 느린 시간대에서 하루 앞당겨지므로 문자열에서 바로 읽는다.
const DATE_PARTS = /^\d{4}-(\d{2})-(\d{2})/;
const monthDay = (value) => {
  const parts = DATE_PARTS.exec(value || '');
  return parts ? { month: Number(parts[1]), day: Number(parts[2]) } : null;
};

// 음력 날짜 문구. 그해 실제 음력 날짜(upcoming_lunar_date)를 보여주고, 음력 30일이 없는
// 해에 29일로 보정해 원래 날짜(lunar_date)와 월·일이 다르면 원래 날짜를 괄호로 붙인다.
// upcoming_lunar_date가 없는(이전 계산기) 센서는 원래 날짜만 보여준다. 음력 날짜는
// 양력 달력에 없을 수 있고(2월 30일) 윤달 표시가 붙으므로 문자열에서 읽는다.
const lunarText = (upcomingLunarDate, lunarDate) => {
  const original = monthDay(lunarDate);
  const actual = monthDay(upcomingLunarDate) || original;
  if (!actual) return "";
  const text = `음${actual.month}.${actual.day}`;
  const corrected = original && (original.month !== actual.month || original.day !== actual.day);
  return corrected ? `${text}(${original.month}.${original.day})` : text;
};

// 센서 상태(남은 일수)와 횟수는 0 이상의 정수일 때만 쓴다('-', unknown 등은 제외).
const toCount = (value) => (/^\d+$/.test(String(value)) ? Number(value) : null);

class AnniversaryCard extends HTMLElement {
  // 비주얼 에디터 설정 (카드 추가 시 기본값)
  static getStubConfig() {
    return {
      type: 'custom:anniversary-card',
      lang: 'ko',
      showdate: 'both',
      numberofdays: 365,
      entities: []
    };
  }

  set hass(hass) {
    this._hass = hass;
    if (!this.config) return;

    // HA는 바뀐 엔티티의 상태 객체만 새로 만든다. 설정한 엔티티의 상태 객체가
    // 하나라도 달라졌을 때만 다시 그린다(state와 속성 변경 모두 포함).
    const states = this.config.entities.map((id) => hass.states[id]);
    const unchanged = this._shownStates
      && this._shownStates.length === states.length
      && this._shownStates.every((stateObj, i) => stateObj === states[i]);
    if (unchanged) return;

    this._shownStates = states;
    this.render();
  }

  setConfig(config) {
    if (!config.entities || !Array.isArray(config.entities)) {
      throw new Error('entities 목록을 설정해야 합니다.');
    }
    this.config = config;
    // 새 설정(제목, 언어, 표시 일수, 엔티티 목록)은 센서가 바뀌기를 기다리지 않고 바로 그린다.
    this._shownStates = null;
    if (this._hass) this.hass = this._hass;
  }

  render() {
    if (!this._hass || !this.config) return;

    const MSG = messagesFor(this.config.lang);

    const annivList = [];
    const numberOfDays = this.config.numberofdays ?? 31;
    const showDate = this.config.showdate || "solar";
    const showKAge = this.config.showkage || false;

    // 순수하게 설정된 엔티티 데이터만 수집
    this.config.entities.forEach(entityId => {
      const stateObj = this._hass.states[entityId];
      if (!stateObj) return;

      const attrs = stateObj.attributes;
      // 다가올 날짜를 계산하지 못한 센서(상태 unknown, 날짜 '-')는 보여주지 않는다.
      const count = toCount(stateObj.state);
      const upcoming = monthDay(attrs.upcoming_date);
      if (count === null || !upcoming) return;
      const lunarStr = lunarText(attrs.upcoming_lunar_date, attrs.lunar_date);

      annivList.push({
        name: attrs.friendly_name || entityId,
        count,
        age: toCount(attrs.upcoming_count),
        kage: attrs.korean_age,
        month: upcoming.month,
        day: upcoming.day,
        type: attrs.type || 'event',
        icon: attrs.icon || 'mdi:calendar',
        id: entityId,
        is_lunar: isTrue(attrs.is_lunar),
        is_mmdd: isTrue(attrs.is_mmdd),
        lunar_date: lunarStr
      });
    });

    // 남은 날짜 순 정렬
    annivList.sort((a, b) => a.count - b.count);

    let htmlToday = "";
    let htmlNext = "";

    annivList.forEach(obj => {
      let nameStr = escapeHtml(obj.name);
      // 이벤트나 할일이 아닌 경우 몇 번째인지 표시(첫날인 0번째와 계산하지 못한 횟수는 빼고)
      if (!obj.is_mmdd && !['todo', 'event'].includes(obj.type) && obj.age > 0) {
        nameStr += ` (${obj.age}${MSG.space}${MSG.years(obj.age)})`;
      }
      
      // 심볼 처리
      if (obj.type === 'memorial') nameStr += ` <sup>†</sup>`;
      else if (obj.type === 'wedding') nameStr += ` <sup>♥</sup>`;
      else if (showKAge && obj.type === 'birth' && Number.isInteger(obj.kage)) nameStr += ` <sup>${obj.kage}</sup>`;

      if (obj.count === 0) {
        htmlToday += `
          <div class="aniv-wrapper aniv-today" data-id="${escapeHtml(obj.id)}">
            <ha-icon icon="mdi:crown" class="on"></ha-icon>
            <div class="aniv-name">${nameStr}</div>
            <div class="aniv-when">${MSG.today}</div>
          </div>`;
      } else if (obj.count <= numberOfDays) {
        let whenStr = obj.count === 1 ? MSG.tomorrow : `${obj.count}${MSG.space}${MSG.days}`;
        let dateStr = `${obj.month}.${obj.day}`;
        
        if (obj.is_lunar && obj.lunar_date) {
          if (showDate === "both") dateStr += `/${obj.lunar_date}`;
          else if (showDate === "lunar") dateStr = obj.lunar_date;
        }
        
        htmlNext += `
          <div class="aniv-wrapper" data-id="${escapeHtml(obj.id)}">
            <ha-icon icon="${escapeHtml(obj.icon)}"></ha-icon>
            <div class="aniv-name">${nameStr}</div>
            <div class="aniv-when">${whenStr} (${dateStr})</div>
          </div>`;
      }
    });

    const style = `
      <style>
        ha-card { padding: 16px; }
        .card-header { padding: 0 0 10px 0; font-size: 1.5em; font-weight: 400; }
        .aniv-wrapper { display: flex; align-items: center; padding: 8px 0; cursor: pointer; }
        .aniv-wrapper ha-icon { margin-right: 16px; color: var(--paper-item-icon-color); }
        .aniv-wrapper ha-icon.on { color: var(--paper-item-icon-active-color); }
        .aniv-name { flex: 1; font-size: 1em; }
        .aniv-when { font-size: 0.9em; color: var(--secondary-text-color); }
        .aniv-divider { height: 1px; background: var(--divider-color); margin: 8px 0; }
        .aniv-none { color: var(--secondary-text-color); padding: 8px 0; }
      </style>
    `;

    let content = "";
    if (!htmlToday && !htmlNext) {
      content = `<div class="aniv-none">${escapeHtml(MSG.none(numberOfDays))}</div>`;
    } else {
      content = htmlToday + (htmlToday && htmlNext ? "<div class='aniv-divider'></div>" : "") + htmlNext;
    }

    this.innerHTML = `
      <ha-card>
        <div class="card-header">${escapeHtml(this.config.title || MSG.title)}</div>
        ${style}
        <div id="container">${content}</div>
      </ha-card>
    `;

    // 클릭 시 상세 정보 팝업
    this.querySelectorAll('.aniv-wrapper').forEach(el => {
      el.addEventListener('click', () => {
        const ev = new CustomEvent('hass-more-info', {
          detail: { entityId: el.dataset.id },
          bubbles: true, composed: true
        });
        this.dispatchEvent(ev);
      });
    });
  }

  getCardSize() {
    return this.config.entities ? this.config.entities.length : 1;
  }
}

customElements.define('anniversary-card', AnniversaryCard);

// 비주얼 에디터 리스트에 등록
window.customCards = window.customCards || [];
window.customCards.push({
  type: "anniversary-card",
  name: "기념일 카드",
  description: "",
  preview: true
});
