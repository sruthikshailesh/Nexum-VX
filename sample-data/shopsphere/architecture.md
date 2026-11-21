# ShopSphere architecture notes

All content in this file is synthetic and exists to exercise NEXUM's continuity analysis.

## ARCH-001: System Architecture

Status: published
Owner: Asha
Date: 2026-01-10

ShopSphere is a React storefront backed by a Node API. Product data and orders live in Postgres,
and Redis caches hot category pages. Elasticsearch is part of the architecture and powers product
search. Payments run through Stripe; ARCH-002 describes the checkout flow.

## ARCH-002: Payments Overview

Status: published
Owner: Meera
Date: 2026-02-02

Checkout uses Stripe Checkout. The Node API creates a Checkout Session and redirects the browser to
Stripe. A webhook endpoint receives Stripe events and confirms payment status before an order is
marked paid. The storefront reads order state from the API.
