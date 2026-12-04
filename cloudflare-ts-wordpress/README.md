[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/cloudflare-ts-wordpress/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/cloudflare-ts-wordpress/README.md#gh-dark-mode-only)

# WordPress on Cloudflare with a Tunnel, cache rules, and WAF rules

WordPress needs a MySQL database and a disk that keeps its files. Cloudflare does not host
MySQL, and [Cloudflare Containers](https://developers.cloudflare.com/containers/faq/) start
each time with a new disk. A WordPress site on Cloudflare is therefore a WordPress origin that
you run, with Cloudflare in front of it. This example creates both with one `pulumi up`: the
WordPress and MySQL containers on a Docker host, and the Cloudflare configuration that serves
the site on your hostname.

The origin has no open inbound port. A [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/)
connector runs next to WordPress and connects out to Cloudflare. The Docker host can be your
laptop, a home server, or a virtual machine without a public IP address.

It creates:

- A **Cloudflare Tunnel** and a proxied **DNS record** that route your hostname to the
  WordPress container. Cloudflare serves the hostname over HTTPS with its own certificate.
- **WordPress, MySQL, and `cloudflared` containers** on a private Docker network, with volumes
  for the database and the WordPress files. WP-CLI installs WordPress before the tunnel
  starts, so visitors do not get the setup page.
- A **redirect rule** that sends HTTP requests to HTTPS.
- A **[cache rule](https://developers.cloudflare.com/cache/how-to/cache-rules/)** that lets
  Cloudflare cache pages for anonymous visitors for up to two hours. Cloudflare does not
  cache the pages of `/wp-admin`, the login page, the REST API, or a URL with a query string
  (previews and searches). It also does not cache pages for logged-in users, commenters, and
  readers of password-protected posts.
- **[WAF custom rules](https://developers.cloudflare.com/waf/custom-rules/)** that block
  `xmlrpc.php` and put a managed challenge in front of `wp-login.php`. If you use Jetpack,
  remove the `xmlrpc.php` rule, because Jetpack connects through XML-RPC.

Each rule applies only to your hostname, and the program changes no zone-wide setting.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
1. [Install Node.js](https://www.pulumi.com/docs/intro/languages/javascript/)
1. [Install Docker](https://docs.docker.com/get-docker/) and have it running. By default, the
   containers run on this machine. With Pulumi Deployments (the Deploy button), set
   `docker:host` to a server that the runner can reach, because the Docker of the runner
   stops when the run ends.
1. Create a [Cloudflare API token](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/)
   with the permissions below, and export it:

   - Account: Cloudflare Tunnel (Edit)
   - Zone: DNS (Edit), Single Redirect (Edit), Cache Rules (Edit), and Zone WAF (Edit)

   ```bash
   export CLOUDFLARE_API_TOKEN=<your-token>
   ```

1. A domain already added to Cloudflare as a [zone](https://developers.cloudflare.com/dns/zone-setups/).
   The Free plan is sufficient. The zone must have no entry point ruleset for the phases
   `http_request_dynamic_redirect`, `http_request_cache_settings`, and
   `http_request_firewall_custom`. An empty ruleset, which stays after you delete the rules
   in the dashboard, is also a ruleset. List the rulesets of the zone:

   ```bash
   curl -s "https://api.cloudflare.com/client/v4/zones/<your-zone-id>/rulesets" \
     -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"
   ```

   If the list has a ruleset for one of these phases, import it after you create the stack.
   Use the name `https-redirect`, `cache`, or `security`, then add your rules to the program:

   ```bash
   pulumi import cloudflare:index/ruleset:Ruleset <name> 'zones/<your-zone-id>/<ruleset-id>'
   ```

## Deploying the example

1.  Create a new stack:

    ```bash
    pulumi stack init dev
    ```

1.  Set the required configuration. The account ID and the zone ID are on the overview page
    of your domain in the Cloudflare dashboard. The hostname must be the zone apex or a
    first-level subdomain, which the Universal SSL certificate of the zone covers, and must
    not have a DNS record:

    ```bash
    pulumi config set accountId <your-account-id>
    pulumi config set zoneId <your-zone-id>
    pulumi config set hostname blog.example.com
    pulumi config set adminUser <your-user-name>
    pulumi config set adminEmail you@example.com
    ```

    WordPress uses `adminUser`, `adminEmail`, and the optional `siteTitle` only for the first
    installation. After that, change them in the WordPress dashboard.

    To run the containers on a server and not on your machine, point the Docker provider at
    the server:

    ```bash
    pulumi config set docker:host ssh://user@your-server
    ```

1.  Install dependencies:

    ```bash
    npm install
    ```

1.  Deploy the stack. The first deployment pulls the container images and waits until
    WordPress is installed. If the installation fails, `pulumi up` stops with the WP-CLI
    output and does not start the tunnel. Correct the configuration and run it again:

    ```bash
    pulumi up
    ```

1.  Open the site, and log in to the dashboard as `adminUser` with the generated password:

    ```bash
    pulumi stack output url
    pulumi stack output adminUrl
    pulumi stack output adminPassword --show-secrets
    ```

1.  Check the cache rule. Run the command two times. The second response has
    `cf-cache-status: HIT`:

    ```bash
    curl -sI "$(pulumi stack output url)" | grep -i cf-cache-status
    ```

1.  Check the WAF rule. A request to `xmlrpc.php` returns `403`:

    ```bash
    curl -s -o /dev/null -w "%{http_code}\n" "$(pulumi stack output url)/xmlrpc.php"
    ```

## Cleaning up

To remove the resources and the stack:

```bash
pulumi destroy
pulumi stack rm
```

`pulumi destroy` deletes the Docker volumes, which hold the database and the uploaded files.
It keeps the four container images (about 2.6 GB) on the Docker host. If Cloudflare reports
that the tunnel has active connections, wait a minute and run `pulumi destroy` again.

## Summary

You deployed a WordPress site that visitors reach only through Cloudflare:

- **TLS.** Cloudflare terminates HTTPS for visitors. The SSL/TLS encryption mode of the zone
  (Flexible, Full, or Full (strict)) does not change the tunnel: `cloudflared` always
  encrypts its connection to Cloudflare. Inside the Docker network, `cloudflared` sends
  requests to WordPress over HTTP.
- **Cache.** Cloudflare obeys the `Cache-Control` header from WordPress. WordPress sends no
  such header on pages for anonymous visitors, so Cloudflare keeps these pages for up to two
  hours, and browsers keep them for one minute. After you publish or change content,
  anonymous visitors can get the old page during that time. To show the change immediately,
  [purge the cache](https://developers.cloudflare.com/cache/how-to/purge-cache/).

## Next steps

- Install the [Cloudflare plugin for WordPress](https://wordpress.org/plugins/cloudflare/) to
  purge the cache when you change content.
- Turn on [Automatic Platform Optimization](https://developers.cloudflare.com/automatic-platform-optimization/),
  which is a paid add-on on the Free plan and included in the paid plans.
- Add a rate limiting rule for `/wp-login.php`. The
  [Cloudflare CDN and WAF example](https://github.com/pulumi/examples/tree/master/cloudflare-ts-cdn-waf)
  shows the ruleset, and also shows how to put Cloudflare in front of an origin that has a
  public address.
- Put [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/)
  in front of `/wp-admin` and `/wp-login.php`, so that only your team can open the login page.
