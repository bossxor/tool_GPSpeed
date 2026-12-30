# GPSpeed

GPS로 **현재 속도**를 보여주는 앱입니다. 안드로이드는 네이티브 앱, iPhone은 웹으로 사용할 수 있습니다.

## 다운로드 / 접속

| 플랫폼 | 링크 |
|--------|------|
| **Android APK** | [최신 APK 다운로드](https://github.com/bossxor/tool_GPSpeed/releases/latest) |
| **iPhone / 웹** | [https://bossxor.github.io/tool_GPSpeed/](https://bossxor.github.io/tool_GPSpeed/) |

- Android: Releases에서 `GPSpeed.apk` 설치 후 위치 권한 허용
- iPhone: Safari로 위 웹 주소를 열고 위치 권한 허용 (HTTPS라 GPS 사용 가능)
- 프로젝트 모음 대시보드: [https://bossxor.github.io/works-dashboard/](https://bossxor.github.io/works-dashboard/)

## 기능

- GPS 기반 실시간 속도 표시 (`coords.speed`)
- 단위 전환: `km/h` ↔ `mph` (탭, 선택값 저장)
- 정지(0)와 미측정(`--`)을 구분해서 표시
- 권한 거절·위치 서비스 꺼짐·일시 오류 시 **다시 확인** (앱 복귀 시에도 재검사)
- 웹·네이티브 모두 위치 제공자 오류 시 이전 속도를 지우며, 새 신호가 오면 다시 표시

## 개발 실행

```bash
npm install
npx expo start
```

- 안드로이드: `npx expo run:android`
- 웹 로컬: `npx expo start --web`
- 웹 정적 빌드: `npx expo export --platform web --output-dir web-dist`

## 테스트

```bash
npm test
npx tsc --noEmit
```

웹 짧은 화면·키보드 포커스 검증(Playwright 필요):

```bash
npx expo export --platform web --output-dir web-dist
GPS_TEST_WEB=web-dist node tests/browser-short-viewport.mjs
```

## 참고

가속도 센서만으로도 속도를 “추정”할 수는 있지만, 적분 오차가 빨리 쌓여 실사용 속도계로는 부적합합니다. 이 앱은 GPS `coords.speed`를 사용합니다.
