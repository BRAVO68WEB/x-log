// Export OIDC module
export {
  OIDCClient,
  createPkcePair,
  getOIDCClient,
  mergeVerifiedOidcProfile,
  openidDiscoveryUrl,
  type OIDCConfig,
  type OIDCDiscoveryDocument,
  type OIDCTokenResponse,
  type OIDCUserInfo,
} from "./modules/oidc";
export {
  MCP_JWT_ALGS,
  __setMcpOauthJwksForTests,
  issueTestMcpAccessToken,
  mcpOauthConfigFromEnv,
  protectedResourceMetadata,
  resourceMetadataUrlFromResource,
  looksLikeJwt,
  verifyMcpAccessToken,
  wwwAuthenticate,
  type McpAccessTokenClaims,
} from "./modules/mcp-oauth";

// Export JWKS module
export { JWKS } from "./modules/jwks";
