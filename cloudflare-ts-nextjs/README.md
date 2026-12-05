[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/cloudflare-ts-nextjs/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/cloudflare-ts-nextjs/README.md#gh-dark-mode-only)

# Deploy Next.js to Cloudflare Workers

This example builds a [Next.js](https://nextjs.org/) app with [vinext](https://vinext.dev/), Cloudflare's beta
reimplementation of the Next.js API on [Vite](https://vite.dev/), and deploys it to
[Cloudflare Workers](https://developers.cloudflare.com/workers/). Pulumi creates every Cloudflare
resource and uploads the build output itself, so there is no `wrangler deploy` or `cf deploy` step.

Cloudflare [recommends vinext](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/)
as the default way to run Next.js apps on Workers, so this example uses it. vinext is not the Next.js
compiler, so your app may use a feature that vinext does not support yet. For that case, the
[OpenNext adapter](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/)
is the other documented path. This example does not cover it.

The build tools that vinext uses for Cloudflare (the `cf` package and version 2 of `@cloudflare/vite-plugin`)
are release candidates. The program reads the layout of their build output (`.cloudflare/output/v1`),
so a new release can change it. The demo app pins the versions that this example was tested with.

It creates:

- A **Worker**, with observability turned on, that runs the app.
- A **Worker version** that holds the server code, the static assets, and the bindings.
- A **deployment** that sends all traffic to that version.
- A **Workers KV namespace** where vinext keeps cached pages and data.
- A **custom domain** for the Worker, if you set one. Without it, the Worker is served on its
  `workers.dev` subdomain.

The `demoapp` folder holds a small App Router app: a page that is cached for 60 seconds, and an API
route. vinext supplies the Next.js API (`next/link`, for example), so the app has no `next` package.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
1. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/) 22.23+, 24.22+, or
   26.12+ (the versions that the `cf` package supports).
1. A Cloudflare account. The example uses Workers, static assets, and Workers KV, which the Workers
   Free plan includes.
1. A [`workers.dev` subdomain](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)
   for the account. Find it on the **Workers & Pages** page of the dashboard. The `url` output needs
   it, unless you set a custom domain.
1. Create a [Cloudflare API token](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/)
   from the **Edit Cloudflare Workers** template, and export it:

   ```bash
   export CLOUDFLARE_API_TOKEN=<your-token>
   ```

1. Optional: to serve the app on your own hostname, a domain already added to the same Cloudflare
   account as a [zone](https://developers.cloudflare.com/dns/zone-setups/). The hostname must not
   have a CNAME record.

## Deploying the example

1.  Create a new stack:

    ```bash
    pulumi stack init dev
    ```

1.  Set your Cloudflare account ID:

    ```bash
    pulumi config set accountId <your-account-id>
    ```

1.  Install dependencies:

    ```bash
    npm install
    ```

1.  Deploy the stack:

    ```bash
    pulumi up
    ```

    The program installs the app's dependencies, builds the app, and uploads the result. Each
    `pulumi up` builds the app again and deploys it as a new Worker version. `pulumi preview` builds
    the app too, and after the first deployment it always shows the version and the deployment as
    replaced.

1.  Get the app's URL, and call its API route:

    ```bash
    pulumi stack output url
    curl "$(pulumi stack output url)/api/hello"
    ```

1.  Optional: serve the app on a custom domain. Cloudflare creates the DNS record and the
    certificate, and the program turns off the `workers.dev` subdomain.

    ```bash
    pulumi config set domain app.example.com
    pulumi up
    ```

1.  Deploy your own app. Change the app in `demoapp`, or set up an existing Next.js app for vinext
    and point the stack at it:

    ```bash
    cd ../my-next-app
    npx vinext check
    npx vinext init --platform=cloudflare --data-cache=kv \
      --cdn-cache=data-cache --image-optimization=none
    cd -
    pulumi config set appPath ../my-next-app
    pulumi up
    ```

    `vinext check` reports the features in your app that vinext does not support. The flags of
    `vinext init` give the app the two bindings that `index.ts` creates: `ASSETS` and
    `VINEXT_KV_CACHE`. If your app's `cloudflare.config.ts` declares more bindings, such as a D1
    database, the program stops with an error that names them. Create those resources in `index.ts`
    and add them to its `bindings` list.

## Cleaning up

To remove the resources and the stack:

```bash
pulumi destroy
pulumi stack rm dev
```

## Summary

You built a Next.js app with vinext and deployed it to Cloudflare Workers with Pulumi. The
program reads the Worker's settings and files from the build output, so the same code deploys the
demo app or your own.

## Next steps

- [vinext documentation](https://vinext.dev/docs)
- [Infrastructure as code for Workers](https://developers.cloudflare.com/workers/platform/infrastructure-as-code/)
- [Serverless Cloudflare Worker backed by a D1 database](https://www.pulumi.com/dev/examples/cloudflare-ts-serverless-d1/)
- [Pulumi Cloudflare provider](https://www.pulumi.com/registry/packages/cloudflare/)
