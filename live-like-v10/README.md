# Live like V10

루틴은 작은 것부터. 나만 쓰는 홈트 습관 웹앱(PWA)이에요.

## 아이폰에 설치하는 방법 (무료, GitHub Pages)

아이폰에서 쓰려면 이 폴더를 인터넷 주소(https)에 올려야 해요. GitHub Pages를 쓰면 무료예요.

1. https://github.com 에서 계정을 만들어요.
2. 오른쪽 위 **+** → **New repository**를 눌러요.
   - Repository name: `live-like-v10`
   - **Public**을 선택하고 **Create repository**를 눌러요.
   - 코드만 공개되고, 운동 기록은 휴대폰 안에만 있어서 공개되지 않아요.
3. 만들어진 페이지에서 **uploading an existing file**을 눌러요.
4. 이 폴더 안의 파일과 폴더(`index.html`, `sw.js`, `manifest.webmanifest`, `css`, `js`, `icons`)를 전부 끌어다 놓고 **Commit changes**를 눌러요.
5. 저장소의 **Settings** → **Pages**로 가요.
   - Source: **Deploy from a branch**
   - Branch: **main**, 폴더 **/ (root)**를 고르고 **Save**를 눌러요.
6. 1~2분 기다리면 `https://<내아이디>.github.io/live-like-v10/` 주소가 생겨요.
7. 아이폰 **사파리**로 그 주소를 열고 **공유 버튼** → **홈 화면에 추가**를 눌러요.

## 알아둘 점

- 기록은 아이폰 안에만 저장돼요. 홈 화면 앱과 사파리는 기록을 따로 저장하니, 꼭 홈 화면 아이콘으로 쓰세요.
- 설정 → **백업 파일 내보내기**로 가끔 iCloud Drive에 백업해 두세요.
- 앱을 수정했다면 `sw.js`의 `CACHE` 버전 숫자를 올린 뒤 다시 업로드하세요. 새 버전은 앱을 두 번째로 열 때 반영돼요.
- 내 PC에서 미리 보기: 이 폴더에서 `python -m http.server 5180`을 실행하고 http://localhost:5180 을 열면 돼요.
