/**
 * Site mirror shim for utils/ui/featureFlags: the mirror always shows what
 * the staging site shows, so staging-only sections (climate plan KPIs) render
 * wherever Validate runs.
 */
export const dataGuideFeatureFlagEnabled = () => true;

export const nationPublicPath = () => "/nation";

export const stagingFeatureFlagEnabled = () => true;
