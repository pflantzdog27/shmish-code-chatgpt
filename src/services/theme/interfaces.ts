export interface IThemeService {
  getCurrentTheme(): Theme;
  setTheme(theme: 'light' | 'dark' | 'auto'): void;
  getAvailableThemes(): ThemeDefinition[];
  registerTheme(theme: ThemeDefinition): void;
  onThemeChange(callback: (theme: Theme) => void): () => void;
}

export interface Theme {
  name: string;
  type: 'light' | 'dark';
  colors: ThemeColors;
  fonts: ThemeFonts;
  spacing: ThemeSpacing;
}

export interface ThemeColors {
  primary: string;
  secondary: string;
  background: string;
  surface: string;
  text: string;
  textSecondary: string;
  border: string;
  error: string;
  warning: string;
  success: string;
  info: string;
  
  editor: {
    background: string;
    text: string;
    selection: string;
    cursor: string;
    lineNumber: string;
    activeLineBackground: string;
  };
  
  syntax: {
    keyword: string;
    string: string;
    number: string;
    comment: string;
    function: string;
    variable: string;
    type: string;
    operator: string;
  };
}

export interface ThemeFonts {
  family: string;
  familyMono: string;
  sizeBase: string;
  sizeSmall: string;
  sizeLarge: string;
  weightNormal: number;
  weightBold: number;
}

export interface ThemeSpacing {
  unit: number;
  xs: string;
  sm: string;
  md: string;
  lg: string;
  xl: string;
}

export interface ThemeDefinition {
  name: string;
  type: 'light' | 'dark';
  theme: Theme;
}