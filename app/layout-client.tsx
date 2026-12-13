'use client'

import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { AgentBridge } from '@/components/agent-bridge'
import { SessionProvider } from '@/lib/auth-client'
import { ThemeProvider } from '@/providers/themeProvider'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { AuthGatedSidebar } from '@/components/custom/auth-gated-sidebar'
import VBSidebarTrigger from '@/components/custom/sidebar-trigger'
import { VBQueryClient } from '@/hooks/use-query-client'
import { Toaster } from '@/components/ui/toaster'

// Sharing links grant access. Also omit redirects that can contain those links.
function filterPage<T extends { url: string }>(event: T) {
  const url = new URL(event.url, window.location.origin)
  if (url.pathname.startsWith('/activate/')) return null
  return { ...event, url: url.origin + url.pathname }
}

export function RootLayoutClient({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <AgentBridge />
      <Analytics beforeSend={filterPage} />
      <SpeedInsights beforeSend={filterPage} />
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        disableTransitionOnChange
        storageKey="theme"
      >
        <SidebarProvider>
          <VBQueryClient>
            <AuthGatedSidebar />
            <SidebarInset>
              <VBSidebarTrigger />
              {children}
            </SidebarInset>
            <Toaster />
          </VBQueryClient>
        </SidebarProvider>
      </ThemeProvider>
    </SessionProvider>
  )
}
