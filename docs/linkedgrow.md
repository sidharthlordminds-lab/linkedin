# LinkedGrow in Sellbird

For the standalone Windows installation, run `docker compose up -d` from `D:\LinkedGrow` and open [LinkedGrow](http://127.0.0.1:3000). The standalone installation uses the existing LinkedGrow volumes. Run one set of LinkedGrow services at a time so the worker and database have exclusive access to those volumes.

The instructions below apply to the optional bundled installation.

Sellbird includes the LinkedGrow web application, worker, and migrations in this repository. Use **LinkedIn** in the shared bottom dock to open that workspace. **Outbound**, **People**, and the other dock items return to Sellbird. The dock remembers the last LinkedIn page in each browser tab, and both sections use the same theme preference. Sellbird accepts its private dashboard links and agent keys.

## Start LinkedGrow

Build and start the bundled components from the Sellbird checkout with Docker Compose.

```sh
docker compose -f docker-compose.linkedgrow.yml up -d --build
```

Set `LINKEDGROW_URL=http://127.0.0.1:3000` and `LINKEDGROW_NATIVE=1` in Sellbird's `.env`, then start Sellbird and open its dashboard at `http://127.0.0.1:5555`. Open **Outbound → LinkedIn** to sign in and finish the first-run setup. On native Linux, you can run both parts under one Compose project.

```sh
docker compose -f docker-compose.yml -f docker-compose.linkedgrow.yml up -d --build
```

The internal LinkedGrow service listens on loopback. Sellbird forwards its LinkedIn pages and APIs to that service. Use port 5555 for ordinary browser access. Set `LINKEDGROW_NATIVE=1` only for this checkout's bundled deployment. For a remote workspace, leave native mode off and use its HTTPS URL and API key for reports.

To use one sign-in, open Sellbird using its private dashboard link and sign in to the LinkedIn section as the workspace administrator in the same browser. In Sellbird, go to **Outbound → LinkedIn reports and lead import → Link sign-in** and confirm the account shown. Only that account can unlock Sellbird using the workspace sign-in. You can unlink it from the same page after opening Sellbird with its private dashboard link.

Set `LINKEDGROW_PORT` and update `LINKEDGROW_URL` to match if port 3000 is in use. LinkedGrow and Sellbird keep their existing data stores. LinkedGrow's database, encryption configuration, media, and browser profiles stay in their Docker volumes. Keep the database and configuration volumes together in backups.

## Connect LinkedIn without a proxy

On a self-hosted installation, open **LinkedIn → Settings → LinkedIn accounts**. In **Connect an account**, select **Use this computer's internet connection without a proxy**. If your account is still waiting for its first sign-in, choose **Sign in without a proxy** on the account row. An unpaid address request can be replaced by a direct connection when there is no proxy supplier configured. An account with an active address or paid order stays bound to that address. Complete any LinkedIn verification on the account page.

## Use reports and lead import

The workspace uses your LinkedGrow sign-in. To also use Sellbird's **Reports and lead import** view, create an API key in LinkedGrow under **Settings → API keys** and add it to Sellbird's `.env`.

```dotenv
LINKEDGROW_URL=http://127.0.0.1:3000
LINKEDGROW_API_KEY=lg_live_replace_with_your_key
```

In **Reports and lead import**, choose **Leads**, copy a lead ID, and confirm the person's name and other details in the form. Sellbird retrieves the profile from LinkedGrow and saves it to People with **LinkedIn** as the source. Saving the same LinkedIn profile again opens the existing person. Imported records have no email address, so they are ineligible for email outreach until a deliverable address is added.

The API key stays on the Sellbird server. Revoke it in LinkedGrow or clear `LINKEDGROW_API_KEY` in Sellbird to disconnect reports and import.

LinkedGrow and its container images are distributed by DigiHold under AGPL-3.0. [Source](https://github.com/DigiHold/LinkedGrow) · [MCP API](https://github.com/DigiHold/LinkedGrow/blob/main/src/content/docs/integrations/mcp-server.md).
