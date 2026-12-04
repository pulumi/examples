// Copyright 2016-2026, Pulumi Corporation.  All rights reserved.

import * as cloudflare from "@pulumi/cloudflare";
import * as docker from "@pulumi/docker";
import * as pulumi from "@pulumi/pulumi";
import * as random from "@pulumi/random";

const config = new pulumi.Config();
const accountId = config.require("accountId");
const zoneId = config.require("zoneId");
const hostname = config.require("hostname");
// WordPress uses the administrator settings and the title only for the first installation.
const adminUser = config.require("adminUser");
const adminEmail = config.require("adminEmail");
const siteTitle = config.get("siteTitle") || "My WordPress site";

const siteUrl = `https://${hostname}`;

// A tunnel that is configured from Cloudflare. The cloudflared container below connects
// out to it, so the Docker host needs no open inbound port and no public IP address.
const tunnel = new cloudflare.ZeroTrustTunnelCloudflared("tunnel", {
  accountId: accountId,
  name: `wordpress-${hostname}`,
  configSrc: "cloudflare",
});

// Send requests for the hostname to the WordPress container, and reject all others.
const tunnelConfig = new cloudflare.ZeroTrustTunnelCloudflaredConfig("tunnel-config", {
  accountId: accountId,
  tunnelId: tunnel.id,
  config: {
    ingresses: [
      { hostname: hostname, service: "http://wordpress:80" },
      { service: "http_status:404" },
    ],
  },
});

const tunnelToken = pulumi.secret(cloudflare.getZeroTrustTunnelCloudflaredTokenOutput({
  accountId: accountId,
  tunnelId: tunnel.id,
}).token);

// A proxied DNS record that points the hostname at the tunnel. Cloudflare serves the
// hostname with its own certificate.
const record = new cloudflare.DnsRecord("record", {
  zoneId: zoneId,
  name: hostname,
  type: "CNAME",
  content: pulumi.interpolate`${tunnel.id}.cfargotunnel.com`,
  ttl: 1,
  proxied: true,
});

// No container publishes a port. The containers reach each other on this network.
const network = new docker.Network("network");
const dbData = new docker.Volume("db-data");
const wordpressData = new docker.Volume("wordpress-data");

const dbPassword = new random.RandomPassword("db-password", { length: 32, special: false }).result;
const wpAdminPassword = new random.RandomPassword("admin-password", {
  length: 24,
  special: false,
}).result;

// keepLocally: a destroy does not delete images that other containers can use.
function pull(name: string, image: string) {
  return new docker.RemoteImage(name, { name: image, keepLocally: true }).imageId;
}

const db = new docker.Container("db", {
  image: pull("mysql-image", "mysql:8.4"),
  restart: "unless-stopped",
  envs: [
    "MYSQL_DATABASE=wordpress",
    "MYSQL_USER=wordpress",
    pulumi.interpolate`MYSQL_PASSWORD=${dbPassword}`,
    "MYSQL_RANDOM_ROOT_PASSWORD=1",
  ],
  volumes: [{ volumeName: dbData.name, containerPath: "/var/lib/mysql" }],
  networksAdvanced: [{ name: network.name, aliases: ["db"] }],
  // Give MySQL time to stop before the container is removed.
  destroyGraceSeconds: 30,
}, {
  // Two MySQL containers cannot use the data volume at the same time.
  deleteBeforeReplace: true,
});

// WP_HOME and WP_SITEURL keep the site address the same as the hostname. The image handles
// a request as HTTPS when it has the X-Forwarded-Proto: https header, which Cloudflare sets.
const wordpressEnvs = [
  "WORDPRESS_DB_HOST=db",
  "WORDPRESS_DB_NAME=wordpress",
  "WORDPRESS_DB_USER=wordpress",
  pulumi.interpolate`WORDPRESS_DB_PASSWORD=${dbPassword}`,
  `WORDPRESS_CONFIG_EXTRA=define('WP_HOME', '${siteUrl}'); define('WP_SITEURL', '${siteUrl}');`,
];
const wordpressVolumes = [{ volumeName: wordpressData.name, containerPath: "/var/www/html" }];

const wordpress = new docker.Container("wordpress", {
  image: pull("wordpress-image", "wordpress:7.1-apache"),
  restart: "unless-stopped",
  envs: wordpressEnvs,
  volumes: wordpressVolumes,
  networksAdvanced: [{ name: network.name, aliases: ["wordpress"] }],
});

// Install WordPress with WP-CLI before the tunnel starts, so that visitors do not get the
// setup page. The script waits until the WordPress files are in the volume and MySQL
// accepts connections, and changes nothing when WordPress is installed. Post name
// permalinks give each post a path without a query string, which the cache rule needs.
const installScript = `
for attempt in $(seq 1 60); do
  [ -f wp-config.php ] && php -r 'new mysqli(getenv("WORDPRESS_DB_HOST"),
    getenv("WORDPRESS_DB_USER"), getenv("WORDPRESS_DB_PASSWORD"),
    getenv("WORDPRESS_DB_NAME"));' > /dev/null 2>&1 && break
  sleep 5
done
wp core is-installed && exit 0
wp core install --url="$SITE_URL" --title="$SITE_TITLE" --admin_user="$ADMIN_USER" \\
  --admin_password="$ADMIN_PASSWORD" --admin_email="$ADMIN_EMAIL" --skip-email \\
  && wp rewrite structure "/%postname%/"
`;

const install = new docker.Container("install", {
  image: pull("wp-cli-image", "wordpress:cli-3"),
  // The WordPress image writes its files as UID 33. The WP-CLI image runs as UID 82.
  user: "33:33",
  envs: [
    ...wordpressEnvs,
    `SITE_URL=${siteUrl}`,
    `SITE_TITLE=${siteTitle}`,
    `ADMIN_USER=${adminUser}`,
    `ADMIN_EMAIL=${adminEmail}`,
    pulumi.interpolate`ADMIN_PASSWORD=${wpAdminPassword}`,
  ],
  command: ["sh", "-c", installScript],
  volumes: wordpressVolumes,
  networksAdvanced: [{ name: network.name }],
  // Wait for the script to end, keep its output, and let the container stay stopped.
  attach: true,
  logs: true,
  mustRun: false,
}, { dependsOn: [wordpress] });

// The provider does not examine the exit code of the script, so the program does.
const installed = pulumi.all([install.exitCode, install.containerLogs]).apply(([code, logs]) => {
  if (code !== 0) {
    throw new Error(`WordPress installation failed (exit code ${code}):\n${logs}`);
  }
  return "true";
});

const cloudflared = new docker.Container("cloudflared", {
  image: pull("cloudflared-image", "cloudflare/cloudflared:2026.11.2"),
  restart: "unless-stopped",
  command: ["tunnel", "--no-autoupdate", "run"],
  envs: [pulumi.interpolate`TUNNEL_TOKEN=${tunnelToken}`],
  networksAdvanced: [{ name: network.name }],
  // This label makes cloudflared wait for a successful installation. After a failed
  // installation, the tunnel does not start and the setup page stays private.
  labels: [{ label: "wordpress-installed", value: installed }],
  // Let cloudflared close its connections, so that Cloudflare can delete the tunnel.
  destroyGraceSeconds: 30,
}, { dependsOn: [tunnelConfig] });

// Each rule below applies to this hostname only.
const onHost = `http.host eq "${hostname}"`;

// Redirect HTTP to HTTPS at the edge. The zone setting "Always Use HTTPS" does the same,
// but for all hostnames in the zone.
const httpsRedirect = new cloudflare.Ruleset("https-redirect", {
  zoneId: zoneId,
  name: "WordPress HTTPS redirect",
  kind: "zone",
  phase: "http_request_dynamic_redirect",
  rules: [{
    description: "Redirect HTTP to HTTPS",
    expression: `${onHost} and not ssl`,
    action: "redirect",
    actionParameters: {
      fromValue: {
        statusCode: 301,
        targetUrl: { expression: 'concat("https://", http.host, http.request.uri.path)' },
        preserveQueryString: true,
      },
    },
  }],
});

// Cloudflare caches static files by default. This rule also makes pages eligible for
// cache, but only the requests that get the same page for all visitors.
const anonymousPageRequest = [
  onHost,
  // Pages have a path without a file extension. This also excludes the .php endpoints.
  'http.request.uri.path.extension eq ""',
  // Previews, searches, and comment replies have a query string.
  'http.request.uri.query eq ""',
  'not starts_with(http.request.uri.path, "/wp-admin")',
  'not starts_with(http.request.uri.path, "/wp-json")',
  // Logged-in users, commenters, and readers of password-protected posts.
  'not http.cookie contains "wordpress_logged_in_"',
  'not http.cookie contains "comment_author_"',
  'not http.cookie contains "wp-postpass_"',
].join(" and ");

const cache = new cloudflare.Ruleset("cache", {
  zoneId: zoneId,
  name: "WordPress cache",
  kind: "zone",
  phase: "http_request_cache_settings",
  rules: [{
    description: "Cache pages for anonymous visitors",
    expression: anonymousPageRequest,
    action: "set_cache_settings",
    actionParameters: {
      cache: true,
      // Obey the Cache-Control header from WordPress. A page without the header stays in
      // the cache for up to two hours, and a response that sets a cookie is not cached.
      edgeTtl: { mode: "respect_origin" },
      // Browsers keep a page for one minute. Without this value, the Browser Cache TTL of
      // the zone (four hours by default) applies, and a purge cannot clear browsers.
      browserTtl: { mode: "override_origin", default: 60 },
    },
  }],
});

const security = new cloudflare.Ruleset("security", {
  zoneId: zoneId,
  name: "WordPress security",
  kind: "zone",
  phase: "http_request_firewall_custom",
  rules: [
    {
      // XML-RPC is a frequent target of password and pingback attacks. Remove this rule
      // if you use Jetpack, which connects through XML-RPC.
      description: "Block XML-RPC",
      expression: `${onHost} and starts_with(http.request.uri.path, "/xmlrpc.php")`,
      action: "block",
    },
    {
      // People pass the challenge in a browser. Scripts that guess passwords do not.
      description: "Challenge requests to the login page",
      expression: `${onHost} and starts_with(http.request.uri.path, "/wp-login.php")`,
      action: "managed_challenge",
    },
  ],
});

export const url = siteUrl;
export const adminUrl = `${siteUrl}/wp-admin/`;
export const adminPassword = wpAdminPassword;
