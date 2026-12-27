# Deploy Passentry

Use a single public HTTPS origin for the frontend, API and cookies. Set APP_URL to the exact origin with no trailing slash. Use an empty application database on first installation.

| Environment variable                 | Value                                                                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| NODE_ENV, PORT                       | production and the port assigned by the host (5080 locally)                                                                           |
| MONGODB_URI                          | Atlas application connection string including database name, or a replica-set URI                                                     |
| JWT_SECRET, QR_HMAC_SECRET           | Two independent random secrets of at least 32 characters. Preserve the QR key for the lifetime of issued tickets.                     |
| APP_URL, CORS_ORIGINS                | Public app origin and comma-separated permitted browser origins                                                                       |
| RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET | A matched pair from the same live or test account                                                                                     |
| RAZORPAY_WEBHOOK_SECRET              | Independent secret shared with the webhook configuration                                                                              |
| ALLOWED_EMAIL_DOMAIN                 | Optional legacy setting (default example.edu); any valid email address is accepted                                                    |
| UPLOAD_DIR                           | Writable, persistent poster directory (container default /data/uploads)                                                               |
| ADMIN_EMAIL, ADMIN_PASSWORD          | Optional pair for the first admin. Use any valid email address and 12 or more characters. Remove from hosting settings after provisioning. |
| TRUST_PROXY_HOPS                     | Optional known count of trusted reverse proxies. Set only when the application is reachable exclusively through that proxy chain.     |

1. Create an Atlas database user scoped to the application database. Allow your host’s outbound addresses and enable backups. Transactions require a replica set. [Atlas network access](https://www.mongodb.com/docs/atlas/security/ip-access-list/)
2. Enable automatic payment capture in Razorpay. In the same account mode as the API keys, register **https://YOUR-DOMAIN/api/payments/webhook**. Subscribe to **payment.captured**, **payment.failed** and **order.paid**. Set the webhook secret exactly as configured on the server. Check delivery history after a checkout. [Webhook setup](https://razorpay.com/docs/webhooks/setup-edit-payments/)
3. For Render, create a Docker web service from the repository root. Add the environment variables as service secrets, attach a persistent disk at /data/uploads, ensure the node user can write there, and set the health check path to /api/health. Configure custom-domain DNS and HTTPS before opening registration. [Render persistent disks](https://render.com/docs/disks)
4. Sign in as the first admin. Create staff with the CLI, assign them to events, and publish. Staff accounts see only their assigned scanner events. Check a low-value checkout, ticket download and test event cancellation before opening admissions.

## Docker

```sh
docker build -t passentry .
docker run --name passentry --env-file server/.env -e UPLOAD_DIR=/data/uploads -p 5080:5080 -v passentry-posters:/data/uploads passentry
docker exec -it passentry node scripts/create-user.js --role staff --email staff@your-college.edu --name "Gate Staff"
```

The container expects TLS termination at the reverse proxy. Run one web process for the built-in per-process rate limits. Retain MongoDB backups, uploaded posters and the QR signing key together.
