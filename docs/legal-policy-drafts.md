# Legal policy drafts

The English drafting sources are `resources/policies/terms-draft.md` and `resources/policies/privacy-draft.md`.

In the local environment, preview them at `/terms?preview=draft` and `/privacy?preview=draft`. These previews are marked as drafts and noindex, and are unavailable outside `APP_ENV=local`. Draft sections and the draft last-updated metadata should be maintained together.

Canonical published routes are `/terms` and `/privacy`. Old `/legal/terms` and `/legal/privacy` links redirect permanently, preserving query parameters. Document links use native new-tab anchors with `noopener noreferrer`, including footer, checkout and registration links. Document contents links stay in the current tab and use native URL hashes/history; reduced-motion preferences disable smooth scrolling.

Normal footer and registration links continue to serve the existing approved policies from Billing Configuration. Draft previews do not update that configuration, policy acceptance versions, or subscription readiness. Existing configured external policy redirects remain supported.

Before publication, confirm:

- Legal operator identity, business address, support and privacy contacts, version and effective date.
- Actual cancellation/refund terms, dispute handling and any service commitments.
- Hosting locations, processors, overseas transfers, tracking inventory and data-processing arrangements.
- Retention periods, deletion/export procedures, rights-request process and applicable safeguards.
- Reviewed English and Bahasa Malaysia privacy notices for the Malaysian deployment.

After review, use Super Admin → System Configuration → Policies & subscription terms to enter the finalized policy text, set its version and use the existing approval workflow. Do not mark these drafts approved solely to enable live checkout.

The existing billing configuration stores document titles, a shared acceptance version, per-document effective/updated dates, text and approval status. Use `## 1. Section heading` for numbered sections and `- Item` lines separated from paragraphs by blank lines for lists. Content is rendered as escaped text, not executable HTML. Dates are optional for legacy content and display “Not specified” until provided. Changes to published titles, dates, content or external URLs require a new policy version. Registration continues to require explicit unchecked-by-default acceptance and records the accepted version and timestamp server-side.

Drafting reference: [Malaysia Personal Data Protection Commissioner — A Quick Guide to Privacy Notice](https://www.pdp.gov.my/wp-content/uploads/2025/01/A-Quick-Guide-to-PRIVACY-NOTICE.pdf). This is not a certification of legal compliance.
