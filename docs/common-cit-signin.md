# Common CIT sign-in

When the bundled LinkedIn services are enabled, open http://localhost:5555/ and sign in with your existing CIT account.

The CIT administrator session opens both the main dashboard and the LinkedIn workspace. Member accounts retain their existing LinkedIn workspace permissions and do not gain access to the administrator's shared CRM.

Browser navigation uses localhost consistently so both interfaces receive the same session cookie. Old 127.0.0.1 browser links redirect to localhost. API clients can continue using their existing loopback addresses and bearer tokens.

Signing out from either interface clears the same session. The main dashboard verifies the session on its API requests and sends expired sessions back to CIT sign-in. In bundled mode the local browser access setting does not bypass sign-in.

This is the CIT application login. The connected LinkedIn account keeps its existing browser session and may still require LinkedIn verification or reconnection when that session expires.
