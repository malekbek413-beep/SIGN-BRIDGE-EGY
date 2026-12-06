(() => {
  const $ = (selector) => document.querySelector(selector);
  const arabicNorm = (value) => value.toLocaleLowerCase('ar-EG')
    .normalize('NFKD').replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[؟?!.,،؛:]/g, ' ').replace(/\s+/g, ' ').trim();

  const lexicon = [
    { keys: ['حروف', 'ابجديه', 'هجاء', 'الحروف', 'الفبا'], answer: 'الأبجدية العربية فيها ٢٨ حرفًا. اختار حرف من لوحة الدروس، وبعدها كرّره قدام المراية.' },
    { keys: ['ارقام', 'عدد', 'اعداد', 'رقم', 'العد'], answer: 'افتح تبويب الأرقام في الدروس. هنتمرّن على الأرقام من صفر لتسعة خطوة خطوة.' },
    { keys: ['تهجي اسمي', 'هجاء اسمي', 'تهجئه اسمي', 'اسمي بالاشاره'], answer: 'اكتب الاسم في خانة «تهجئة اسمك» وهتشوف الحروف مرتبة. ده تهجي إصبعي للحروف، مش معنى الاسم ولا اسم إشارة خاص.' },
    { keys: ['اشاره', 'لغه الاشاره', 'الصم', 'اتواصل'], answer: 'لغة الإشارة لغة بصرية لها كلمات وحركات وتعبيرات وجه. الحروف بالأصابع طريقة لتهجئة الكلمات والأسماء اللي ملهاش إشارة خاصة.' },
    { keys: ['كاميرا', 'اصور', 'حركه ايدي'], answer: 'الكاميرا هنا مرآة تدريب: بتعرضك مباشرة بس ومش بتعرف الإشارة. اختار حركة من درس موثوق واتدرّب عليها.' },
    { keys: ['ميكروفون', 'صوت', 'اسمعني', 'اتكلم'], answer: 'اضغط علامة الميكروفون واسأل بالعربي. لو متصفحك بيدعم التعرف على الكلام، هحوّل سؤالك لنص. لو الزر مش شغال اكتب سؤالك.' },
    { keys: ['اختبار', 'نجوم', 'درجات', 'كويز'], answer: 'روح لقسم «اختبر نفسك» وجاوب على خمس أسئلة. الأسئلة بتتغيّر في كل مرة والنجوم بتتجمع عندك على الجهاز.' },
    { keys: ['انت مين', 'اسمك', 'وي بوي', 'وي جيرل', 'مين انت'], answer: 'إحنا وي بوي ووي جيرل، أصحابك من مدرسة WE للتكنولوجيا التطبيقية! موجودين عشان نشجّعك تتعلم.' },
    { keys: ['صباح الخير', 'سلام', 'شكرا', 'شكرا لكم'], answer: 'كلمة جميلة! شوف فيديوهات التعلّم علشان تشوف أداء التحية والإشارات من مترجم أو معلم.' },
    { keys: ['خصوصيه', 'بيانات', 'يتحفظ', 'يتسجل'], answer: 'اسم الترحيب والنجوم محفوظين على جهازك. لو ولي أمرك فعّل المساعد الذكي، الأسئلة وآخر الرسائل تُرسل لمزوّد الخدمة، لكن اسم خانة الترحيب مش بيتبعت لوحده.' },
    { keys: ['نصيحه', 'اتعلم', 'اذاكر', 'ابدأ'], answer: 'خد درس صغير كل يوم، شاهد الحركة من شخص متمكّن، وكررها بهدوء. التعلّم مع صديق أو معلم بيخلّيها أمتع!' },
    { keys: ['عامل ايه', 'ازيك', 'كيف حالك', 'اخبارك'], answer: 'أنا كويس ومبسوط إنك بتتعلم معانا 😊 وإنت عامل إيه؟' },
    { keys: ['صعب', 'مش فاهم', 'مش فاهمه', 'ساعدني', 'مش عارف'], answer: 'ولا يهمك، ناخدها واحدة واحدة. تحب نبدأ بحرف ولا رقم؟' },
    { keys: ['اسمي حلو', 'اسمي جميل', 'اسمي'], answer: 'أكيد اسمك جميل ومميز! اكتبه في خانة تهجئة الاسم وشوف حروفه بالترتيب ✨' },
    { keys: ['قصه', 'احكيلي', 'حكايه'], answer: 'كان يا ما كان، طفل تعلّم إشارة «صباح الخير»، فابتسم له صديق جديد. إشارة صغيرة فتحت باب صداقة كبيرة! 🌈' },
    { keys: ['يعني ايه', 'معنى'], answer: 'اكتب الكلمة اللي عايز تعرف معناها كاملة. أقدر أساعدك في أساسيات الموقع، وللإشارة نفسها شوف فيديو معلم متخصص.' }
  ];

  function findAnswer(question) {
    const q = arabicNorm(question);
    if (q.includes('اسمي') && /(حلو|جميل|مميز|مميزه)/u.test(q)) return 'طبعًا اسمك جميل ومميز! اكتبه في خانة تهجئة الاسم وشوف حروفه بالترتيب ✨';
    for (const item of lexicon) if (item.keys.some((key) => q.includes(arabicNorm(key)))) return item.answer;
    const letter = q.match(/حرف\s*([ابتثجحخدذرزسشصضطظعغفقكلمنهوي])/u)?.[1] || q.split(' ').find((word) => Array.from(word).length === 1 && 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي'.includes(word));
    if (letter && /ازاي|كيف|حرف/.test(q)) return `سؤالك عن حرف ${letter}. اختاره من لوحة الحروف في الدروس. وضعيات اليد في الصورة المرفقة محتاجة مراجعة من معلّم لغة إشارة مصرية قبل اعتمادها.`;
    return 'لسه ما عنديش إجابة مؤكدة للسؤال ده. اسألني عن الحروف أو الأرقام أو التهجئة، أو اسأل معلّمك عن الإشارات الجديدة 😊';
  }

  function arabicVoice() {
    if (!('speechSynthesis' in window)) return null;
    const voices = speechSynthesis.getVoices();
    return voices.find((voice) => /^ar-EG/i.test(voice.lang)) || voices.find((voice) => /^ar([_-]|$)/i.test(voice.lang)) || null;
  }

  let waitingForArabicVoice = false;
  function speakArabic(text) {
    if (!('speechSynthesis' in window)) { toast('النطق الصوتي غير متاح في هذا المتصفح.'); return; }
    const voice = arabicVoice();
    if (!voice) {
      if (!speechSynthesis.getVoices().length && !waitingForArabicVoice) {
        waitingForArabicVoice = true;
        speechSynthesis.addEventListener('voiceschanged', () => { waitingForArabicVoice = false; speakArabic(text); }, { once: true });
        window.setTimeout(() => { if (waitingForArabicVoice) { waitingForArabicVoice = false; toast('مش لاقي صوت عربي على الجهاز. فعّل صوتًا عربيًا من إعدادات النظام.'); } }, 2200);
        return;
      }
      toast('مش لاقي صوت عربي على الجهاز. فعّل صوتًا عربيًا من إعدادات النظام.'); return;
    }
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.9;
    speechSynthesis.speak(utterance);
  }

  function appendBot(text) {
    const windowEl = $('#chatWindow');
    const row = document.createElement('div');
    row.className = 'chat-message bot-message';
    const words = document.createElement('span');
    words.textContent = text;
    const listen = document.createElement('button');
    listen.className = 'chat-speak';
    listen.type = 'button';
    listen.textContent = '🔊 اسمع';
    listen.setAttribute('aria-label', 'استمع إلى الإجابة');
    listen.addEventListener('click', () => speakArabic(text));
    row.append(words, listen);
    windowEl.append(row);
    windowEl.scrollTop = windowEl.scrollHeight;
  }

  const firstBotMessage = $('#chatWindow .bot-message');
  if (firstBotMessage && !firstBotMessage.querySelector('.chat-speak')) {
    const button = document.createElement('button');
    button.className = 'chat-speak'; button.type = 'button'; button.textContent = '🔊 اسمع';
    button.onclick = () => speakArabic(firstBotMessage.textContent.replace('🔊 اسمع', '').trim());
    firstBotMessage.append(button);
  }

  let aiEnabled = false;
  let aiProviderName = 'مساعد الدروس';
  let aiConsent = false;
  let sendingMessage = false;
  const chatHistory = [];
  const consentRow = $('#aiConsentRow');
  const consentInput = $('#aiParentConsent');
  const configState = $('#aiConfigState');
  const providerLabel = $('#aiProviderName');
  if (location.hostname.endsWith('.github.io')) {
    configState.textContent = 'المساعد الذكي غير مهيّأ على النسخة العامة بعد؛ إجابات الدروس المحلية متاحة الآن.';
  } else {
    fetch('/api/config').then(response => response.ok ? response.json() : null).then(config => {
      if (!config) { configState.textContent = 'الخادم غير متصل؛ إجابات الدروس المحلية متاحة.'; return; }
      aiEnabled = config.enabled === true;
      aiProviderName = config.providerName || aiProviderName;
      if (aiEnabled) {
        providerLabel.textContent = aiProviderName;
        consentRow.hidden = false;
        configState.textContent = 'المساعد الذكي جاهز. لا يُرسل السؤال إلا بعد موافقة وليّ الأمر.';
      } else {
        configState.textContent = 'المساعد الذكي غير مهيّأ. استخدم الإجابات التعليمية المحلية إلى أن يضبط المسؤول خدمة الخادم.';
      }
    }).catch(() => { configState.textContent = 'الخادم غير متصل؛ إجابات الدروس المحلية متاحة.'; });
  }
  consentInput.onchange = () => { aiConsent = consentInput.checked; };

  async function submitQuestion(question) {
    if (sendingMessage) return;
    sendingMessage = true;
    const windowEl = $('#chatWindow');
    const userRow = document.createElement('div');
    userRow.className = 'chat-message user-message';
    userRow.textContent = question;
    windowEl.append(userRow);
    windowEl.scrollTop = windowEl.scrollHeight;
    const input = $('#chatInput'); input.value = '';
    let answer = findAnswer(question);
    if (aiEnabled && aiConsent) {
      chatHistory.push({ role: 'user', content: question.slice(0, 600) });
      try {
        const response = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ parentConsent: true, messages: chatHistory.slice(-8) }) });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'AI_UNAVAILABLE');
        answer = payload.answer;
        chatHistory.push({ role: 'assistant', content: answer });
        while (chatHistory.length > 8) chatHistory.shift();
      } catch (error) {
        toast(error.message === 'AI_NOT_CONFIGURED' ? 'خدمة المساعد غير مهيّأة على الخادم؛ استخدمت الإجابة المحلية.' : 'ما قدرتش أوصل للمساعد الذكي؛ استخدمت الإجابة المحلية.');
        chatHistory.pop();
      }
    }
    appendBot(answer);
    sendingMessage = false;
  }

  $('#chatForm').onsubmit = (event) => {
    event.preventDefault();
    const input = $('#chatInput');
    const question = input.value.trim();
    if (!question) return;
    void submitQuestion(question);
  };
  document.querySelectorAll('.quick-questions button').forEach((button) => {
    button.onclick = () => { $('#chatInput').value = button.dataset.question || button.textContent; $('#chatForm').requestSubmit(); };
  });

  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voiceButton = $('#chatVoiceButton');
  if (Recognition) {
    const chatRecognition = new Recognition();
    chatRecognition.lang = 'ar-EG';
    chatRecognition.interimResults = false;
    chatRecognition.maxAlternatives = 1;
    chatRecognition.onstart = () => { voiceButton.classList.add('is-listening'); voiceButton.textContent = '🔴'; };
    chatRecognition.onend = () => { voiceButton.classList.remove('is-listening'); voiceButton.textContent = '🎙️'; };
    chatRecognition.onerror = (event) => toast(event.error === 'not-allowed' ? 'اسمح للمتصفح باستخدام الميكروفون لو عايز تسأل بصوتك.' : 'ما سمعتش السؤال كويس. جرّب تاني أو اكتبه.');
    chatRecognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (!transcript) return;
      $('#chatInput').value = transcript;
      $('#chatForm').requestSubmit();
    };
    voiceButton.onclick = () => { try { chatRecognition.start(); } catch { toast('استنى لحظة ثم جرّب الميكروفون تاني.'); } };
  } else {
    voiceButton.onclick = () => toast('التعرّف على الكلام غير مدعوم هنا. اكتب سؤالك بدلًا منه.');
  }

  const spellForm = $('#spellNameForm');
  const spellInput = $('#signNameInput');
  const result = $('#spellingResult');
  const specialNames = { 'ء': 'همزة', 'ة': 'تاء مربوطة', 'أ': 'ألف بهمزة', 'إ': 'ألف بهمزة', 'آ': 'ألف ممدودة', 'ؤ': 'واو بهمزة', 'ئ': 'ياء بهمزة', 'ى': 'ألف مقصورة' };
  function spellName(value) {
    const clean = value.normalize('NFKC').replace(/[\u064B-\u065F\u0670ـ\u200e\u200f\u202a-\u202e]/g, '').replace(/ك/g, 'ك').replace(/ی/g, 'ي').replace(/ک/g, 'ك').trim();
    const words = clean.split(/\s+/).map(word => Array.from(word)).filter(word => word.length);
    const chars = words.flat();
    if (!chars.length) { toast('اكتب الاسم الأول عشان نعرض حروفه.'); return; }
    const names = new Map(A);
    result.replaceChildren();
    result.classList.add('has-spelling');
    let index = 0;
    words.forEach((word, wordIndex) => {
      const group = document.createElement('div'); group.className = 'spelling-word';
      word.forEach((raw) => {
        index++;
        const simple = ({ 'أ':'ا', 'إ':'ا', 'آ':'ا', 'ٱ':'ا', 'ى':'ي' })[raw] || raw;
        const known = names.get(simple);
        const card = document.createElement('div');
        card.className = `spelling-letter ${known ? '' : 'spelling-special'}`;
        const order = document.createElement('small'); order.textContent = `حرف ${ar(index)}`;
        const glyph = document.createElement('b'); glyph.textContent = raw;
        const label = document.createElement('span'); label.textContent = known || specialNames[raw] || 'حرف يحتاج مراجعة';
        card.append(order, glyph, label);
        group.append(card);
      });
      result.append(group);
      if (wordIndex < words.length - 1) { const gap = document.createElement('i'); gap.className = 'spelling-word-gap'; gap.setAttribute('aria-label', 'فاصل بين الكلمات'); result.append(gap); }
    });
    const note = document.createElement('p');
    note.className = 'spelling-sequence-note';
    note.textContent = 'الترتيب يبدأ من أول حرف في الاسم؛ أشكال حروف اليد تحتاج إلى مرجع مصوّر معتمد.';
    result.append(note);
    const listen = document.createElement('button');
    listen.className = 'spell-name-audio'; listen.type = 'button'; listen.textContent = '🔊 اسمع أسماء الحروف';
    listen.onclick = () => speakArabic(words.map(word => word.map((ch) => names.get(({ 'أ':'ا', 'إ':'ا', 'آ':'ا', 'ٱ':'ا', 'ى':'ي' })[ch] || ch) || specialNames[ch] || ch).join('، ')).join('، ... '));
    result.append(listen);
  }
  spellForm.onsubmit = (event) => { event.preventDefault(); spellName(spellInput.value); };
  $('#useChildName').onclick = () => {
    const name = $('#childName').value.trim() || localStorage.getItem('sbe-name') || '';
    if (!name) { toast('اكتب اسمك في خانة الترحيب بالأعلى الأول.'); return; }
    spellInput.value = name;
    spellName(name);
  };
  $('#nameForm').addEventListener('submit', () => { spellInput.value = $('#childName').value.trim(); });
  const savedName = localStorage.getItem('sbe-name');
  if (savedName) { spellInput.value = savedName; spellName(savedName); }
})();
