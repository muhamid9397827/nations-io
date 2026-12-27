# NATIONS.IO — خريطة الأمم | Flag Territory Arena

لعبة سيطرة على الخريطة في المتصفح بأسلوب `.io`: تلعب بعلم دولة حقيقي، تبدأ بقطعة أرض صغيرة مطبوعة بعلمك، تخرج منها ليظهر خط أثره، ثم تعود لتغلق الحلقة وتضمّ كل ما بداخلها إلى أرضك. اقطع خطوط خصومك، اقضم أرضهم، وامتلك أكبر مساحة من الخريطة قبل أن تُطبق العاصفة.
A browser `.io` territory game: play as a real national flag, start with a small patch of land, draw a trail, close the loop to paint the map with your flag, cut rivals' trails, annex their land and own the largest share before the storm closes in.

> **الحالة | Status:** النسخة المطورة منشورة على **https://muhamid9397827.github.io/nations-io/**، وخادم اللعب الجماعي المجاني يعمل على **https://nations-io-92sw.onrender.com/**. نسخة GitHub Pages تتصل بخادم Render تلقائيًا.
> Live at **https://muhamid9397827.github.io/nations-io/**, with the free multiplayer server at **https://nations-io-92sw.onrender.com/** (GitHub Pages connects to it automatically). The free Render service sleeps after 15 idle minutes and takes up to a minute to wake.

---

## العربية

### الفكرة

1. **أرضك هي هويتك:** تبدأ بقطعة أرض 8×8 خلايا مطبوعة بنمط علم دولتك الحقيقي (47 علمًا، بما فيها علم سوريا الأخضر بثلاث نجوم حمراء `flags/sy.svg`). الخريطة ضخمة جدًا: شبكة **1600×1600 خلية دقيقة (12 بكسل للخلية)** = 2,560,000 خلية داخل عالم 19200×19200 بكسل — خمسة أضعاف العرض السابق و25 ضعف المساحة. تبدأ جميع الأعلام في منطقة المعركة المركزية (نصف قطر ~1700 بكسل) بينما تمتد حولها قارة محايدة شاسعة للاستكشاف.
2. **ارسم خطًا:** تتحرك بوتيرة هادئة تناسب اللاعب (195 بكسل/ثانية) وتنعطف بسلاسة، والكاميرا قريبة من علمك. عندما تخرج من أرضك يظهر خلف علمك خط متوهج بلون مميز. الخروج يستهلك الطاقة ببطء، وطاقتك تتجدد تلقائيًا وأنت فوق أرضك.
3. **أغلق الحلقة — أو اجعل دائرتك تغلق نفسها — وخريطتك تتشكل حسب حركتك:** عُد إلى أرضك لتغلق الحلقة، **أو ارسم دائرة يعبر طرفها خطك السابق** فتنغلق تلقائيًا! كل خلية محاصرة تصبح لك وتُطبع بعلمك، **ويتحول الخط نفسه دائمًا إلى أرض** (ممر متصل)، فيأخذ إقليمك شكل المسار الذي رسمته بالضبط — دائرة، مثلث، منحنى، أو حتى خروج مستقيم وعودة. أغلق حلقة حول أرض عدو لتقتطعها وتضمّها إليك. الشبكة الدقيقة 12 بكسل تجعل الحواف أنعم وأقرب للمنحنيات، والبوتات ترسم هي أيضًا حلقات مقوّسة متنوعة بدل الزوايا الحادة.
4. **اقطع خطوط الخصوم:** لمس خط خصم وهو يرسم يقطع خطه فورًا: **يسقط علمه وتُمحى دولته بالكامل من الخريطة** (تعود أرضه محايدة)، ويُحسب لك إسقاط وتكسب 14 طاقة. الدرع هو حصنك الوحيد من ذلك. وإذا نفدت طاقتك أثناء الرسم تعود إلى قاعدتك دون أن تُقصى.
5. **ادرع واندفع:** الدرع (2.8 ثانية، 20 طاقة) يجعل خطك غير قابل للقطع ويصدّ الشهب. الاندفاع (12 طاقة) يمنحك سرعة لقطع خط خصم أو الهرب. الكريات الذهبية والقوى الخاصة (أوفردرايف، إيجيس، مغناطيس، دفعة طاقة) تعينك.
6. **حد العاصفة القاتل — بتحذير رسومي وانكماش هادئ في الثلث الأخير:** **الخريطة تبقى مفتوحة بالكامل (نصف قطر 9000) طوال الثلثين الأولين (حتى 480 ثانية)** للاستمتاع بالاستكشاف، ثم تبدأ الحلبة بالانكماش الهادئ في الثلث الأخير (480 ← 712 ثانية) وصولًا إلى نصف قطر 2200 لتجمع اللاعبين للمعركة الحاسمة. كل ما اقتربت من حافة الحلبة (آخر 300 بكسل قبل الخط) يظهر **جدار طاقة أحمر متوهج وقوس متقطع نابض وأسهم شفرون تشير للداخل وتوهج أحمر على أطراف الشاشة** — تحذير بصري بالكامل بلا أي نص. **إذا تجاوزت الخط تموت فورًا وتُمحى دولتك من الخريطة.** العاصفة تلتهم الأراضي على الأطراف أثناء الانكماش، والشهب تحفر فجوات محايدة، واندفاع الذهب يغرق الخريطة بالطاقة، وإنزال الإمدادات يوزّع قوى خاصة.
7. **الفوز:** الجولة تدوم **12 دقيقة (720 ثانية)**. من يُقطع خطه أو يتجاوز حد العاصفة أو يفقد أرضه بالكامل يُقصى. عند نهاية الوقت يفوز العلم صاحب أكبر مساحة (ثم الأعلى طاقة عند التعادل)، وتُعرض شاشة النتيجة اسم الدولة الفائزة وعلمها وأوسمة الأداء (بطل الجولة، موسّع الأراضي، قاضم الأراضي، قاطع الخطوط، حصن الدرع، صمود ماراثوني). وإذا بقي علم واحد فقط يفوز مباشرة. السولو يضم 15–22 علمًا، والغرف الجماعية تكمل إلى 16 مشاركًا. النسبة المئوية في الواجهة تعني حصتك من **إجمالي الأرض المملوكة** بين الأعلام الأحياء، وبطاقة اللاعب تعرض اسم دولتك وعدد خلاياك. أرضك تميزها بوهج سماوي نابض وحدود متحركة، وعلمك أكبر وفوق الجميع، والخريطة مصغّرة تتقارب على منطقة اللعب. زر «شارك اللعبة» في القائمة وشاشة النتيجة ينسخ/يشارك الرابط.

### المزايا

- **47 علمًا وطنيًا SVG** تُرسم أنماطها على أرض كل لاعب داخل الخريطة.
- **4 مستويات صعوبة** (سهل، عادي، صعب، جنوني): تتحكم في سرعة رد الفعل، حجم الحلقات، جرأة الاقتحام، مهارة الدرع، والاندفاع. البوتات تخطّط حلقات للتوسّع، تنتظر على أرضها إذا ترصد خصم قريب، ترفع الدرع قبل مطاردة خط خصم، تنسحب وتغلق حلقاتها مبكرًا عند الخطر، وتتفادى الشهب.
- **7 تغييرات جولة:** فيض الطاقة، شفرات سريعة، حصن، الساعة الذهبية، حلبة ضيقة، أعلام عملاقة، موسم الشهب.
- **4 أحداث ميدانية:** اندفاع الذهب، عاصفة شهابية، إنزال إمدادات، انهيار الحلبة.
- **4 قوى خاصة:** أوفردرايف، إيجيس، مغناطيس، دفعة طاقة.
- **إحساس الخريطة:** كاميرا قريبة من علمك تُظهر مساحة مريحة من العالم الضخم (فتستكشف وتناور)، مع خريطة مصغّرة حيّة بألوان الأعلام، شريط ملكية يوضّح نصيب كل علم، ترتيب مباشر بنسبة الأرض (٪)، وتظليل صلب لحدود أرضك.
- **تحكم كامل:** الفأرة (العلم يتبع المؤشر عند تحريكه) أو `WASD`/الأسهم للحركة، نقرة/`Space` للاندفاع، `E`/`Shift` للدرع، `P`/`Esc` للإيقاف. على الجوال: عصا افتراضية + زرّا اندفاع ودرع.
- **واجهة عربية/إنجليزية** فورية مع RTL/LTR، ملء الشاشة، مؤثرات صوتية WebAudio مولّدة (بدون ملفات صوتية)، ملف شخصي وإحصائيات محفوظة محليًا (أفضل أرض، انتصارات، جولات).
- **طور الجذب:** معركة آلية تعمل خلف القائمة الرئيسية.

### التحكم

| الإجراء | الكمبيوتر | الجوال |
|---|---|---|
| الحركة / الرسم | الفأرة (يتبع المؤشر عند تحريكه) أو `WASD` / الأسهم | العصا الافتراضية |
| اندفاع | نقرة على الساحة أو `Space` | زر «اندفاع» |
| درع | `E` أو `Shift` | زر «درع» |
| إيقاف مؤقت | `P` أو `Esc` أو زر الإيقاف | زر الإيقاف |

### التشغيل المحلي والاختبارات

يتطلب **Node.js 20 أو أحدث**.

```bash
npm install
npm start          # http://localhost:8080  (PORT و HOST اختياريان)
npm test           # 26 اختبارًا آليًا: 17 للمحاكاة + 9 للخادم
```

- على Windows (PowerShell) استخدم `npm.cmd install` و`npm.cmd start` و`npm.cmd test` إذا منعت سياسة التنفيذ `npm.ps1`.
- `server/server.js` يقدّم الملفات الثابتة + WebSocket على `/ws` + فحص الصحة `/health` من منفذ واحد. اللعب الفردي وحده لا يحتاج خادمًا.
- **`tests/sim.test.mjs` (17):** إعداد اللاعبين والأراضي، الحتمية، الحركة والاندفاع والدرع، رسم الخط وإغلاق الحلقة وضمّ الخلايا، **إغلاق الدائرة ذاتيًا عند عبور خطك** (ضمّ المنطقة والممر)، **القطع القاتل** (سقوط العلم ومحو دولته بالكامل) وحماية الدرع للخط، ضمّ أرض الخصم وإقصاؤه، تقلص الحلبة وتآكل الأطراف و**الموت عند تجاوز حد العاصفة**، الطاقة والتجدد والاستدعاء عند نفادها، الطيار الآلي، نهاية السولو، الترتيب عند التعادل، تفوّق البوتات الأصعب، جولة كاملة للبوتات، الأحداث والشهب، قواعد التغييرات السبعة، وتأثيرات القوى.
- **`tests/server.test.mjs` (9):** تقديم الملفات و`/health` وحجب المسارات، تعطيل الخدمة الثابتة، ترميز البروتوكول (24 حقلًا للاعب + الكريات)، دورة الغرف والتحقق، اللقطة الكاملة للخريطة والأخطاء المرسلة على شكل فروقات خلايا ومطابقة عدد الخلايا لكل علم، رفض انتحال الحالة، نهاية الجولة والترتيب وإعادة اللعب، الطيار الآلي وترحيل المضيف وتنظيف الغرف، وحدود المعدل والرسائل التالفة.

### اللعب مع الأصدقاء (الوضع الجماعي)

1. شغّل الخادم محليًا أو استخدم الخادم العام `wss://nations-io-92sw.onrender.com/ws`.
2. من القائمة اختر **«العب مع أصدقائك» → إنشاء غرفة**. يظهر رمز من 6 أحرف ورابط دعوة بالشكل `https://…/?room=ABCD23` (ويضيف `&server=wss://…` تلقائيًا إذا كان الخادم على نطاق مختلف).
3. أرسل الرابط لصديقك؛ عند فتحه ينضم تلقائيًا إلى الغرفة. المضيف فقط يبدّل البوتات (16 مشاركًا إجمالًا)، يبدأ الجولة، ويعيد الجميع للغرفة بعد النهاية.
4. **الخادم هو المرجع:** العملاء يرسلون اتجاه الحركة وطلبات الاندفاع/الدرع فقط. الخادم يحاكي كل شيء بتردد 60 هرتز (أرض، خطوط، سرقات، إقصاءات، طاقة) ويرسل 20 لقطة/ثانية: اللاعبين، الخطوط، الكريات، والشجرة الكاملة عند بداية الجولة ثم **فروقات خلايا الأرض** فقط. العميل يُداخل حركة اللاعبين بتأخير 90 مللي ثانية ويعرض الأرض فور وصول الفروقات.
5. إذا انقطع لاعب أثناء الجولة يُقاد علمه بالذكاء الاصطناعي؛ وإذا غادر المضيف ينتقل دوره للاعب التالي. عند مغادرة آخر لاعب تُحذف الغرفة.
6. عند النهاية تظهر النتيجة (أكبر أرض، أفضل حصة، خلايا ضممتها/اقتطعتها، خطوط قطعت، زمن الصمود) وترتيب الغرفة، وزر «العودة للغرفة» يعيد الجميع إلى اللوبي ببذرة جديدة.

### النشر المجاني والقيود

- **GitHub Pages (الحالي):** يستضيف الملفات الثابتة واللعب الفردي، ولا يدعم WebSocket. نسخة الصفحة تتصل تلقائيًا بخادم اللعب العام `wss://nations-io-92sw.onrender.com/ws` (ويمكن تغييره من حقل «عنوان الخادم» أو عبر `?server=wss://…`، ويُحفظ في `localStorage` باسم `nations.server`).
- **Render Free (الحالي):** الخدمة `nations-io` تعمل من المستودع نفسه: `npm ci --omit=dev` ثم `node server/server.js` مع فحص صحة `/health`، والخطة `free`. الحدود: 750 ساعة تشغيل شهريًا لكل مساحة عمل، **نوم بعد 15 دقيقة بلا حركة واردة** (~دقيقة للاستيقاظ عند أول اتصال)، و`render.yaml` جاهز لإعادة الإنشاء.
- **بدائل مجانية:** Fly.io (رصيد شهري محدود، يتطلب بطاقة غالبًا) وCloudflare Workers + Durable Objects (يدعم WebSocket لكن يتطلب نقل منطق الغرف من Node/`ws`). لم تُشترَ أي خدمة مدفوعة.

### البنية

```text
index.html            القائمة، HUD (شريط الملكية، الخريطة المصغّرة)، الإيقاف، النتيجة، نوافذ الشرح واللعب الجماعي
style.css             تنسيق متجاوب (كمبيوتر/جوال) + RTL/LTR
game.js               منطق المتصفح: الملف الشخصي، السولو، الجوال، عميل اللعب الجماعي واستقبال فروقات الأرض
flags/*.svg           47 علمًا وطنيًا (بما فيها flags/sy.svg)
js/sim.js             المحاكاة الحتمية المشتركة: شبكة 1600×1600 (12 بكسل للخلية، 2.56 مليون خلية)، رسم الخطوط وتحويلها دائمًا إلى أرض، إغلاق ذاتي للدوائر، اكتشاف المناطق المحاصرة بجدار أرضك + مسارك (بحلقات حدود مغلقة و flood-fill لكل تجويف مغلق مع طوابع، بلا حد لمربع المسار)، انكماش متأخر وهادئ، القطع القاتل، بوتات بحلقات مقوّسة، أحداث وقوى
js/render.js          عرض Canvas: أرض بأنماط الأعلام تُرسم مباشرة في مساحة العالم، حدود، خطوط، أعلام، جزيئات، تحذير رسومي لحد العاصفة، خريطة مصغّرة تتقارب على منطقة اللعب
js/audio.js           مؤثرات WebAudio إجرائية
js/i18n.js            نصوص عربية/إنجليزية
js/flags.js           قائمة الدول وألوانها ومسارات الأعلام
js/protocol.js        ثوابت وترميز بروتوكول اللعب الجماعي
js/net.js             عميل WebSocket + عنوان الخادم العام
server/server.js      خادم HTTP + WebSocket موثوق للغرف
tests/*.test.mjs      اختبارات node:test للمحاكاة والخادم
render.yaml           وصف خدمة Render المجانية
```

### الأمان والنزاهة

- الخادم لا يثق بأي إحداثيات أو أرض أو طاقة يرسلها العميل؛ المدخلات المقبولة هي اتجاه الحركة وطلب اندفاع/درع فقط، والخريطة كلها تُحسب على الخادم.
- حد لمعدل الرسائل لكل اتصال، حد أقصى لحجم الرسالة (4096 بايت)، تجاهل الرسائل التالفة، وحجب المسارات الحساسة (`server/`, `tests/`, `node_modules/`, `.git/`, `.env`).
- التحقق من رموز الغرف والأسماء الفريدة، ومنع الانضمام لغرفة بدأت، وتنظيف الغرف الفارغة. لا توجد أسرار أو مفاتيح في المستودع.

---

## English

NATIONS.IO is a fast territory-control `.io` game set on a huge, explorable world map. Every player is a real national flag (47 SVG flags, including the green Syrian flag with three red stars). You start with an 8×8 plot painted with your flag. Step off your land and you draw a glowing trail in your side colour; return to your own land to close the loop — every enclosed cell becomes yours, painted with your flag. Touch a rival's trail to cut it: their flag falls and their whole country is wiped from the map (a shield blocks the cut). Close loops around enemy land to annex it. Hold the largest share of the map before the storm closes in.

### How a round plays

- **World:** a huge fine-grained 1600×1600 land grid (12 px cells, 2,560,000 cells, 19200×19200 px — five times wider than v3 and 25× the area). Every flag starts in the central battle region (radius ≈1700 px) while a vast neutral frontier waits outside. The camera follows your flag closely, so you explore instead of seeing everything at once; a zoom-to-action minimap and the ownership bar give you the global picture.
- **Closing loops — your map follows your movement:** return to your own land, or simply draw a circle that crosses your own trail — a self-crossing loop closes automatically. Everything enclosed is claimed and **your trail itself always turns into land**, so the territory takes the exact shape of the path you drew (circles, curves, straight strokes). The fine 12 px grid keeps edges close to your curves, and bots paint rounded arc loops instead of sharp rectangles.
- **Storm edge warning (graphical, no text):** within 300 px of the ring a pulsing red energy wall, dashed danger arcs, inward chevrons and a red screen vignette appear around your flag. Crossing the line kills you instantly and wipes your country from the map. The ring stays fully open (radius 9000) for the first two thirds of the 12-minute round (480 s), then closes calmly to 2200 by 712 s to gather everyone for the final battle; land beyond the rim erodes.
- **Pace:** movement is tuned for comfort — 195 px/s with smooth steering, so there is time to read the map, plan a loop and react. Dash gives a short burst for escapes and trail cuts.
- **Movement / drawing:** mouse-follow, WASD/arrows or the mobile joystick. Energy slowly drains while drawing and recharges on your own land.
- **Dash** (12 energy): a speed burst to reach a trail, cut a rival or escape. **Shield** (20 energy): makes your trail uncuttable and blocks meteors for 2.8 s.
- **Getting cut:** touching a rival's trail while unshielded is lethal — your flag falls, your whole country is wiped from the map (neutral land) and the cutter earns a knockout plus a small energy reward. A shield makes your trail uncuttable for 2.8 s. Running out of energy while drawing only recalls you to base, it does not eliminate you.
- **Losing land:** a flag that loses every cell (cut, annexed, storm-eroded or by crossing the storm edge) is eliminated. When the 12-minute clock runs out, the flag with the most land wins (energy breaks ties); last flag standing also wins. The result screen shows the winning flag and country name, plus performance medals (champion, land expander, land annexer, trail cutter, iron shield, marathon survivor). HUD, leaderboard and bar percentages show each flag's share of all currently claimed land; the player card shows your country name and cell count, your land has a pulsing cyan border, your flag is the largest and drawn on top, and the minimap zooms to the action. A share button (menu + result screen) shares or copies the game link.
- **Storm & events:** random events (gold rush, meteor storm with craters, resupply, arena collapse) and 7 round twists keep every match different. 1600 fuel orbs, power-ups and events are concentrated in the active play band around the flags.
- **Bots:** four difficulties (easy / normal / hard / insane) control reaction time, loop size, greed, shield skill, dash use and how eagerly bots hunt rival trails. Because a cut is now lethal, bots wait on home land when a rival lurks nearby, pre-shield before hunting, abort loops early and sprint home when someone approaches their trail, and keep their loops clear of rivals.

### Run & test locally

Requires Node.js 20+.

```bash
npm install
npm start            # http://localhost:8080 (PORT / HOST optional)
npm test             # 26 automated tests: 17 simulation + 9 server
```

`tests/server.test.mjs` starts a real HTTP + WebSocket server on an ephemeral port and checks static serving, path blocking, health, protocol tuples (24-field player tuple including land cells), room lifecycle, the full map snapshot, cell-delta territory diffs that reconstruct every flag's live cell count, server-validated input, round end, rematch, host migration, autopilot and rate limits.

### Multiplayer architecture

- `js/sim.js` is the deterministic, DOM-free simulation shared by solo play and the authoritative Node server. The world is a fine 1600×1600 grid of 12 px cells (2.56 M cells) inside a 19200 px square. Claims treat the player's existing land plus the rasterised trail (bridged at the exit/return points and self-crossing point to seal dash and diagonal gaps) as 8-connected walls; enclosed 4-connected regions are found by tracing wall boundary cycles and the negative-area hole cycles are flood-filled, so areas of any size—even ones extending far outside the trail's bounding box or bounded mostly by old land—are claimed completely, while open regions connected to the outside are never claimed. Rival land is passable, not a wall, so enclosures annex neutral and enemy cells alike. 16-bit stamps, an on-demand queue and touched-edge resets keep the work proportional to the boundary and claimed area, not the whole map. The trail corridor is always converted to land, and a self-crossing trail also closes its own loop. Owner changes are recorded in a `changed` set, so territory deltas stay tiny regardless of world size.
- Clients send only input intents (`x`, `y`, `dash`, `shield`). The server ticks at 60 Hz and broadcasts 20 Hz snapshots: interpolated player tuples (16 participants by default, 24-field tuples including land cells), sampled trail polylines, orbs/power-ups/meteors/events and compact `[cellIndex, ownerCode, …]` territory deltas drained from the `changed` set; the full 2.56 M-cell territory grid is sent once on round start as run-length pairs decoded into a 5 MB typed array on the client. Clients interpolate movement with a 90 ms delay and apply territory deltas immediately; the whole country of a player who crosses the storm edge or is cut is wiped to neutral land.
- Renderer: land cells visible in the viewport are merged into row runs and filled with seamless full-colour flag-tile patterns (the flag itself, scaled 1.4× to 201×134 px with its exact 3:2 proportions to reduce repetition) directly in world space (crisp at every zoom, no giant offscreen bitmap), with continuous per-owner borders traced as joined contours on all four sides and visually smoothed with rounded corners (without changing the ownership grid), with trails, waving flag heads, a sampled zoom-to-action minimap (rebuilt only when ownership changes), an ownership bar in the HUD and a purely graphical storm-edge warning (glowing red wall sector, pulsing arcs, inward chevrons, red vignette) that appears 300 px before the lethal line.
- Invite links `?room=CODE[&server=wss://…]`, 6-character room codes, host controls (bots on/off, start, back to lobby), room wins across rounds (humans only), disconnected players on autopilot, host migration and empty-room cleanup.

### Hosting status

- **GitHub Pages** serves the static client at https://muhamid9397827.github.io/nations-io/ and points to the public WebSocket server by default (`PUBLIC_SERVER_URL` in `js/net.js`). GitHub Pages itself cannot host WebSockets.
- **Render Free** runs the included Node server (static files + `/ws` + `/health`) from `main` as service `nations-io` → https://nations-io-92sw.onrender.com/. Limits: 750 free instance-hours per workspace per month, sleeps after 15 minutes without inbound traffic (~1 minute cold start). `render.yaml` recreates the service.
- Alternatives (not deployed): Fly.io free allowance (card likely required) or Cloudflare Workers + Durable Objects (requires porting the Node/`ws` room server). No paid service has been purchased or configured.

### Weekly World Cup (PostgreSQL / Supabase)

- The server exposes `GET /api/tournament?country=xx` and awards points internally when an eligible multiplayer round ends (at least 2 human players, 1st 10 / 2nd 5 / 3rd 3, bots ignored, abandoned/duplicate rounds and repeated pairings beyond 3 per week between the same players are not counted). Weeks start Monday 00:00 UTC; past weeks are finalized automatically with their standings and champion.
- To enable persistent standings, create a free Supabase project (or any PostgreSQL database), set the server-side environment variable `DATABASE_URL` on Render to the Postgres connection string (Supabase **Session Pooler** URI with `sslmode=require`), and the server auto-applies `server/db/schema.sql` on startup (or run that file once in the Supabase SQL editor). Never put the connection string in front-end files or GitHub; `render.yaml` uses `sync: false` for this variable.
- Without `DATABASE_URL`, the game works normally and the World Cup modal shows an honest “not connected yet” state with no fake standings.

### Verification log

- `npm.cmd test` → **26/26 passing** (17 simulation + 9 server), run twice back-to-back. The simulation suite covers the lethal cut rule (victim eliminated, country wiped to neutral, cutter credited, shield blocks), the corridor + self-crossing loop rules (the trail always becomes land and a circle that crosses its own trail closes itself), the delayed calm shrink (ring fully open until the last third), storm erosion and lethal crossing of the storm edge, and the difficulty scaling of the bots on the fine 1600×1600 grid.
- Browser E2E (Playwright + real Chrome, desktop 1440×900 and mobile 390×844 with touch): menu in Arabic/English with the territory copy, fullscreen, how-to, country search, profile persistence, solo start on the fine-grained 1600×1600 world (18–22 flags, HUD reads "256 cells · 5.6%"), ownership bar segments, zoom-to-action minimap, pause/resume freeze, holding a key leaves the home plot and draws a trail, a real keyboard loop grows the flag from 256 to 361 cells, result screen with land stats, play again, pause language toggle, mobile joystick drawing and touch dash/shield energy costs — zero console/network errors. A dedicated desktop run sampled ~180 rAF callbacks/s in headless Chrome and claimed a self-crossing circle with real key holds (256 → 401 cells in ~3 s).
- Storm-edge check with the real renderer + simulation in the browser: at gaps of 190 px and 55 px before the lethal line, the screenshot shows the glowing red wall sector, pulsing dashed arcs, inward chevron and red vignette (no text); moving past the line kills the flag instantly (`zone` + `eliminate:zone`), wipes its cells to neutral and ends the round.
- Multiplayer E2E in two independent browsers (16 s test server, then the public Render server): room creation, invite-link auto-join, host-only controls, bots toggle propagation, synchronized timers, server-streamed trails while holding a key, 16-player result screens with map share and room scores, guest rematch guard, host return to lobby, second round, host leave with guest staying in the round, room cleanup, zero errors.
- First browser checks and commits were done locally; `git push` and Render deploys use the GitHub CLI with the authenticated account `muhamid9397827`.
