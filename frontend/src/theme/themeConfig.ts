import type { ThemeConfig } from 'antd'
import { borderRadius, colors, dimensions, shadows, spacing, typography } from './tokens'

export const themeConfig: ThemeConfig = {
  token: {
    colorPrimary: colors.primary,
    colorLink: colors.primary,
    colorText: colors.textPrimary,
    colorTextSecondary: colors.textSecondary,
    colorBgLayout: colors.background,
    colorBgContainer: colors.surface,
    colorBorder: colors.border,
    fontFamily: 'var(--stockflow-font)',
    fontSize: typography.public.body.fontSize,
  },
  components: {
    Button: { fontWeight: typography.public.button.fontWeight },
    Input: { activeBorderColor: colors.primary },
    Menu: {
      darkItemBg: colors.primary,
      darkItemColor: colors.sidebarText,
      darkItemSelectedBg: colors.accent,
      darkItemSelectedColor: colors.textPrimary,
      itemBorderRadius: borderRadius.dashboardMenuItem,
      itemHeight: dimensions.dashboard.menuItemHeight,
      iconSize: dimensions.dashboard.menuIconSize,
      iconMarginInlineEnd: spacing.dashboard.menuIconGap,
    },
    Card: { borderRadiusLG: borderRadius.dashboardCard, boxShadowTertiary: shadows.dashboardCard },
  },
}
