// Copyright 2016-2026, Pulumi Corporation.  All rights reserved.

export function GET() {
  return Response.json({
    message: "Hello from Next.js on Cloudflare Workers",
    time: new Date().toISOString(),
  });
}
