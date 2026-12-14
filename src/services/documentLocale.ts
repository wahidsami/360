export function syncDocumentLocale(language: string) {
  const locale = language.toLowerCase().startsWith('ar') ? 'ar' : 'en';
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  window.localStorage.setItem('arena360_language', locale);
}
