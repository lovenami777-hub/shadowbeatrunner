# Shadow Beat Runner

쉐도우 비트 러너 — 흑요석 구체(영혼 코어 + 관통한 검)가 음악 비트에 맞춰 달리는 픽셀 아트 리듬 러너.
LIMBO 같은 무채색 폐허에서 시작해, 공명 게이지가 차오를수록 시안·오로라 색이 살아납니다.

엔진: [pixelcore](https://github.com/xikhar/pixelcore) (MIT, `.claude/skills/pixelcore`, 게임 폴더에 `game/engine`으로 복사).

## 실행

빌드 과정 없이 정적 파일로 돌아갑니다.

```sh
cd game
python3 -m http.server 8000     # 또는 아무 정적 서버
# 브라우저에서 http://localhost:8000
```

URL 옵션: `?scene=run` (title, mini1, mini2, mini3, result) 으로 해당 화면부터 · `?demo=1` 자동 플레이 · `?mute=1`

## 조작

| 동작 | 키보드 | 터치 |
|---|---|---|
| 점프 (공중에서 한 번 더) | Space / ↑ / W | 화면 왼쪽 위쪽 탭 |
| 낮게 숙이기 (천장 장애물) | ↓ / S (누르고 있기) | 화면 왼쪽 아래쪽 누르고 있기 |
| 비트 입력 | F / J / K | 화면 오른쪽 탭 |
| 5초 무적 / 10초 무적 | Q / E | 우상단 아이콘 탭 |
| 메뉴 | ←→ / Enter / Esc | 탭 |

## 화면 구성

1. **인트로 — 침묵 속의 고동**: 폐허 속 구체가 60 BPM 심장 박동으로 점멸, 그림자 파편이 떨다가 시안빛이 깨어나며 타이틀.
2. **시작 화면 — 조율의 제단**: 제단 위 구체, 0% 룬 공명 링, 하단 흑요석 아이콘 메뉴(START / TRAITS / SETTINGS).
3. **1단계 (2D 횡스크롤 + 낙하 비트)**: 128 BPM. 장애물은 비트에 맞춰 도착하고, 상단에서 떨어지는 비트 룬은 떨어지며 색이 바뀝니다.
   판정(PERFECT / GREAT / GOOD / MISS)에 따라 게이지가 차등 반영되고, 게이지만큼 세계에 색이 돌아옵니다. 속도는 점점 빨라지고, 포탈 3개가 가속시킵니다.
   - 실드 3칸: 부딪히면 화면이 흔들리고 실드 1칸과 게이지 6%가 줄어든 뒤 그대로 계속 달립니다.
   - 게이지 30%에서 5초 무적, 60%에서 10초 무적 아이콘이 흑백에서 컬러로 켜집니다 (한 판에 한 번씩).
4. **미니게임 3종 (배경 최소화)**: 심장 박동 조율 / 색채 파장 채우기 / 공명 룬 각인.
5. **결과 & 보상**: 하늘에 오로라가 차오르고, 공명 등급 배지, 음파 공명 기사 + 영혼 동료 3인의 기여도 막대, 보물상자에서 파편·룬 조각·특성 아이콘이 쏟아집니다.

![](docs/screens/3-run.png)

| | |
|---|---|
| ![](docs/screens/1-intro.png) | ![](docs/screens/2-title.png) |
| ![](docs/screens/4-mini1.png) | ![](docs/screens/4-mini2.png) |
| ![](docs/screens/4-mini3.png) | ![](docs/screens/5-result.png) |

## 코드 구조

- `game/main.js` — 앱과 화면 등록
- `game/src/common.js` — 색, 입력, 음악(시퀀서), 필름 그레인/비네팅
- `game/src/orb.js` — 흑요석 구체 + 영혼 코어 + 검 (달릴 때 검 숨김)
- `game/src/world.js` — LIMBO 폐허 배경(5개 평면, 반복 스크롤), 색 회복 조명
- `game/src/hud.js` — 실드, 게이지, 무적 아이콘
- `game/src/scenes/` — `screens.js`(인트로·타이틀·결과), `run.js`(1단계), `minis.js`(미니게임 3종)
