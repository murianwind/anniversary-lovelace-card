[![hacs_badge](https://img.shields.io/badge/HACS-Custom-orange.svg)](https://github.com/custom-components/hacs)

# 🎉 Anniversary Lovelace Card for Home Assistant

> 🔥 이 프로젝트는 [GrecHouse/anniversary-lovelace-card](https://github.com/GrecHouse/anniversary-lovelace-card)의 포크 버전입니다.\
> 원본 개발자인 **그렉하우스** 님께 깊은 감사를 드립니다.

홈어시스턴트 Lovelace 커스텀 카드입니다.\
[Anniversary Calculator](https://github.com/murianwind/anniversary_calculator) 센서의 기념일을 목록으로 보여줍니다.
- 남은 날짜가 가까운 순서로 정렬합니다.
- 몇 번째 기념일인지 알려줍니다.
- 생일은 세는 나이를 윗첨자로 보여줄 수 있습니다.
- 음력 기념일은 음력 날짜로도 보여줄 수 있습니다.

## Installation

먼저 [Anniversary Calculator](https://github.com/murianwind/anniversary_calculator) 통합구성요소를 설치해야 합니다.

### _My Home Assistant_ HACS로 설치
- 아래 링크를 클릭해서 이동 후 다운로드 버튼을 눌러 설치하세요.
- 다운로드 후 브라우저를 새로고침합니다.

[![Open your Home Assistant instance and open a repository inside the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=murianwind&repository=anniversary-lovelace-card&category=plugin)

### HACS 설정을 통한 설치
- HACS 우측 상단 메뉴 버튼 클릭 후 Custom repositories 선택
- Add Custom Repository URL 에 `https://github.com/murianwind/anniversary-lovelace-card` 입력, \
  Category에 `Dashboard` 선택 후 ADD
- HACS에서 `Anniversary Card` 검색하여 설치

### 직접 설치
- `anniversary-card.js` 파일을 HA 설정 폴더의 `www` 아래에 복사합니다. (결과: `www/anniversary-card.js`)
- 대시보드 리소스에 아래 내용을 추가합니다.

```yaml
url: /local/anniversary-card.js
type: module
```

## Usage

### configuration
대시보드에 수동 카드를 추가하고 아래처럼 설정합니다.

```yaml
type: custom:anniversary-card
title: 기념일
lang: ko
numberofdays: 365
showdate: both
showkage: true
entities:
  - sensor.my_birthday
  - sensor.my_wedding_anniv
```

### 설정값

| 옵션 | 설명 | 기본값 |
| --- | --- | --- |
| `type` | (필수) `custom:anniversary-card` | |
| `entities` | (필수) 표시할 센서 목록 | |
| `lang` | 표시 언어 (`ko`, `en`). 지원하지 않는 언어면 `ko`로 보여줍니다. | `ko` |
| `title` | 카드 상단 제목 | `기념일` / `Anniversary` |
| `numberofdays` | 남은 일수가 이 값 이하인 기념일만 보여줍니다. `0`이면 오늘 기념일만 보여줍니다. | `31` |
| `showdate` | 음력 기념일의 날짜 표시: `solar`(양력), `lunar`(음력), `both`(둘 다) | `solar` |
| `showkage` | 생일의 세는 나이를 윗첨자로 보여줍니다. | `false` |

### 표시 규칙
- 기일은 `†`, 결혼기념일은 `♥` 표시가 붙습니다.
- 연도 없는 `MM-DD` 기념일과 `type`이 `todo`, `event`이거나 없는 센서는 몇 번째인지 표시하지 않습니다.
- 첫날(0번째)이거나 센서가 횟수를 계산하지 못한(`-`) 기념일도 몇 번째인지 표시하지 않습니다.
- 다가올 날짜를 계산하지 못한 센서(상태가 숫자가 아님)는 목록에 나오지 않습니다.
- 음력 날짜는 그해 실제 음력 날짜로 보여줍니다. 음력 30일이 없는 해에 29일로 보정했으면 `4.16/음2.29(2.30)`처럼 원래 날짜를 괄호로 붙입니다. (계산기의 `upcoming_lunar_date` 속성이 필요하고, 없으면 원래 음력 날짜를 보여줍니다.)
- 세는 나이는 `showkage: true`이고 센서에서 [세는 나이 표시](https://github.com/murianwind/anniversary_calculator#세는-나이)를 켠 생일에만 보입니다.
