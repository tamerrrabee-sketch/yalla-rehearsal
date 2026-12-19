// Ask Yalla answers only from app data: emergencies first, places with hours/fees, honest "no answer" otherwise.
import { beforeAll, describe, expect, test } from 'vitest';
import { boot, settle, type App } from './boot';

let a: App, answer: (q: string) => string, topic: (q: string) => string | undefined;
beforeAll(async () => {
  a = await boot({ lang: 'en' });
  a.api.go('ask', {}); await settle();
  const m = await import('../src/views/ask.js'); answer = m._askAnswer; topic = m._askTopic as unknown as (q: string) => string | undefined;
});

describe('Ask Yalla', () => {
  test('the screen says it is not AI and offers example questions', () => {
    const h = a.html();
    expect(h).toContain(a.api.t('ask8D'));
    expect(h).toContain('data-act="x8Ask"');
  });
  test('emergency words give call links before anything else', () => {
    for (const q of ['police!', 'I need an ambulance', 'شرطة', 'Notfall']) {
      const h = answer(q);
      expect(h, q).toContain('href="tel:122"');
      expect(h, q).toContain('href="tel:123"');
    }
  });
  test('a place name returns hours, fee, add-to-trip and Google reviews, labelled as guide info', () => {
    const h = answer('Is Karnak open now?');
    expect(h).toContain('data-act="addAct" data-id="karnak"');
    expect(h).toContain('google.com/maps/search');
    expect(h).toContain('src8-guide');
  });
  test('Arabic place names match too', () => {
    expect(answer('الأهرامات مفتوحة؟')).toContain('data-id="pyramids"');
  });
  test('guide questions repeat that no guide takes bookings yet', () => {
    expect(answer('can I book a guide')).toContain(a.api.t('g8Note'));
  });
  test('unknown questions admit it and offer search', () => {
    const h = answer('qwerty zxcv');
    expect(h).toContain(a.api.t('ask8None'));
    expect(h).toContain('data-act="x8Find"');
  });

  // retest H8A
  const setLang = async (l: string) => { a.api.state().lang = l; await settle(); };
  test('greetings get a friendly, useful start in all six languages, with next actions and the staff note', async () => {
    const G: Record<string, string[]> = {
      en: ['hi', 'Hi!', 'HELLO', 'hey there', 'Good morning', 'hello Yalla', 'hi.'],
      ar: ['مرحبا', 'أهلاً', 'السلام عليكم', 'صباح الخير', 'اهلا وسهلا'],
      fr: ['bonjour', 'Salut !', 'Bonsoir'],
      de: ['Hallo', 'guten Tag', 'Moin!'],
      ru: ['Привет', 'здравствуйте!', 'Добрый день'],
      zh: ['你好', '您好！', '嗨', '大家好'],
    };
    for (const [l, qs] of Object.entries(G)) {
      await setLang(l);
      for (const q of qs) {
        const h = answer(q);
        expect(h, `${l} ${q}`).toContain(a.api.t('ask9Hi'));
        expect(h, `${l} ${q}`).not.toContain(a.api.t('ask8None'));
        for (const v of ['explore', 'transit', 'planner']) expect(h, `${l} ${q}`).toContain(`data-v="${v}"`);
        expect(h, `${l} ${q}`).toContain(a.api.t('ask9Who'));
        expect(h, `${l} ${q}`).toContain(a.api.t('ask9Staff'));
        expect(h, `${l} ${q}`).not.toContain('tel:');
      }
    }
    await setLang('en');
  });
  test('a greeting before a question answers the question; thanks get a reply', () => {
    expect(answer('hi, is Karnak open now?')).toContain('data-id="karnak"');
    expect(answer('hello police!')).toContain('href="tel:122"');
    expect(answer('你好，地铁')).toContain('data-v="metro"');
    expect(answer('thanks!')).toContain(a.api.t('ask9Thx'));
  });
  test('train is not rain: train questions get rail guidance, never weather, a fare or a booking', async () => {
    for (const [l, q] of [['en', 'Can I book a train ticket?'], ['en', 'How much is the train to Luxor?'], ['en', 'TRAIN fare???'], ['ar', 'ممكن أحجز تذكرة قطار؟'], ['ar', 'بالقطار لأسوان'], ['fr', 'Puis-je réserver un billet de train ?'], ['de', 'Kann ich ein Zugticket buchen? Zug nach Luxor'], ['ru', 'Можно купить билет на поезд?'], ['zh', '可以订火车票吗']] as const) {
      await setLang(l);
      const h = answer(q);
      expect(topic(q), `${l} ${q}`).toBe('rail');
      expect(h, `${l} ${q}`).toContain(a.api.t('ask9Train'));
      expect(h, `${l} ${q}`).not.toContain(a.api.t('src8WxOff'));
      expect(h, `${l} ${q}`).not.toContain('data-act="checkout"');
      expect(h.replace(/<[^>]+>/g, ''), `${l} ${q}`).not.toMatch(/EGP|ج\.م|£|\d+\s?(EGP|LE)/);
    }
    await setLang('en');
  });
  test('whole-word matching: hotel is not hot, tipsy words and plan names do not misfire', () => {
    expect(topic('Is it going to rain tomorrow?')).toBe('weather');
    expect(topic('Is it hot in Aswan?')).toBe('weather');
    expect(topic('Where is my hotel?')).toBeUndefined();
    expect(topic('Strain my back')).toBeUndefined();
    expect(topic('Is the metro open?')).toBe('metro');
    expect(topic('天气怎么样')).toBe('weather');
    expect(topic('Погода в Луксоре')).toBe('weather');
  });
  test('mixed travel and safety: emergency comes first and the call stays a link the person taps', () => {
    for (const q of ['My passport was stolen on the train', 'train ambulance', 'في القطار اتسرقت', '火车上被偷了，报警']) {
      const h = answer(q);
      expect(h, q).toContain('href="tel:122"');
      expect(h, q).not.toContain(a.api.t('ask9Train'));
    }
    expect(answer('police')).not.toMatch(/location\.href|window\.open|autoplay/);
  });
  test('Chinese and Arabic without spaces or with attached words still match places and topics', async () => {
    expect(topic('请问汇率是多少')).toBe('rates');
    expect(topic('وبالمترو')).toBe('metro');
    await setLang('fr'); expect(topic('Quel temps fait-il ? météo')).toBe('weather'); await setLang('en');
  });
  test('unsupported questions keep the honest fallback with search and the team (not a promise)', () => {
    const h = answer('What is the meaning of life?');
    expect(h).toContain(a.api.t('ask8None'));
    expect(h).toContain('data-act="x8Find"');
    expect(h).toContain('data-v="team"');
  });
});
