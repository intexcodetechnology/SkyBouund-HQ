# Authenticated typography

The reference application source CSS is not part of this workspace, so the requested Manrope fallback is used. Manrope Variable is already installed and self-hosted through `@fontsource-variable/manrope`; no remote font service is required.

`resources/css/typography.css` is the shared typography contract. It uses the existing `html[data-theme-scope="authenticated"]` marker, which is initialized before first paint and updated on navigation. Both portals, Radix overlays, menus and notifications therefore inherit the same font. Public and pre-login Raleway styles and root defaults remain unchanged.

Authenticated tokens define page titles at 24/700, section headings at 20/700, card headings at 18/600, navigation at 14/500, body/table/input text at 14/400, buttons at 14/600, table headings at 12/700, labels at 13/500, descriptions at 13/400, and KPI values at 32/700. Mobile page titles use 20px to fit the existing compact header. Branding captions and sidebar watermarks retain their compact proportions.

Legacy numeric/monospace roles resolve to the same primary family while retaining tabular digits. Typography-only overrides normalize existing screen styles without altering colors, dimensions, padding, borders, shadows or animations. Future screens should inherit these tokens and semantic heading/control roles rather than introduce separate font families or type scales.

`tests/Browser/typography.spec.ts` verifies the loaded font and computed styles on all main Subscriber and Super Admin routes, Account Settings and workspace sections, plus dialogs, collapsed-sidebar tooltips, Light/Dark themes and mobile layouts. A separate test checks that public and login pages retain Raleway. Navigation-aborted requests are excluded from font-network failure checks; every authenticated page must still prove the Manrope font face is loaded.
