'use client'

import { useActionState, useState } from 'react'
import Image from 'next/image'
import { Eye, EyeOff, User, Lock, AlertTriangle, Loader2, ShieldCheck } from 'lucide-react'
import { loginAction, type LoginState } from './actions'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'

export default function AdminLoginPage() {
  const [state, action, pending] = useActionState<LoginState, FormData>(
    loginAction,
    undefined,
  )
  const [showPassword, setShowPassword] = useState(false)

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-neutral-950">
      <div className="relative hidden lg:block">
        <Image
          src="/images/admin/login-hero.webp"
          alt=""
          fill
          priority
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-neutral-950" />
        <div className="absolute inset-x-0 bottom-0 p-10">
          <p className="text-xs tracking-[0.25em] uppercase text-neutral-400 mb-2">
            United Travel Services
          </p>
          <h2 className="text-2xl font-light text-white tracking-wide max-w-xs">
            Chauffeur-grade reliability, behind the scenes.
          </h2>
        </div>
      </div>

      <div className="flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-sm">
          <Card className="border-neutral-800 shadow-2xl shadow-black/60 bg-neutral-900/80 backdrop-blur-sm">
            <CardContent>
              <div className="flex flex-col items-center text-center mb-6">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-white to-neutral-400 flex items-center justify-center shadow-lg shadow-black/40 mb-4">
                  <span className="text-neutral-950 font-serif font-black text-lg">U</span>
                </div>
                <p className="text-[10px] tracking-[0.25em] uppercase text-neutral-500 mb-1.5">
                  United Travel Services
                </p>
                <h1 className="text-xl font-light text-white tracking-wide">
                  Admin Access
                </h1>
              </div>

              <form action={action} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="username" className="text-xs tracking-widest uppercase text-neutral-500">
                    Username
                  </Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 pointer-events-none" />
                    <Input
                      id="username"
                      name="username"
                      type="text"
                      autoComplete="username"
                      required
                      placeholder="Enter username"
                      className="h-11 bg-neutral-950/60 border-neutral-800 text-white placeholder:text-neutral-700 pl-10 focus-visible:ring-white/20 focus-visible:border-neutral-600"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password" className="text-xs tracking-widest uppercase text-neutral-500">
                    Password
                  </Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 pointer-events-none" />
                    <Input
                      id="password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      placeholder="Enter password"
                      className="h-11 bg-neutral-950/60 border-neutral-800 text-white placeholder:text-neutral-700 pl-10 pr-10 focus-visible:ring-white/20 focus-visible:border-neutral-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300 transition-colors"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {state?.error && (
                  <Alert variant="destructive" className="border-red-900/40 bg-red-950/40">
                    <AlertTriangle className="w-4 h-4" />
                    <AlertDescription className="text-red-400">{state.error}</AlertDescription>
                  </Alert>
                )}

                <Button
                  type="submit"
                  disabled={pending}
                  className="w-full h-11 bg-white text-neutral-950 text-xs tracking-[0.2em] uppercase font-medium hover:bg-neutral-200 mt-2 gap-2"
                >
                  {pending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {pending ? 'Signing in…' : 'Sign In'}
                </Button>

                <p className="flex items-center justify-center gap-1.5 text-[10px] text-neutral-600 pt-1">
                  <ShieldCheck className="w-3 h-3" />
                  Secure session · expires after 8 hours
                </p>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
