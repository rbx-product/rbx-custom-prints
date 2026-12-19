# RBX Custom Prints

A React and TypeScript storefront, Konva design studio, installable PWA shell, and Express API for a custom apparel store in Tamil Nadu.

## Run locally

Install Node.js 24 or newer, then run:

```sh
npm ci
npm run build
npm start
```

Open [localhost:8787](http://localhost:8787). The sample catalogue, design studio, exports and local bag work without external credentials. For hot reload, use `npm run dev:api` and `npm run dev` in separate terminals. The Vite development server proxies API requests to port 8787.

## Configure ordering

1. Copy `.env.example` to `.env`. Set `WHATSAPP_NUMBER` to the store’s international phone number to enable the ordering handoff. Customers download their design package and attach it manually to their WhatsApp message.
2. Create a Supabase project. Apply the [SQL migration](supabase/migrations/202612180001_rbx.sql) and the [sample catalogue seed](supabase/seed.sql) using the SQL Editor or CLI. Set the public URL and publishable key for Vite, and the server URL and secret key for Express.
3. Configure Supabase Auth email redirects for the store origin. Once the operator’s user exists, grant dashboard access from the SQL editor with `insert into public.user_roles(user_id,role) values ('<auth-user-uuid>','admin');`.
4. Set Razorpay **test** keys and a webhook secret. Enable capture and configure the `payment.captured` event at `/api/webhooks/razorpay`. Payment verification uses the stored order ID, expected amount and INR currency. [Razorpay integration guidance](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/).
5. Rebuild after changing Vite variables. Set the store contact and publish your policy URLs before accepting customer orders.

## Verification

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

On systems with Microsoft Edge, set `PLAYWRIGHT_CHANNEL=msedge` before running the browser tests. The tests serve the built site on port 8877, simulate a mobile viewport and touch device, and use fixtures for the payment gateway and order records. The API tests cover the real pricing endpoint and payment verification helpers. These tests require no Supabase, Razorpay or WhatsApp credentials.

## API

- `GET /api/catalogue` returns active garments, pricing rules and the optional WhatsApp number.
- `POST /api/quote` accepts `{items}` and returns server-calculated totals in paise.
- `POST /api/orders` accepts `{customer,items}` and returns an order ID and private tracking code.
- `PUT /api/orders/:id/assets/:line/:file` accepts an artwork payload as `application/octet-stream`.
- `POST /api/orders/:id/payment` creates or returns the Razorpay order. `POST /api/orders/:id/verify` verifies the checkout result.
- `GET /api/orders/:id` accepts an owner account or the private tracking code in `X-Order-Token`.
- `POST /api/bulk` records a bulk enquiry and optional private artwork.
- `/api/admin/*` requires a Supabase bearer token and the administrator role.

## Studio garment imagery

The six [garment mockups](public/images) named `mock-{oversized,polo,jersey}-{front,back}.webp` were generated with the built-in image tool and cropped into individual preview assets.

> Use case: product mockup. One single image as a contact sheet, exactly 3 rows of 2 garments, six isolated front-facing-on-camera cotton apparel flat lays on genuine transparent background. First row: oversized heavy grey crewneck drop shoulder tee, front on left and back on right. Second row: classic grey piqué polo with real folded collar and three-button placket, front on left and back on right (back has folded collar from behind and no buttons). Third row: grey technical polyester sports jersey crewneck with raglan sleeve seams, front on left and back on right. Cell sizes equal, centered garments same optical height in each cell, generous consistent safe padding, no garment tips touching or crossing center lines or row divisions. Each item completely visible. Neutral pale grey monochrome only, photographic studio merchandise lighting, mild texture, no bags, text, brand, hanger, humans, ground shadow, backgrounds or borders. Portrait framing with 2 columns and 3 rows.

## Deploy and verify

The [GitHub Pages preview](https://rbx-product.github.io/rbx-custom-prints/) runs the catalogue and design studio with sample data. The Pages build uses local drafts and artwork exports. Customer accounts, enquiries, payments and order tracking are available through the full-store deployment.

Build with the public environment values, then run `npm start` on a Node host with HTTPS and a persistent Supabase project. Express serves the production SPA and API together. Set `PUBLIC_SITE_URL` for the sitemap. If deploying the frontend independently, serve `dist` with SPA fallback, set `VITE_API_URL` to the API origin, and configure `FRONTEND_ORIGIN` on Express. Keep secret keys and webhook values on the backend.

Before enabling live payment, verify in Razorpay test mode that checkout, a captured webhook, and a repeated webhook produce one confirmed payment. Review private file access, administrator roles, delivery quotes, tax configuration, and the store policies. Saved drafts and bags are stored on the current device. The stock value is used to validate quotes, with inventory reservation and reconciliation still pending. Live refunds and outbound status emails still require implementation.
