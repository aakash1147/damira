import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

const THEME_STORAGE_KEY = 'damira-theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  readonly isDark = signal(this.readSavedTheme());

  constructor() {
    this.applyTheme(this.isDark());
  }

  toggle(): void {
    const nextTheme = !this.isDark();
    this.document.defaultView?.localStorage.setItem(THEME_STORAGE_KEY, nextTheme ? 'dark' : 'light');
    this.applyTheme(nextTheme);
    this.isDark.set(nextTheme);
  }

  private readSavedTheme(): boolean {
    return this.document.defaultView?.localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
  }

  private applyTheme(isDark: boolean): void {
    this.document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  }
}
