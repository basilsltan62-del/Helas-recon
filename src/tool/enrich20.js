// HELLAS RECON v20 — what turns a trace into a decision card: the constants and their meaning, a plain-language reading
// of every equation (what it says / why we use it here), the derivation chain (how the datasets cross to give the result),
// what data are MISSING here (found from the numbers themselves) and what the result means for the mission decision.
import { S, t, f } from './util20.js';

const V = (tr, k) => tr.out.find((o) => o.key === k)?.v;
const O = (tr, i) => tr.out[i]?.v;
const n = (k, l, go) => ({ k, l, go }); // chain node: s = spacecraft data, p = science product, c = computed here, a = assumption, o = result
const CONST = () => ({
  P0: { sym: 'P₀', val: '610 Pa', mean: t('متوسط الضغط السنوي عند «مستوى سطح البحر» المريخي', 'annual-mean pressure at the Martian “sea level” datum'), src: 'NASA Mars Fact Sheet', tag: 'L' },
  H: { sym: 'H', val: '11.1 km', mean: t('كل 11.1 كم نزولاً يتضاعف الضغط 2.72 مرة', 'every 11.1 km down, pressure grows 2.72×'), src: 'NASA Mars Fact Sheet', tag: 'L' },
  g: { sym: 'g', val: '3.711 m/s²', mean: t('جاذبية المريخ: 38% من جاذبية الأرض', 'Mars gravity: 38% of Earth’s'), src: 'IAU / NASA', tag: 'L' },
  R: { sym: 'R', val: '188.9 J/kg/K', mean: t('ثابت الغاز لهواء المريخ (CO₂): 8.314 ÷ 0.04401', 'gas constant of Mars air (CO₂): 8.314 ÷ 0.04401'), src: t('فيزياء أساسية', 'basic physics'), tag: 'L' },
  Ptp: { sym: 'P_tp', val: '611.657 Pa', mean: t('النقطة الثلاثية: تحتها لا يوجد ماء سائل نقي مهما كانت الحرارة', 'triple point: below it pure liquid water cannot exist at any temperature'), src: 'IAPWS', tag: 'L' },
  DG: { sym: 'D_Gale', val: '210 ± 40 µGy/day', mean: t('الجرعة التي قاسها كيوريوسيتي في فوهة غيل', 'dose measured by Curiosity in Gale crater'), src: 'Hassler 2014', tag: 'M' },
  c0: { sym: 'c₀, c₁', val: '0.28, −2.9×10⁻⁴', mean: t('كم تنقص الجرعة لكل باسكال إضافي، وكيف يتغير ذلك مع نشاط الشمس', 'how much dose drops per extra pascal, and how that changes with solar activity'), src: 'Guo 2018 (RAD)', tag: 'M' },
  Q: { sym: 'Q̄', val: '3.05', mean: t('عامل يحوّل الطاقة الممتصة إلى أثر بيولوجي', 'factor turning absorbed energy into biological effect'), src: 'Hassler 2014', tag: 'M' },
  lim: { sym: 'θ_max', val: '30°', mean: t('أقصى إمالة تتحملها العربة', 'largest tilt the rover tolerates'), src: 'NASA/JPL Perseverance', tag: 'L' },
  Dc: { sym: 'D_c', val: '0.80 m', mean: t('قطر الصخرة التي لا تعبرها العربة: ارتفاع الهيكل 0.40 م ÷ نسبة ارتفاع الصخرة لقطرها 0.5', 'boulder diameter the rover cannot straddle: 0.40 m clearance ÷ height/diameter 0.5'), src: 'NASA/JPL; Golombek 2003', tag: 'L' },
  If: { sym: 'I_f, I_r', val: '225, 2500', mean: t('القصور الحراري للتربة الناعمة وللصخر: حدّا نموذج الخلط', 'thermal inertia of fines and of rock: the two ends of the mixing model'), src: 'Golombek 2003; Nowicki & Christensen 2007', tag: 'L' },
  Hu: { sym: 'H_urst', val: () => f(0.88, 2), mean: t('كم تبقى التضاريس وعرة عند تصغير المقياس (محسوب من نموذج الارتفاع نفسه)', 'how rough terrain stays at smaller scales (fitted on this DEM)'), src: t('محسوب هنا', 'computed here'), tag: 'C' },
  A: { sym: 'A', val: '0.22 ± 0.05', mean: t('بياض السطح: نسبة ضوء الشمس المنعكس', 'surface albedo: share of sunlight reflected'), src: t('افتراض ضمن مدى TES', 'assumption within the TES range'), tag: 'A' },
  eps: { sym: 'ε', val: '0.98', mean: t('كفاءة السطح في إشعاع الحرارة', 'how well the surface radiates heat'), src: t('قيمة نموذجية', 'typical value'), tag: 'A' },
  aw: { sym: 'a_w', val: '≥ 0.60', mean: t('أدنى نشاط مائي معروف لحياة ميكروبية على الأرض', 'lowest water activity known for microbial life on Earth'), src: 'Stevens 2019; Rummel 2014', tag: 'L' },
  Tlife: { sym: 'T_min', val: '−18 °C', mean: t('أدنى حرارة معروفة لانقسام خلية على الأرض', 'lowest temperature known for cell division on Earth'), src: 'Rummel 2014', tag: 'L' },
});
const C = (...ks) => { const all = CONST(); return ks.map((k) => ({ ...all[k], val: typeof all[k].val === 'function' ? all[k].val() : all[k].val })); };
// plain-language reading of each step: [what the equation says, why we use it here]
const SAY = () => ({
  atm: [
    [t('الهواء أثقل كلما نزلنا، لأن عموداً أطول منه يضغط فوقنا.', 'Air gets heavier as we go down: a taller column presses on us.'), t('لا توجد محطة ضغط في هيلاس، فنحسبه من الارتفاع المقاس.', 'There is no pressure station in Hellas, so we derive it from the measured elevation.')],
    [t('تحت 611.657 باسكال الماء يتحول من جليد إلى بخار مباشرة.', 'Below 611.657 Pa ice turns straight to vapour.'), t('هذا الشرط الأول لأي ماء سائل، وهيلاس من الأماكن القليلة التي تحققه.', 'It is the first condition for any liquid water; Hellas is one of the few places that meets it.')],
    [t('غاز أكثر انضغاطاً = كتلة أكبر في المتر المكعب.', 'More compressed gas = more mass per cubic metre.'), t('الكثافة تحدد كبح الهبوط وتبريد الأجهزة وقوة الرياح.', 'Density sets landing drag, equipment cooling and wind force.')],
    [t('كتلة الهواء فوق كل متر مربع: هذا هو الدرع الذي تمر فيه الأشعة الكونية.', 'Mass of air over each square metre: the shield cosmic rays must cross.'), t('كيوريوسيتي قاس الجرعة مقابل هذه الكمية بالذات.', 'Curiosity measured dose against exactly this quantity.')],
    [t('كل باسكال إضافي ينقص الجرعة قليلاً؛ والأثر أضعف حين تكون الشمس نشطة.', 'Each extra pascal lowers the dose slightly; the effect is weaker when the Sun is active.'), t('قياس حقيقي على سطح المريخ، لا محاكاة.', 'A real measurement on the Martian surface, not a simulation.')],
    [t('نبدأ من جرعة غيل المقاسة ونصححها بفرق الضغط بين المكانين.', 'We start from the dose measured at Gale and correct by the pressure difference.'), t('حساب الفرق بالمعادلة نفسها يلغي خطأها المشترك.', 'Taking the difference with the same equation cancels its shared error.')],
    [t('الجرعة المكافئة تزن الجسيمات الثقيلة أكثر لأنها أشد ضرراً.', 'Dose equivalent weights heavy particles more because they do more harm.'), t('هذا الرقم الذي تُقارن به حدود رواد الفضاء.', 'This is the number compared with astronaut limits.')],
  ],
  terrain: [
    [t('الميل من فرق الارتفاع بين الخلايا الثماني المجاورة.', 'Slope from height differences among the eight neighbours.'), t('طريقة Horn قياسية وتخفف ضجيج الارتفاعات.', 'Horn’s method is standard and damps elevation noise.')],
    [t('كم يختلف الميل حول الخلية: مقياس الوعورة.', 'How much slope varies around the cell: a roughness measure.'), t('خلية 200 م تخفي منحدرات أصغر منها.', 'A 200 m cell hides smaller slopes.')],
    [t('التضاريس الكسرية تزداد وعورة كلما صغّرنا المقياس، بمعدل يحدده أس هرست.', 'Fractal terrain gets rougher at smaller scales, at a rate set by the Hurst exponent.'), t('العجلات تتعامل مع منحدرات بطول 20 م لا 200 م.', 'Wheels meet 20 m slopes, not 200 m ones.')],
    [t('احتمال أن يتجاوز منحدر صغير حد العربة في واحد من 5 مقاطع داخل الخلية.', 'Chance that a small slope exceeds the rover limit in one of 5 pieces of the cell.'), t('يحوّل الوعورة إلى رقم قرار.', 'Turns roughness into a decision number.')],
    [t('السطح خليط من تربة ناعمة تبرد سريعاً وصخور تبقى دافئة ليلاً.', 'The surface mixes fines that cool fast with rocks that stay warm at night.'), t('الطريقة الوحيدة لتقدير الصخور من المدار عند 100 م.', 'The only way to estimate rocks from orbit at 100 m.')],
    [t('الصخور الصغيرة كثيرة والكبيرة نادرة، بقانون أسي قيس في مواقع الهبوط.', 'Small rocks are many and big ones rare, by an exponential law measured at landing sites.'), t('نحتاج فقط الصخور الأكبر من حد العربة.', 'We only need rocks larger than the rover limit.')],
    [t('القصور العالي قد يكون صخراً أساسياً مستوياً يمكن عبوره.', 'High inertia may be flat bedrock that can be crossed.'), t('حتى لا نعدّ كل سطح صلب عائقاً.', 'So that hard ground is not always counted as an obstacle.')],
    [t('قصور حراري منخفض جداً = رمل ناعم قد تغرز فيه العجلات.', 'Very low inertia = soft sand that can trap wheels.'), t('هكذا علقت Spirit عام 2009.', 'This is how Spirit got stuck in 2009.')],
    [t('يكفي سبب واحد ليوجد عائق؛ نضرب احتمالات «لا عائق».', 'One cause is enough for an obstacle; we multiply the “no obstacle” chances.'), t('رقم واحد يدخل مخطط الطريق.', 'One number that feeds the route planner.')],
  ],
  liq: [
    [t('السطح يسخن بالشمس ويبرد بالإشعاع، والتربة تخزن الحرارة حسب قصورها الحراري.', 'The surface is heated by the Sun, cools by radiation, and the soil stores heat according to its thermal inertia.'), t('نحتاج الحرارة ساعة بساعة، ولا قياس مباشر لها هنا.', 'We need temperature hour by hour and there is no direct measurement here.')],
    [t('ثلاثة شروط معاً: فوق التجمّد، تحت الغليان، وفوق النقطة الثلاثية.', 'Three conditions together: above freezing, below boiling, above the triple point.'), t('الضغط هنا يرفع درجة الغليان إلى نحو 7 °م فتُفتح نافذة.', 'Pressure here lifts boiling to about 7 °C, opening a window.')],
    [t('الملح يخفض التجمّد، لكن المحلول يحتاج رطوبة كافية ليبقى.', 'Salt lowers freezing, but the brine needs enough humidity to persist.'), t('البيركلورات رُصدت في تربة المريخ (Phoenix).', 'Perchlorates were found in Martian soil (Phoenix).')],
    [t('نكرر الحساب 40 مرة بمدخلات مختلفة ونعدّ كم مرة تحقق الشرط.', 'We repeat the calculation 40 times with varied inputs and count how often the condition holds.'), t('لأن البياض والغبار غير مقاسين هنا.', 'Because albedo and dust are not measured here.')],
  ],
  ice: [[t('كل نوع بيانات «يصوّت» مع الجليد أو ضده، والقيمة متوسط الأصوات.', 'Each data type votes for or against ice; the value is the mean vote.'), t('لا يوجد قياس واحد يرى الجليد المدفون مباشرة في كل مكان.', 'No single measurement sees buried ice directly everywhere.')]],
  hyd: [[t('نعدّ الرصود المؤكدة حول النقطة.', 'We count confirmed detections around the point.'), t('المعادن المائية أقوى دليل على ماء قديم.', 'Hydrated minerals are the strongest evidence of ancient water.')], [t('لا نستطيع القول «لا يوجد» إلا حيث نظر الجهاز فعلاً.', 'We can only say “none” where the instrument actually looked.'), t('قاع هيلاس كثير الغبار الجوي فرُفضت أغلب البكسلات.', 'Hellas floor is hazy, so most pixels were rejected.')]],
  fe: [[t('الحديد المؤكسد يمتص الضوء الأزرق-الأخضر؛ عمق الامتصاص = درجة الأكسدة.', 'Oxidised iron absorbs blue-green light; absorption depth = degree of oxidation.'), t('نقارن بكل المريخ لنعرف هل القيمة عالية أم منخفضة.', 'We rank against all of Mars to know if the value is high or low.')], [t('الحبيبات النانوية (الغبار) تعكس أكثر عند 0.88 ميكرون.', 'Nanophase grains (dust) reflect more at 0.88 µm.'), t('لنميّز الغبار عن الصخر.', 'To tell dust from rock.')], [t('الهيماتيت الرمادي له بصمة في الأشعة الحرارية رصدها TES في أماكن محددة.', 'Grey hematite has a thermal-infrared signature TES found in specific places.'), t('هيلاس ليست منها.', 'Hellas is not among them.')]],
  mag: [[t('نجمع ثلاث علامات على صخر بازلتي داكن.', 'We add three signs of dark basaltic rock.'), t('الماغنتيت معدن ثانوي في البازلت ولا يُرى من المدار.', 'Magnetite is an accessory mineral in basalt and cannot be seen from orbit.')], [t('فوق 580 °م يفقد الماغنتيت مغنطته.', 'Above 580 °C magnetite loses its magnetisation.'), t('لذلك لا تنفع الخرائط المغناطيسية في هيلاس.', 'So magnetic maps do not help in Hellas.')]],
  comm: [[t('نجمع الدقائق التي يكون فيها مدار فوق الأفق المحلي.', 'We add the minutes an orbiter is above the local horizon.'), t('العربة ترسل بياناتها عبر المدارات لا مباشرة للأرض.', 'The rover relays data through orbiters, not straight to Earth.')]],
});
function chain(tr) {
  const id = tr.id;
  if (id === 'atm') return [[n('s', 'MOLA + HRSC'), t('الارتفاع h', 'elevation h'), n('c', 'P = P₀e^(−h/H)'), '÷ g', n('c', t('عمود الهواء', 'air column')), t('ميل RAD المقاس', 'RAD slope'), n('o', t('الجرعة', 'dose'))], [n('c', 'P'), '÷ R·T', n('o', t('الكثافة', 'density'))], [n('c', 'P'), t('كلاوزيوس-كلابيرون', 'Clausius–Clapeyron'), n('c', t('درجة الغليان', 'boiling point')), '→', n('o', t('نافذة الماء السائل', 'liquid window'), 'liq')]];
  if (id === 'terrain') return [[n('s', 'MOLA + HRSC'), 'Horn', n('c', t('الميل', 'slope')), t('هرست', 'Hurst'), n('c', 'p_S')], [n('s', 'THEMIS'), t('خلط مكوّنين', 'two-component mix'), n('c', t('نسبة الصخور', 'rock fraction')), 'Golombek', n('c', 'p_R')], [n('s', 'THEMIS'), t('قصور < 150', 'inertia < 150'), n('c', 'p_D')], [n('c', 'p_S · p_R · p_D'), '1 − Π(1 − p)', n('o', t('احتمال عائق', 'obstacle chance')), '→', n('o', t('مخطط الطريق', 'route planner'))]];
  if (id === 'ice') return [[n('s', t('نيوترونات · حراري · أشكال · رادار', 'neutron · thermal · landforms · radar')), t('تصويت موزون', 'weighted vote'), n('p', 'SWIM'), t('أعلى قيمة حتى 5 م', 'best to 5 m'), n('o', t('اتساق الجليد', 'ice consistency')), '→', n('o', t('مؤشر الحياة', 'life index'), 'lifeP')]];
  if (id === 'hyd') return [[n('s', 'OMEGA + CRISM'), t('رصود مؤكدة', 'confirmed detections'), n('p', 'Carter 2013'), t('مسافة', 'distance'), n('o', t('أقرب رصد', 'nearest detection'))], [n('s', 'OMEGA'), t('بكسلات صالحة', 'valid pixels'), n('c', t('التغطية %', 'coverage %')), '→', n('o', t('هل الغياب دليل؟', 'is absence evidence?'))]];
  if (id === 'liq') return [[n('s', 'MOLA + HRSC'), 'h', n('c', 'P', 'atm'), t('كلاوزيوس-كلابيرون', 'Clausius–Clapeyron'), n('c', t('الغليان', 'boiling'))], [n('s', 'THEMIS'), t('قصور حراري', 'thermal inertia'), n('c', t('حرارة السطح ساعة بساعة', 'hourly surface temperature'))], [n('a', t('البياض، الغبار، بخار الماء', 'albedo, dust, vapour')), '→', n('c', t('حرارة السطح', 'surface temperature'))], [n('c', t('0 °م ≤ T ≤ الغليان', '0 °C ≤ T ≤ boiling')), t('40 تجربة', '40 runs'), n('o', t('احتمال النافذة', 'window chance')), '→', n('o', t('مؤشر الحياة الحالية', 'present-life index'), 'lifeP')]];
  if (id === 'fe') return [[n('s', 'OMEGA'), t('حزمة 0.53 ميكرون', '0.53 µm band'), n('p', 'BD530'), t('ترتيب عالمي', 'global rank'), n('o', t('درجة الأكسدة', 'oxidation'))], [n('s', 'TES (MGS)'), t('بصمة حرارية', 'thermal signature'), n('p', t('خريطة الهيماتيت', 'hematite map')), '→', n('o', t('لا هيماتيت بلوري', 'no crystalline hematite'))]];
  if (id === 'mag') return [[n('p', t('الخريطة الجيولوجية', 'geologic map')), '+', n('p', t('بيروكسين OMEGA', 'OMEGA pyroxene')), '+', n('p', t('البياض', 'albedo')), 'Σ', n('o', t('مؤشر 0–3', 'indicator 0–3'))], [n('s', 'MGS MAG/ER'), t('مغنطة القشرة', 'crustal field'), n('o', t('ممحوة في هيلاس', 'erased in Hellas'))]];
  if (id === 'lifeA') return [[n('s', 'MOLA + HRSC'), '→', n('c', t('مجرى · حوض', 'channel · basin'))], [n('s', 'THEMIS'), '→', n('c', t('رواسب ناعمة', 'fine sediment'))], [n('c', 'P', 'atm'), '→', n('c', t('حماية من الإشعاع', 'radiation shield'))], [n('p', 'SWIM', 'ice'), '→', n('c', t('جليد', 'ice'))], [n('c', 'F₁…F₅'), 'Σ wᵢFᵢ', n('o', t('المؤشر', 'index'))]];
  if (id === 'lifeP') return [[n('c', t('نافذة الماء', 'water window'), 'liq'), '30%', n('c', 'F')], [n('c', t('أعلى حرارة', 'peak temperature'), 'liq'), '20%', n('c', 'F')], [n('c', 'P', 'atm'), '20%', n('c', 'F')], [n('p', 'SWIM', 'ice'), '20%', n('c', 'F')], [n('c', 'F₁…F₅'), 'Σ wᵢFᵢ', n('o', t('المؤشر', 'index'))]];
  if (id === 'comm') return [[n('l', 'MRO · Odyssey · TGO'), t('مدارات', 'orbits'), n('c', t('ارتفاع المدار فوق الأفق', 'orbiter elevation'))], [n('s', 'MOLA + HRSC'), t('أفق التضاريس', 'terrain horizon'), n('c', t('حجب', 'masking')), '→', n('o', t('دقائق الاتصال', 'contact minutes'))]];
  return [];
}
// what is missing HERE, found from the numbers: [what is missing, what it does to the result, what would close it, severity 1–3]
function gaps(tr) {
  const id = tr.id, g = [], add = (m, e, x, s = 1) => g.push({ miss: m, effect: e, fix: x, sev: s });
  const has = (frag) => tr.inp.some((x) => (x.raw || '').includes(frag));
  if (id === 'terrain') { if (tr.inp.some((x) => x.tag === 'I')) add(t('لا قياس للقصور الحراري في هذه الخلية', 'no thermal-inertia measurement in this cell'), t('الصخور والرمل مقدّران من الجوار', 'rocks and sand are estimated from neighbours'), t('صورة THEMIS ليلية جديدة', 'a new THEMIS night image'), 3);
    add(t('صخور ومنحدرات أصغر من 200 م غير مرئية', 'rocks and slopes smaller than 200 m are unseen'), t('الاحتمال تقدير إحصائي لا عدّ فعلي', 'the chance is statistical, not a count'), t('صورة HiRISE (0.3 م) ونموذج ارتفاع منها', 'a HiRISE image (0.3 m) and its DEM'), 2); }
  if (id === 'atm') { add(t('لا قياس مباشر للضغط في هيلاس', 'no direct pressure measurement in Hellas'), t('الضغط محسوب من الارتفاع ± 10% موسمياً', 'pressure is computed from elevation, ±10% by season'), t('محطة أرصاد على السطح لسنة كاملة', 'a surface weather station for a full year'), 2);
    const col = O(tr, 2); if (col > 25.7) add(t('عمود الهواء هنا خارج المدى الذي قاسه RAD (18.9–25.7 غ/سم²)', 'the air column here is outside the range RAD sampled (18.9–25.7 g/cm²)'), t('الجرعة استقراء خطي', 'the dose is a linear extrapolation'), t('كاشف إشعاع في قاع هيلاس', 'a radiation detector on the Hellas floor'), 2);
    add(t('لا نحسب حجب الجدران ولا العواصف الشمسية', 'wall shielding and solar storms are not modelled'), t('الجرعة الحقيقية قد تنقص قرب الجروف وتزيد أثناء العواصف', 'true dose may be lower near cliffs and higher in storms'), t('نموذج أفق من ارتفاعات دقيقة', 'a horizon model from fine topography'), 1); }
  if (id === 'ice') { add(t('بكسل البيانات 3 كم لنقطة واحدة', 'a 3 km pixel for a single point'), t('مكان الجليد داخل البكسل غير معروف', 'where the ice sits inside the pixel is unknown'), t('رادار أرضي أو حفر', 'ground radar or drilling'), 2); if (!(V(tr, 'ice') === V(tr, 'ice'))) add(t('لا تغطية SWIM هنا', 'no SWIM coverage here'), t('لا حكم على الجليد', 'no verdict on ice'), '—', 3);
    add(t('الاتساق ليس كمية ولا نقاوة', 'consistency is not an amount or a purity'), t('لا نعرف كم ماء يمكن استخراجه', 'we do not know how much water can be extracted'), t('مطياف نيوترونات على العربة', 'a neutron spectrometer on the rover'), 1); }
  if (id === 'hyd') { const cov = tr.inp[1]?.v ?? 0; add(t(`طيف OMEGA الصالح ${f(cov, 0)}% فقط ضمن 10 كم`, `usable OMEGA spectra only ${f(cov, 0)}% within 10 km`), cov > 50 ? t('الغياب ذو دلالة', 'absence is meaningful') : t('غياب المعادن المائية غير حاسم', 'absence of hydrated minerals is inconclusive'), t('رصدة CRISM مستهدفة (18 م)', 'a targeted CRISM observation (18 m)'), cov > 50 ? 1 : 3); }
  if (id === 'liq') { add(t('البياض وعتامة الغبار وبخار الماء غير مقاسة هنا', 'albedo, dust opacity and vapour are not measured here'), t('نأخذ قيماً مناخية ونغيّرها في التجارب', 'we use climatology and vary it in the runs'), t('قياسات TES/THEMIS محلية وموسم كامل من الأرصاد', 'local TES/THEMIS data and a season of weather'), 2);
    if (!tr.mc) add(t('حرارة النقطة لم تُحسب بعد', 'point temperature not computed yet'), t('الرقم من خريطة 1.6 كم', 'the number comes from the 1.6 km map'), t('انتظر ثوانٍ', 'wait a few seconds'), 1);
    add(t('لا رصد مباشر لماء سائل', 'no direct observation of liquid water'), t('«ممكن فيزيائياً» لا «موجود»', '“physically possible”, not “present”'), t('مسبار رطوبة وموصلية في التربة', 'a soil humidity/conductivity probe'), 2); }
  if (id === 'fe') { if (has('لا بيانات') || has('no data')) add(t('لا طيف OMEGA في بكسل النقطة', 'no OMEGA spectrum in this pixel'), t('القيمة من أقرب بكسل صالح', 'the value comes from the nearest valid pixel'), t('رصدة CRISM مستهدفة', 'a targeted CRISM observation'), 3);
    add(t('لا خريطة هيماتيت بلوري بدقة أفضل من 3 كم', 'no crystalline-hematite map finer than 3 km'), t('رواسب صغيرة قد لا تُرى', 'small deposits could be missed'), t('مطياف حراري على العربة', 'a thermal spectrometer on the rover'), 1); }
  if (id === 'mag') add(t('لا يوجد قياس مداري مباشر للماغنتيت', 'there is no direct orbital measurement of magnetite'), t('المؤشر يدل على نوع الصخر لا على المعدن', 'the indicator points to rock type, not the mineral'), t('مقياس مغناطيسية أو مطياف موسباور على السطح', 'a magnetometer or Mössbauer spectrometer on the surface'), 3);
  if (id === 'lifeA' || id === 'lifeP') { add(t('لا رصد لمعادن مائية هنا', 'no hydrated minerals detected here'), t('ينقص أقوى دليل على بيئة مائية قديمة', 'the strongest evidence of an old aqueous setting is missing'), t('رصدة CRISM مستهدفة', 'a targeted CRISM observation'), 2);
    add(t('الأوزان حكم علمي لا قياس', 'the weights are a scientific judgement, not a measurement'), t('نختبر ثبات الترتيب بتغيير الأوزان', 'we test rank stability by varying them'), t('معايرة على مواقع معروفة (جيزيرو، غيل)', 'calibration on known sites (Jezero, Gale)'), 1); }
  if (id === 'comm') add(t('مدارات مبسطة وشبكة 3.2 كم', 'simplified orbits and a 3.2 km grid'), t('الدقائق تقريبية', 'minutes are approximate'), t('عناصر مدارية محدّثة من SPICE', 'current SPICE orbital elements'), 1);
  return g;
}
export function enrich(tr) {
  if (!tr || tr.rich) return tr; tr.rich = true; const id = tr.id;
  for (const x of tr.inp) if (x.tag === 'M' && x.src?.kind === 'P') x.tag = 'P';
  tr.consts = id === 'atm' ? C('P0', 'H', 'g', 'R', 'Ptp', 'DG', 'c0', 'Q') : id === 'terrain' ? C('lim', 'Dc', 'If', 'Hu') : id === 'liq' ? C('Ptp', 'A', 'eps', 'P0', 'H') : id === 'lifeP' ? C('aw', 'Tlife') : [];
  const say = SAY()[id] || [], map = id === 'liq' && tr.st.length === 2 ? [0, 3] : null; tr.st.forEach((s, k) => { const q = say[map ? map[k] : k]; if (q) { s.say = q[0]; s.why = q[1]; } });
  tr.chain = chain(tr); tr.gaps = gaps(tr);
  const sev = tr.gaps.reduce((m, g) => Math.max(m, g.sev), 0); if (sev >= 3) tr.conf = 'l'; else if (sev === 2 && tr.conf === 'h') tr.conf = 'm';
  return tr;
}
// traffic lights for the mission designer + Earth comparisons, from the point's traces
export function pointDecision(M0) {
  const p = V(M0.terrain, 'rough'), sl = V(M0.terrain, 'slope'), ice = V(M0.ice, 'ice'), liq = V(M0.liq, 'liq'), dose = V(M0.atm, 'dose'), P = V(M0.atm, 'pres'), com = V(M0.comm, 'comm'), la = V(M0.lifeA, 'lifeA'), rk = O(M0.lifeA, 1), ann = O(M0.atm, 4);
  const d = [];
  d.push({ k: t('البناء والحركة', 'Build / drive'), lvl: p < 5 && sl < 5 ? 'g' : p < 20 && sl < 15 ? 'y' : 'r', txt: p < 5 && sl < 5 ? t(`أرض مستوية وآمنة: ميل ${f(sl, 1)}° واحتمال عائق ${f(p, 1)}%`, `flat, safe ground: slope ${f(sl, 1)}°, obstacle chance ${f(p, 1)}%`) : t(`ميل ${f(sl, 1)}° واحتمال عائق ${f(p, 0)}%`, `slope ${f(sl, 1)}°, obstacle chance ${f(p, 0)}%`), go: 'terrain' });
  d.push({ k: t('الماء (مورد)', 'Water (resource)'), lvl: ice >= 0.5 ? 'g' : ice > 0 ? 'y' : 'r', txt: ice >= 0.5 ? t(`جليد مدفون مرجّح حتى 5 م (اتساق ${f(ice, 2)} من 1)`, `buried ice likely within 5 m (consistency ${f(ice, 2)} of 1)`) : ice > 0 ? t(`دليل جزئي على جليد (${f(ice, 2)})`, `partial evidence of ice (${f(ice, 2)})`) : t('لا دليل على جليد قريب', 'no evidence of near-surface ice'), go: 'ice' });
  d.push({ k: t('الحياة', 'Life'), lvl: rk >= 85 ? 'g' : rk >= 50 ? 'y' : 'r', txt: t(`مؤشر الحياة القديمة ${f(la, 0)}/100: أفضل من ${f(rk, 0)}% من المنطقة؛ نافذة ماء سائل ${f(liq, 0)}% هذا الموسم`, `ancient-life index ${f(la, 0)}/100: better than ${f(rk, 0)}% of the area; liquid window ${f(liq, 0)}% this season`), go: 'lifeA' });
  d.push({ k: t('الإشعاع', 'Radiation'), lvl: dose < 205 ? 'g' : dose < 215 ? 'y' : 'r', txt: t(`${f(dose, 0)} ميكروغراي/يوم (${f(ann, 0)} ملي سيفرت/سنة): ${dose < 210 ? 'أقل من' : 'أعلى من'} موقع كيوريوسيتي`, `${f(dose, 0)} µGy/day (${f(ann, 0)} mSv/yr): ${dose < 210 ? 'below' : 'above'} the Curiosity site`), go: 'atm' });
  d.push({ k: t('الاتصال', 'Comms'), lvl: com >= 30 ? 'g' : com >= 10 ? 'y' : 'r', txt: com === com && com !== undefined ? t(`${f(com, 0)} دقيقة اتصال بالمدارات في يوم العمل`, `${f(com, 0)} relay minutes in the working day`) : t('يُحسب…', 'computing…'), go: 'comm' });
  const earth = [t(`الضغط ${f(P / 1013.25, 1)}% من ضغط الأرض عند سطح البحر`, `Pressure is ${f(P / 1013.25, 1)}% of Earth’s at sea level`), t(`الجرعة اليومية تعادل نحو ${f(dose * 3.05 / 100, 0)} صور أشعة للصدر (0.1 ملي سيفرت للصورة)`, `Daily dose ≈ ${f(dose * 3.05 / 100, 0)} chest X-rays (0.1 mSv each)`), t(`الجرعة السنوية نحو ${f(ann / 2.4, 0)} ضعف الخلفية الطبيعية على الأرض (2.4 ملي سيفرت)`, `Yearly dose ≈ ${f(ann / 2.4, 0)}× Earth’s natural background (2.4 mSv)`)];
  return { d, earth };
}
// all gaps of a point, worst first (for the «what we are missing» summary)
export const allGaps = (M0) => Object.values(M0).flatMap((tr) => (tr.gaps || []).map((g) => ({ ...g, from: tr.title, id: tr.id }))).sort((a, b) => b.sev - a.sev);
void S;
