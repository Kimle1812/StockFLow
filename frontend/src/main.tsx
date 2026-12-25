import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ConfigProvider } from 'antd'
import App from './App.tsx'
import { themeConfig } from './theme/themeConfig'
import { borderRadius, colors, dimensions, shadows, spacing, typography } from './theme/tokens'
import './styles/global.css'

const cssTokens = {
  '--stockflow-font': `${typography.fontFamily}, system-ui, sans-serif`,
  '--stockflow-text': colors.textPrimary,
  '--stockflow-text-secondary': colors.textSecondary,
  '--stockflow-background': colors.background,
  '--stockflow-primary': colors.primary,
  '--stockflow-accent': colors.accent,
  '--stockflow-surface': colors.surface,
  '--stockflow-border': colors.border,
  '--stockflow-light': colors.lightGreen,
  '--stockflow-low-bg': colors.lowStockBackground,
  '--stockflow-low-fg': colors.lowStockForeground,
  '--stockflow-auth-text': colors.authText,
  '--stockflow-auth-secondary': colors.authTextSecondary,
  '--stockflow-auth-border': colors.authFieldBorder,
  '--stockflow-required': colors.authRequiredMark,
  '--stockflow-stock-chart': colors.outOfStockChart,
  '--stockflow-stock-alert': colors.stockAlertForeground,
  '--login-field-height': `${dimensions.auth.loginFieldHeight}px`,
  '--register-field-height': `${dimensions.auth.registerFieldHeight}px`,
  '--auth-field-radius': `${borderRadius.authField}px`,
  '--landing-padding': `${spacing.public.sectionPadding}px`,
  '--landing-hero-size': `${typography.public.heroHeading.fontSize}px`,
  '--landing-hero-tracking': `${typography.public.heroHeading.letterSpacing}px`,
  '--landing-heading-size': `${typography.public.featureHeading.fontSize}px`,
  '--dashboard-sidebar': `${dimensions.dashboard.sidebarWidth}px`,
  '--dashboard-header': `${dimensions.dashboard.headerHeight}px`,
  '--dashboard-padding': `${spacing.dashboard.headerPaddingX}px`,
  '--dashboard-sidebar-padding': `${spacing.dashboard.sidebarPadding}px`,
  '--dashboard-card-radius': `${borderRadius.dashboardCard}px`,
  '--dashboard-card-shadow': shadows.dashboardCard,
}

const rootStyle = document.documentElement.style
for (const [name, value] of Object.entries(cssTokens)) rootStyle.setProperty(name, value)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfigProvider theme={themeConfig}>
      <App />
    </ConfigProvider>
  </StrictMode>,
)
