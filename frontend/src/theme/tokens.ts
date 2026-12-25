export const colors = {
  primary: '#006400',
  accent: '#7FFF00',
  background: '#F3F5F4',
  surface: '#FFFFFF',
  textPrimary: '#13251A',
  textSecondary: '#374151',
  border: '#DCE5DF',
  lightGreen: '#E5FFCC',
  sidebarText: '#FFFFFF',
  sidebarTextMuted: '#E3F4E1',
  outOfStockChart: '#EF4444',
  stockAlertForeground: '#A62121',
  lowStockForeground: '#854108',
  lowStockBackground: '#FFF1DC',
  authText: '#18301F',
  authTextSecondary: '#68756B',
  authFieldBorder: '#DCE4DC',
  authRequiredMark: '#BD3434',
} as const

// Typography measurements are in CSS pixels, except font weights.
export const typography = {
  fontFamily: 'Inter',
  fontWeights: { regular: 400, semibold: 600, bold: 700, extraBold: 800 },
  public: {
    navigation: { fontSize: 16, fontWeight: 600, lineHeight: 24.8 },
    button: { fontSize: 16, fontWeight: 800, lineHeight: 24.8 },
    body: { fontSize: 16, fontWeight: 400, lineHeight: 24.8 },
    logo: { fontSize: 20.64, fontWeight: 800, lineHeight: 31.99, letterSpacing: -0.72 },
    heroHeading: { fontSize: 50.8, fontWeight: 400, lineHeight: 57.91, letterSpacing: -1.88 },
    featureHeading: { fontSize: 44, fontWeight: 400, lineHeight: 50.16, letterSpacing: -1.1 },
  },
  dashboard: {
    logo: { fontSize: 18, fontWeight: 700, lineHeight: 24.3, letterSpacing: -0.45 },
    body: { fontSize: 16, fontWeight: 400, lineHeight: 21.6 },
    activeMenu: { fontSize: 16, fontWeight: 800, lineHeight: 21.6 },
    headerTitle: { fontSize: 25, fontWeight: 400, lineHeight: 30, letterSpacing: -0.6 },
  },
  auth: {
    logo: { fontSize: 24, fontWeight: 800, lineHeight: 24, letterSpacing: -0.8 },
    body: { fontSize: 16, fontWeight: 400, lineHeight: 24 },
    fieldLabel: { fontSize: 16, fontWeight: 700, lineHeight: 18 },
    heading: { fontSize: 34, fontWeight: 800, lineHeight: 39.44, letterSpacing: -1.4 },
  },
} as const

export const spacing = {
  public: { sectionPadding: 64, logoGap: 10, heroButtonGap: 12 },
  dashboard: { sidebarPadding: 13, headerPaddingX: 18, menuIconGap: 12, cardPadding: 12, logoGap: 10 },
  auth: { fieldPaddingX: 15, labelGap: 7, logoGap: 12 },
} as const

export const dimensions = {
  // Frame heights describe the reference export, not CSS height constraints.
  public: {
    referenceViewport: { width: 1440, height: 2260 },
    containerWidth: 1270,
    logoIcon: { width: 30, height: 32 },
    headerHeight: 77,
    heroReferenceHeight: 579,
    featuresReferenceHeight: 454,
    workflowReferenceHeight: 513,
    scenariosReferenceHeight: 363,
    callToActionReferenceHeight: 213,
    footerReferenceHeight: 62,
    headerButtonHeight: 41,
    heroButtonHeight: 48,
  },
  dashboard: {
    referenceViewport: { width: 1366, height: 768 },
    sidebarWidth: 205,
    headerHeight: 56,
    logoIcon: { width: 35, height: 35 },
    avatarSize: 38,
    menuIconSize: 19,
    menuItemHeight: 39,
    cardBorderWidth: 1,
  },
  auth: { loginFieldHeight: 50, registerFieldHeight: 46 },
} as const

export const borderRadius = { dashboardMenuItem: 8, dashboardCard: 11, authField: 9 } as const

export const shadows = {
  dashboardCard: '0px 2px 5px 0px rgba(19, 49, 28, 0.04)',
} as const
