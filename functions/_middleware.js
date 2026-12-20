// Cloudflare Pages: answers "not found" for notes and back-office files, which stay in the repo but aren't part of the
// public website. _routes.json sends only those paths here, so every real page is still served as a plain file.
// (GitHub Pages ignores this folder; there, _config.yml does the same job.)
export const onRequest = () => new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
