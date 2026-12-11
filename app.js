(function () {
  "use strict";

  const $ = (selector, scope) => (scope || document).querySelector(selector);
  const $$ = (selector, scope) => Array.from((scope || document).querySelectorAll(selector));
  const digits = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  const byId = (id) => document.getElementById(id);
  const chatLog = byId("chatLog");
  const chatInput = byId("chatInput");
  const chatForm = byId("chatForm");
  const sendButton = $(".send-button");
  const parentConsent = byId("parentConsent");
  const consentRow = byId("consentRow");
  const welcomeMessage = byId("welcomeMessage");
  const toast = byId("toast");
  let childNickname = "";
  let aiReady = false;
  let apiBusy = false;
  let toastTimer;
  let conversation = [];
  let recognition = null;
  let listening = false;
  let totalStars = 0;

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2900);
  }

  function cleanText(value) {
    return String(value || "").replace(/[\u0000-\u001f\u007f]/g, "").trim();
  }

  function updateAssistantMode(live) {
    const status = byId("assistantStatus");
    const statusText = $("span", status);
    const mode = byId("chatMode");
    const disclaimer = byId("botDisclaimer");
    aiReady = Boolean(live);
    if (aiReady) {
      status.classList.add("is-live");
      statusText.textContent = "الذكاء الاصطناعي متصل";
      mode.textContent = "مساعد ذكي";
      disclaimer.textContent = "محادثة الذكاء الاصطناعي ترسل نص الرسائل الأخيرة فقط بعد موافقة وليّ الأمر. لا تستخدمها لترجمة حركة اليد.";
      consentRow.hidden = false;
    } else {
      status.classList.remove("is-live");
      statusText.textContent = "مساعد تجريبي";
      mode.textContent = "إجابات تعليمية";
      disclaimer.textContent = "وضع تجريبي: إجابات تعليمية محدودة، من غير ترجمة لحركات اليد أو الكلام إلى إشارات.";
      consentRow.hidden = true;
    }
  }

  function configureChatService() {
    const customUrl = typeof window.SIGN_BRIDGE_API_URL === "string" ? window.SIGN_BRIDGE_API_URL.trim() : "";
    const isPages = window.location.hostname.endsWith("github.io");
    const apiBase = customUrl.replace(/\/+$/, "") || (isPages ? "" : window.location.origin);
    if (!apiBase) {
      updateAssistantMode(false);
      return;
    }
    fetch(apiBase + "/api/status", { headers: { Accept: "application/json" } })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => updateAssistantMode(Boolean(data && data.aiAvailable)))
      .catch(() => updateAssistantMode(false));
  }

  function appendMessage(text, role, source) {
    const article = document.createElement("article");
    article.className = "chat-message " + (role === "user" ? "user-message" : "bot-message");
    const avatar = document.createElement("span");
    avatar.className = "message-avatar " + (role === "user" ? "user-avatar" : "boy-avatar");
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = role === "user" ? "أ" : "و";
    const content = document.createElement("div");
    content.className = "message-content";
    const name = document.createElement("span");
    name.className = "message-name";
    name.textContent = role === "user" ? "أنت" : source === "ai" ? "مساعد وي بوي ووي جيرل" : "إجابة تعليمية";
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    content.append(name, paragraph);
    if (role !== "user") {
      const tools = document.createElement("div");
      tools.className = "message-tools";
      const speakButton = document.createElement("button");
      speakButton.type = "button";
      speakButton.textContent = "اسمع الإجابة 🔊";
      speakButton.addEventListener("click", () => speak(text));
      tools.appendChild(speakButton);
      content.appendChild(tools);
    }
    article.append(avatar, content);
    chatLog.appendChild(article);
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  function showTyping() {
    const article = document.createElement("article");
    article.className = "chat-message bot-message";
    article.id = "typingMessage";
    const avatar = document.createElement("span");
    avatar.className = "message-avatar boy-avatar";
    avatar.textContent = "و";
    avatar.setAttribute("aria-hidden", "true");
    const dots = document.createElement("span");
    dots.className = "typing-dots";
    dots.setAttribute("aria-label", "المساعد بيكتب");
    dots.innerHTML = "<i></i><i></i><i></i>";
    article.append(avatar, dots);
    chatLog.appendChild(article);
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  function hideTyping() {
    const node = byId("typingMessage");
    if (node) node.remove();
  }

  function normalizeArabic(text) {
    return cleanText(text)
      .toLowerCase()
      .replace(/[ًٌٍَُِّْـ]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/[؟?!.,،؛:]/g, " ");
  }

  function localAnswer(question) {
    const text = normalizeArabic(question);
    if (/^(اهلا|مرحبا|السلام عليكم|هاي|hello|hi)/.test(text)) {
      return "أهلاً بيك! 💜 اسألنا عن لغة الإشارة أو اختار سؤالًا مقترحًا، وبعدها جرّب تحدّي الأصدقاء.";
    }
    if (/عالم|واحده|واحد|امريكي|امريكا|asl|انجليزي/.test(text)) {
      return "لأ، لغات الإشارة مش واحدة في العالم. كل مجتمع عنده لغته وتاريخه، فالإشارة المصرية تختلف عن لغات تانية زي ASL.";
    }
    if (/اسم|اسمي|اسماء/.test(text)) {
      return "فيه فرق بين اسم الإشارة اللي يختاره مجتمع الصم للشخص، وبين تهجئة الاسم. ما نخترعش اسم إشارة من نفسنا؛ اسأل معلّمًا أو شخصًا أصمًا عن الطريقة المناسبة.";
    }
    if (/حركه|حركات|ترجم|ترجمه|كاميرا|صوره|صوت.*اشاره|اشاره.*كلمه/.test(text)) {
      return "المساعد هنا مش بيحلّل حركة اليد ومش بيترجم الكلام لإشارات. عشان تتعلم حركة صحيحة، ارجع لمعلّم لغة إشارة مصرية أو مصدر راجعه مختص.";
    }
    if (/احترام|اتواصل|اتكلم|اصم|سمع|انتباه|افهم/.test(text)) {
      return "اسأل الشخص نفسه عن طريقة التواصل اللي يفضّلها، وخليك مواجه له في إضاءة كويسة. كل شخص له تفضيلاته، فاسمع منه بدل ما نفترض.";
    }
    if (/اتعلم|تعلم|ابدأ|اذاكر|المذاكره|مذاكره|اتدرب/.test(text)) {
      return "ابدأ مع معلّم أو مصدر موثوق من مجتمع الصم، واتدرّب شوية كل يوم. كرّر اللي اتعلمته واسأل عن أي حركة مش متأكد منها بدل ما تخمّن.";
    }
    if (/لغة|اشاره|اشارات/.test(text)) {
      return "لغة الإشارة لغة طبيعية لها قواعد وتعبير بصري وجسدي، ومش مجرد حركة يد لكل كلمة. التفاصيل والحركات تتعلمها من معلّم مؤهل ومصادر يراجعها مجتمع الصم.";
    }
    if (/اختبار|تحدي|نجوم|لعب/.test(text)) {
      return "تحدّي الأصدقاء تحت هنا! وي بوي ووي جيرل مجهزين أسئلة جديدة. جاوب، واتعلم من الإجابة سواء كانت صح أو غلط.";
    }
    return "أقدر أساعدك بمعلومات عامة عن التواصل ولغة الإشارة، لكن إجابات الوضع التجريبي محدودة. جرّب سؤالًا عن اختلاف لغات الإشارة أو التواصل باحترام، وما أقدرش أؤكد حركة إشارة من غير مرجع مختص.";
  }

  function displayBusy(isBusy) {
    apiBusy = isBusy;
    sendButton.disabled = isBusy;
    sendButton.textContent = isBusy ? "لحظة…" : "إرسال ↑";
  }

  async function askServer(messages) {
    const customUrl = typeof window.SIGN_BRIDGE_API_URL === "string" ? window.SIGN_BRIDGE_API_URL.trim() : "";
    const isPages = window.location.hostname.endsWith("github.io");
    const apiBase = customUrl.replace(/\/+$/, "") || (isPages ? "" : window.location.origin);
    if (!apiReadyForRequest() || !apiBase) return null;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 24000);
    try {
      const response = await fetch(apiBase + "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ messages: messages.slice(-8) }),
        signal: controller.signal
      });
      if (!response.ok) throw new Error("chat service response");
      const data = await response.json();
      if (!data || typeof data.answer !== "string" || !data.answer.trim()) throw new Error("empty assistant response");
      return data.answer.trim();
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function apiReadyForRequest() {
    return aiReady && parentConsent.checked;
  }

  async function sendQuestion(rawQuestion) {
    if (apiBusy) return;
    const question = cleanText(rawQuestion).slice(0, 500);
    if (!question) return;
    appendMessage(question, "user");
    conversation.push({ role: "user", text: question });
    conversation = conversation.slice(-8);
    chatInput.value = "";
    showTyping();
    displayBusy(true);
    let answer = "";
    let source = "local";
    if (aiReady && !parentConsent.checked) {
      answer = localAnswer(question);
      showToast("لاستخدام المساعد الذكي، يحتاج وليّ الأمر إلى تأكيد الموافقة.");
    } else if (aiReady) {
      try {
        answer = await askServer(conversation);
        source = "ai";
      } catch (_) {
        updateAssistantMode(false);
        answer = localAnswer(question);
        showToast("الاتصال بالمساعد الذكي غير متاح الآن؛ ظهرت إجابة تجريبية.");
      }
    } else {
      answer = localAnswer(question);
    }
    hideTyping();
    appendMessage(answer, "bot", source);
    conversation.push({ role: "assistant", text: answer });
    conversation = conversation.slice(-8);
    displayBusy(false);
    chatInput.focus();
  }

  function speak(text) {
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      showToast("ميزة القراءة الصوتية غير متاحة في هذا المتصفح.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "ar-EG";
    utterance.rate = 0.94;
    const voices = window.speechSynthesis.getVoices();
    const arabicVoice = voices.find((voice) => /^ar(-|_)/i.test(voice.lang));
    if (arabicVoice) utterance.voice = arabicVoice;
    window.speechSynthesis.speak(utterance);
  }

  const questions = [
    { q: "هل لغة الإشارة واحدة في كل العالم؟", a: ["أيوه، فيه لغة واحدة لكل الناس", "لأ، فيه لغات إشارة مختلفة", "لغة الإشارة هي الإيماءات العادية"], c: 1, why: "لغات الإشارة مختلفة بين المجتمعات والبلدان." },
    { q: "لو مش عارف إشارة، تعمل إيه؟", a: ["تخمن حركة من عندك", "تسأل الشخص أو معلّمًا موثوقًا", "تتجاهل الشخص"], c: 1, why: "السؤال باحترام ومراجعة مصدر موثوق أفضل من التخمين." },
    { q: "إزاي تلفت انتباه شخص أصم باحترام؟", a: ["تلوّح له بهدوء في مجال رؤيته", "تصيح من بعيد", "تحرك يده من غير استئذان"], c: 0, why: "التلويح البصري الهادئ مناسب غالبًا، والأفضل تسأل عن التفضيل." },
    { q: "مين يختار اسم الإشارة لشخص؟", a: ["أي حد يقابله", "الشخص ومجتمع الصم الذي ينتمي إليه", "الموقع الإلكتروني"], c: 1, why: "اسم الإشارة اختيار اجتماعي وشخصي، وما ينفعش نخترعه لشخص." },
    { q: "هل كل الأشخاص الصم بيستخدموا قراءة الشفاه؟", a: ["نعم، كلهم", "لا، التفضيلات والطرق مختلفة", "لا أحد يستخدمها"], c: 1, why: "طرق التواصل تختلف من شخص لآخر؛ اسأل الشخص عمّا يفضّله." },
    { q: "إيه اللي يساعد على التواصل البصري؟", a: ["إضاءة واضحة ووجه ظاهر", "الوقوف في ضوء خلفي قوي", "التحدث وظهرك للشخص"], c: 0, why: "الوجه والإضاءة الواضحة يساعدان على متابعة التواصل." },
    { q: "هل لغات الإشارة مجرد حركات يد بلا قواعد؟", a: ["أيوه، بلا قواعد", "لأ، لغات طبيعية لها قواعد", "هي نفس قراءة الشفاه"], c: 1, why: "لغات الإشارة لغات طبيعية فيها قواعد وتعبير بصري." },
    { q: "هل لغة الإشارة المصرية هي نفسها ASL؟", a: ["نعم دائمًا", "لا، لغتان مختلفتان", "ASL لغة عالمية موحدة"], c: 1, why: "لغة الإشارة المصرية وASL لغتان مختلفتان." },
    { q: "لو معاك مترجم إشارة، تكلم مين؟", a: ["الشخص اللي بتتواصل معاه", "المترجم فقط", "ما تتكلمش"], c: 0, why: "وجّه كلامك للشخص نفسه، والمترجم يساعد في نقل الحديث." },
    { q: "هل تعبيرات الوجه ممكن تكون جزءًا من لغة الإشارة؟", a: ["لا، اليد فقط دائمًا", "نعم، قد تحمل معنى لغويًا", "هي للزينة فقط"], c: 1, why: "الوجه والجسم قد يحملان معلومات مهمة في التواصل الإشاري." },
    { q: "مين يحدد طريقة التواصل الأفضل؟", a: ["الشخص نفسه", "الزائر فقط", "الموقع"], c: 0, why: "الشخص هو الأعرف بما يناسبه." },
    { q: "هل كل شخص أصم يستخدم سماعة؟", a: ["نعم، كل الأشخاص", "لا، الاختيارات مختلفة", "السماعة تمنع لغة الإشارة"], c: 1, why: "الأجهزة والاختيارات تختلف، وما ينفعش نفترض حاجة عن الشخص." },
    { q: "إيه أفضل طريقة تتعلم بيها حركة جديدة؟", a: ["تقلّد رسمًا غير مؤكد", "تتعلم من معلّم أو مصدر راجعه مختص", "تخترع شكلًا قريبًا"], c: 1, why: "الحركات الدقيقة تتعلمها من معلّم أو مصدر موثوق يراجعه مختص." },
    { q: "هل الترجمة الآلية تفهم كل حركة يد بدقة دائمًا؟", a: ["نعم، كل حركة وكل سياق", "لا، لا نفترض الدقة من غير نظام موثوق", "الكاميرا تكفي وحدها"], c: 1, why: "فهم الحركة والسياق يحتاج نموذجًا مدرّبًا ومتحققًا منه." },
    { q: "لما تحب تتواصل مع شخص جديد، إيه أحسن بداية؟", a: ["اسأله عن الطريقة التي يفضّلها", "تقرر بدلًا منه", "تتكلم بسرعة"], c: 0, why: "سؤال بسيط ومحترم يخلّي التواصل أوضح للجميع." },
    { q: "هل ينفع نخترع إشارة لكلمة مش عارفينها؟", a: ["نعم ونقول إنها مؤكدة", "لا؛ نراجع معلّمًا أو مجتمع الصم", "نقلّد أي حركة"], c: 1, why: "ما ننسبش حركة للغة من غير مرجع موثوق." },
    { q: "لو شخص بيستخدم لغة الإشارة، فين تقف؟", a: ["في مكان يقدر يشوفك فيه", "ورا ظهره", "بعيد جدًا"], c: 0, why: "وجودك في مجال الرؤية يساعد على متابعة الحوار." },
    { q: "إيه معنى إن كل شخص له تفضيل مختلف؟", a: ["نسأل كل شخص عن اللي يناسبه", "نستخدم نفس الطريقة مع الكل", "نوقف التواصل"], c: 0, why: "الاحترام يبدأ بسؤال الشخص عن الطريقة المناسبة له." },
    { q: "لو إجابتك في الاختبار طلعت غلط، تعمل إيه؟", a: ["تجرّب تاني وتتعلم السبب", "تستسلم", "تختار عشوائيًا دائمًا"], c: 0, why: "الغلط فرصة للتعلّم؛ اقرأ التوضيح وجرّب تاني." },
    { q: "التهجئة بالأصابع بتساعد في إيه عمومًا؟", a: ["نقل أسماء أو كلمات حسب أبجدية اللغة", "ترجمة أي جملة كاملة تلقائيًا", "استبدال كل لغة إشارة"], c: 0, why: "التهجئة وسيلة لنقل حروف، وليست ترجمة كاملة لكل جملة." }
  ];

  let usedQuestions = new Set();
  let lastQuestionId = -1;
  let roundQuestions = [];
  let roundNumber = 0;
  let questionIndex = 0;
  let roundScore = 0;
  let answered = false;
  let guide = "WE BOY";
  const optionLetters = ["أ", "ب", "ج"];

  function shuffled(items) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function prepareRound() {
    let available = questions.map((item, id) => ({ item: item, id: id })).filter((entry) => !usedQuestions.has(entry.id));
    if (available.length < 5) {
      usedQuestions = new Set();
      available = questions.map((item, id) => ({ item: item, id: id })).filter((entry) => entry.id !== lastQuestionId);
    }
    roundQuestions = shuffled(available).slice(0, 5);
    roundQuestions.forEach((entry) => usedQuestions.add(entry.id));
    if (roundQuestions[0] && roundQuestions[0].id === lastQuestionId && roundQuestions.length > 1) {
      [roundQuestions[0], roundQuestions[1]] = [roundQuestions[1], roundQuestions[0]];
    }
  }

  function selectGuide() {
    guide = roundNumber % 2 === 0 ? "WE BOY" : "WE GIRL";
    byId("guideBadge").textContent = guide;
    const image = $(".guide-photo img");
    image.style.objectPosition = guide === "WE BOY" ? "22% center" : "78% center";
    byId("guideSpeech").textContent = guide === "WE BOY" ? "يلا نبدأ! ركّز واختار الإجابة الأقرب." : "دورك يا بطل! حتى لو غلطت، هنتعلم حاجة جديدة.";
  }

  function updateProgress() {
    const amount = roundQuestions.length ? (questionIndex / roundQuestions.length) * 100 : 0;
    byId("quizProgressBar").style.width = amount + "%";
    byId("quizProgressText").textContent = roundQuestions.length ? "السؤال " + digits[Math.min(questionIndex + 1, 9)] + " من ٥" : "جولة جديدة";
    byId("quizNumber").textContent = "التحدّي " + digits[Math.min(roundNumber, 9)];
  }

  function renderQuestion() {
    answered = false;
    const entry = roundQuestions[questionIndex];
    if (!entry) return;
    lastQuestionId = entry.id;
    const data = entry.item;
    byId("quizQuestion").textContent = data.q;
    byId("answerList").replaceChildren();
    byId("quizFeedback").textContent = "";
    byId("quizFeedback").className = "quiz-feedback";
    data.a.forEach((answer, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "answer-option";
      const letter = document.createElement("span");
      letter.className = "answer-letter";
      letter.textContent = optionLetters[index];
      const label = document.createElement("span");
      label.textContent = answer;
      button.append(letter, label);
      button.addEventListener("click", () => chooseAnswer(index, button));
      byId("answerList").appendChild(button);
    });
    byId("quizAction").textContent = "اختار إجابتك";
    byId("quizAction").disabled = true;
    updateProgress();
  }

  function chooseAnswer(index, chosenButton) {
    if (answered) return;
    answered = true;
    const entry = roundQuestions[questionIndex];
    const correct = index === entry.item.c;
    $$(".answer-option").forEach((button) => { button.disabled = true; });
    $$(".answer-option")[entry.item.c].classList.add("is-correct");
    if (!correct) chosenButton.classList.add("is-wrong");
    const feedback = byId("quizFeedback");
    feedback.textContent = (correct ? "إجابة صح! ⭐ " : "قريب! ") + entry.item.why;
    feedback.classList.add(correct ? "correct" : "wrong");
    if (correct) {
      roundScore += 1;
      totalStars += 1;
      byId("scoreValue").textContent = digits[Math.min(totalStars, 9)] + (totalStars > 9 ? "+" : "");
      byId("guideSpeech").textContent = guide === "WE BOY" ? "برافو عليك! إجابة ممتازة 👏" : "شطّور! معلومة جديدة في جيبك 💜";
    } else {
      byId("guideSpeech").textContent = guide === "WE BOY" ? "ولا يهمك، اتعلمنا السبب ونكمل!" : "مفيش مشكلة، المهم نفهم المعلومة سوا.";
    }
    byId("quizAction").disabled = false;
    byId("quizAction").textContent = questionIndex === 4 ? "اعرض النتيجة" : "السؤال التالي ←";
  }

  function finishRound() {
    byId("quizQuestion").textContent = "خلصت الجولة! نتيجتك " + digits[Math.min(roundScore, 9)] + " من ٥";
    byId("answerList").replaceChildren();
    const summary = document.createElement("p");
    summary.className = "round-summary";
    summary.textContent = roundScore >= 4 ? "إنجاز رائع! وي بوي ووي جيرل فخورين بيك ⭐" : "شغل جميل! جرّب جولة جديدة وخد معلومة كمان.";
    byId("answerList").appendChild(summary);
    byId("quizFeedback").textContent = "كل جولة فيها أسئلة مختلفة، من غير تكرار لحد ما نخلّص الأسئلة.";
    byId("quizFeedback").className = "quiz-feedback correct";
    byId("quizAction").disabled = false;
    byId("quizAction").textContent = "جولة جديدة ↻";
    byId("guideSpeech").textContent = roundScore >= 4 ? "ممتاز! جاهز لتحدّي جديد؟" : "التعلم خطوة خطوة. نبدأ جولة تانية؟";
    byId("quizProgressBar").style.width = "100%";
    byId("quizProgressText").textContent = "انتهت الجولة";
  }

  function startRound() {
    roundNumber += 1;
    roundScore = 0;
    questionIndex = 0;
    prepareRound();
    selectGuide();
    renderQuestion();
  }

  byId("welcomeForm").addEventListener("submit", (event) => {
    event.preventDefault();
    childNickname = cleanText(byId("childName").value).slice(0, 24);
    const greeting = childNickname ? "أهلاً يا " + childNickname + "، يلا نتعلم سوا! 💜" : "أهلاً بيك! يلا نتعلم سوا! 💜";
    welcomeMessage.textContent = greeting;
    byId("helloText").textContent = childNickname ? "أهلاً يا " + childNickname + "!" : "أهلاً بيك!";
    byId("childName").blur();
  });

  chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    sendQuestion(chatInput.value);
  });

  $$(".quick-asks [data-question]").forEach((button) => {
    button.addEventListener("click", () => sendQuestion(button.dataset.question));
  });

  byId("clearChat").addEventListener("click", () => {
    conversation = [];
    chatLog.replaceChildren();
    appendMessage("أهلاً من جديد! اسألنا عن لغة الإشارة والتواصل، وبعدها نلعب تحدّي. 😊", "bot", "local");
    chatInput.focus();
  });

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  byId("voiceButton").addEventListener("click", () => {
    if (!SpeechRecognition) {
      showToast("الإملاء الصوتي غير متاح في متصفحك. اكتب السؤال بدلًا منه.");
      return;
    }
    if (listening && recognition) {
      recognition.stop();
      return;
    }
    recognition = new SpeechRecognition();
    recognition.lang = "ar-EG";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => {
      listening = true;
      byId("voiceButton").classList.add("listening");
      byId("voiceButton").setAttribute("aria-label", "إيقاف الإملاء الصوتي");
      showToast("اتكلم دلوقتي. النص هيتكتب هنا ومش هيتبعت غير لما تضغط إرسال.");
    };
    recognition.onresult = (event) => {
      const transcript = event.results && event.results[0] && event.results[0][0] ? event.results[0][0].transcript : "";
      if (transcript) chatInput.value = cleanText(transcript);
      chatInput.focus();
    };
    recognition.onerror = (event) => {
      const messages = {
        network: "تعذّر اتصال خدمة الإملاء الصوتي في المتصفح. جرّب Chrome أو Edge، أو اكتب سؤالك بدل الإملاء.",
        "not-allowed": "اسمح للمتصفح باستخدام الميكروفون، ثم جرّب مرة أخرى.",
        "service-not-allowed": "خدمة الإملاء الصوتي غير متاحة لهذا الموقع أو المتصفح. اكتب سؤالك بدلًا منها.",
        "audio-capture": "لم يتم العثور على ميكروفون يعمل على هذا الجهاز.",
        "no-speech": "لم نسمع كلامًا واضحًا. قرّب الميكروفون وتحدث مرة أخرى."
      };
      showToast(messages[event.error] || "ماقدرتش ألتقط الكلام. جرّب تكتب سؤالك.");
    };
    recognition.onend = () => {
      listening = false;
      byId("voiceButton").classList.remove("listening");
      byId("voiceButton").setAttribute("aria-label", "اكتب سؤالك بالصوت");
    };
    try { recognition.start(); } catch (_) { showToast("تعذر تشغيل الميكروفون. تحقق من إذن المتصفح."); }
  });

  byId("quizAction").addEventListener("click", () => {
    if (roundQuestions.length === 0) {
      startRound();
      return;
    }
    if (!answered && questionIndex === 0 && roundScore === 0) {
      startRound();
      return;
    }
    if (questionIndex < 4) {
      questionIndex += 1;
      renderQuestion();
      return;
    }
    if (answered) {
      finishRound();
      answered = false;
      return;
    }
    startRound();
  });

  const menuToggle = byId("menuToggle");
  const mainNav = byId("mainNav");
  menuToggle.addEventListener("click", () => {
    const isOpen = mainNav.classList.toggle("is-open");
    menuToggle.setAttribute("aria-expanded", String(isOpen));
    menuToggle.setAttribute("aria-label", isOpen ? "إغلاق القائمة" : "فتح القائمة");
  });
  $$("#mainNav a").forEach((link) => link.addEventListener("click", () => {
    mainNav.classList.remove("is-open");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "فتح القائمة");
  }));

  const signBotFrame = byId("signBotFrame");
  let pendingBotTab = "";
  let pendingBotText = "";
  function sendSignBotMessage(message) {
    if (signBotFrame.contentWindow) {
      signBotFrame.contentWindow.postMessage(message, window.location.origin);
    }
  }
  $$("[data-sign-tool]").forEach((link) => link.addEventListener("click", () => {
    pendingBotTab = link.dataset.signTool;
    sendSignBotMessage({ type: "signbot:tab", tab: pendingBotTab });
  }));
  byId("nameSignForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = cleanText(byId("signName").value).slice(0, 24);
    if (!name) return;
    pendingBotText = name;
    sendSignBotMessage({ type: "signbot:name", text: name });
    byId("sign-tools").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  signBotFrame.addEventListener("load", () => {
    if (pendingBotTab) sendSignBotMessage({ type: "signbot:tab", tab: pendingBotTab });
    if (pendingBotText) sendSignBotMessage({ type: "signbot:name", text: pendingBotText });
  });
  window.addEventListener("message", (event) => {
    if (event.source !== signBotFrame.contentWindow || event.origin !== window.location.origin) return;
    if (!event.data || event.data.type !== "signbot:resize") return;
    const height = Number(event.data.height);
    if (Number.isFinite(height)) signBotFrame.style.height = Math.min(Math.max(height + 8, 480), 10000) + "px";
  });

  configureChatService();
})();

