import Link from "next/link";

// Render this page on the server, then serve it from the cache for 60 seconds.
export const revalidate = 60;

export default function Home() {
  return (
    <main>
      <h1>Next.js on Cloudflare Workers</h1>
      <p>
        This page was rendered on a Cloudflare Worker at <code>{new Date().toISOString()}</code> and
        is cached for 60 seconds.
      </p>
      <p>
        The <Link href="/api/hello">API route</Link> runs on every request.
      </p>
      <p>
        Edit <code>app/page.tsx</code> and run <code>pulumi up</code> to deploy the change.
      </p>
    </main>
  );
}
