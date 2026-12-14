export type VoiceCommand =
  | { type: 'whereAmI' }
  | { type: 'readPage' }
  | { type: 'readSection' }
  | { type: 'listSections' }
  | { type: 'openSection'; name: string }
  | { type: 'previousSection' }
  | { type: 'readTable' }
  | { type: 'nextRow' }
  | { type: 'previousRow' }
  | { type: 'stopSpeech' }
  | { type: 'confirmationRequired' }
  | { type: 'unknown' };

export function normalizeVoiceText(value: string) {
  return value
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[؟?!.،,؛;:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseVoiceCommand(transcript: string, language: string): VoiceCommand {
  const text = normalizeVoiceText(transcript);
  const arabic = language.toLowerCase().startsWith('ar');

  if (/(delete|remove|archive|financial|finance|permission|permissions|حذف|احذف|حذف|ارشفة|أرشفة|صلاحيات|مالية|مالي)/i.test(text)) {
    return { type: 'confirmationRequired' };
  }

  if (arabic) {
    if (/^(اين انا|انا فين|ما هذا المكان|ما الصفحة الحالية)$/.test(text)) return { type: 'whereAmI' };
    if (/^(اقرا|اقرأ) (الصفحة الحالية|الصفحة)$/.test(text)) return { type: 'readPage' };
    if (/^(اقرا|اقرأ) (القسم الحالي|هذا القسم)$/.test(text)) return { type: 'readSection' };
    if (/^(اعرض|اذكر|ما هي) (الاقسام المتاحة|الاقسام)$/.test(text)) return { type: 'listSections' };
    if (/^(ارجع|عد|عودة) (الى )?(القسم السابق|السابق)$/.test(text)) return { type: 'previousSection' };
    if (/^(اقرا|اقرأ) (الجدول الحالي|الجدول|الصف المحدد|الصف الحالي)$/.test(text)) return { type: 'readTable' };
    if (/^(انتقل الى )?(الصف التالي|الصف اللي بعده)$/.test(text)) return { type: 'nextRow' };
    if (/^(انتقل الى )?(الصف السابق|الصف اللي قبله)$/.test(text)) return { type: 'previousRow' };
    if (/^(اوقف|أوقف|توقف عن) (الارشاد الصوتي|الكلام|القراءة)$/.test(text)) return { type: 'stopSpeech' };
    const openMatch = text.match(/^(افتح|اذهب الى|انتقل الى) (?:القسم |قسم )?(.+)$/);
    if (openMatch?.[2]) return { type: 'openSection', name: openMatch[2] };
    return { type: 'unknown' };
  }

  if (/^(where am i|what page am i on|what section am i in)$/.test(text)) return { type: 'whereAmI' };
  if (/^(read (the )?)?(current )?page$|^read (the )?current page$/.test(text)) return { type: 'readPage' };
  if (/^read (the )?(current )?section$/.test(text)) return { type: 'readSection' };
  if (/^(list|show|what are) (the )?(available )?sections$/.test(text)) return { type: 'listSections' };
  if (/^(go back|return) to (the )?previous section$|^previous section$/.test(text)) return { type: 'previousSection' };
  if (/^read (the )?(current )?(table|selected row|current row)$/.test(text)) return { type: 'readTable' };
  if (/^(move to )?next row$/.test(text)) return { type: 'nextRow' };
  if (/^(move to )?previous row$/.test(text)) return { type: 'previousRow' };
  if (/^(stop|stop reading|stop spoken guidance|stop speech)$/.test(text)) return { type: 'stopSpeech' };
  const openMatch = text.match(/^(open|go to|navigate to) (?:the )?(.+)$/);
  if (openMatch?.[2]) return { type: 'openSection', name: openMatch[2] };
  return { type: 'unknown' };
}
