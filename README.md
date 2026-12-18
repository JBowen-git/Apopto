# Apopto

A blank React and TypeScript app built with Vite. Tailwind CSS, TanStack Router,
and TanStack Query are configured and ready to use. The home route is defined in
`src/router.tsx`, and the Query client is provided in `src/main.tsx`.

```bash
npm ci
npm run dev
```

```bash
npm run build
npm test
npm run stage:site
```

The build prerenders routes listed in `ssr-routes.json` to static HTML and
hydrates them in the browser. Add routes to both `src/router.tsx` and that list
to generate static pages for them.
The existing AWS infrastructure and deployment workflow remain in place. The
static hosting configuration serves a blank 404 page for unknown paths.
Routes intended to work on direct requests should be prerendered. The existing contact
API infrastructure remains provisioned independently of the blank frontend.
