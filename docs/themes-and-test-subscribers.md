# Reference themes and subscriber fixtures

Public and pre-login layouts always use Dark, including for authenticated visitors. Landing, login, pricing, registration, recovery, legal and email verification pages do not render appearance controls. Checkout and billing require authentication in this application; once authenticated they use the account's preference. No guest checkout or payment-status route was added.

Authenticated layouts support Light (the existing Soft Light palette) and Dark using the shared palette in resources/css/themes.css. The user's appearance column is the authoritative preference and defaults to dark. The authenticated PATCH /settings/appearance endpoint validates the selected mode and account identity. The legacy browser-wide appearance cookie/localStorage value is ignored. A cache uses skybound.appearance.user.<id>, but never overrides the database on a full load. Different accounts cannot inherit each other's preference. Settings are restored across browsers and sessions.

The Blade bootstrap receives the server-selected public/authenticated context before styles load. The outer AppearanceLayout reapplies this context with a layout effect before Inertia navigation can paint. The sidebar footer and Account Settings Appearance page share one per-user theme picker state. Both apply and save Light/Dark immediately; the Appearance page previews the active palette. Device appearance changes are ignored. Public visits and logout return to Dark without altering the saved account preference. Preference writes are serialized, failures revert with a message, and pending writes finish before logout. A stale write from a different signed-in account is rejected with HTTP 409. Public pages cannot change preferences through UI controls.

Apply migrations 2026_12_10_000005_add_user_appearance.php and 2026_12_10_000006_normalize_system_appearance.php before deployment. The latter converts legacy System preferences to Dark and preserves explicit Light/Dark choices. The old GET /settings/appearance URL redirects to Profile; the authenticated PATCH endpoint remains for saving sidebar selections. Existing accounts begin with Dark because the old browser-wide value cannot safely be attributed to an account. Users can choose their preference once in the authenticated interface.

Shared CRM panels, billing panels and shadcn cards opt into animated-card by default. Standalone agent, product, customer and profile cards, plus public Features, Plans and landing promotional cards, use the same shared treatment. The skybound-animated-card and legacy interactive-card aliases use resources/css/cards.css. Effects use a 250ms transition, theme-aware border/background/glow and two 18px decorative L corners. Informational cards stay stationary with a normal cursor. Direct card links, buttons or explicitly marked data-card-clickable="true" cards use a pointer cursor and optional 2px lift; a button inside a card does not make the entire card clickable. Keyboard focus highlights interactive cards and their containers; reduced motion removes movement. Forms, controls, tables, dialogs and parent containers containing nested cards are excluded. Public legal prose opts out. Pass animated={false} or data-card-animation="none" for an explicit opt-out; card content, dimensions and actions are unchanged.

## Shared authenticated sidebar

Both portals render resources/js/components/app-sidebar.tsx with role-specific menu configuration from resources/js/lib/app-navigation.ts. The existing workspace permission checks still filter subscriber navigation. Shared geometry and interactions live in resources/css/sidebar.css: 290px expanded, 80px collapsed, 48px navigation rows and 20px icons, with 250ms transitions and reduced-motion support.

The logo remains above an independently scrolling navigation area; the profile avatar, name and role link to Account Settings from the top-right of the main top bar on normal application pages. Account Settings pages omit that control. A separate footer group contains My Profile, followed by the Light/Dark control and Logout. Only the middle area scrolls, without a visible scrollbar. Collapsed labels are hidden and a single controlled tooltip appears after hover or keyboard focus; navigation and collapse clear it. The mobile drawer suppresses tooltips, traps keyboard focus and makes closed navigation inaccessible until opened. Sidebar width preferences use skybound.sidebar.collapsed.user.<id>, resolved before paint. The old browser-wide choice migrates once to its first authenticated account and is not inherited by later accounts. Profile, Security and Appearance GET routes reuse UseTenantWorkspace in navigation mode, resolving only the authenticated membership, active subscription features and team permissions; pending accounts keep access to personal settings without gaining CRM access. Platform accounts retain their separate menu.

Verify with npx playwright test tests/Browser/unified-sidebar.spec.ts tests/Browser/sidebar.spec.ts tests/Browser/appearance-simplified.spec.ts tests/Browser/appearance-settings.spec.ts. The unified-sidebar checks exercise both portal menus, dimensions, icon alignment, tooltip lifecycle, short viewport scrolling and mobile keyboard navigation. Sidebar-only previews are saved under design/previews/sidebar-unified-*.

## Development/staging subscriber accounts

Run `php artisan skybound:subscriber-tests` using an authorized provisioning connection after migrations. The command creates exactly two isolated accounts and organizations, without altering Super Admin accounts, published prices or policies:

- `subscriber.active@skybound.test`: verified organization administrator, ready workspace, 30-day `internal_test` subscription entitlement.
- `subscriber.pending@skybound.test`: verified organization administrator, pending setup workspace, no subscription.

The internal plan is inactive, has no monthly/yearly prices and is never a public offer. No payment transaction or invoice is created. Entitlements are ignored in production, even if test records are copied there. The command also refuses production provisioning. Re-running it preserves passwords, existing subscription dates and account states; it does not renew expired entitlements silently.

Initial passwords are generated randomly and never printed. Private, expiring password setup links are saved in ignored `.local/subscriber-password-links.json`. Open the appropriate link and choose a password through the existing Laravel reset flow. Keep this file private; on Windows restrict it to your account using file permissions. Links expire according to the configured password broker (normally 60 minutes). Run `php artisan skybound:subscriber-tests --reset-links` to replace expired links. Use `--no-setup-links` for automated isolated fixtures.

The two accounts have separate organisation and branch memberships. Existing tenant policies, feature and capacity checks still apply. The active account can inspect its entitlement in `/billing`; the unsubscribed account is sent there before entering any paid module. Plan selection, checkout and manual payment continue through existing configured offers. No production prices, payment instructions or legal approvals are fabricated to make checkout appear available.

## Login destinations

Backend checks select `/super-admin` for verified Super Admins, `/dashboard` for verified subscribers with active memberships, a valid entitlement and a ready workspace, `/billing` for unsubscribed users, `/email/verify` for unverified users, and `/access-restricted` for suspended users. `/platform` remains available for existing Super Admin navigation. Subscriber accounts cannot use either owner dashboard route. Two-step verification remains disabled; password confirmation for sensitive actions is retained.

The local migration is additive: `2026_12_10_000004_add_internal_test_entitlements.php`. Existing subscription rows default to `paid` and still require a verified payment. Internal tests must never replace that requirement for normal subscriptions.

## Browser verification

Use the existing isolated .env.e2e database configuration, then run php scripts/prepare-theme-browser-tests.php to prepare private browser-only credentials. This helper refuses databases without the _browser_testing suffix and uses --no-setup-links, so it cannot replace the local accounts' password setup file. Start the browser server in staging mode with --env=e2e --no-reload to preserve the isolated database variables; run npx playwright test tests/Browser/theme-reference.spec.ts. The fixtures are separate from the local development accounts.

## Public navigation and dedicated pages

PublicNavbar links to Home (`/`), Features (`/features`) and Plans (`/plans`), with User Login and Get Started actions on the right. Active styling follows the page path, including when viewing the comparison or FAQ section. The Features page shares the existing dark design, full-width containers and responsive navbar. Both login portals remain navbar-free.

Plans reuses the existing configured offer, billing-cycle and registration selection logic. Comparison and FAQs live at `/plans#compare` and `/plans#faq`, with section links below the page introduction. Prices and limits come from configured plans; unavailable offers remain excluded. `/pricing` permanently redirects to `/plans` and browser anchors remain intact. Legacy POST `/pricing/select` remains compatible; new selections use POST `/plans/select` and the same session-backed selected offer.

Public pages ignore authenticated theme preferences. Browser coverage in `public-navbar.spec.ts`, `public-pages.spec.ts`, `pricing-design.spec.ts` and `login-design.spec.ts` checks navigation, 320–2560px layouts, legacy anchors, fixed Dark appearance, configured prices and plan selection. `SubscriptionJourneyTest` covers route compatibility and session persistence through registration.

## Dedicated login layout

Subscriber and Super Admin login pages use PortalLoginLayout with no PublicNavbar, sidebar, theme picker, footer navigation or cross-portal links. Both retain fixed Dark appearance, the approved transparent SB lockup, portal-specific introductions and the existing Fortify form. The layout fills 100dvh and the viewport width, uses 55/45 desktop columns and stacks below 900px; forms retain a readable 520px maximum width. Other public pages keep PublicNavbar, and authenticated dashboard layouts are unchanged by the login redesign. Tests cover 320–1920px widths, validation, password visibility, Remember Me cookies, portal role rejection and existing dashboard redirects.

## Full-width page containers

resources/css/layout.css owns --page-gutter: clamp(16px, 2vw, 32px) and reusable public-container/page-container rules. Landing, Pricing and the public navbar share the same full-width edge alignment. The hero uses 52/48 desktop tracks and stacks on smaller screens. Billing, registration, legal and payment wrappers have no centered page-width cap; dashboard content fills all space after the 290px/80px sidebar. Profile keeps the main sidebar/settings panel/content structure while its information cards fill the remaining width. Login pages remain navbar-free and use the shared gutter. Individual login, billing and settings forms, long text and modal widths keep readability limits. Colors, typography, logos, animations, authentication and business logic are unchanged by this layout update.

Run npx playwright test tests/Browser/full-width.spec.ts for measured wrapper, gutter, navbar-edge, hero-preview, form and sidebar checks from 320px to 3440px, including both authenticated themes. Full-width previews use design/previews/full-width-*.png.

## Billing inside Account Settings

Subscriber billing, checkout and payment status reuse AppLayout and SettingsLayout, matching Profile's main sidebar, Settings panel and content spacing. Billing stays selected for nested order and checkout routes. Eligible subscribers receive their existing workspace navigation permissions through the navigation-only middleware; pending accounts can still manage billing without gaining paid CRM access. Payment status uses activationWorkspace separately from the shared navigation workspace, including polling after activation.

Platform management routes use AppLayout directly, with one main sidebar and full remaining content width. This includes Plans, Subscriptions, Payments and Invoices; these pages do not inherit SettingsLayout. Super Admin personal settings reuse SettingsLayout with Profile, Security and Appearance menu items. Subscriber settings use Profile, Billing, Security and Appearance. Personal Billing is subscriber-only; platform billing management remains in the main Super Admin sidebar. Public layouts, permissions, billing calculations, payment verification and subscription rules are unchanged.

Run tests/Browser/settings-navigation.spec.ts for role-specific menus and both themes, tests/Browser/platform-layout.spec.ts for all ten platform modules plus Profile/Security, and tests/Browser/billing-layout.spec.ts for responsive subscriber billing. Subscription workflows remain covered by tests/Browser/subscription.spec.ts; backend access isolation is covered by WorkspaceNavigationTest and PortalSeparationTest. Subscriber billing previews use design/previews/billing-settings-subscriber-*.png and platform previews use design/previews/super-admin-single-sidebar-*.png.

## Shared public footer

AppearanceLayout renders one PublicFooter after the page shell on Home, Features, Plans and published legal pages. Dedicated logins and authenticated layouts omit it. The footer uses approved logo assets, the public 52px/3.1% square grid, a subtle teal/navy gradient, four/two/one responsive columns and a centered dynamic-year copyright. Account links are Subscriber and Super Admin only; no unconfigured support links are advertised. Legal links appear once in the Legal & Support column. `/plans#compare-plans` targets an alias inside the comparison section, preserving the original `/plans#compare` anchor. Footer columns share the existing reveal-once observer and keyboard/reduced-motion behavior. Verify with tests/Browser/public-footer.spec.ts.

## Public entrance animations

AppearanceLayout enables usePublicScrollReveal only on Home, Features and Plans. A shared Intersection Observer reveals opted-in headings, illustrations, cards, comparison and FAQ content once at 18% visibility. The shared CSS supplies fade-up (24px), fade and 96% scale variants with 600ms ease-out timing and 100ms group staggering. Mobile uses 500ms without stagger delays. Individual CSS translate/scale properties compose with the existing card hover transform without changing grid structure or dimensions. Keyboard focus reveals the containing target immediately. Reduced motion, missing observer support and unenhanced markup remain visible; navigation disconnects observers and removes markers. Logins and authenticated dashboards receive no entrance animation. Run tests/Browser/scroll-reveal.spec.ts for scrolling, focus, scope, fallbacks, mobile overflow and plan selection checks.

## Shared reference typography

Raleway is the closest visual match selected for the supplied Tralytix screenshot, rather than an asserted identification of its original font. resources/css/typography.css owns the local variable font declaration, fallback stack and typography tokens. Tailwind's font-sans uses the same --font-primary stack, including shadcn components and overlays. Native form controls inherit the surrounding UI font. Navigation uses a shared 14px medium-weight label while existing page and card size hierarchies are retained. Lining numerals keep dashboard metrics and billing figures consistent.

The unmodified 100–900 weight font and OFL license are in public/fonts/raleway. The shared Blade document preloads the local font with font-display: swap for readable fallback text during loading; no external font service is required. Logo image artwork, invoice PDF and email document typography are unchanged. Run tests/Browser/typography.spec.ts to verify actual font loading and computed families across both portals, plus Light/Dark previews and mobile overflow. Previews use design/previews/typography-*.png.
