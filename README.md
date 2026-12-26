# AnatoDrill

[Open AnatoDrill](https://satorumuro.github.io/anatodrill/)

[Start the 10-question Challenge](https://satorumuro.github.io/anatodrill/?challenge=10)

AnatoDrill is a browser-based self-study app for memorizing anatomy terminology with focused 10/20-question drills, weak-item and unlearned-item practice, filtered randomized drills, spaced repetition reviews, image-based questions, classroom tests, local backup, and PDF certificate generation. Drill, review, and test choices can be displayed in Japanese/English/Latin together, Japanese only, English only, or Latin only.

### 画面と選択肢の言語

- 全ページの上部で「日本語」「English」を選べます。手動で選んだ言語はブラウザに保存します。リンクに `lang=en` または `lang=ja` がある場合は、その指定を優先して開きます。
- [Home](https://satorumuro.github.io/anatodrill/?lang=en)、[10-Question Challenge](https://satorumuro.github.io/anatodrill/?challenge=10&lang=en)、[Custom drills](https://satorumuro.github.io/anatodrill/?view=drill&lang=en)、[Today’s review](https://satorumuro.github.io/anatodrill/?view=review&lang=en)、[Study plates](https://satorumuro.github.io/anatodrill/?view=plates&lang=en)、[Question list](https://satorumuro.github.io/anatodrill/?view=questions&lang=en)、[History](https://satorumuro.github.io/anatodrill/?view=history&lang=en)、[Backup](https://satorumuro.github.io/anatodrill/?view=backup&lang=en)、[Class test](https://satorumuro.github.io/anatodrill/?view=test&lang=en)、[Teacher tools](https://satorumuro.github.io/anatodrill/?teacher=1&lang=en)、[Image credits](https://satorumuro.github.io/anatodrill/?view=credits&lang=en) は日英両対応です。
- 10問Challengeの「自動」とカスタムドリルの初期値は、日本語画面では3言語併記、英語画面では英語のみです。カスタムドリルでは画面を切り替えても選択肢の言語は変わりません。苦手・未学習は選択肢の言語ごとに判定し、今日の復習は学習時の言語で出題します。Challengeのランキングは日英共通です。
- 図版名の英訳は `src/lib/plateTitles.en.ts` に日本語の図版名をキーとして登録します。図版学習の英語表示では、番号を選ぶと英名・ラテン名と該当する設問の英語解説が表示されます。問題一覧では表示言語にかかわらず、日英の図版名、設問、解説のほか、日本語・英語・ラテン語の正答用語で検索できます。
- 画像クレジットでは、図版名の英訳を図版学習と共用し、改変内容の英訳を `src/lib/imageCredits.en.ts` に文単位で登録します。出典、作者、ライセンス、参照先のURLは原文を保持します。編集者モードも日英両対応で、表示言語を変更しても下書きや一括更新ファイルの内容は変わりません。
- 学習記録では、画面の言語を切り替えてもグラフで選択した日付を維持します。合格証PDFと解答記録は発行時の表示言語で作成します。氏名・学籍番号・選択した解答と正答は受験時の記録を使い、JSON・CSVの形式も維持します。バックアップのJSONは日英共通です。復元するとブラウザ内の学習データが置き換わり、画面の言語設定はそのまま残ります。
- 授業用テストと教員用ツールを英語で開くと、選択肢の初期値は英語です。英語画面で作成した配布用URLとQRコードには `lang=en` が付きます。表示言語を変えても課題コード、教員指定の選択肢の言語、合格基準、出題順は変わりません。教員は日本語・英語の合格証を一括で照合でき、Excelの見出しと判定は出力時の表示言語に従います。
- 個別の設問は `src/lib/challengePrompts.en.ts`、解説は `src/lib/challengeNotes.en.ts` に日本語原文をキーとして英訳を登録します。同じ文は共用できます。番号のみの定型設問は自動変換し、語名対応だけの解説は英名・ラテン名で示します。英語の解説は図の読み方や位置関係を中心に簡潔にまとめています。
- 新しい問題や文言の変更は `npm run build:data` の後、`npx playwright test tests/challenge-language.spec.ts tests/language.spec.ts tests/plates-language.spec.ts tests/history-language.spec.ts tests/school-language.spec.ts tests/credits-language.spec.ts` で確認できます。訳の抜けや英語の選択肢の重複があると問題IDが表示されます。

## Tech Stack

- React
- Vite
- TypeScript
- CSS
- localStorage persistence
- jsPDF certificate generation
- Playwright responsive UI regression tests

Studying and saving progress work in the browser. No learner account is required. There are two separate Apps Script deployments, one for voluntary question reports and one for the weekly Challenge leaderboard.

### Illustrated questions

The learner question bank contains only illustrated items. Challenge, practice, review, browsing and classroom tests use the same generated bank. The build still reads the original text-only CSV records and retains their vocabulary. Existing text progress and previous tests remain in History and in backup files. The home screen and active review queue use image progress.

- 今日の復習は、解答済みで復習日が今日以前の用語だけを対象にします。ホームの件数は全形式の合計です。学習した選択肢の言語形式ごとに、用語につき1問を出題します。同じ用語・言語形式で前回解答した図版を記録し、別の図版があればそちらを優先します。図版が1枚の用語も復習できます。前回の図版はバックアップにも含まれます。図版の記録がない従来の履歴では、初回はランダムに出題します。
- カスタムドリルの「問題数・出題方式」で、10問・20問・すべて・苦手10問・未学習10問を選べます。出題方式を切り替えても、選んだレベル・表示言語・部位・構造カテゴリ・問題形式は維持されます。未学習10問は、選んだ表示言語でまだ解答していない用語から最大10問を出題します。
- 苦手10問は、解答済みで誤答歴があるか連続正解が2回未満の用語から、習熟済み（同じ形式で4回以上連続正解）を除いて最大10問出題します。習熟後も復習日は設定され、再び間違えると苦手の候補に戻ります。

### 用語レベルの運用

- 用語IDごとの分類を `content/csv/term_levels.csv` で管理します。2026年12月24日現在、監修表の6,844語、第12回の新規15語、第13回の「肋間静脈」（中級）、第14回の「臍」（初級）の計6,861語が「承認済」です。第13回の選択肢専用の新規9語は「仮分類」です。OCR断片等の798件は「対象外」です。
- 新しいIDには `termId,japanese,level,review` を1行追加します。level は 初級・中級・上級 のいずれか、review は 仮分類 または 承認済 です。仮分類も出題されます。既存の用語を別図に追加するときは同じIDを使います。語名を修正するときは分類表の日本語も合わせて更新します。
- 対象外の辞書断片は level と review の両方を「対象外」とします。分類漏れ、重複、用語ID・日本語の不一致、対象外の語を正答または選択肢に使った場合は `npm run build:data` が失敗します。開発・本番ビルドでもCSVから再生成します。
- 各問題は正答の用語レベルに属します。誤答選択肢には他のレベルの語が含まれる場合があります。10問Challenge は初回は初級で、どのレベルも最初から選べます。全レベルは3区分を合わせた母集団です。ドリルとテストは複数選択できます。習熟度と復習履歴は従来どおり用語・言語・出題形式単位です。
- 新しい課題コードでは L0 が全レベル、L1・L2・L4 がそれぞれ初級・中級・上級を表し、複数選択時は数値を合計します。旧コード C（基本編）と F（発展編）は従来の条件・表題を維持します。

### Teacher tools

1. Open [Create assignment](https://satorumuro.github.io/anatodrill/?teacher=1&lang=en). Choose the level, regions, categories, answer language, question count and pass percentage. Check the candidate pool, then create a URL and QR code. Keep the distributed URL so you can compare submissions against it.
2. The student link encodes the settings and an assignment identifier. Every attempt draws a fresh sample of eligible questions. The minimum number correct is the requested percentage rounded up to a whole question. An invalid code or an insufficient pool stops the attempt. Students submit the PDF through the class's usual channel.
3. Open [Review certificates](https://satorumuro.github.io/anatodrill/?teacher=collect&lang=en). Optionally paste the original assignment URL, then select or drop the PDFs. Export the full list and available response details to an Excel workbook before leaving. The collector processes files locally, without uploading or retaining them.
4. Check flagged rows against the submitted files. Shared certificate IDs, identical question sequences and identical responses can all result from legitimate resubmissions or chance. Neither the links nor the PDFs authenticate the participant. The reader expects the original AnatoDrill PDF layout and a consistent ID on every page. Scanned images and older layouts may be unreadable. Summaries with no response sheet are flagged.

### Sharing a Challenge

Only a completed 10-question Challenge offers social sharing. “Share with image” passes the previewed PNG and caption to the device share sheet. The learner chooses the app, which may omit the caption. If file sharing is unavailable or fails, the image downloads for manual attachment. Cancelling the sheet triggers no download. Separate controls save the PNG or copy the text. Instagram and Facebook also offer device sharing with a manual fallback. The text-only X and Threads shortcuts open a draft with the score and a direct Challenge link. The card and text use only the score, difficulty and interface language. They never include a test attempt, learner name, student ID or leaderboard nickname.

### Weekly Challenge leaderboard

The existing 10-question Challenge draws ten different terms at random on each run. The tenth answer records a completion once. Partial runs, the review of missed answers, regular drills and tests have no effect on the leaderboard. A correct answer is worth one point. Equal totals share a rank and the next rank skips tied entries. The week starts Monday at 00:00 in Japan.

Weekly totals, participation and rankings are separate for each Challenge level. The current receiver uses one ledger. The client adds an explicit prefix (初級・, 中級・, 上級・ or 混合・) to a nickname of up to nine characters, uses a different opt-in credential per board, filters public entries and recalculates tied ranks. No receiver redeployment is needed. The dashboard and standings show only the selected level. Unprefixed entries and local runs without a level are excluded. Previous enrollment does not carry over.

The home page and result screen show local weekly totals even without participation. The public top three are read without an account or submission. Participants choose a nickname, review what will be published, and opt in. Joining from a result includes that run. Joining from Home starts with the next completion. Past private runs stay private. Participation continues across weeks until withdrawn. Use the same browser to withdraw before clearing site data. The separate weekly keys, including the random participant credential and pending submissions, are excluded from study backups.

1. In a dedicated Apps Script project, paste `ranking/Code.gs` and run `setup` once. It creates a private spreadsheet and stores its ID in script properties. Never share the spreadsheet or set a sheet ID in Vite.
2. Deploy as a versioned web app running as the owner with anonymous access. Configure the public /exec URL as `VITE_RANKING_URL`. Keep it separate from `VITE_REPORT_URL`. Without the ranking URL only local weekly totals are displayed.
3. Validate with `node --test ranking/receiver.test.mjs`, build with `npm run build` and run `npm run test:ui`. The ranking tests intercept the network. For live checks use a test nickname, confirm that a score appears once and withdraw it before launch.
4. Entries are aggregated from a private ledger. Each completion has a random ID, an integer score out of ten, the week, a display name and a browser credential. Only a weekly digest of the credential is stored on the server. The public list contains the nickname, correct count, run count and rank. Accuracy is computed from the counts. Withdrawal clears the nickname and results, with a revocation marker to reject pending submissions. Previous week rows are cleared on the first current-week request. Unconfirmed local submissions are retried with the same ID during that week only.
5. This is an informal, self-reported activity board. There is no proof of identity or server-side exam proctoring. Multiple browsers can represent one person, and scores can be fabricated. Monitor usage and Apps Script quotas. To moderate an entry in the private weekly sheet, replace its first run ID with `left`, clear its name and score and remove any other rows with the same digest. The public read cache lasts at most 20 seconds.

### Question reports

After answering a drill, challenge, review or preview question, learners can flag a problem without changing their score. The classroom test omits the link. The form sends a reason, optional comment, question and label details, displayed choices in order, selected answer, language, build revision and a per-submission UUID. It never reads learning history or participant details. Handwritten comments are untrusted input.

1. Use a private Google spreadsheet with a tab named `報告一覧`, the header row in `reporting/Code.gs`, and the Tokyo time zone. Keep column F for editorial notes. Access to the sheet stays restricted to reviewers.
2. In a private Apps Script project, paste the receiver and replace its spreadsheet ID placeholder there only. Deploy a versioned web app that runs as the owner and accepts anonymous POSTs. The receiver only appends reports, limits bursts, and rejects unexpected fields. Monitor quotas since a public URL can receive unsolicited traffic.
3. Configure only the public `https://script.google.com/macros/s/…/exec` URL as `VITE_REPORT_URL` at build time. Without an endpoint the feature is hidden. The URL is public, so never use a secret in it. Run `npm run build:data` and `node --test reporting/receiver.test.mjs`. Build with a dummy Apps Script URL to run the intercepted UI tests offline.
4. Before release, test from a browser with no Google login, check the receipt ID against column S and retry the same payload to confirm it is recorded once. The browser requires a matching acknowledgement, including after redirects.

## Local Development

```bash
npm install
npm run dev
```

Because Vite is configured with `base: "/anatodrill/"`, open the dev server at:

```text
http://localhost:5173/anatodrill/
```

## Build

```bash
npm run build
npm run test:ui
```

The static output is generated in `dist/`.

## Data Validation

Validate local data before building or deploying:

```bash
npm run validate:data
```

The validator checks term references, three-language completeness for quiz terms, choice references, known whole-part or generic-specific choice conflicts, test set IDs, image IDs, image files under `public/`, image-suggestion data, numbered image target labels, one-to-one coverage between image labels and numbered questions, duplicate label use, and whether each active test set has at least one question.

## CSV Content Pipeline

Source content can be edited as UTF-8 CSV files under `content/csv/`:

- `content/csv/terms.csv`
- `content/csv/term_levels.csv`
- `content/csv/questions.csv`
- `content/csv/images.csv`
- `content/csv/image_labels.csv`
- `content/csv/image_suggestions.csv`
- `content/csv/test_sets.csv`

Generate runtime JSON data from CSV:

```bash
npm run build:data
```

Then validate and build:

```bash
npm run validate:data
npm run build
```

Use pipe-separated IDs for array-like fields. For example, `choices` in `questions.csv` uses `term_a|term_b|term_c|term_d`, and a term that belongs to multiple test sets can use `test_a|test_b` in `terms.csv`.

The CSV build script is development-only. The deployed browser app still imports static JSON files and does not parse CSV at runtime. The script uses a built-in CSV parser, so no extra CSV parsing dependency is required.

Every valid row in `image_labels.csv` automatically becomes one `image_number_mcq` unless an authored question already uses the same image/label pair. Generated choices prefer other structures on the same plate, and numbered questions are routed to head/neck, upper limb, lower limb, trunk, or muscle test sets from the answer term metadata.

Use `content/csv/core_plate_labels.csv` for reviewed plates that depend on the vocabulary added by `core_practice.csv`. Register the image in `images.csv`, then enter each label once in the core plate file with its normalized coordinates, Japanese name, test set, three pipe-separated distractor IDs and explanation. The optional final `scope` field defaults to `core`. Use `all` for a term available only in the full question pool. The build checks this field against the term’s core status. These questions use the plate's region in drill filters. The original text questions remain in the source CSV files and their progress records stay in backups.

More authoring details are in `docs/content-authoring.md`.

After editing CSV content, a typical local review workflow is:

```bash
npm run build:data
npm run validate:data
npm run build
npm run dev
```

Use the `問題一覧` link at the bottom of Home (`?view=questions`) to review every generated question without randomization. If an image does not appear in Drill mode, first check whether the question and image appear correctly in `問題一覧`; it shows image previews, references, choices, explanations, and browser-side diagnostics.

## GitHub Pages Deployment

This project is configured for the repository name `anatodrill` and the public URL:

```text
https://SatoruMuro.github.io/anatodrill/
```

Vite uses `base: "/anatodrill/"`, so all built asset URLs are compatible with GitHub Pages under that repository path.

1. Create a GitHub repository named `anatodrill`.
2. Push this project to the repository's `main` branch.
3. In the GitHub repository, open `Settings > Pages`.
4. Set `Source` to `GitHub Actions`.
5. Pushes to `main` will run `.github/workflows/deploy.yml` and publish the built `dist/` directory.

The published URL should be:

```text
https://SatoruMuro.github.io/anatodrill/
```

The social-media-friendly 10-question Challenge can be opened directly at:

```text
https://SatoruMuro.github.io/anatodrill/?challenge=10
```

Editor-only tools can be opened online with the hidden query-string URL:

```text
https://SatoruMuro.github.io/anatodrill/?dev=1
```

The editor page has no password gate. Anyone who knows the hidden `?dev=1` URL can open it, so do not place private source material or secrets in the deployed app. The editor has no access to the private report log.

The deployment workflow runs build/data validation plus Playwright checks at iPhone, tablet, and desktop viewports before publishing.

```bash
npm ci
npm run build:data
npm run validate:data
npm run build
npm run test:ui
```

The GitHub Actions workflow is:

```yaml
name: Deploy GitHub Pages

on:
  push:
    branches: [main]

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm run build:data
      - run: npm run validate:data
      - run: npm run build
      - run: npx playwright install --with-deps chromium
      - run: npm run test:ui
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist

  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    needs: build
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

## Data Files

Local JSON data lives in:

- `src/data/terms.json`
- `src/data/questions.json`
- `src/data/images.json`
- `src/data/testSets.json`

Image assets live in:

- `public/images/`

Image-based questions should reference `imageId`, not a raw file path. The `imageId` must exist in `src/data/images.json`, which stores title, source, author, edition/year, license, source URL, modification status, and modification description for every image used by the app.

The active multiple-choice question types are `image_label_mcq`, `image_number_mcq`, and `single_image_mcq`. The build excludes archived `text_mcq` records from the published bank. Use `single_image_mcq` for one isolated structure image, such as a bone, organ, specimen, histology image, or structure photo. If its CSV `prompt` field is blank, the app asks `この構造物はどれか。`.

Reusable numbered image plates are also defined in `images.json`. A plate uses the same image metadata plus a `labels` array:

```json
{
  "label": "1",
  "termId": "clavicle",
  "x": 0.27,
  "y": 0.24,
  "note": "Horizontal bone at the anterior shoulder girdle."
}
```

The `x` and `y` coordinates are normalized `0` to `1` positions from the top-left corner of the image. The app overlays numbered markers at those positions for image plate study and `image_number_mcq` questions.

Supported source types are:

- `placeholder`
- `gray_anatomy`
- `openstax`
- `wikimedia_commons`
- `other`

For public-domain Gray's Anatomy plates, use metadata like:

```json
{
  "source": "Gray, Henry. Anatomy of the Human Body, 20th U.S. edition, 1918.",
  "sourceType": "gray_anatomy",
  "author": "Henry Vandyke Carter",
  "editionYear": "1918",
  "license": "Public domain",
  "sourceUrl": "https://...",
  "modified": true,
  "modificationDescription": "Added arrow/label/highlight for quiz use."
}
```

Do not add copyrighted textbook images unless the project has explicit permission and records the license in `images.json`.

Gray single-structure files under `public/images/gray/single/` are used for `single_image_mcq` questions. Gray plate files under `public/images/gray/plates/` should be registered with credits first. Adding valid numbered markers to `image_labels.csv` generates the corresponding `image_number_mcq` questions during `npm run build:data`.

## Tests And Results

The default classroom test (授業用テスト) draws 30 questions at random from every illustrated question that supports the selected Japanese, English, Latin, or trilingual answer mode. The setup screen shows the full eligible pool size. If fewer than 30 questions are eligible, AnatoDrill uses all available questions. The passing score is 80%.

Regional test-set metadata remains in the generated data for internal question organization and compatibility with older test history, but it does not limit the current test pool.

Completed test attempts store the scope ID or assignment code, Japanese title, version, passing score, completion time, duration, score, pass/fail result, certificate ID, and app version. After a test, users can download:

- PDF certificate, only when passing
- JSON result record
- CSV result record

Certificates and answer sheets use the interface language at download time. Reissuing a PDF in a different language preserves the certificate ID, student details and actual answers. The collector accepts both languages together. It retains the printed data and uses the teacher’s interface language for the workbook headings and review notes.

The certificate shows the participant, score, scope, language, date, duration and pass threshold. Every page carries the same certificate ID. New attempts include a response sheet in question order, with the prompt or plate and label, the selected response, the correct answer and the grading decision. The browser saves a snapshot with the attempt so PDFs can be regenerated from history or a restored backup even if the question bank changes. Older attempts without individual answers produce only a summary. The PDF is a browser-generated study record. Its ID is a reference for matching pages and does not authenticate the document.

The full study backup includes the answers. Individual result exports retain the existing summary format. The classroom test has no social sharing controls and sends no attempt data to the leaderboard.

JSON and CSV result exports include:

- `appVersion`
- `certificateId`
- `name`
- `studentId`
- `testSetId`
- `testSetTitleJa`
- `testSetVersion`
- `choiceLanguageMode`
- `choiceLanguageLabel`
- `dateTime`
- `totalQuestions`
- `correctAnswers`
- `scorePercentage`
- `passingScore`
- `pass`
- `durationSeconds`

On 学習記録 (`?view=history`), open the `授業用テストの履歴・書き出し` section. Recent stored attempts show date/time, name, student ID, question scope, score percentage, pass/fail result, and certificate ID. Each stored attempt can be downloaded as JSON or CSV, and passing attempts can also re-download the PDF certificate.

## Learning Data

Home and the top navigation list the same actions in the same order. 学習記録 and バックアップ (`?view=backup`) open separate pages with shortcuts to each other. 学習記録 shows the share of current illustrated answer terms mastered at each difficulty, the last 30 local calendar days of answer counts and the number of mastered terms at the end of each day (today so far). The same term counts once if mastered in any language mode. Its count may decrease after an incorrect answer. Every recorded image answer in Challenge, drills, review and class tests counts, including retries.

The optional `daily` field in v2 learning data contains local YYYY-MM-DD keys with answer counts and mastery snapshots. Days before tracking started are unknown. Days without activity after that have zero answers and retain the previous mastery count. Older backups provide the initial mastery count only. To transfer this data, use バックアップ → JSONを書き出す, move the file privately and choose JSONを読み込む on the other device. Restoring replaces that browser’s study records.

Progress and test attempts are stored in the current browser's `localStorage`. Progress is tracked separately by term, language-choice mode, and text/image modality. Correct answers expand the review interval through 1, 3, 7, 14, and 30 days; a wrong answer resets the item for immediate review. Version 1 progress is migrated conservatively into text records because the old schema did not retain question modality; image progress starts unlearned rather than receiving unsupported mastery. The original v1 key is left untouched. Legacy Japanese/English progress remains preserved as the old bilingual mode. Use the バックアップ screen to export learning data as JSON before clearing browser data or moving to another device.

## Japanese PDF Fonts

Certificate PDFs use local Noto Sans JP font files so Japanese names, Japanese test set names, and Japanese labels render correctly in jsPDF:

- `public/fonts/NotoSansJP-Regular.ttf`
- `public/fonts/NotoSansJP-Bold.ttf`
- `public/fonts/OFL.txt`

At runtime, the app loads these files from the Vite base path, for example:

```text
/anatodrill/fonts/NotoSansJP-Regular.ttf
/anatodrill/fonts/NotoSansJP-Bold.ttf
```

The font ArrayBuffer is converted to base64 in the browser, then registered with jsPDF through `addFileToVFS` and `addFont`. If bold is unavailable, the regular face is used. If the regular face cannot be loaded, the app offers a retry so Japanese names and answers are never silently omitted.

Noto Sans JP is distributed under the SIL Open Font License 1.1. The app does not load external fonts or external font APIs at runtime.
