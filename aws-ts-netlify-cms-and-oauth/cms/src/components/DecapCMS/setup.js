/**
 * [Deprecated] in this repository, but here for explanation. This example does not build from
 * the full bundle, so there is not automatic init.
 *
 * Tells Decap CMS that you will be initializing the CMS manually rather than automatically
 * Use: import './setup.js'
 */
if (typeof window !== "undefined") {
  window.CMS_MANUAL_INIT = false;
}
