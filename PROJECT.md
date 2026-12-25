# Омут предсказаний — описание проекта

Новогоднее веб-приложение-«предсказание». Пользователь проходит ритуал (знакомство →
чаша-Омут → погружение → выбор символов → предсказание) в стилистике **Гарри Поттера**.
Работает как самостоятельная страница и как **iframe** (встраивается в чужой сайт).

- **Живая версия:** https://esoteric-puzzles.github.io/new-year-wishes/
- **Репозиторий:** `git@github.com:esoteric-puzzles/new-year-wishes.git` (ветка `main`, деплой в `gh-pages`)
- **Стек:** Angular 17 (standalone, signals, OnPush), TypeScript, SCSS, WebGL, Node 18/20.

> Этот файл — «карта» проекта для людей и агентов. Ниже: что уже сделано, какими
> технологиями, где грабли и как всё пересобрать/передеплоить.

---

## 1. Пользовательский флоу (Harry Potter)

Все состояния живут в `src/app/app.component.ts` (сигналы) и переключаются по таймерам:

| Шаг | Что на экране | Компонент | Тайминги |
|-----|---------------|-----------|----------|
| 1 | Интро: баннер «ОМУТ ПРЕДСКАЗАНИЙ», текст, картинка ведьмы, кнопка «НАЧАТЬ РИТУАЛ» | `intro/` | — |
| 2 | Омут: плашка-инструкция, чаша с живыми чернилами (WebGL), кнопка «ПОГРУЗИТЬСЯ В ОМУТ» | `omut-bowl/` | кнопка появляется через `BOWL_REVEAL_MS = 1350мс` |
| 3 | «Погружение»: чернила заливают весь экран (масштаб чаши), затем экран гаснет | `omut-bowl/` (`diving`) | задержка `250мс`, заливка `DIVE_MS = 1900мс`, кроссфейд `BALL_FADE_MS = 800мс` |
| 4 | Выбор символов: 20 медальонов (16 на телефоне), полная перетасовка, blurhash-плейсхолдеры, кнопка неактивна пока ничего не выбрано | `symbol-picker/` | кроссфейд `SYMBOLS_FADE_MS = 700мс` |
| 5 | Предсказание: текст из Google-таблицы + картинка из локального пула | `wish-result/` | `FADE_IN 500ms`, `SLIDE_IN_UP 600ms` |

Ключевые детали:
- **Символы** (`symbol-picker.component.ts`): всего `TOTAL_SYMBOLS = 100`, показываем
  `GRID_SYMBOLS = 20` (5×4) на широком экране и `GRID_SYMBOLS_MOBILE = 16` (4×4) на телефоне
  (`window.innerWidth <= 560`). Каждый раз — **полная перетасовка** (Fisher–Yates на crypto).
  Выбор = только **золотое свечение** (`drop-shadow`), без кольца/кружка (кольцо выглядело
  смещённым). Кнопка «предсказать» серая, пока не выбран хотя бы один символ.
- **Омут** (`omut-bowl.component.ts`): анимированные «чернила» — фрагментный шейдер WebGL
  (fbm-шум, 4 октавы), поверх — PNG/webp чаши с прозрачным отверстием. На каждый монтаж
  берётся свежий crypto-seed, смешанный с текущим небом (`SkyService`), поэтому структура
  тумана реально новая, а не просто сдвинутая. Останавливается при `visibilitychange`.
- **Интро** центрируется по вертикали, размеры через `clamp()`.

---

## 2. Архитектура кода

```
src/app/
  app.component.ts/.html/.scss   — машина состояний флоу, префетч, iframe-мост
  services/
    wish.service.ts              — генерация предсказания, пул картинок, blurhash/размеры
    sky.service.ts               — «небо» + PRNG (см. §3)
    data-loader.service.ts       — загрузка текстов из Google-таблицы
  components/
    intro/                       — первый экран
    omut-bowl/                   — чаша + WebGL-чернила + погружение
    symbol-picker/               — экран выбора символов
    wish-result/                 — экран предсказания
  blurhash-image/                — компонент-плейсхолдер (blurhash → картинка)
  shared/constants.ts            — MODES, FOLDERS, VISIBLE_MODES, ASSETS, тайминги
  utils/google-sheets-parser.utils.ts
```

**Данные.** Тексты предсказаний берутся из Google-таблицы
(`data-loader.service.ts`, `sheetId = 11aiY7cf_RqnCpWvdxxNBg6fzpBz7RWRPgJgI8o9u7ds`),
через `gviz/tq?sheet=<Mode>`. Имена листов = имена режимов (`Oracle`, `MaxFrei`, `HarryPotter`).
Картинки — локальные (см. §5).

**iframe-интеграция.** Приложение постит в родителя `{ iframeHeight }` (через `ResizeObserver`)
и слушает `setWish` / `scrollToTop`. На мобиле скроллит родителя наверх, когда предсказание
реально показано.

**Загрузка картинок.** Каждый экран грузит своё, фон не конкурирует с главным экраном:
1. **Главный экран** — заголовок, картинка и кнопка (`<link rel="preload">` в `index.html`,
   не ждут Google-таблицу) и фон страницы. Когда всё это загрузилось — тихо греется арт чаши
   (`BOWL_ARTWORK`, ~280 КБ), чтобы она открылась без задержки.
2. **Чаша** — по нажатию «НАЧАТЬ РИТУАЛ» выбираются символы этого ритуала (`drawSymbols()`)
   и начинают грузиться **только они** (20, на телефоне 16) вместе с табличкой и кнопкой экрана
   символов, по 6 параллельно. Остальные медальоны не скачиваются. Набор каждый раз новый.

На событие `load` опираться нельзя: оно срабатывает до ответа таблицы, то есть раньше, чем
появляются картинки главного экрана. Префетч пропускается, если `navigator.connection.saveData`.

---

## 3. «Звёзды влияют на рандом» (`sky.service.ts`)

Задача была: предсказание **случайно**, но чтобы «звёзды как-то влияли».

- `astronomy-engine` читает положение/фазу Луны и звёздное время → `SkyReading`
  (долгота/широта Луны, фаза, знак зодиака, `hash` — отпечаток через FNV-1a по битам чисел).
- PRNG — **sfc32**, засеянный `crypto.getRandomValues()` **XOR** с отпечатком неба.
  То есть результат случайный (crypto), но «под этим небом».
- `pickIndex(count, reading)` выбирает индекс с **полосой вероятности**, центр которой —
  положение Луны: вес `w = 0.15 + 0.85·(1 − 2d)²`, где `d` — круговое расстояние.
  Пик в центре, но конкретный выбор всё равно случаен.
- Тот же seed смешивается в WebGL-шейдер Омута — туман «нарисован под этим небом».

---

## 4. Режимы

Три режима (`MODES`): `Oracle` (папка `wishes`), `MaxFrei` (папка `max-freu`),
`HarryPotter` (папка `harry-potter`).

- **Виден только Гарри Поттер:** `VISIBLE_MODES = [MODES.HARRY_POTTER]` в `shared/constants.ts`.
  Код и данные остальных режимов сохранены, но скрыты (`isModeVisible(...)` в интро).
- **Арт Oracle и MaxFrei удалён из текущей ветки** (см. §5). Возврат — из истории git
  (`git checkout 93c1bd5 -- src/assets/images/wishes src/assets/images/max-freu`).
- Кнопки в `ASSETS` (`ORACLE_INTRO_IMG`, `MAX_FREI_INTRO_IMG`) указывают на удалённые пути —
  это ок, т.к. блоки скрыты и не грузятся.

---

## 5. Ассеты и пайплайн изображений (главное про сжатие)

### Что где лежит

```
src/assets/images/
  harry-potter/1..49.png + webp/*.webp      # 48 предсказаний (кадры)
  backgrounds/1..16.png + webp/*.webp       # фоны (выбирается случайно в index.html)
  symbols/1..100.png + webp/*.webp          # 100 медальонов
  button/{ritual,dive,omut-button,hp-button}.webp   # кнопки (webp рядом)
  omut/{bowl,instruction}.webp              # чаша + плашка (webp рядом)
  frame/webp/*.webp                          # НЕ используется (см. §7)
  icon/webp/snitch.webp                      # спиннер загрузки
  title.webp / wish-title.webp / symbols-title.webp # заголовки (webp рядом)
  symbols-plaque.webp                        # табличка экрана символов, 1200px (symbols-title.webp больше не используется)
  intro.webp                                 # картинка главного экрана: копия harry-potter/webp/1.webp, 960px, q75
src/assets/blurhash.json    # 148 blurhash-плейсхолдеров (48 HP + 100 символов)
src/assets/image-data.json  # списки номеров картинок по папкам
```

### Ключевое решение: **в ветке только webp, оригиналы — в истории git**

- Исходные `*.png`/`*.jpg` из `src/assets/images/**` **удалены из ветки** (232 МБ), но
  **остались в git-истории**. Приложение их и не использовало — только webp.
- `angular.json` копирует в сборку **только** webp + шрифты + json:
  ```json
  "assets": [
    "src/favicon.ico",
    { "glob": "**/*.webp", "input": "src/assets", "output": "assets" },
    { "glob": "**/*.{json,svg,ttf,otf,woff,woff2,ico}", "input": "src/assets", "output": "assets" }
  ]
  ```
- `index.html` грузит фон только в webp (png-фолбэк убран, файлов больше нет).

### Сжатие (что и чем)

| Инструмент | Роль |
|---|---|
| `cwebp` (`cwebp-bin`) | PNG/JPG → webp, `-q`, `-alpha_q`, `-m 6` |
| `dwebp` (рядом с cwebp) | webp → временный png (т.к. `canvas` webp **не умеет**) |
| `sips` (macOS) | ресайз (`--resampleWidth`) и транскод JPEG→PNG |
| `canvas` + `blurhash` | генерация blurhash-плейсхолдеров |
| `pngquant-bin` | есть в зависимостях (палитра 256 цветов), сейчас не используется в основном пути |

**`optimize-images.js`** — перекодирует webp под реальный размер показа (ресайз + качество):

| Папка | Ширина | q | Итог |
|---|---|---|---|
| harry-potter | 1100px | 84 | |
| backgrounds | 1920px | 82 | |
| symbols | 170px | 86 (alpha 100) | |
| frame | 1000px | 88 | |
| icon | 320px | 88 | |
| button | 1000px | 88 | |
| omut | 1200px | 86 | |
| title / wish-title / symbols-title | 1400px | 88 | |

Результат: **webp 29.2 МБ → 13.2 МБ (−55%)**, прод-сборка **38 МБ → 21 МБ**.
Пример: `harry-potter/3.webp` **2.1 МБ → 322 КБ** (был кадр 2560×1920, показывается ~600px).
Визуально на сайте разницы нет.

### Скрипты (в `package.json`)

| Скрипт | Что делает |
|---|---|
| `npm run optimize:all` | полный пайплайн: webp → blurhash → список (добавляет только новое) |
| `npm run optimize:all:force` | то же, но пересобирает всё заново |
| `npm run convert:webp` | PNG/JPG → webp (`convert-to-webp.js`) |
| `npm run generate:blurhash` | blurhash-плейсхолдеры (`generate-blurhash.js`) |
| `npm run generate:list` | `image-data.json` (`generate-image-list.js`) |
| `npm run deploy` | сборка + публикация в `gh-pages` (`deploy.js`) |
| `npm run smash` | `git push origin main` + `deploy` |

**Важно:** после удаления оригиналов пайплайн научен работать **от webp**:
- `generate-blurhash.js` читает png/jpg, а если их нет — webp из папки и подпапки `webp/`,
  декодируя их через `dwebp` во временный png;
- `generate-image-list.js` тоже смотрит в подпапку `webp/`.

### Как вернуть оригиналы

```bash
git checkout 93c1bd5 -- src/assets/images     # вернуть все исходники
```

---

## 6. Сборка и деплой

- **Сборка:** `npm run build` (в `dist/newyear-wishes`). Для проверки прод-сборки локально
  нужен правильный base-href:
  `npx ng build --configuration production --base-href=/new-year-wishes/`
  (обычная сборка даёт base `/` и на хостинге в подпапке всё 404).
- **Деплой:** `npm run deploy` → `deploy.js`. Он собирает прод, копирует `index.html`→`404.html`,
  кладёт `.nojekyll` и **пушем из временного репозитория** публикует `dist` прямо в `gh-pages`.
- **Почему не `ng deploy`:** `angular-cli-ghpages` перед пушем **клонирует весь репозиторий**
  (а `.git` тут ~935 МБ) → висит 10+ минут. `deploy.js` делает то же за ~30 c.
- **Живой сайт:** GitHub Pages обновляется ~1–2 мин, обновлять с ⌘⇧R.

---

## 7. Грабли и известные особенности

- **`.git` ~935 МБ** — в истории лежит весь удалённый арт (это ожидаемо, удалять историю не стали).
- **`canvas` не читает webp** — отсюда `dwebp` в пайплайне blurhash.
- **Node 18/20 обязателен** — на новых версиях не собирается нативная зависимость `canvas`.
- **`frame/` (~532 КБ) не используется**: константы `ASSETS.FRAME/FRAME_SNITCH/FRAME_STAR`
  объявлены, но нигде не применяются. Можно удалить.
- **Шрифт `ravenwing.otf` дублируется**: `assets/fonts` (2.1 МБ) и `media/` (1.4 МБ, кладёт вебпак).
  ~2–3 МБ можно сэкономить.
- **Префетч символов** нужен, чтобы не мелькал blurhash при быстром прохождении флоу;
  запускается на экране чаши (см. §2).
- **Тестирование рендера:** headless Brave
  (`--headless=new --enable-unsafe-swiftshader --use-gl=angle --use-angle=swiftshader`)
  + CDP. `qlmanage` (Quick Look) ненадёжен для `border-image`/`mask`/`clip-path`.
- **Тесты:** Karma/Jasmine, `npm test`; пример — `src/app/services/wish.service.spec.ts`.

---

## 8. Возможные следующие шаги

- Убрать неиспользуемый `frame/` и дубль шрифта `ravenwing.otf` (~3 МБ).
- Пережать оставшиеся тяжёлые webp (сейчас самый большой — `harry-potter/webp/3.webp` ~322 КБ).
- (опц.) удалить скрытые режимы Oracle/MaxFrei из кода, если решим, что они не вернутся.
