import { describe, it, expect, beforeEach } from 'vitest';
import { ThemeService } from './theme.js';

describe('ThemeService', () => {
  let themeService: ThemeService;

  beforeEach(() => {
    themeService = new ThemeService();
  });

  it('should have a default theme', () => {
    const theme = themeService.getCurrentTheme();
    expect(theme).toBeDefined();
    expect(theme.name).toBeDefined();
    expect(theme.type).toMatch(/light|dark/);
  });

  it('should switch between themes', () => {
    themeService.setTheme('light');
    expect(themeService.getCurrentTheme().type).toBe('light');

    themeService.setTheme('dark');
    expect(themeService.getCurrentTheme().type).toBe('dark');
  });

  it('should provide available themes', () => {
    const themes = themeService.getAvailableThemes();
    expect(themes).toHaveLength(2);
    expect(themes.some(t => t.type === 'light')).toBe(true);
    expect(themes.some(t => t.type === 'dark')).toBe(true);
  });

  it('should notify listeners on theme change', () => {
    let notified = false;
    const unsubscribe = themeService.onThemeChange(() => {
      notified = true;
    });

    themeService.setTheme('light');
    expect(notified).toBe(true);

    unsubscribe();
  });

  it('should register custom themes', () => {
    const customTheme = {
      name: 'custom',
      type: 'dark' as const,
      theme: {
        name: 'Custom Dark',
        type: 'dark' as const,
        colors: {} as any,
        fonts: {} as any,
        spacing: {} as any,
      },
    };

    themeService.registerTheme(customTheme);
    const themes = themeService.getAvailableThemes();
    expect(themes.some(t => t.name === 'custom')).toBe(true);
  });
});