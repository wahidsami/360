import { describe, expect, it } from 'vitest';
import i18n from './i18n';

describe('Mission 07 Settings translations', () => {
  it('provides Arabic and English labels for the Settings and speech controls', () => {
    const arabic = i18n.getFixedT('ar');
    const english = i18n.getFixedT('en');
    expect(arabic('settings_subtitle')).toBe('إعدادات النظام والتفضيلات.');
    expect(arabic('sso_configuration')).toBe('الدخول الموحد (SSO)');
    expect(arabic('custom_field_definitions')).toBe('تعريفات الحقول المخصصة');
    expect(arabic('accessibility_spoken_guidance')).toBe('الإرشاد الصوتي');
    expect(arabic('settings_2fa_title')).toBe('التحقق بخطوتين');
    expect(arabic('settings_change_password_title')).toBe('تغيير كلمة المرور');
    expect(arabic('speech_advanced_controls')).toBe('عناصر التحكم الصوتي المتقدمة');
    expect(english('settings_subtitle')).toBe('System configuration and preferences.');
    expect(english('speech_enable')).toBe('Enable spoken guidance');
  });
});
