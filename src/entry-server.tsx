import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRequestHandler, RouterServer } from '@tanstack/react-router/ssr/server'
import { renderSsrHtmlResponse } from '@tanstack/router-core/ssr/server'
import { createRouter } from './router'

export function render(path: string, template: string) {
  const request = new Request(new URL(path, 'https://prerender.local'))
  const handler = createRequestHandler({ request, createRouter })

  return handler(({ responseHeaders, router }) =>
    renderSsrHtmlResponse({
      router,
      responseHeaders,
      render: () => {
        const queryClient = new QueryClient()
        const markup = renderToString(
          <StrictMode><QueryClientProvider client={queryClient}><RouterServer router={router} /></QueryClientProvider></StrictMode>,
        )
        const placeholder = '<div id="root"></div>'
        if (!template.includes(placeholder)) throw new Error('Root placeholder is missing from the build template.')
        return template.replace(placeholder, `<div id="root" data-prerender-path="${path}">${markup}</div>`).replace(/^<!doctype html>\s*/i, '')
      },
    }),
  )
}
