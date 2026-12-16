# KPI cards only

`resources/js/components/kpi-card.tsx` is the shared metric-card component used by Subscriber Dashboard, Super Admin Platform Overview and other metric summaries. Only this component adds `data-kpi-card`.

`resources/css/kpi-cards.css` targets authenticated `[data-kpi-card]` elements only. It provides the Subscriber Dashboard gradient, 18px corners, thin theme border, cyan top accent, 20px desktop / 16px mobile padding, soft shadow and 2px hover lift. Reduced-motion preferences disable transitions and lift. Typography continues to use the existing authenticated Manrope scale.

The earlier general-purpose SystemCard migration has been removed. Workspace Panel, Billing Panel, UI Card, settings/profile/security/appearance cards, admin filter and table containers, audit details and other non-metric elements use their original elements and screen styles. Their existing interactions are preserved; no global dashboard-surface override is active.

Metric content and calculations are unchanged. `KpiCard` accepts a label, rendered value and optional supporting description. Its shared grid preserves four desktop columns and the existing responsive two-column behavior. Financial values retain backend amounts and the existing MYR formatter.

Browser checks compare both dashboards' computed KPI presentation, hover accents, real values and responsive layout. Scope checks verify that non-KPI billing, profile, appearance, workspace and Super Admin configuration cards retain their earlier radius/background styles and receive no KPI marker.
