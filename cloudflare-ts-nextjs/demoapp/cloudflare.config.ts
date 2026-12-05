// Copyright 2016-2026, Pulumi Corporation.  All rights reserved.

import { bindings, defineConfig, defineWorker } from "cf/config";

// The build and local development read these Worker settings. The Pulumi program
// takes the compatibility settings and the asset rules from the build output, and
// sets the Worker name and the resources behind the bindings itself.
export default defineConfig({
  worker: defineWorker({
    name: "nextjs-app",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-01",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      VINEXT_KV_CACHE: bindings.kv(),
    },
  }),
});
