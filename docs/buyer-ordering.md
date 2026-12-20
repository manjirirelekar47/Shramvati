# Shramvati Buyer Ordering API

The versioned endpoints are mounted under `/api/v1` (the existing `/api` routes remain available).

## Storefront and intake

- `GET /api/v1/storefronts/{slug}` returns the public catalog for an SHG.
- `GET /api/v1/storefronts/my-catalog` and `POST /api/v1/storefronts/catalog` manage the signed-in leader's catalog.
- `POST /api/v1/orders/incoming` accepts `order_source` (`direct_app`, `storefront_link`, `leader_manual`), item/category, quantity, deadline, optional photo and notes, buyer contact, optional budget and `shg_slug`.
- Authenticated orders preserve `buyer_actor_role`; self-SHG orders include `is_self_shg_order` and a conflict note that stays visible for group quorum.
- `GET /api/v1/orders/incoming` lists requests for the leader. `POST /api/v1/orders/incoming/{id}/action` accepts `accept_quote`, `counter_quote` or `decline` (decline requires a reason).

Catalog and ledger amounts are stored as exact two-decimal INR strings. Intake does not waive the existing fair-cost, quality, quorum or payout locks.

## Buyer payment

- `GET /api/v1/buyer/receivables` returns the SHG's ledger.
- `POST /api/v1/buyer/orders/{order_id}/payment-proof` accepts an amount, 12-digit UTR and optional screenshot URL. Proof stays pending until a leader calls `POST /api/v1/buyer/orders/{order_id}/confirm-proof`.
- `POST /api/v1/buyer/orders/{order_id}/razorpay-link` creates a partial-advance or full-settlement link. The exact link amount must equal the order total; partial links require a minimum first payment.
- `POST /api/v1/webhooks/razorpay` requires `X-Razorpay-Signature`, `x-razorpay-event-id` and `RAZORPAY_WEBHOOK_SECRET`. It handles `payment_link.partially_paid` and `payment_link.paid`. The event ID is persisted before credit is applied, so replayed event IDs cannot double-credit.
- A verified fully paid ledger marks the existing order `buyer_paid`, which is Gate 3 in the four-gate payout engine. Payout release still requires quality pass and quorum approval.

Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` to the matching Test or Live credentials. The created link uses the order ID as its payment-link `reference_id`; set `RAZORPAY_WEBHOOK_SECRET` to the corresponding webhook secret.
