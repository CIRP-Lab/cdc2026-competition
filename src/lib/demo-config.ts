// The build stamps the resolved mode. A server restart cannot change built routes.
export const demoPortalEnabled = process.env.CDC_RESOLVED_MODE === "demo";
