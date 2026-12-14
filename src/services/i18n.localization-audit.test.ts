import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import i18n, { resources } from './i18n';

describe('localization resource audit', () => {
  const english = resources.en.translation;
  const arabic = resources.ar.translation;

  it('provides a matching Arabic entry for every English message', () => {
    const missing = Object.keys(english).filter((key) => !(key in arabic));
    expect(missing, `Arabic is missing: ${missing.join(', ')}`).toEqual([]);
    const missingEnglish = Object.keys(arabic).filter((key) => !(key in english));
    expect(missingEnglish, `English is missing: ${missingEnglish.join(', ')}`).toEqual([]);
    const emptyArabic = Object.keys(english).filter((key) => typeof arabic[key as keyof typeof arabic] !== 'string' || !arabic[key as keyof typeof arabic].trim());
    expect(emptyArabic, `Arabic entries are empty: ${emptyArabic.join(', ')}`).toEqual([]);
  });

  it('does not rely on English as an Arabic fallback', () => {
    expect(i18n.options.fallbackLng).toBe(false);
    expect(i18n.getFixedT('ar')('localization_audit_missing_key')).toBe('localization_audit_missing_key');
  });

  it('defines every statically referenced translation key in both languages', () => {
    const sourceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    const sourceFiles: string[] = [];
    const collect = (directory: string) => {
      for (const name of readdirSync(directory)) {
        const file = resolve(directory, name);
        if (statSync(file).isDirectory()) collect(file);
        else if (/\.tsx?$/.test(name) && !/\.test\./.test(name) && !name.endsWith('i18n.ts')) sourceFiles.push(file);
      }
    };
    collect(sourceRoot);

    const referenced = new Set<string>();
    for (const file of sourceFiles) {
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(/\bt\(\s*(['"])([A-Za-z0-9_.-]+)\1/g)) referenced.add(match[2]);
    }

    const missing = [...referenced].filter((key) => !(key in english) || !(key in arabic)).sort();
    expect(missing, `Translation keys referenced by source but missing from a language: ${missing.join(', ')}`).toEqual([]);
  });
});
