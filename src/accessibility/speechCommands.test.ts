import { describe, expect, it } from 'vitest';
import { parseVoiceCommand } from './speechCommands';

describe('Push-to-Talk command parsing', () => {
  it.each([
    ['Where am I?', 'en', { type: 'whereAmI' }],
    ['Read the current page', 'en', { type: 'readPage' }],
    ['Read current section', 'en', { type: 'readSection' }],
    ['List available sections', 'en', { type: 'listSections' }],
    ['Open the client overview', 'en', { type: 'openSection', name: 'client overview' }],
    ['Return to previous section', 'en', { type: 'previousSection' }],
    ['Read the selected row', 'en', { type: 'readTable' }],
    ['Move to next row', 'en', { type: 'nextRow' }],
    ['Previous row', 'en', { type: 'previousRow' }],
    ['Stop spoken guidance', 'en', { type: 'stopSpeech' }],
    ['أين أنا؟', 'ar', { type: 'whereAmI' }],
    ['اقرأ الصفحة الحالية', 'ar', { type: 'readPage' }],
    ['اقرأ القسم الحالي', 'ar', { type: 'readSection' }],
    ['اعرض الأقسام المتاحة', 'ar', { type: 'listSections' }],
    ['افتح قسم العملاء', 'ar', { type: 'openSection', name: 'العملاء' }],
    ['ارجع إلى القسم السابق', 'ar', { type: 'previousSection' }],
    ['اقرأ الصف المحدد', 'ar', { type: 'readTable' }],
    ['انتقل إلى الصف التالي', 'ar', { type: 'nextRow' }],
    ['الصف السابق', 'ar', { type: 'previousRow' }],
    ['أوقف الإرشاد الصوتي', 'ar', { type: 'stopSpeech' }],
  ])('parses %s in %s', (transcript, language, expected) => {
    expect(parseVoiceCommand(transcript, language)).toEqual(expected);
  });

  it('requires manual confirmation for destructive or sensitive requests', () => {
    expect(parseVoiceCommand('delete this client', 'en')).toEqual({ type: 'confirmationRequired' });
    expect(parseVoiceCommand('احذف العميل', 'ar')).toEqual({ type: 'confirmationRequired' });
  });

  it('does not treat unrelated speech as a command', () => {
    expect(parseVoiceCommand('I was talking about the project yesterday', 'en')).toEqual({ type: 'unknown' });
    expect(parseVoiceCommand('حدثني عن الطقس اليوم', 'ar')).toEqual({ type: 'unknown' });
  });
});
