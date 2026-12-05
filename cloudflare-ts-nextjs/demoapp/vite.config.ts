// Copyright 2016-2026, Pulumi Corporation.  All rights reserved.

import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";
import { kvDataAdapter } from "@vinext/cloudflare/cache/kv-data-adapter";
import vinext from "vinext";

export default defineConfig({
  plugins: [
    vinext({
      // Keep cached pages and data in Workers KV (the VINEXT_KV_CACHE binding).
      cache: { data: kvDataAdapter() },
    }),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
