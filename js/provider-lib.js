// Provider app (provider.html): texts in the app's 6 languages and Egypt-time helpers.
// Plain ES module, no build step; unit-tested in web/test/provider.test.ts.
export const LANGS = ['en', 'ar', 'fr', 'de', 'ru', 'zh'];
export const LANG_NAMES = { en: 'English', ar: 'العربية', fr: 'Français', de: 'Deutsch', ru: 'Русский', zh: '中文' };
export const LOCALES = { en: 'en-GB', ar: 'ar-EG', fr: 'fr-FR', de: 'de-DE', ru: 'ru-RU', zh: 'zh-CN' };
export const TZ = 'Africa/Cairo';

// [en, ar, fr, de, ru, zh]
export const TX = {
  ttl: ['Provider app', 'تطبيق مقدّمي الخدمة', 'Espace prestataires', 'Anbieter-App', 'Приложение для партнёров', '服务商应用'],
  out: ['Sign out', 'خروج', 'Se déconnecter', 'Abmelden', 'Выйти', '退出登录'],
  langL: ['Language', 'اللغة', 'Langue', 'Sprache', 'Язык', '语言'],
  signIn: ['Sign in', 'تسجيل الدخول', 'Se connecter', 'Anmelden', 'Войти', '登录'],
  signD: ['For guides, drivers and partners listed on Yalla. Use the email the Yalla team linked to your profile.',
    'للمرشدين والسواقين والشركاء المسجلين في يلا. استخدم الإيميل اللي فريق يلا ربطه بحسابك.',
    'Pour les guides, chauffeurs et partenaires présents sur Yalla. Utilisez l’e-mail que l’équipe Yalla a lié à votre profil.',
    'Für Guides, Fahrer und Partner auf Yalla. Verwenden Sie die E-Mail, die das Yalla-Team mit Ihrem Profil verknüpft hat.',
    'Для гидов, водителей и партнёров Yalla. Используйте e-mail, который команда Yalla привязала к вашему профилю.',
    '适用于在 Yalla 上架的导游、司机和合作伙伴。请使用 Yalla 团队与您资料关联的邮箱。'],
  email: ['Email', 'الإيميل', 'E-mail', 'E-Mail', 'E-mail', '邮箱'],
  pw: ['Password', 'كلمة السر', 'Mot de passe', 'Passwort', 'Пароль', '密码'],
  checking: ['Checking…', 'بنراجع…', 'Vérification…', 'Wird geprüft…', 'Проверяем…', '正在验证…'],
  forgot: ['Forgot password?', 'نسيت كلمة السر؟', 'Mot de passe oublié ?', 'Passwort vergessen?', 'Забыли пароль?', '忘记密码？'],
  resetSent: ['If this email has an account, a reset link is on its way.', 'لو الإيميل ده عليه حساب، هيوصلك لينك تغيير كلمة السر.',
    'Si cet e-mail a un compte, un lien de réinitialisation est en route.', 'Falls diese E-Mail ein Konto hat, ist ein Link zum Zurücksetzen unterwegs.',
    'Если у этого e-mail есть аккаунт, ссылка для сброса уже отправлена.', '如果该邮箱已有账户，重置链接已发出。'],
  newAcc: ['No account yet? Create one in the Yalla app (Settings → Account) with the same email, then come back.',
    'معندكش حساب؟ اعمل حساب من تطبيق يلا (الإعدادات ← الحساب) بنفس الإيميل وارجع هنا.',
    'Pas encore de compte ? Créez-en un dans l’app Yalla (Réglages → Compte) avec le même e-mail, puis revenez.',
    'Noch kein Konto? Legen Sie in der Yalla-App (Einstellungen → Konto) eines mit derselben E-Mail an und kommen Sie zurück.',
    'Нет аккаунта? Создайте его в приложении Yalla (Настройки → Аккаунт) с тем же e-mail и вернитесь сюда.',
    '还没有账户？请在 Yalla 应用（设置 → 账户）用同一邮箱创建，然后回到这里。'],
  notLinked: ['This email is not linked to a provider yet. Send it to the Yalla team.', 'الإيميل ده لسه مش مربوط بمقدّم خدمة. ابعته لفريق يلا.',
    'Cet e-mail n’est pas encore lié à un prestataire. Envoyez-le à l’équipe Yalla.', 'Diese E-Mail ist noch keinem Anbieter zugeordnet. Senden Sie sie an das Yalla-Team.',
    'Этот e-mail ещё не привязан к партнёру. Отправьте его команде Yalla.', '该邮箱尚未关联服务商。请发送给 Yalla 团队。'],
  // sections
  s_req: ['Requests', 'الطلبات', 'Demandes', 'Anfragen', 'Заявки', '预订请求'],
  s_svc: ['Services & prices', 'الخدمات والأسعار', 'Services et prix', 'Leistungen & Preise', 'Услуги и цены', '服务与价格'],
  s_slot: ['Free times', 'المواعيد المتاحة', 'Créneaux libres', 'Freie Zeiten', 'Свободное время', '可预约时间'],
  t_new: ['New requests', 'طلبات جديدة', 'Nouvelles demandes', 'Neue Anfragen', 'Новые заявки', '新请求'],
  t_up: ['Upcoming', 'جاية', 'À venir', 'Anstehend', 'Предстоящие', '即将进行'],
  t_now: ['In progress', 'شغالة دلوقتي', 'En cours', 'Läuft gerade', 'Идут сейчас', '进行中'],
  t_done: ['History', 'السجل', 'Historique', 'Verlauf', 'История', '历史'],
  accept: ['Accept', 'اقبل', 'Accepter', 'Annehmen', 'Принять', '接受'],
  decline: ['Decline', 'ارفض', 'Refuser', 'Ablehnen', 'Отклонить', '拒绝'],
  start: ['Start with code', 'ابدأ بالكود', 'Commencer avec le code', 'Mit Code starten', 'Начать по коду', '凭开始码开始'],
  complete: ['Mark as completed', 'خلصت', 'Marquer comme terminé', 'Als erledigt markieren', 'Отметить как выполнено', '标记为已完成'],
  note: ['Message to the visitor (optional)', 'رسالة للزائر (اختياري)', 'Message au visiteur (facultatif)', 'Nachricht an den Gast (optional)', 'Сообщение гостю (необязательно)', '给游客的留言（可选）'],
  notePh: ['e.g. I will wait at the main gate', 'مثال: هستناك عند البوابة الرئيسية', 'ex. : je vous attends à l’entrée principale', 'z. B. Ich warte am Haupttor', 'например: жду у главного входа', '例如：我在正门等您'],
  codeAsk: ['Ask the visitor for their 6-digit start code', 'اطلب من الزائر كود البداية (٦ أرقام)', 'Demandez au visiteur son code de départ à 6 chiffres', 'Fragen Sie den Gast nach seinem 6-stelligen Startcode', 'Попросите у гостя 6-значный код начала', '请向游客索取 6 位开始码'],
  wrongCode: ['Wrong code. Ask the visitor again. After 5 wrong tries the booking is locked for 1 hour.', 'الكود غلط. اسأل الزائر تاني. بعد ٥ محاولات غلط الحجز بيتقفل ساعة.',
    'Code erroné. Redemandez au visiteur. Après 5 erreurs, la réservation est bloquée 1 heure.', 'Falscher Code. Fragen Sie den Gast erneut. Nach 5 Fehlversuchen ist die Buchung 1 Stunde gesperrt.',
    'Неверный код. Спросите гостя ещё раз. После 5 ошибок бронирование блокируется на 1 час.', '开始码错误。请再问一次游客。错误 5 次后，该预订将锁定 1 小时。'],
  locked: ['Too many wrong codes. Locked for 1 hour. The visitor can get a new code in their app.', 'محاولات غلط كتير. الحجز مقفول ساعة. الزائر يقدر يطلب كود جديد من التطبيق.',
    'Trop de codes erronés. Bloqué 1 heure. Le visiteur peut obtenir un nouveau code dans son app.', 'Zu viele falsche Codes. 1 Stunde gesperrt. Der Gast kann in seiner App einen neuen Code holen.',
    'Слишком много неверных кодов. Блокировка на 1 час. Гость может получить новый код в приложении.', '错误次数过多，已锁定 1 小时。游客可在应用中获取新开始码。'],
  expired: ['This code has expired. Ask the visitor to get a new code in their app.', 'الكود انتهى. اطلب من الزائر يطلب كود جديد من التطبيق.',
    'Ce code a expiré. Demandez au visiteur d’en obtenir un nouveau dans son app.', 'Dieser Code ist abgelaufen. Bitten Sie den Gast, in seiner App einen neuen zu holen.',
    'Срок кода истёк. Попросите гостя получить новый код в приложении.', '该开始码已过期。请让游客在应用中获取新码。'],
  done: ['Saved.', 'اتحفظ.', 'Enregistré.', 'Gespeichert.', 'Сохранено.', '已保存。'],
  notAllowed: ['This booking can no longer be changed.', 'الحجز ده مينفعش يتغيّر دلوقتي.', 'Cette réservation ne peut plus être modifiée.', 'Diese Buchung kann nicht mehr geändert werden.', 'Это бронирование больше нельзя изменить.', '该预订已无法更改。'],
  visitor: ['Visitor', 'الزائر', 'Visiteur', 'Gast', 'Гость', '游客'],
  meet: ['Meeting point', 'مكان المقابلة', 'Point de rendez-vous', 'Treffpunkt', 'Место встречи', '集合地点'],
  when: ['When', 'الميعاد', 'Quand', 'Wann', 'Когда', '时间'],
  price: ['Price', 'السعر', 'Prix', 'Preis', 'Цена', '价格'],
  // H5: lists that did not load or did not refresh
  ldFail: ['This list has not loaded, so it is not shown as empty.', 'القائمة لم تُحمَّل بعد، لذلك لا تظهر فارغة.', 'Cette liste n’a pas pu être chargée ; elle n’est donc pas affichée comme vide.', 'Diese Liste wurde nicht geladen und wird daher nicht als leer angezeigt.', 'Список не загрузился, поэтому он не показан пустым.', '此列表尚未加载，因此不显示为空。'],
  ldStale: ['Could not refresh. Showing what was loaded at {t}.', 'تعذّر التحديث. نعرض ما تم تحميله الساعة {t}.', 'Actualisation impossible. Affichage de ce qui a été chargé à {t}.', 'Aktualisieren nicht möglich. Angezeigt wird der Stand von {t}.', 'Не удалось обновить. Показано загруженное в {t}.', '无法刷新。显示的是 {t} 加载的内容。'],
  ldDenied: ['Your sign-in has ended or has no access. Sign out and sign in again.', 'انتهت جلستك أو لا تملك صلاحية. سجّل الخروج ثم الدخول مرة أخرى.', 'Votre session a expiré ou n’a pas accès. Déconnectez-vous puis reconnectez-vous.', 'Ihre Anmeldung ist abgelaufen oder hat keinen Zugriff. Bitte ab- und wieder anmelden.', 'Сеанс истёк или нет доступа. Выйдите и войдите снова.', '您的登录已失效或无权访问。请退出后重新登录。'],
  ldLoading: ['Loading…', 'جارٍ التحميل…', 'Chargement…', 'Wird geladen …', 'Загрузка…', '正在加载…'],
  ldRefreshing: ['Refreshing…', 'جارٍ التحديث…', 'Actualisation…', 'Wird aktualisiert …', 'Обновление…', '正在刷新…'],
  ldRetry: ['Try again', 'حاول مرة أخرى', 'Réessayer', 'Erneut versuchen', 'Повторить', '重试'],
  ldChecked: ['Last checked {t}', 'آخر تحديث {t}', 'Dernière vérification {t}', 'Zuletzt geprüft {t}', 'Проверено в {t}', '最近检查 {t}'],
  ldWho: ['Could not check your provider account', 'تعذّر التحقق من حساب مقدّم الخدمة', 'Impossible de vérifier votre compte prestataire', 'Ihr Anbieterkonto konnte nicht geprüft werden', 'Не удалось проверить аккаунт исполнителя', '无法核实您的服务提供者账户'],
  ldWhoD: ['The check did not get an answer (connection or server). Nothing is shown and no application form appears until it does.', 'لم يصل رد على التحقق (الاتصال أو الخادم). لن يظهر شيء ولا نموذج طلب حتى يصل الرد.', 'La vérification n’a pas reçu de réponse (connexion ou serveur). Rien n’est affiché, ni le formulaire de candidature, tant qu’elle n’aboutit pas.', 'Die Prüfung hat keine Antwort erhalten (Verbindung oder Server). Bis dahin wird nichts angezeigt, auch kein Bewerbungsformular.', 'Проверка не получила ответа (связь или сервер). Пока ответа нет, ничего не показывается, и формы заявки нет.', '核实未收到回复（网络或服务器）。在收到回复前不显示任何内容，也不显示申请表。'],
  appUnconf: ['Sent, but not confirmed yet. Check again before sending a new one.', 'تم الإرسال لكن لم يُؤكَّد بعد. تحقّق مرة أخرى قبل إرسال طلب جديد.', 'Envoyée, mais pas encore confirmée. Vérifiez à nouveau avant d’en envoyer une autre.', 'Gesendet, aber noch nicht bestätigt. Bitte erneut prüfen, bevor Sie eine neue senden.', 'Отправлено, но ещё не подтверждено. Проверьте снова, прежде чем отправлять новую.', '已发送，但尚未确认。请先再次检查，不要重复提交。'],
  none: ['Nothing here yet.', 'مفيش حاجة هنا لسه.', 'Rien pour l’instant.', 'Noch nichts hier.', 'Пока ничего нет.', '暂无内容。'],
  kNew: ['New', 'جديدة', 'Nouvelles', 'Neu', 'Новые', '新'],
  kUp: ['Upcoming', 'جاية', 'À venir', 'Anstehend', 'Предстоящие', '即将进行'],
  kMonth: ['Earned this month', 'دخل الشهر ده', 'Gagné ce mois-ci', 'Diesen Monat verdient', 'Заработано в этом месяце', '本月收入'],
  listed: ['Listed in the app', 'ظاهر في التطبيق', 'Visible dans l’app', 'In der App sichtbar', 'Показан в приложении', '已在应用中展示'],
  hidden: ['Hidden from visitors', 'مش ظاهر للزوار', 'Masqué aux visiteurs', 'Für Gäste ausgeblendet', 'Скрыт от гостей', '对游客隐藏'],
  verified: ['Verified by Yalla', 'متراجع من يلا', 'Vérifié par Yalla', 'Von Yalla geprüft', 'Проверен Yalla', '已经 Yalla 审核'],
  alertsT: ['Booking alerts on your phone', 'تنبيهات الحجز على تليفونك', 'Alertes de réservation sur votre téléphone', 'Buchungshinweise auf Ihrem Handy', 'Уведомления о бронированиях на телефоне', '手机预订提醒'],
  alertsD: ['Free: install the ntfy app, then subscribe to your private topic. Alerts contain no visitor details.',
    'مجاني: نزّل تطبيق ntfy واشترك في الموضوع الخاص بيك. التنبيهات مفيهاش أي بيانات للزائر.',
    'Gratuit : installez l’app ntfy puis abonnez-vous à votre sujet privé. Les alertes ne contiennent aucune donnée du visiteur.',
    'Kostenlos: Installieren Sie die App ntfy und abonnieren Sie Ihr privates Thema. Hinweise enthalten keine Gastdaten.',
    'Бесплатно: установите приложение ntfy и подпишитесь на свою личную тему. В уведомлениях нет данных гостя.',
    '免费：安装 ntfy 应用并订阅您的私人主题。提醒中不含游客信息。'],
  alertsOn: ['Turn on alerts', 'شغّل التنبيهات', 'Activer les alertes', 'Hinweise einschalten', 'Включить уведомления', '开启提醒'],
  alertsOff: ['Turn off', 'اقفل', 'Désactiver', 'Ausschalten', 'Выключить', '关闭'],
  topic: ['Your topic', 'الموضوع بتاعك', 'Votre sujet', 'Ihr Thema', 'Ваша тема', '您的主题'],
  openNtfy: ['Open in ntfy', 'افتح في ntfy', 'Ouvrir dans ntfy', 'In ntfy öffnen', 'Открыть в ntfy', '在 ntfy 中打开'],
  st_confirmed: ['New request', 'طلب جديد', 'Nouvelle demande', 'Neue Anfrage', 'Новая заявка', '新请求'],
  st_accepted: ['Accepted', 'مقبول', 'Acceptée', 'Angenommen', 'Принята', '已接受'],
  st_started: ['In progress', 'شغال', 'En cours', 'Läuft', 'Идёт', '进行中'],
  st_completed: ['Completed', 'خلص', 'Terminée', 'Erledigt', 'Выполнена', '已完成'],
  st_declined: ['Declined', 'مرفوض', 'Refusée', 'Abgelehnt', 'Отклонена', '已拒绝'],
  st_cancelled: ['Cancelled by visitor', 'الزائر لغاه', 'Annulée par le visiteur', 'Vom Gast storniert', 'Отменена гостем', '游客已取消'],
  st_reported: ['Issue reported', 'فيه بلاغ', 'Problème signalé', 'Problem gemeldet', 'Сообщено о проблеме', '已报告问题'],
  rules: ['Accept or decline new requests quickly. Start only after the visitor gives you their code. Never ask for more than the price shown.',
    'رد على الطلبات الجديدة بسرعة. ابدأ بس بعد ما الزائر يديك الكود. متطلبش أكتر من السعر المكتوب.',
    'Acceptez ou refusez vite les nouvelles demandes. Ne commencez qu’après avoir reçu le code du visiteur. Ne demandez jamais plus que le prix affiché.',
    'Nehmen Sie neue Anfragen zügig an oder lehnen Sie sie ab. Starten Sie erst, wenn der Gast Ihnen seinen Code gibt. Verlangen Sie nie mehr als den angezeigten Preis.',
    'Быстро принимайте или отклоняйте новые заявки. Начинайте только после того, как гость назовёт код. Никогда не просите больше указанной цены.',
    '请尽快接受或拒绝新请求。游客给出开始码后才可开始。绝不收取高于所示价格的费用。'],
  // services & prices
  svcIntro: ['Visitors choose one of your shown services when they book. They see the price exactly as you set it here, in Egyptian pounds.',
    'الزائر بيختار خدمة من خدماتك الظاهرة وهو بيحجز. بيشوف السعر زي ما انت كاتبه هنا بالظبط، بالجنيه المصري.',
    'Les visiteurs choisissent un de vos services visibles en réservant. Ils voient le prix exactement tel que vous le fixez ici, en livres égyptiennes.',
    'Gäste wählen beim Buchen eine Ihrer sichtbaren Leistungen. Sie sehen den Preis genau so, wie Sie ihn hier festlegen, in ägyptischen Pfund.',
    'При бронировании гость выбирает одну из ваших показанных услуг. Он видит цену ровно такой, как вы её указали здесь, в египетских фунтах.',
    '游客预订时会从您展示的服务中选择一项，并看到您在此设定的价格（埃及镑），分毫不差。'],
  svcNone: ['No services yet. Add your first one below.', 'مفيش خدمات لسه. ضيف أول خدمة تحت.', 'Aucun service pour l’instant. Ajoutez le premier ci-dessous.', 'Noch keine Leistungen. Fügen Sie unten die erste hinzu.', 'Услуг пока нет. Добавьте первую ниже.', '暂无服务。请在下方添加第一项。'],
  svcAdd: ['Add a service', 'ضيف خدمة', 'Ajouter un service', 'Leistung hinzufügen', 'Добавить услугу', '添加服务'],
  svcEdit: ['Edit service', 'عدّل الخدمة', 'Modifier le service', 'Leistung bearbeiten', 'Изменить услугу', '编辑服务'],
  titleEn: ['Name in English', 'الاسم بالإنجليزي', 'Nom en anglais', 'Name auf Englisch', 'Название на английском', '英文名称'],
  titleAr: ['Name in Arabic (optional)', 'الاسم بالعربي (اختياري)', 'Nom en arabe (facultatif)', 'Name auf Arabisch (optional)', 'Название на арабском (необязательно)', '阿拉伯语名称（可选）'],
  titlePh: ['e.g. Pyramids half-day tour', 'مثال: جولة نص يوم في الأهرامات', 'ex. : visite des pyramides, demi-journée', 'z. B. Halbtagestour Pyramiden', 'например: полдня у пирамид', '例如：金字塔半日游'],
  duration: ['Duration (minutes)', 'المدة (بالدقايق)', 'Durée (minutes)', 'Dauer (Minuten)', 'Длительность (минуты)', '时长（分钟）'],
  priceEgp: ['Price (EGP)', 'السعر (جنيه)', 'Prix (EGP)', 'Preis (EGP)', 'Цена (EGP)', '价格（埃及镑）'],
  shown: ['Shown to visitors', 'ظاهرة للزوار', 'Visible par les visiteurs', 'Für Gäste sichtbar', 'Показывать гостям', '对游客展示'],
  notShown: ['Not shown', 'مش ظاهرة', 'Masqué', 'Ausgeblendet', 'Скрыта', '未展示'],
  edit: ['Edit', 'عدّل', 'Modifier', 'Bearbeiten', 'Изменить', '编辑'],
  save: ['Save', 'احفظ', 'Enregistrer', 'Speichern', 'Сохранить', '保存'],
  cancel: ['Cancel', 'إلغاء', 'Annuler', 'Abbrechen', 'Отмена', '取消'],
  min: ['min', 'دقيقة', 'min', 'Min.', 'мин', '分钟'],
  e_bad_title: ['Enter a name in English of 2 to 120 characters (Arabic name up to 120).', 'اكتب اسم بالإنجليزي من ٢ لـ ١٢٠ حرف (والعربي لحد ١٢٠).',
    'Saisissez un nom en anglais de 2 à 120 caractères (nom arabe jusqu’à 120).', 'Geben Sie einen englischen Namen mit 2 bis 120 Zeichen ein (arabisch bis 120).',
    'Введите название на английском от 2 до 120 символов (на арабском — до 120).', '请输入 2 至 120 个字符的英文名称（阿拉伯语名称最多 120 个）。'],
  e_bad_duration: ['Duration must be between 15 and 1440 minutes.', 'المدة لازم تكون من ١٥ لـ ١٤٤٠ دقيقة.', 'La durée doit être comprise entre 15 et 1440 minutes.', 'Die Dauer muss zwischen 15 und 1440 Minuten liegen.', 'Длительность должна быть от 15 до 1440 минут.', '时长须在 15 至 1440 分钟之间。'],
  e_bad_price: ['Price must be a whole number between 1 and 1,000,000 EGP.', 'السعر لازم يكون رقم صحيح من ١ لـ ١٬٠٠٠٬٠٠٠ جنيه.', 'Le prix doit être un nombre entier entre 1 et 1 000 000 EGP.', 'Der Preis muss eine ganze Zahl zwischen 1 und 1.000.000 EGP sein.', 'Цена должна быть целым числом от 1 до 1 000 000 EGP.', '价格须为 1 至 1,000,000 埃及镑之间的整数。'],
  e_too_many_svc: ['You can have up to 20 services.', 'تقدر تضيف لحد ٢٠ خدمة.', 'Vous pouvez avoir jusqu’à 20 services.', 'Sie können bis zu 20 Leistungen haben.', 'Можно добавить не более 20 услуг.', '最多可添加 20 项服务。'],
  e_not_found: ['Not found. Reload the page and try again.', 'مش موجود. حدّث الصفحة وجرب تاني.', 'Introuvable. Rechargez la page et réessayez.', 'Nicht gefunden. Laden Sie die Seite neu und versuchen Sie es erneut.', 'Не найдено. Обновите страницу и попробуйте снова.', '未找到。请刷新页面后重试。'],
  e_not_provider: ['This account is not linked to a provider.', 'الحساب ده مش مربوط بمقدّم خدمة.', 'Ce compte n’est pas lié à un prestataire.', 'Dieses Konto ist keinem Anbieter zugeordnet.', 'Этот аккаунт не привязан к партнёру.', '该账户未关联服务商。'],
  e_generic: ['Could not save. Check your connection and try again.', 'محصلش حفظ. اتأكد من النت وجرب تاني.', 'Enregistrement impossible. Vérifiez votre connexion et réessayez.', 'Speichern nicht möglich. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.', 'Не удалось сохранить. Проверьте соединение и попробуйте снова.', '保存失败。请检查网络后重试。'],
  // free times (availability slots)
  slotIntro: ['Visitors can book you only at the free times you add here. All times are Egypt time (Cairo).',
    'الزوار يقدروا يحجزوك بس في المواعيد المتاحة اللي بتضيفها هنا. كل المواعيد بتوقيت مصر (القاهرة).',
    'Les visiteurs ne peuvent vous réserver qu’aux créneaux libres que vous ajoutez ici. Toutes les heures sont à l’heure d’Égypte (Le Caire).',
    'Gäste können Sie nur zu den freien Zeiten buchen, die Sie hier eintragen. Alle Zeiten sind ägyptische Zeit (Kairo).',
    'Гости могут забронировать вас только на свободное время, которое вы добавите здесь. Всё время указано по Египту (Каир).',
    '游客只能在您于此添加的可预约时间预订。所有时间均为埃及时间（开罗）。'],
  slotNone: ['No free times yet. Visitors cannot book you until you add some.', 'مفيش مواعيد متاحة لسه. الزوار مش هيقدروا يحجزوك غير لما تضيف مواعيد.',
    'Aucun créneau libre pour l’instant. Les visiteurs ne peuvent pas vous réserver avant que vous en ajoutiez.', 'Noch keine freien Zeiten. Gäste können Sie erst buchen, wenn Sie welche eintragen.',
    'Свободного времени пока нет. Гости не смогут вас забронировать, пока вы его не добавите.', '暂无可预约时间。添加之前，游客无法预订您。'],
  slotAdd: ['Add free times', 'ضيف مواعيد متاحة', 'Ajouter des créneaux', 'Freie Zeiten hinzufügen', 'Добавить свободное время', '添加可预约时间'],
  slotEdit: ['Edit free time', 'عدّل الميعاد', 'Modifier le créneau', 'Freie Zeit bearbeiten', 'Изменить время', '编辑可预约时间'],
  date: ['Date', 'التاريخ', 'Date', 'Datum', 'Дата', '日期'],
  from: ['From', 'من', 'De', 'Von', 'С', '开始'],
  to: ['To', 'لحد', 'À', 'Bis', 'До', '结束'],
  places: ['Places (visitors at this time)', 'الأماكن (عدد الزوار في الميعاد ده)', 'Places (visiteurs sur ce créneau)', 'Plätze (Gäste zu dieser Zeit)', 'Мест (гостей в это время)', '名额（该时段游客人数）'],
  repeat: ['Repeat on the following days', 'كرّر في الأيام اللي بعدها', 'Répéter les jours suivants', 'An den folgenden Tagen wiederholen', 'Повторить в следующие дни', '在之后几天重复'],
  repeatN: ['Number of days (1 = only this date)', 'عدد الأيام (١ = التاريخ ده بس)', 'Nombre de jours (1 = cette date seulement)', 'Anzahl Tage (1 = nur dieses Datum)', 'Количество дней (1 = только эта дата)', '天数（1 = 仅此日期）'],
  open: ['Open', 'متاح', 'Ouvert', 'Offen', 'Открыто', '开放'],
  closed: ['Closed', 'مقفول', 'Fermé', 'Geschlossen', 'Закрыто', '已关闭'],
  close: ['Close', 'اقفل', 'Fermer', 'Schließen', 'Закрыть', '关闭'],
  reopen: ['Open again', 'افتح تاني', 'Rouvrir', 'Wieder öffnen', 'Открыть снова', '重新开放'],
  del: ['Delete', 'امسح', 'Supprimer', 'Löschen', 'Удалить', '删除'],
  booked: ['booked', 'محجوز', 'réservé(s)', 'gebucht', 'забронировано', '已预订'],
  keepBooked: ['Booked times keep their date and hour; you can close them to new visitors.', 'المواعيد المحجوزة بتفضل بنفس اليوم والساعة؛ تقدر تقفلها قدام زوار جداد.',
    'Les créneaux réservés gardent leur date et heure ; vous pouvez les fermer aux nouveaux visiteurs.', 'Gebuchte Zeiten behalten Datum und Uhrzeit; Sie können sie für neue Gäste schließen.',
    'У забронированного времени дата и час не меняются; его можно закрыть для новых гостей.', '已有预订的时段日期和时间不可更改；可对新游客关闭。'],
  e_bad_time: ['Choose a future date (up to 180 days ahead) and an end after the start, at most 24 hours later.', 'اختار تاريخ جاي (لحد ١٨٠ يوم) وميعاد نهاية بعد البداية، بحد أقصى ٢٤ ساعة.',
    'Choisissez une date future (jusqu’à 180 jours) et une fin après le début, 24 heures au plus.', 'Wählen Sie ein künftiges Datum (bis 180 Tage) und ein Ende nach dem Beginn, höchstens 24 Stunden später.',
    'Выберите будущую дату (до 180 дней вперёд) и окончание позже начала, не более чем через 24 часа.', '请选择未来日期（180 天内），结束时间须晚于开始时间且不超过 24 小时。'],
  e_bad_capacity: ['Places must be between 1 and 50.', 'الأماكن لازم تكون من ١ لـ ٥٠.', 'Le nombre de places doit être entre 1 et 50.', 'Plätze müssen zwischen 1 und 50 liegen.', 'Мест должно быть от 1 до 50.', '名额须在 1 至 50 之间。'],
  e_overlap: ['This time overlaps another of your times.', 'الميعاد ده متداخل مع ميعاد تاني عندك.', 'Ce créneau chevauche un autre de vos créneaux.', 'Diese Zeit überschneidet sich mit einer anderen Ihrer Zeiten.', 'Это время пересекается с другим вашим временем.', '该时段与您的其他时段重叠。'],
  e_has_bookings: ['Visitors have booked this time, so its hours cannot change and places cannot go below the booked number.', 'فيه زوار حاجزين الميعاد ده، فمينفعش تغيّر الساعات ولا تقلل الأماكن عن عدد الحجوزات.',
    'Des visiteurs ont réservé ce créneau : ses heures ne peuvent pas changer et les places ne peuvent pas descendre sous le nombre réservé.', 'Gäste haben diese Zeit gebucht: Uhrzeiten bleiben fest und die Plätze können nicht unter die Buchungszahl sinken.',
    'Это время уже забронировано: часы изменить нельзя, а мест не может быть меньше, чем броней.', '已有游客预订此时段，时间不可更改，名额也不能少于已预订人数。'],
  e_too_many_slot: ['You can have up to 500 future times.', 'تقدر يكون عندك لحد ٥٠٠ ميعاد جاي.', 'Vous pouvez avoir jusqu’à 500 créneaux à venir.', 'Sie können bis zu 500 künftige Zeiten haben.', 'Можно иметь не более 500 будущих периодов.', '未来时段最多 500 个。'],
  addedN: ['Added: {n}', 'اتضاف: {n}', 'Ajoutés : {n}', 'Hinzugefügt: {n}', 'Добавлено: {n}', '已添加：{n}'],
  skippedN: ['Not added: {n}', 'متضافش: {n}', 'Non ajoutés : {n}', 'Nicht hinzugefügt: {n}', 'Не добавлено: {n}', '未添加：{n}'],
  // application (joining as a provider)
  s_docs: ['Documents', 'المستندات', 'Documents', 'Dokumente', 'Документы', '证件'],
  appT: ['Join Yalla as a provider', 'انضم ليلا كمقدّم خدمة', 'Rejoindre Yalla comme prestataire', 'Als Anbieter bei Yalla mitmachen', 'Стать партнёром Yalla', '成为 Yalla 服务商'],
  appIntro: ['This account is not linked to a provider yet. Tell us about you: the Yalla team reviews every application and contacts you. After sending it you can upload your documents here.',
    'الحساب ده لسه مش مربوط بمقدّم خدمة. عرّفنا بنفسك: فريق يلا بيراجع كل طلب وبيتواصل معاك. بعد ما تبعت الطلب تقدر ترفع مستنداتك هنا.',
    'Ce compte n’est pas encore lié à un prestataire. Présentez-vous : l’équipe Yalla examine chaque candidature et vous contacte. Après l’envoi, vous pourrez déposer vos documents ici.',
    'Dieses Konto ist noch keinem Anbieter zugeordnet. Erzählen Sie uns von sich: Das Yalla-Team prüft jede Bewerbung und meldet sich bei Ihnen. Danach können Sie hier Ihre Dokumente hochladen.',
    'Этот аккаунт ещё не привязан к партнёру. Расскажите о себе: команда Yalla рассматривает каждую заявку и связывается с вами. После отправки вы сможете загрузить здесь документы.',
    '该账户尚未关联服务商。请介绍一下您自己：Yalla 团队会审核每份申请并与您联系。提交后，您可以在这里上传证件。'],
  fName: ['Full name', 'الاسم بالكامل', 'Nom complet', 'Vollständiger Name', 'Полное имя', '姓名'],
  fPhone: ['Phone (with country code)', 'رقم التليفون (بكود الدولة)', 'Téléphone (avec l’indicatif du pays)', 'Telefon (mit Ländervorwahl)', 'Телефон (с кодом страны)', '电话（含国家区号）'],
  fKind: ['What do you offer?', 'بتقدّم إيه؟', 'Que proposez-vous ?', 'Was bieten Sie an?', 'Что вы предлагаете?', '您提供什么服务？'],
  fCity: ['City', 'المدينة', 'Ville', 'Stadt', 'Город', '城市'],
  fLangs: ['Languages you speak', 'اللغات اللي بتتكلمها', 'Langues parlées', 'Sprachen, die Sie sprechen', 'Языки, на которых вы говорите', '您会说的语言'],
  fLic: ['Licence number (if any)', 'رقم الرخصة (لو فيه)', 'Numéro de licence (le cas échéant)', 'Lizenznummer (falls vorhanden)', 'Номер лицензии (если есть)', '执照编号（如有）'],
  k_guide: ['Tour guide', 'مرشد سياحي', 'Guide touristique', 'Reiseleiter', 'Гид', '导游'],
  k_driver: ['Driver', 'سواق', 'Chauffeur', 'Fahrer', 'Водитель', '司机'],
  k_camel: ['Camel or horse rides', 'ركوب جمال أو خيل', 'Balades à dos de chameau ou de cheval', 'Kamel- oder Pferderitte', 'Прогулки на верблюдах или лошадях', '骑骆驼或骑马'],
  k_felucca: ['Felucca or boat', 'فلوكة أو مركب', 'Felouque ou bateau', 'Feluke oder Boot', 'Фелука или лодка', '三桅帆船或游船'],
  k_hotel: ['Hotel or stay', 'فندق أو إقامة', 'Hôtel ou hébergement', 'Hotel oder Unterkunft', 'Отель или жильё', '酒店或住宿'],
  k_clinic: ['Clinic or medical service', 'عيادة أو خدمة طبية', 'Clinique ou service médical', 'Klinik oder medizinischer Dienst', 'Клиника или медицинская услуга', '诊所或医疗服务'],
  k_other: ['Something else', 'حاجة تانية', 'Autre chose', 'Etwas anderes', 'Другое', '其他'],
  appSend: ['Send application', 'ابعت الطلب', 'Envoyer la candidature', 'Bewerbung senden', 'Отправить заявку', '提交申请'],
  appSent: ['Application sent.', 'الطلب اتبعت.', 'Candidature envoyée.', 'Bewerbung gesendet.', 'Заявка отправлена.', '申请已提交。'],
  e_app_missing: ['Enter your full name (2 to 120 characters) and a phone number with at least 8 digits.', 'اكتب اسمك بالكامل (من ٢ لـ ١٢٠ حرف) ورقم تليفون فيه ٨ أرقام على الأقل.',
    'Saisissez votre nom complet (2 à 120 caractères) et un numéro de téléphone d’au moins 8 chiffres.', 'Geben Sie Ihren vollständigen Namen (2 bis 120 Zeichen) und eine Telefonnummer mit mindestens 8 Ziffern ein.',
    'Введите полное имя (от 2 до 120 символов) и номер телефона не короче 8 цифр.', '请输入姓名（2 到 120 个字符）和至少 8 位数字的电话号码。'],
  e_app_generic: ['Could not send. Check your connection and try again.', 'الطلب متبعتش. اتأكد من النت وجرب تاني.', 'Envoi impossible. Vérifiez votre connexion et réessayez.', 'Senden nicht möglich. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.', 'Не удалось отправить. Проверьте подключение и попробуйте снова.', '无法提交。请检查网络后重试。'],
  appStatusT: ['Your application', 'طلبك', 'Votre candidature', 'Ihre Bewerbung', 'Ваша заявка', '您的申请'],
  ast_new: ['Received, waiting for review', 'وصل، مستني المراجعة', 'Reçue, en attente d’examen', 'Eingegangen, wartet auf Prüfung', 'Получена, ждёт проверки', '已收到，等待审核'],
  ast_called: ['The team has contacted you', 'الفريق اتواصل معاك', 'L’équipe vous a contacté', 'Das Team hat Sie kontaktiert', 'Команда связалась с вами', '团队已与您联系'],
  ast_vetting: ['Being checked', 'بيتراجع', 'En cours de vérification', 'Wird geprüft', 'На проверке', '审核中'],
  ast_approved: ['Approved', 'اتقبل', 'Approuvée', 'Angenommen', 'Одобрена', '已通过'],
  ast_rejected: ['Not approved', 'متقبلش', 'Non retenue', 'Nicht angenommen', 'Не одобрена', '未通过'],
  sentOn: ['Sent', 'اتبعت', 'Envoyée le', 'Gesendet', 'Отправлена', '提交时间'],
  reasonL: ['Reason from the Yalla team', 'السبب من فريق يلا', 'Motif de l’équipe Yalla', 'Begründung des Yalla-Teams', 'Причина от команды Yalla', 'Yalla 团队给出的原因'],
  appClosedD: ['This application is closed, so no more documents can be uploaded for it.', 'الطلب ده اتقفل، فمينفعش ترفع مستندات تانية عليه.',
    'Cette candidature est close : vous ne pouvez plus y joindre de documents.', 'Diese Bewerbung ist abgeschlossen; es können keine weiteren Dokumente hochgeladen werden.',
    'Эта заявка закрыта, загрузить к ней документы больше нельзя.', '该申请已关闭，无法再上传证件。'],
  reqT: ['Documents the team needs', 'المستندات اللي الفريق محتاجها', 'Documents demandés par l’équipe', 'Vom Team benötigte Dokumente', 'Документы, нужные команде', '团队需要的证件'],
  reqD: ['The team checks each document. You are verified only after these are accepted.', 'الفريق بيراجع كل مستند. مش هتبقى متراجع غير لما دول يتقبلوا.',
    'L’équipe vérifie chaque document. Vous n’êtes vérifié qu’après leur acceptation.', 'Das Team prüft jedes Dokument. Verifiziert sind Sie erst, wenn diese angenommen sind.',
    'Команда проверяет каждый документ. Вы получите отметку о проверке только после их принятия.', '团队会逐一审核证件。只有这些证件被接受后，您才会获得认证。'],
  rq_identity: ['National ID or passport', 'بطاقة رقم قومي أو باسبور', 'Carte d’identité nationale ou passeport', 'Personalausweis oder Reisepass', 'Национальное удостоверение личности или паспорт', '身份证或护照'],
  rqDone: ['Accepted', 'اتقبل', 'Accepté', 'Angenommen', 'Принят', '已接受'],
  rqMissing: ['Still needed', 'لسه مطلوب', 'Encore requis', 'Noch benötigt', 'Ещё нужен', '仍需提供'],
  docsT: ['Your documents', 'مستنداتك', 'Vos documents', 'Ihre Dokumente', 'Ваши документы', '您的证件'],
  docsNone: ['No documents uploaded yet.', 'مفيش مستندات مرفوعة لسه.', 'Aucun document déposé pour l’instant.', 'Noch keine Dokumente hochgeladen.', 'Документы ещё не загружены.', '尚未上传证件。'],
  docsPrivate: ['Files are private: only you and the Yalla team can open them. PDF, JPEG, PNG or WebP, up to 10 MB each. An uploaded file cannot be replaced: withdraw it while it waits for review, then upload a new one.',
    'الملفات خاصة: محدش يقدر يفتحها غيرك وغير فريق يلا. PDF أو JPEG أو PNG أو WebP، لحد ١٠ ميجا للملف. الملف المرفوع مينفعش يتبدّل: اسحبه وهو مستني المراجعة وارفع واحد جديد.',
    'Les fichiers sont privés : seuls vous et l’équipe Yalla pouvez les ouvrir. PDF, JPEG, PNG ou WebP, 10 Mo maximum chacun. Un fichier déposé ne peut pas être remplacé : retirez-le tant qu’il attend l’examen, puis déposez-en un nouveau.',
    'Dateien sind privat: Nur Sie und das Yalla-Team können sie öffnen. PDF, JPEG, PNG oder WebP, je bis 10 MB. Eine hochgeladene Datei kann nicht ersetzt werden: Ziehen Sie sie zurück, solange sie auf Prüfung wartet, und laden Sie eine neue hoch.',
    'Файлы закрыты: открыть их можете только вы и команда Yalla. PDF, JPEG, PNG или WebP, до 10 МБ каждый. Загруженный файл нельзя заменить: отзовите его, пока он ждёт проверки, и загрузите новый.',
    '文件为私密：只有您和 Yalla 团队可以打开。支持 PDF、JPEG、PNG 或 WebP，每个不超过 10 MB。已上传的文件无法替换：在等待审核期间可撤回，然后上传新文件。'],
  docAdd: ['Upload a document', 'ارفع مستند', 'Déposer un document', 'Dokument hochladen', 'Загрузить документ', '上传证件'],
  docKind: ['Document type', 'نوع المستند', 'Type de document', 'Dokumentart', 'Тип документа', '证件类型'],
  docFile: ['File', 'الملف', 'Fichier', 'Datei', 'Файл', '文件'],
  docUpload: ['Upload', 'ارفع', 'Déposer', 'Hochladen', 'Загрузить', '上传'],
  uploading: ['Uploading…', 'بيترفع…', 'Envoi…', 'Wird hochgeladen…', 'Загрузка…', '正在上传…'],
  uploaded: ['Uploaded. The team will review it.', 'اترفع. الفريق هيراجعه.', 'Déposé. L’équipe va l’examiner.', 'Hochgeladen. Das Team prüft es.', 'Загружено. Команда его проверит.', '已上传，团队将进行审核。'],
  withdraw: ['Withdraw', 'اسحب', 'Retirer', 'Zurückziehen', 'Отозвать', '撤回'],
  dk_national_id: ['National ID', 'بطاقة الرقم القومي', 'Carte d’identité nationale', 'Personalausweis', 'Национальное удостоверение личности', '身份证'],
  dk_passport: ['Passport', 'باسبور', 'Passeport', 'Reisepass', 'Паспорт', '护照'],
  dk_guide_licence: ['Tour guide licence', 'رخصة مرشد سياحي', 'Carte de guide touristique', 'Reiseleiterlizenz', 'Лицензия гида', '导游证'],
  dk_tourism_permit: ['Tourism permit', 'تصريح سياحة', 'Autorisation touristique', 'Tourismusgenehmigung', 'Туристическое разрешение', '旅游经营许可'],
  dk_driving_licence: ['Driving licence', 'رخصة قيادة', 'Permis de conduire', 'Führerschein', 'Водительское удостоверение', '驾驶证'],
  dk_vehicle_licence: ['Vehicle licence', 'رخصة العربية', 'Carte grise', 'Fahrzeugschein', 'Свидетельство о регистрации ТС', '车辆行驶证'],
  dk_medical_licence: ['Medical licence', 'ترخيص طبي', 'Autorisation d’exercice médical', 'Ärztliche Zulassung', 'Медицинская лицензия', '医疗执业许可'],
  dk_insurance: ['Insurance', 'تأمين', 'Assurance', 'Versicherung', 'Страховка', '保险'],
  dk_other: ['Other document', 'مستند تاني', 'Autre document', 'Anderes Dokument', 'Другой документ', '其他证件'],
  ds_pending: ['Waiting for review', 'مستني المراجعة', 'En attente d’examen', 'Wartet auf Prüfung', 'Ждёт проверки', '等待审核'],
  ds_accepted: ['Accepted', 'اتقبل', 'Accepté', 'Angenommen', 'Принят', '已接受'],
  ds_rejected: ['Not accepted', 'متقبلش', 'Refusé', 'Nicht angenommen', 'Не принят', '未接受'],
  ds_withdrawn: ['Withdrawn', 'اتسحب', 'Retiré', 'Zurückgezogen', 'Отозван', '已撤回'],
  e_doc_none: ['Choose a file first.', 'اختار ملف الأول.', 'Choisissez d’abord un fichier.', 'Wählen Sie zuerst eine Datei.', 'Сначала выберите файл.', '请先选择文件。'],
  e_doc_type: ['Choose a PDF, JPEG, PNG or WebP file.', 'اختار ملف PDF أو JPEG أو PNG أو WebP.', 'Choisissez un fichier PDF, JPEG, PNG ou WebP.', 'Wählen Sie eine PDF-, JPEG-, PNG- oder WebP-Datei.', 'Выберите файл PDF, JPEG, PNG или WebP.', '请选择 PDF、JPEG、PNG 或 WebP 文件。'],
  e_doc_big: ['The file is larger than 10 MB.', 'الملف أكبر من ١٠ ميجا.', 'Le fichier dépasse 10 Mo.', 'Die Datei ist größer als 10 MB.', 'Файл больше 10 МБ.', '文件超过 10 MB。'],
  e_doc_dup: ['This file was already uploaded.', 'الملف ده اترفع قبل كده.', 'Ce fichier a déjà été déposé.', 'Diese Datei wurde bereits hochgeladen.', 'Этот файл уже загружен.', '该文件已上传过。'],
  e_doc_many: ['You can have up to 20 documents waiting or accepted.', 'تقدر يكون عندك لحد ٢٠ مستند مستني أو مقبول.', 'Vous pouvez avoir jusqu’à 20 documents en attente ou acceptés.', 'Sie können bis zu 20 wartende oder angenommene Dokumente haben.', 'Можно иметь не более 20 документов на проверке или принятых.', '待审核或已接受的证件最多 20 份。'],
  e_doc_closed: ['Uploading is not open for this account.', 'الرفع مش متاح للحساب ده.', 'Le dépôt n’est pas ouvert pour ce compte.', 'Hochladen ist für dieses Konto nicht möglich.', 'Загрузка для этого аккаунта недоступна.', '此账户无法上传。'],
  e_doc_generic: ['Could not upload. Check your connection and try again.', 'الرفع محصلش. اتأكد من النت وجرب تاني.', 'Dépôt impossible. Vérifiez votre connexion et réessayez.', 'Hochladen nicht möglich. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.', 'Не удалось загрузить. Проверьте подключение и попробуйте снова.', '无法上传。请检查网络后重试。'],
};

export const APP_KINDS = ['guide', 'driver', 'camel', 'felucca', 'hotel', 'clinic', 'other'];
export const DOC_KINDS = ['national_id', 'passport', 'guide_licence', 'tourism_permit', 'driving_licence', 'vehicle_licence', 'medical_licence', 'insurance', 'other'];
export const DOC_TYPES = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const DOC_MAX = 10485760;

// Same checks as the bucket and register_provider_document(); returns a text key or null.
export function checkDoc(file) {
  if (!file) return 'e_doc_none';
  if (!DOC_TYPES[file.type]) return 'e_doc_type';
  if (!(file.size >= 1) || file.size > DOC_MAX) return file.size > DOC_MAX ? 'e_doc_big' : 'e_doc_type';
  return null;
}

// Storage path inside the private bucket: '<user id>/<kind>-<random>.<ext>' (one level, only [A-Za-z0-9._-], as the server requires).
export function docPath(userId, kind, mime, rand) {
  const r = String(rand || '').replace(/[^a-z0-9]/gi, '').slice(0, 32) || 'x';
  return `${userId}/${String(kind).replace(/[^a-z_]/g, '')}-${r}.${DOC_TYPES[mime] || 'bin'}`;
}

// The application form, checked like the table constraints (name 2-120, phone 8-30 characters with at least 8 digits).
export function checkApplication(a) {
  const name = String(a.name || '').trim(), phone = String(a.phone || '').trim();
  if (name.length < 2 || name.length > 120 || phone.length > 30 || phone.replace(/\D/g, '').length < 8) return 'e_app_missing';
  return null;
}

// register/withdraw result codes -> text keys.
export function docErrKey(code) {
  const c = String(code || '').split(':')[0];
  return { bad_type: 'e_doc_type', too_big: 'e_doc_big', duplicate: 'e_doc_dup', too_many: 'e_doc_many', not_applicant: 'e_doc_closed', sign_in_required: 'e_doc_closed' }[c] || 'e_doc_generic';
}

export function makeT(lang) {
  const i = Math.max(0, LANGS.indexOf(lang));
  return (k, vars) => {
    const row = TX[k]; let s = row ? (row[i] || row[0]) : k;
    if (vars) for (const [a, b] of Object.entries(vars)) s = s.split('{' + a + '}').join(String(b));
    return s;
  };
}

// Minutes Cairo is ahead of UTC at a given instant (handles Egypt's summer time).
export function cairoOffsetMin(ms) {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms));
  const g = k => +p.find(x => x.type === k).value;
  return Math.round((Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - Math.floor(ms / 1000) * 1000) / 60000);
}

// 'YYYY-MM-DD' + 'HH:MM' in Cairo time -> UTC ISO string (null if invalid).
export function cairoISO(date, time) {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || ''), t = /^(\d{2}):(\d{2})$/.exec(time || '');
  if (!d || !t) return null;
  const naive = Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]);
  let ms = naive - cairoOffsetMin(naive) * 60000;
  ms = naive - cairoOffsetMin(ms) * 60000;
  return new Date(ms).toISOString();
}

// UTC instant -> { date: 'YYYY-MM-DD', time: 'HH:MM' } in Cairo time.
export function cairoParts(iso) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso));
  const g = k => p.find(x => x.type === k).value;
  return { date: `${g('year')}-${g('month')}-${g('day')}`, time: `${g('hour')}:${g('minute')}` };
}

// Next day of a 'YYYY-MM-DD' date.
export function addDays(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// Slot start/end ISO from a date and two times; an end at or before the start means the next day (night tours).
export function slotRange(date, from, to) {
  const s = cairoISO(date, from); if (!s) return null;
  let e = cairoISO(date, to); if (!e) return null;
  if (e <= s) e = cairoISO(addDays(date, 1), to);
  return { starts_at: s, ends_at: e };
}

// Places taken on a slot, counted like the server (slot_taken): every booking except cancelled or declined.
export function takenBySlot(bookings) {
  const m = {};
  for (const b of bookings || []) if (b.slot_id && !['cancelled', 'declined'].includes(b.status)) m[b.slot_id] = (m[b.slot_id] || 0) + 1;
  return m;
}

// Server result codes -> text keys.
export function errKey(code, area) {
  const c = String(code || '');
  if (c === 'too_many') return area === 'slot' ? 'e_too_many_slot' : 'e_too_many_svc';
  if (['bad_title', 'bad_duration', 'bad_price', 'bad_time', 'bad_capacity', 'overlap', 'has_bookings', 'not_found', 'not_provider'].includes(c)) return 'e_' + c;
  return 'e_generic';
}
