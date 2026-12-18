import { createRootRoute, createRoute, createRouter as createTanstackRouter, Outlet } from '@tanstack/react-router'
import { Navbar } from './Navbar'
import { Hero } from './Hero'

const rootRoute = createRootRoute({
  component: () => (
    <>
      <Navbar />
      <Outlet />
    </>
  ),
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: Hero,
})

const routeTree = rootRoute.addChildren([indexRoute])

export function createRouter() {
  return createTanstackRouter({ routeTree })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createRouter>
  }
}
