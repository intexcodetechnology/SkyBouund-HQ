# Shared subscription packages

After pulling the branch containing these changes, configure the existing local
database connections in `.env`, then run:

```sh
php artisan migrate --seed
```

`DatabaseSeeder` runs `SubscriptionPlanSeeder` automatically. To refresh just the
packages later (safe to repeat):

```sh
php artisan db:seed --class=SubscriptionPlanSeeder
```

The local/testing catalog contains these monthly MYR test offers:

| Package | Price | Total users | Admin | Agents | Branches |
| --- | ---: | ---: | ---: | ---: | ---: |
| SkyBound HQ — 5 Users | RM600 | 5 | 1 | 4 | 2 |
| SkyBound HQ — 10 Users | RM1,200 | 10 | 1 | 9 | 2 |
| SkyBound HQ — 15 Users | RM1,800 | 15 | 1 | 14 | 2 |

All eight existing feature flags are enabled. `monthly_amount` stores MYR cents;
`yearly_amount` is null. The Admin is included in the total user limit (total
users minus Agents = one Admin), using the existing three-key limits schema.
The existing dummy gateway controls payment mode; no payment-mode column or new
table is needed. Plan terms explicitly identify the packages as test offers.

New installations use fixed package UUIDs. Existing matching packages keep their
IDs so subscription foreign keys remain intact. A package renamed on the Plans
page is reused when it is the only catalogue plan with that user count. Other
plans, including ones the Super Admin created, are never changed. Plans are
listed cheapest first, so there is no display order to set. Repeating the seeder
does not create duplicates or increment versions when the package values have
not changed. Orders, entitlement/price snapshots,
payments, invoices, billing configuration and users are never seeded or rewritten.

Public cards load from `subscription_plans`. Local test cards are visible before
issuer/policy setup; checkout remains disabled until the existing billing and
legal readiness checks pass. The seeder does not approve policies, invent issuer
details, or enable production payments. Existing configured local checkouts keep
working. View the same records under Super Admin → Subscriptions & Plans → Plans.

These are test packages: the seeder skips environments other than `local` and
`testing`. Real production offers require the existing approval/configuration
workflow. `DUMMY_GATEWAY_ENABLED=true` is the existing local default and is never
sufficient to enable the dummy gateway in production.

No new model or migration is required. Commit the seeder, its DatabaseSeeder
registration, the public test-catalog visibility change, this document and its
regression tests alongside the existing billing migrations/models. Local `.env`
and `.local/` runtime files must stay untracked.

Regression tests use the dedicated MySQL testing database:

```sh
php artisan test --configuration=phpunit.mysql.xml tests/Feature/Billing/SubscriptionPlanSeederTest.php
```
