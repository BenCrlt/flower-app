/**
 * Réponse de `POST https://api.helloasso.com/oauth2/token`
 * (`grant_type=client_credentials` ou `refresh_token`).
 *
 * Forme vérifiée dans la documentation HelloAsso
 * (https://dev.helloasso.com/docs/getting-started) : jeton d'accès JWT valable
 * ~30 min (`expires_in: 1799`), jeton de rafraîchissement valable 30 jours,
 * `token_type: "bearer"`. Les jetons ci-dessous sont factices.
 */
export const tokenResponse = {
  access_token: "fake-access-token.eyJzdWIiOiJ0ZXN0In0.signature",
  token_type: "bearer",
  expires_in: 1799,
  refresh_token: "fake-refresh-token",
};
