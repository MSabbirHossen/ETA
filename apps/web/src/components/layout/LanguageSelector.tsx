"use client";

import React, { useState, useRef, useEffect } from 'react';
import { Globe, ChevronDown, Check } from 'lucide-react';
import { useI18n, SupportedLocale, LOCALE_METADATA, SUPPORTED_LOCALES } from '../../i18n';

export interface LanguageSelectorProps {
  variant?: 'header' | 'compact' | 'footer';
  className?: string;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  variant = 'header',
  className = '',
}) => {
  const { locale, setLocale } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentMeta = LOCALE_METADATA[locale] || LOCALE_METADATA[SupportedLocale.EN];

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const handleSelect = async (loc: SupportedLocale) => {
    setIsOpen(false);
    if (loc !== locale) {
      await setLocale(loc);
    }
  };

  return (
    <div ref={dropdownRef} className={`relative inline-block text-start ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Select language. Current language: ${currentMeta.nativeName}`}
        className="flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm text-ink-2 hover:bg-raised hover:text-ink"
      >
        <Globe className="h-5 w-5" aria-hidden="true" />
        <span className={variant === 'header' ? 'max-xl:hidden' : ''}>{currentMeta.nativeName}</span>
        <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''} ${variant === 'header' ? 'max-xl:hidden' : ''}`} aria-hidden="true" />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Available Languages"
          className="absolute end-0 z-50 mt-2 w-44 rounded-xl border border-line bg-surface p-2 shadow-xl"
        >
          {SUPPORTED_LOCALES.map((loc) => {
            const meta = LOCALE_METADATA[loc];
            const isSelected = loc === locale;
            return (
              <button
                key={loc}
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelect(loc)}
                className={`flex min-h-10 w-full items-center justify-between rounded-lg px-3 text-sm ${isSelected ? 'font-semibold text-accent' : 'text-ink'} hover:bg-raised`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-sans">{meta.nativeName}</span>
                </div>
                {isSelected && <Check className="h-3.5 w-3.5 text-accent" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
