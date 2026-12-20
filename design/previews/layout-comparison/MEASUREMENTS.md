# Live workspace comparison

Live comparison at 1920 × 900 CSS px, fresh Edge session, browser zoom 100%, visualViewport.scale 1, deviceScaleFactor 1. Both apps: root 16px, body 14px, Manrope Variable, CSS zoom 1, no shell scaling transforms. Measurements are getBoundingClientRect()/getComputedStyle() values, rounded only for display.

| Measurement | ScoreUp | SkyBound before | SkyBound after |
|---|---:|---:|---:|
| Sidebar width | 290px | 290px | 290px |
| Brand header height | 90px | 90px | 90px |
| Logo width | 209.2px | 209.2px | 209.2px |
| Logo vertical centre (from viewport top) | 44.59px | 34.6px | 44.6px |
| Collapse button | 28 × 28px | 28 × 28px | 28 × 28px |
| Navigation row | 245.2 × 48px | 245.2 × 48px | 245.2 × 48px |
| Navigation font / weight | 14px / 500 | 14px / 500 | 14px / 500 |
| Navigation icon / stroke | 20px / 1.7px | 20px / 1.7px | 20px / 1.7px |
| Active indicator top / bottom inset | 5.6px / 5.6px | 12px / 12px | 5.6px / 5.6px |
| Main header | 1630 × 112px | 1614.8 × 112px | 1630 × 112px |
| Header padding | 0px 39.36px | 0px 39.36px | 0px 39.36px |
| Page title font / weight | 24px / 700 | 24px / 700 | 24px / 700 |
| Header avatar | 36 × 36px | 36 × 36px | 36 × 36px |
| Sidebar footer height | 185.6px | 186px | 185.6px |
| My Profile row | 245.2 × 48px | 245.2 × 48px | 245.2 × 48px |
| Logout row | 245.2 × 48px | 245.2 × 48px | 245.2 × 48px |
| Theme switcher | 245.2 × 45.6px | 245.2 × 46px | 245.2 × 45.6px |
| Theme button height | 36px | 36px | 36px |
| Content padding | 40px 39.36px | 24px 39.36px | 40px 39.36px |
| Square-grid pitch (source token × measured root size) | 32px | 38px | 32px |

- The previously declared 290px sidebar, 14px navigation and 24px page title already matched at equal scale. The attached historical screenshots do not expose their browser zoom or DPR; their different apparent scales cannot establish a CSS-size defect.
- Confirmed defects: document-level scrolling removed 15.2px from the SkyBound header; content padding was 24px instead of 40px; the brand subtitle shifted the logo centre up 10px; indicator insets were 12px instead of 5.6px; grid pitch/contrast differed; and a legacy rule hid profile identity below 1200px.
- SkyBound now uses a viewport-height shell with a separately scrolling content pane, the same rem-based layout units and breakpoint contract as ScoreUp, and no brand subtitle. Existing theme colors, gradient, icons, role menus, authentication and data handling are retained.
- The official logos have different intrinsic aspect ratios. Both render at the same 209.2px available width and the same vertical centre. ScoreUp is 51.21px high; SkyBound remains 39.58px high to preserve its official aspect ratio.
- The reference declares a nominal 46px theme-control contract through content + padding + borders. This browser measures 45.6px because its computed borders are 0.8px. SkyBound now follows the same content sizing, so both actual measurements agree.
- The main content wrappers have different markup and data-dependent heights. Matching checks use content padding and scroll-pane/header alignment; dashboard card content, row counts and KPI styling are intentionally preserved.
- All 13 directly comparable component boxes above matched within 0.05 CSS px for width and height in the final desktop capture. All three SkyBound roles passed Light/Dark layout checks at 1920, 1440, 1366, 1024, 768, 390 and 320px.
- Collapsed SkyBound was measured separately at 70px, with a 32px mark, 28px toggle and 48px navigation rows; ScoreUp defines the same geometry through 4.375rem / 2rem / 1.75rem / 3rem at the measured 16px root. The reference screenshots in this report are expanded captures.
- No ScoreUp passwords, account permissions, business data or source files were modified. The user signed in manually; the application used its normal login/session records.

Source of truth: C:/Personal Project/ScoreUp-v2-Project/resources/css/scoreup-workspace.css, scoreup-workspace-typography.css and resources/js/layouts/scoreup-staff-layout.tsx.

Raw measurements and original screenshots are in this directory.


## Live responsive comparison

Both apps were also captured and measured in the same browser context at these CSS viewport widths. Desktop checks compare sidebar, brand, navigation, footer, controls, header, title and avatar boxes. Drawer-closed tablet/mobile checks compare visible header/title/avatar boxes and title alignment. SkyBound drawer and all-role checks are covered by workspace-dimensions.spec.ts.

| Width | Header height | Title X | Compared components |
|---:|---:|---:|---|
| 1440px | 84.24px | 319.51px | sidebar, brand, collapse, item, icon, footer, profile, logout, theme, themeButton, header, title, avatar |
| 1366px | 79.93px | 318.00px | sidebar, brand, collapse, item, icon, footer, profile, logout, theme, themeButton, header, title, avatar |
| 1024px | 72.00px | 310.99px | sidebar, brand, collapse, item, icon, footer, profile, logout, theme, themeButton, header, title, avatar |
| 768px | 60.00px | 64.54px | header, title, avatar |
| 390px | 60.00px | 62.40px | header, title, avatar |
| 320px | 60.00px | 62.40px | header, title, avatar |


An additional font-scaling regression passed: a temporary 20px root in the test browser renders a 362.5px sidebar, 17.5px navigation, 30px heading and 16.25px role text, following the same rem calculations as ScoreUp. No saved browser preference was changed.
