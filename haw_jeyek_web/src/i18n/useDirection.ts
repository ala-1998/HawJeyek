import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

export function useDirection(): 'ltr' | 'rtl' {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language ?? 'fr';
  const direction = language.startsWith('ar') ? 'rtl' : 'ltr';

  useEffect(() => {
    const normalizedLanguage = language.startsWith('ar')
      ? 'ar'
      : language.startsWith('en')
        ? 'en'
        : 'fr';
    document.documentElement.dir = normalizedLanguage === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = normalizedLanguage;
  }, [language]);

  return direction;
}
