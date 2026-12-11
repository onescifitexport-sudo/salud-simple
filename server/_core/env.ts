export const ENV = {
  appId: process.env.MANUS_PROJECT_ID ?? process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.MANUS_JWT_SECRET ?? process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.MANUS_OAUTH_API_URL ?? process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  // Server-only: USDA FoodData Central key. Never prefix with EXPO_PUBLIC_.
  usdaApiKey: process.env.USDA_FDC_API_KEY ?? "",
  // Server-only: Google Places API key. Never prefix with EXPO_PUBLIC_.
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY ?? "",
  // Server-only Gemini credentials (Google AI Studio). Never EXPO_PUBLIC_*.
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
};
