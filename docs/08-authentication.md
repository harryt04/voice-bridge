# 08. Authentication Layer

VoiceBridge uses better-auth for all user authentication. better-auth handles sign-up, sign-in, and session management, while the app enforces access control on specific resources via speaker ownership and villager relationships.

## better-auth Integration

[The server configuration](../lib/auth.ts) connects Better Auth to Postgres through the Drizzle adapter. It enables email and password login and Google OAuth. [The database guide](07-database.md) covers schema generation.

The catch-all handler at `/api/auth/[...all]` serves Better Auth. Middleware passes requests through. Protected routes call `auth.api.getSession({ headers: req.headers })` and check speaker access before reading or writing data. The client uses `useSession` from `lib/auth-client.tsx`.

## Page-Level Auth

Pages use server-side session checks or client-side hooks to guard content and trigger auth flows.

### Server-Side Session Check

For server components, check session at render time:

```tsx
// app/login/page.tsx (server component)
import { auth } from '@/lib/auth'
import { headers } from 'next/headers'

export default async function LoginPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  
  if (session) {
    // User is already signed in, redirect to app
    redirect('/places')
  }

  return (
    <div>
      <LoginForm />
    </div>
  )
}
```

### Client-Side Session Hook

For client components, use the `useSession()` hook:

```tsx
// components/custom/user-menu.tsx
'use client'

import { useSession, signOut } from '@/lib/auth-client'
import { useRouter } from 'next/navigation'

export function UserMenu() {
  const session = useSession()
  const router = useRouter()

  if (!session) {
    return null
  }

  const handleSignOut = async () => {
    await signOut()
    router.push('/login')
  }

  return (
    <div>
      <p>Welcome, {session.user.email}</p>
      <button onClick={handleSignOut}>Sign Out</button>
    </div>
  )
}
```

## Auth Forms

VoiceBridge provides custom authentication forms:

### LoginForm

Located at `components/custom/login-form.tsx`, handles email/password and Google OAuth sign-in:

```tsx
'use client'

import { useForm } from 'react-hook-form'
import { signIn } from '@/lib/auth-client'
import { useRouter, useSearchParams } from 'next/navigation'

export function LoginForm() {
  const { register, handleSubmit } = useForm()
  const router = useRouter()
  const searchParams = useSearchParams()

  const onSubmit = async (data) => {
    const response = await signIn.email({
      email: data.email,
      password: data.password,
    })

    if (response) {
      const redirect = searchParams.get('redirect') || '/places'
      router.push(redirect)
    }
  }

  const handleGoogleSignIn = async () => {
    await signIn.social({ provider: 'google' })
  }

  return (
    // Form JSX
  )
}
```

### RegisterForm

Located at `components/custom/register-form.tsx`, handles email/password sign-up only:

```tsx
'use client'

import { useForm } from 'react-hook-form'
import { signUp } from '@/lib/auth-client'
import { useRouter } from 'next/navigation'

export function RegisterForm() {
  const { register, handleSubmit } = useForm()
  const router = useRouter()

  const onSubmit = async (data) => {
    const response = await signUp.email({
      email: data.email,
      password: data.password,
      name: data.name,
    })

    if (response) {
      router.push('/places')
    }
  }

  return (
    // Form JSX
  )
}
```

## Speaker Access Model

Speakers are the core entity that organizes access control. Two types of users can access a speaker's data:

### Access rules

A speaker has one parent and an array of villager IDs. Both can read and update the profile, delete it, and manage cards. The server sets the parent on creation and preserves it on edits. The parent alone can change AAC preferences and phrases. Both roles can read them.

[Speaker access checks](../lib/speakers.ts) use the session user ID. Card updates retain the stored speaker ID. [AAC mutations](../lib/aac/aac-auth.ts) require the speaker's parent.

### Sharing

The speaker selector builds a link using `NEXT_PUBLIC_APP_URL` and `/activate/<speakerId>`. After sign-in the activation page posts to `/api/speaker/activate`. It adds the session user to the speaker's villager IDs only once. Anyone with the link and a session can join. Treat these links as private.

## better-auth Configuration

### Environment Variables

Required better-auth credentials in `.env.local`:

```env
BETTER_AUTH_SECRET=xyz789abcdef1234567890abcdef1234  # Min 32 characters
BETTER_AUTH_URL=http://localhost:3000                 # Server-side URL
NEXT_PUBLIC_BETTER_AUTH_URL=http://localhost:3000     # Client-side URL
GOOGLE_CLIENT_ID=abc123...                            # From Google Cloud
GOOGLE_CLIENT_SECRET=xyz789...                        # From Google Cloud
NEXT_PUBLIC_APP_URL=https://vb.harryt.dev             # Public app URL
```

**Notes:**

- `BETTER_AUTH_SECRET` must be at least 32 characters (randomize it)
- `BETTER_AUTH_URL` and `NEXT_PUBLIC_BETTER_AUTH_URL` are usually the same
- `NEXT_PUBLIC_` prefix makes values available in browser code (safe for public URLs)
- `GOOGLE_CLIENT_SECRET` must be kept secret (server-only)
- Both Google credentials are provided by Google Cloud Console after creating an OAuth 2.0 application

### Custom Auth Pages

VoiceBridge uses custom login and register pages instead of a hosted provider UI:

- `/login` — Custom login form with email/password and Google OAuth
- `/register` — Custom register form with email/password only
- Forms are located in `components/custom/login-form.tsx` and `components/custom/register-form.tsx`

Benefits:
- Full control over UI/UX
- Consistent branding
- Custom validation
- Integrated error handling

### Session Management

better-auth automatically manages the session via HTTP-only cookies and headers. The session is:
- Created on successful sign-in
- Validated on each request via `auth.api.getSession()`
- Destroyed on sign-out
- Persisted across browser refreshes
