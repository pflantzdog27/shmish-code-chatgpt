import { injectable } from 'inversify';
import { IThemeService, Theme, ThemeDefinition } from './interfaces.js';

@injectable()
export class ThemeService implements IThemeService {
  private currentTheme: Theme;
  private themes: Map<string, ThemeDefinition> = new Map();
  private listeners: Set<(theme: Theme) => void> = new Set();
  private preferredTheme: 'light' | 'dark' | 'auto' = 'auto';

  constructor() {
    this.registerDefaultThemes();
    this.currentTheme = this.getInitialTheme();
    this.watchSystemTheme();
  }

  getCurrentTheme(): Theme {
    return this.currentTheme;
  }

  setTheme(theme: 'light' | 'dark' | 'auto'): void {
    this.preferredTheme = theme;
    
    if (theme === 'auto') {
      this.currentTheme = this.getSystemTheme();
    } else {
      const themeDefinition = this.themes.get(theme);
      if (themeDefinition) {
        this.currentTheme = themeDefinition.theme;
      }
    }

    this.notifyListeners();
  }

  getAvailableThemes(): ThemeDefinition[] {
    return Array.from(this.themes.values());
  }

  registerTheme(themeDefinition: ThemeDefinition): void {
    this.themes.set(themeDefinition.name, themeDefinition);
  }

  onThemeChange(callback: (theme: Theme) => void): () => void {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  private registerDefaultThemes(): void {
    this.registerTheme({
      name: 'light',
      type: 'light',
      theme: {
        name: 'Light',
        type: 'light',
        colors: {
          primary: '#0066cc',
          secondary: '#6c757d',
          background: '#ffffff',
          surface: '#f8f9fa',
          text: '#212529',
          textSecondary: '#6c757d',
          border: '#dee2e6',
          error: '#dc3545',
          warning: '#ffc107',
          success: '#28a745',
          info: '#17a2b8',
          
          editor: {
            background: '#ffffff',
            text: '#212529',
            selection: '#b3d4fc',
            cursor: '#212529',
            lineNumber: '#6c757d',
            activeLineBackground: '#f8f9fa',
          },
          
          syntax: {
            keyword: '#0066cc',
            string: '#28a745',
            number: '#dc3545',
            comment: '#6c757d',
            function: '#6f42c1',
            variable: '#e83e8c',
            type: '#fd7e14',
            operator: '#212529',
          },
        },
        fonts: {
          family: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
          familyMono: 'SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
          sizeBase: '14px',
          sizeSmall: '12px',
          sizeLarge: '16px',
          weightNormal: 400,
          weightBold: 600,
        },
        spacing: {
          unit: 4,
          xs: '4px',
          sm: '8px',
          md: '16px',
          lg: '24px',
          xl: '32px',
        },
      },
    });

    this.registerTheme({
      name: 'dark',
      type: 'dark',
      theme: {
        name: 'Dark',
        type: 'dark',
        colors: {
          primary: '#4dabf7',
          secondary: '#868e96',
          background: '#1a1a1a',
          surface: '#2d2d2d',
          text: '#e9ecef',
          textSecondary: '#adb5bd',
          border: '#495057',
          error: '#ff6b6b',
          warning: '#ffd43b',
          success: '#51cf66',
          info: '#4dabf7',
          
          editor: {
            background: '#1e1e1e',
            text: '#d4d4d4',
            selection: '#264f78',
            cursor: '#aeafad',
            lineNumber: '#858585',
            activeLineBackground: '#2a2a2a',
          },
          
          syntax: {
            keyword: '#569cd6',
            string: '#ce9178',
            number: '#b5cea8',
            comment: '#6a9955',
            function: '#dcdcaa',
            variable: '#9cdcfe',
            type: '#4ec9b0',
            operator: '#d4d4d4',
          },
        },
        fonts: {
          family: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
          familyMono: 'SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
          sizeBase: '14px',
          sizeSmall: '12px',
          sizeLarge: '16px',
          weightNormal: 400,
          weightBold: 600,
        },
        spacing: {
          unit: 4,
          xs: '4px',
          sm: '8px',
          md: '16px',
          lg: '24px',
          xl: '32px',
        },
      },
    });
  }

  private getInitialTheme(): Theme {
    const defaultTheme = process.env.DEFAULT_THEME || 'dark';
    
    if (defaultTheme === 'auto') {
      return this.getSystemTheme();
    }
    
    const theme = this.themes.get(defaultTheme);
    return theme?.theme || this.themes.get('dark')!.theme;
  }

  private getSystemTheme(): Theme {
    if (typeof window !== 'undefined' && window.matchMedia) {
      const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      return this.themes.get(isDark ? 'dark' : 'light')!.theme;
    }
    return this.themes.get('dark')!.theme;
  }

  private watchSystemTheme(): void {
    if (typeof window !== 'undefined' && window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      mediaQuery.addEventListener('change', (e) => {
        if (this.preferredTheme === 'auto') {
          this.currentTheme = this.themes.get(e.matches ? 'dark' : 'light')!.theme;
          this.notifyListeners();
        }
      });
    }
  }

  private notifyListeners(): void {
    this.listeners.forEach(listener => listener(this.currentTheme));
  }
}