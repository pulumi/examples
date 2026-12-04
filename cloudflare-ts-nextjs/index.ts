// Copyright 2016-2026, Pulumi Corporation.  All rights reserved.

import * as cloudflare from "@pulumi/cloudflare";
import * as fs from "fs";
import * as path from "path";
import * as pulumi from "@pulumi/pulumi";
import { execSync } from "child_process";

const config = new pulumi.Config();
const accountId = config.require("accountId");
const workerName = config.get("workerName") || "nextjs-app";
const appPath = config.get("appPath") || "demoapp";
const domain = config.get("domain");

// Build the app with vinext. The build runs locally and needs no Cloudflare credentials.
execSync("npm install && npx vite build", { cwd: appPath, stdio: "inherit" });

// The build writes the Worker to the Cloudflare Build Output directory: its settings
// (worker.config.json), its server code (bundle/), and its static files (assets/).
const outputDir = path.join(appPath, ".cloudflare", "output", "v1", "workers", "default");
const build = JSON.parse(fs.readFileSync(path.join(outputDir, "worker.config.json"), "utf8"));
const bundleDir = path.join(outputDir, "bundle");
const assetsDir = path.join(outputDir, "assets");

// The content type that the Workers API takes for each module type in the build output.
const contentTypes: Record<string, string> = {
    esm: "application/javascript+module",
    cjs: "application/javascript",
    wasm: "application/wasm",
    text: "text/plain",
    json: "text/plain",
    data: "application/octet-stream",
};

// The server code is a set of modules that import each other by relative path. Each .js
// and .mjs file in the bundle is an ES module. The manifest gives the type of the other
// modules, such as WebAssembly. Source maps are not uploaded.
const moduleTypes: Record<string, string> = {};
for (const file of fs.readdirSync(bundleDir, { recursive: true, encoding: "utf8" })) {
    if (/\.m?js$/.test(file)) {
        moduleTypes[file.split(path.sep).join("/")] = "esm";
    }
}
for (const [name, module] of Object.entries<{ type: string }>(build.manifest.modules)) {
    moduleTypes[name] = module.type;
}
const modules = Object.entries(moduleTypes)
    .filter(([, type]) => type !== "sourcemap")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, type]) => {
        if (!contentTypes[type]) {
            throw new Error(`index.ts cannot upload the module ${name}: it has no content type for "${type}".`);
        }
        return {
            name: name,
            contentType: contentTypes[type],
            contentFile: path.join(bundleDir, name),
        };
    });

// A KV namespace where vinext keeps cached pages and data between requests.
const cache = new cloudflare.WorkersKvNamespace("cache", {
    accountId: accountId,
    title: `${workerName}-cache`,
});

// The resources behind the bindings that the app uses.
const bindings = [
    {
        name: "ASSETS",
        type: "assets",
    },
    {
        name: "VINEXT_KV_CACHE",
        type: "kv_namespace",
        namespaceId: cache.id,
    },
];

// Stop if the app expects a binding that this program does not create.
const missing = Object.keys(build.env).filter(name => !bindings.some(binding => binding.name === name));
if (missing.length > 0) {
    throw new Error("The app's cloudflare.config.ts declares bindings that index.ts does not create: " +
        `${missing.join(", ")}. Create their resources and add them to the bindings in index.ts.`);
}

// The Worker. It is served on its workers.dev subdomain unless a custom domain is set.
const worker = new cloudflare.Worker("worker", {
    accountId: accountId,
    name: workerName,
    subdomain: {
        enabled: !domain,
    },
    observability: {
        enabled: true,
    },
});

// A version of the Worker: the server modules, the static assets, and the bindings.
// The asset rules that vinext writes send each request outside /_next/static/ to the
// Worker first, so the other files in the assets directory (_headers, .vite/) are not served.
const version = new cloudflare.WorkerVersion("version", {
    accountId: accountId,
    workerId: worker.id,
    compatibilityDate: build.compatibilityDate,
    compatibilityFlags: build.compatibilityFlags,
    mainModule: build.manifest.mainModule,
    modules: [
        ...modules,
        {
            name: "_headers",
            contentType: "text/plain",
            contentFile: path.join(assetsDir, "_headers"),
        },
    ],
    assets: {
        directory: assetsDir,
        config: {
            htmlHandling: build.assets.htmlHandling,
            notFoundHandling: build.assets.notFoundHandling,
            runWorkerFirst: build.assets.runWorkerFirst,
        },
    },
    bindings: bindings,
});

// Deploy the version so it serves all of the application's traffic.
const deployment = new cloudflare.WorkersDeployment("deployment", {
    accountId: accountId,
    scriptName: worker.name,
    strategy: "percentage",
    versions: [{
        versionId: version.id,
        percentage: 100,
    }],
});

// Optionally serve the app on a custom domain. Cloudflare creates the DNS record
// and the certificate for the hostname.
const customDomain = domain ? new cloudflare.WorkersCustomDomain("domain", {
    accountId: accountId,
    hostname: domain,
    service: worker.name,
}, { dependsOn: [deployment] }) : undefined;

export const url = customDomain ? pulumi.interpolate`https://${customDomain.hostname}` : worker.subdomain.url;
