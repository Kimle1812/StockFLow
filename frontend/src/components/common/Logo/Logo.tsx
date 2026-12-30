import type { CSSProperties } from 'react'
import dashboardLogo from '../../../assets/logos/logo-dashboard.svg'
import publicLogo from '../../../assets/logos/logo-public.svg'
import { colors, dimensions, spacing, typography } from '../../../theme/tokens'
import './Logo.css'

type LogoProps =
  | { variant?: 'public' | 'auth'; subtitle?: never }
  | { variant: 'dashboard'; subtitle?: string }

type LogoStyle = CSSProperties & Record<`--logo-${string}`, string>

export default function Logo({ variant = 'public', subtitle }: LogoProps) {
  const isPublic = variant === 'public'
  const isDashboard = variant === 'dashboard'
  const icon = isPublic ? dimensions.public.logoIcon : dimensions.dashboard.logoIcon
  const text = typography[variant].logo
  const foreground = isDashboard ? 'var(--dashboard-text)' : isPublic ? colors.textPrimary : colors.sidebarText
  const style: LogoStyle = {
    color: foreground,
    gap: spacing[variant].logoGap,
    '--logo-accent': isPublic ? colors.primary : isDashboard ? 'var(--dashboard-primary)' : foreground,
    '--logo-subtitle': isDashboard ? 'var(--dashboard-secondary)' : colors.sidebarTextMuted,
    '--logo-subtitle-line-height': `${typography.dashboard.body.lineHeight}px`,
    '--logo-subtitle-size': `${typography.dashboard.body.fontSize}px`,
    '--logo-subtitle-weight': `${typography.dashboard.body.fontWeight}`,
    '--logo-name-size': `${text.fontSize}px`,
    '--logo-name-weight': `${text.fontWeight}`,
    '--logo-name-line-height': `${text.lineHeight}px`,
    '--logo-name-tracking': `${text.letterSpacing}px`,
  }

  return (
    <div className="brand-logo" style={style}>
      <img src={isPublic ? publicLogo : dashboardLogo} alt="" width={icon.width} height={icon.height} />
      <div className="brand-logo-text">
        <span className="brand-logo-name">StockFlow <span>Mini</span></span>
        {subtitle && <span className="brand-logo-subtitle">{subtitle}</span>}
      </div>
    </div>
  )
}
