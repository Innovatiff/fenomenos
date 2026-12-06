/* GA4 waits for Google's CMP. Missing/unknown consent never enables analytics.
   Requires Consent Mode enabled in AdSense Privacy & messaging.
   API: https://developers.google.com/funding-choices/fc-api-docs */
(() => {
  const measurementId = "G-92SH61163V";
  if (
    !["http:", "https:"].includes(location.protocol) ||
    ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) ||
    window.__fdcConsentBridgeStarted
  ) return;
  window.__fdcConsentBridgeStarted = true;
  // The Google tag routes to this additional GA4 destination remotely.
  // Keep every connected measurement ID covered when destinations change.
  const measurementIds = [measurementId, "G-XNMZEKJHQ9"];
  const setAnalyticsEnabled = enabled => {
    for (const id of measurementIds) window[`ga-disable-${id}`] = !enabled;
  };
  setAnalyticsEnabled(false);
  // Exclusión de este dispositivo (el equipo del sitio): abrir cualquier página con ?sin-analitica=1 la guarda en
  // este navegador; ?sin-analitica=0 la quita. Con la marca puesta, GA4 no se carga nunca en este navegador.
  try {
    const flag = new URLSearchParams(location.search || "").get("sin-analitica");
    if (flag === "1") window.localStorage.setItem("fdc-sin-analitica", "1");
    if (flag === "0") window.localStorage.removeItem("fdc-sin-analitica");
    if (window.localStorage.getItem("fdc-sin-analitica") === "1") return;
  } catch { /* Sin almacenamiento (p. ej. navegación privada estricta): se sigue con el consentimiento normal. */ }
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  const denied = { ad_storage: "denied", analytics_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };
  window.gtag("consent", "default", denied);
  window.googlefc = window.googlefc || {};
  window.googlefc.callbackQueue = window.googlefc.callbackQueue || [];

  window.googlefc.callbackQueue.push({ CONSENT_MODE_DATA_READY: () => {
    // Resolve the live API; the bootstrap namespace can be replaced during initialization.
    const cmp = window.googlefc;
    // Only invoke CMP methods from its documented callback queue.
    let values;
    try { values = cmp.getGoogleConsentModeValues(); } catch {
      setAnalyticsEnabled(false);
      window.gtag("consent", "update", denied);
      return;
    }
    const statuses = cmp.ConsentModePurposeStatusEnum;
    if (!statuses || !values) {
      setAnalyticsEnabled(false);
      window.gtag("consent", "update", denied);
      return;
    }
    const permitted = value =>
      typeof value === "number" && (
        value === statuses.CONSENT_MODE_PURPOSE_STATUS_GRANTED ||
        value === statuses.CONSENT_MODE_PURPOSE_STATUS_NOT_APPLICABLE
      );
    const allowed = permitted(values.analyticsStoragePurposeConsentStatus);
    setAnalyticsEnabled(allowed);
    window.gtag("consent", "update", {
      analytics_storage: allowed ? "granted" : "denied",
      ad_storage: permitted(values.adStoragePurposeConsentStatus) ? "granted" : "denied",
      ad_user_data: permitted(values.adUserDataPurposeConsentStatus) ? "granted" : "denied",
      ad_personalization: permitted(values.adPersonalizationPurposeConsentStatus) ? "granted" : "denied",
    });
    if (!allowed || window.__fdcAnalyticsStarted) return;
    window.__fdcAnalyticsStarted = true;
    window.gtag("js", new Date());
    window.gtag("config", measurementId);
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
    document.head.appendChild(script);
  }});

  window.googlefc.callbackQueue.push({ CONSENT_API_READY: () => {
    const cmp = window.googlefc;
    if (typeof cmp.showRevocationMessage !== "function" || document.getElementById("fdc-privacy-settings")) return;
    const host = document.querySelector('.footer__institutional, nav[aria-label="Información del sitio"], .site-footer');
    if (!host) return;
    const button = document.createElement("button");
    button.type = "button";
    button.id = "fdc-privacy-settings";
    button.className = "footer__link";
    button.textContent = "Preferencias de privacidad";
    button.style.cssText = "background:transparent;border:0;color:inherit;font:inherit;cursor:pointer;padding:0;text-decoration:underline";
    button.addEventListener("click", () => {
      // Stop analytics while the visitor revisits their choices.
      setAnalyticsEnabled(false);
      window.gtag("consent", "update", denied);
      window.googlefc.callbackQueue.push({
        CONSENT_API_READY: () => window.googlefc.showRevocationMessage()
      });
    });
    host.appendChild(button);
  }});
})();
