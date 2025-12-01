import React, { createContext, useContext, useState, useCallback, ReactNode, useEffect } from 'react';
import { useAuth } from './useAuth';
import { updateDriver } from '../services/apiService';

export type Language = 'en' | 'hi' | 'mr';
const SUPPORTED_LANGUAGES: Language[] = ['en', 'hi', 'mr'];

interface I18nContextType {
    language: Language;
    setLanguage: (lang: Language) => void;
    t: (key: string, replacements?: Record<string, string>) => string;
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

export const I18nProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const { driver, updateDriver: updateAuthDriver } = useAuth();
    const [language, setLanguageState] = useState<Language>(() => (driver?.preferred_language as Language) || 'en');
    const [translations, setTranslations] = useState<Record<Language, any> | null>(null);

    useEffect(() => {
        const loadTranslations = async () => {
            try {
                const responses = await Promise.all([
                    fetch('./locales/en.json'),
                    fetch('./locales/hi.json'),
                    fetch('./locales/mr.json'),
                ]);

                for (const res of responses) {
                    if (!res.ok) throw new Error(`Failed to fetch ${res.url}`);
                }

                const [en, hi, mr] = await Promise.all(responses.map(res => res.json()));
                setTranslations({ en, hi, mr });
            } catch (error) {
                console.error("Failed to load translation files", error);
                setTranslations({ en: {}, hi: {}, mr: {} });
            }
        };
        loadTranslations();
    }, []);

    useEffect(() => {
        // Sync language when driver logs in or out
        setLanguageState((driver?.preferred_language as Language) || 'en');
    }, [driver]);

    const setLanguage = async (lang: Language) => {
        if (!SUPPORTED_LANGUAGES.includes(lang)) return;

        setLanguageState(lang); // Update UI immediately

        if (driver) {
            const originalLanguage = driver.preferred_language;
            updateAuthDriver({ preferred_language: lang }); // Update session immediately
            try {
                await updateDriver(driver.id, { preferred_language: lang }); // Persist to DB
            } catch (error) {
                console.error("Failed to save language preference:", error);
                // Revert on failure
                updateAuthDriver({ preferred_language: originalLanguage });
                setLanguageState((originalLanguage as Language) || 'en');
            }
        }
    };

    const t = useCallback((key: string, replacements?: Record<string, string>): string => {
        if (!translations) {
            return key;
        }

        const findTranslation = (lang: Language): string | undefined => {
            const keys = key.split('.');
            let result: any = translations[lang];
            for (const k of keys) {
                result = result?.[k];
                if (result === undefined) return undefined;
            }
            return typeof result === 'string' ? result : undefined;
        };

        let translated = findTranslation(language) ?? findTranslation('en') ?? key;

        if (replacements) {
            Object.entries(replacements).forEach(([placeholder, value]) => {
                translated = translated.replace(new RegExp(`{{${placeholder}}}`, 'g'), value);
            });
        }

        return translated;
    }, [language, translations]);

    return React.createElement(
        I18nContext.Provider,
        { value: { language, setLanguage, t } },
        children
    );
};

export const useI18n = () => {
    const context = useContext(I18nContext);
    if (context === undefined) {
        throw new Error('useI18n must be used within an I18nProvider');
    }
    return context;
};