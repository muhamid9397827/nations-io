# NATIONS.IO — ساحة الأعلام | Flag Arena

لعبة arena سريعة في المتصفح مستوحاة من أسلوب `.io`: تلعب بعلم دولة حقيقي، تجمع الطاقة، تندفع داخل الخصوم لتسرق طاقتهم، ترفع الدرع في اللحظة المناسبة، وتصمد داخل حلبة تتقلص حتى آخر علم.
A fast browser `.io` arena: play as a real national flag, collect energy, dash through rivals to steal their energy, shield at the right moment and outlast everyone inside a shrinking ring.

> **الحالة | Status:** النسخة المطورة منشورة على **https://muhamid9397827.github.io/nations-io/**، وخادم اللعب الجماعي المجاني يعمل على **https://nations-io-92sw.onrender.com/**. تم اختبار جولة جماعية كاملة بين متصفحين مستقلين عبر الإنترنت. تستخدم نسخة GitHub Pages خادم Render تلقائيًا؛ الخادم المجاني قد ينام بعد 15 دقيقة بلا حركة ويستغرق نحو دقيقة للاستيقاظ.
> The developed game is live at **https://muhamid9397827.github.io/nations-io/**, with a free multiplayer server at **https://nations-io-92sw.onrender.com/**. A full online round was tested between two independent browsers. GitHub Pages connects to Render automatically; the free server sleeps after 15 idle minutes and takes about a minute to wake.

---

## العربية

### ما الذي في اللعبة؟

- **47 علمًا وطنيًا** بصيغة SVG حقيقية، بينها **علم سوريا الأخضر بثلاث نجوم حمراء** (`flags/sy.svg`). تُختار الدولة من قائمة قابلة للبحث.
- **سولو سريع:** 12–19 علمًا في الحلبة (أنت + 11–18 خصمًا آليًا).
- **4 مستويات صعوبة:** سهل، عادي، صعب، جنوني. الذكاء الاصطناعي يهاجم، ينسحب، يدافع، يجمع الطاقة، يرفع الدرع، يستخدم الاندفاع، ويتكيّف مع أحداث الجولة.
- **7 تغييرات للجولة (Twists):** فيض الطاقة، شفرات سريعة، حصن، الساعة الذهبية، حلبة ضيقة، عمالقة، موسم الشهب — كل جولة تختلف قواعدها قليلًا.
- **4 أحداث ميدانية عشوائية:** هجمة الذهب، عاصفة الشهب، إمدادات، انهيار الحلبة.
- **4 قوى خاصة:** موجة طاقة (Surge)، أوفردرايف (سرعة واندفاع)، أيجيس (درع إضافي)، مغناطيس (جذب الكريات).
- **حلبة تتقلص تدريجيًا** مع عقوبة استنزاف خارج الحلبة، حتى لا يعتمد الفوز على الحظ فقط.
- **تحكم كامل:** فأرة أو WASD/الأسهم، نقرة/مسافة للاندفاع، E/Shift للدرع، P/Esc للإيقاف المؤقت — وعلى الجوال عصا افتراضية وأزرار لمس.
- **واجهة عربية/إنجليزية** مع تبديل فوري واتجاه RTL/LTR، وضع ملء الشاشة، مؤثرات بصرية وصوتية مولّدة بـ WebAudio (بدون ملفات صوتية).
- **إحصائيات محفوظة محليًا:** الاسم، الدولة، الصعوبة، عدد الجولات، الانتصارات، أفضل مركز، أفضل طاقة.
- **طور الجذب (Attract mode):** معركة آلية تعمل خلف القائمة الرئيسية.

### التحكم

| الإجراء | الكمبيوتر | الجوال |
|---|---|---|
| الحركة | الفأرة (العلم يتبع المؤشر) أو `WASD` / الأسهم | العصا الافتراضية |
| اندفاع (Dash) | نقرة على الساحة أو `Space` | زر «اندفاع» |
| درع (Shield) | `E` أو `Shift` | زر «درع» |
| إيقاف مؤقت | `P` أو `Esc` أو زر الإيقاف | زر الإيقاف |

> الاندفاع يكلّف طاقة ويستطيع سرقة طاقة الخصم عند الاصطدام به. إذا كان الخصم محميًا بدرع، يرتد المهاجم ويخسر تكلفة الاندفاع. الخروج من الحلبة يستنزف الطاقة.

### التشغيل المحلي

يتطلب **Node.js 20 أو أحدث**.

```bash
npm install
npm start          # التشغيل على http://localhost:8080
# أو المنفذ الذي تختاره:
PORT=8080 HOST=127.0.0.1 node server/server.js
```

- `npm start` / `npm run serve` يشغّلان `server/server.js`، ويقدّمان الملفات الثابتة + WebSocket على `/ws` + فحص الصحة `/health` من نفس العنوان.
- على Windows (PowerShell) استخدم `npm.cmd install` و`npm.cmd start` إذا كانت سياسة التنفيذ تمنع `npm.ps1`.
- اللعبة الفردية لا تحتاج أي خادم؛ يمكن فتح `index.html` عبر أي استضافة ثابتة (GitHub Pages مثلًا). اللعب الجماعي فقط يحتاج خادم WebSocket.

### الاختبارات

```bash
npm test
```

يشغّل 24 اختبارًا آليًا (بدون متصفح):

- **`tests/sim.test.mjs` (15):** حتمية المحاكاة بنفس البذرة والمدخلات، إعداد اللاعبين والأعلام، الحركة والاندفاع والدرع، السرقة والارتداد، تقلص الحلبة، الاستنزاف خارجها، الطيار الآلي، نهاية الجولة الفردية والجماعية، ترتيب المراكز، تفوق البوتات الأصعب، استخدام البوتات للقدرات، الأحداث العشوائية، وتأثيرات التغييرات والقوى.
- **`tests/server.test.mjs` (9):** تقديم الملفات و`/health` وحجب المسارات الحساسة، تعطيل الخدمة الثابتة، ترميز البروتوكول، دورة حياة الغرف والتحقق من الأسماء والرموز وصلاحيات المضيف، إرسال اللقطات الأولية والفروقات واستجابة الخادم للمدخلات ورفض انتحال الحالة، نهاية الجولة والترتيب وإعادة اللعب وجولات متعددة، الطيار الآلي عند الانقطاع وترحيل المضيف وتنظيف الغرف، وحدود المعدل والرسائل التالفة والكبيرة.

كما جرى التحقق يدويًا/آليًا في متصفح Chrome حقيقي (Playwright) من: القائمة بالعربية والإنجليزية، تبديل الاتجاه، ملء الشاشة، بدء السولو، الإيقاف المؤقت، الحركة بلوحة المفاتيح، الخروج من الحلبة، شاشة النتيجة وإعادة اللعب، الحفظ بعد التحديث، الجوال (390×844) باللمس والعصا والأزرار، وغرفتين مستقلتين في **متصفحين منفصلين** أكملتا جولة كاملة عبر WebSocket ثم إعادة اللعب ثم مغادرة المضيف واستمرار الضيف. التفاصيل في قسم «سجل التحقق» أسفل.

### اللعب مع الأصدقاء (الوضع الجماعي)

1. شغّل الخادم (محليًا أو على استضافة مجانية) وتأكد أن `/health` يرجع `{ "ok": true }`.
2. من القائمة اختر **«العب مع أصدقائك»** → **إنشاء غرفة**. ستظهر لك:
   - رمز غرفة من 6 أحرف،
   - رابط دعوة بالشكل `https://موقعك/?room=ABCD23` (ويضيف `&server=wss://...` تلقائيًا إذا كان خادم اللعب على نطاق مختلف).
3. أرسل الرمز أو الرابط لصديقك. عند فتح الرابط ينضم تلقائيًا إلى اللوبي بعد فحص الخادم.
4. المضيف فقط يستطيع تفعيل/تعطيل إكمال المقاعد ببوتات (12 مشاركًا إجمالًا افتراضيًا)، بدء الجولة، وإعادة الجميع للغرفة بعد النهاية.
5. أثناء الجولة: **الخادم هو المرجع**. العميل يرسل نوايا حركة/اندفاع/درع فقط، والخادم يحاكي الفيزياء والسرقات والإقصاء والنتيجة بتردد 60 هرتز ويرسل لقطات مختصرة بتردد 20 هرتز. العميل يُداخل الحركة بتأخير 90 مللي ثانية.
6. إذا انقطع لاعب أثناء الجولة يستمر علمه **بالطيار الآلي**؛ وإذا غادر المضيف ينتقل دوره لأول لاعب متبقٍ. عند مغادرة آخر لاعب تُحذف الغرفة.
7. عند نهاية الجولة تظهر النتيجة وترتيب الغرفة، وزر «العودة للغرفة» يعيد الجميع إلى اللوبي لجولة جديدة ببذرة جديدة.

**ملاحظات:**
- يمكن تغيير عنوان الخادم من حقل «عنوان الخادم» داخل نافذة اللعب الجماعي أو عبر `?server=wss://your-server.example/ws`، ويُحفظ في `localStorage` باسم `nations.server`.
- الحد الأدنى لمشاركين: إما لاعبان بشريان، أو لاعب واحد مع تفعيل البوتات. لا يمكن للاعب واحد البدء والبوتات متوقفة.
- لا تضع مفاتيح أو كلمات مرور في الكود؛ الخادم لا يخزّن أي أسرار ولا يحتاج قاعدة بيانات.

### البنية

```text
index.html            واجهة القائمة، HUD، الإيقاف، النتيجة، نافذة اللعب الجماعي
style.css             تنسيق متجاوب (كمبيوتر/جوال) + RTL/LTR
game.js               منطق المتصفح: الملف الشخصي، السولو، الجوال، عميل اللعب الجماعي
flags/*.svg           47 علمًا وطنيًا (بما فيها flags/sy.svg)
js/sim.js             محاكاة مشتركة حتمية: بوتات، تغييرات، قوى، أحداث، تقلص الحلبة
js/render.js          عرض Canvas، كاميرا، جزيئات ومؤثرات
js/audio.js           مؤثرات WebAudio إجرائية
js/i18n.js            نصوص عربية/إنجليزية (213 مفتاحًا لكل لغة)
js/flags.js           قائمة الدول ومسارات الأعلام
js/protocol.js        ثوابت وترميز بروتوكول اللعب الجماعي
js/net.js             عميل WebSocket + دوال عنوان الخادم
server/server.js      خادم HTTP + WebSocket موثوق للغرف (Node + ws)
tests/*.test.mjs      اختبارات node:test للمحاكاة والخادم
render.yaml           وصف نشر مجاني على Render (اختياري)
```

### النشر المجاني والقيود | Free hosting & limits

> **مهم:** GitHub Pages استضافة **ثابتة**؛ لا تستطيع تشغيل WebSocket. لذلك:
> - النشر على GitHub Pages يجعل **السولو والقائمة** يعملان لكل الزوار مباشرة.
> - الخادم الخارجي المجاني الحالي هو **Render Free**: `wss://nations-io-92sw.onrender.com/ws`، وتستخدمه نسخة GitHub Pages افتراضيًا. يمكن تجاوزه عبر `?server=wss://...` أو حقل الخادم. لا توجد أي خدمة مدفوعة مفعّلة.

خيارات مجانية واقعية (الحدود تتغير — تحقق من الصفحات الرسمية قبل الاعتماد):

| الخيار | ملاءمة الخادم الحالي | القيود الأساسية |
|---|---|---|
| **Render Free** (الأسهل: `render.yaml` جاهز) | ✅ يعمل مباشرة: Node + WebSocket + الملفات الثابتة من عنوان واحد (`wss://<service>.onrender.com/ws`) | 750 ساعة تشغيل/شهر لكل مساحة عمل، 512 ميجابايت، **ينام بعد 15 دقيقة بلا حركة واردة** (رسائل WebSocket تُحسب حركة)، ويستغرق الاستيقاظ ~دقيقة |
| **Fly.io Free** | ✅ يعمل عبر `fly launch` / `fly deploy` (يحتاج `flyctl`) | خطة Free تمنح رصيد استخدام شهري (~5$ بعد إضافة بطاقة؛ الحساب الجديد يبدأ برصيد ترحيبي أصغر)، حتى 3 أجهزة. **يتطلب بطاقة** وقد يتحول لخطة مدفوعة تلقائيًا عند تجاوز الرصيد — راجع الشروط الحالية قبل الإضافة |
| **Cloudflare Workers + Durable Objects** | ⚠️ ليس بديلًا مباشرًا: يحتاج نقل منطق الغرف من Node/`ws` إلى Durable Objects | خطة Free تدعم WebSocket مع SQLite-backed Durable Objects ضمن حصص؛ الحدود والحصص تتغير، والمنفذ الحالي غير جاهز لها |
| GitHub Pages | ✅ للواجهة والسولو فقط | لا WebSocket، لا كود خادم |

**خطوات نشر مقترحة (بدون تنفيذ مدفوع):**
1. **GitHub Pages:** Settings → Pages → Source: `Deploy from a branch` → `main` / `/ (root)`.
2. **الخادم المجاني (Render):** Render → New → Blueprint → اختر المستودع (سيقرأ `render.yaml`) أو Web Service بالإعدادات: Build `npm ci --omit=dev`، Start `node server/server.js`، Health `/health`. بعد النشر افتح `https://<service>.onrender.com/health` ثم `https://<service>.onrender.com/` — هذه الواجهة تعمل مع السولو واللعب الجماعي من نفس العنوان.
3. **ربط GitHub Pages بخادم Render:** في نافذة اللعب الجماعي ضع `wss://<service>.onrender.com/ws` في حقل «عنوان الخادم» مرة واحدة، أو شارك روابط دعوة تحتوي `&server=wss://<service>.onrender.com/ws` (تنشئها اللعبة تلقائيًا عندما يكون الخادم على نطاق مختلف). تذكّر أن أول طلب بعد نوم الخادم قد يتأخر ~دقيقة.

### الأمان والنزاهة

- الخادم لا يثق بأي إحداثيات أو طاقة أو نقاط يرسلها العميل؛ المدخلات الوحيدة المقبولة هي اتجاه الحركة وطلب اندفاع/درع.
- حدود معدل لكل اتصال، حد أقصى لحجم الرسالة (4096 بايت)، تجاهل الرسائل التالفة/غير المعروفة، وحجب المسارات الحساسة (`server/`, `tests/`, `node_modules/`, `.git/`, `.env`).
- رموز الغرف غير الصالحة، والأسماء المكرّرة (بدون حساسية لحالة الأحرف)، والانضمام لغرفة بدأت جولة تُرفض برسائل خطأ واضحة.
- ملفات الأسرار (`.env` وغيرها) مستثناة في `.gitignore`؛ لا يوجد أي مفتاح في المستودع.

---

## English

NATIONS.IO is a fast, competitive browser flag-arena game. You play as a real national flag (47 SVG flags, including the green Syrian flag with three red stars), gather energy, dash through opponents to steal their energy, shield at the right moment, and survive the shrinking ring. Every round picks a twist and random field events so matches feel different; difficulty (Easy / Normal / Hard / Insane) changes how aggressively smart bots hunt, retreat, defend and collect.

### Features

- Solo arena with 12–19 flags (you + 11–18 bots), 4 difficulties, 7 round twists, 4 random events and 4 power-ups.
- Desktop controls (mouse-follow or WASD/arrows, Click/Space = dash, E/Shift = shield, P/Esc = pause) and mobile controls (virtual joystick + dash/shield buttons).
- Arabic and English UI with instant RTL/LTR switching, fullscreen toggle, procedural WebAudio sound effects, canvas visuals, local profile stats and an attract-mode bot battle behind the menu.
- Real multiplayer rooms over WebSocket: 6-character room codes, invite links (`?room=CODE`, with `&server=` when the game server is on another origin), lobby with host controls (bots on/off, start, rematch), 12-flag arenas and room win tracking.

### Run locally

Requires Node.js 20+.

```bash
npm install
npm start            # http://localhost:8080  (PORT=8080 HOST=127.0.0.1 by default)
npm test             # 24 automated tests: 15 simulation + 9 server
```

`server/server.js` serves the static game, the `/ws` WebSocket endpoint and `/health` from one port. The static game alone can also be hosted on any static host (e.g. GitHub Pages); only multiplayer needs the Node server.

### Multiplayer architecture

- `js/sim.js` is a deterministic, pure-JS simulation shared by solo browser play and the authoritative Node server.
- Clients send only input intents (`x`, `y`, `dash`, `shield`). The server runs the simulation at 60 Hz, validates actions (costs, cooldowns, shield blocks, steals, ring drain), and broadcasts compact 20 Hz snapshots with delta-encoded orbs. Clients interpolate with a 90 ms delay.
- Disconnected humans are piloted by the built-in AI for the rest of the round; host role migrates to the next member; empty rooms are destroyed; late joins to a running round are rejected; duplicate names (case-insensitive) are rejected; rate limits and payload limits protect the server.
- `render.yaml` deploys the complete game + room server as one free Render web service.

### Free hosting & limits

GitHub Pages cannot host WebSockets; it serves the solo game and UI only. Replace it with, or point it at, a free WebSocket-capable host:

- **Render Free** — easiest, works with the included Node server and `render.yaml`; 750 instance-hours/month per workspace, 512 MB, sleeps after 15 minutes without inbound traffic (WebSocket messages count as traffic), ~1 minute cold start.
- **Fly.io Free** — works with `flyctl`; monthly usage allowance (new accounts start with a small welcome credit; full ~$5/month allowance requires adding a card), up to 3 Machines. Card required and overages can move you to paid — check current terms.
- **Cloudflare Workers + Durable Objects** — free plan supports WebSockets, but the current Node/`ws` room server would need to be ported to Durable Objects; not a drop-in replacement.

Point the static client at a deployed server through the “Server address” field (`wss://your-server.example/ws`) or `?server=wss://your-server.example/ws`. No paid service has been purchased or configured.

---

## سجل التحقق | Verification log

- `npm.cmd test` → **24/24 passing** (simulation determinism, difficulty scaling, dash/steal/shield rules, ring shrink, twists, events, solo end, finish placements; server HTTP/health, static path blocking, protocol, lobby/validation, snapshots/input integrity, round end/rematch, autopilot/host migration/cleanup, rate limits).
- Browser E2E via Playwright + real Chrome (desktop 1440×900 and mobile 390×844 with touch):
  - Menu in Arabic (RTL) and English (LTR), fullscreen on/off, how-to-play modal, country search, profile persistence after reload.
  - Solo: start, pause/resume freezing the timer, keyboard movement out of the ring, dash/shield input, elimination → result screen → play again, pause → quit to menu, stats saved.
  - Mobile: no horizontal overflow, touch controls visible, virtual joystick moves the flag, dash/shield buttons cost energy, pause → quit.
  - Multiplayer in **two separate browser instances**: room creation, guest auto-join via invite link, host-only controls, bots toggle propagation, server-accepted movement, synced countdown, 16-second round end on both clients, validated results, guest rematch guard, host return-to-lobby, second round start, host leave (guest stays in round; server still reports 1 room / 1 player), guest leave (room cleaned up), **zero console or network errors**.
- Browser tests are development checks kept outside the repository (the repo's `npm test` suite needs no browser). The developed version was pushed with GitHub CLI and deployed to GitHub Pages from `main` / root. The free Render service `https://nations-io-92sw.onrender.com/` passed a full 172-second public multiplayer E2E round between two independent browsers, including invite auto-join, host-only controls, authoritative movement, synchronized results, rematch, host migration and room cleanup, with zero console/network errors.
